import { Retrabalho } from "@/components/Retrabalho";
import { PreviewThumb } from "@/components/PreviewThumb";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useServicos, useIsAdmin, type Servico } from "@/lib/dados";
import {
  STATUS_LIST,
  fmtData,
  fmtMoeda,
  fmtNum,
  materialLabel,
  prioridadeInfo,
  statusInfo,
  statusLabel,
  type Status,
} from "@/lib/dominio";
import { ServicoDialog } from "@/components/ServicoDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Search, Pencil, Trash2, FileText, ChevronDown, ChevronRight, PackageCheck, Layers, List } from "lucide-react";

export const Route = createFileRoute("/_authenticated/servicos")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Serviços e pedidos — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Cadastre, pesquise e acompanhe todos os pedidos de impressão digital com material, medidas, máquina e operador.",
      },
      { property: "og:title", content: "Serviços e pedidos — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Cadastro e pesquisa de pedidos de impressão digital.",
      },
    ],
  }),
  component: Servicos,
});

function Servicos() {
  const { data: servicos, isLoading } = useServicos();
  const { data: isAdmin } = useIsAdmin();
  const queryClient = useQueryClient();
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState<Status | "todos">("todos");
  const [dialogo, setDialogo] = useState(false);
  const [editando, setEditando] = useState<Servico | null>(null);
  const [excluir, setExcluir] = useState<Servico | null>(null);
  const [excluirOs, setExcluirOs] = useState<{ primeiro: Servico; itens: Servico[] } | null>(null);
  const [visao, setVisao] = useState<"os" | "lista">("os");
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [predef, setPredef] = useState<Parameters<typeof ServicoDialog>[0]["predefinido"]>(null);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (servicos ?? []).filter((s) => {
      if (status !== "todos" && s.status !== status) return false;
      if (!termo) return true;
      return [
        String(s.numero_pedido),
        s.clientes?.nome ?? "",
        s.clientes?.empresa ?? "",
        materialLabel(s.material, s.material_outro),
        s.operadores?.nome ?? "",
        s.maquinas?.nome ?? "",
        s.observacao ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(termo);
    });
  }, [servicos, busca, status]);

  const totais = useMemo(
    () => ({
      area: lista.reduce((t, s) => t + Number(s.area ?? 0), 0),
      valor: lista.reduce((t, s) => t + Number(s.valor ?? 0), 0),
    }),
    [lista],
  );

  const grupos = useMemo(() => {
    const m = new Map<string, Servico[]>();
    for (const s of lista) {
      const k = s.numero_os ? `os-${s.numero_os}` : `p-${s.id}`;
      const arr = m.get(k) ?? [];
      arr.push(s);
      m.set(k, arr);
    }
    return Array.from(m.entries()).map(([chave, itens]) => {
      const ativos = itens.filter((i) => i.status !== "cancelado");
      const entregues = ativos.filter((i) => i.status === "entregue").length;
      const prev = itens.map((i) => i.previsao_entrega).filter(Boolean).sort()[0] ?? null;
      const p0 = itens[0]!;
      return {
        chave,
        primeiro: p0,
        os: p0.numero_os,
        cliente: p0.clientes?.nome ?? "—",
        cliente_id: p0.cliente_id ?? "",
        vendedor: p0.vendedor ?? "",
        itens,
        entregues,
        total: ativos.length,
        area: itens.reduce((t, i) => t + Number(i.area ?? 0), 0),
        valor: itens.reduce((t, i) => t + Number(i.valor ?? 0), 0),
        previsao: prev,
      };
    });
  }, [lista]);

  const mudarStatus = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: Status }) => {
      const extra = status === "entregue" ? { data_entrega: new Date().toISOString().slice(0, 10) } : {};
      const { error } = await supabase.from("servicos").update({ status, ...extra }).in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Status atualizado");
      queryClient.invalidateQueries({ queryKey: ["servicos"] });
    },
    onError: () => toast.error("Não foi possível atualizar o status."),
  });

  const alternar = (k: string) =>
    setAbertas((a) => {
      const n = new Set(a);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const apagar = useMutation({
    mutationFn: async ({ s, inteira, quantidade }: { s: Servico; inteira: boolean; quantidade: number }) => {
      const { data, error } = await supabase.rpc("excluir_pedido", {
        _servico: s.id, _os_inteira: inteira, _quantidade_esperada: quantidade,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (total) => {
      toast.success(`${total} serviço${total === 1 ? " excluído" : "s excluídos"}`);
      for (const chave of ["servicos", "retrabalhos", "historico", "baixas"]) queryClient.invalidateQueries({ queryKey: [chave] });
      setExcluir(null);
      setExcluirOs(null);
    },
    onError: (e: Error) => { toast.error(e.message); queryClient.invalidateQueries({ queryKey: ["servicos"] }); },
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="label-caps">Ordens de serviço</span>
          <h1 className="font-display text-3xl font-extrabold">Serviços</h1>
        </div>
        <Button
          className="font-display tracking-wide"
          onClick={() => {
            setEditando(null);
            setPredef(null);
            setDialogo(true);
          }}
        >
          <Plus className="mr-2 size-4" /> Novo pedido
        </Button>
      </header>

      <div className="panel flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" aria-hidden />
          <Input
            className="pl-9"
            placeholder="Pesquisar por pedido, cliente, material, operador…"
            value={busca}
            maxLength={80}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as Status | "todos")}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            {STATUS_LIST.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex rounded-md border border-border p-0.5">
          <Button size="sm" variant={visao === "os" ? "default" : "ghost"} onClick={() => setVisao("os")} className="gap-1">
            <Layers className="size-4" /> Por OS
          </Button>
          <Button size="sm" variant={visao === "lista" ? "default" : "ghost"} onClick={() => setVisao("lista")} className="gap-1">
            <List className="size-4" /> Lista detalhada
          </Button>
        </div>
        <p className="num text-xs text-muted-foreground">
          {lista.length} pedidos · {fmtNum(totais.area)} m² · {fmtMoeda(totais.valor)}
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : lista.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="font-display text-lg font-semibold">Nenhum pedido encontrado</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ajuste a pesquisa ou cadastre um novo serviço.
          </p>
        </div>
      ) : visao === "os" ? (
        <div className="space-y-3">
          {grupos.map((g) => {
            const aberta = abertas.has(g.chave);
            const tudoEntregue = g.total > 0 && g.entregues === g.total;
            return (
              <div key={g.chave} className="panel overflow-hidden">
                <button
                  type="button"
                  onClick={() => alternar(g.chave)}
                  className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-left hover:bg-accent/40"
                >
                  {aberta ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                  <span className="min-w-48 flex-1">
                    <span className="block font-display text-lg font-bold leading-tight">{g.cliente}</span>
                    <span className="num block text-xs text-muted-foreground">
                      {g.os ? `OS ${g.os}` : `Pedido #${g.primeiro.numero_pedido}`}
                      {g.vendedor && ` · Vend. ${g.vendedor}`}
                    </span>
                  </span>
                  <span className="num text-xs text-muted-foreground">{g.itens.length} {g.itens.length === 1 ? "serviço" : "serviços"}</span>
                  <span className="num text-xs">{fmtNum(g.area)} m²</span>
                  <span className="num text-xs">Prev. {fmtData(g.previsao)}</span>
                  <span className="num text-sm font-semibold">{fmtMoeda(g.valor)}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${tudoEntregue ? statusInfo("entregue").token : "border-border"}`}>
                    {tudoEntregue ? "Entregue" : `${g.entregues}/${g.total} entregues`}
                  </span>
                </button>
                {aberta && (
                  <div className="border-t border-border bg-background/40 p-4">
                    <div className="mb-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="gap-1"
                        onClick={() => {
                          setEditando(null);
                          setPredef({
                            cliente_id: g.cliente_id,
                            cliente_nome: g.cliente,
                            numero_os: g.os,
                            vendedor: g.vendedor,
                            previsao_entrega: g.previsao ?? "",
                          });
                          setDialogo(true);
                        }}
                      >
                        <Plus className="size-4" /> Adicionar serviço nesta OS
                      </Button>
                      {!tudoEntregue && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1"
                          disabled={mudarStatus.isPending}
                          onClick={() =>
                            mudarStatus.mutate({
                              ids: g.itens.filter((i) => i.status !== "cancelado" && i.status !== "entregue").map((i) => i.id),
                              status: "entregue",
                            })
                          }
                        >
                          <PackageCheck className="size-4" /> Marcar OS inteira como entregue
                        </Button>
                      )}
                      {isAdmin && (
                        <Button size="sm" variant="outline" className="gap-1 text-destructive" onClick={() => setExcluirOs({
                          primeiro: g.primeiro,
                          itens: (servicos ?? []).filter((s) => g.os !== null ? s.numero_os === g.os : s.id === g.primeiro.id),
                        })}>
                          <Trash2 className="size-4" /> Excluir OS completa
                        </Button>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] text-sm">
                        <thead>
                          <tr className="border-b border-border text-left">
                            {["Pedido", "Material", "Medidas", "m²", "Status", "Valor", ""].map((h) => (
                              <th key={h} className="label-caps px-3 py-2">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {g.itens.map((s) => (
                            <tr key={s.id} className="border-b border-border/60 last:border-0">
                              <td className="num px-3 py-2 font-semibold">
                                <span className="inline-flex items-center gap-2"><PreviewThumb path={s.preview_path} className="size-9" />#{s.numero_pedido}</span>
                                {s.prioridade !== "normal" && (
                                  <span className={`ml-2 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${prioridadeInfo(s.prioridade).token}`}>
                                    <span className={`size-1.5 rounded-full ${prioridadeInfo(s.prioridade).dot}`} />
                                    {prioridadeInfo(s.prioridade).label}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2">{materialLabel(s.material, s.material_outro)}<Retrabalho s={s} compacto /></td>
                              <td className="num px-3 py-2 text-xs">
                                {fmtNum(Number(s.largura))} × {fmtNum(Number(s.altura))} m · {s.quantidade}x
                              </td>
                              <td className="num px-3 py-2">{fmtNum(Number(s.area ?? 0))}</td>
                              <td className="px-3 py-2">
                                <Select
                                  value={s.status}
                                  onValueChange={(v) => mudarStatus.mutate({ ids: [s.id], status: v as Status })}
                                >
                                  <SelectTrigger className={`h-8 w-44 text-xs ${statusInfo(s.status).token}`}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {STATUS_LIST.map((st) => (
                                      <SelectItem key={st.value} value={st.value}>{st.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </td>
                              <td className="num px-3 py-2">{fmtMoeda(Number(s.valor ?? 0))}</td>
                              <td className="px-3 py-2">
                                <div className="flex justify-end gap-1">
                                  <Button asChild variant="ghost" size="icon" aria-label="Ver ordem de serviço">
                                    <Link to="/os/$id" params={{ id: s.id }}><FileText className="size-4" /></Link>
                                  </Button>
                                  <Button variant="ghost" size="icon" aria-label="Editar serviço" onClick={() => { setPredef(null); setEditando(s); setDialogo(true); }}>
                                    <Pencil className="size-4" />
                                  </Button>
                                  {isAdmin && (
                                    <Button variant="ghost" size="icon" aria-label="Remover serviço" className="text-destructive hover:text-destructive" onClick={() => setExcluir(s)}>
                                      <Trash2 className="size-4" />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {["Cliente", "Pedido", "Material", "Medidas", "m²", "Entrada", "Previsão", "Status", "Valor", ""].map(
                  (h) => (
                    <th key={h} className="label-caps px-4 py-3">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {lista.map((s) => {
                const info = statusInfo(s.status);
                return (
                  <tr key={s.id} className="border-b border-border/60 last:border-0 hover:bg-accent/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3"><PreviewThumb path={s.preview_path} /><div><p className="font-display font-bold leading-tight">{s.clientes?.nome ?? "—"}</p>
                      <p className="num text-xs text-muted-foreground">
                        {s.numero_os ? `OS ${s.numero_os}` : `Pedido #${s.numero_pedido}`}
                        {s.clientes?.empresa ? ` · ${s.clientes.empresa}` : ""}
                      </p></div></div>
                    </td>
                    <td className="num px-4 py-3 text-xs">
                      #{s.numero_pedido}
                      {s.prioridade !== "normal" && (
                        <span className={`ml-2 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${prioridadeInfo(s.prioridade).token}`}>
                          <span className={`size-1.5 rounded-full ${prioridadeInfo(s.prioridade).dot}`} />
                          {prioridadeInfo(s.prioridade).label}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{materialLabel(s.material, s.material_outro)}<Retrabalho s={s} compacto /></td>
                    <td className="num px-4 py-3 text-xs">
                      {fmtNum(Number(s.largura))} × {fmtNum(Number(s.altura))} m · {s.quantidade}x
                    </td>
                    <td className="num px-4 py-3">{fmtNum(Number(s.area ?? 0))}</td>
                    <td className="num px-4 py-3 text-xs">{fmtData(s.data_entrada)}</td>
                    <td className="num px-4 py-3 text-xs">{fmtData(s.previsao_entrega)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${info.token}`}>
                        {statusLabel(s.status)}
                      </span>
                    </td>
                    <td className="num px-4 py-3">{fmtMoeda(Number(s.valor ?? 0))}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon" aria-label="Ver ordem de serviço">
                          <Link to="/os/$id" params={{ id: s.id }}>
                            <FileText className="size-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Editar pedido"
                          onClick={() => {
                            setPredef(null);
                            setEditando(s);
                            setDialogo(true);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label="Excluir pedido"
                            className="gap-1 border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => setExcluir(s)}
                          >
                            <Trash2 className="size-4" /> Excluir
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
      )}

      <ServicoDialog aberto={dialogo} onOpenChange={setDialogo} servico={editando} predefinido={predef ?? null} />

      <AlertDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o pedido #{excluir?.numero_pedido}?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O histórico do pedido também será removido.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={apagar.isPending} onClick={(e) => { e.preventDefault(); if (excluir) apagar.mutate({ s: excluir, inteira: false, quantidade: 1 }); }}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!excluirOs} onOpenChange={(v) => { if (!v && !apagar.isPending) setExcluirOs(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir OS {excluirOs?.primeiro.numero_os ?? "—"} completa?</AlertDialogTitle>
            <AlertDialogDescription>
              Serão removidos todos os {excluirOs?.itens.length} serviços desta OS, incluindo os ocultos pelos filtros, seus históricos e retrabalhos. O material consumido não volta ao estoque. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
            {excluirOs?.itens.map((s) => <li key={s.id}>Pedido #{s.numero_pedido} · {s.clientes?.nome} · {materialLabel(s.material, s.material_outro)}</li>)}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={apagar.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={apagar.isPending} onClick={(e) => { e.preventDefault(); if (excluirOs) apagar.mutate({ s: excluirOs.primeiro, inteira: true, quantidade: excluirOs.itens.length }); }}>
              {apagar.isPending ? "Excluindo…" : "Excluir todos os serviços"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
