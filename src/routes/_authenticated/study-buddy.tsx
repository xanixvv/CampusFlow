import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { askStudyBuddy, clearChat } from "@/lib/chat.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Sparkles, FileText, Loader2, Eraser } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/study-buddy")({
  head: () => ({ meta: [{ title: "Study Buddy · CampusFlow AI" }] }),
  component: StudyBuddy,
});

type Citation = { document_id: string; document_title: string; chunk_index: number; snippet: string };
type Message = { id: string; role: string; content: string; citations: Citation[] | null; created_at: string };

const SAMPLE_PROMPTS = [
  "When is my DBMS assignment due?",
  "Summarise Unit 3 of Computer Networks.",
  "What are the deadlines this week?",
  "Generate 5 important exam questions for OS Unit 2.",
];

function StudyBuddy() {
  const qc = useQueryClient();
  const ask = useServerFn(askStudyBuddy);
  const reset = useServerFn(clearChat);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: ["chat"],
    queryFn: async (): Promise<Message[]> => {
      const { data } = await supabase.from("chat_messages").select("*").order("created_at");
      return (data ?? []) as unknown as Message[];
    },
  });

  const mutation = useMutation({
    mutationFn: async (q: string) => ask({ data: { question: q } }),
    onMutate: () => { setInput(""); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["chat"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "AI error"),
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, mutation.isPending]);

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-4xl flex-col px-4 md:px-8">
      <header className="flex items-center justify-between border-b border-border py-4">
        <div>
          <h1 className="font-display text-2xl">Study Buddy</h1>
          <p className="text-xs text-muted-foreground">Ask anything across your documents.</p>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={async () => { await reset({}); qc.invalidateQueries({ queryKey: ["chat"] }); }}>
            <Eraser className="mr-1.5 h-3.5 w-3.5" />Clear
          </Button>
        )}
      </header>

      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto py-6">
        {messages.length === 0 && !mutation.isPending && (
          <div className="py-10 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/20"><Sparkles className="h-5 w-5 text-gold" /></div>
            <h3 className="mt-4 font-display text-xl">Ask your documents anything</h3>
            <p className="mt-1 text-sm text-muted-foreground">Try one of these:</p>
            <div className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
              {SAMPLE_PROMPTS.map((p) => (
                <button key={p} onClick={() => mutation.mutate(p)} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs hover:border-gold">{p}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => <MessageBubble key={m.id} m={m} />)}
        {mutation.isPending && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" /> Searching your notes…
          </div>
        )}
      </div>

      <form
        className="sticky bottom-0 flex gap-2 border-t border-border bg-background py-4"
        onSubmit={(e) => { e.preventDefault(); if (input.trim()) mutation.mutate(input.trim()); }}
      >
        <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about your syllabus, deadlines, lecture notes…" disabled={mutation.isPending} />
        <Button type="submit" disabled={mutation.isPending || !input.trim()} className="bg-accent text-accent-foreground hover:bg-accent/90">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}

function MessageBubble({ m }: { m: Message }) {
  const isUser = m.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] space-y-2 ${isUser ? "" : ""}`}>
        <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${isUser ? "bg-accent text-accent-foreground" : "surface-card"}`}>
          <div className="whitespace-pre-wrap">{m.content}</div>
        </div>
        {!isUser && m.citations && m.citations.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Sources</div>
            {m.citations.map((c, i) => (
              <div key={i} className="flex items-start gap-2 rounded-md border border-border bg-card/60 px-3 py-2 text-xs">
                <FileText className="mt-0.5 h-3 w-3 text-gold" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">[{i + 1}] {c.document_title}</div>
                  <div className="line-clamp-2 text-muted-foreground">{c.snippet}…</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
