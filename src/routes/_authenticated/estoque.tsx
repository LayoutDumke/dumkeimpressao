import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/lib/dados";
import { MATERIAIS, fmtNum } from "@/lib/dominio";
import { AlertaValidade, ComprasSection, FornecedoresSection } from "@/components/EstoqueExtras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowDownToLine, ArrowUpFromLine, Plus, Trash2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/estoque")({
  head: () => ({
    meta: [
      { title: "Controle de estoque — Dumke Outdoors" },
      { name: "description", content: "Controle de estoque de lonas, adesivos e materiais de impressão." },
      { property: "og:title", content: "Controle de estoque — Dumke Outdoors" },
      { property: "og:description", content: "Entradas, saídas e alertas de estoque mínimo." },
    ],
  }),
  component: Estoque,
});

type Item = {
  id: string;
  nome: string;
  material: string | null;
  unidade: string;
  quantidade: number;
  minimo: number;
};
type Mov = {
  id: string;
  tipo: string;
  quantidade: number;
  observacao: string | null;
  created_at: string;
  estoque_itens: { nome: string; unidade: string } | null;
};

const UNIDADES = ["m²", "m", "un", "rolo", "chapa", "litro"];

function Estoque() {
  const qc = useQueryClient();
  const { data: isAdmin } = useIsAdmin();
  const itens = useQuery({
    queryKey: ["estoque_itens"],
    queryFn: async (): Promise<Item[]> => {
      const { data, error } = await supabase.from("estoque_itens").select("*").order("nome");
      if (error) throw error;
      return (data ?? []) as Item[];
    },
  });
  const movs = useQuery({
    queryKey: ["estoque_movimentos"],
    queryFn: async (): Promise<Mov[]> => {
      const { data, error } = await supabase
        .from("estoque_movimentos")
        .select("id,tipo,quantidade,observacao,created_at,estoque_itens(nome,unidade)")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as unknown as Mov[];
    },
  });

  const [novo, setNovo] = useState(false);
  const [form, setForm] = useState({ nome: "", material: "lona", unidade: "m²", minimo: "0" });
  const [mov, setMov] = useState<{ item: Item; tipo: "entrada" | "saida" } | null>(null);
  const [qtd, setQtd] = useState("");
  const [obs, setObs] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["estoque_itens"] });
    qc.invalidateQueries({ queryKey: ["estoque_movimentos"] });
  };

  const criar = useMutation({
    mutationFn: async () => {
      if (!form.nome.trim()) throw new Error("Informe o nome");
      const { error } = await supabase.from("estoque_itens").insert({
        nome: form.nome.trim(),
        material: form.material as never,
        unidade: form.unidade,
        minimo: Number(form.minimo) || 0,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Item cadastrado");
      setNovo(false);
      setForm({ nome: "", material: "lona", unidade: "m²", minimo: "0" });
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const lancar = useMutation({
    mutationFn: async () => {
      const q = Number(qtd.replace(",", "."));
      if (!mov || !(q > 0)) throw new Error("Informe uma quantidade válida");
      const { error } = await supabase
        .from("estoque_movimentos")
        .insert({ item_id: mov.item.id, tipo: mov.tipo, quantidade: q, observacao: obs || null });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Movimentação registrada");
      setMov(null);
      setQtd("");
      setObs("");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const apagar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("estoque_itens").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Item excluído");
      refresh();
    },
    onError: () => toast.error("Somente administradores podem excluir itens."),
  });

  const baixos = (itens.data ?? []).filter((i) => Number(i.quantidade) <= Number(i.minimo));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="label-caps">Materiais</span>
          <h1 className="font-display text-3xl font-extrabold">Estoque</h1>
        </div>
        <Button className="font-display tracking-wide" onClick={() => setNovo(true)}>
          <Plus className="mr-1 size-4" /> Novo item
        </Button>
      </header>

      {baixos.length > 0 && (
        <div className="panel flex items-start gap-3 border-destructive/50 p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <p>
            <strong>Estoque baixo:</strong> {baixos.map((b) => b.nome).join(", ")}
          </p>
        </div>
      )}
      <AlertaValidade />

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left">
            <tr className="label-caps">
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3">Em estoque</th>
              <th className="px-4 py-3">Mínimo</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {(itens.data ?? []).length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  {itens.isLoading ? "Carregando…" : "Nenhum item cadastrado ainda."}
                </td>
              </tr>
            )}
            {(itens.data ?? []).map((i) => {
              const baixo = Number(i.quantidade) <= Number(i.minimo);
              return (
                <tr key={i.id} className="border-b border-border/60">
                  <td className="px-4 py-3 font-medium">{i.nome}</td>
                  <td className="px-4 py-3 capitalize">{i.material ?? "—"}</td>
                  <td className={`num px-4 py-3 font-semibold ${baixo ? "text-destructive" : ""}`}>
                    {fmtNum(Number(i.quantidade))} {i.unidade}
                  </td>
                  <td className="num px-4 py-3 text-muted-foreground">
                    {fmtNum(Number(i.minimo))} {i.unidade}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => setMov({ item: i, tipo: "entrada" })}>
                        <ArrowDownToLine className="mr-1 size-4" /> Entrada
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setMov({ item: i, tipo: "saida" })}>
                        <ArrowUpFromLine className="mr-1 size-4" /> Saída
                      </Button>
                      {isAdmin && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Excluir item"
                          onClick={() => confirm(`Excluir ${i.nome}?`) && apagar.mutate(i.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="panel p-4">
        <h2 className="label-caps mb-3">Últimas movimentações</h2>
        {(movs.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma movimentação.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {(movs.data ?? []).map((m) => (
              <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong className={m.tipo === "entrada" ? "text-primary" : "text-destructive"}>
                    {m.tipo === "entrada" ? "+" : "−"}
                    {fmtNum(Number(m.quantidade))} {m.estoque_itens?.unidade}
                  </strong>{" "}
                  {m.estoque_itens?.nome}
                  {m.observacao && <span className="text-muted-foreground"> — {m.observacao}</span>}
                </span>
                <span className="num text-xs text-muted-foreground">
                  {new Date(m.created_at).toLocaleString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ComprasSection itens={itens.data ?? []} />
      <FornecedoresSection isAdmin={!!isAdmin} />

      <Dialog open={novo} onOpenChange={setNovo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo item de estoque</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input value={form.nome} placeholder="Ex.: Lona 440g 3,20m" onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Material</Label>
                <Select value={form.material} onValueChange={(v) => setForm({ ...form, material: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MATERIAIS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Unidade</Label>
                <Select value={form.unidade} onValueChange={(v) => setForm({ ...form, unidade: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {UNIDADES.map((u) => (
                      <SelectItem key={u} value={u}>{u}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Estoque mínimo (alerta)</Label>
              <Input type="number" value={form.minimo} onChange={(e) => setForm({ ...form, minimo: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => criar.mutate()} disabled={criar.isPending}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!mov} onOpenChange={(v) => !v && setMov(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mov?.tipo === "entrada" ? "Entrada" : "Saída"} — {mov?.item.nome}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Quantidade ({mov?.item.unidade})</Label>
              <Input inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)} autoFocus />
            </div>
            <div className="space-y-1">
              <Label>Observação</Label>
              <Input value={obs} placeholder="Ex.: Pedido #1005, compra NF 123" onChange={(e) => setObs(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => lancar.mutate()} disabled={lancar.isPending}>Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
