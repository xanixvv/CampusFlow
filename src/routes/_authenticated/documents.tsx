import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { addDocument, deleteDocument } from "@/lib/documents.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, FileText, Sparkles, CalendarClock, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({ meta: [{ title: "Documents · CampusFlow AI" }] }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: async () => {
      const { data } = await supabase.from("documents").select("*, deadlines(id, title, due_at)").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const del = useServerFn(deleteDocument);
  const removeMutation = useMutation({
    mutationFn: async (id: string) => del({ data: { id } }),
    onSuccess: () => { toast.success("Document removed"); qc.invalidateQueries({ queryKey: ["documents"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); },
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Documents</h1>
          <p className="mt-1 text-sm text-muted-foreground">Notices, syllabi, and notes — everything your AI Study Buddy can search.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button className="bg-accent text-accent-foreground hover:bg-accent/90"><Plus className="mr-2 h-4 w-4" /> Add document</Button></DialogTrigger>
          <AddDocumentDialog onDone={() => setOpen(false)} />
        </Dialog>
      </header>

      {isLoading ? (
        <div className="surface-card p-10 text-center text-sm text-muted-foreground">Loading…</div>
      ) : docs.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {docs.map((d) => {
            const deadlines = (d.deadlines as Array<{ id: string; title: string; due_at: string }> | null) ?? [];
            return (
              <article key={d.id} className="surface-card flex flex-col p-5">
                <header className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary"><FileText className="h-4 w-4 text-gold" /></div>
                    <div>
                      <h3 className="line-clamp-1 font-medium">{d.title}</h3>
                      <div className="text-xs text-muted-foreground">{d.subject ?? "—"} · {d.doc_kind ?? "other"} · {format(new Date(d.created_at as string), "d MMM")}</div>
                    </div>
                  </div>
                  <button onClick={() => removeMutation.mutate(d.id as string)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                </header>
                {d.ai_summary && (
                  <div className="mt-3 rounded-md border border-border bg-background/50 p-3 text-xs text-muted-foreground">
                    <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-gold"><Sparkles className="h-3 w-3" /> AI summary</div>
                    {d.ai_summary}
                  </div>
                )}
                {deadlines.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {deadlines.slice(0, 3).map((dl) => (
                      <div key={dl.id} className="flex items-center gap-2 text-xs">
                        <CalendarClock className="h-3 w-3 text-gold" />
                        <span className="flex-1 truncate">{dl.title}</span>
                        <span className="text-muted-foreground">{format(new Date(dl.due_at), "d MMM")}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="surface-card p-12 text-center">
      <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
      <h3 className="mt-4 font-display text-xl">No documents yet</h3>
      <p className="mt-1 text-sm text-muted-foreground">Add your first syllabus or notice — CampusFlow will index it and pull out the deadlines for you.</p>
    </div>
  );
}

function AddDocumentDialog({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const add = useServerFn(addDocument);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [kind, setKind] = useState<"notice" | "assignment" | "syllabus" | "notes" | "exam_schedule" | "other">("notice");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);

  return (
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">Add a document</DialogTitle>
        <p className="text-sm text-muted-foreground">Paste the contents — notice, syllabus, assignment brief, or notes. AI will extract deadlines automatically.</p>
      </DialogHeader>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2 col-span-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="DBMS Mid-Sem Notice" /></div>
          <div className="space-y-2"><Label>Subject (optional)</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="DBMS" /></div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="notice">Notice</SelectItem>
                <SelectItem value="assignment">Assignment</SelectItem>
                <SelectItem value="syllabus">Syllabus</SelectItem>
                <SelectItem value="notes">Lecture notes</SelectItem>
                <SelectItem value="exam_schedule">Exam schedule</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Content</Label>
          <Textarea rows={10} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Paste notice / syllabus text here…" className="font-mono text-xs" />
          <p className="text-[11px] text-muted-foreground">{content.length} chars. The AI reads dates and produces deadlines, study plans, and insights.</p>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button
          className="bg-accent text-accent-foreground hover:bg-accent/90"
          disabled={loading || !title || content.length < 20}
          onClick={async () => {
            setLoading(true);
            try {
              const res = await add({ data: { title, subject: subject || undefined, doc_kind: kind, content } });
              toast.success(`Indexed. ${res.deadlines_found} deadlines extracted.`);
              qc.invalidateQueries({ queryKey: ["documents"] });
              qc.invalidateQueries({ queryKey: ["dashboard"] });
              onDone();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed");
            } finally { setLoading(false); }
          }}
        >
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Index with AI
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
