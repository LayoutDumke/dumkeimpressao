import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Servico } from "@/lib/dados";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function Progresso({ s, compacto = false }: { s: Servico; compacto?: boolean }) {
  const total = Math.max(1, s.quantidade ?? 1);
  const feito = Math.min(total, s.quantidade_impressa ?? 0);
  if (feito === 0 && compacto) return null;
  const pct = Math.round((feito / total) * 100);
  return (
    <div className="space-y-1">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="num text-[11px] text-muted-foreground">
        {feito.toLocaleString("pt-BR")} / {total.toLocaleString("pt-BR")} impressos ({pct}%)
      </p>
    </div>
  );
}

const ATALHOS = [1, 5, 10, 50, 100, 500];

export function BaixaParcialDialog({ s, onClose }: { s: Servico | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [qtd, setQtd] = useState(0);
  const [obs, setObs] = useState("");
  const total = s?.quantidade ?? 0;
  const feito = s?.quantidade_impressa ?? 0;
  const falta = Math.max(0, total - feito);

  const salvar = useMutation({
    mutationFn: async () => {
      if (!s) return;
      const n = Math.min(qtd, falta);
      if (n <= 0) throw new Error("Informe uma quantidade.");
      const novo = feito + n;
      const patch: { quantidade_impressa: number; status?: Servico["status"] } = { quantidade_impressa: novo };
      if (s.status === "entrada" || (novo >= total && s.status === "arte")) patch.status = novo >= total ? "impressao" : "arte";
      const { error } = await supabase.from("servicos").update(patch).eq("id", s.id);
      if (error) throw new Error("Sem permissão para alterar este serviço.");
      await supabase.from("servico_baixas").insert({
        servico_id: s.id, quantidade: n,
        acao: `+${n} impressos (${novo}/${total})`, observacao: obs || null,
      });
      return novo >= total;
    },
    onSuccess: (completo) => {
      toast.success(completo ? `Pedido #${s?.numero_pedido} 100% impresso!` : `Baixa registrada no pedido #${s?.numero_pedido}`);
      qc.invalidateQueries({ queryKey: ["servicos"] });
      qc.invalidateQueries({ queryKey: ["baixas"] });
      setQtd(0); setObs(""); onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={!!s} onOpenChange={(v) => { if (!v) { setQtd(0); onClose(); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Registrar impressão — Pedido #{s?.numero_pedido}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div className="panel p-2"><p className="label-caps">Total</p><p className="num text-lg font-bold">{total}</p></div>
          <div className="panel p-2"><p className="label-caps">Impressos</p><p className="num text-lg font-bold">{feito}</p></div>
          <div className="panel p-2"><p className="label-caps">Faltam</p><p className="num text-lg font-bold">{falta}</p></div>
        </div>
        <Input type="number" min={0} max={falta} aria-label="Quantidade" value={qtd || ""} placeholder="Quantidade impressa agora"
          onChange={(e) => setQtd(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
        <div className="flex flex-wrap gap-2">
          {ATALHOS.filter((a) => a <= falta).map((a) => (
            <Button key={a} size="sm" variant="outline" onClick={() => setQtd((q) => Math.min(falta, q + a))}>+{a}</Button>
          ))}
          {falta > 0 && <Button size="sm" variant="secondary" onClick={() => setQtd(falta)}>Tudo que falta ({falta})</Button>}
          {qtd > 0 && <Button size="sm" variant="ghost" onClick={() => setQtd(0)}>Zerar</Button>}
        </div>
        <Textarea placeholder="Observação (opcional) — ex: packs 1 ao 5" value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} />
        <DialogFooter>
          <Button disabled={qtd <= 0 || salvar.isPending} onClick={() => salvar.mutate()}>Registrar +{Math.min(qtd, falta)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
