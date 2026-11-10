import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useRetrabalhos() {
  return useQuery({ queryKey: ["retrabalhos"], queryFn: async () => {
    const { data, error } = await supabase.from("servico_retrabalhos").select("*, maquinas(nome)").order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  }});
}