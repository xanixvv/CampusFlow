import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AskSchema = z.object({ question: z.string().min(2).max(1000) });

type Citation = { document_id: string; document_title: string; chunk_index: number; snippet: string };

export const askStudyBuddy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AskSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { aiChat, aiEmbed } = await import("./ai-gateway.server");

    // Embed the question
    const [embedding] = await aiEmbed(data.question);

    // Retrieve top chunks
    const { data: matches, error } = await supabase.rpc("match_document_chunks", {
      p_user_id: userId,
      query_embedding: embedding as unknown as string,
      match_count: 6,
    });
    if (error) console.error("rag rpc", error);

    type Match = { id: string; document_id: string; chunk_index: number; content: string; similarity: number; document_title: string };
    const chunks = (matches as Match[] | null) ?? [];

    const citations: Citation[] = chunks.map((c) => ({
      document_id: c.document_id,
      document_title: c.document_title,
      chunk_index: c.chunk_index,
      snippet: c.content.slice(0, 200),
    }));

    const contextBlock = chunks.length
      ? chunks
          .map((c, i) => `[${i + 1}] (${c.document_title})\n${c.content}`)
          .join("\n\n---\n\n")
      : "(no documents uploaded yet — answer from general academic knowledge and note the absence of sources)";

    const system = `You are CampusFlow AI, an academic study assistant.
Answer the student's question using the provided document excerpts.
- Cite sources inline as [1], [2], etc., referring to the numbered excerpts.
- If the answer isn't in the excerpts, say so honestly and offer general guidance.
- Be concise and friendly. Use bullet points when listing.`;

    const userPrompt = `Excerpts from the student's documents:\n\n${contextBlock}\n\n---\nStudent question: ${data.question}`;

    const answer = await aiChat({
      system,
      messages: [{ role: "user", content: userPrompt }],
      temperature: 0.4,
    });

    // Persist conversation
    await supabase.from("chat_messages").insert([
      { user_id: userId, role: "user", content: data.question },
      { user_id: userId, role: "assistant", content: answer, citations: JSON.parse(JSON.stringify(citations)) },
    ]);
    await supabase.from("activity_log").insert({ user_id: userId, kind: "ai_query" });

    return { answer, citations };
  });

export const clearChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase.from("chat_messages").delete().eq("user_id", context.userId);
    return { ok: true };
  });
