import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Send, CheckCircle2, ExternalLink } from "lucide-react";
import { toast } from "sonner";

const TIMEZONES = [
  "UTC", "Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Asia/Shanghai",
  "Europe/London", "Europe/Berlin", "Europe/Paris", "America/New_York", "America/Chicago",
  "America/Los_Angeles", "Australia/Sydney",
];

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings · CampusFlow AI" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["profile-full"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("profiles").select("*").eq("id", u.user!.id).single();
      return data;
    },
  });

  const [form, setForm] = useState({
    full_name: "", university: "", branch: "", year: "", timezone: "UTC", telegram_chat_id: "",
  });

  useEffect(() => {
    if (profile) setForm({
      full_name: profile.full_name ?? "", university: profile.university ?? "",
      branch: profile.branch ?? "", year: profile.year ?? "",
      timezone: profile.timezone ?? "UTC", telegram_chat_id: profile.telegram_chat_id ?? "",
    });
  }, [profile]);

  async function save() {
    const { error } = await supabase.from("profiles").update(form).eq("id", profile!.id);
    if (error) toast.error(error.message);
    else { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["profile"] }); qc.invalidateQueries({ queryKey: ["profile-full"] }); }
  }

  async function toggleGoogle() {
    const next = !profile?.google_calendar_connected;
    await supabase.from("profiles").update({ google_calendar_connected: next }).eq("id", profile!.id);
    qc.invalidateQueries({ queryKey: ["profile-full"] });
    toast.success(next ? "Google Calendar marked as connected (demo)" : "Disconnected");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 md:px-8">
      <header>
        <h1 className="font-display text-4xl">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tune your profile, timezone, and integrations.</p>
      </header>

      <section className="surface-card p-6">
        <h2 className="font-display text-xl">Profile</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Full name" value={form.full_name} onChange={(v) => setForm({ ...form, full_name: v })} />
          <Field label="University" value={form.university} onChange={(v) => setForm({ ...form, university: v })} placeholder="IIT Bombay" />
          <Field label="Branch" value={form.branch} onChange={(v) => setForm({ ...form, branch: v })} placeholder="Computer Science" />
          <Field label="Year" value={form.year} onChange={(v) => setForm({ ...form, year: v })} placeholder="3rd year" />
          <div className="space-y-2 md:col-span-2">
            <Label>Timezone</Label>
            <Select value={form.timezone} onValueChange={(v) => setForm({ ...form, timezone: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TIMEZONES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">All deadlines and reminders are interpreted in this timezone.</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end"><Button onClick={save} className="bg-accent text-accent-foreground hover:bg-accent/90">Save profile</Button></div>
      </section>

      <section className="surface-card p-6">
        <h2 className="font-display text-xl">Integrations</h2>
        <p className="mt-1 text-sm text-muted-foreground">Connect external tools so CampusFlow can push deadlines and reminders out to you.</p>

        <div className="mt-5 space-y-3">
          <IntegrationRow
            title="Google Calendar"
            description="Auto-create calendar events for every extracted deadline and study block."
            icon={<Calendar className="h-5 w-5 text-gold" />}
            connected={!!profile?.google_calendar_connected}
            onToggle={toggleGoogle}
            stub
          />
          <div className="rounded-lg border border-border bg-background/50 p-4">
            <div className="flex items-start gap-3">
              <Send className="mt-0.5 h-5 w-5 text-gold" />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <div className="font-medium">Telegram bot</div>
                  {profile?.telegram_chat_id ? <span className="flex items-center gap-1 text-xs text-gold"><CheckCircle2 className="h-3 w-3" /> Linked</span> : <span className="text-xs text-muted-foreground">Not linked</span>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Paste your Telegram chat ID. Find it by messaging @userinfobot on Telegram.</p>
                <div className="mt-3 flex gap-2">
                  <Input value={form.telegram_chat_id} onChange={(e) => setForm({ ...form, telegram_chat_id: e.target.value })} placeholder="e.g. 123456789" />
                  <Button variant="outline" onClick={save}>Save</Button>
                </div>
                <a href="https://t.me/userinfobot" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                  Get chat ID <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="surface-card p-6">
        <h2 className="font-display text-xl">Demo mode</h2>
        <p className="mt-1 text-sm text-muted-foreground">A realistic set of engineering-student docs, deadlines, tasks, and analytics was seeded on your first visit. Add your own anytime from the Documents page.</p>
      </section>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="space-y-2"><Label>{label}</Label><Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></div>
  );
}

function IntegrationRow({ title, description, icon, connected, onToggle, stub }: {
  title: string; description: string; icon: React.ReactNode; connected: boolean; onToggle: () => void; stub?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-background/50 p-4">
      <div className="mt-0.5">{icon}</div>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <div className="font-medium">{title}</div>
          {connected ? <span className="flex items-center gap-1 text-xs text-gold"><CheckCircle2 className="h-3 w-3" /> Connected</span> : <span className="text-xs text-muted-foreground">Not connected</span>}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{description}{stub && " (Demo toggle — OAuth flow ships next.)"}</p>
        <Button onClick={onToggle} variant="outline" size="sm" className="mt-3">{connected ? "Disconnect" : "Connect"}</Button>
      </div>
    </div>
  );
}
