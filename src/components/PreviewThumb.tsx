import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";

export function usePreviewUrl(path?: string | null) {
  return useQuery({
    queryKey: ["preview-url", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("artes").createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

export function PreviewThumb({ path, className = "size-10" }: { path?: string | null; className?: string }) {
  const { data: url } = usePreviewUrl(path);
  const [aberto, setAberto] = useState(false);
  if (!path || !url) return null;
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setAberto(true); }}
        className={`${className} shrink-0 overflow-hidden rounded border border-border bg-muted`}
        title="Ver preview"
      >
        <img src={url} alt="Preview do pedido" className="size-full object-cover" loading="lazy" />
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-3xl">
          <DialogTitle className="sr-only">Preview</DialogTitle>
          <img src={url} alt="Preview do pedido" className="max-h-[80vh] w-full object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}
