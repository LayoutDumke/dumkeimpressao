import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/lib/dados";
import { MATERIAIS, fmtNum } from "@/lib/dominio";
import { AlertaValidade, ComprasSection, FornecedoresSection } from "@/components/EstoqueExtras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDownToLine, ArrowUpFromLine, Plus, Trash2, AlertTriangle, Pencil, Star, ClipboardCheck, Flame, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/estoque")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Controle de estoque — Dumke Outdoors" },
      { name: "description", content: "Estoque integrado às ordens de serviço: baixa automática, perdas, inventário e compras." },
      { property: "og:title", content: "Controle de estoque — Dumke Outdoors" },
      { property: "og:description", content: "Baixa automática por material, perdas, inventário, compras com lote e validade." },
    ],
  }),
  component: Estoque,
});

type Item = { id: string; nome: string; material: string | null; unidade: string; quantidade: number; minimo: number; padrao: boolean; codigo: string | null; largura_rolo: number | null; comprimento_rolo: number | null; uso: string; perda_padrao: number };
type Mov = {
  id: string; tipo: string; motivo: string; quantidade: number; observacao: string | null; created_at: string;
  item_id: string; estoque_itens: { nome: string; unidade: string } | null;
};

const UNIDADES = ["m²", "m", "un", "rolo", "chapa", "litro"];
const MOTIVOS: Record<string, string> = {
  manual: "Manual", compra: "Compra", consumo: "Consumo OS", consumo_parcial: "Consumo parcial",
  perda: "Perda", inventario: "Inventário",
};
type Acao = { item: Item; tipo: "entrada" | "saida" | "perda" | "inventario" };
const vazioItem = { nome: "", material: "lona", unidade: "m²", minimo: "0", codigo: "", padrao: false, largura_rolo: "", comprimento_rolo: "", uso: "ambos", perda_padrao: "0" };
const USOS: Record<string, string> = { ambos: "Impressão e recorte", impressao: "Só impressão", recorte: "Só recorte" };
const num = (v: string) => Number(v.replace(",", ".")) || 0;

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
        .select("id,tipo,motivo,quantidade,observacao,created_at,item_id,estoque_itens(nome,unidade)")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as unknown as Mov[];
    },
  });

  const [editar, setEditar] = useState<Item | "novo" | null>(null);
  const [form, setForm] = useState(vazioItem);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [qtd, setQtd] = useState("");
  const [obs, setObs] = useState("");
  const [filtroMov, setFiltroMov] = useState("todos");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["estoque_itens"] });
    qc.invalidateQueries({ queryKey: ["estoque_movimentos"] });
  };

  function abrirItem(i: Item | "novo") {
    setEditar(i);
    setForm(i === "novo" ? vazioItem : {
      nome: i.nome, material: i.material ?? "outro", unidade: i.unidade, minimo: String(i.minimo), codigo: i.codigo ?? "", padrao: i.padrao,
      largura_rolo: i.largura_rolo ? String(i.largura_rolo) : "", comprimento_rolo: i.comprimento_rolo ? String(i.comprimento_rolo) : "", uso: i.uso ?? "ambos", perda_padrao: String(i.perda_padrao ?? 0),
    });
  }

  const salvarItem = useMutation({
    mutationFn: async () => {
      if (!form.nome.trim()) throw new Error("Informe o nome");
      const payload = {
        nome: form.nome.trim(), material: form.material as never, unidade: form.unidade,
        minimo: Number(form.minimo.replace(",", ".")) || 0, codigo: form.codigo || null, padrao: form.padrao,
        largura_rolo: num(form.largura_rolo) || null, comprimento_rolo: num(form.comprimento_rolo) || null, uso: form.uso, perda_padrao: num(form.perda_padrao),
      };
      if (form.padrao) {
        // só um padrão por material
        await supabase.from("estoque_itens").update({ padrao: false }).eq("material", form.material as never).eq("uso", form.uso).eq("padrao", true);
      }
      const { error } = editar && editar !== "novo"
        ? await supabase.from("estoque_itens").update(payload).eq("id", editar.id)
        : await supabase.from("estoque_itens").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Item salvo"); setEditar(null); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const lancar = useMutation({
    mutationFn: async () => {
      if (!acao) return "ok";
      const q = Number(qtd.replace(",", "."));
      if (!(q >= 0) || qtd.trim() === "") throw new Error("Informe uma quantidade válida");
      let tipo: "entrada" | "saida" = acao.tipo === "entrada" ? "entrada" : "saida";
      let quantidade = q;
      let motivo = acao.tipo === "perda" ? "perda" : acao.tipo === "inventario" ? "inventario" : "manual";
      if (acao.tipo === "inventario") {
        const dif = q - Number(acao.item.quantidade);
        if (Math.abs(dif) < 0.0001) return "igual";
        tipo = dif > 0 ? "entrada" : "saida";
        quantidade = Math.abs(dif);
      } else if (!(q > 0)) throw new Error("Informe uma quantidade maior que zero");
      const { error } = await supabase.from("estoque_movimentos").insert({
        item_id: acao.item.id, tipo, quantidade, motivo,
        observacao: obs || (acao.tipo === "inventario" ? `Contagem: ${fmtNum(q)} ${acao.item.unidade}` : null),
      });
      if (error) throw error;
      return "ok";
    },
    onSuccess: (r) => {
      toast.success(r === "igual" ? "Contagem confere com o sistema" : "Movimentação registrada");
      setAcao(null); setQtd(""); setObs(""); refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const apagar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("estoque_itens").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Item excluído"); refresh(); },
    onError: () => toast.error("Não foi possível excluir (item com histórico ou sem permissão)."),
  });

  const lista = itens.data ?? [];
  const baixos = lista.filter((i) => Number(i.quantidade) <= Number(i.minimo));
  const semPadrao = MATERIAIS.filter((m) => m.value !== "outro" && !lista.some((i) => i.padrao && i.material === m.value));

  // Consumo dos últimos 30 dias por item → cobertura em dias
  const consumo30 = useMemo(() => {
    const lim = Date.now() - 30 * 86400000;
    const mapa = new Map<string, { consumo: number; perda: number }>();
    for (const m of movs.data ?? []) {
      if (m.tipo !== "saida" || new Date(m.created_at).getTime() < lim) continue;
      const cur = mapa.get(m.item_id) ?? { consumo: 0, perda: 0 };
      if (m.motivo === "perda") cur.perda += Number(m.quantidade);
      else if (m.motivo.startsWith("consumo")) cur.consumo += Number(m.quantidade);
      mapa.set(m.item_id, cur);
    }
    return mapa;
  }, [movs.data]);

  const movsFiltrados = (movs.data ?? []).filter((m) => filtroMov === "todos" || m.motivo === filtroMov || (filtroMov === "consumo" && m.motivo.startsWith("consumo"))).slice(0, 40);
  const totalPerda = [...consumo30.values()].reduce((a, b) => a + b.perda, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="label-caps">Materiais</span>
          <h1 className="font-display text-3xl font-extrabold">Estoque</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild><Link to="/assistente"><Sparkles className="mr-1 size-4" /> Perguntar ao assistente</Link></Button>
          <Button className="font-display tracking-wide" onClick={() => abrirItem("novo")}><Plus className="mr-1 size-4" /> Novo item</Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="panel p-4"><p className="label-caps">Itens</p><p className="num text-2xl font-bold">{lista.length}</p></div>
        <div className="panel p-4"><p className="label-caps">Abaixo do mínimo</p><p className={`num text-2xl font-bold ${baixos.length ? "text-destructive" : ""}`}>{baixos.length}</p></div>
        <div className="panel p-4"><p className="label-caps">Consumo 30 dias (OS)</p><p className="num text-2xl font-bold">{fmtNum([...consumo30.values()].reduce((a, b) => a + b.consumo, 0))}</p></div>
        <div className="panel p-4"><p className="label-caps">Perdas 30 dias</p><p className={`num text-2xl font-bold ${totalPerda ? "text-destructive" : ""}`}>{fmtNum(totalPerda)}</p></div>
      </div>

      {baixos.length > 0 && (
        <div className="panel flex items-start gap-3 border-destructive/50 p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <p><strong>Repor estoque:</strong> {baixos.map((b) => `${b.nome} (${fmtNum(Number(b.quantidade))} ${b.unidade})`).join(", ")}</p>
        </div>
      )}
      {semPadrao.length > 0 && lista.length > 0 && (
        <div className="panel flex items-start gap-3 p-4 text-sm">
          <Star className="size-5 shrink-0 text-primary" />
          <p>
            Sem material padrão para: <strong>{semPadrao.map((m) => m.label).join(", ")}</strong>. Pedidos desses materiais não baixam estoque automaticamente.
            Clique em <Star className="inline size-3" /> num item para torná-lo padrão.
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
              <th className="px-4 py-3">Cobertura</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">{itens.isLoading ? "Carregando…" : "Nenhum item cadastrado ainda."}</td></tr>
            )}
            {lista.map((i) => {
              const baixo = Number(i.quantidade) <= Number(i.minimo);
              const c = consumo30.get(i.id)?.consumo ?? 0;
              const dias = c > 0 ? Math.floor(Number(i.quantidade) / (c / 30)) : null;
              return (
                <tr key={i.id} className="border-b border-border/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 font-medium">
                      <button
                        aria-label={i.padrao ? "Material padrão" : "Tornar padrão"}
                        title={i.padrao ? "Padrão: pedidos deste material baixam daqui" : "Tornar padrão do material"}
                        onClick={async () => {
                          await supabase.from("estoque_itens").update({ padrao: false }).eq("material", i.material as never).eq("uso", i.uso).eq("padrao", true);
                          const { error } = await supabase.from("estoque_itens").update({ padrao: !i.padrao }).eq("id", i.id);
                          if (error) toast.error(error.message); else { toast.success(i.padrao ? "Padrão removido" : `${i.nome} agora é o padrão`); refresh(); }
                        }}
                      >
                        <Star className={`size-4 ${i.padrao ? "fill-primary text-primary" : "text-muted-foreground"}`} />
                      </button>
                      {i.nome}
                    </div>
                    <p className="text-xs text-muted-foreground">{[i.codigo && `Cód. ${i.codigo}`, i.largura_rolo && `Rolo ${fmtNum(Number(i.largura_rolo))} × ${fmtNum(Number(i.comprimento_rolo ?? 0))} m`, USOS[i.uso], Number(i.perda_padrao) ? `+${fmtNum(Number(i.perda_padrao), 0)}% perda` : ""].filter(Boolean).join(" · ")}</p>
                  </td>
                  <td className="px-4 py-3 capitalize">{i.material ?? "—"}</td>
                  <td className={`num px-4 py-3 font-semibold ${baixo ? "text-destructive" : ""}`}>{fmtNum(Number(i.quantidade))} {i.unidade}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{fmtNum(Number(i.minimo))} {i.unidade}</td>
                  <td className={`num px-4 py-3 text-xs ${dias !== null && dias <= 7 ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                    {dias === null ? "—" : `~${dias} dias`}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => setAcao({ item: i, tipo: "entrada" })}><ArrowDownToLine className="mr-1 size-4" /> Entrada</Button>
                      <Button size="sm" variant="outline" onClick={() => setAcao({ item: i, tipo: "saida" })}><ArrowUpFromLine className="mr-1 size-4" /> Saída</Button>
                      <Button size="sm" variant="outline" onClick={() => setAcao({ item: i, tipo: "perda" })}><Flame className="mr-1 size-4" /> Perda</Button>
                      <Button size="sm" variant="outline" onClick={() => { setAcao({ item: i, tipo: "inventario" }); setQtd(String(i.quantidade)); }}><ClipboardCheck className="mr-1 size-4" /> Contagem</Button>
                      <Button size="icon" variant="ghost" aria-label="Editar item" onClick={() => abrirItem(i)}><Pencil className="size-4" /></Button>
                      {isAdmin && (
                        <Button size="icon" variant="ghost" aria-label="Excluir item" onClick={() => confirm(`Excluir ${i.nome}?`) && apagar.mutate(i.id)}>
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label-caps">Extrato de movimentações</h2>
          <Select value={filtroMov} onValueChange={setFiltroMov}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="consumo">Consumo das OS</SelectItem>
              <SelectItem value="compra">Compras</SelectItem>
              <SelectItem value="perda">Perdas</SelectItem>
              <SelectItem value="inventario">Inventário</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {movsFiltrados.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma movimentação.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {movsFiltrados.map((m) => (
              <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong className={m.tipo === "entrada" ? "text-primary" : "text-destructive"}>
                    {m.tipo === "entrada" ? "+" : "−"}{fmtNum(Number(m.quantidade))} {m.estoque_itens?.unidade}
                  </strong>{" "}
                  {m.estoque_itens?.nome}
                  <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">{MOTIVOS[m.motivo] ?? m.motivo}</span>
                  {m.observacao && <span className="text-muted-foreground"> — {m.observacao}</span>}
                </span>
                <span className="num text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString("pt-BR")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ComprasSection itens={lista} />
      <FornecedoresSection isAdmin={!!isAdmin} />

      <Dialog open={!!editar} onOpenChange={(v) => !v && setEditar(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editar === "novo" ? "Novo item de estoque" : "Editar item"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Nome</Label><Input value={form.nome} placeholder="Ex.: Lona 440g 3,20m" onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Material</Label>
                <Select value={form.material} onValueChange={(v) => setForm({ ...form, material: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{MATERIAIS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Unidade</Label>
                <Select value={form.unidade} onValueChange={(v) => setForm({ ...form, unidade: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{UNIDADES.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Estoque mínimo</Label><Input inputMode="decimal" value={form.minimo} onChange={(e) => setForm({ ...form, minimo: e.target.value })} /></div>
              <div className="space-y-1"><Label>Código / SKU</Label><Input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} /></div>
              <div className="space-y-1">
                <Label>Uso</Label>
                <Select value={form.uso} onValueChange={(v) => setForm({ ...form, uso: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(USOS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Perda extra / puxada (%)</Label><Input inputMode="decimal" value={form.perda_padrao} onChange={(e) => setForm({ ...form, perda_padrao: e.target.value })} /></div>
              <div className="space-y-1"><Label>Largura do rolo (m)</Label><Input inputMode="decimal" placeholder="1,27" value={form.largura_rolo} onChange={(e) => setForm({ ...form, largura_rolo: e.target.value })} /></div>
              <div className="space-y-1"><Label>Comprimento do rolo (m)</Label><Input inputMode="decimal" placeholder="50" value={form.comprimento_rolo} onChange={(e) => setForm({ ...form, comprimento_rolo: e.target.value })} /></div>
            </div>
            {num(form.largura_rolo) > 0 && num(form.comprimento_rolo) > 0 && (
              <p className="text-xs text-muted-foreground">1 rolo = {fmtNum(num(form.largura_rolo) * num(form.comprimento_rolo))} m². Com rolo informado, a baixa usa os metros lineares que saem da máquina (inclui o refile da largura).</p>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.padrao} onChange={(e) => setForm({ ...form, padrao: e.target.checked })} />
              Material padrão — pedidos deste material baixam deste item automaticamente
            </label>
          </div>
          <DialogFooter><Button onClick={() => salvarItem.mutate()} disabled={salvarItem.isPending}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!acao} onOpenChange={(v) => { if (!v) { setAcao(null); setQtd(""); setObs(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {{ entrada: "Entrada", saida: "Saída", perda: "Registrar perda", inventario: "Contagem de inventário" }[acao?.tipo ?? "entrada"]} — {acao?.item.nome}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {acao?.tipo === "inventario" && (
              <p className="text-sm text-muted-foreground">No sistema: <strong>{fmtNum(Number(acao.item.quantidade))} {acao.item.unidade}</strong>. Informe quanto há fisicamente; a diferença é ajustada.</p>
            )}
            <div className="space-y-1">
              <Label>{acao?.tipo === "inventario" ? "Quantidade contada" : "Quantidade"} ({acao?.item.unidade})</Label>
              <Input inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)} autoFocus />
            </div>
            <div className="space-y-1">
              <Label>{acao?.tipo === "perda" ? "Motivo da perda" : "Observação"}</Label>
              <Input value={obs} placeholder={acao?.tipo === "perda" ? "Ex.: erro de cor, cabeça entupida, pedido #1042" : "Ex.: Pedido #1005"} onChange={(e) => setObs(e.target.value)} />
            </div>
          </div>
          <DialogFooter><Button onClick={() => lancar.mutate()} disabled={lancar.isPending}>Registrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
