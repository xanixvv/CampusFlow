import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({ meta: [{ title: "Tasks · CampusFlow AI" }] }),
  component: TasksPage,
});

type Task = {
  id: string; title: string; description: string | null; subject: string | null;
  priority: string; status: "pending" | "in_progress" | "completed"; deadline: string | null;
  user_id: string;
};

const COLUMNS: { key: Task["status"]; label: string; accent: string }[] = [
  { key: "pending", label: "Pending", accent: "text-muted-foreground" },
  { key: "in_progress", label: "In progress", accent: "text-gold" },
  { key: "completed", label: "Completed", accent: "text-muted-foreground/70" },
];

function TasksPage() {
  const qc = useQueryClient();
  const [newTitle, setNewTitle] = useState("");

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: async (): Promise<Task[]> => {
      const { data } = await supabase.from("tasks").select("*").order("created_at", { ascending: false });
      return (data ?? []) as unknown as Task[];
    },
  });

  const createTask = useMutation({
    mutationFn: async (title: string) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("tasks").insert({ user_id: u.user!.id, title, status: "pending" });
      if (error) throw error;
    },
    onSuccess: () => { setNewTitle(""); qc.invalidateQueries({ queryKey: ["tasks"] }); },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Task["status"] }) => {
      const { error } = await supabase.from("tasks").update({
        status,
        completed_at: status === "completed" ? new Date().toISOString() : null,
      }).eq("id", id);
      if (error) throw error;
      if (status === "completed") {
        const { data: u } = await supabase.auth.getUser();
        await supabase.from("activity_log").insert({ user_id: u.user!.id, kind: "task_completed", meta: { task_id: id } });
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Tasks</h1>
          <p className="mt-1 text-sm text-muted-foreground">Drag-free kanban — click an arrow to move a task between columns.</p>
        </div>
        <form
          className="flex w-full max-w-sm gap-2"
          onSubmit={(e) => { e.preventDefault(); if (newTitle.trim()) createTask.mutate(newTitle.trim()); else toast.error("Title required"); }}
        >
          <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Quick add a task…" />
          <Button type="submit" size="icon" className="bg-accent text-accent-foreground hover:bg-accent/90"><Plus className="h-4 w-4" /></Button>
        </form>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          return (
            <section key={col.key} className="surface-card flex flex-col">
              <header className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className={`text-sm font-medium ${col.accent}`}>{col.label}</h2>
                <span className="text-xs text-muted-foreground">{colTasks.length}</span>
              </header>
              <ul className="space-y-2 p-3">
                {colTasks.length === 0 && <li className="py-6 text-center text-xs text-muted-foreground">—</li>}
                {colTasks.map((t) => (
                  <li key={t.id} className="group rounded-md border border-border bg-background/60 p-3 transition-colors hover:border-gold">
                    <div className="flex items-start gap-2">
                      <GripVertical className="mt-0.5 h-3.5 w-3.5 text-muted-foreground/50" />
                      <div className="flex-1">
                        <div className="text-sm font-medium">{t.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                          {t.subject && <span className="rounded-full bg-secondary px-1.5 py-0.5">{t.subject}</span>}
                          <span className={`rounded-full px-1.5 py-0.5 ${t.priority === "high" ? "bg-accent/30 text-gold" : "bg-secondary"}`}>{t.priority}</span>
                          {t.deadline && <span>{format(new Date(t.deadline), "d MMM")}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      {col.key !== "pending" && <button onClick={() => updateStatus.mutate({ id: t.id, status: prevStatus(col.key) })} className="rounded px-1.5 text-xs text-muted-foreground hover:text-foreground">←</button>}
                      {col.key !== "completed" && <button onClick={() => updateStatus.mutate({ id: t.id, status: nextStatus(col.key) })} className="rounded px-1.5 text-xs text-muted-foreground hover:text-foreground">→</button>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function nextStatus(s: Task["status"]): Task["status"] {
  return s === "pending" ? "in_progress" : "completed";
}
function prevStatus(s: Task["status"]): Task["status"] {
  return s === "completed" ? "in_progress" : "pending";
}
