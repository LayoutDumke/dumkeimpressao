import { describe, expect, it } from "vitest";
import { areaRetrabalho, FOLHAS_PADRAO } from "./retrabalho";

describe("retrabalho", () => {
  it("começa em 16 folhas", () => expect(FOLHAS_PADRAO).toBe(16));
  it("6 folhas de um outdoor de 27m² representam 10,125m², mesmo num pedido com dois outdoors", () => expect(areaRetrabalho("folhas", 9, 3, 2, 6, 16)).toBe(10.125));
  it("permite divisão diferente conforme a bobina", () => expect(areaRetrabalho("folhas", 9, 3, 2, 6, 24)).toBe(6.75));
  it("retrabalho total dos dois outdoors representa 54m²", () => expect(areaRetrabalho("unidades", 9, 3, 2, 2)).toBe(54));
  it("m² livres preservam a perda informada", () => expect(areaRetrabalho("area", 9, 3, 2, 3.5)).toBe(3.5));
  it("não aceita mais folhas que o total do pedido", () => expect(() => areaRetrabalho("folhas", 9, 3, 2, 33, 16)).toThrow());
  it("não aceita folhas fracionadas", () => expect(() => areaRetrabalho("folhas", 9, 3, 2, 1.5, 16)).toThrow());
});