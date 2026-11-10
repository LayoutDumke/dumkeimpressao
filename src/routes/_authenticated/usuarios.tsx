import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/lib/dados";
import { listarUsuarios, criarUsuario, atualizarUsuario, excluirUsuario } from "@/lib/usuarios.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/usuarios")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Usuários do sistema — Dumke Outdoors" },
      { name: "description", content: "Gerencie usuários, níveis de acesso e status da equipe." },
      { property: "og:title", content: "Usuários do sistema — Dumke Outdoors" },
      { property: "og:description", content: "Administradores, operadores e visualizadores." },
    ],
  }),
  component: Usuarios,
});

const PAPEIS = [
  { value: "admin", label: "Administrador" },
  { value: "operador", label: "Operador" },
  { value: "visualizador", label: "Visualizador" },
] as const;
type Papel = (typeof PAPEIS)[number]["value"];

function forca(s: string) {
  let n = 0;
  if (s.length >= 8) n++;
  if (/[A-Z]/.test(s) && /[a-z]/.test(s)) n++;
  if (/\d/.test(s)) n++;
  if (/[^A-Za-z0-9]/.test(s)) n++;
  return n;
}

function Usuarios() {
  const { data: isAdmin, isLoading: carregandoPapel } = useIsAdmin();
  const qc = useQueryClient();
  const listar = useServerFn(listarUsuarios);
  const criar = useServerFn(criarUsuario);
  const atualizar = useServerFn(atualizarUsuario);
  const excluir = useServerFn(excluirUsuario);
  const [eu, setEu] = useState<string | null>(null);
  const [filtroPapel, setFiltroPapel] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [f, setF] = useState({ nome: "", email: "", senha: "", telefone: "", papel: "operador" as Papel });

  const usuarios = useQuery({
    queryKey: ["usuarios"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      setEu(data.user?.id ?? null);
      return listar();
    },
  });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["usuarios"] });
  const erro = (e: Error) => toast.error(e.message);

  const novo = useMutation({
    mutationFn: () => criar({ data: { ...f, telefone: f.telefone || undefined } }),
    onSuccess: () => {
      toast.success("Usuário criado");
      setF({ nome: "", email: "", senha: "", telefone: "", papel: "operador" });
      recarregar();
    },
    onError: erro,
  });
  const upd = useMutation({
    mutationFn: (d: { id: string; papel?: Papel; ativo?: boolean; senha?: string }) => atualizar({ data: d }),
    onSuccess: () => {
      toast.success("Usuário atualizado");
      recarregar();
    },
    onError: erro,
  });
  const del = useMutation({
    mutationFn: (id: string) => excluir({ data: { id } }),
    onSuccess: () => {
      toast.success("Usuário excluído");
      recarregar();
    },
    onError: erro,
  });

  if (carregandoPapel) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!isAdmin) return <p className="panel p-6 text-sm">Apenas administradores podem gerenciar usuários.</p>;

  const nivel = forca(f.senha);
  const lista = (usuarios.data ?? []).filter(
    (u) =>
      (filtroPapel === "todos" || u.papel === filtroPapel) &&
      (filtroStatus === "todos" || (filtroStatus === "ativo") === u.ativo),
  );

  return (
    <div className="space-y-6">
      <header>
        <span className="label-caps">Acesso</span>
        <h1 className="font-display text-3xl font-extrabold">Usuários</h1>
      </header>

      <div className="panel grid gap-4 p-4 sm:grid-cols-5">
        <div className="space-y-2"><Label>Nome</Label><Input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
        <div className="space-y-2"><Label>E-mail</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="space-y-2">
          <Label>Senha</Label>
          <Input type="password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
          <div className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-1 flex-1 rounded ${i < nivel ? (nivel >= 3 ? "bg-st-entregue" : "bg-primary") : "bg-muted"}`} />
            ))}
          </div>
        </div>
        <div className="space-y-2"><Label>Telefone</Label><Input value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} /></div>
        <div className="space-y-2">
          <Label>Nível</Label>
          <Select value={f.papel} onValueChange={(v) => setF({ ...f, papel: v as Papel })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{PAPEIS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Button className="sm:w-fit" onClick={() => novo.mutate()} disabled={novo.isPending}>
          {novo.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />} Criar usuário
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Select value={filtroPapel} onValueChange={setFiltroPapel}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os níveis</SelectItem>
            {PAPEIS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filtroStatus} onValueChange={setFiltroStatus}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="ativo">Ativos</SelectItem>
            <SelectItem value="inativo">Inativos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {["Usuário", "Telefone", "Nível", "Status", "Último acesso", ""].map((h) => <th key={h} className="label-caps px-4 py-3">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {usuarios.isLoading && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">Carregando…</td></tr>}
            {lista.map((u) => (
              <tr key={u.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary/15 font-display font-bold text-primary">
                      {(u.nome || u.email || "?").charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <p className="font-medium">{u.nome}{u.id === eu && " (você)"}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="num px-4 py-3 text-xs">{u.telefone ?? "—"}</td>
                <td className="px-4 py-3">
                  <Select value={u.papel} onValueChange={(v) => upd.mutate({ id: u.id, papel: v as Papel })}>
                    <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                    <SelectContent>{PAPEIS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                  </Select>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${u.ativo ? "border-st-entregue/40 text-st-entregue" : "border-destructive/40 text-destructive"}`}>
                    {u.ativo ? "Ativo" : "Inativo"}
                  </span>
                </td>
                <td className="num px-4 py-3 text-xs">{u.ultimo_acesso ? new Date(u.ultimo_acesso).toLocaleString("pt-BR") : "Nunca"}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => {
                      const s = prompt(`Nova senha para ${u.nome} (mín. 8 caracteres):`);
                      if (s) upd.mutate({ id: u.id, senha: s });
                    }}>Senha</Button>
                    {u.id !== eu && (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => upd.mutate({ id: u.id, ativo: !u.ativo })}>
                          {u.ativo ? "Desativar" : "Ativar"}
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm(`Excluir ${u.nome}?`) && del.mutate(u.id)}>
                          Excluir
                        </Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
