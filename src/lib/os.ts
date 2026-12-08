type ItemOS = { id: string; numero_os: number | null; cliente_id: string | null; status: string; clientes?: { nome: string } | null };

export type ValidacaoOS =
  | { tipo: "vazio" }
  | { tipo: "invalido"; msg: string }
  | { tipo: "nova"; msg: string }
  | { tipo: "ok"; msg: string; outroCliente: boolean };

/** Números externos podem criar OS; números existentes agrupam os itens. */
export function validarOS(texto: string, itens: ItemOS[], servicoId: string | undefined, clienteId: string | undefined, osAtual?: number | null): ValidacaoOS {
  const t = texto.trim();
  if (!t) return { tipo: "vazio" };
  const n = Number(t);
  if (!/^\d+$/.test(t) || !Number.isSafeInteger(n) || n <= 0 || n > 2147483647) return { tipo: "invalido", msg: "Use apenas dígitos, de 1 a 2147483647." };
  if (osAtual && n === osAtual) {
    const outros = itens.filter((x) => x.numero_os === n && x.id !== servicoId && x.status !== "cancelado").length;
    return { tipo: "ok", msg: outros ? `OS atual · mais ${outros} item(ns)` : "OS atual", outroCliente: false };
  }
  const da = itens.filter((x) => x.numero_os === n && x.id !== servicoId);
  if (!da.length) return { tipo: "nova", msg: `Nova OS externa · ${n}` };
  const outroCliente = !!clienteId && da.some((x) => x.cliente_id && x.cliente_id !== clienteId);
  const nome = da[0]?.clientes?.nome ?? "sem cliente";
  return { tipo: "ok", msg: `Juntar à OS ${n} · ${nome} · ${da.length} item(ns)`, outroCliente };
}
