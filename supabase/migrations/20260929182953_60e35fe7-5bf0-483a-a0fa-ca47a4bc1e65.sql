CREATE TABLE public.estoque_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  material public.material_tipo,
  unidade text NOT NULL DEFAULT 'm²',
  quantidade numeric NOT NULL DEFAULT 0,
  minimo numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_itens TO authenticated;
GRANT ALL ON public.estoque_itens TO service_role;
ALTER TABLE public.estoque_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_itens_read ON public.estoque_itens FOR SELECT TO authenticated USING (true);
CREATE POLICY estoque_itens_insert ON public.estoque_itens FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY estoque_itens_update ON public.estoque_itens FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY estoque_itens_delete ON public.estoque_itens FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER estoque_itens_updated BEFORE UPDATE ON public.estoque_itens FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.estoque_movimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.estoque_itens(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  observacao text,
  usuario_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.estoque_movimentos TO authenticated;
GRANT ALL ON public.estoque_movimentos TO service_role;
ALTER TABLE public.estoque_movimentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_mov_read ON public.estoque_movimentos FOR SELECT TO authenticated USING (true);
CREATE POLICY estoque_mov_insert ON public.estoque_movimentos FOR INSERT TO authenticated WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.aplicar_movimento()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.estoque_itens
     SET quantidade = quantidade + CASE WHEN NEW.tipo = 'entrada' THEN NEW.quantidade ELSE -NEW.quantidade END
   WHERE id = NEW.item_id;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.aplicar_movimento() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_mov_aplicar AFTER INSERT ON public.estoque_movimentos FOR EACH ROW EXECUTE FUNCTION public.aplicar_movimento();