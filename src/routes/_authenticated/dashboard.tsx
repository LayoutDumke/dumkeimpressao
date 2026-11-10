import { RelatorioRetrabalho } from "@/components/RelatorioRetrabalho";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useServicos, type Servico } from "@/lib/dados";
import {
  KANBAN_STATUS,
  MESES,
  fmtData,
  fmtMoeda,
  fmtNum,
  hojeISO,
  materialLabel,
  prazoInfo,
  statusInfo,
  statusLabel,
} from "@/lib/dominio";
import { addDias, agrupar, noIntervalo, totais, variacao } from "@/lib/analise";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  ClipboardList,
  DollarSign,
  Flame,
  PackageCheck,
  Ruler,
  Timer,
  Receipt,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard de produção — Dumke Outdoors" },
      {
        name: "description",
        content: "Indicadores por período, prazos, produção por material, máquina e operador.",
      },
      { property: "og:title", content: "Dashboard de produção — Dumke Outdoors" },
      { property: "og:description", content: "Torre de controle da produção da gráfica." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const PERIODOS = [
  { v: "hoje", l: "Hoje" },
  { v: "7d", l: "7 dias" },
  { v: "30d", l: "30 dias" },
  { v: "mes", l: "Este mês" },
  { v: "ano", l: "Este ano" },
] as const;
type Periodo = (typeof PERIODOS)[number]["v"];

const CORES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const tip = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    color: "var(--popover-foreground)",
  },
};

function intervalo(p: Periodo, hoje: string) {
  if (p === "hoje") return { ini: hoje, fim: hoje, ant: [addDias(hoje, -1), addDias(hoje, -1)] };
  if (p === "7d") return { ini: addDias(hoje, -6), fim: hoje, ant: [addDias(hoje, -13), addDias(hoje, -7)] };
  if (p === "30d") return { ini: addDias(hoje, -29), fim: hoje, ant: [addDias(hoje, -59), addDias(hoje, -30)] };
  if (p === "mes") {
    const ini = hoje.slice(0, 8) + "01";
    const antIni = addDias(ini, -1).slice(0, 8) + "01";
    const dia = Number(hoje.slice(8, 10));
    return { ini, fim: hoje, ant: [antIni, addDias(antIni, dia - 1)] };
  }
  const ano = Number(hoje.slice(0, 4));
  return { ini: `${ano}-01-01`, fim: hoje, ant: [`${ano - 1}-01-01`, `${ano - 1}${hoje.slice(4)}`] };
}

function Dashboard() {
  const { data: servicos, isLoading } = useServicos();
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const hoje = hojeISO();

  const m = useMemo(() => {
    const lista: Servico[] = servicos ?? [];
    const { ini, fim, ant } = intervalo(periodo, hoje);
    const atual = lista.filter((s) => noIntervalo(s, ini, fim));
    const anterior = lista.filter((s) => noIntervalo(s, ant[0]!, ant[1]!));
    const t = totais(atual);
    const ta = totais(anterior);

    const abertos = lista.filter((s) => !["entregue", "cancelado"].includes(s.status));
    const atrasados = abertos.filter((s) => (prazoInfo(s.previsao_entrega, s.status)?.dias ?? 1) < 0);
    const venceHoje = abertos.filter((s) => prazoInfo(s.previsao_entrega, s.status)?.dias === 0);
    const amanha = abertos.filter((s) => prazoInfo(s.previsao_entrega, s.status)?.dias === 1);
    const criticos = abertos.filter((s) => s.prioridade === "critico" || s.prioridade === "urgente");

    // evolução
    let evolucao: { x: string; m2: number; valor: number; pedidos: number }[] = [];
    if (periodo === "ano") {
      evolucao = MESES.slice(0, Number(hoje.slice(5, 7))).map((nome, i) => {
        const mm = `${hoje.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
        const d = atual.filter((s) => s.data_entrada.startsWith(mm));
        const tt = totais(d);
        return { x: nome.slice(0, 3), m2: +tt.area.toFixed(2), valor: +tt.valor.toFixed(2), pedidos: d.length };
      });
    } else {
      const inicio = periodo === "hoje" ? addDias(hoje, -6) : ini;
      for (let d = inicio; d <= fim; d = addDias(d, 1)) {
        const doDia = lista.filter((s) => s.data_entrada === d);
        const tt = totais(doDia);
        evolucao.push({ x: d.slice(8, 10) + "/" + d.slice(5, 7), m2: +tt.area.toFixed(2), valor: +tt.valor.toFixed(2), pedidos: doDia.length });
      }
    }

    return {
      t,
      ta,
      abertos: abertos.length,
      atrasados,
      venceHoje,
      amanha,
      criticos,
      evolucao,
      materiais: agrupar(atual, (s) => materialLabel(s.material, s.material_outro)).slice(0, 6),
      maquinas: agrupar(atual, (s) => s.maquinas?.nome ?? "Sem máquina").slice(0, 8),
      operadores: agrupar(atual, (s) => s.operadores?.nome ?? "Sem operador").slice(0, 8),
      clientes: agrupar(atual, (s) => s.clientes?.nome ?? "—").sort((a, b) => b.valor - a.valor).slice(0, 5),
      porStatus: KANBAN_STATUS.map((st) => ({ status: st, total: lista.filter((s) => s.status === st).length })),
    };
  }, [servicos, periodo, hoje]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      </div>
    );
  }

  const cards = [
    { titulo: "Pedidos", valor: String(m.t.pedidos), atual: m.t.pedidos, ant: m.ta.pedidos, icon: ClipboardList },
    { titulo: "Metros impressos", valor: `${fmtNum(m.t.area)} m²`, atual: m.t.area, ant: m.ta.area, icon: Ruler },
    { titulo: "Faturamento", valor: fmtMoeda(m.t.valor), atual: m.t.valor, ant: m.ta.valor, icon: DollarSign },
    { titulo: "Ticket médio", valor: fmtMoeda(m.t.ticket), atual: m.t.ticket, ant: m.ta.ticket, icon: Receipt },
    { titulo: "Entregues", valor: String(m.t.entregues), atual: m.t.entregues, ant: m.ta.entregues, icon: PackageCheck },
    { titulo: "Peças", valor: fmtNum(m.t.pecas, 0), atual: m.t.pecas, ant: m.ta.pecas, icon: ClipboardList },
    { titulo: "Preço médio m²", valor: fmtMoeda(m.t.precoM2), atual: m.t.precoM2, ant: m.ta.precoM2, icon: Ruler },
    { titulo: "Em andamento", valor: String(m.abertos), icon: Timer },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="label-caps">Torre de controle</span>
          <h1 className="font-display text-3xl font-extrabold">Dashboard de produção</h1>
        </div>
        <div className="flex flex-wrap gap-1 rounded-md border border-border bg-card p-1">
          {PERIODOS.map((p) => (
            <Button
              key={p.v}
              size="sm"
              variant={periodo === p.v ? "default" : "ghost"}
              onClick={() => setPeriodo(p.v)}
            >
              {p.l}
            </Button>
          ))}
        </div>
      </header>

      <RelatorioRetrabalho {...intervalo(periodo, hoje)} servicos={servicos ?? []} compacto />

      {/* Alertas de prazo */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Alerta titulo="Atrasados" lista={m.atrasados} icon={AlertTriangle} cor="text-st-cancelado border-st-cancelado/40 bg-st-cancelado/10" />
        <Alerta titulo="Vencem hoje" lista={m.venceHoje} icon={CalendarClock} cor="text-st-acabamento border-st-acabamento/40 bg-st-acabamento/10" />
        <Alerta titulo="Vencem amanhã" lista={m.amanha} icon={CalendarClock} cor="text-st-impressao border-st-impressao/40 bg-st-impressao/10" />
        <Alerta titulo="Urgentes / críticos" lista={m.criticos} icon={Flame} cor="text-st-cancelado border-st-cancelado/40 bg-st-cancelado/5" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const v = c.ant !== undefined ? variacao(c.atual!, c.ant) : null;
          return (
            <div key={c.titulo} className="panel p-5">
              <div className="flex items-start justify-between">
                <span className="label-caps">{c.titulo}</span>
                <c.icon className="size-4 text-primary" aria-hidden />
              </div>
              <p className="num mt-3 text-2xl font-semibold">{c.valor}</p>
              {v === null ? (
                <p className="mt-1 text-xs text-muted-foreground">ainda na produção</p>
              ) : (
                <p className={`mt-1 flex items-center gap-1 text-xs ${v >= 0 ? "text-st-entregue" : "text-st-cancelado"}`}>
                  {v >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
                  {fmtNum(Math.abs(v), 0)}% <span className="text-muted-foreground">vs. período anterior</span>
                </p>
              )}
            </div>
          );
        })}
      </div>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-semibold">Evolução da produção</h2>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={m.evolucao}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="x" stroke="var(--muted-foreground)" fontSize={11} />
              <YAxis yAxisId="a" stroke="var(--muted-foreground)" fontSize={11} />
              <YAxis yAxisId="b" orientation="right" stroke="var(--muted-foreground)" fontSize={11} />
              <Tooltip {...tip} />
              <Area yAxisId="a" type="monotone" dataKey="m2" name="m²" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.2} strokeWidth={2} />
              <Area yAxisId="b" type="monotone" dataKey="valor" name="R$" stroke="var(--chart-3)" fill="var(--chart-3)" fillOpacity={0.1} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="panel p-5">
          <h2 className="font-display text-lg font-semibold">Mix de materiais (m²)</h2>
          {m.materiais.length === 0 ? (
            <Vazio />
          ) : (
            <div className="mt-2 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={m.materiais.map((x) => ({ ...x, area: +x.area.toFixed(2) }))} dataKey="area" nameKey="chave" innerRadius={50} outerRadius={85} paddingAngle={2}>
                    {m.materiais.map((_, i) => (
                      <Cell key={i} fill={CORES[i % CORES.length]} />
                    ))}
                  </Pie>
                  <Tooltip {...tip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-2 space-y-1 text-xs">
            {m.materiais.map((x, i) => (
              <li key={x.chave} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="size-2 rounded-full" style={{ background: CORES[i % CORES.length] }} />
                  {x.chave}
                </span>
                <span className="num">{fmtNum(x.area)} m²</span>
              </li>
            ))}
          </ul>
        </section>

        <BarrasH titulo="Produção por máquina (m²)" dados={m.maquinas} cor="var(--chart-2)" />
        <BarrasH titulo="Produção por operador (m²)" dados={m.operadores} cor="var(--chart-4)" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-lg font-semibold">Top 5 clientes do período</h2>
          {m.clientes.length === 0 ? (
            <Vazio />
          ) : (
            <ul className="mt-4 space-y-3">
              {m.clientes.map((c, i) => {
                const max = m.clientes[0]?.valor || 1;
                return (
                  <li key={c.chave}>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{i + 1}. {c.chave}</span>
                      <span className="num">{fmtMoeda(c.valor)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${(c.valor / max) * 100}%` }} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{c.pedidos} pedidos · {fmtNum(c.area)} m²</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-lg font-semibold">Funil da produção (agora)</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {m.porStatus.map((s) => (
              <Link key={s.status} to="/quadro" className="rounded-md border border-border bg-card p-4 transition-colors hover:border-primary">
                <div className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${statusInfo(s.status).dot}`} />
                  <span className="text-xs text-muted-foreground">{statusLabel(s.status)}</span>
                </div>
                <p className="num mt-2 text-2xl font-semibold">{s.total}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Vazio() {
  return <p className="mt-8 text-center text-sm text-muted-foreground">Sem dados neste período.</p>;
}

function BarrasH({ titulo, dados, cor }: { titulo: string; dados: { chave: string; area: number }[]; cor: string }) {
  return (
    <section className="panel p-5">
      <h2 className="font-display text-lg font-semibold">{titulo}</h2>
      {dados.length === 0 ? (
        <Vazio />
      ) : (
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados.map((d) => ({ ...d, area: +d.area.toFixed(2) }))} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis type="number" stroke="var(--muted-foreground)" fontSize={11} />
              <YAxis type="category" dataKey="chave" width={90} stroke="var(--muted-foreground)" fontSize={11} />
              <Tooltip {...tip} />
              <Bar dataKey="area" name="m²" fill={cor} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function Alerta({
  titulo,
  lista,
  icon: Icon,
  cor,
}: {
  titulo: string;
  lista: Servico[];
  icon: typeof AlertTriangle;
  cor: string;
}) {
  return (
    <div className={`rounded-lg border p-4 ${cor}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide">{titulo}</span>
        <Icon className="size-4" />
      </div>
      <p className="num mt-1 text-3xl font-bold">{lista.length}</p>
      <ul className="mt-2 space-y-0.5 text-xs text-foreground/80">
        {lista.slice(0, 3).map((s) => (
          <li key={s.id} className="truncate">
            <Link to="/os/$id" params={{ id: s.id }} className="hover:underline">
              #{s.numero_pedido} · {s.clientes?.nome ?? "—"} · {fmtData(s.previsao_entrega)}
            </Link>
          </li>
        ))}
        {lista.length > 3 && <li className="text-muted-foreground">+{lista.length - 3} outros</li>}
      </ul>
    </div>
  );
}
