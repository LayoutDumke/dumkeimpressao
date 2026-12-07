import { Retrabalho } from "@/components/Retrabalho";
import { PreviewThumb } from "@/components/PreviewThumb";
import { BaixaParcialDialog, Progresso } from "@/components/BaixaParcial";
import { AcabamentoParcialDialog } from "@/components/AcabamentoParcial";
import { apareceNaColuna, saldoAcabamento } from "@/lib/fluxo-continuo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMaquinas, useServicos, type Servico } from "@/lib/dados";
import {
  KANBAN_STATUS,
  MATERIAIS,
  PESO_PRIORIDADE,
  fmtData,
  fmtNum,
  materialLabel,
  prazoInfo,
  prioridadeInfo,
  statusInfo,
  statusLabel,
  hojeISO,
  type Prioridade,
  type Status,
} from "@/lib/dominio";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowRight, GripVertical, ListPlus, Scissors } from "lucide-react";

export const Route = createFileRoute("/_authenticated/quadro")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Quadro de produção — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Quadro estilo Kanban da produção: arraste os pedidos entre entrada, arte, impressão, acabamento, conferência e entrega.",
      },
      { property: "og:title", content: "Quadro de produção — Dumke Outdoors" },
      { property: "og:description", content: "Acompanhe visualmente cada etapa da produção da gráfica." },
    ],
  }),
  component: Quadro,
});

function diasAtras(n: number) {
  const d = new Date(hojeISO() + "T00:00:00");
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function Quadro() {
  const { data: servicos, isLoading } = useServicos();
  const { data: maquinas } = useMaquinas();
  const queryClient = useQueryClient();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<Status | null>(null);
  const [busca, setBusca] = useState("");
  const [maquina, setMaquina] = useState("todas");
  const [material, setMaterial] = useState("todos");
  const [soUrgentes, setSoUrgentes] = useState(false);
  const [todosEntregues, setTodosEntregues] = useState(false);
  const [destaqueOS, setDestaqueOS] = useState<string | null>(null);
  const [parcial, setParcial] = useState<Servico | null>(null);
  const [acabamento, setAcabamento] = useState<Servico | null>(null);

  const porOS = useMemo(() => {
    const m = new Map<string, Servico[]>();
    for (const s of servicos ?? []) {
      if (!s.numero_os || s.status === "cancelado") continue;
      const k = String(s.numero_os);
      m.set(k, [...(m.get(k) ?? []), s].sort((a, b) => a.numero_pedido - b.numero_pedido));
    }
    return m;
  }, [servicos]);

  const colunas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const limite = diasAtras(2);
    const lista = (servicos ?? []).filter((s) => {
      if (s.status === "cancelado") return false;
      if (maquina !== "todas" && s.maquina_id !== maquina) return false;
      if (material !== "todos" && s.material !== material) return false;
      if (soUrgentes && s.prioridade === "normal") return false;
      if (s.status === "entregue" && !todosEntregues && (s.data_entrega ?? "") < limite) return false;
      if (q) {
        const txt = `${s.clientes?.nome ?? ""} ${s.numero_pedido} ${s.numero_os ?? ""}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
    return KANBAN_STATUS.map((st) => ({
      status: st,
      itens: lista
        .filter((s) => apareceNaColuna(s, st))
        .sort((a, b) => {
          const p =
            PESO_PRIORIDADE[(a.prioridade as Prioridade) ?? "normal"] -
            PESO_PRIORIDADE[(b.prioridade as Prioridade) ?? "normal"];
          if (p) return p;
          return (a.previsao_entrega ?? "9999").localeCompare(b.previsao_entrega ?? "9999");
        }),
    }));
  }, [servicos, busca, maquina, material, soUrgentes, todosEntregues]);

  const mover = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const s = servicos?.find((item) => item.id === id);
      if (!s) throw new Error("Pedido não encontrado.");
      if (status === "acabamento" && s.processo !== "recorte" && saldoAcabamento(s) > 0) {
        setAcabamento(s);
        return;
      }
      const { error } = await supabase.rpc("acao_impressor", { _servico: id, _acao: "mover", _versao: s.updated_at, _status: status });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_d, v) => {
      if (v.status !== "acabamento") toast.success(`Pedido movido para ${statusLabel(v.status)}`);
      queryClient.invalidateQueries({ queryKey: ["servicos"] });
      queryClient.invalidateQueries({ queryKey: ["baixas"] });
      queryClient.invalidateQueries({ queryKey: ["historico"] });
    },
    onError: (e: Error) => { toast.error(e.message); queryClient.invalidateQueries({ queryKey: ["servicos"] }); },
  });

  function soltar(status: Status) {
    const id = arrastando;
    setArrastando(null);
    setAlvo(null);
    if (!id) return;
    const atual = (servicos ?? []).find((s) => s.id === id);
    if (!atual || atual.status === status) return;
    mover.mutate({ id, status });
  }

  if (isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-72" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <span className="label-caps">Fluxo da produção</span>
        <h1 className="font-display text-3xl font-extrabold">Quadro de produção</h1>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-56"
          placeholder="Buscar cliente, pedido ou OS"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <Select value={maquina} onValueChange={setMaquina}>
          <SelectTrigger className="w-44" aria-label="Máquina"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as máquinas</SelectItem>
            {(maquinas ?? []).map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={material} onValueChange={setMaterial}>
          <SelectTrigger className="w-40" aria-label="Material"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos materiais</SelectItem>
            {MATERIAIS.map((m) => (
              <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant={soUrgentes ? "default" : "outline"} onClick={() => setSoUrgentes((v) => !v)}>
          Só urgentes/críticos
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setTodosEntregues((v) => !v)}>
          {todosEntregues ? "Entregues: mostrar só recentes" : "Entregues: mostrar todos"}
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {colunas.map((col) => {
          const info = statusInfo(col.status);
          const area = col.itens.reduce((t, s) => {
            const unidades = s.processo !== "recorte" && col.status === "acabamento" ? saldoAcabamento(s)
              : s.processo !== "recorte" && col.status === "arte" ? Math.max(0, s.quantidade - s.quantidade_impressa) : s.quantidade;
            return t + Number(s.area ?? 0) * unidades / Math.max(1, s.quantidade);
          }, 0);
          const idx = KANBAN_STATUS.indexOf(col.status);
          const proximo = KANBAN_STATUS[idx + 1];
          return (
            <section
              key={col.status}
              onDragOver={(e) => {
                e.preventDefault();
                setAlvo(col.status);
              }}
              onDragLeave={() => setAlvo((a) => (a === col.status ? null : a))}
              onDrop={() => soltar(col.status)}
              className={`panel flex min-h-72 flex-col p-3 transition-colors ${
                alvo === col.status ? "border-primary bg-primary/5" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${info.dot}`} />
                  <span className="label-caps">{statusLabel(col.status)}</span>
                </div>
                <span className="num text-xs text-muted-foreground">{col.itens.length}</span>
              </div>
              <p className="num mt-1 text-[11px] text-muted-foreground">
                {fmtNum(area)} m²{col.status === "entregue" && !todosEntregues ? " · últimos 2 dias" : ""}
              </p>

              <div className="mt-3 flex flex-col gap-2">
                {col.itens.map((s: Servico) => {
                  const prazo = prazoInfo(s.previsao_entrega, s.status);
                  const os = s.numero_os ? porOS.get(String(s.numero_os)) : undefined;
                  const multi = os && os.length > 1;
                  const prontos = os?.filter((x) => x.status === "conferencia" || x.status === "entregue").length ?? 0;
                  const destacado = destaqueOS && String(s.numero_os) === destaqueOS;
                  const espelho = col.status === "acabamento" && s.status === "arte";
                  const podeAcabar = s.processo !== "recorte" && col.status === "acabamento";
                  return (
                    <article
                      key={s.id}
                      data-servico={s.id}
                      data-etapa={col.status}
                      draggable
                      onDragStart={() => setArrastando(s.id)}
                      onDragEnd={() => setArrastando(null)}
                      className={`cursor-grab rounded-md border bg-card p-3 text-sm active:cursor-grabbing ${
                        destacado ? "border-primary ring-2 ring-primary" : "border-border"
                      } ${
                        s.prioridade && s.prioridade !== "normal"
                          ? `border-l-4 ${prioridadeInfo(s.prioridade).borda}`
                          : ""
                      } ${espelho ? "border-dashed" : ""} ${arrastando === s.id ? "opacity-50" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to="/os/$id"
                          params={{ id: s.id }}
                          className="num font-semibold text-primary hover:underline"
                        >
                          #{s.numero_pedido}
                        </Link>
                        <div className="flex items-center gap-1.5">
                          {s.prioridade !== "normal" && (
                            <span className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${prioridadeInfo(s.prioridade).token}`}>
                              <span className={`size-1.5 rounded-full ${prioridadeInfo(s.prioridade).dot}`} />
                              {prioridadeInfo(s.prioridade).label}
                            </span>
                          )}
                          <GripVertical className="size-3.5 text-muted-foreground" aria-hidden />
                        </div>
                      </div>
                      {s.preview_path && <div className="mt-2"><PreviewThumb path={s.preview_path} className="h-20 w-full" /></div>}
                      <p className="mt-1 truncate font-medium">{s.clientes?.nome ?? "Sem cliente"}</p>
                      <p className="text-xs text-muted-foreground">
                        {materialLabel(s.material, s.material_outro)} ·{" "}
                        <span className="num">{fmtNum(Number(s.area ?? 0))} m²</span> · {s.quantidade} un
                      </p>
                      {s.processo !== "recorte" && col.status === "arte" && <p className="mt-2 text-xs font-semibold">{Math.max(0, s.quantidade - s.quantidade_impressa)} por imprimir</p>}
                      {podeAcabar && <p className="mt-2 text-xs font-semibold text-primary">{saldoAcabamento(s)} disponíveis p/ acabamento{espelho ? " · impressão em andamento" : ""}</p>}
                      {multi && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDestaqueOS((d) => (d === String(s.numero_os) ? null : String(s.numero_os)))}
                          className="mt-1 h-auto max-w-full whitespace-normal px-0 text-left text-[11px] text-muted-foreground hover:text-primary"
                          title="Destacar os outros itens desta OS"
                        >
                          OS {s.numero_os} · Item {(os?.findIndex((x) => x.id === s.id) ?? 0) + 1} de {os?.length}
                          {(s.status === "conferencia" || s.status === "entregue")
                            ? prontos === os?.length ? " · OS completa" : ` · aguardando ${(os?.length ?? 0) - prontos}`
                            : ""}
                        </Button>
                      )}
                      <div className="mt-2"><Progresso s={s} compacto /></div>
                      <Retrabalho s={s} compacto />
                      <div className="mt-2 flex items-center justify-between gap-1">
                        {prazo ? (
                          <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${prazo.token}`} title={`Previsão ${fmtData(s.previsao_entrega)}`}>
                            {prazo.label}
                          </span>
                        ) : (
                          <span className="num text-[11px] text-muted-foreground">{fmtData(s.previsao_entrega)}</span>
                        )}
                        <div className="flex gap-1">
                          {col.status !== "acabamento" && s.processo !== "recorte" && (s.status === "entrada" || s.status === "arte") && s.quantidade_impressa < s.quantidade && (
                            <Button size="icon" variant="ghost" className="size-7" title="Registrar impressão" aria-label="Registrar impressão" disabled={s.pausado || mover.isPending} onClick={() => setParcial(s)}>
                              <ListPlus className="size-4" />
                            </Button>
                          )}
                          {podeAcabar && <Button size="icon" variant="default" className="size-7" title="Registrar acabamento" aria-label="Registrar acabamento" onClick={() => setAcabamento(s)}><Scissors className="size-4" /></Button>}
                          {proximo && !podeAcabar && (
                            <Button size="icon" variant="ghost" className="size-7" disabled={s.pausado || mover.isPending} title={`Avançar para ${statusLabel(proximo)}`} aria-label={`Avançar para ${statusLabel(proximo)}`} onClick={() => mover.mutate({ id: s.id, status: proximo })}>
                              <ArrowRight className="size-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                      {s.operadores?.nome && (
                        <p className="mt-1 text-[11px] text-muted-foreground">{s.operadores.nome}</p>
                      )}
                    </article>
                  );
                })}
                {col.itens.length === 0 && (
                  <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    Sem pedidos
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <BaixaParcialDialog s={parcial} onClose={() => setParcial(null)} />
      {acabamento && <AcabamentoParcialDialog key={acabamento.id} s={acabamento} onClose={() => setAcabamento(null)} />}
    </div>
  );
}
