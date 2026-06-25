import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, subDays, startOfDay } from "date-fns";
import { Trophy, CheckCircle2, MessagesSquare, BookOpen } from "lucide-react";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({ meta: [{ title: "Analytics · CampusFlow AI" }] }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { data } = useQuery({
    queryKey: ["analytics"],
    queryFn: async () => {
      const since = subDays(new Date(), 14).toISOString();
      const [acts, tasks, deadlines, plan] = await Promise.all([
        supabase.from("activity_log").select("*").gte("created_at", since),
        supabase.from("tasks").select("*"),
        supabase.from("deadlines").select("*"),
        supabase.from("study_plan_items").select("hours"),
      ]);
      return {
        activity: acts.data ?? [],
        tasks: tasks.data ?? [],
        deadlines: deadlines.data ?? [],
        plan: plan.data ?? [],
      };
    },
  });

  if (!data) return <div className="p-8 text-sm text-muted-foreground">Crunching numbers…</div>;

  const completedTasks = data.tasks.filter((t) => t.status === "completed").length;
  const aiQueries = data.activity.filter((a) => a.kind === "ai_query").length;
  const studyHours = data.plan.reduce((s, p) => s + Number(p.hours ?? 0), 0);
  const deadlinesMet = data.deadlines.filter((d) => d.completed).length;
  const productivity = Math.min(100, Math.round((completedTasks * 8 + aiQueries * 2 + studyHours * 1.5)));

  // Activity over last 14 days
  const days = Array.from({ length: 14 }, (_, i) => startOfDay(subDays(new Date(), 13 - i)));
  const chartData = days.map((d) => {
    const dayActs = data.activity.filter((a) => startOfDay(new Date(a.created_at as string)).getTime() === d.getTime());
    return {
      day: format(d, "d MMM"),
      ai: dayActs.filter((a) => a.kind === "ai_query").length,
      tasks: dayActs.filter((a) => a.kind === "task_completed").length,
      study: dayActs.filter((a) => a.kind === "study_session").length,
    };
  });

  const subjectHours = Object.entries(
    data.deadlines.reduce<Record<string, number>>((acc, d) => {
      const s = (d.subject as string | null) ?? "Other";
      acc[s] = (acc[s] ?? 0) + Number(d.estimated_hours ?? 0);
      return acc;
    }, {}),
  ).map(([subject, hours]) => ({ subject, hours }));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-8">
      <header>
        <h1 className="font-display text-4xl">Analytics</h1>
        <p className="mt-1 text-sm text-muted-foreground">How CampusFlow is helping you ship academic work.</p>
      </header>

      <div className="grid gap-3 md:grid-cols-4">
        <Stat icon={Trophy} label="Productivity score" value={productivity} suffix="/100" />
        <Stat icon={CheckCircle2} label="Tasks completed" value={completedTasks} suffix="" />
        <Stat icon={BookOpen} label="Study hours planned" value={studyHours.toFixed(1)} suffix="h" />
        <Stat icon={MessagesSquare} label="AI interactions" value={aiQueries} suffix=" / 14d" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="surface-card p-5 lg:col-span-2">
          <h2 className="font-display text-lg">Activity — last 14 days</h2>
          <p className="text-xs text-muted-foreground">AI queries, completed tasks, study sessions.</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="aiFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.78 0.11 78)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="oklch(0.78 0.11 78)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.32 0.012 60 / 50%)" />
                <XAxis dataKey="day" stroke="oklch(0.7 0.018 75)" fontSize={10} />
                <YAxis stroke="oklch(0.7 0.018 75)" fontSize={10} />
                <Tooltip contentStyle={{ background: "oklch(0.225 0.013 60)", border: "1px solid oklch(0.32 0.012 60)", borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="ai" stroke="oklch(0.78 0.11 78)" fill="url(#aiFill)" strokeWidth={2} />
                <Area type="monotone" dataKey="tasks" stroke="oklch(0.72 0.1 140)" fill="transparent" strokeWidth={2} />
                <Area type="monotone" dataKey="study" stroke="oklch(0.68 0.09 180)" fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface-card p-5">
          <h2 className="font-display text-lg">Workload by subject</h2>
          <p className="text-xs text-muted-foreground">Estimated study hours.</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <BarChart data={subjectHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.32 0.012 60 / 50%)" />
                <XAxis dataKey="subject" stroke="oklch(0.7 0.018 75)" fontSize={9} />
                <YAxis stroke="oklch(0.7 0.018 75)" fontSize={10} />
                <Tooltip contentStyle={{ background: "oklch(0.225 0.013 60)", border: "1px solid oklch(0.32 0.012 60)", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="hours" fill="oklch(0.78 0.11 78)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="surface-card p-5">
        <h2 className="font-display text-lg">Deadlines pipeline</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <Pipe label="Open" value={data.deadlines.filter((d) => !d.completed).length} />
          <Pipe label="Met on time" value={deadlinesMet} />
          <Pipe label="High priority" value={data.deadlines.filter((d) => d.priority === "high" && !d.completed).length} accent />
        </div>
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value, suffix }: { icon: typeof Trophy; label: string; value: number | string; suffix: string }) {
  return (
    <div className="surface-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-gold" />
      </div>
      <div className="mt-2 font-display text-3xl">{value}<span className="text-base text-muted-foreground">{suffix}</span></div>
    </div>
  );
}

function Pipe({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className={`rounded-lg border border-border p-4 ${accent ? "bg-accent/10" : "bg-background/50"}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-2xl ${accent ? "text-gold" : ""}`}>{value}</div>
    </div>
  );
}
