ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'visualizador';

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telefone text, ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS email text, ADD COLUMN IF NOT EXISTS documento text, ADD COLUMN IF NOT EXISTS endereco text;
ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS vendedor text, ADD COLUMN IF NOT EXISTS numero_os integer;
CREATE SEQUENCE IF NOT EXISTS public.servicos_os_seq START 5001;
GRANT USAGE, SELECT ON SEQUENCE public.servicos_os_seq TO authenticated;
UPDATE public.servicos SET numero_os = nextval('public.servicos_os_seq') WHERE numero_os IS NULL;
ALTER TABLE public.servicos ALTER COLUMN numero_os SET DEFAULT nextval('public.servicos_os_seq');

CREATE OR REPLACE FUNCTION public.pode_editar(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id = r.user_id
    WHERE r.user_id = _uid AND r.role::text IN ('admin','operador') AND p.ativo)
$$;
REVOKE EXECUTE ON FUNCTION public.pode_editar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode_editar(uuid) TO authenticated;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['clientes','maquinas','operadores','servicos','estoque_itens'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t||'_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t||'_update', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.pode_editar(auth.uid()))', t||'_insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.pode_editar(auth.uid())) WITH CHECK (public.pode_editar(auth.uid()))', t||'_update', t);
  END LOOP;
END $$;
DROP POLICY IF EXISTS estoque_mov_insert ON public.estoque_movimentos;
CREATE POLICY estoque_mov_insert ON public.estoque_movimentos FOR INSERT TO authenticated WITH CHECK (public.pode_editar(auth.uid()));

CREATE TABLE public.servico_baixas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  servico_id uuid NOT NULL REFERENCES public.servicos(id) ON DELETE CASCADE,
  usuario_id uuid DEFAULT auth.uid(),
  acao text NOT NULL,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.servico_baixas TO authenticated;
GRANT ALL ON public.servico_baixas TO service_role;
ALTER TABLE public.servico_baixas ENABLE ROW LEVEL SECURITY;
CREATE POLICY baixas_read ON public.servico_baixas FOR SELECT TO authenticated USING (true);
CREATE POLICY baixas_insert ON public.servico_baixas FOR INSERT TO authenticated WITH CHECK (public.pode_editar(auth.uid()));

-- admins podem ver todos os papéis
CREATE POLICY user_roles_admin_read ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));