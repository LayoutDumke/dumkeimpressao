import type { Servico } from "@/lib/dados";

export type Agregado = { chave: string; pedidos: number; area: number; valor: number; pecas: number };

export function addDias(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export function noIntervalo(s: Servico, ini: string, fim: string) {
  return s.data_entrada >= ini && s.data_entrada <= fim;
}

export function totais(lista: Servico[]) {
  const ativos = lista.filter((s) => s.status !== "cancelado");
  const area = ativos.reduce((t, s) => t + Number(s.area ?? 0), 0);
  const valor = ativos.reduce((t, s) => t + Number(s.valor ?? 0), 0);
  return {
    pedidos: lista.length,
    cancelados: lista.length - ativos.length,
    entregues: lista.filter((s) => s.status === "entregue").length,
    area,
    valor,
    pecas: ativos.reduce((t, s) => t + (s.quantidade ?? 0), 0),
    ticket: ativos.length ? valor / ativos.length : 0,
    precoM2: area ? valor / area : 0,
  };
}

export function agrupar(lista: Servico[], chave: (s: Servico) => string): Agregado[] {
  const mapa = new Map<string, Agregado>();
  lista.forEach((s) => {
    if (s.status === "cancelado") return;
    const k = chave(s) || "—";
    const a = mapa.get(k) ?? { chave: k, pedidos: 0, area: 0, valor: 0, pecas: 0 };
    a.pedidos += 1;
    a.area += Number(s.area ?? 0);
    a.valor += Number(s.valor ?? 0);
    a.pecas += s.quantidade ?? 0;
    mapa.set(k, a);
  });
  return [...mapa.values()].sort((a, b) => b.area - a.area);
}

export function variacao(atual: number, anterior: number) {
  if (!anterior) return atual ? 100 : 0;
  return ((atual - anterior) / anterior) * 100;
}
