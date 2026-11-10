export type ModoRetrabalho = "folhas" | "unidades" | "area";
export const FOLHAS_PADRAO = 16;
export const MOTIVOS_RETRABALHO = ["Falha de impressão / cabeçote", "Atolamento / puxada", "Problema mecânico", "Cor / perfil", "Acabamento / recorte", "Outro"];

export function areaRetrabalho(modo: ModoRetrabalho, largura: number, altura: number, quantidadePedido: number, quantidade: number, folhas = FOLHAS_PADRAO) {
  if (!Number.isFinite(quantidade) || quantidade <= 0) throw new Error("Informe uma quantidade positiva.");
  if (modo === "area") return quantidade;
  if (!Number.isInteger(quantidade)) throw new Error("Informe folhas ou unidades inteiras.");
  if (largura <= 0 || altura <= 0) throw new Error("O pedido precisa ter medidas válidas.");
  if (modo === "folhas" && (!Number.isInteger(folhas) || folhas < 1)) throw new Error("Informe o total de folhas por outdoor.");
  const limite = quantidadePedido * (modo === "folhas" ? folhas : 1);
  if (quantidade > limite) throw new Error("A quantidade ultrapassa o total do pedido.");
  return largura * altura * quantidade / (modo === "folhas" ? folhas : 1);
}