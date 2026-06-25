import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowRight, Sparkles, CalendarClock, BookOpen, MessageSquareText, Bell } from "lucide-react";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/app" });
  },
  head: () => ({
    meta: [
      { title: "CampusFlow AI — Never miss a deadline again" },
      { name: "description", content: "Upload notes, syllabi and notices. Chat with them. Auto-extract deadlines, build study plans, sync to your calendar." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background bg-grain">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-md bg-accent text-accent-foreground font-display text-lg">C</div>
          <span className="font-display text-lg">CampusFlow<span className="text-gold"> AI</span></span>
        </div>
        <Link to="/auth"><Button variant="outline" size="sm">Sign in</Button></Link>
      </header>

      <section className="mx-auto max-w-4xl px-6 pt-16 pb-24 text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-gold" /> RAG · Calendar · Telegram · Study plans
        </div>
        <h1 className="mt-6 font-display text-5xl leading-[1.05] tracking-tight md:text-7xl">
          Your academic <span className="italic text-gold">co-pilot</span>,<br className="hidden md:block" /> quietly working in the background.
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
          Upload your syllabus, lecture notes, and class notices. CampusFlow reads them,
          extracts every deadline, builds a study plan, and pings you on Telegram before
          you fall behind.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link to="/auth"><Button size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">Get started <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
          <Link to="/auth"><Button size="lg" variant="ghost">See the demo</Button></Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: BookOpen, title: "RAG Study Buddy", body: "Ask your notes anything. Get sourced answers from the exact page." },
            { icon: CalendarClock, title: "Deadline radar", body: "AI reads notices and auto-files every due date, exam, and submission." },
            { icon: MessageSquareText, title: "AI study planner", body: "Each deadline becomes a day-by-day plan — research, theory, revision." },
            { icon: Bell, title: "Telegram nudges", body: "Tomorrow's tasks land in your chat before you forget them." },
          ].map((f) => (
            <div key={f.title} className="bg-background p-6">
              <f.icon className="h-5 w-5 text-gold" />
              <h3 className="mt-4 font-display text-lg">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-6 py-6 text-xs text-muted-foreground">© CampusFlow AI · Built for students who want their evenings back.</div>
      </footer>
    </div>
  );
}
