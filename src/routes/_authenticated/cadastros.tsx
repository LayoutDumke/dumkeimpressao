import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useClientes, useMaquinas, useOperadores, useServicos } from "@/lib/dados";
import { fmtData, fmtNum, statusLabel } from "@/lib/dominio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cadastros")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Cadastros — Dumke Outdoors" },
      {
        name: "description",
        content:
          "Cadastro de clientes, máquinas de impressão e operadores usados nos pedidos da Dumke Outdoors.",
      },
      { property: "og:title", content: "Cadastros — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Clientes, máquinas e operadores da produção.",
      },
    ],
  }),
  component: Cadastros,
});

const texto = z.string().trim().min(2, { message: "Informe pelo menos 2 caracteres" }).max(120);

function Cadastros() {
  return (
    <div className="space-y-6">
      <header>
        <span className="label-caps">Base do sistema</span>
        <h1 className="font-display text-3xl font-extrabold">Cadastros</h1>
      </header>

      <Tabs defaultValue="clientes">
        <TabsList>
          <TabsTrigger value="clientes">Clientes</TabsTrigger>
          <TabsTrigger value="maquinas">Máquinas</TabsTrigger>
          <TabsTrigger value="operadores">Operadores</TabsTrigger>
        </TabsList>
        <TabsContent value="clientes">
          <Clientes />
        </TabsContent>
        <TabsContent value="maquinas">
          <Simples tabela="maquinas" rotulo="máquina" />
        </TabsContent>
        <TabsContent value="operadores">
          <Simples tabela="operadores" rotulo="operador" />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function mascaraTel(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) return d.replace(/(\d{2})(\d{0,4})(\d{0,4})/, (_, a, b, c) => [a && `(${a}`, a.length === 2 ? ") " : "", b, c && `-${c}`].join(""));
  return d.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
}
function mascaraDoc(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d{0,3})(\d{0,3})(\d{0,2})/, (_, a, b, c, e) => [a, b && `.${b}`, c && `.${c}`, e && `-${e}`].join(""));
  return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})/, "$1.$2.$3/$4-$5");
}

const clienteVazio = { nome: "", empresa: "", telefone: "", email: "", cidade: "", documento: "", endereco: "" };

function Clientes() {
  const { data: clientes, isLoading } = useClientes();
  const { data: servicos } = useServicos();
  const queryClient = useQueryClient();
  const [f, setF] = useState(clienteVazio);
  const [editId, setEditId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [ver, setVer] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: async () => {
      const r = texto.safeParse(f.nome);
      if (!r.success) throw new Error(r.error.issues[0]!.message);
      if (f.email.trim() && !z.string().email().safeParse(f.email.trim()).success) throw new Error("E-mail inválido");
      const dados = {
        nome: r.data,
        empresa: f.empresa.trim() || null,
        telefone: f.telefone.trim() || null,
        email: f.email.trim() || null,
        cidade: f.cidade.trim() || null,
        documento: f.documento.trim() || null,
        endereco: f.endereco.trim() || null,
      };
      const { error } = editId
        ? await supabase.from("clientes").update(dados).eq("id", editId)
        : await supabase.from("clientes").insert(dados);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editId ? "Cliente atualizado" : "Cliente cadastrado");
      setF(clienteVazio);
      setEditId(null);
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar (sem permissão?)"),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      if ((servicos ?? []).some((s) => s.cliente_id === id))
        throw new Error("Este cliente tem serviços e não pode ser excluído.");
      const { error } = await supabase.from("clientes").delete().eq("id", id);
      if (error) throw new Error("Somente administradores podem excluir clientes.");
    },
    onSuccess: () => {
      toast.success("Cliente excluído");
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const termo = busca.trim().toLowerCase();
  const lista = (clientes ?? []).filter((c) =>
    !termo || [c.nome, c.empresa, c.telefone, c.cidade, c.email].join(" ").toLowerCase().includes(termo),
  );
  const campo = (k: keyof typeof clienteVazio, rotulo: string, extra?: (v: string) => string) => (
    <div className="space-y-2">
      <Label htmlFor={`c-${k}`}>{rotulo}</Label>
      <Input id={`c-${k}`} value={f[k]} maxLength={160} onChange={(e) => setF({ ...f, [k]: extra ? extra(e.target.value) : e.target.value })} />
    </div>
  );
  const hist = (servicos ?? []).filter((s) => s.cliente_id === ver);

  return (
    <div className="space-y-4">
      <div className="panel grid gap-4 p-4 sm:grid-cols-4">
        {campo("nome", "Nome")}
        {campo("empresa", "Empresa")}
        {campo("telefone", "Telefone", mascaraTel)}
        {campo("email", "E-mail")}
        {campo("documento", "CPF/CNPJ", mascaraDoc)}
        {campo("cidade", "Cidade")}
        <div className="sm:col-span-2">{campo("endereco", "Endereço")}</div>
        <div className="flex gap-2 sm:col-span-4">
          <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
            {salvar.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
            {editId ? "Salvar alterações" : "Cadastrar cliente"}
          </Button>
          {editId && (
            <Button variant="outline" onClick={() => { setEditId(null); setF(clienteVazio); }}>Cancelar edição</Button>
          )}
        </div>
      </div>

      <Input placeholder="Pesquisar por nome, empresa, telefone, cidade ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-md" />

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {["Nome", "Empresa", "Telefone", "E-mail", "Cidade", ""].map((h) => (
                <th key={h} className="label-caps px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-medium">{c.nome}</td>
                <td className="px-4 py-3 text-muted-foreground">{c.empresa ?? "—"}</td>
                <td className="num px-4 py-3 text-xs">{c.telefone ?? "—"}</td>
                <td className="px-4 py-3 text-xs">{c.email ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{c.cidade ?? "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setVer(c.id)}>Serviços</Button>
                    <Button size="sm" variant="ghost" onClick={() => { setEditId(c.id); setF({ nome: c.nome, empresa: c.empresa ?? "", telefone: c.telefone ?? "", email: c.email ?? "", cidade: c.cidade ?? "", documento: c.documento ?? "", endereco: c.endereco ?? "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm(`Excluir ${c.nome}?`) && excluir.mutate(c.id)}>Excluir</Button>
                  </div>
                </td>
              </tr>
            ))}
            {!isLoading && lista.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhum cliente encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {ver && (
        <div className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="label-caps">Serviços de {clientes?.find((c) => c.id === ver)?.nome}</h2>
            <Button size="sm" variant="ghost" onClick={() => setVer(null)}>Fechar</Button>
          </div>
          {hist.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum serviço.</p> : (
            <ul className="divide-y divide-border text-sm">
              {hist.map((s) => (
                <li key={s.id} className="flex justify-between py-2">
                  <span>Pedido #{s.numero_pedido} · OS {s.numero_os ?? "—"} · {statusLabel(s.status)}</span>
                  <span className="num text-xs">{fmtData(s.data_entrada)} · {fmtNum(Number(s.area ?? 0))} m²</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Simples({ tabela, rotulo }: { tabela: "maquinas" | "operadores"; rotulo: string }) {
  const queryClient = useQueryClient();
  const maquinas = useMaquinas();
  const operadores = useOperadores();
  const consulta = tabela === "maquinas" ? maquinas : operadores;
  const { data: servicos } = useServicos();
  const [nome, setNome] = useState("");
  const [extra, setExtra] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: async () => {
      const r = texto.safeParse(nome);
      if (!r.success) throw new Error(r.error.issues[0]!.message);
      const extraValor = extra.trim() || null;
      let error: { message: string } | null = null;
      if (tabela === "maquinas") {
        const r2 = editId
          ? await supabase.from("maquinas").update({ nome: r.data, descricao: extraValor }).eq("id", editId)
          : await supabase.from("maquinas").insert({ nome: r.data, descricao: extraValor });
        error = r2.error;
      } else {
        const r2 = editId
          ? await supabase.from("operadores").update({ nome: r.data, telefone: extraValor }).eq("id", editId)
          : await supabase.from("operadores").insert({ nome: r.data, telefone: extraValor });
        error = r2.error;
      }
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${rotulo === "máquina" ? "Máquina" : "Operador"} ${editId ? "atualizado" : "cadastrado"}`);
      setNome("");
      setExtra("");
      setEditId(null);
      queryClient.invalidateQueries({ queryKey: [tabela] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar"),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const coluna = tabela === "maquinas" ? "maquina_id" : "operador_id";
      if ((servicos ?? []).some((s) => (s as Record<string, unknown>)[coluna] === id))
        throw new Error(`Este ${rotulo} já tem serviços e não pode ser excluído.`);
      const { error } = tabela === "maquinas"
        ? await supabase.from("maquinas").delete().eq("id", id)
        : await supabase.from("operadores").delete().eq("id", id);
      if (error) throw new Error("Somente administradores podem excluir.");
    },
    onSuccess: () => {
      toast.success(`${rotulo === "máquina" ? "Máquina" : "Operador"} excluído`);
      queryClient.invalidateQueries({ queryKey: [tabela] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="panel grid gap-4 p-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="s-nome">Nome</Label>
          <Input id="s-nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-extra">{tabela === "maquinas" ? "Descrição" : "Telefone"}</Label>
          <Input id="s-extra" value={extra} maxLength={120} onChange={(e) => setExtra(e.target.value)} />
        </div>
        <div className="flex items-end gap-2">
          <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
            {salvar.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
            {editId ? "Salvar alterações" : `Cadastrar ${rotulo}`}
          </Button>
          {editId && (
            <Button variant="outline" onClick={() => { setEditId(null); setNome(""); setExtra(""); }}>Cancelar edição</Button>
          )}
        </div>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[500px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="label-caps px-4 py-3">Nome</th>
              <th className="label-caps px-4 py-3">{tabela === "maquinas" ? "Descrição" : "Telefone"}</th>
              <th className="label-caps px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {(consulta.data ?? []).map((item) => (
              <tr key={item.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-medium">{item.nome}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {("descricao" in item ? item.descricao : item.telefone) ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => {
                      setEditId(item.id);
                      setNome(item.nome);
                      setExtra(("descricao" in item ? item.descricao : item.telefone) ?? "");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}>Editar</Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm(`Excluir ${item.nome}?`) && excluir.mutate(item.id)}>Excluir</Button>
                  </div>
                </td>
              </tr>
            ))}
            {!consulta.isLoading && (consulta.data ?? []).length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhum registro.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
