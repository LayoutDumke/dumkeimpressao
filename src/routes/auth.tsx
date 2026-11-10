import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EMPRESA } from "@/lib/dominio";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  const [carregando, setCarregando] = useState(false);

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


  return (
    <main className="flex min-h-screen items-center justify-center bg-background bg-grid px-4 py-12 [background-size:44px_44px]">
      <div className="panel w-full max-w-md p-7">
        <span className="label-caps">Área restrita</span>
        <h1 className="mt-2 font-display text-2xl font-bold">{EMPRESA}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Acesse o controle de produção da gráfica.
        </p>

        <form onSubmit={entrar} className="mt-6 space-y-4">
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
        <p className="mt-5 text-xs text-muted-foreground">
          Acesso somente para usuários cadastrados. Solicite seu acesso ao administrador.
        </p>
      </div>
    </main>
  );
}
