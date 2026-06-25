import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DEMO_DOCS = [
  {
    title: "DBMS Mid-Sem Notice",
    subject: "DBMS",
    kind: "notice" as const,
    content: `DEPARTMENT OF COMPUTER SCIENCE — DBMS (CS-304)
Mid-semester examination for Database Management Systems will be conducted on the date 10 days from today. The exam covers Units 1 through 4: ER modelling, Relational Algebra, SQL, and Normalisation up to BCNF.
Submission of Assignment 2 (SQL Queries on the SAKILA dataset) is due 4 days from today by 11:59 PM via the LMS. Late submissions will incur a 20% penalty per day.
Lab quiz on JOIN operations is scheduled for 7 days from today during your lab slot. Bring printed query worksheets.
Attendance requirement for end-sem eligibility is 75%.`,
  },
  {
    title: "Operating Systems Syllabus",
    subject: "Operating Systems",
    kind: "syllabus" as const,
    content: `CS-305 OPERATING SYSTEMS — Course Outline
Unit 1: Process management, scheduling algorithms (FCFS, SJF, Round Robin, MLFQ).
Unit 2: Synchronisation — semaphores, monitors, classical problems (Producer-Consumer, Dining Philosophers, Readers-Writers).
Unit 3: Memory management — paging, segmentation, virtual memory, page replacement algorithms.
Unit 4: File systems and I/O.
Assignment 1 (Process Scheduling Simulator in C) is due 6 days from today. Submission via GitHub Classroom.
Class test on Unit 2 is scheduled 12 days from today.`,
  },
  {
    title: "Computer Networks Lecture Notes — Unit 3",
    subject: "Computer Networks",
    kind: "notes" as const,
    content: `Computer Networks — Unit 3: Transport Layer
TCP provides reliable, in-order, byte-stream delivery using sequence numbers, cumulative ACKs, and a three-way handshake (SYN, SYN-ACK, ACK).
Congestion control uses slow-start, congestion avoidance, fast retransmit, and fast recovery. The window grows exponentially during slow-start and linearly after reaching ssthresh.
UDP is connectionless and unreliable but adds minimal overhead — useful for DNS, streaming, and gaming.
Important formulas:
- Throughput ≈ (Window size) / RTT
- Effective RTT (Jacobson/Karels): EstimatedRTT = (1−α)·EstimatedRTT + α·SampleRTT, with α = 0.125.`,
  },
  {
    title: "DSA Assignment 3 — Graph Algorithms",
    subject: "DSA",
    kind: "assignment" as const,
    content: `DATA STRUCTURES & ALGORITHMS — Assignment 3
Implement and submit the following in C++ or Python:
1. Dijkstra's shortest path on a weighted directed graph (use a binary heap).
2. Kruskal's MST using a Union-Find structure with path compression.
3. Topological sort using Kahn's algorithm.
Submit a single .zip with source, README, and a 1-page report explaining time complexity. Due 5 days from today, 11:59 PM.
Bonus (+10%): visualise one algorithm using matplotlib or graphviz.`,
  },
  {
    title: "Software Engineering Project Milestone Notice",
    subject: "Software Engineering",
    kind: "notice" as const,
    content: `SOFTWARE ENGINEERING (CS-401) — Capstone Project
Milestone 2 (System Design Document + Sprint 1 demo) is due 9 days from today.
Deliverables:
- SDD with architecture diagram, ER diagram, sequence diagrams for 3 key flows.
- Working sprint 1 with at least 5 user stories deployed.
- Team retrospective (1 page).
Demo slots will open 7 days from today. Final exam (theory) is on the date 21 days from today, covering Agile, Scrum, requirements engineering, and design patterns.`,
  },
];

const DEMO_TASKS = [
  { title: "Revise SQL JOINs for DBMS lab quiz", subject: "DBMS", priority: "high", status: "in_progress" },
  { title: "Set up GitHub Classroom for OS assignment", subject: "Operating Systems", priority: "medium", status: "in_progress" },
  { title: "Read Jacobson's TCP congestion paper", subject: "Computer Networks", priority: "low", status: "pending" },
  { title: "Sketch Dijkstra implementation outline", subject: "DSA", priority: "medium", status: "pending" },
  { title: "Draft team retrospective for Sprint 0", subject: "Software Engineering", priority: "low", status: "completed" },
  { title: "Watch MIT OCW lecture on virtual memory", subject: "Operating Systems", priority: "low", status: "pending" },
];

export const seedDemoData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { aiEmbed, chunkText } = await import("./ai-gateway.server");

    // Skip if user already has any documents
    const { count } = await supabase.from("documents").select("id", { count: "exact", head: true }).eq("user_id", userId);
    if ((count ?? 0) > 0) return { seeded: false };

    const now = new Date();
    const inDays = (n: number, h = 23, m = 59) => {
      const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.toISOString();
    };

    // Insert documents (no AI extraction here — manually inject deadlines for instant demo)
    const docsPayload = DEMO_DOCS.map((d) => ({
      user_id: userId, title: d.title, filename: d.title, file_type: "text/plain",
      file_size: d.content.length, subject: d.subject, doc_kind: d.kind, raw_text: d.content, status: "ready",
      ai_summary: d.content.split("\n").slice(0, 2).join(" ").slice(0, 220),
    }));
    const { data: docs } = await supabase.from("documents").insert(docsPayload).select();
    if (!docs) return { seeded: false };

    const docByTitle = Object.fromEntries(docs.map((d) => [d.title as string, d]));

    // Embed all chunks across docs in one batch
    const allChunks: { document_id: string; user_id: string; chunk_index: number; content: string }[] = [];
    for (const d of DEMO_DOCS) {
      const doc = docByTitle[d.title];
      chunkText(d.content).forEach((content, i) => {
        allChunks.push({ document_id: doc.id as string, user_id: userId, chunk_index: i, content });
      });
    }
    try {
      const vecs = await aiEmbed(allChunks.map((c) => c.content));
      const rows = allChunks.map((c, i) => ({ ...c, embedding: vecs[i] as unknown as string }));
      await supabase.from("document_chunks").insert(rows);
    } catch (e) {
      console.error("demo embed", e);
    }

    // Deadlines (pre-baked, realistic)
    const deadlinesPayload = [
      { title: "DBMS Mid-Sem Exam", subject: "DBMS", kind: "exam", due_at: inDays(10, 9, 30), priority: "high", estimated_hours: 12, document_id: docByTitle["DBMS Mid-Sem Notice"].id },
      { title: "DBMS Assignment 2 — SAKILA SQL", subject: "DBMS", kind: "assignment", due_at: inDays(4), priority: "high", estimated_hours: 5, document_id: docByTitle["DBMS Mid-Sem Notice"].id },
      { title: "DBMS Lab quiz — JOINs", subject: "DBMS", kind: "exam", due_at: inDays(7, 11), priority: "medium", estimated_hours: 3, document_id: docByTitle["DBMS Mid-Sem Notice"].id },
      { title: "OS Assignment 1 — Scheduling Simulator", subject: "Operating Systems", kind: "assignment", due_at: inDays(6), priority: "high", estimated_hours: 8, document_id: docByTitle["Operating Systems Syllabus"].id },
      { title: "OS Class Test — Unit 2 Synchronisation", subject: "Operating Systems", kind: "exam", due_at: inDays(12, 10), priority: "medium", estimated_hours: 4, document_id: docByTitle["Operating Systems Syllabus"].id },
      { title: "DSA Assignment 3 — Graphs", subject: "DSA", kind: "assignment", due_at: inDays(5), priority: "high", estimated_hours: 6, document_id: docByTitle["DSA Assignment 3 — Graph Algorithms"].id },
      { title: "SE Milestone 2 — SDD + Sprint 1 Demo", subject: "Software Engineering", kind: "submission", due_at: inDays(9), priority: "high", estimated_hours: 10, document_id: docByTitle["Software Engineering Project Milestone Notice"].id },
      { title: "SE Final Exam", subject: "Software Engineering", kind: "exam", due_at: inDays(21, 14), priority: "medium", estimated_hours: 15, document_id: docByTitle["Software Engineering Project Milestone Notice"].id },
    ].map((d) => ({ ...d, user_id: userId }));

    const { data: insertedDeadlines } = await supabase.from("deadlines").insert(deadlinesPayload).select();

    // Study plan: 3-5 days per deadline
    if (insertedDeadlines) {
      const phases = ["Research & gather material", "Theory & core concepts", "Practice problems", "Implementation", "Testing & polish", "Revision"];
      const planRows: any[] = [];
      for (const dl of insertedDeadlines) {
        const due = new Date(dl.due_at as string);
        const today = new Date();
        const daysLeft = Math.max(2, Math.min(5, Math.ceil((due.getTime() - today.getTime()) / 86_400_000)));
        for (let i = 0; i < daysLeft; i++) {
          const d = new Date(today); d.setDate(d.getDate() + i);
          planRows.push({
            user_id: userId, deadline_id: dl.id, day_index: i + 1,
            scheduled_date: d.toISOString().slice(0, 10),
            title: phases[Math.min(i, phases.length - 1)],
            description: `${dl.title}: ${phases[Math.min(i, phases.length - 1)]}`,
            hours: Math.max(1, Math.round((Number(dl.estimated_hours) || 2) / daysLeft * 10) / 10),
          });
        }
      }
      if (planRows.length) await supabase.from("study_plan_items").insert(planRows);
    }

    // Tasks
    await supabase.from("tasks").insert(
      DEMO_TASKS.map((t, i) => ({
        user_id: userId, title: t.title, subject: t.subject, priority: t.priority, status: t.status,
        deadline: inDays(2 + i), position: i,
        completed_at: t.status === "completed" ? new Date().toISOString() : null,
      })),
    );

    // Insights
    await supabase.from("ai_insights").insert([
      { user_id: userId, kind: "deadline", title: "DBMS Assignment 2 due in 4 days", body: "Estimated 5 hours of work. You have evenings free Thursday and Saturday." },
      { user_id: userId, kind: "tip", title: "Your DSA workload spikes this weekend", body: "Consider starting Dijkstra implementation tonight to spread effort." },
      { user_id: userId, kind: "info", title: "5 documents indexed for Study Buddy", body: "Ask 'When is my DBMS assignment due?' or 'Summarise Unit 3 of Computer Networks'." },
    ]);

    // Activity log (recent week, for analytics)
    const acts: any[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const count = (i % 3) + 1;
      for (let j = 0; j < count; j++) {
        acts.push({ user_id: userId, kind: ["ai_query", "task_completed", "study_session"][j % 3], created_at: d.toISOString() });
      }
    }
    await supabase.from("activity_log").insert(acts);

    // Profile defaults
    await supabase.from("profiles").update({
      university: "IIT Demo", branch: "Computer Science", year: "3rd year",
    }).eq("id", userId);

    return { seeded: true };
  });
