import { createFileRoute, Link } from "@tanstack/react-router";
import { useServicos, useHistorico } from "@/lib/dados";
import {
  EMPRESA,
  fmtData,
  fmtHora,
  fmtMoeda,
  fmtNum,
  materialLabel,
  statusInfo,
  statusLabel,
} from "@/lib/dominio";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Printer } from "lucide-react";

export const Route = createFileRoute("/_authenticated/os/$id")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Ordem de serviço — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Ordem de serviço com dados do cliente, material, medidas, área em m², máquina, operador e histórico de produção.",
      },
      { property: "og:title", content: "Ordem de serviço — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Detalhes e histórico do pedido de impressão digital.",
      },
    ],
  }),
  component: OrdemServico,
});

function OrdemServico() {
  const { id } = Route.useParams();
  const { data: servicos, isLoading } = useServicos();
  const { data: historico } = useHistorico(id);
  const s = (servicos ?? []).find((x) => x.id === id);

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando pedido…</p>;
  if (!s)
    return (
      <div className="panel p-8 text-center">
        <p className="font-display text-lg font-semibold">Pedido não encontrado</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/servicos">Voltar aos serviços</Link>
        </Button>
      </div>
    );

  const info = statusInfo(s.status);
  const campos: [string, string][] = [
    ["Cliente", s.clientes?.nome ?? "—"],
    ["Empresa", s.clientes?.empresa ?? "—"],
    ["Telefone", s.clientes?.telefone ?? "—"],
    ["Cidade", s.clientes?.cidade ?? "—"],
    ["Material", materialLabel(s.material, s.material_outro)],
    ["Medidas", `${fmtNum(Number(s.largura))} × ${fmtNum(Number(s.altura))} m`],
    ["Quantidade", `${s.quantidade}`],
    ["Área total", `${fmtNum(Number(s.area ?? 0))} m²`],
    ["Máquina", s.maquinas?.nome ?? "—"],
    ["Operador", s.operadores?.nome ?? "—"],
    ["Entrada", `${fmtData(s.data_entrada)} às ${fmtHora(s.hora_entrada)}`],
    ["Previsão", fmtData(s.previsao_entrega)],
    ["Entrega", fmtData(s.data_entrega)],
    ["Valor", fmtMoeda(Number(s.valor ?? 0))],
  ];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost">
          <Link to="/servicos">
            <ArrowLeft className="mr-2 size-4" /> Voltar
          </Link>
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="mr-2 size-4" /> Imprimir OS
        </Button>
      </div>

      <section className="panel print-area p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-display text-sm font-bold tracking-wide">{EMPRESA}</p>
            <h1 className="num font-display text-3xl font-extrabold">
              Ordem de serviço #{s.numero_pedido}
            </h1>
          </div>
          <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium ${info.token}`}>
            {statusLabel(s.status)}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campos.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="label-caps">{rotulo}</dt>
              <dd className="mt-1 text-sm font-medium">{valor}</dd>
            </div>
          ))}
        </dl>

        {s.observacao && (
          <div className="mt-6">
            <p className="label-caps">Observações</p>
            <p className="mt-1 text-sm whitespace-pre-line">{s.observacao}</p>
          </div>
        )}
      </section>

      <section className="panel no-print p-5">
        <h2 className="font-display text-lg font-semibold">Histórico e auditoria</h2>
        <ul className="mt-4 space-y-3">
          {(historico ?? []).map((h) => (
            <li key={h.id} className="border-l-2 border-border pl-4 text-sm">
              <p className="font-medium">{h.detalhe ?? h.acao}</p>
              <p className="num text-xs text-muted-foreground">
                {new Date(h.created_at).toLocaleString("pt-BR")}
              </p>
            </li>
          ))}
          {(historico ?? []).length === 0 && (
            <li className="text-sm text-muted-foreground">Nenhum registro de alteração ainda.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
