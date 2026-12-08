import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useClientes, useMaquinas, useOperadores, useServicos, type Servico } from "@/lib/dados";
import { validarOS } from "@/lib/os";
import { camposFoto } from "@/lib/ordem-foto";
import { OrdemPorFoto } from "@/components/OrdemPorFoto";
import { MATERIAIS, PROCESSOS, calcBobina, type Processo, PRIORIDADES, STATUS_LIST, fmtNum, hojeISO, type Material, type Prioridade, type Status } from "@/lib/dominio";
import { Loader2, Upload, ImageIcon, Settings2 } from "lucide-react";
import { usePreviewUrl } from "@/components/PreviewThumb";

const usoOk = (uso: string | null | undefined, processo: Processo) =>
  !uso || uso === "ambos" || uso === (processo === "recorte" ? "recorte" : "impressao");

type FormState = {
  cliente_id: string;
  numero_os: string;
  vendedor: string;
  data_entrada: string;
  hora_entrada: string;
  previsao_entrega: string;
  data_entrega: string;
  material: Material;
  processo: Processo;
  material_outro: string;
  largura: string;
  altura: string;
  quantidade: string;
  valor: string;
  maquina_id: string;
  estoque_item_id: string;
  operador_id: string;
  status: Status;
  prioridade: Prioridade;
  observacao: string;
};

const vazio = (): FormState => ({
  cliente_id: "",
  numero_os: "",
  vendedor: "",
  data_entrada: hojeISO(),
  hora_entrada: new Date().toTimeString().slice(0, 5),
  previsao_entrega: "",
  data_entrega: "",
  material: "lona",
  processo: "impressao",
  material_outro: "",
  largura: "",
  altura: "",
  quantidade: "1",
  valor: "",
  maquina_id: "",
  estoque_item_id: "",
  operador_id: "",
  status: "entrada",
  prioridade: "normal",
  observacao: "",
});

const schema = z.object({
  cliente_id: z.string().uuid({ message: "Selecione o cliente" }),
  largura: z.number().positive({ message: "Informe a largura em metros" }).max(100),
  altura: z.number().positive({ message: "Informe a altura em metros" }).max(100),
  quantidade: z.number().int().positive({ message: "Quantidade inválida" }).max(10000),
  valor: z.number().min(0).max(10_000_000),
  observacao: z.string().max(2000),
  material_outro: z.string().max(60),
});

export function ServicoDialog({
  aberto,
  onOpenChange,
  servico,
  predefinido,
}: {
  aberto: boolean;
  onOpenChange: (v: boolean) => void;
  servico?: Servico | null;
  predefinido?: { cliente_id?: string; cliente_nome?: string; numero_os?: number | null; vendedor?: string; previsao_entrega?: string } | null;
}) {
  const queryClient = useQueryClient();
  const { data: clientes } = useClientes();
  const [clienteTexto, setClienteTexto] = useState("");
  useEffect(() => {
    if (aberto) setClienteTexto(servico?.clientes?.nome ?? predefinido?.cliente_nome ?? "");
  }, [aberto, servico, predefinido]);
  const { data: maquinas } = useMaquinas();
  const { data: operadores } = useOperadores();
  const { data: itensEstoque } = useQuery({
    queryKey: ["estoque_itens"],
    queryFn: async () => {
      const { data, error } = await supabase.from("estoque_itens").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [form, setForm] = useState<FormState>(vazio);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [maisUm, setMaisUm] = useState(false);
  const [lendoFoto, setLendoFoto] = useState(false);
  const [prefixo, setPrefixo] = useState("6711");
  const [configPrefixo, setConfigPrefixo] = useState(false);
  useEffect(() => {
    try { setPrefixo(localStorage.getItem("dumke-prefixo-os") ?? "6711"); } catch { /* Preferência opcional. */ }
  }, []);
  const { data: todosServicos } = useServicos();
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [previewRemovido, setPreviewRemovido] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const { data: previewExistente } = usePreviewUrl(previewRemovido ? null : servico?.preview_path);
  const localUrl = useMemo(() => (previewFile ? URL.createObjectURL(previewFile) : null), [previewFile]);
  useEffect(() => () => { if (localUrl) URL.revokeObjectURL(localUrl); }, [localUrl]);
  const previewSrc = localUrl ?? previewExistente ?? null;
  function escolherPreview(f: File) {
    if (f.size > 10 * 1024 * 1024) { toast.error("Imagem maior que 10 MB"); return; }
    setPreviewFile(f);
    setPreviewRemovido(false);
  }

  useEffect(() => {
    if (!aberto) return;
    setArquivo(null);
    setPreviewFile(null);
    setPreviewRemovido(false);
    if (servico) {
      setForm({
        cliente_id: servico.cliente_id ?? "",
        numero_os: servico.numero_os ? String(servico.numero_os) : "",
        vendedor: servico.vendedor ?? "",
        data_entrada: servico.data_entrada.slice(0, 10),
        hora_entrada: servico.hora_entrada.slice(0, 5),
        previsao_entrega: servico.previsao_entrega?.slice(0, 10) ?? "",
        data_entrega: servico.data_entrega?.slice(0, 10) ?? "",
        material: servico.material,
        processo: (servico.processo as Processo) ?? "impressao",
        material_outro: servico.material_outro ?? "",
        largura: String(servico.largura ?? ""),
        altura: String(servico.altura ?? ""),
        quantidade: String(servico.quantidade ?? 1),
        valor: String(servico.valor ?? ""),
        maquina_id: servico.maquina_id ?? "",
        estoque_item_id: servico.estoque_item_id ?? "",
        operador_id: servico.operador_id ?? "",
        status: servico.status,
        prioridade: (servico.prioridade as Prioridade) ?? "normal",
        observacao: servico.observacao ?? "",
      });
    } else if (predefinido) {
      setForm({
        ...vazio(),
        cliente_id: predefinido.cliente_id ?? "",
        numero_os: predefinido.numero_os ? String(predefinido.numero_os) : "",
        vendedor: predefinido.vendedor ?? "",
        previsao_entrega: predefinido.previsao_entrega?.slice(0, 10) ?? "",
      });
    } else {
      setForm(vazio());
    }
  }, [aberto, servico]);

  const area = useMemo(() => {
    const l = Number(form.largura.replace(",", ".")) || 0;
    const a = Number(form.altura.replace(",", ".")) || 0;
    const q = Number(form.quantidade) || 0;
    return l * a * q;
  }, [form.largura, form.altura, form.quantidade]);

  const clienteAtualId = (clientes ?? []).find((c) => c.nome.trim().toLowerCase() === clienteTexto.trim().toLowerCase())?.id;
  const valOS = validarOS(form.numero_os, todosServicos ?? [], servico?.id, clienteAtualId, servico?.numero_os);

  const salvar = useMutation({
    mutationFn: async () => {
      if (valOS.tipo === "invalido") throw new Error(valOS.msg);
      const nomeCli = clienteTexto.trim();
      if (!nomeCli) throw new Error("Informe o cliente");
      if (nomeCli.length > 120) throw new Error("Nome do cliente muito longo");
      let clienteId = (clientes ?? []).find(
        (c) => c.nome.trim().toLowerCase() === nomeCli.toLowerCase(),
      )?.id;
      if (!clienteId) {
        const { data: novoCli, error: errCli } = await supabase
          .from("clientes")
          .insert({ nome: nomeCli })
          .select("id")
          .single();
        if (errCli) throw new Error("Não foi possível cadastrar o cliente");
        clienteId = novoCli.id;
        queryClient.invalidateQueries({ queryKey: ["clientes"] });
      }
      const parsed = schema.safeParse({
        cliente_id: clienteId,
        largura: Number(form.largura.replace(",", ".")),
        altura: Number(form.altura.replace(",", ".")),
        quantidade: Number(form.quantidade),
        valor: Number(form.valor.replace(",", ".") || 0),
        observacao: form.observacao,
        material_outro: form.material_outro,
      });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      const v = parsed.data;

      let arte_path = servico?.arte_path ?? null;
      if (arquivo) {
        const ext = arquivo.name.split(".").pop()?.toLowerCase() ?? "dat";
        const caminho = `${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("artes").upload(caminho, arquivo, {
          contentType: arquivo.type || "application/octet-stream",
        });
        if (error) throw new Error("Falha ao enviar a arte");
        arte_path = caminho;
      }

      let preview_path = previewRemovido ? null : (servico?.preview_path ?? null);
      if (previewFile) {
        const ext = previewFile.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const caminho = `previews/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("artes").upload(caminho, previewFile, {
          contentType: previewFile.type || "image/png",
        });
        if (error) throw new Error("Falha ao enviar o preview");
        preview_path = caminho;
      }

      const payload = {
        cliente_id: v.cliente_id,
        vendedor: form.vendedor.trim() || null,
        ...(form.numero_os.trim() ? { numero_os: Number(form.numero_os.trim()) } : {}),
        data_entrada: form.data_entrada,
        hora_entrada: form.hora_entrada,
        previsao_entrega: form.previsao_entrega || null,
        data_entrega: form.status === "entregue" ? form.data_entrega || hojeISO() : form.data_entrega || null,
        material: form.material,
        processo: form.processo,
        material_outro: form.material === "outro" ? v.material_outro || null : null,
        largura: v.largura,
        altura: v.altura,
        quantidade: v.quantidade,
        valor: v.valor,
        maquina_id: form.maquina_id || null,
        estoque_item_id: form.estoque_item_id || null,
        operador_id: form.operador_id || null,
        status: form.status,
        prioridade: form.prioridade,
        observacao: v.observacao.trim() || null,
        arte_path,
        preview_path,
      };

      if (servico) {
        const { error } = await supabase.from("servicos").update(payload).eq("id", servico.id);
        if (error) throw error;
        if (!form.numero_os.trim() && servico.numero_os) {
          const { data: nova, error: errOS } = await supabase.rpc("desvincular_os", { _servico_id: servico.id });
          if (errOS) throw new Error(errOS.message);
          toast.info(`Item separado: agora está na OS ${nova}`);
          return nova as number;
        }
      } else {
        const { data: userData } = await supabase.auth.getUser();
        const { data: novo, error } = await supabase
          .from("servicos")
          .insert({ ...payload, created_by: userData.user?.id ?? null })
          .select("numero_os")
          .single();
        if (error) throw error;
        return novo?.numero_os ?? null;
      }
      return form.numero_os.trim() ? Number(form.numero_os.trim()) : servico?.numero_os ?? null;
    },
    onSuccess: (os) => {
      toast.success(servico ? "Pedido atualizado" : "Pedido cadastrado");
      queryClient.invalidateQueries({ queryKey: ["servicos"] });
      if (maisUm) {
        setMaisUm(false);
        setArquivo(null);
        setPreviewFile(null);
        setForm((f) => ({ ...vazio(), cliente_id: f.cliente_id, vendedor: f.vendedor, numero_os: os ? String(os) : f.numero_os, previsao_entrega: f.previsao_entrega }));
        if (servico) onOpenChange(false);
        toast.info(`Adicione o próximo serviço na OS ${os ?? ""}`);
        return;
      }
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar"),
  });

  function set<K extends keyof FormState>(chave: K, valor: FormState[K]) {
    setForm((f) => ({ ...f, [chave]: valor }));
  }

  return (
    <Dialog open={aberto} onOpenChange={(valor) => { if (!lendoFoto && !salvar.isPending) onOpenChange(valor); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display">
            {servico ? `Pedido nº ${servico.numero_pedido}` : "Novo pedido"}
          </DialogTitle>
          <DialogDescription>
            Preencha os dados do serviço. A área em m² é calculada automaticamente.
          </DialogDescription>
        </DialogHeader>

        {!servico && <OrdemPorFoto onOcupado={setLendoFoto} onAplicar={(ordem, item) => {
          setClienteTexto(ordem.cliente ?? "");
          setForm((anterior) => ({ ...anterior, ...camposFoto(ordem, item), cliente_id: "", estoque_item_id: "", status: "entrada", prioridade: "normal" }));
          toast.info("Dados preenchidos. Confira medidas, quantidade e valor antes de cadastrar.");
        }} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>Cliente</Label>
            <Input
              list="lista-clientes"
              placeholder="Digite ou escolha o cliente"
              value={clienteTexto}
              maxLength={120}
              onChange={(e) => setClienteTexto(e.target.value)}
            />
            <datalist id="lista-clientes">
              {(clientes ?? []).map((c) => (
                <option key={c.id} value={c.nome}>
                  {c.empresa ?? ""}
                </option>
              ))}
            </datalist>
            {clienteTexto.trim() &&
              !(clientes ?? []).some(
                (c) => c.nome.trim().toLowerCase() === clienteTexto.trim().toLowerCase(),
              ) && (
                <p className="text-xs text-muted-foreground">
                  Cliente novo — será cadastrado automaticamente ao salvar.
                </p>
              )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="numero_os">Nº da OS</Label>
              <Button type="button" variant="ghost" size="icon" aria-label="Configurar prefixo da OS" title="Configurar prefixo da OS" onClick={() => setConfigPrefixo((v) => !v)}><Settings2 className="size-4" /></Button>
            </div>
            <Input id="numero_os" inputMode="numeric" value={form.numero_os} onChange={(e) => set("numero_os", e.target.value)} placeholder={prefixo ? `Ex.: ${prefixo}0393` : "Número da ordem externa"} />
            {prefixo && !form.numero_os && <Button type="button" size="sm" variant="ghost" onClick={() => { set("numero_os", prefixo); document.getElementById("numero_os")?.focus(); }}>Usar prefixo {prefixo}</Button>}
            {configPrefixo && <div className="space-y-2 border-l-2 border-primary pl-3">
              <Label htmlFor="prefixo-os">Prefixo sugerido</Label>
              <Input id="prefixo-os" inputMode="numeric" maxLength={9} value={prefixo} onChange={(e) => setPrefixo(e.target.value.replace(/\D/g, ""))} />
              <Button type="button" size="sm" variant="outline" onClick={() => {
                try { localStorage.setItem("dumke-prefixo-os", prefixo); setConfigPrefixo(false); toast.success("Prefixo salvo neste navegador"); } catch { toast.error("Não foi possível salvar a preferência neste navegador."); }
              }}>Salvar prefixo</Button>
              <p className="text-xs text-muted-foreground">Opcional, salvo neste navegador. Não limita números externos nem altera a sequência automática.</p>
            </div>}
            {valOS.tipo === "ok" && <p className={`text-xs ${valOS.outroCliente ? "text-st-acabamento" : "text-muted-foreground"}`}>{valOS.msg}{valOS.outroCliente ? " · atenção: esta OS é de outro cliente" : ""}</p>}
            {valOS.tipo === "nova" && <p className="text-xs text-muted-foreground">{valOS.msg}</p>}
            {valOS.tipo === "invalido" && <p className="text-xs text-destructive">{valOS.msg}</p>}
            {valOS.tipo === "vazio" && !servico && <p className="text-xs text-muted-foreground">Em branco: gerar número automaticamente.</p>}
            {valOS.tipo === "vazio" && servico?.numero_os && <p className="text-xs text-muted-foreground">Ao salvar, este item sai da OS {servico.numero_os} e recebe um número novo.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="vendedor">Vendedor responsável</Label>
            <Input id="vendedor" value={form.vendedor} maxLength={80} onChange={(e) => set("vendedor", e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="data_entrada">Data de entrada</Label>
            <Input id="data_entrada" type="date" value={form.data_entrada} onChange={(e) => set("data_entrada", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="hora_entrada">Hora</Label>
            <Input id="hora_entrada" type="time" value={form.hora_entrada} onChange={(e) => set("hora_entrada", e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Material</Label>
            <Select value={form.material} onValueChange={(v) => set("material", v as Material)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MATERIAIS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Processo</Label>
            <Select value={form.processo} onValueChange={(v) => set("processo", v as Processo)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PROCESSOS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="material_outro">Especificar material</Label>
            <Input
              id="material_outro"
              value={form.material_outro}
              maxLength={60}
              disabled={form.material !== "outro"}
              onChange={(e) => set("material_outro", e.target.value)}
              placeholder={form.material === "outro" ? "Ex.: Vinil perfurado" : "—"}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Material do estoque (baixa automática a cada impressão)</Label>
            <Select value={form.estoque_item_id || "auto"} onValueChange={(v) => set("estoque_item_id", v === "auto" ? "" : v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">
                  Automático{(() => { const p = (itensEstoque ?? []).find((i) => i.padrao && i.material === form.material && usoOk(i.uso, form.processo)); return p ? ` — ${p.nome}` : " (sem padrão para este material)"; })()}
                </SelectItem>
                {(itensEstoque ?? []).map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.nome} ({fmtNum(Number(i.quantidade))} {i.unidade})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(() => {
              const item = (itensEstoque ?? []).find((i) => form.estoque_item_id ? i.id === form.estoque_item_id : i.padrao && i.material === form.material && usoOk(i.uso, form.processo));
              if (!item) return null;
              const n = (v: string) => Number(String(v).replace(",", ".")) || 0;
              const qn = n(String(form.quantidade)) || 1;
              const bob = calcBobina(n(form.largura), n(form.altura), qn, item.largura_rolo);
              const fator = 1 + Number(item.perda_padrao ?? 0) / 100;
              const precisa = (item.unidade === "un" ? qn
                : bob && item.unidade === "m" ? bob.linear
                : bob && item.unidade === "rolo" && item.comprimento_rolo ? bob.linear / Number(item.comprimento_rolo)
                : bob ? bob.bruto : n(form.largura) * n(form.altura) * qn) * fator;
              const tem = Number(item.quantidade);
              if (!precisa) return null;
              return (
                <p className={`text-xs ${precisa > tem ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                  {precisa > tem ? "⚠ Material insuficiente: " : "Disponível: "}
                  precisa {fmtNum(precisa)} {item.unidade}, tem {fmtNum(tem)} {item.unidade}
                  {bob && (
                    <span className="block text-muted-foreground font-normal">
                      Rolo {fmtNum(Number(item.largura_rolo))} m: {bob.porLinha} por linha{bob.girado ? " (peça girada)" : ""} · {fmtNum(bob.linear)} m lineares · aproveitamento {fmtNum(bob.aproveitamento * 100, 0)}% · refile {fmtNum(bob.perda)} m²
                    </span>
                  )}
                </p>
              );
            })()}
          </div>


          <div className="space-y-2">
            <Label htmlFor="largura">Largura (m)</Label>
            <Input id="largura" inputMode="decimal" value={form.largura} onChange={(e) => set("largura", e.target.value)} placeholder="3,00" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="altura">Altura (m)</Label>
            <Input id="altura" inputMode="decimal" value={form.altura} onChange={(e) => set("altura", e.target.value)} placeholder="1,50" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="quantidade">Quantidade</Label>
            <Input id="quantidade" type="number" min={1} value={form.quantidade} onChange={(e) => set("quantidade", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Área total</Label>
            <div className="num flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm">
              {fmtNum(area)} m²
            </div>
          </div>

          <div className="space-y-2">
            <Label>Máquina</Label>
            <Select value={form.maquina_id} onValueChange={(v) => set("maquina_id", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {(maquinas ?? []).map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Operador</Label>
            <Select value={form.operador_id} onValueChange={(v) => set("operador_id", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {(operadores ?? []).map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="valor">Valor (R$)</Label>
            <Input id="valor" inputMode="decimal" value={form.valor} onChange={(e) => set("valor", e.target.value)} placeholder="0,00" />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => set("status", v as Status)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_LIST.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Prioridade</Label>
            <Select value={form.prioridade} onValueChange={(v) => set("prioridade", v as Prioridade)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORIDADES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    <span className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${p.dot}`} />
                      {p.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="previsao">Previsão de entrega</Label>
            <Input id="previsao" type="date" value={form.previsao_entrega} onChange={(e) => set("previsao_entrega", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="entrega">Data de entrega</Label>
            <Input id="entrega" type="date" value={form.data_entrega} onChange={(e) => set("data_entrega", e.target.value)} />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Preview (cole com Ctrl+V ou arraste uma imagem)</Label>
            <div
              tabIndex={0}
              onPaste={(e) => {
                const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/"));
                if (f) { e.preventDefault(); escolherPreview(f); }
              }}
              onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
              onDragLeave={() => setArrastando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastando(false);
                const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith("image/"));
                if (f) escolherPreview(f); else toast.error("Solte uma imagem");
              }}
              className={`flex min-h-28 items-center justify-center gap-3 rounded-md border-2 border-dashed p-3 text-sm text-muted-foreground outline-none focus:border-primary ${arrastando ? "border-primary bg-accent/40" : "border-border"}`}
            >
              {previewSrc ? (
                <div className="flex w-full items-center gap-3">
                  <img src={previewSrc} alt="Preview" className="h-24 max-w-[200px] rounded object-contain" />
                  <div className="flex flex-col gap-2">
                    <span className="text-xs">Clique aqui e cole outra imagem para trocar.</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => { setPreviewFile(null); setPreviewRemovido(true); }}>
                      Remover preview
                    </Button>
                  </div>
                </div>
              ) : (
                <span className="flex items-center gap-2"><ImageIcon className="size-4" /> Clique aqui e cole (Ctrl+V) ou arraste a imagem</span>
              )}
            </div>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="arte">Arquivo da arte</Label>
            <div className="flex items-center gap-3">
              <Input
                id="arte"
                type="file"
                accept="image/*,application/pdf,.cdr,.ai,.eps"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
              <Upload className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </div>
            {servico?.arte_path && !arquivo && (
              <p className="text-xs text-muted-foreground">Arte já anexada a este pedido.</p>
            )}
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="observacao">Observações</Label>
            <Textarea
              id="observacao"
              rows={3}
              maxLength={2000}
              value={form.observacao}
              onChange={(e) => set("observacao", e.target.value)}
              placeholder="Acabamento, bastão, ilhós, instruções de instalação…"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={salvar.isPending || lendoFoto} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            disabled={salvar.isPending || lendoFoto}
            onClick={() => {
              setMaisUm(true);
              salvar.mutate();
            }}
          >
            Salvar e adicionar mais serviços
          </Button>
          <Button onClick={() => { setMaisUm(false); salvar.mutate(); }} disabled={salvar.isPending || lendoFoto} className="font-display tracking-wide">
            {salvar.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {servico ? "Salvar alterações" : "Cadastrar pedido"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
