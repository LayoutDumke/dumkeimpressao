import type { Status } from "./dominio";

export type Producao = {
  quantidade: number;
  quantidade_impressa: number;
  quantidade_acabada: number;
  processo: string;
  status: Status;
};

export function saldoAcabamento(s: Producao) {
  return Math.max(0, Math.min(s.quantidade, s.quantidade_impressa) - s.quantidade_acabada);
}

export function apareceNaColuna(s: Producao, coluna: Status) {
  if (s.processo === "recorte" || !["arte", "impressao", "acabamento"].includes(s.status)) return s.status === coluna;
  if (coluna === "acabamento") return saldoAcabamento(s) > 0 || (s.status === "acabamento" && s.quantidade_acabada === s.quantidade);
  if (s.quantidade_impressa < s.quantidade) return coluna === "arte";
  return s.status === coluna && coluna !== "arte" && saldoAcabamento(s) === 0;
}

export function calcularAcabamento(modo: "somar" | "corrigir", atual: number, impressos: number, informado: number, motivo: string) {
  const novo = modo === "somar" ? atual + informado : informado;
  if (!Number.isInteger(informado) || novo < 0 || novo > impressos || novo === atual || (modo === "somar" && informado <= 0)) {
    throw new Error("Só é possível acabar peças já impressas e ainda disponíveis.");
  }
  if (modo === "corrigir" && !motivo.trim()) throw new Error("Informe o motivo da correção do acabamento.");
  return novo;
}