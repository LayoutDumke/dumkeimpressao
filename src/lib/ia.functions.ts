import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function textoDe(resp: unknown): string {
  const r = resp as { output_text?: string; output?: { type: string; content?: { type: string; text?: string }[] }[] };
  if (typeof r.output_text === "string" && r.output_text) return r.output_text;
  return (r.output ?? [])
    .filter((o) => o.type === "message")
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text")
    .map((c) => c.text ?? "")
    .join("");
}

function erroAmigavel(e: unknown): never {
  const nome = (e as { name?: string })?.name ?? "";
  console.error("IA erro:", e);
  if (nome.includes("RateLimit")) throw new Error("Muitas solicitações à IA agora. Tente em instantes.");
  if (nome.includes("PaymentRequired")) throw new Error("Créditos de IA esgotados no workspace.");
  throw new Error("Não foi possível falar com a IA agora.");
}

const etiquetaSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    nome: { type: "string", description: "Nome comercial do material, ex: Lona Frontlight 440g 3,20m" },
    material: { type: "string", enum: ["lona", "adesivo", "banner", "pvc", "acm", "papel", "outro"] },
    quantidade: { type: ["number", "null"], description: "Quantidade na unidade indicada (ex: metragem total em m² = largura x comprimento do rolo)" },
    unidade: { type: "string", enum: ["m²", "m", "un", "rolo", "chapa", "litro"] },
    lote: { type: ["string", "null"] },
    validade: { type: ["string", "null"], description: "AAAA-MM-DD" },
    fabricante: { type: ["string", "null"] },
    codigo: { type: ["string", "null"], description: "Código/SKU do produto" },
    nota_fiscal: { type: ["string", "null"] },
    observacao: { type: ["string", "null"], description: "Outras informações úteis (largura, gramatura, cor)" },
  },
  required: ["nome", "material", "quantidade", "unidade", "lote", "validade", "fabricante", "codigo", "nota_fiscal", "observacao"],
} as const;

export type Etiqueta = {
  nome: string; material: string; quantidade: number | null; unidade: string; lote: string | null;
  validade: string | null; fabricante: string | null; codigo: string | null; nota_fiscal: string | null; observacao: string | null;
};

export const lerEtiqueta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ imagem: z.string().startsWith("data:image/").max(8_000_000) }).parse(d))
  .handler(async ({ data }): Promise<Etiqueta> => {
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    try {
      const resp = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Você lê etiquetas de materiais de comunicação visual (lonas, vinis adesivos, ACM, PVC, tintas). Extraia os dados. Para rolos, calcule a área em m² (largura x comprimento) quando possível e use unidade m². Datas no formato AAAA-MM-DD. Use null quando não houver a informação.",
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: "Extraia os dados desta etiqueta." },
            { type: "input_image", image_url: data.imagem, detail: "high" },
          ],
        }],
        text: { format: { type: "json_schema", name: "etiqueta", strict: true, schema: etiquetaSchema as never } },
      });
      return JSON.parse(textoDe(resp)) as Etiqueta;
    } catch (e) {
      erroAmigavel(e);
    }
  });

const msgSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) });

export const perguntarAssistente = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ mensagens: z.array(msgSchema).min(1).max(30) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const [serv, itens, movs] = await Promise.all([
      sb.from("servicos")
        .select("numero_pedido,numero_os,status,prioridade,material,largura,altura,quantidade,quantidade_impressa,area,valor,previsao_entrega,data_entrada,clientes(nome),maquinas(nome)")
        .not("status", "in", "(entregue,cancelado)").order("previsao_entrega").limit(80),
      sb.from("estoque_itens").select("nome,material,unidade,quantidade,minimo,padrao"),
      sb.from("estoque_movimentos").select("tipo,quantidade,motivo,observacao,created_at,estoque_itens(nome)").order("created_at", { ascending: false }).limit(30),
    ]);
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    const contexto = JSON.stringify({ hoje, servicos_em_aberto: serv.data ?? [], estoque: itens.data ?? [], ultimas_movimentacoes: movs.data ?? [] });
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    try {
      const resp = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Você é o assistente da Dumke Outdoors, gráfica de impressão digital e comunicação visual (lonas, adesivos, banners, ACM, PVC, outdoors). " +
          "Ajuda atendimento, produção, acabamento, estoque e gestão: orçamentos e cálculo de m², aproveitamento de bobina, escolha de material, acabamentos (ilhós, bainha, solda, laminação), prioridades da fila, prazos e reposição de estoque. " +
          "Responda em português do Brasil, de forma curta e prática, em texto simples (sem Markdown, sem tabelas, sem asteriscos); use listas com hífen quando ajudar. Use os dados reais do sistema abaixo quando a pergunta for sobre a operação; não invente pedidos. " +
          "Status: entrada=Aguardando liberação, arte=Em produção, impressao=Impresso, acabamento=Em acabamento, conferencia=Finalizado.\n\nDADOS DO SISTEMA:\n" + contexto,
        input: data.mensagens.map((m) => ({ role: m.role, content: m.content })),
      });
      return { texto: textoDe(resp) };
    } catch (e) {
      erroAmigavel(e);
    }
  });
