import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Cliente = Database["public"]["Tables"]["clientes"]["Row"];
export type Maquina = Database["public"]["Tables"]["maquinas"]["Row"];
export type Operador = Database["public"]["Tables"]["operadores"]["Row"];
export type ServicoRow = Database["public"]["Tables"]["servicos"]["Row"];

export type Servico = ServicoRow & {
  clientes: Pick<Cliente, "id" | "nome" | "empresa" | "cidade" | "telefone"> | null;
  maquinas: Pick<Maquina, "id" | "nome"> | null;
  operadores: Pick<Operador, "id" | "nome"> | null;
};

const SERVICO_SELECT =
  "*, clientes(id,nome,empresa,cidade,telefone), maquinas(id,nome), operadores(id,nome)";

export async function fetchServicos(): Promise<Servico[]> {
  const { data, error } = await supabase
    .from("servicos")
    .select(SERVICO_SELECT)
    .order("numero_pedido", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as Servico[];
}

export function useServicos() {
  return useQuery({ queryKey: ["servicos"], queryFn: fetchServicos });
}

export function useClientes() {
  return useQuery({
    queryKey: ["clientes"],
    queryFn: async (): Promise<Cliente[]> => {
      const { data, error } = await supabase.from("clientes").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useMaquinas() {
  return useQuery({
    queryKey: ["maquinas"],
    queryFn: async (): Promise<Maquina[]> => {
      const { data, error } = await supabase.from("maquinas").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useOperadores() {
  return useQuery({
    queryKey: ["operadores"],
    queryFn: async (): Promise<Operador[]> => {
      const { data, error } = await supabase.from("operadores").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useHistorico(servicoId?: string) {
  return useQuery({
    queryKey: ["historico", servicoId],
    enabled: !!servicoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("servico_historico")
        .select("*")
        .eq("servico_id", servicoId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useIsAdmin() {
  return useQuery({
    queryKey: ["is-admin"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return false;
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id);
      return (data ?? []).some((r) => r.role === "admin");
    },
  });
}
