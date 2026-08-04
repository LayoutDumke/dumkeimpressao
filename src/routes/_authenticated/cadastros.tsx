import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useClientes, useMaquinas, useOperadores } from "@/lib/dados";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cadastros")({
  head: () => ({
    meta: [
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

function Clientes() {
  const { data: clientes, isLoading } = useClientes();
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cidade, setCidade] = useState("");

  const criar = useMutation({
    mutationFn: async () => {
      const r = texto.safeParse(nome);
      if (!r.success) throw new Error(r.error.issues[0]!.message);
      const { error } = await supabase.from("clientes").insert({
        nome: r.data,
        empresa: empresa.trim() || null,
        telefone: telefone.trim() || null,
        cidade: cidade.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cliente cadastrado");
      setNome("");
      setEmpresa("");
      setTelefone("");
      setCidade("");
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível cadastrar"),
  });

  return (
    <div className="space-y-4">
      <div className="panel grid gap-4 p-4 sm:grid-cols-4">
        <div className="space-y-2">
          <Label htmlFor="c-nome">Nome</Label>
          <Input id="c-nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-empresa">Empresa</Label>
          <Input id="c-empresa" value={empresa} maxLength={120} onChange={(e) => setEmpresa(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-tel">Telefone</Label>
          <Input id="c-tel" value={telefone} maxLength={20} onChange={(e) => setTelefone(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-cidade">Cidade</Label>
          <Input id="c-cidade" value={cidade} maxLength={80} onChange={(e) => setCidade(e.target.value)} />
        </div>
        <Button className="sm:col-span-4 sm:w-fit" onClick={() => criar.mutate()} disabled={criar.isPending}>
          {criar.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
          Cadastrar cliente
        </Button>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[600px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {["Nome", "Empresa", "Telefone", "Cidade"].map((h) => (
                <th key={h} className="label-caps px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(clientes ?? []).map((c) => (
              <tr key={c.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-medium">{c.nome}</td>
                <td className="px-4 py-3 text-muted-foreground">{c.empresa ?? "—"}</td>
                <td className="num px-4 py-3 text-xs">{c.telefone ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{c.cidade ?? "—"}</td>
              </tr>
            ))}
            {!isLoading && (clientes ?? []).length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Nenhum cliente cadastrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Simples({ tabela, rotulo }: { tabela: "maquinas" | "operadores"; rotulo: string }) {
  const queryClient = useQueryClient();
  const maquinas = useMaquinas();
  const operadores = useOperadores();
  const consulta = tabela === "maquinas" ? maquinas : operadores;
  const [nome, setNome] = useState("");
  const [extra, setExtra] = useState("");

  const criar = useMutation({
    mutationFn: async () => {
      const r = texto.safeParse(nome);
      if (!r.success) throw new Error(r.error.issues[0]!.message);
      const extraValor = extra.trim() || null;
      const { error } =
        tabela === "maquinas"
          ? await supabase.from("maquinas").insert({ nome: r.data, descricao: extraValor })
          : await supabase.from("operadores").insert({ nome: r.data, telefone: extraValor });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${rotulo === "máquina" ? "Máquina" : "Operador"} cadastrado`);
      setNome("");
      setExtra("");
      queryClient.invalidateQueries({ queryKey: [tabela] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível cadastrar"),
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
        <div className="flex items-end">
          <Button onClick={() => criar.mutate()} disabled={criar.isPending}>
            {criar.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
            Cadastrar {rotulo}
          </Button>
        </div>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[400px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="label-caps px-4 py-3">Nome</th>
              <th className="label-caps px-4 py-3">{tabela === "maquinas" ? "Descrição" : "Telefone"}</th>
            </tr>
          </thead>
          <tbody>
            {(consulta.data ?? []).map((item) => (
              <tr key={item.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-medium">{item.nome}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {("descricao" in item ? item.descricao : item.telefone) ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
