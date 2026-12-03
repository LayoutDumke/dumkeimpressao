import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const TABELAS: Record<string, string[]> = {
  servicos: ["servicos", "historico", "estoque_itens", "estoque_movimentos"],
  servico_retrabalhos: ["retrabalhos", "servicos"],
  servico_baixas: ["baixas", "servicos"],
};

/** Mantém quadro, painel do impressor e listas sincronizados entre computadores. */
export function useProducaoTempoReal() {
  const qc = useQueryClient();
  useEffect(() => {
    const pendentes = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const agendar = (chaves: string[]) => {
      chaves.forEach((c) => pendentes.add(c));
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        for (const c of pendentes) qc.invalidateQueries({ queryKey: [c] });
        pendentes.clear();
      }, 400);
    };
    let jaConectou = false;
    let canal = supabase.channel(`producao-${Math.random().toString(36).slice(2)}`);
    for (const [tabela, chaves] of Object.entries(TABELAS)) {
      canal = canal.on("postgres_changes", { event: "*", schema: "public", table: tabela }, () => agendar(chaves));
    }
    canal.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      if (jaConectou) agendar(Object.values(TABELAS).flat());
      jaConectou = true;
    });
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(canal);
    };
  }, [qc]);
}
