import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  LayoutDashboard, FileText, MessagesSquare, ListTodo, BarChart3, Settings, LogOut, Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const NAV = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard },
  { to: "/documents", label: "Documents", icon: FileText },
  { to: "/study-buddy", label: "Study Buddy", icon: MessagesSquare },
  { to: "/tasks", label: "Tasks", icon: ListTodo },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return null;
      const { data: p } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
      return { ...p, email: data.user.email };
    },
  });

  return (
    <div className="flex min-h-screen bg-background bg-grain">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar px-3 py-5 md:flex">
        <Link to="/app" className="mb-8 flex items-center gap-2 px-2">
          <div className="grid h-8 w-8 place-items-center rounded-md bg-accent text-accent-foreground font-display text-lg">C</div>
          <div>
            <div className="font-display text-base leading-none">CampusFlow</div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">AI</div>
          </div>
        </Link>

        <nav className="flex-1 space-y-0.5">
          {NAV.map((item) => {
            const active = item.to === "/app" ? pathname === "/app" : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                }`}
              >
                <item.icon className="h-4 w-4" />{item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-3 rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Sparkles className="h-3 w-3 text-gold" /> Lovable AI</div>
          <p className="mt-1 text-xs text-muted-foreground">Gemini powers all of CampusFlow's understanding — no API key needed.</p>
        </div>

        <button
          onClick={async () => {
            await queryClient.cancelQueries();
            queryClient.clear();
            await supabase.auth.signOut();
            navigate({ to: "/auth", replace: true });
          }}
          className="mt-3 flex items-center gap-2 rounded-md px-2.5 py-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur md:px-8">
          <div className="md:hidden">
            <Link to="/app" className="font-display text-base">CampusFlow<span className="text-gold"> AI</span></Link>
          </div>
          <div className="hidden text-xs text-muted-foreground md:block">{greeting()}, <span className="text-foreground">{profile?.full_name || profile?.email?.split("@")[0] || "student"}</span></div>
          <div className="flex items-center gap-3">
            <div className="hidden text-xs text-muted-foreground md:block">{profile?.timezone ?? "UTC"}</div>
            <div className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-xs">
              {(profile?.full_name || profile?.email || "U").slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden">{children}</main>
        {/* Mobile bottom nav */}
        <nav className="sticky bottom-0 z-10 grid grid-cols-6 border-t border-border bg-background md:hidden">
          {NAV.map((item) => {
            const active = item.to === "/app" ? pathname === "/app" : pathname.startsWith(item.to);
            return (
              <Link key={item.to} to={item.to} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] ${active ? "text-gold" : "text-muted-foreground"}`}>
                <item.icon className="h-4 w-4" />{item.label.split(" ")[0]}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
