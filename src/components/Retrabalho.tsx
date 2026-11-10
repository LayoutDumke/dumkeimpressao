import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RotateCcw, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMaquinas, type Servico } from "@/lib/dados";
import { useRetrabalhos } from "@/lib/retrabalho-dados";
import { areaRetrabalho, FOLHAS_PADRAO, MOTIVOS_RETRABALHO, type ModoRetrabalho } from "@/lib/retrabalho";
import { fmtNum } from "@/lib/dominio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Retrabalho({ s, compacto = false }: { s: Servico; compacto?: boolean }) {
  const { data } = useRetrabalhos();
  const [aberto, setAberto] = useState(false);
  const registros = (data ?? []).filter((r) => r.servico_id === s.id);
  const pendentes = registros.filter((r) => !r.concluido_at);
  if (s.status === "entrada" || s.status === "cancelado") return null;
  return <div className="space-y-1">
    {pendentes.length > 0 && <p className="text-xs font-semibold text-st-cancelado">Retrabalho pendente · {pendentes.map((r) => `${r.quantidade} ${r.modo === "area" ? "m²" : r.modo}${r.modo === "folhas" ? ` / ${r.folhas_por_unidade} por outdoor` : ""}`).join(" · ")}</p>}
    <Button size={compacto ? "icon" : "sm"} variant="outline" className={compacto ? "size-7" : "gap-1"} title="Registrar retrabalho / perda" aria-label="Registrar retrabalho / perda" onClick={() => setAberto(true)}><RotateCcw className="size-4" />{!compacto && "Retrabalho / perda"}</Button>
    {aberto && <RetrabalhoDialog s={s} onClose={() => setAberto(false)} />}
  </div>;
}

function RetrabalhoDialog({ s, onClose }: { s: Servico; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: maquinas } = useMaquinas();
  const { data: registros } = useRetrabalhos();
  const [modo, setModo] = useState<ModoRetrabalho>("folhas");
  const [folhas, setFolhas] = useState(FOLHAS_PADRAO);
  const [qtd, setQtd] = useState(0);
  const [motivo, setMotivo] = useState(MOTIVOS_RETRABALHO[0] ?? "Outro");
  const [maquina, setMaquina] = useState(s.maquina_id ?? "nenhuma");
  const [obs, setObs] = useState("");
  let area = 0;
  let erro = "";
  try { area = areaRetrabalho(modo, Number(s.largura), Number(s.altura), s.quantidade, qtd, folhas); } catch (e) { erro = e instanceof Error ? e.message : "Quantidade inválida."; }
  const invalidar = () => {
    for (const key of ["servicos", "retrabalhos", "baixas", "estoque_itens", "estoque_movimentos", "movimentos", "historico"]) qc.invalidateQueries({ queryKey: [key] });
  };
  const salvar = useMutation({ mutationFn: async () => {
    areaRetrabalho(modo, Number(s.largura), Number(s.altura), s.quantidade, qtd, folhas);
    const { error } = await supabase.rpc("registrar_retrabalho", { _servico: s.id, _modo: modo, _quantidade: qtd, _folhas: folhas, _motivo: motivo, ...(maquina === "nenhuma" ? {} : { _maquina: maquina }), _observacao: obs });
    if (error) throw new Error(error.message);
  }, onSuccess: () => { invalidar(); setQtd(0); toast.success("Retrabalho registrado no pedido original. Perda lançada no estoque."); }, onError: (e: Error) => toast.error(e.message) });
  const concluir = useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.rpc("concluir_retrabalho", { _id: id });
    if (error) throw new Error(error.message);
  }, onSuccess: () => { invalidar(); toast.success("Reimpressão concluída, sem nova baixa de material."); }, onError: (e: Error) => toast.error(e.message) });
  const historico = (registros ?? []).filter((r) => r.servico_id === s.id);
  return <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
    <DialogHeader><DialogTitle>Retrabalho / perda — #{s.numero_pedido}</DialogTitle></DialogHeader>
    <p className="text-sm font-medium">{s.clientes?.nome} · {s.quantidade} un · {fmtNum(Number(s.largura))} × {fmtNum(Number(s.altura))} m</p>
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2 space-y-1"><Label>Calcular por</Label><Select value={modo} onValueChange={(v) => { setModo(v as ModoRetrabalho); setQtd(0); }}><SelectTrigger aria-label="Calcular por"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="folhas">Folhas de outdoor</SelectItem><SelectItem value="unidades">Peças / unidades</SelectItem><SelectItem value="area">Área livre (m²)</SelectItem></SelectContent></Select></div>
      {modo === "folhas" && <div className="space-y-1"><Label htmlFor="folhas-retrabalho">Folhas por outdoor</Label><Input id="folhas-retrabalho" type="number" min={1} max={10000} value={folhas} onChange={(e) => setFolhas(Number(e.target.value))} /></div>}
      <div className="space-y-1"><Label htmlFor="qtd-retrabalho">{modo === "area" ? "Área perdida (m²)" : modo === "folhas" ? "Folhas danificadas" : "Unidades danificadas"}</Label><Input id="qtd-retrabalho" type="number" min={0} step={modo === "area" ? "0.001" : "1"} value={qtd || ""} onChange={(e) => setQtd(Number(e.target.value))} /></div>
    </div>
    {modo !== "area" && <Button size="sm" variant="secondary" onClick={() => setQtd(s.quantidade * (modo === "folhas" ? folhas : 1))}>Retrabalho total ({s.quantidade * (modo === "folhas" ? folhas : 1)} {modo})</Button>}
    <p className="num text-sm font-semibold text-st-cancelado">Perda: {fmtNum(area, 3)} m²</p>
    {qtd > 0 && erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}
    <div className="space-y-1"><Label>Motivo</Label><Select value={motivo} onValueChange={setMotivo}><SelectTrigger aria-label="Motivo do retrabalho"><SelectValue /></SelectTrigger><SelectContent>{MOTIVOS_RETRABALHO.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-1"><Label>Máquina da ocorrência</Label><Select value={maquina} onValueChange={setMaquina}><SelectTrigger aria-label="Máquina da ocorrência"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="nenhuma">Não informada</SelectItem>{(maquinas ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
    <Textarea aria-label="Observação do retrabalho" placeholder="Observação" value={obs} maxLength={1000} onChange={(e) => setObs(e.target.value)} />
    {!s.estoque_item_id && <p className="text-xs text-destructive">Vincule um material de estoque ao pedido para registrar a perda.</p>}
    <Button disabled={!!erro || !s.estoque_item_id || salvar.isPending || concluir.isPending} onClick={() => salvar.mutate()}>Registrar perda e reimpressão</Button>
    <section className="space-y-2 border-t border-border pt-3"><h3 className="font-display font-semibold">Histórico de retrabalho</h3>{historico.length === 0 && <p className="text-xs text-muted-foreground">Nenhum retrabalho registrado.</p>}{historico.map((r) => <div key={r.id} className="space-y-1 border-b border-border pb-2 text-xs">
      <p className="font-semibold">{r.quantidade} {r.modo === "area" ? "m²" : r.modo} · {fmtNum(Number(r.area_perdida), 3)} m² · {r.concluido_at ? "Concluído" : "Pendente"}</p>
      <p>{r.motivo} · {r.maquinas?.nome ?? "Sem máquina"}</p><p className="text-muted-foreground">{new Date(r.created_at).toLocaleString("pt-BR")}{r.observacao && ` · ${r.observacao}`}</p>
      {!r.concluido_at && <Button size="sm" variant="secondary" disabled={concluir.isPending || salvar.isPending} onClick={() => concluir.mutate(r.id)}><CheckCircle2 className="mr-1 size-4" />Concluir reimpressão</Button>}
    </div>)}</section>
  </DialogContent></Dialog>;
}