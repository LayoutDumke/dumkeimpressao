import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Papel = "admin" | "operador" | "visualizador";

async function exigirAdmin(supabase: any, userId: string) {
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (!(data ?? []).some((r: { role: string }) => r.role === "admin")) {
    throw new Error("Apenas administradores podem gerenciar usuários.");
  }
}

async function contarAdmins(admin: any) {
  const { data } = await admin.from("user_roles").select("user_id, profiles!inner(ativo)").eq("role", "admin");
  return (data ?? []).filter((r: any) => r.profiles?.ativo !== false).length;
}

export const listarUsuarios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await exigirAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: perfis }, { data: papeis }, auth] = await Promise.all([
      supabaseAdmin.from("profiles").select("*").order("nome"),
      supabaseAdmin.from("user_roles").select("user_id, role"),
      supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
    ]);
    const ultimo = new Map(auth.data.users.map((u) => [u.id, u.last_sign_in_at ?? null]));
    return (perfis ?? []).map((p: any) => ({
      id: p.id as string,
      nome: p.nome as string,
      email: p.email as string | null,
      telefone: p.telefone as string | null,
      ativo: p.ativo as boolean,
      papel: ((papeis ?? []).find((r: any) => r.user_id === p.id)?.role ?? "operador") as Papel,
      ultimo_acesso: (ultimo.get(p.id) ?? null) as string | null,
    }));
  });

const papelSchema = z.enum(["admin", "operador", "visualizador"]);

export const criarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        nome: z.string().trim().min(2).max(100),
        email: z.string().trim().email().max(255),
        senha: z.string().min(8).max(72),
        telefone: z.string().max(20).optional(),
        papel: papelSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: criado, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.senha,
      email_confirm: true,
      user_metadata: { nome: data.nome },
    });
    if (error) throw new Error(error.message.includes("already") ? "E-mail já cadastrado." : error.message);
    const id = criado.user.id;
    await supabaseAdmin.from("profiles").update({ telefone: data.telefone || null }).eq("id", id);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", id);
    await supabaseAdmin.from("user_roles").insert({ user_id: id, role: data.papel as any });
    return { ok: true };
  });

export const atualizarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        nome: z.string().trim().min(2).max(100).optional(),
        telefone: z.string().max(20).nullable().optional(),
        papel: papelSchema.optional(),
        ativo: z.boolean().optional(),
        senha: z.string().min(8).max(72).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const proprio = data.id === context.userId;
    if (proprio && data.ativo === false) throw new Error("Você não pode desativar a si mesmo.");
    const { data: atual } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", data.id);
    const eraAdmin = (atual ?? []).some((r: any) => r.role === "admin");
    if (eraAdmin && ((data.papel && data.papel !== "admin") || data.ativo === false)) {
      if ((await contarAdmins(supabaseAdmin)) <= 1) throw new Error("Não é possível remover o último administrador.");
    }
    const perfil: { nome?: string; telefone?: string | null; ativo?: boolean } = {};
    if (data.nome !== undefined) perfil.nome = data.nome;
    if (data.telefone !== undefined) perfil.telefone = data.telefone;
    if (data.ativo !== undefined) perfil.ativo = data.ativo;
    if (Object.keys(perfil).length) await supabaseAdmin.from("profiles").update(perfil).eq("id", data.id);
    if (data.papel) {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
      await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: data.papel as any });
    }
    const authUpd: Record<string, unknown> = {};
    if (data.senha) authUpd["password"] = data.senha;
    if (data.ativo !== undefined) authUpd["ban_duration"] = data.ativo ? "none" : "876000h";
    if (Object.keys(authUpd).length) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.id, authUpd as any);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const excluirUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase, context.userId);
    if (data.id === context.userId) throw new Error("Você não pode excluir a si mesmo.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: atual } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", data.id);
    if ((atual ?? []).some((r: any) => r.role === "admin") && (await contarAdmins(supabaseAdmin)) <= 1)
      throw new Error("Não é possível remover o último administrador.");
    await supabaseAdmin.from("servicos").update({ created_by: null }).eq("created_by", data.id);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
