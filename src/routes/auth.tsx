import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EMPRESA } from "@/lib/dominio";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Acesso ao sistema — Dumke Outdoors" },
      {
        name: "description",
        content: "Entre no sistema de controle de produção da Dumke Outdoors.",
      },
      { property: "og:title", content: "Acesso ao sistema — Dumke Outdoors" },
      {
        property: "og:description",
        content: "Área restrita da equipe de produção da Dumke Outdoors.",
      },
    ],
  }),
  component: AuthPage,
});

const credenciais = z.object({
  email: z.string().trim().email({ message: "Informe um e-mail válido" }).max(255),
  senha: z.string().min(6, { message: "A senha precisa ter ao menos 6 caracteres" }).max(72),
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  function validar() {
    const r = credenciais.safeParse({ email, senha });
    if (!r.success) {
      toast.error(r.error.issues[0]?.message ?? "Dados inválidos");
      return null;
    }
    return r.data;
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const dados = validar();
    if (!dados) return;
    setCarregando(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: dados.email,
      password: dados.senha,
    });
    setCarregando(false);
    if (error) {
      const m = error.message.toLowerCase();
      toast.error(
        m.includes("not confirmed")
          ? "E-mail ainda não confirmado. Clique no link enviado para seu e-mail."
          : m.includes("invalid")
            ? "E-mail ou senha incorretos."
            : `Não foi possível entrar: ${error.message}`,
      );
      return;
    }
    navigate({ to: "/dashboard", replace: true });
  }

  async function cadastrar(e: React.FormEvent) {
    e.preventDefault();
    const dados = validar();
    if (!dados) return;
    setCarregando(true);
    const { data, error } = await supabase.auth.signUp({
      email: dados.email,
      password: dados.senha,
      options: {
        emailRedirectTo: window.location.origin,
        data: { nome: nome.trim() || dados.email.split("@")[0] },
      },
    });
    setCarregando(false);
    if (error) {
      const m = error.message.toLowerCase();
      toast.error(
        m.includes("already")
          ? "Este e-mail já está cadastrado."
          : m.includes("weak") || m.includes("pwned")
            ? "Senha muito fraca ou vazada. Use uma senha mais forte (letras, números e símbolos)."
            : m.includes("rate")
              ? "Muitas tentativas. Aguarde alguns minutos."
              : `Não foi possível criar a conta: ${error.message}`,
      );
      return;
    }
    if (data.session) {
      navigate({ to: "/dashboard", replace: true });
      return;
    }
    setAviso("Conta criada! Confirme o cadastro pelo link enviado ao seu e-mail para acessar o sistema.");
  }

  async function google() {
    setCarregando(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setCarregando(false);
      toast.error("Não foi possível entrar com o Google.");
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background bg-grid px-4 py-12 [background-size:44px_44px]">
      <div className="panel w-full max-w-md p-7">
        <span className="label-caps">Área restrita</span>
        <h1 className="mt-2 font-display text-2xl font-bold">{EMPRESA}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Acesse o controle de produção da gráfica.
        </p>

        {aviso && (
          <p className="mt-5 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">{aviso}</p>
        )}

        <Tabs defaultValue="entrar" className="mt-6">
          <TabsList className="w-full">
            <TabsTrigger value="entrar" className="flex-1">
              Entrar
            </TabsTrigger>
            <TabsTrigger value="criar" className="flex-1">
              Criar conta
            </TabsTrigger>
          </TabsList>

          <TabsContent value="entrar">
            <form onSubmit={entrar} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="senha">Senha</Label>
                <Input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full font-display tracking-wide" disabled={carregando}>
                {carregando && <Loader2 className="mr-2 size-4 animate-spin" />}
                Entrar
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="criar">
            <form onSubmit={cadastrar} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="nome">Nome</Label>
                <Input id="nome" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email2">E-mail</Label>
                <Input id="email2" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="senha2">Senha</Label>
                <Input id="senha2" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full font-display tracking-wide" disabled={carregando}>
                {carregando && <Loader2 className="mr-2 size-4 animate-spin" />}
                Criar conta
              </Button>
            </form>
          </TabsContent>
        </Tabs>

        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
        </div>

        <Button variant="outline" className="w-full" onClick={google} disabled={carregando}>
          Entrar com o Google
        </Button>
      </div>
    </main>
  );
}
