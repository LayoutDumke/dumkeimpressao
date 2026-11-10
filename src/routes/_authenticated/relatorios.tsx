import { RelatorioRetrabalho } from "@/components/RelatorioRetrabalho";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServicos, type Servico } from "@/lib/dados";
import {
  MATERIAIS,
  MESES,
  STATUS_LIST,
  fmtData,
  fmtMoeda,
  fmtNum,
  hojeISO,
  materialLabel,
  statusLabel,
  EMPRESA,
} from "@/lib/dominio";
import { agrupar, totais, type Agregado } from "@/lib/analise";
import { exportarExcelAbas, exportarPDF } from "@/lib/exportar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileDown, Printer, Sheet } from "lucide-react";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios de produção — Dumke Outdoors" },
      {
        name: "description",
        content: "Relatórios diário, mensal e por período com filtros, resumos por material, máquina, operador e cliente.",
      },
      { property: "og:title", content: "Relatórios de produção — Dumke Outdoors" },
      { property: "og:description", content: "Relatórios completos com exportação em PDF e Excel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Relatorios,
});

const COLUNAS = ["Pedido", "OS", "Cliente", "Material", "Medidas", "Qtd", "m²", "Máquina", "Operador", "Entrada", "Entrega", "Status", "Valor"];
const TODOS = "__todos";

function Relatorios() {
  const { data: servicos } = useServicos();
  const hoje = hojeISO();
  const [aba, setAba] = useState("mensal");
  const [dia, setDia] = useState(hoje);
  const [mes, setMes] = useState(hoje.slice(5, 7));
  const [ano, setAno] = useState(hoje.slice(0, 4));
  const [ini, setIni] = useState(hoje.slice(0, 8) + "01");
  const [fim, setFim] = useState(hoje);
  const [fStatus, setFStatus] = useState(TODOS);
  const [fMaterial, setFMaterial] = useState(TODOS);
  const [fMaquina, setFMaquina] = useState(TODOS);
  const [fOperador, setFOperador] = useState(TODOS);
  const [fCliente, setFCliente] = useState("");

  const todos = servicos ?? [];
  const maquinas = [...new Set(todos.map((s) => s.maquinas?.nome).filter(Boolean))] as string[];
  const operadores = [...new Set(todos.map((s) => s.operadores?.nome).filter(Boolean))] as string[];

  const titulo =
    aba === "diario"
      ? `Relatório diário — ${fmtData(dia)}`
      : aba === "mensal"
        ? `Relatório mensal — ${MESES[Number(mes) - 1]} / ${ano}`
        : `Relatório do período — ${fmtData(ini)} a ${fmtData(fim)}`;

  const lista = useMemo(() => {
    const dentro = (s: Servico) =>
      aba === "diario"
        ? s.data_entrada === dia
        : aba === "mensal"
          ? s.data_entrada.startsWith(`${ano}-${mes}`)
          : s.data_entrada >= ini && s.data_entrada <= fim;
    const q = fCliente.trim().toLowerCase();
    return todos
      .filter(dentro)
      .filter((s) => fStatus === TODOS || s.status === fStatus)
      .filter((s) => fMaterial === TODOS || s.material === fMaterial)
      .filter((s) => fMaquina === TODOS || s.maquinas?.nome === fMaquina)
      .filter((s) => fOperador === TODOS || s.operadores?.nome === fOperador)
      .filter((s) => !q || `${s.clientes?.nome ?? ""} ${s.clientes?.empresa ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => a.numero_pedido - b.numero_pedido);
  }, [todos, aba, dia, mes, ano, ini, fim, fStatus, fMaterial, fMaquina, fOperador, fCliente]);

  const t = useMemo(() => totais(lista), [lista]);
  const grupos = useMemo(
    () => ({
      material: agrupar(lista, (s) => materialLabel(s.material, s.material_outro)),
      maquina: agrupar(lista, (s) => s.maquinas?.nome ?? "Sem máquina"),
      operador: agrupar(lista, (s) => s.operadores?.nome ?? "Sem operador"),
      cliente: agrupar(lista, (s) => s.clientes?.nome ?? "—").sort((a, b) => b.valor - a.valor),
      status: (() => {
        const m = new Map<string, number>();
        lista.forEach((s) => m.set(statusLabel(s.status), (m.get(statusLabel(s.status)) ?? 0) + 1));
        return [...m.entries()];
      })(),
    }),
    [lista],
  );

  const linhas = lista.map((s) => [
    s.numero_pedido,
    s.numero_os ?? "—",
    s.clientes?.nome ?? "—",
    materialLabel(s.material, s.material_outro),
    `${fmtNum(Number(s.largura))} x ${fmtNum(Number(s.altura))} m`,
    s.quantidade,
    fmtNum(Number(s.area ?? 0)),
    s.maquinas?.nome ?? "—",
    s.operadores?.nome ?? "—",
    fmtData(s.data_entrada),
    fmtData(s.data_entrega),
    statusLabel(s.status),
    fmtMoeda(Number(s.valor ?? 0)),
  ]);

  const periodo = aba === "diario" ? dia : aba === "mensal" ? `${ano}-${mes}` : `${ini}_${fim}`;
  const arquivo = `relatorio-${aba}-${periodo}`;
  const colsGrupo = (nome: string) => [nome, "Pedidos", "Peças", "m²", "Valor", "% m²"];
  const linhasGrupo = (g: Agregado[]) =>
    g.map((a) => [a.chave, a.pedidos, a.pecas, fmtNum(a.area), fmtMoeda(a.valor), `${fmtNum(t.area ? (a.area / t.area) * 100 : 0, 1)}%`]);

  function baixarPDF() {
    exportarPDF({
      titulo,
      subtitulo: `${t.pedidos} pedidos · ${fmtNum(t.area)} m² · ${t.pecas} peças · ${fmtMoeda(t.valor)} · ticket ${fmtMoeda(t.ticket)}`,
      colunas: COLUNAS,
      linhas,
      resumo: [
        `Pedidos: ${t.pedidos}   Entregues: ${t.entregues}   Cancelados: ${t.cancelados}`,
        `Área total: ${fmtNum(t.area)} m²   Peças: ${t.pecas}   Preço médio m²: ${fmtMoeda(t.precoM2)}`,
        `Valor total: ${fmtMoeda(t.valor)}   Ticket médio: ${fmtMoeda(t.ticket)}`,
      ],
      secoes: [
        { titulo: "Resumo por material", colunas: colsGrupo("Material"), linhas: linhasGrupo(grupos.material) },
        { titulo: "Resumo por máquina", colunas: colsGrupo("Máquina"), linhas: linhasGrupo(grupos.maquina) },
        { titulo: "Resumo por operador", colunas: colsGrupo("Operador"), linhas: linhasGrupo(grupos.operador) },
        { titulo: "Resumo por cliente", colunas: colsGrupo("Cliente"), linhas: linhasGrupo(grupos.cliente) },
      ],
      arquivo,
    });
  }

  function baixarExcel() {
    const aba2 = (g: Agregado[], nome: string) =>
      g.map((a) => ({ [nome]: a.chave, Pedidos: a.pedidos, Pecas: a.pecas, "Area (m2)": +a.area.toFixed(2), "Valor (R$)": +a.valor.toFixed(2) }));
    exportarExcelAbas(arquivo, [
      {
        nome: "Resumo",
        linhas: [
          { Indicador: "Período", Valor: titulo },
          { Indicador: "Pedidos", Valor: t.pedidos },
          { Indicador: "Entregues", Valor: t.entregues },
          { Indicador: "Cancelados", Valor: t.cancelados },
          { Indicador: "Peças", Valor: t.pecas },
          { Indicador: "Área (m²)", Valor: +t.area.toFixed(2) },
          { Indicador: "Valor (R$)", Valor: +t.valor.toFixed(2) },
          { Indicador: "Ticket médio (R$)", Valor: +t.ticket.toFixed(2) },
          { Indicador: "Preço médio m² (R$)", Valor: +t.precoM2.toFixed(2) },
        ],
      },
      {
        nome: "Pedidos",
        linhas: lista.map((s) => ({
          Pedido: s.numero_pedido,
          OS: s.numero_os ?? "",
          Cliente: s.clientes?.nome ?? "",
          Empresa: s.clientes?.empresa ?? "",
          Vendedor: s.vendedor ?? "",
          Material: materialLabel(s.material, s.material_outro),
          "Largura (m)": Number(s.largura),
          "Altura (m)": Number(s.altura),
          Quantidade: s.quantidade,
          "Area (m2)": Number(s.area ?? 0),
          Maquina: s.maquinas?.nome ?? "",
          Operador: s.operadores?.nome ?? "",
          Prioridade: s.prioridade,
          Entrada: s.data_entrada,
          Previsao: s.previsao_entrega ?? "",
          Entrega: s.data_entrega ?? "",
          Status: statusLabel(s.status),
          "Valor (R$)": Number(s.valor ?? 0),
          Observacao: s.observacao ?? "",
        })),
      },
      { nome: "Por material", linhas: aba2(grupos.material, "Material") },
      { nome: "Por maquina", linhas: aba2(grupos.maquina, "Maquina") },
      { nome: "Por operador", linhas: aba2(grupos.operador, "Operador") },
      { nome: "Por cliente", linhas: aba2(grupos.cliente, "Cliente") },
    ]);
  }

  const kpis = [
    ["Pedidos", String(t.pedidos)],
    ["Entregues", String(t.entregues)],
    ["Peças", fmtNum(t.pecas, 0)],
    ["Área", `${fmtNum(t.area)} m²`],
    ["Faturamento", fmtMoeda(t.valor)],
    ["Ticket médio", fmtMoeda(t.ticket)],
    ["Preço médio m²", fmtMoeda(t.precoM2)],
    ["Cancelados", String(t.cancelados)],
  ];

  return (
    <div className="space-y-6">
      <header className="no-print">
        <span className="label-caps">Fechamentos</span>
        <h1 className="font-display text-3xl font-extrabold">Relatórios</h1>
      </header>

      <div className="panel no-print space-y-4 p-4">
        <Tabs value={aba} onValueChange={setAba}>
          <TabsList>
            <TabsTrigger value="diario">Diário</TabsTrigger>
            <TabsTrigger value="mensal">Mensal</TabsTrigger>
            <TabsTrigger value="periodo">Período</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-end gap-4">
          {aba === "diario" && (
            <Campo label="Data">
              <Input type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
            </Campo>
          )}
          {aba === "mensal" && (
            <>
              <Campo label="Mês">
                <Select value={mes} onValueChange={setMes}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MESES.map((nome, i) => (
                      <SelectItem key={nome} value={String(i + 1).padStart(2, "0")}>{nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
              <Campo label="Ano">
                <Input className="w-24" inputMode="numeric" maxLength={4} value={ano} onChange={(e) => setAno(e.target.value.replace(/\D/g, "").slice(0, 4))} />
              </Campo>
            </>
          )}
          {aba === "periodo" && (
            <>
              <Campo label="De"><Input type="date" value={ini} onChange={(e) => setIni(e.target.value)} /></Campo>
              <Campo label="Até"><Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></Campo>
            </>
          )}
          <Campo label="Cliente">
            <Input className="w-44" placeholder="Buscar…" value={fCliente} onChange={(e) => setFCliente(e.target.value)} />
          </Campo>
          <Filtro label="Status" value={fStatus} onChange={setFStatus} opcoes={STATUS_LIST.map((s) => [s.value, s.label])} />
          <Filtro label="Material" value={fMaterial} onChange={setFMaterial} opcoes={MATERIAIS.map((m) => [m.value, m.label])} />
          <Filtro label="Máquina" value={fMaquina} onChange={setFMaquina} opcoes={maquinas.map((m) => [m, m])} />
          <Filtro label="Operador" value={fOperador} onChange={setFOperador} opcoes={operadores.map((m) => [m, m])} />
        </div>
      </div>

      <div className="no-print flex flex-wrap gap-2">
        <Button onClick={baixarPDF} disabled={!lista.length}><FileDown className="mr-2 size-4" /> PDF completo</Button>
        <Button variant="outline" onClick={baixarExcel} disabled={!lista.length}><Sheet className="mr-2 size-4" /> Excel (várias abas)</Button>
        <Button variant="outline" onClick={() => window.print()} disabled={!lista.length}><Printer className="mr-2 size-4" /> Imprimir</Button>
      </div>

      <RelatorioRetrabalho ini={aba === "diario" ? dia : aba === "mensal" ? `${ano}-${mes}-01` : ini} fim={aba === "diario" ? dia : aba === "mensal" ? `${ano}-${mes}-${new Date(Number(ano), Number(mes), 0).getDate()}` : fim} servicos={todos.filter((s) => (fStatus === TODOS || s.status === fStatus) && (fMaterial === TODOS || s.material === fMaterial) && (fMaquina === TODOS || s.maquinas?.nome === fMaquina) && (fOperador === TODOS || s.operadores?.nome === fOperador) && (!fCliente.trim() || `${s.clientes?.nome ?? ""} ${s.clientes?.empresa ?? ""}`.toLowerCase().includes(fCliente.trim().toLowerCase())))} />

      <section className="panel print-area space-y-6 p-5">
        <div>
          <p className="font-display text-sm font-bold tracking-wide">{EMPRESA}</p>
          <h2 className="font-display text-xl font-semibold">{titulo}</h2>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {kpis.map(([k, v]) => (
            <div key={k} className="rounded-md border border-border p-3">
              <p className="label-caps">{k}</p>
              <p className="num mt-1 text-lg font-semibold">{v}</p>
            </div>
          ))}
        </div>

        {grupos.status.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs">
            {grupos.status.map(([st, n]) => (
              <span key={st} className="rounded-full border border-border px-3 py-1">{st}: <b className="num">{n}</b></span>
            ))}
          </div>
        )}

        {lista.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhum pedido neste período com esses filtros.</p>
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              <TabelaGrupo titulo="Por material" nome="Material" dados={grupos.material} total={t.area} />
              <TabelaGrupo titulo="Por máquina" nome="Máquina" dados={grupos.maquina} total={t.area} />
              <TabelaGrupo titulo="Por operador" nome="Operador" dados={grupos.operador} total={t.area} />
              <TabelaGrupo titulo="Por cliente" nome="Cliente" dados={grupos.cliente.slice(0, 10)} total={t.area} />
            </div>

            <div>
              <h3 className="font-display mb-2 font-semibold">Pedidos ({lista.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left">
                      {COLUNAS.map((c) => <th key={c} className="label-caps px-3 py-2">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l, i) => (
                      <tr key={i} className="border-b border-border/60 last:border-0">
                        {l.map((c, j) => (
                          <td key={j} className={`px-3 py-2 ${j <= 1 || j >= 5 ? "num text-xs" : ""}`}>{c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Filtro({ label, value, onChange, opcoes }: { label: string; value: string; onChange: (v: string) => void; opcoes: [string, string][] }) {
  return (
    <Campo label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos</SelectItem>
          {opcoes.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
        </SelectContent>
      </Select>
    </Campo>
  );
}

function TabelaGrupo({ titulo, nome, dados, total }: { titulo: string; nome: string; dados: Agregado[]; total: number }) {
  return (
    <div className="rounded-md border border-border p-3">
      <h3 className="font-display mb-2 text-sm font-semibold">{titulo}</h3>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="py-1">{nome}</th><th>Ped.</th><th>Peças</th><th>m²</th><th>Valor</th><th className="w-24">%</th>
          </tr>
        </thead>
        <tbody>
          {dados.map((a) => {
            const pct = total ? (a.area / total) * 100 : 0;
            return (
              <tr key={a.chave} className="border-t border-border/60">
                <td className="py-1.5 font-medium">{a.chave}</td>
                <td className="num">{a.pedidos}</td>
                <td className="num">{a.pecas}</td>
                <td className="num">{fmtNum(a.area)}</td>
                <td className="num">{fmtMoeda(a.valor)}</td>
                <td>
                  <div className="flex items-center gap-1">
                    <div className="h-1.5 flex-1 rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="num w-9 text-right">{fmtNum(pct, 0)}%</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
