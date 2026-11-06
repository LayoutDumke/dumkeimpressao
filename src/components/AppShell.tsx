import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { EMPRESA } from "@/lib/dominio";
import { cn } from "@/lib/utils";
import { PlacarCoca } from "@/components/PlacarCoca";
import {
  LayoutDashboard,
  ClipboardList,
  KanbanSquare,
  FileBarChart,
  Users,
  LogOut,
  Package,
  Printer,
  ShieldCheck,
  Menu,
  X,
  Sparkles,
} from "lucide-react";

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/servicos", label: "Serviços", icon: ClipboardList },
  { to: "/quadro", label: "Quadro", icon: KanbanSquare },
  { to: "/impressor", label: "Impressor", icon: Printer },
  { to: "/estoque", label: "Estoque", icon: Package },
  { to: "/assistente", label: "Assistente", icon: Sparkles },
  { to: "/relatorios", label: "Relatórios", icon: FileBarChart },
  { to: "/cadastros", label: "Cadastros", icon: Users },
  { to: "/usuarios", label: "Usuários", icon: ShieldCheck },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user;
      if (!u) return;
      setNome((u.user_metadata?.["nome"] as string) || u.email || "Usuário");
    });
  }, []);

  useEffect(() => setAberto(false), [pathname]);

  async function sair() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background lg:flex">
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface px-4 py-3 lg:hidden">
        <div>
          <p className="label-caps">Produção</p>
          <p className="font-display text-sm font-bold">{EMPRESA}</p>
        </div>
        <Button variant="outline" size="icon" onClick={() => setAberto((v) => !v)} aria-label="Menu">
          {aberto ? <X className="size-4" /> : <Menu className="size-4" />}
        </Button>
      </header>

      <aside
        className={cn(
          "no-print z-20 w-full shrink-0 border-b border-border bg-surface lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:border-r lg:border-b-0",
          aberto ? "block" : "hidden lg:block",
        )}
      >
        <div className="hidden px-5 py-6 lg:block">
          <p className="label-caps">Controle de produção</p>
          <p className="font-display text-lg leading-tight font-extrabold">{EMPRESA}</p>
        </div>
        <nav className="flex flex-col gap-1 p-3">
          {nav.map((item) => {
            const ativo = pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  ativo
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <item.icon className="size-4" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border p-3 lg:absolute lg:bottom-0 lg:w-60">
          <p className="truncate px-2 text-xs text-muted-foreground">{nome}</p>
          <Button variant="ghost" className="mt-1 w-full justify-start gap-3 text-sm" onClick={sair}>
            <LogOut className="size-4" aria-hidden /> Sair
          </Button>
          <PlacarCoca />
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
