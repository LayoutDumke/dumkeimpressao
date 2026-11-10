import { useRetrabalhos } from "@/lib/retrabalho-dados";
import { fmtData, fmtNum } from "@/lib/dominio";
import type { Servico } from "@/lib/dados";
import { Button } from "@/components/ui/button";
import { FileDown, Sheet } from "lucide-react";
import { exportarExcelAbas, exportarPDF } from "@/lib/exportar";

export function RelatorioRetrabalho({ ini, fim, servicos, compacto = false }: { ini: string; fim: string; servicos: Servico[]; compacto?: boolean }) {
  const { data, isError } = useRetrabalhos();
  const ids = new Set(servicos.map((s) => s.id));
  const lista = (data ?? []).filter((r) => {
    const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(r.created_at));
    return ids.has(r.servico_id) && dia >= ini && dia <= fim;
  });
  const area = lista.reduce((t, r) => t + Number(r.area_perdida), 0);
  const pedidos = new Set(lista.map((r) => r.servico_id)).size;
  const agrupar = (campo: "motivo" | "maquina") => {
    const m = new Map<string, number>();
    lista.forEach((r) => { const k = campo === "motivo" ? r.motivo : r.maquinas?.nome ?? "Sem máquina"; m.set(k, (m.get(k) ?? 0) + Number(r.area_perdida)); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const colunas = ["Pedido", "Data", "Quantidade", "m² perdidos", "Máquina", "Motivo", "Situação"];
  const linhas = lista.map((r) => [servicos.find((s) => s.id === r.servico_id)?.numero_pedido ?? "—", fmtData(r.created_at), `${r.quantidade} ${r.modo}`, fmtNum(Number(r.area_perdida), 3), r.maquinas?.nome ?? "—", r.motivo, r.concluido_at ? "Concluído" : "Pendente"]);
  return <section className="space-y-3 border-t border-border py-4">
    <h2 className="font-display text-lg font-semibold">Retrabalho e perdas · {fmtData(ini)} a {fmtData(fim)}</h2>
    {isError ? <p role="alert" className="text-destructive">Não foi possível carregar as perdas.</p> : <>
    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><p><b className="num text-st-cancelado">{fmtNum(area, 3)} m²</b> perdidos</p><p><b>{lista.length}</b> ocorrências · <b>{pedidos}</b> pedidos</p><p><b>{lista.filter((r) => !r.concluido_at).length}</b> pendentes</p></div>
    <div className="grid gap-3 sm:grid-cols-2">{(["motivo", "maquina"] as const).map((campo) => <div key={campo}><h3 className="label-caps mb-1">Por {campo === "maquina" ? "máquina" : "motivo"}</h3>{agrupar(campo).map(([k, a]) => <p key={k} className="flex justify-between gap-3 text-xs"><span>{k}</span><b className="num shrink-0">{fmtNum(a, 3)} m²</b></p>)}</div>)}</div>
    {!compacto && <><div className="no-print flex gap-2"><Button size="sm" disabled={!lista.length} onClick={() => exportarPDF({ titulo: "Retrabalho e perdas", subtitulo: `${fmtData(ini)} a ${fmtData(fim)} · ${fmtNum(area, 3)} m²`, colunas, linhas, arquivo: `retrabalho-${ini}-${fim}` })}><FileDown className="mr-1 size-4" />PDF de perdas</Button><Button size="sm" variant="outline" disabled={!lista.length} onClick={() => exportarExcelAbas(`retrabalho-${ini}-${fim}`, [{ nome: "Retrabalhos", linhas: lista.map((r) => ({ Pedido: servicos.find((s) => s.id === r.servico_id)?.numero_pedido ?? "", Data: r.created_at, Modo: r.modo, Quantidade: Number(r.quantidade), Folhas: r.folhas_por_unidade, "Perda m²": Number(r.area_perdida), "Consumo estoque": Number(r.consumo_estoque), Maquina: r.maquinas?.nome ?? "", Motivo: r.motivo, Observacao: r.observacao ?? "", Concluido: r.concluido_at ?? "" })) }])}><Sheet className="mr-1 size-4" />Excel de perdas</Button></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-xs"><thead><tr>{colunas.map((c) => <th key={c} className="px-2 py-2 text-left">{c}</th>)}</tr></thead><tbody>{linhas.map((l, i) => <tr key={lista[i]?.id} className="border-t border-border">{l.map((c, j) => <td key={j} className="px-2 py-2">{c}</td>)}</tr>)}</tbody></table></div></>}
    {lista.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma perda por retrabalho neste período.</p>}
    </>}
  </section>;
}