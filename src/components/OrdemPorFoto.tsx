import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ImagePlus, Loader2, ScanText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { lerOrdemFoto } from "@/lib/ordem-foto.functions";
import type { ItemFoto, OrdemFoto } from "@/lib/ordem-foto";

async function imagemParaLeitura(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Selecione uma imagem da ordem.");
  if (file.size > 20 * 1024 * 1024) throw new Error("A foto deve ter até 20 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const escala = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a foto.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally { bitmap.close(); }
}

export function OrdemPorFoto({ onAplicar, onOcupado }: { onAplicar: (ordem: OrdemFoto, item: ItemFoto) => void; onOcupado: (valor: boolean) => void }) {
  const ler = useServerFn(lerOrdemFoto);
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<OrdemFoto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  useEffect(() => () => onOcupado(false), [onOcupado]);

  async function selecionar(file: File | undefined) {
    if (!file || ocupado) return;
    setOcupado(true); onOcupado(true);
    try {
      const imagem = await imagemParaLeitura(file);
      setFoto(imagem);
      const dados = await ler({ data: { imagem } });
      setOrdem(dados); setSelecionado(null);
      toast.success("Ordem lida. Escolha o serviço e confira os campos antes de salvar.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao ler a foto."); }
    finally { setOcupado(false); onOcupado(false); }
  }

  return <section className="space-y-3 border-y border-border py-4" aria-label="Ordem por foto">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><ScanText className="size-4 text-primary" /> Ordem por foto</h3>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => camera.current?.click()}><Camera /> Tirar foto</Button>
        <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => galeria.current?.click()}><ImagePlus /> Selecionar imagem</Button>
      </div>
    </div>
    <input ref={camera} className="hidden" aria-label="Foto da câmera" type="file" accept="image/*" capture="environment" onChange={(e) => { void selecionar(e.target.files?.[0]); e.target.value = ""; }} />
    <input ref={galeria} className="hidden" aria-label="Imagem da ordem" type="file" accept="image/*" onChange={(e) => { void selecionar(e.target.files?.[0]); e.target.value = ""; }} />
    {ocupado && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Lendo os dados da ordem…</p>}
    {foto && <img src={foto} alt="Foto da ordem enviada" className="max-h-48 w-full object-contain" />}
    {ordem && !ocupado && <div className="space-y-2">
      <p className="text-sm font-medium">OS {ordem.numero_os ?? "não identificada"} · {ordem.cliente ?? "Cliente não identificado"}</p>
      {ordem.avisos.map((aviso, index) => <p key={index} className="text-xs text-st-acabamento">{aviso}</p>)}
      <div className="divide-y divide-border">
        {ordem.itens.map((item, index) => <div key={index} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="min-w-0 flex-1 break-words text-sm">{index + 1}. {item.descricao ?? item.material ?? "Serviço"} · {item.quantidade ?? "?"} un.</span>
          <Button type="button" variant={selecionado === index ? "secondary" : "outline"} size="sm" onClick={() => { onAplicar(ordem, item); setSelecionado(index); }}>Usar item {index + 1}</Button>
        </div>)}
      </div>
      <p className="text-xs text-muted-foreground">Confira os campos antes de salvar. Cada item é cadastrado separadamente na mesma OS.</p>
    </div>}
  </section>;
}