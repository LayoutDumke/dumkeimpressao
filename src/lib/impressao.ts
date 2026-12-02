import type { Status } from "./dominio";

export const ETAPA_ANTERIOR: Partial<Record<Status, Status>> = {
  arte: "entrada", impressao: "arte", acabamento: "impressao", conferencia: "acabamento",
};

export function calcularImpressao(modo: "somar" | "corrigir", atual: number, total: number, informado: number, motivo: string) {
  const novo = modo === "somar" ? atual + informado : informado;
  if (!Number.isInteger(informado) || novo < 0 || novo > total || novo === atual || (modo === "somar" && informado <= 0)) {
    throw new Error("Informe uma quantidade inteira entre zero e o total do pedido.");
  }
  if (modo === "corrigir" && !motivo.trim()) throw new Error("Informe o motivo da correção.");
  return novo;
}