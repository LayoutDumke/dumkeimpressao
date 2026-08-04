import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServicos } from "@/lib/dados";
import {
  MESES,
  fmtData,
  fmtMoeda,
  fmtNum,
  hojeISO,
  materialLabel,
  statusLabel,
  EMPRESA,
} from "@/lib/dominio";
import { exportarExcel, exportarPDF } from "@/lib/exportar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileDown, Printer, Sheet } from "lucide-react";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios de produção — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Relatórios diários e mensais de produção com totais de m², peças e faturamento, com exportação em PDF, Excel e impressão.",
      },
      { property: "og:title", content: "Relatórios de produção — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Relatórios diário e mensal com exportação em PDF e Excel.",
      },
    ],
  }),
  component: Relatorios,
});

const COLUNAS = [
  "Pedido",
  "Cliente",
  "Material",
  "Medidas",
  "Qtd",
  "m²",
  "Máquina",
  "Operador",
  "Entrada",
  "Entrega",
  "Status",
  "Valor",
];

function Relatorios() {
  const { data: servicos } = useServicos();
  const hoje = hojeISO();
  const [dia, setDia] = useState(hoje);
  const [mes, setMes] = useState(hoje.slice(5, 7));
  const [ano, setAno] = useState(hoje.slice(0, 4));
  const [aba, setAba] = useState("diario");

  const periodo = aba === "diario" ? dia : `${ano}-${mes}`;
  const titulo =
    aba === "diario"
      ? `Relatório diário — ${fmtData(dia)}`
      : `Relatório mensal — ${MESES[Number(mes) - 1]} / ${ano}`;

  const lista = useMemo(
    () =>
      (servicos ?? [])
        .filter((s) => s.data_entrada.startsWith(periodo))
        .sort((a, b) => a.numero_pedido - b.numero_pedido),
    [servicos, periodo],
  );

  const totais = useMemo(
    () => ({
      pedidos: lista.length,
      pecas: lista.reduce((t, s) => t + (s.quantidade ?? 0), 0),
      area: lista.reduce((t, s) => t + Number(s.area ?? 0), 0),
      valor: lista.reduce((t, s) => t + Number(s.valor ?? 0), 0),
      entregues: lista.filter((s) => s.status === "entregue").length,
    }),
    [lista],
  );

  const linhas = lista.map((s) => [
    s.numero_pedido,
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

  const arquivo = `${aba === "diario" ? "relatorio-diario" : "relatorio-mensal"}-${periodo}`;

  function baixarPDF() {
    exportarPDF({
      titulo,
      subtitulo: `${totais.pedidos} pedidos · ${fmtNum(totais.area)} m² · ${totais.pecas} peças · ${fmtMoeda(totais.valor)}`,
      colunas: COLUNAS,
      linhas,
      resumo: [
        `Pedidos: ${totais.pedidos}   Entregues: ${totais.entregues}`,
        `Área total: ${fmtNum(totais.area)} m²   Peças: ${totais.pecas}`,
        `Valor total: ${fmtMoeda(totais.valor)}`,
      ],
      arquivo,
    });
  }

  function baixarExcel() {
    exportarExcel(
      arquivo,
      aba === "diario" ? "Diario" : "Mensal",
      lista.map((s) => ({
        Pedido: s.numero_pedido,
        Cliente: s.clientes?.nome ?? "",
        Empresa: s.clientes?.empresa ?? "",
        Material: materialLabel(s.material, s.material_outro),
        "Largura (m)": Number(s.largura),
        "Altura (m)": Number(s.altura),
        Quantidade: s.quantidade,
        "Area (m2)": Number(s.area ?? 0),
        Maquina: s.maquinas?.nome ?? "",
        Operador: s.operadores?.nome ?? "",
        Entrada: s.data_entrada,
        Previsao: s.previsao_entrega ?? "",
        Entrega: s.data_entrega ?? "",
        Status: statusLabel(s.status),
        "Valor (R$)": Number(s.valor ?? 0),
        Observacao: s.observacao ?? "",
      })),
    );
  }

  return (
    <div className="space-y-6">
      <header className="no-print">
        <span className="label-caps">Fechamentos</span>
        <h1 className="font-display text-3xl font-extrabold">Relatórios</h1>
      </header>

      <Tabs value={aba} onValueChange={setAba} className="no-print">
        <TabsList>
          <TabsTrigger value="diario">Diário</TabsTrigger>
          <TabsTrigger value="mensal">Mensal</TabsTrigger>
        </TabsList>

        <TabsContent value="diario">
          <div className="panel flex flex-wrap items-end gap-4 p-4">
            <div className="space-y-2">
              <Label htmlFor="dia">Data</Label>
              <Input id="dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="mensal">
          <div className="panel flex flex-wrap items-end gap-4 p-4">
            <div className="space-y-2">
              <Label>Mês</Label>
              <Select value={mes} onValueChange={setMes}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MESES.map((nome, i) => (
                    <SelectItem key={nome} value={String(i + 1).padStart(2, "0")}>
                      {nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ano">Ano</Label>
              <Input
                id="ano"
                className="w-28"
                inputMode="numeric"
                maxLength={4}
                value={ano}
                onChange={(e) => setAno(e.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <div className="no-print flex flex-wrap gap-2">
        <Button onClick={baixarPDF} disabled={!lista.length}>
          <FileDown className="mr-2 size-4" /> PDF
        </Button>
        <Button variant="outline" onClick={baixarExcel} disabled={!lista.length}>
          <Sheet className="mr-2 size-4" /> Excel
        </Button>
        <Button variant="outline" onClick={() => window.print()} disabled={!lista.length}>
          <Printer className="mr-2 size-4" /> Imprimir
        </Button>
      </div>

      <section className="panel print-area p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-display text-sm font-bold tracking-wide">{EMPRESA}</p>
            <h2 className="font-display text-xl font-semibold">{titulo}</h2>
          </div>
          <div className="num text-right text-xs text-muted-foreground">
            <p>{totais.pedidos} pedidos · {totais.entregues} entregues</p>
            <p>{fmtNum(totais.area)} m² · {totais.pecas} peças</p>
            <p className="text-foreground">{fmtMoeda(totais.valor)}</p>
          </div>
        </div>

        {lista.length === 0 ? (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            Nenhum pedido registrado neste período.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  {COLUNAS.map((c) => (
                    <th key={c} className="label-caps px-3 py-2">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={i} className="border-b border-border/60 last:border-0">
                    {l.map((celula, j) => (
                      <td key={j} className={`px-3 py-2 ${j === 0 || j >= 4 ? "num text-xs" : ""}`}>
                        {celula}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
