import { Retrabalho } from "@/components/Retrabalho";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useServicos, type Servico } from "@/lib/dados";
import { STATUS_LIST, fmtData, fmtNum, materialLabel, statusInfo, type Status } from "@/lib/dominio";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Play, Printer, CheckCircle2, FileDown, ListPlus, Undo2, Pause, PlayCircle } from "lucide-react";
import { BaixaParcialDialog, Progresso } from "@/components/BaixaParcial";
import { ETAPA_ANTERIOR } from "@/lib/impressao";
import { apareceNaColuna, saldoAcabamento } from "@/lib/fluxo-continuo";
import { AcabamentoParcialDialog } from "@/components/AcabamentoParcial";

export const Route = createFileRoute("/_authenticated/impressor")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Painel do impressor — Dumke Outdoors" },
      { name: "description", content: "Painel simplificado para o impressor iniciar, imprimir e dar baixa nos serviços." },
      { property: "og:title", content: "Painel do impressor — Dumke Outdoors" },
      { property: "og:description", content: "Fila de impressão e baixa de serviços." },
    ],
  }),
  component: Impressor,
});

const ATIVOS: Status[] = ["arte", "impressao", "acabamento"];
const MOTIVOS_PAUSA = ["Falta de tinta", "Troca de bobina", "Problema na máquina", "Aguardando material", "Aguardando cliente", "Fim do turno"];

function Impressor() {
  const { data: servicos } = useServicos();
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<Status | "todos">("todos");
  const [baixa, setBaixa] = useState<Servico | null>(null);
  const [obs, setObs] = useState("");
  const [parcial, setParcial] = useState<Servico | null>(null);
  const [acabamento, setAcabamento] = useState<Servico | null>(null);
  const [pausar, setPausar] = useState<Servico | null>(null);
  const [motivoPausa, setMotivoPausa] = useState("");
  const [retorno, setRetorno] = useState<Servico | null>(null);
  const [motivoRetorno, setMotivoRetorno] = useState("");
  const atualizar = () => {
    for (const chave of ["servicos", "baixas", "historico", "estoque_itens", "estoque_movimentos"]) {
      qc.invalidateQueries({ queryKey: [chave] });
    }
  };

  const log = useQuery({
    queryKey: ["baixas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("servico_baixas")
        .select("id, acao, observacao, created_at, usuario_id, servicos(numero_pedido)")
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      const ids = [...new Set((data ?? []).map((d) => d.usuario_id).filter(Boolean))] as string[];
      const { data: perfis } = ids.length
        ? await supabase.from("profiles").select("id,nome").in("id", ids)
        : { data: [] as { id: string; nome: string }[] };
      return (data ?? []).map((d) => ({ ...d, nome: perfis?.find((p) => p.id === d.usuario_id)?.nome ?? "—" }));
    },
  });

  const mudar = useMutation({
    mutationFn: async ({ s, status, acao, observacao }: { s: Servico; status: Status; acao: string; observacao?: string }) => {
      const { error } = await supabase.rpc("acao_impressor", {
        _servico: s.id, _acao: "avancar", _versao: s.updated_at, _status: status, _motivo: observacao ?? "",
      });
      if (error) throw new Error(error.message || "Sem permissão para alterar este serviço.");
    },
    onSuccess: (_, v) => {
      toast.success(`Pedido #${v.s.numero_pedido}: ${v.acao}`);
      atualizar();
      setBaixa(null);
      setObs("");
    },
    onError: (e: Error) => { toast.error(e.message); atualizar(); },
  });

  const pausa = useMutation({
    mutationFn: async ({ s, pausado, motivo }: { s: Servico; pausado: boolean; motivo?: string }) => {
      const { error } = await supabase.rpc("acao_impressor", {
        _servico: s.id, _acao: pausado ? "pausar" : "retomar", _versao: s.updated_at, _motivo: motivo ?? "",
      });
      if (error) throw new Error(error.message || "Sem permissão para alterar este serviço.");
    },
    onSuccess: (_, v) => {
      toast.success(`Pedido #${v.s.numero_pedido} ${v.pausado ? "pausado" : "retomado"}`);
      atualizar();
      setPausar(null);
      setMotivoPausa("");
    },
    onError: (e: Error) => { toast.error(e.message); atualizar(); },
  });

  const voltar = useMutation({
    mutationFn: async () => {
      if (!retorno) throw new Error("Selecione um pedido.");
      const { error } = await supabase.rpc("acao_impressor", {
        _servico: retorno.id, _acao: "voltar", _versao: retorno.updated_at, _motivo: motivoRetorno.trim(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Pedido voltou à etapa anterior"); atualizar(); setRetorno(null); setMotivoRetorno(""); },
    onError: (e: Error) => { toast.error(e.message); atualizar(); setRetorno(null); },
  });

  async function abrirArte(path: string) {
    const { data } = await supabase.storage.from("artes").createSignedUrl(path, 600);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  }

  const todos = (servicos ?? []).filter((s) => s.processo !== "recorte");
  const ativos = todos.filter((s) => ATIVOS.includes(s.status) && (filtro === "todos" || apareceNaColuna(s, filtro)));
  const pendentes = todos.filter((s) => s.status === "entrada");
  const finalizados = todos.filter((s) => s.status === "conferencia").slice(0, 8);

  return (
    <div className="space-y-6">
      <header>
        <span className="label-caps">Produção</span>
        <h1 className="font-display text-3xl font-extrabold">Painel do impressor</h1>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["entrada", ...ATIVOS] as Status[]).map((st) => {
          const info = statusInfo(st);
          return (
            <Button variant="outline"
              key={st}
              onClick={() => setFiltro(st === "entrada" ? "todos" : filtro === st ? "todos" : st)}
              className={`h-auto flex-col items-start gap-0 p-4 text-left whitespace-normal ${filtro === st ? "ring-2 ring-primary" : ""}`}
            >
              <p className="label-caps flex items-center gap-2"><span className={`size-2 rounded-full ${info.dot}`} />{info.label}</p>
              <p className="num mt-1 text-3xl font-bold">{todos.filter((s) => apareceNaColuna(s, st)).length}</p>
            </Button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-3">
          <h2 className="label-caps">Serviços ativos {filtro !== "todos" && `· ${statusInfo(filtro).label}`}</h2>
          {ativos.length === 0 && <p className="panel p-6 text-sm text-muted-foreground">Nenhum serviço ativo.</p>}
          {ativos.map((s) => (
            <article key={s.id} className={`panel space-y-3 p-4 ${s.pausado ? "border-st-acabamento/60 ring-1 ring-st-acabamento/40" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-lg font-bold">Pedido #{s.numero_pedido} <span className="text-sm text-muted-foreground">· OS {s.numero_os ?? "—"}</span></p>
                  {s.processo === "impressao_recorte" && <p className="text-xs font-semibold text-primary">Impresso + recortado — depois de imprimir, vai para o recorte</p>}
                  <p className="text-sm">{s.clientes?.nome}{s.clientes?.empresa ? ` — ${s.clientes.empresa}` : ""}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {s.pausado && (
                    <span className="flex items-center gap-1 rounded-full border border-st-acabamento/50 bg-st-acabamento/15 px-2 py-0.5 text-xs font-semibold text-st-acabamento">
                      <Pause className="size-3" /> Pausado{s.pausa_motivo ? ` · ${s.pausa_motivo}` : ""}
                    </span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${statusInfo(s.status).token}`}>{statusInfo(s.status).label}</span>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <div><dt className="label-caps">Material</dt><dd>{materialLabel(s.material, s.material_outro)}</dd></div>
                <div><dt className="label-caps">Medidas</dt><dd className="num">{fmtNum(Number(s.largura))} × {fmtNum(Number(s.altura))} m · {s.quantidade} un</dd></div>
                <div><dt className="label-caps">Máquina / Operador</dt><dd>{s.maquinas?.nome ?? "—"} / {s.operadores?.nome ?? "—"}</dd></div>
                <div><dt className="label-caps">Entrada → Previsão</dt><dd className="num">{fmtData(s.data_entrada)} → {fmtData(s.previsao_entrega)}</dd></div>
              </dl>
              <Progresso s={s} />
              <Retrabalho s={s} />
              {s.observacao && <p className="rounded-md bg-muted p-2 text-sm">{s.observacao}</p>}
              <div className="flex flex-wrap gap-2">
                {s.arte_path && (
                  <Button size="sm" variant="outline" onClick={() => { if (s.arte_path) abrirArte(s.arte_path); }}><FileDown className="mr-1 size-4" /> Arte</Button>
                )}
                <Button size="sm" variant={(s.quantidade_impressa ?? 0) < (s.quantidade ?? 0) ? "default" : "outline"} disabled={s.pausado || mudar.isPending || pausa.isPending} onClick={() => setParcial(s)}>
                  <ListPlus className="mr-1 size-4" /> {(s.quantidade_impressa ?? 0) < (s.quantidade ?? 0) ? "Registrar impressão" : "Ajustar impressão"}
                </Button>
                {s.status === "arte" && (
                  <Button size="sm" variant="outline" disabled={s.pausado || mudar.isPending || pausa.isPending} onClick={() => mudar.mutate({ s, status: "impressao", acao: "Marcado como impresso" })}>
                    <Printer className="mr-1 size-4" /> Marcar impresso
                  </Button>
                )}
                {s.status === "impressao" && (
                  <Button size="sm" variant="secondary" disabled={s.pausado || mudar.isPending || pausa.isPending} onClick={() => mudar.mutate({ s, status: "acabamento", acao: "Enviado para acabamento" })}>
                    Enviar p/ acabamento
                  </Button>
                )}
                {(saldoAcabamento(s) > 0 || s.quantidade_acabada > 0) && <Button size="sm" variant="secondary" onClick={() => setAcabamento(s)}>Registrar acabamento ({saldoAcabamento(s)} disponíveis)</Button>}
                <Button size="sm" variant="outline" disabled={s.pausado || mudar.isPending || pausa.isPending || (s.fluxo_continuo && s.quantidade_acabada < s.quantidade)} className="border-st-entregue/50 text-st-entregue" onClick={() => setBaixa(s)}>
                  <CheckCircle2 className="mr-1 size-4" /> Dar baixa
                </Button>
                {s.pausado ? (
                  <Button size="sm" variant="outline" disabled={pausa.isPending || mudar.isPending} onClick={() => pausa.mutate({ s, pausado: false })}>
                    <PlayCircle className="mr-1 size-4" /> Retomar
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" disabled={pausa.isPending || mudar.isPending} onClick={() => setPausar(s)}>
                    <Pause className="mr-1 size-4" /> Pausar
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setRetorno(s)} disabled={mudar.isPending || pausa.isPending}>
                  <Undo2 className="mr-1 size-4" /> Voltar etapa
                </Button>
              </div>
            </article>
          ))}
        </section>

        <aside className="space-y-6">
          <section className="panel p-4">
            <h2 className="label-caps mb-3">Aguardando liberação ({pendentes.length})</h2>
            <ul className="space-y-2">
              {pendentes.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>#{s.numero_pedido} · {s.clientes?.nome}<br /><span className="text-xs text-muted-foreground">{materialLabel(s.material, s.material_outro)} · {fmtNum(Number(s.area ?? 0))} m²</span></span>
                  <Button size="sm" disabled={mudar.isPending} onClick={() => mudar.mutate({ s, status: "arte", acao: "Iniciado" })}><Play className="mr-1 size-3" /> Iniciar</Button>
                </li>
              ))}
              {pendentes.length === 0 && <li className="text-sm text-muted-foreground">Nada pendente.</li>}
            </ul>
          </section>
          <section className="panel p-4">
            <h2 className="label-caps mb-3">Finalizados recentes ({finalizados.length})</h2>
            <ul className="space-y-2">
              {finalizados.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">#{s.numero_pedido} · {s.clientes?.nome}</span>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" aria-label={`Ajustar impressão do pedido ${s.numero_pedido}`} onClick={() => setParcial(s)}><ListPlus className="size-4" /></Button>
                    {s.fluxo_continuo && <Button size="sm" variant="ghost" aria-label={`Corrigir acabamento do pedido ${s.numero_pedido}`} onClick={() => setAcabamento(s)}><CheckCircle2 className="size-4" /></Button>}
                    <Button size="sm" variant="outline" onClick={() => setRetorno(s)}><Undo2 className="mr-1 size-3" /> Reabrir</Button>
                  </div>
                </li>
              ))}
              {finalizados.length === 0 && <li className="text-sm text-muted-foreground">Nenhum.</li>}
            </ul>
          </section>
          <section className="panel p-4">
            <h2 className="label-caps mb-3">Log de baixas</h2>
            <ul className="space-y-2 text-xs">
              {(log.data ?? []).map((l) => (
                <li key={l.id} className="border-b border-border/60 pb-2">
                  <strong>#{(l.servicos as { numero_pedido: number } | null)?.numero_pedido}</strong> {l.acao} — {l.nome}
                  <br /><span className="text-muted-foreground">{new Date(l.created_at).toLocaleString("pt-BR")}{l.observacao ? ` · ${l.observacao}` : ""}</span>
                </li>
              ))}
              {(log.data ?? []).length === 0 && <li className="text-muted-foreground">Sem registros.</li>}
            </ul>
          </section>
        </aside>
      </div>

      <BaixaParcialDialog s={parcial} onClose={() => setParcial(null)} />
      {acabamento && <AcabamentoParcialDialog key={acabamento.id} s={acabamento} onClose={() => setAcabamento(null)} />}
      <Dialog open={!!retorno} onOpenChange={(v) => { if (!v) { setRetorno(null); setMotivoRetorno(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Voltar etapa — Pedido #{retorno?.numero_pedido}</DialogTitle></DialogHeader>
          <p className="text-sm">{retorno && ETAPA_ANTERIOR[retorno.status] ? `Destino: ${statusInfo(ETAPA_ANTERIOR[retorno.status] ?? "entrada").label}` : ""}</p>
          <Textarea aria-label="Motivo do retorno" placeholder="Motivo do retorno (obrigatório)" value={motivoRetorno} maxLength={500} onChange={(e) => setMotivoRetorno(e.target.value)} />
          <DialogFooter><Button disabled={!motivoRetorno.trim() || voltar.isPending} onClick={() => voltar.mutate()}>Confirmar retorno</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!pausar} onOpenChange={(v) => { if (!v) { setPausar(null); setMotivoPausa(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Pausar impressão — Pedido #{pausar?.numero_pedido}</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-2">
            {MOTIVOS_PAUSA.map((m) => (
              <Button key={m} size="sm" variant={motivoPausa === m ? "default" : "outline"} onClick={() => setMotivoPausa(m)}>{m}</Button>
            ))}
          </div>
          <Textarea placeholder="Motivo da pausa" value={motivoPausa} maxLength={200} onChange={(e) => setMotivoPausa(e.target.value)} />
          <DialogFooter>
            <Button disabled={!motivoPausa.trim() || pausa.isPending} onClick={() => pausar && pausa.mutate({ s: pausar, pausado: true, motivo: motivoPausa.trim() })}>
              Pausar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!baixa} onOpenChange={(v) => !v && setBaixa(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Dar baixa — Pedido #{baixa?.numero_pedido}</DialogTitle></DialogHeader>
          <Textarea placeholder="Observação (opcional)" value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} />
          <DialogFooter>
            <Button disabled={mudar.isPending} onClick={() => baixa && mudar.mutate({ s: baixa, status: "conferencia", acao: "Baixa (finalizado)", observacao: obs })}>
              Confirmar baixa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

void STATUS_LIST;
