import { describe, expect, it } from "vitest";
import { validarOS } from "./os";

const itens = [
  { id: "a", numero_os: 10, cliente_id: "c1", status: "arte", clientes: { nome: "Ana" } },
  { id: "b", numero_os: 11, cliente_id: "c2", status: "arte", clientes: { nome: "Beto" } },
];

describe("validarOS", () => {
  it("aceita cadastrar OS externa 67110393", () => expect(validarOS("67110393", itens, undefined, "c1").tipo).toBe("nova"));
  it("aceita alterar um serviço para outra OS externa", () => expect(validarOS("67110394", itens, "a", "c1", 10).tipo).toBe("nova"));
  it("não obriga prefixo 6711", () => expect(validarOS("123456", itens, undefined, "c1").tipo).toBe("nova"));
  it("mantém geração automática em branco", () => expect(validarOS("", itens, undefined, "c1").tipo).toBe("vazio"));
  it("rejeita formato exponencial", () => expect(validarOS("6e7", itens, undefined, "c1").tipo).toBe("invalido"));
  it("rejeita número inválido", () => expect(validarOS("-3", itens, undefined, "c1").tipo).toBe("invalido"));
  it("aceita OS existente do mesmo cliente", () => expect(validarOS("10", itens, undefined, "c1")).toMatchObject({ tipo: "ok", outroCliente: false }));
  it("avisa quando a OS é de outro cliente", () => expect(validarOS("11", itens, undefined, "c1")).toMatchObject({ tipo: "ok", outroCliente: true }));
  it("aceita manter a própria OS", () => expect(validarOS("12", itens, "z", "c1", 12).tipo).toBe("ok"));
});
