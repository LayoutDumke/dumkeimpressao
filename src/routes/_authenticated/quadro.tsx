import { PreviewThumb } from "@/components/PreviewThumb";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useServicos, type Servico } from "@/lib/dados";
import {
  KANBAN_STATUS,
  PESO_PRIORIDADE,
  fmtData,
  fmtNum,
  materialLabel,
  prioridadeInfo,
  statusInfo,
  statusLabel,
  hojeISO,
  type Prioridade,
  type Status,
} from "@/lib/dominio";
import { Skeleton } from "@/components/ui/skeleton";
import { GripVertical } from "lucide-react";

export const Route = createFileRoute("/_authenticated/quadro")({
  head: () => ({
    meta: [
      { title: "Quadro de produção — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Quadro estilo Kanban da produção: arraste os pedidos entre entrada, arte, impressão, acabamento, conferência e entrega.",
      },
      { property: "og:title", content: "Quadro de produção — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Acompanhe visualmente cada etapa da produção da gráfica.",
      },
    ],
  }),
  component: Quadro,
});

function Quadro() {
  const { data: servicos, isLoading } = useServicos();
  const queryClient = useQueryClient();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<Status | null>(null);

  const colunas = useMemo(() => {
    const lista = (servicos ?? []).filter((s) => s.status !== "cancelado");
    return KANBAN_STATUS.map((st) => ({
      status: st,
      itens: lista
        .filter((s) => s.status === st)
        .sort(
          (a, b) =>
            PESO_PRIORIDADE[(a.prioridade as Prioridade) ?? "normal"] -
            PESO_PRIORIDADE[(b.prioridade as Prioridade) ?? "normal"],
        ),
    }));
  }, [servicos]);

  const mover = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const patch: { status: Status; data_entrega?: string } = { status };
      if (status === "entregue") patch.data_entrega = hojeISO();
      const { error } = await supabase.from("servicos").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(`Pedido movido para ${statusLabel(v.status)}`);
      queryClient.invalidateQueries({ queryKey: ["servicos"] });
    },
    onError: () => toast.error("Não foi possível mover o pedido."),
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
        <p className="mt-1 text-sm text-muted-foreground">
          Arraste os cartões para mudar a etapa do pedido.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {colunas.map((col) => {
          const info = statusInfo(col.status);
          const area = col.itens.reduce((t, s) => t + Number(s.area ?? 0), 0);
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
              <p className="num mt-1 text-[11px] text-muted-foreground">{fmtNum(area)} m²</p>

              <div className="mt-3 flex flex-col gap-2">
                {col.itens.map((s: Servico) => (
                  <article
                    key={s.id}
                    draggable
                    onDragStart={() => setArrastando(s.id)}
                    onDragEnd={() => setArrastando(null)}
                    className={`cursor-grab rounded-md border border-border bg-card p-3 text-sm active:cursor-grabbing ${
                      s.prioridade && s.prioridade !== "normal"
                        ? `border-l-4 ${prioridadeInfo(s.prioridade).borda}`
                        : ""
                    } ${
                      arrastando === s.id ? "opacity-50" : ""
                    }`}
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
                      <span className="num">{fmtNum(Number(s.area ?? 0))} m²</span>
                    </p>
                    <p className="num mt-2 text-[11px] text-muted-foreground">
                      Previsão: {fmtData(s.previsao_entrega)}
                    </p>
                    {s.operadores?.nome && (
                      <p className="mt-1 text-[11px] text-muted-foreground">{s.operadores.nome}</p>
                    )}
                  </article>
                ))}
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
    </div>
  );
}
