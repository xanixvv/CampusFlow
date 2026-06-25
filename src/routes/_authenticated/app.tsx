import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { seedDemoData } from "@/lib/demo.functions";
import { Sparkles, FileText, CalendarDays, ListTodo, Clock, ArrowRight, AlertCircle, BookOpen, Flame } from "lucide-react";
import { formatDistanceToNowStrict, format } from "date-fns";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({ meta: [{ title: "Dashboard · CampusFlow AI" }] }),
  component: Dashboard,
});

function Dashboard() {
  const seed = useServerFn(seedDemoData);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const userId = u.user!.id;
      const today = new Date();
      const weekEnd = new Date(); weekEnd.setDate(weekEnd.getDate() + 7);
      const dayEnd = new Date(); dayEnd.setHours(23, 59, 59, 999);

      const [docs, deadlines, tasks, todayTasks, examsWeek, insights, plan] = await Promise.all([
        supabase.from("documents").select("id", { count: "exact", head: true }).eq("user_id", userId),
        supabase.from("deadlines").select("*").eq("user_id", userId).eq("completed", false).gte("due_at", today.toISOString()).order("due_at").limit(8),
        supabase.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", userId).neq("status", "completed"),
        supabase.from("tasks").select("*").eq("user_id", userId).neq("status", "completed").lte("deadline", dayEnd.toISOString()).order("deadline"),
        supabase.from("deadlines").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "exam").gte("due_at", today.toISOString()).lte("due_at", weekEnd.toISOString()),
        supabase.from("ai_insights").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(5),
        supabase.from("study_plan_items").select("*, deadlines(title, subject)").eq("user_id", userId).eq("scheduled_date", today.toISOString().slice(0, 10)).order("hours", { ascending: false }),
      ]);

      return {
        docCount: docs.count ?? 0,
        deadlines: deadlines.data ?? [],
        openTaskCount: tasks.count ?? 0,
        todayTasks: todayTasks.data ?? [],
        examsWeekCount: examsWeek.count ?? 0,
        insights: insights.data ?? [],
        todayPlan: plan.data ?? [],
      };
    },
  });

  // Auto-seed demo data on first dashboard visit
  useEffect(() => {
    if (!data) return;
    if (data.docCount === 0) {
      seed({}).then(() => qc.invalidateQueries({ queryKey: ["dashboard"] })).catch(console.error);
    }
  }, [data, seed, qc]);

  if (isLoading || !data) {
    return <div className="p-8 text-sm text-muted-foreground">Loading your dashboard…</div>;
  }

  const empty = data.docCount === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 md:px-8">
      <header>
        <h1 className="font-display text-4xl tracking-tight">Today</h1>
        <p className="mt-1 text-sm text-muted-foreground">{format(new Date(), "EEEE, d MMMM")} · {data.deadlines.length} deadline{data.deadlines.length === 1 ? "" : "s"} on the horizon.</p>
      </header>

      {empty && (
        <div className="surface-card flex items-center gap-3 p-4 text-sm">
          <Sparkles className="h-4 w-4 animate-pulse text-gold" /> Spinning up your demo workspace…
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-4">
        <KpiCard icon={CalendarDays} label="Upcoming deadlines" value={data.deadlines.length} hint="next 30 days" />
        <KpiCard icon={Clock} label="Tasks due today" value={data.todayTasks.length} hint={`${data.openTaskCount} open`} />
        <KpiCard icon={Flame} label="Exams this week" value={data.examsWeekCount} hint="within 7 days" tone="warn" />
        <KpiCard icon={FileText} label="Documents indexed" value={data.docCount} hint="searchable in chat" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="surface-card lg:col-span-2">
          <header className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-display text-lg">Upcoming deadlines</h2>
            <Link to="/documents" className="text-xs text-muted-foreground hover:text-foreground">Manage docs <ArrowRight className="inline h-3 w-3" /></Link>
          </header>
          <ul className="divide-y divide-border">
            {data.deadlines.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted-foreground">No deadlines yet.</li>}
            {data.deadlines.map((d) => (
              <li key={d.id} className="flex items-center gap-4 px-5 py-3.5">
                <PriorityDot p={d.priority as string} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{d.title}</div>
                  <div className="text-xs text-muted-foreground">{d.subject ?? "—"} · {d.kind}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium">{format(new Date(d.due_at as string), "d MMM, HH:mm")}</div>
                  <div className="text-[11px] text-muted-foreground">in {formatDistanceToNowStrict(new Date(d.due_at as string))}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-6">
          <div className="surface-card">
            <header className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="font-display text-lg">AI Insights</h2>
              <Sparkles className="h-4 w-4 text-gold" />
            </header>
            <ul className="divide-y divide-border">
              {data.insights.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted-foreground">Insights will appear here.</li>}
              {data.insights.map((i) => (
                <li key={i.id} className="px-5 py-3">
                  <div className="flex items-start gap-2">
                    {i.kind === "deadline" ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 text-gold" /> : <Sparkles className="mt-0.5 h-3.5 w-3.5 text-gold" />}
                    <div className="text-sm">{i.title}</div>
                  </div>
                  {i.body && <div className="mt-1 pl-5 text-xs text-muted-foreground whitespace-pre-line">{i.body}</div>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <section className="surface-card">
        <header className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="font-display text-lg">Today's study plan</h2>
          <ListTodo className="h-4 w-4 text-muted-foreground" />
        </header>
        {data.todayPlan.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-muted-foreground">Nothing scheduled today. Enjoy the breathing room.</div>
        ) : (
          <ul className="divide-y divide-border">
            {data.todayPlan.map((p) => {
              const dl = p.deadlines as { title: string; subject: string | null } | null;
              return (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <BookOpen className="h-4 w-4 text-gold" />
                  <div className="flex-1">
                    <div className="text-sm font-medium">{p.title}</div>
                    <div className="text-xs text-muted-foreground">{dl?.title}{dl?.subject && ` · ${dl.subject}`}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{Number(p.hours)}h</div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, hint, tone }: { icon: typeof CalendarDays; label: string; value: number | string; hint?: string; tone?: "warn" }) {
  return (
    <div className="surface-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        <Icon className={`h-4 w-4 ${tone === "warn" ? "text-gold" : "text-muted-foreground"}`} />
      </div>
      <div className="mt-2 font-display text-3xl">{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function PriorityDot({ p }: { p: string }) {
  const color = p === "high" ? "bg-gold" : p === "low" ? "bg-muted-foreground/50" : "bg-foreground/60";
  return <span className={`h-2 w-2 shrink-0 rounded-full ${color}`} />;
}
