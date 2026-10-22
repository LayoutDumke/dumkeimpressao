import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Eye, EyeOff, Minus, Plus } from "lucide-react";

const DONO = "elsondion@gmail.com";

export function PlacarCoca() {
  const qc = useQueryClient();
  const [dono, setDono] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setDono(data.user?.email?.toLowerCase() === DONO));
  }, []);

  const { data } = useQuery({
    queryKey: ["placar-coca"],
    queryFn: async () => {
      const { data } = await supabase.from("placar_coca").select("*").eq("id", 1).maybeSingle();
      return data;
    },
  });

  const salvar = useMutation({
    mutationFn: async (v: { quantidade?: number; visivel?: boolean }) => {
      const { error } = await supabase.from("placar_coca").update({ ...v, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["placar-coca"] }),
  });

  if (!data) return null;
  const q = data.quantidade;

  return (
    <div className="mt-2 rounded-md px-2 py-1 text-[10px] text-muted-foreground/60" title="🥤">
      <div className="flex items-center gap-1">
        <span className="truncate">🥤 Cocas que o Rafa deve: <b className="num text-muted-foreground">{q}</b></span>
        {dono && (
          <span className="ml-auto flex items-center gap-0.5">
            <button aria-label="Menos" onClick={() => salvar.mutate({ quantidade: Math.max(0, q - 1) })} className="rounded p-0.5 hover:bg-accent"><Minus className="size-3" /></button>
            <button aria-label="Mais" onClick={() => salvar.mutate({ quantidade: q + 1 })} className="rounded p-0.5 hover:bg-accent"><Plus className="size-3" /></button>
            <button aria-label={data.visivel ? "Ocultar" : "Mostrar"} onClick={() => salvar.mutate({ visivel: !data.visivel })} className="rounded p-0.5 hover:bg-accent">
              {data.visivel ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
            </button>
          </span>
        )}
      </div>
      {dono && !data.visivel && <p className="italic">(oculto para os outros)</p>}
    </div>
  );
}
