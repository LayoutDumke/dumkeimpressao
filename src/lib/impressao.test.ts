import { describe, expect, it } from "vitest";
import { calcularImpressao, ETAPA_ANTERIOR } from "./impressao";

describe("painel reversível", () => {
  it("soma duas unidades a três já impressas", () => expect(calcularImpressao("somar", 3, 10, 2, "")).toBe(5));
  it("corrige o total para menos com motivo", () => expect(calcularImpressao("corrigir", 5, 10, 2, "Lançamento incorreto")).toBe(2));
  it("permite zerar um lançamento incorreto", () => expect(calcularImpressao("corrigir", 5, 10, 0, "Lançamento duplicado")).toBe(0));
  it("exige justificativa para correções", () => expect(() => calcularImpressao("corrigir", 5, 10, 2, " ")).toThrow());
  it("não permite ultrapassar a quantidade do pedido", () => expect(() => calcularImpressao("somar", 9, 10, 2, "")).toThrow());
  it("não permite unidades negativas", () => expect(() => calcularImpressao("corrigir", 5, 10, -1, "Erro")).toThrow());
  it("não permite unidades fracionadas", () => expect(() => calcularImpressao("somar", 0, 10, 1.5, "")).toThrow());
  it("permite voltar da impressão à produção e reabrir finalizados", () => {
    expect(ETAPA_ANTERIOR["impressao"]).toBe("arte");
    expect(ETAPA_ANTERIOR["conferencia"]).toBe("acabamento");
    expect(ETAPA_ANTERIOR["entregue"]).toBeUndefined();
  });
});