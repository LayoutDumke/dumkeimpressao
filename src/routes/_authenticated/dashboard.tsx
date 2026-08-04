import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useServicos, type Servico } from "@/lib/dados";
import {
  KANBAN_STATUS,
  MESES,
  fmtMoeda,
  fmtNum,
  hojeISO,
  statusInfo,
  statusLabel,
} from "@/lib/dominio";
import { Skeleton } from "@/components/ui/skeleton";
import { ClipboardList, CalendarDays, Timer, PackageCheck, Ruler, DollarSign } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard de produção — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Serviços do dia e do mês, pedidos em andamento, metros quadrados impressos e gráficos de produção.",
      },
      { property: "og:title", content: "Dashboard de produção — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Indicadores de produção da gráfica em tempo real.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: servicos, isLoading } = useServicos();
  const hoje = hojeISO();
  const mesAtual = hoje.slice(0, 7);

  const m = useMemo(() => {
    const lista: Servico[] = servicos ?? [];
    const doDia = lista.filter((s) => s.data_entrada === hoje);
    const doMes = lista.filter((s) => s.data_entrada.startsWith(mesAtual));
    const andamento = lista.filter((s) => !["entregue", "cancelado"].includes(s.status));
    const entregues = doMes.filter((s) => s.status === "entregue");
    const area = doMes.reduce((t, s) => t + Number(s.area ?? 0), 0);
    const valor = doMes.reduce((t, s) => t + Number(s.valor ?? 0), 0);

    const dias: { dia: string; m2: number; pedidos: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(`${hoje}T12:00:00`);
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const doIso = lista.filter((s) => s.data_entrada === iso);
      dias.push({
        dia: iso.slice(8, 10) + "/" + iso.slice(5, 7),
        m2: Number(doIso.reduce((t, s) => t + Number(s.area ?? 0), 0).toFixed(2)),
        pedidos: doIso.length,
      });
    }

    const meses = MESES.map((nome, idx) => ({ mes: nome.slice(0, 3), m2: 0, idx }));
    const ano = hoje.slice(0, 4);
    lista.forEach((s) => {
      if (!s.data_entrada.startsWith(ano)) return;
      const i = Number(s.data_entrada.slice(5, 7)) - 1;
      const alvo = meses[i];
      if (alvo) alvo.m2 = Number((alvo.m2 + Number(s.area ?? 0)).toFixed(2));
    });

    const porStatus = KANBAN_STATUS.map((st) => ({
      status: st,
      total: lista.filter((s) => s.status === st).length,
    }));

    return {
      doDia: doDia.length,
      doMes: doMes.length,
      andamento: andamento.length,
      entregues: entregues.length,
      area,
      valor,
      pecas: doMes.reduce((t, s) => t + (s.quantidade ?? 0), 0),
      dias,
      meses,
      porStatus,
      ano,
    };
  }, [servicos, hoje, mesAtual]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      </div>
    );
  }

  const cards = [
    { titulo: "Serviços hoje", valor: String(m.doDia), icon: ClipboardList, nota: "entradas do dia" },
    { titulo: "Serviços no mês", valor: String(m.doMes), icon: CalendarDays, nota: "mês corrente" },
    { titulo: "Em andamento", valor: String(m.andamento), icon: Timer, nota: "ainda na produção" },
    { titulo: "Entregues no mês", valor: String(m.entregues), icon: PackageCheck, nota: "finalizados" },
    { titulo: "Metros impressos", valor: `${fmtNum(m.area)} m²`, icon: Ruler, nota: "no mês" },
    { titulo: "Valor produzido", valor: fmtMoeda(m.valor), icon: DollarSign, nota: `${m.pecas} peças no mês` },
  ];

  return (
    <div className="space-y-6">
      <header>
        <span className="label-caps">Visão geral</span>
        <h1 className="font-display text-3xl font-extrabold">Dashboard de produção</h1>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <div key={c.titulo} className="panel p-5">
            <div className="flex items-start justify-between">
              <span className="label-caps">{c.titulo}</span>
              <c.icon className="size-4 text-primary" aria-hidden />
            </div>
            <p className="num mt-3 text-3xl font-semibold">{c.valor}</p>
            <p className="mt-1 text-xs text-muted-foreground">{c.nota}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-lg font-semibold">Produção diária (m² — últimos 14 dias)</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={m.dias}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="dia" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    color: "var(--popover-foreground)",
                  }}
                />
                <Line type="monotone" dataKey="m2" stroke="var(--chart-1)" strokeWidth={2} dot={false} name="m²" />
                <Line type="monotone" dataKey="pedidos" stroke="var(--chart-3)" strokeWidth={2} dot={false} name="Pedidos" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-lg font-semibold">Produção mensal (m² — {m.ano})</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={m.meses}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="mes" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    color: "var(--popover-foreground)",
                  }}
                />
                <Bar dataKey="m2" fill="var(--chart-1)" radius={[4, 4, 0, 0]} name="m²" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-semibold">Pedidos por etapa</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {m.porStatus.map((s) => (
            <div key={s.status} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${statusInfo(s.status).dot}`} />
                <span className="text-xs text-muted-foreground">{statusLabel(s.status)}</span>
              </div>
              <p className="num mt-2 text-2xl font-semibold">{s.total}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
