import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fmtData, fmtMoeda, fmtNum, hojeISO } from "@/lib/dominio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Camera, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { lerEtiqueta, type Etiqueta } from "@/lib/ia.functions";

function reduzir(file: File): Promise<string> {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => falha(new Error("Não foi possível abrir a imagem"));
    img.src = URL.createObjectURL(file);
  });
}

type ItemMin = { id: string; nome: string; unidade: string };

function useFornecedores() {
  return useQuery({
    queryKey: ["fornecedores"],
    queryFn: async () => {
      const { data, error } = await supabase.from("fornecedores").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

function useCompras() {
  return useQuery({
    queryKey: ["estoque_compras"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estoque_compras")
        .select("*, estoque_itens(nome,unidade), fornecedores(nome)")
        .order("data_compra", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}

function diasAte(data: string) {
  return Math.round((new Date(data + "T00:00:00").getTime() - new Date(hojeISO() + "T00:00:00").getTime()) / 86400000);
}

export function AlertaValidade() {
  const { data } = useCompras();
  const proximos = (data ?? []).filter((c) => c.validade && diasAte(c.validade) <= 30);
  if (!proximos.length) return null;
  return (
    <div className="panel flex items-start gap-3 border-destructive/50 p-4 text-sm">
      <AlertTriangle className="size-5 shrink-0 text-destructive" />
      <div>
        <strong>Validade:</strong>{" "}
        {proximos.map((c) => {
          const d = diasAte(c.validade!);
          return `${c.estoque_itens?.nome} (${d < 0 ? "vencido" : `vence em ${d} dia(s)`} — ${fmtData(c.validade)})`;
        }).join("; ")}
      </div>
    </div>
  );
}

export function ComprasSection({ itens }: { itens: ItemMin[] }) {
  const qc = useQueryClient();
  const compras = useCompras();
  const { data: fornecedores } = useFornecedores();
  const [aberto, setAberto] = useState(false);
  const vazio = { item_id: "", fornecedor_id: "", quantidade: "", valor_unitario: "", data_compra: hojeISO(), validade: "", nota_fiscal: "", lote: "" };
  const [f, setF] = useState(vazio);
  const ler = useServerFn(lerEtiqueta);
  const [lendo, setLendo] = useState(false);
  const [lida, setLida] = useState<Etiqueta | null>(null);

  async function lerFoto(file: File) {
    setLendo(true);
    try {
      const imagem = await reduzir(file);
      const e = await ler({ data: { imagem } });
      setLida(e);
      const alvo = e.nome.toLowerCase();
      const achado = itens.find((i) => i.nome.toLowerCase() === alvo)
        ?? itens.find((i) => alvo.includes(i.nome.toLowerCase()) || i.nome.toLowerCase().includes(alvo));
      setF((x) => ({
        ...x,
        item_id: achado?.id ?? x.item_id,
        quantidade: e.quantidade != null ? String(e.quantidade).replace(".", ",") : x.quantidade,
        validade: e.validade ?? x.validade,
        nota_fiscal: e.nota_fiscal ?? x.nota_fiscal,
        lote: e.lote ?? x.lote,
      }));
      setAberto(true);
      toast.success(achado ? `Etiqueta lida: ${achado.nome}` : "Etiqueta lida — item não encontrado, crie-o abaixo");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLendo(false);
    }
  }

  async function criarItemDaEtiqueta() {
    if (!lida) return;
    const { data, error } = await supabase.from("estoque_itens")
      .insert({ nome: lida.nome, material: lida.material as never, unidade: lida.unidade, codigo: lida.codigo })
      .select("id").single();
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["estoque_itens"] });
    setF((x) => ({ ...x, item_id: data.id }));
    toast.success("Item criado");
  }

  const salvar = useMutation({
    mutationFn: async () => {
      const q = Number(f.quantidade.replace(",", "."));
      if (!f.item_id || !(q > 0)) throw new Error("Escolha o item e a quantidade");
      const { error } = await supabase.from("estoque_compras").insert({
        item_id: f.item_id,
        fornecedor_id: f.fornecedor_id || null,
        quantidade: q,
        valor_unitario: Number(f.valor_unitario.replace(",", ".")) || 0,
        data_compra: f.data_compra,
        validade: f.validade || null,
        nota_fiscal: f.nota_fiscal || null,
        lote: f.lote || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Compra registrada e estoque atualizado");
      setAberto(false);
      setF(vazio);
      qc.invalidateQueries({ queryKey: ["estoque_compras"] });
      qc.invalidateQueries({ queryKey: ["estoque_itens"] });
      qc.invalidateQueries({ queryKey: ["estoque_movimentos"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label-caps">Compras</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={lendo} asChild>
            <label className="cursor-pointer">
              <Camera className="mr-1 size-4" /> {lendo ? "Lendo etiqueta…" : "Entrada por foto da etiqueta"}
              <input type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) lerFoto(file); }} />
            </label>
          </Button>
          <Button size="sm" onClick={() => { setLida(null); setAberto(true); }}>
            <ShoppingCart className="mr-1 size-4" /> Registrar compra
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left">
            <tr className="label-caps">
              <th className="px-3 py-2">Data</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Fornecedor</th>
              <th className="px-3 py-2">Qtd.</th>
              <th className="px-3 py-2">Total</th>
              <th className="px-3 py-2">Validade</th>
              <th className="px-3 py-2">Lote</th>
              <th className="px-3 py-2">NF</th>
            </tr>
          </thead>
          <tbody>
            {(compras.data ?? []).length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Nenhuma compra registrada.</td></tr>
            )}
            {(compras.data ?? []).map((c) => {
              const vence = c.validade ? diasAte(c.validade) : null;
              return (
                <tr key={c.id} className="border-b border-border/60">
                  <td className="num px-3 py-2">{fmtData(c.data_compra)}</td>
                  <td className="px-3 py-2">{c.estoque_itens?.nome}</td>
                  <td className="px-3 py-2">{c.fornecedores?.nome ?? "—"}</td>
                  <td className="num px-3 py-2">{fmtNum(Number(c.quantidade))} {c.estoque_itens?.unidade}</td>
                  <td className="num px-3 py-2">{fmtMoeda(Number(c.quantidade) * Number(c.valor_unitario))}</td>
                  <td className={`num px-3 py-2 ${vence !== null && vence <= 30 ? "font-semibold text-destructive" : ""}`}>{fmtData(c.validade)}</td>
                  <td className="px-3 py-2">{c.lote ?? "—"}</td>
                  <td className="px-3 py-2">{c.nota_fiscal ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar compra</DialogTitle></DialogHeader>
          {lida && (
            <div className="rounded-md bg-muted p-3 text-xs">
              <p><strong>Lido da etiqueta:</strong> {lida.nome}{lida.fabricante ? ` · ${lida.fabricante}` : ""}{lida.codigo ? ` · Cód. ${lida.codigo}` : ""}</p>
              {lida.observacao && <p className="text-muted-foreground">{lida.observacao}</p>}
              {!f.item_id && <Button size="sm" variant="outline" className="mt-2" onClick={criarItemDaEtiqueta}>Criar item “{lida.nome}”</Button>}
              <p className="mt-1 text-muted-foreground">Confira os campos antes de salvar.</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1">
              <Label>Item</Label>
              <Select value={f.item_id} onValueChange={(v) => setF({ ...f, item_id: v })}>
                <SelectTrigger><SelectValue placeholder="Escolha o item" /></SelectTrigger>
                <SelectContent>
                  {itens.map((i) => <SelectItem key={i.id} value={i.id}>{i.nome} ({i.unidade})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1">
              <Label>Fornecedor</Label>
              <Select value={f.fornecedor_id} onValueChange={(v) => setF({ ...f, fornecedor_id: v })}>
                <SelectTrigger><SelectValue placeholder="Escolha o fornecedor" /></SelectTrigger>
                <SelectContent>
                  {(fornecedores ?? []).map((x) => <SelectItem key={x.id} value={x.id}>{x.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Quantidade</Label><Input inputMode="decimal" value={f.quantidade} onChange={(e) => setF({ ...f, quantidade: e.target.value })} /></div>
            <div className="space-y-1"><Label>Valor unitário (R$)</Label><Input inputMode="decimal" value={f.valor_unitario} onChange={(e) => setF({ ...f, valor_unitario: e.target.value })} /></div>
            <div className="space-y-1"><Label>Data da compra</Label><Input type="date" value={f.data_compra} onChange={(e) => setF({ ...f, data_compra: e.target.value })} /></div>
            <div className="space-y-1"><Label>Validade</Label><Input type="date" value={f.validade} onChange={(e) => setF({ ...f, validade: e.target.value })} /></div>
            <div className="space-y-1"><Label>Lote</Label><Input value={f.lote} onChange={(e) => setF({ ...f, lote: e.target.value })} /></div>
            <div className="space-y-1"><Label>Nota fiscal</Label><Input value={f.nota_fiscal} onChange={(e) => setF({ ...f, nota_fiscal: e.target.value })} /></div>
          </div>
          <DialogFooter><Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function FornecedoresSection({ isAdmin }: { isAdmin?: boolean }) {
  const qc = useQueryClient();
  const { data } = useFornecedores();
  const [aberto, setAberto] = useState(false);
  const vazio = { nome: "", contato: "", telefone: "", email: "", documento: "" };
  const [f, setF] = useState(vazio);
  const refresh = () => qc.invalidateQueries({ queryKey: ["fornecedores"] });

  const salvar = useMutation({
    mutationFn: async () => {
      if (!f.nome.trim()) throw new Error("Informe o nome");
      const { error } = await supabase.from("fornecedores").insert({
        nome: f.nome.trim(), contato: f.contato || null, telefone: f.telefone || null, email: f.email || null, documento: f.documento || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Fornecedor cadastrado"); setAberto(false); setF(vazio); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const apagar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fornecedores").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Fornecedor excluído"); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label-caps">Fornecedores</h2>
        <Button size="sm" variant="outline" onClick={() => setAberto(true)}><Plus className="mr-1 size-4" /> Novo fornecedor</Button>
      </div>
      {(data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum fornecedor cadastrado.</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {(data ?? []).map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <strong>{x.nome}</strong>
                <span className="text-muted-foreground">
                  {[x.contato, x.telefone, x.email, x.documento].filter(Boolean).map((s) => ` · ${s}`).join("")}
                </span>
              </span>
              {isAdmin && (
                <Button size="icon" variant="ghost" aria-label="Excluir fornecedor" onClick={() => confirm(`Excluir ${x.nome}?`) && apagar.mutate(x.id)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo fornecedor</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1"><Label>Nome</Label><Input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
            <div className="space-y-1"><Label>Contato</Label><Input value={f.contato} onChange={(e) => setF({ ...f, contato: e.target.value })} /></div>
            <div className="space-y-1"><Label>Telefone</Label><Input value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} /></div>
            <div className="space-y-1"><Label>E-mail</Label><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="space-y-1"><Label>CNPJ/CPF</Label><Input value={f.documento} onChange={(e) => setF({ ...f, documento: e.target.value })} /></div>
          </div>
          <DialogFooter><Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
