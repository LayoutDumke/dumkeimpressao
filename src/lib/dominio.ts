import type { Database } from "@/integrations/supabase/types";

export const EMPRESA = "DUMKE OUTDOORS";

export type Status = Database["public"]["Enums"]["servico_status"];
export type Material = Database["public"]["Enums"]["material_tipo"];

export const STATUS_LIST: { value: Status; label: string; token: string; dot: string }[] = [
  { value: "entrada", label: "Aguardando Liberação", token: "bg-st-entrada/15 text-st-entrada border-st-entrada/40", dot: "bg-st-entrada" },
  { value: "arte", label: "Em Produção", token: "bg-st-arte/15 text-st-arte border-st-arte/40", dot: "bg-st-arte" },
  { value: "impressao", label: "Impresso", token: "bg-st-impressao/15 text-st-impressao border-st-impressao/40", dot: "bg-st-impressao" },
  { value: "acabamento", label: "Em Acabamento", token: "bg-st-acabamento/15 text-st-acabamento border-st-acabamento/40", dot: "bg-st-acabamento" },
  { value: "conferencia", label: "Finalizado", token: "bg-st-conferencia/15 text-st-conferencia border-st-conferencia/40", dot: "bg-st-conferencia" },
  { value: "entregue", label: "Entregue", token: "bg-st-entregue/15 text-st-entregue border-st-entregue/40", dot: "bg-st-entregue" },
  { value: "cancelado", label: "Cancelado", token: "bg-st-cancelado/15 text-st-cancelado border-st-cancelado/40", dot: "bg-st-cancelado" },
];

export const KANBAN_STATUS: Status[] = [
  "entrada",
  "arte",
  "impressao",
  "acabamento",
  "conferencia",
  "entregue",
];

export type Prioridade = "normal" | "urgente" | "critico";

export const PRIORIDADES: { value: Prioridade; label: string; token: string; dot: string; borda: string }[] = [
  { value: "normal", label: "Normal", token: "bg-st-entregue/15 text-st-entregue border-st-entregue/40", dot: "bg-st-entregue", borda: "border-l-st-entregue" },
  { value: "urgente", label: "Urgente", token: "bg-st-acabamento/15 text-st-acabamento border-st-acabamento/40", dot: "bg-st-acabamento", borda: "border-l-st-acabamento" },
  { value: "critico", label: "Crítico", token: "bg-st-cancelado/15 text-st-cancelado border-st-cancelado/40", dot: "bg-st-cancelado", borda: "border-l-st-cancelado" },
];

export const PESO_PRIORIDADE: Record<Prioridade, number> = { critico: 0, urgente: 1, normal: 2 };

export function prioridadeInfo(prioridade?: string | null) {
  return PRIORIDADES.find((p) => p.value === prioridade) ?? PRIORIDADES[0]!;
}

export const MATERIAIS: { value: Material; label: string }[] = [
  { value: "lona", label: "Lona" },
  { value: "adesivo", label: "Adesivo" },
  { value: "banner", label: "Banner" },
  { value: "pvc", label: "PVC" },
  { value: "acm", label: "ACM" },
  { value: "papel", label: "Papel" },
  { value: "outro", label: "Outro" },
];

export function statusInfo(status: Status) {
  return STATUS_LIST.find((s) => s.value === status) ?? STATUS_LIST[0]!;
}

export function statusLabel(status: Status) {
  return statusInfo(status).label;
}

export function materialLabel(material: Material, outro?: string | null) {
  if (material === "outro") return outro?.trim() || "Outro";
  return MATERIAIS.find((m) => m.value === material)?.label ?? material;
}

export function fmtNum(value: number, digits = 2) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value || 0);
}

export function fmtMoeda(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
}

/** Data (YYYY-MM-DD) para DD/MM/AAAA, sem conversão de fuso. */
export function fmtData(value?: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function fmtHora(value?: string | null) {
  if (!value) return "—";
  return value.slice(0, 5);
}

/** Data de hoje no fuso de São Paulo, em YYYY-MM-DD. */
export function hojeISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/** Semáforo de prazo: compara a previsão com hoje (fuso SP). */
export function prazoInfo(previsao?: string | null, status?: Status) {
  if (!previsao || status === "entregue" || status === "cancelado") return null;
  const hoje = new Date(hojeISO() + "T00:00:00");
  const alvo = new Date(previsao.slice(0, 10) + "T00:00:00");
  const dias = Math.round((alvo.getTime() - hoje.getTime()) / 86400000);
  if (dias < 0) return { dias, label: `Atrasado ${-dias}d`, token: "bg-st-cancelado/15 text-st-cancelado border-st-cancelado/40" };
  if (dias === 0) return { dias, label: "Vence hoje", token: "bg-st-acabamento/15 text-st-acabamento border-st-acabamento/40" };
  if (dias === 1) return { dias, label: "Amanhã", token: "bg-st-acabamento/10 text-st-acabamento border-st-acabamento/30" };
  return { dias, label: `Em ${dias} dias`, token: "bg-muted text-muted-foreground border-border" };
}

export type Processo = "impressao" | "recorte" | "impressao_recorte";
export const PROCESSOS: { value: Processo; label: string }[] = [
  { value: "impressao", label: "Só impressão" },
  { value: "recorte", label: "Só recorte" },
  { value: "impressao_recorte", label: "Impresso + recortado" },
];
export function processoLabel(p?: string | null) {
  return PROCESSOS.find((x) => x.value === p)?.label ?? "Só impressão";
}

/** Consumo de bobina: escolhe a melhor orientação das peças na largura do rolo. */
export function calcBobina(w: number, h: number, n: number, rolo?: number | null) {
  if (!rolo || rolo <= 0 || w <= 0 || h <= 0 || n <= 0) return null;
  const opc = [
    { across: Math.floor(rolo / w), passo: h, girado: false },
    { across: Math.floor(rolo / h), passo: w, girado: true },
  ].filter((o) => o.across >= 1).map((o) => ({ ...o, linear: Math.ceil(n / o.across) * o.passo }));
  if (!opc.length) return null;
  const melhor = opc.reduce((a, b) => (b.linear < a.linear ? b : a));
  const util = w * h * n;
  const bruto = melhor.linear * rolo;
  return { linear: melhor.linear, bruto, util, perda: bruto - util, aproveitamento: util / bruto, porLinha: melhor.across, girado: melhor.girado };
}
