import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { perguntarAssistente } from "@/lib/ia.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, Send, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/assistente")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Assistente de comunicação visual — Dumke Outdoors" },
      { name: "description", content: "Assistente inteligente para produção, estoque, orçamentos e fluxo da gráfica." },
      { property: "og:title", content: "Assistente — Dumke Outdoors" },
      { property: "og:description", content: "Tire dúvidas sobre pedidos, materiais, acabamentos e estoque." },
    ],
  }),
  component: Assistente,
});

type Msg = { role: "user" | "assistant"; content: string };
const SUGESTOES = [
  "O que está atrasado e o que devo imprimir primeiro hoje?",
  "Quais materiais preciso comprar esta semana?",
  "Quantos m² de lona preciso para 5 outdoors de 9x3m com bainha?",
  "Qual acabamento indicar para uma faixa de rua que fica 30 dias exposta?",
];

function Assistente() {
  const perguntar = useServerFn(perguntarAssistente);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, carregando]);

  async function enviar(t: string) {
    const conteudo = t.trim();
    if (!conteudo || carregando) return;
    const novas = [...msgs, { role: "user" as const, content: conteudo }];
    setMsgs(novas); setTexto(""); setCarregando(true);
    try {
      const r = await perguntar({ data: { mensagens: novas.slice(-20) } });
      setMsgs([...novas, { role: "assistant", content: r.texto || "(sem resposta)" }]);
    } catch (e) {
      setMsgs([...novas, { role: "assistant", content: `⚠ ${(e as Error).message}` }]);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-6rem)] max-w-3xl flex-col gap-4">
      <header className="flex items-end justify-between">
        <div>
          <span className="label-caps">Inteligência</span>
          <h1 className="font-display flex items-center gap-2 text-3xl font-extrabold"><Sparkles className="size-6 text-primary" /> Assistente</h1>
          <p className="text-sm text-muted-foreground">Conhece seus pedidos em aberto e o estoque. Pergunte sobre fila, prazos, materiais e acabamentos.</p>
        </div>
        {msgs.length > 0 && <Button variant="ghost" size="sm" onClick={() => setMsgs([])}><Trash2 className="mr-1 size-4" /> Limpar</Button>}
      </header>

      <div className="panel flex-1 space-y-3 overflow-y-auto p-4">
        {msgs.length === 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {SUGESTOES.map((s) => (
              <button key={s} onClick={() => enviar(s)} className="rounded-md border border-border p-3 text-left text-sm hover:bg-muted">{s}</button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}>
            {m.content}
          </div>
        ))}
        {carregando && <div className="w-fit rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Pensando…</div>}
        <div ref={fim} />
      </div>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        <Textarea value={texto} rows={2} maxLength={2000} placeholder="Digite sua pergunta…" className="resize-none"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(texto); } }} />
        <Button type="submit" disabled={carregando || !texto.trim()} aria-label="Enviar"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}
