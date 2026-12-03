type ItemOS = { id: string; numero_os: number | null; cliente_id: string | null; status: string; clientes?: { nome: string } | null };

export type ValidacaoOS =
  | { tipo: "vazio" }
  | { tipo: "invalido"; msg: string }
  | { tipo: "inexistente"; msg: string }
  | { tipo: "ok"; msg: string; outroCliente: boolean };

/** Valida o nº de OS digitado: só aceita OS já existentes (novas são automáticas). */
export function validarOS(texto: string, itens: ItemOS[], servicoId: string | undefined, clienteId: string | undefined, osAtual?: number | null): ValidacaoOS {
  const t = texto.trim();
  if (!t) return { tipo: "vazio" };
  const n = Number(t);
  if (!Number.isInteger(n) || n <= 0) return { tipo: "invalido", msg: "Use um número inteiro positivo." };
  if (osAtual && n === osAtual) {
    const outros = itens.filter((x) => x.numero_os === n && x.id !== servicoId && x.status !== "cancelado").length;
    return { tipo: "ok", msg: outros ? `OS atual · mais ${outros} item(ns)` : "OS atual", outroCliente: false };
  }
  const da = itens.filter((x) => x.numero_os === n && x.id !== servicoId);
  if (!da.length) return { tipo: "inexistente", msg: `A OS ${n} não existe. Deixe em branco para gerar uma nova automaticamente.` };
  const outroCliente = !!clienteId && da.some((x) => x.cliente_id && x.cliente_id !== clienteId);
  const nome = da[0]?.clientes?.nome ?? "sem cliente";
  return { tipo: "ok", msg: `Juntar à OS ${n} · ${nome} · ${da.length} item(ns)`, outroCliente };
}
