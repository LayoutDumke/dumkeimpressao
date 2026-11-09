import { describe, expect, it } from "vitest";
import { calcBobina } from "./dominio";

describe("calcBobina", () => {
  it("5 adesivos 1,22x0,80 em rolo 1,27 consomem 4 m lineares e ~0,20 m² de refile", () => {
    const r = calcBobina(1.22, 0.8, 5, 1.27)!;
    expect(r.linear).toBeCloseTo(4, 4);
    expect(r.perda).toBeCloseTo(0.2, 4);
  });
  it("gira a peça quando cabe mais por linha", () => {
    const r = calcBobina(0.5, 0.3, 8, 1.27)!; // 4 por linha girado (0,30 na largura)
    expect(r.porLinha).toBe(4);
    expect(r.linear).toBeCloseTo(1, 4);
  });
  it("sem rolo cadastrado não calcula", () => {
    expect(calcBobina(1, 1, 1, null)).toBeNull();
  });
});
