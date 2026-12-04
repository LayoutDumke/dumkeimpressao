import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Servico } from "@/lib/dados";
import { calcularAcabamento, saldoAcabamento } from "@/lib/fluxo-continuo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AcabamentoParcialDialog({ s, onClose }: { s: Servico; onClose: () => void }) {
  const qc = useQueryClient();
  const [modo, setModo] = useState<"somar" | "corrigir">("somar");
  const [qtd, setQtd] = useState(1);
  const [motivo, setMotivo] = useState("");
  const saldo = saldoAcabamento(s);
  const salvar = useMutation({
    mutationFn: async () => {
      calcularAcabamento(modo, s.quantidade_acabada, s.quantidade_impressa, qtd, motivo);
      const { error } = await supabase.rpc("acao_impressor", {
        _servico: s.id, _versao: s.updated_at,
        _acao: modo === "somar" ? "registrar_acabamento" : "corrigir_acabamento",
        _quantidade: qtd, _motivo: motivo.trim(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Acabamento atualizado");
      for (const key of ["servicos", "baixas", "historico"]) qc.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: (e: Error) => {
      toast.error(e.message);
      qc.invalidateQueries({ queryKey: ["servicos"] });
      onClose();
    },
  });
  const valido = Number.isInteger(qtd) && (modo === "somar"
    ? qtd > 0 && qtd <= saldo
    : qtd >= 0 && qtd <= s.quantidade_impressa && qtd !== s.quantidade_acabada && motivo.trim().length > 0);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Registrar acabamento — Pedido #{s.numero_pedido}</DialogTitle></DialogHeader>
        <dl className="grid grid-cols-3 gap-3 border-y border-border py-3 text-center text-sm">
          <div><dt className="text-muted-foreground">Impressos</dt><dd className="num text-xl font-bold">{s.quantidade_impressa}</dd></div>
          <div><dt className="text-muted-foreground">Acabados</dt><dd className="num text-xl font-bold">{s.quantidade_acabada}</dd></div>
          <div><dt className="text-muted-foreground">Disponíveis</dt><dd className="num text-xl font-bold text-primary">{saldo}</dd></div>
        </dl>
        <div className="flex gap-2">
          <Button variant={modo === "somar" ? "default" : "outline"} onClick={() => { setModo("somar"); setQtd(1); }}>Somar acabados</Button>
          <Button variant={modo === "corrigir" ? "default" : "outline"} onClick={() => { setModo("corrigir"); setQtd(s.quantidade_acabada); }}>Corrigir total</Button>
        </div>
        <Input type="number" min={modo === "somar" ? 1 : 0} max={modo === "somar" ? saldo : s.quantidade_impressa} aria-label="Quantidade acabada" value={qtd} onChange={(e) => setQtd(Number(e.target.value))} />
        {modo === "somar" && <div className="flex flex-wrap gap-2">{[1, 5, 10].filter((n) => n <= saldo).map((n) => <Button key={n} size="sm" variant="outline" onClick={() => setQtd(n)}>+{n}</Button>)}{saldo > 0 && <Button size="sm" variant="secondary" onClick={() => setQtd(saldo)}>Todas disponíveis ({saldo})</Button>}</div>}
        <Textarea aria-label="Motivo do acabamento" placeholder={modo === "corrigir" ? "Motivo da correção (obrigatório)" : "Observação (opcional)"} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <DialogFooter><Button disabled={!valido || salvar.isPending} onClick={() => salvar.mutate()}>{modo === "somar" ? `Registrar ${qtd} acabado${qtd === 1 ? "" : "s"}` : `Corrigir para ${qtd}`}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}