import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { EMPRESA } from "@/lib/dominio";
import { LayoutDashboard, Printer, Ruler, FileBarChart, KanbanSquare } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Dumke Outdoors — Sistema de Controle de Serviços" },
      {
        name: "description",
        content:
          "Controle de pedidos de impressão digital da Dumke Outdoors: produção, metros quadrados, quadro de produção e relatórios diários e mensais.",
      },
      { property: "og:title", content: "Dumke Outdoors — Sistema de Controle de Serviços" },
      {
        property: "og:description",
        content: "Pedidos, produção, m² e relatórios de impressão digital em um só lugar.",
      },
    ],
  }),
  component: Landing,
});

const recursos = [
  { icon: LayoutDashboard, titulo: "Dashboard", texto: "Serviços do dia, do mês, m² impressos e gráficos de produção." },
  { icon: Printer, titulo: "Pedidos", texto: "Cadastro completo com cliente, material, medidas, máquina e operador." },
  { icon: KanbanSquare, titulo: "Quadro de produção", texto: "Arraste os cartões entre entrada, arte, impressão, acabamento e entrega." },
  { icon: FileBarChart, titulo: "Relatórios", texto: "Diário e mensal com exportação em PDF, Excel e impressão." },
];

function Landing() {
  const [logado, setLogado] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setLogado(!!data.session));
  }, []);

  return (
    <main className="min-h-screen bg-background bg-grid [background-size:44px_44px]">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
        <span className="label-caps">Sistema de controle de produção</span>
        <h1 className="mt-3 font-display text-5xl leading-[0.95] font-extrabold sm:text-6xl">
          {EMPRESA}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">
          Do pedido na bancada até a entrega: acompanhe cada serviço de impressão digital, os metros
          quadrados produzidos e a produção da equipe em tempo real.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="font-display tracking-wide">
            <Link to={logado ? "/dashboard" : "/auth"}>
              {logado ? "Abrir o sistema" : "Entrar no sistema"}
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/quadro">Quadro de produção</Link>
          </Button>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {recursos.map((r) => (
            <div key={r.titulo} className="panel p-5">
              <r.icon className="size-5 text-primary" aria-hidden />
              <h2 className="mt-3 font-display text-lg font-semibold">{r.titulo}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{r.texto}</p>
            </div>
          ))}
        </div>

        <p className="mt-12 flex items-center gap-2 text-xs text-muted-foreground">
          <Ruler className="size-3.5" aria-hidden /> Área em m² calculada automaticamente a partir de
          largura × altura × quantidade.
        </p>
      </div>
    </main>
  );
}

