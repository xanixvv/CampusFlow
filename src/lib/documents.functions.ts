import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AddDocSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(20).max(60000),
  subject: z.string().max(80).optional(),
  doc_kind: z.enum(["notice", "assignment", "syllabus", "notes", "exam_schedule", "other"]).default("other"),
});

export const addDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AddDocSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { aiChat, aiEmbed, chunkText } = await import("./ai-gateway.server");

    // 1. Insert document row
    const { data: doc, error: docErr } = await supabase
      .from("documents")
      .insert({
        user_id: userId,
        title: data.title,
        filename: data.title,
        file_type: "text/plain",
        file_size: data.content.length,
        subject: data.subject ?? null,
        doc_kind: data.doc_kind,
        raw_text: data.content,
        status: "processing",
      })
      .select()
      .single();
    if (docErr || !doc) throw new Error(docErr?.message ?? "Insert failed");

    // 2. Chunk + embed
    const chunks = chunkText(data.content);
    if (chunks.length) {
      const embeddings = await aiEmbed(chunks);
      const rows = chunks.map((content, i) => ({
        document_id: doc.id,
        user_id: userId,
        chunk_index: i,
        content,
        embedding: embeddings[i] as unknown as string, // pgvector accepts JSON array
      }));
      const { error: chunkErr } = await supabase.from("document_chunks").insert(rows);
      if (chunkErr) console.error("chunk insert", chunkErr);
    }

    // 3. AI summary + deadline extraction in one structured call
    const today = new Date().toISOString().slice(0, 10);
    const extractionPrompt = `Today is ${today}. You are analyzing an academic document for a university student.
Return STRICT JSON with this shape:
{
  "summary": "2-3 sentence summary",
  "subject": "best-guess subject like 'DBMS' or null",
  "deadlines": [
    { "title": "string", "kind": "assignment|exam|submission|event", "due_date": "YYYY-MM-DD", "priority": "low|medium|high", "estimated_hours": number, "description": "short" }
  ],
  "insights": [ "short student-facing insight" ]
}
If a year is missing assume the current year. If no time, default to 23:59. Only include deadlines explicitly present in the text. Limit to 5 deadlines max.

DOCUMENT TITLE: ${data.title}
DOCUMENT:
"""
${data.content.slice(0, 12000)}
"""`;

    let summary = "";
    let detectedSubject = data.subject ?? null;
    type ExtractedDeadline = { title: string; kind: string; due_date: string; priority: string; estimated_hours: number; description?: string };
    let deadlines: ExtractedDeadline[] = [];
    let insights: string[] = [];
    try {
      const raw = await aiChat({
        system: "You are an academic assistant that returns only valid JSON, no markdown.",
        messages: [{ role: "user", content: extractionPrompt }],
        response_format: "json_object",
        temperature: 0.2,
      });
      const parsed = JSON.parse(raw);
      summary = String(parsed.summary ?? "");
      if (parsed.subject && !detectedSubject) detectedSubject = String(parsed.subject);
      deadlines = Array.isArray(parsed.deadlines) ? parsed.deadlines.slice(0, 5) : [];
      insights = Array.isArray(parsed.insights) ? parsed.insights.slice(0, 3) : [];
    } catch (e) {
      console.error("AI extraction failed", e);
    }

    await supabase
      .from("documents")
      .update({ ai_summary: summary, subject: detectedSubject, status: "ready" })
      .eq("id", doc.id);

    // 4. Insert deadlines
    if (deadlines.length) {
      const deadlineRows = deadlines
        .filter((d) => d.title && d.due_date)
        .map((d) => {
          const due = new Date(`${d.due_date}T23:59:00`);
          return {
            user_id: userId,
            document_id: doc.id,
            title: d.title,
            kind: ["assignment", "exam", "submission", "event"].includes(d.kind) ? d.kind : "assignment",
            due_at: due.toISOString(),
            subject: detectedSubject ?? null,
            priority: ["low", "medium", "high"].includes(d.priority) ? d.priority : "medium",
            estimated_hours: Number(d.estimated_hours) || 2,
            description: d.description ?? null,
          };
        });
      if (deadlineRows.length) {
        const { data: insertedDeadlines } = await supabase
          .from("deadlines")
          .insert(deadlineRows)
          .select();

        // Generate simple study plan per deadline
        if (insertedDeadlines) {
          const planRows: Array<{
            user_id: string; deadline_id: string; day_index: number; scheduled_date: string;
            title: string; description: string; hours: number;
          }> = [];
          for (const dl of insertedDeadlines) {
            const due = new Date(dl.due_at as string);
            const today2 = new Date();
            const daysLeft = Math.max(2, Math.min(7, Math.ceil((due.getTime() - today2.getTime()) / 86_400_000)));
            const phases = ["Research & gather material", "Theory & concepts", "Practice problems", "Implementation", "Testing & refinement", "Revision", "Final review"];
            for (let i = 0; i < daysLeft; i++) {
              const d = new Date(today2);
              d.setDate(d.getDate() + i);
              planRows.push({
                user_id: userId,
                deadline_id: dl.id as string,
                day_index: i + 1,
                scheduled_date: d.toISOString().slice(0, 10),
                title: phases[Math.min(i, phases.length - 1)],
                description: `${dl.title}: ${phases[Math.min(i, phases.length - 1)]}`,
                hours: Math.max(1, Math.round((Number(dl.estimated_hours) || 2) / daysLeft * 10) / 10),
              });
            }
          }
          if (planRows.length) await supabase.from("study_plan_items").insert(planRows);
        }
      }
    }

    // 5. Insights feed
    if (insights.length) {
      await supabase.from("ai_insights").insert(
        insights.map((title) => ({ user_id: userId, kind: "tip", title, meta: { document_id: doc.id } })),
      );
    }
    if (deadlines.length) {
      await supabase.from("ai_insights").insert({
        user_id: userId,
        kind: "deadline",
        title: `${deadlines.length} deadline${deadlines.length > 1 ? "s" : ""} extracted from "${data.title}"`,
        body: deadlines.map((d) => `• ${d.title} — ${d.due_date}`).join("\n"),
        meta: { document_id: doc.id },
      });
    }

    await supabase.from("activity_log").insert({
      user_id: userId, kind: "document_uploaded", meta: { document_id: doc.id, deadlines_found: deadlines.length },
    });

    return { id: doc.id, deadlines_found: deadlines.length };
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("documents").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
