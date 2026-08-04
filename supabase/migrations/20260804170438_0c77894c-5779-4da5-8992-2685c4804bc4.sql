-- ROLES
CREATE TYPE public.app_role AS ENUM ('admin', 'operador');
CREATE TYPE public.servico_status AS ENUM ('entrada','arte','impressao','acabamento','conferencia','entregue','cancelado');
CREATE TYPE public.material_tipo AS ENUM ('lona','adesivo','banner','pvc','acm','papel','outro');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL DEFAULT '',
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_roles_select_own" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email,'@',1)), NEW.email)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, CASE WHEN (SELECT count(*) FROM public.user_roles) = 0 THEN 'admin'::public.app_role ELSE 'operador'::public.app_role END)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- CADASTROS
CREATE TABLE public.clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  empresa text,
  telefone text,
  cidade text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes TO authenticated;
GRANT ALL ON public.clientes TO service_role;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clientes_read" ON public.clientes FOR SELECT TO authenticated USING (true);
CREATE POLICY "clientes_insert" ON public.clientes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "clientes_update" ON public.clientes FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "clientes_delete" ON public.clientes FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER clientes_updated BEFORE UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.maquinas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  descricao text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.maquinas TO authenticated;
GRANT ALL ON public.maquinas TO service_role;
ALTER TABLE public.maquinas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "maquinas_read" ON public.maquinas FOR SELECT TO authenticated USING (true);
CREATE POLICY "maquinas_insert" ON public.maquinas FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "maquinas_update" ON public.maquinas FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "maquinas_delete" ON public.maquinas FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.operadores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  telefone text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.operadores TO authenticated;
GRANT ALL ON public.operadores TO service_role;
ALTER TABLE public.operadores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "operadores_read" ON public.operadores FOR SELECT TO authenticated USING (true);
CREATE POLICY "operadores_insert" ON public.operadores FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "operadores_update" ON public.operadores FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "operadores_delete" ON public.operadores FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- SERVICOS
CREATE SEQUENCE public.servicos_numero_seq START 1001;
CREATE TABLE public.servicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_pedido integer NOT NULL DEFAULT nextval('public.servicos_numero_seq') UNIQUE,
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  data_entrada date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  hora_entrada time NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::time,
  previsao_entrega date,
  data_entrega date,
  material public.material_tipo NOT NULL DEFAULT 'lona',
  material_outro text,
  largura numeric(10,3) NOT NULL DEFAULT 0,
  altura numeric(10,3) NOT NULL DEFAULT 0,
  quantidade integer NOT NULL DEFAULT 1,
  area numeric(12,3) GENERATED ALWAYS AS (largura * altura * quantidade) STORED,
  maquina_id uuid REFERENCES public.maquinas(id) ON DELETE SET NULL,
  operador_id uuid REFERENCES public.operadores(id) ON DELETE SET NULL,
  status public.servico_status NOT NULL DEFAULT 'entrada',
  valor numeric(12,2) NOT NULL DEFAULT 0,
  observacao text,
  arte_path text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.servicos TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.servicos_numero_seq TO authenticated;
GRANT ALL ON public.servicos TO service_role;
ALTER TABLE public.servicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "servicos_read" ON public.servicos FOR SELECT TO authenticated USING (true);
CREATE POLICY "servicos_insert" ON public.servicos FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "servicos_update" ON public.servicos FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "servicos_delete" ON public.servicos FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER servicos_updated BEFORE UPDATE ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX servicos_data_entrada_idx ON public.servicos(data_entrada);
CREATE INDEX servicos_status_idx ON public.servicos(status);

-- AUDITORIA
CREATE TABLE public.servico_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  servico_id uuid NOT NULL REFERENCES public.servicos(id) ON DELETE CASCADE,
  usuario_id uuid,
  acao text NOT NULL,
  detalhe text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.servico_historico TO authenticated;
GRANT ALL ON public.servico_historico TO service_role;
ALTER TABLE public.servico_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY "historico_read" ON public.servico_historico FOR SELECT TO authenticated USING (true);
CREATE POLICY "historico_insert" ON public.servico_historico FOR INSERT TO authenticated WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.log_servico()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE det text := '';
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.servico_historico (servico_id, usuario_id, acao, detalhe)
    VALUES (NEW.id, auth.uid(), 'criado', 'Pedido #' || NEW.numero_pedido || ' criado');
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    det := det || 'status: ' || OLD.status || ' -> ' || NEW.status || '; ';
  END IF;
  IF NEW.data_entrega IS DISTINCT FROM OLD.data_entrega THEN
    det := det || 'entrega alterada; ';
  END IF;
  IF NEW.largura IS DISTINCT FROM OLD.largura OR NEW.altura IS DISTINCT FROM OLD.altura OR NEW.quantidade IS DISTINCT FROM OLD.quantidade THEN
    det := det || 'medidas/quantidade alteradas; ';
  END IF;
  IF det = '' THEN det := 'dados atualizados'; END IF;
  INSERT INTO public.servico_historico (servico_id, usuario_id, acao, detalhe)
  VALUES (NEW.id, auth.uid(), 'atualizado', det);
  RETURN NEW;
END; $$;
CREATE TRIGGER servicos_audit_ins AFTER INSERT ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.log_servico();
CREATE TRIGGER servicos_audit_upd AFTER UPDATE ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.log_servico();