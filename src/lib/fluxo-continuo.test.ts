import { describe, expect, it } from "vitest";
import { apareceNaColuna, calcularAcabamento, saldoAcabamento, type Producao } from "./fluxo-continuo";

const cartazes: Producao = { quantidade: 6, quantidade_impressa: 2, quantidade_acabada: 1, processo: "impressao", status: "arte" };

describe("produção contínua de seis cartazes", () => {
  it("libera uma peça impressa imediatamente para acabamento", () => {
    expect(saldoAcabamento({ ...cartazes, quantidade_impressa: 1, quantidade_acabada: 0 })).toBe(1);
  });
  it("mantém o mesmo pedido em produção e acabamento com quatro por imprimir", () => {
    expect(apareceNaColuna(cartazes, "arte")).toBe(true);
    expect(apareceNaColuna(cartazes, "acabamento")).toBe(true);
    expect(saldoAcabamento(cartazes)).toBe(1);
  });
  it("acaba a primeira peça sem esperar as seis", () => expect(calcularAcabamento("somar", 0, 1, 1, "")).toBe(1));
  it("não permite acabar uma peça ainda não impressa", () => expect(() => calcularAcabamento("somar", 1, 2, 2, "")).toThrow());
  it("retira o pedido da produção ao imprimir as seis peças", () => {
    const s: Producao = { ...cartazes, quantidade_impressa: 6, status: "acabamento" };
    expect(apareceNaColuna(s, "arte")).toBe(false);
    expect(apareceNaColuna(s, "impressao")).toBe(false);
    expect(apareceNaColuna(s, "acabamento")).toBe(true);
  });
  it("só mostra finalizado na conferência depois da última peça", () => {
    const s: Producao = { ...cartazes, quantidade_impressa: 6, quantidade_acabada: 6, status: "conferencia" };
    expect(apareceNaColuna(s, "acabamento")).toBe(false);
    expect(apareceNaColuna(s, "conferencia")).toBe(true);
  });
  it("retira o espelho quando não há peças disponíveis mas a máquina continua", () => {
    expect(apareceNaColuna({ ...cartazes, quantidade_acabada: 2 }, "acabamento")).toBe(false);
  });
  it("correção do acabamento exige motivo", () => expect(() => calcularAcabamento("corrigir", 2, 2, 1, "")).toThrow());
  it("correção com motivo libera novamente a peça para acabamento", () => expect(calcularAcabamento("corrigir", 2, 2, 1, "Contagem incorreta")).toBe(1));
  it("recorte permanece no seu fluxo sem depender da impressão", () => expect(apareceNaColuna({ ...cartazes, processo: "recorte" }, "acabamento")).toBe(false));
});