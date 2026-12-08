import { z } from "zod";

export const itemFotoSchema = z.object({
  descricao: z.string().max(500).nullable(),
  material: z.enum(["lona", "adesivo", "banner", "pvc", "acm", "papel", "outro"]).nullable(),
  material_outro: z.string().max(60).nullable(),
  processo: z.enum(["impressao", "recorte", "impressao_recorte"]).nullable(),
  largura: z.number().positive().max(100).nullable(),
  altura: z.number().positive().max(100).nullable(),
  quantidade: z.number().int().positive().max(10000).nullable(),
  valor: z.number().min(0).max(10000000).nullable(),
  observacao: z.string().max(1500).nullable(),
});
export const ordemFotoSchema = z.object({
  numero_os: z.string().regex(/^\d{1,10}$/).nullable(),
  cliente: z.string().max(120).nullable(),
  vendedor: z.string().max(80).nullable(),
  previsao_entrega: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  avisos: z.array(z.string().max(500)).max(20),
  itens: z.array(itemFotoSchema).min(1).max(50),
});
export type OrdemFoto = z.infer<typeof ordemFotoSchema>;
export type ItemFoto = z.infer<typeof itemFotoSchema>;

export function camposFoto(ordem: OrdemFoto, item: ItemFoto) {
  return {
    numero_os: ordem.numero_os ?? "",
    vendedor: ordem.vendedor ?? "",
    previsao_entrega: ordem.previsao_entrega ?? "",
    largura: item.largura === null ? "" : String(item.largura),
    altura: item.altura === null ? "" : String(item.altura),
    quantidade: item.quantidade === null ? "" : String(item.quantidade),
    valor: item.valor === null ? "" : String(item.valor),
    material: item.material ?? "outro" as const,
    material_outro: item.material_outro ?? "",
    processo: item.processo ?? "impressao" as const,
    observacao: [item.descricao, item.observacao].filter(Boolean).join("\n").slice(0, 2000),
  };
}