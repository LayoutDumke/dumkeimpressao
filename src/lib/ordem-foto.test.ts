import { describe, expect, it } from "vitest";
import { camposFoto, ordemFotoSchema } from "./ordem-foto";

describe("foto da ordem", () => {
  const ordem = ordemFotoSchema.parse({ numero_os: "67110393", cliente: "Cliente teste", vendedor: null, previsao_entrega: null, avisos: [], itens: [{ descricao: "6 cartazes", material: "papel", material_outro: null, processo: "impressao", largura: 0.6, altura: 0.9, quantidade: 6, valor: null, observacao: null }] });
  it("preserva OS externa, medidas em metros e 6 cartazes", () => {
    const item = ordem.itens[0];
    if (!item) throw new Error("Item ausente");
    expect(camposFoto(ordem, item)).toMatchObject({ numero_os: "67110393", largura: "0.6", altura: "0.9", quantidade: "6" });
  });
  it("não inventa medidas, quantidade ou valor ausentes", () => {
    const item = ordem.itens[0];
    if (!item) throw new Error("Item ausente");
    expect(camposFoto(ordem, { ...item, largura: null, quantidade: null, valor: null })).toMatchObject({ largura: "", quantidade: "", valor: "" });
  });
});