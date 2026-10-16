CREATE TABLE public.fornecedores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  contato text, telefone text, email text, documento text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fornecedores TO authenticated;
GRANT ALL ON public.fornecedores TO service_role;
ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY forn_read ON public.fornecedores FOR SELECT TO authenticated USING (true);
CREATE POLICY forn_ins ON public.fornecedores FOR INSERT TO authenticated WITH CHECK (public.pode_editar(auth.uid()));
CREATE POLICY forn_upd ON public.fornecedores FOR UPDATE TO authenticated USING (public.pode_editar(auth.uid())) WITH CHECK (public.pode_editar(auth.uid()));
CREATE POLICY forn_del ON public.fornecedores FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.estoque_compras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.estoque_itens(id) ON DELETE CASCADE,
  fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  quantidade numeric NOT NULL,
  valor_unitario numeric NOT NULL DEFAULT 0,
  data_compra date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo'))::date,
  validade date,
  nota_fiscal text,
  usuario_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.estoque_compras TO authenticated;
GRANT ALL ON public.estoque_compras TO service_role;
ALTER TABLE public.estoque_compras ENABLE ROW LEVEL SECURITY;
CREATE POLICY comp_read ON public.estoque_compras FOR SELECT TO authenticated USING (true);
CREATE POLICY comp_ins ON public.estoque_compras FOR INSERT TO authenticated WITH CHECK (public.pode_editar(auth.uid()));

CREATE OR REPLACE FUNCTION public.compra_entrada() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.estoque_movimentos (item_id, tipo, quantidade, observacao, usuario_id)
  VALUES (NEW.item_id, 'entrada', NEW.quantidade, 'Compra' || COALESCE(' NF ' || NEW.nota_fiscal, ''), NEW.usuario_id);
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.compra_entrada() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER compra_entrada_trg AFTER INSERT ON public.estoque_compras FOR EACH ROW EXECUTE FUNCTION public.compra_entrada();

ALTER TABLE public.servicos ADD COLUMN estoque_item_id uuid REFERENCES public.estoque_itens(id) ON DELETE SET NULL;
ALTER TABLE public.servicos ADD COLUMN estoque_baixado boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.baixa_consumo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE consumo numeric; un text;
BEGIN
  IF NEW.estoque_item_id IS NOT NULL AND NOT NEW.estoque_baixado
     AND NEW.status IN ('impressao','acabamento','conferencia','entregue') THEN
    SELECT unidade INTO un FROM public.estoque_itens WHERE id = NEW.estoque_item_id;
    consumo := CASE WHEN un = 'un' THEN NEW.quantidade ELSE COALESCE(NEW.area, NEW.largura*NEW.altura*NEW.quantidade) END;
    IF consumo > 0 THEN
      INSERT INTO public.estoque_movimentos (item_id, tipo, quantidade, observacao, usuario_id)
      VALUES (NEW.estoque_item_id, 'saida', consumo, 'Consumo pedido #' || NEW.numero_pedido, auth.uid());
    END IF;
    NEW.estoque_baixado := true;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.baixa_consumo() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER servicos_baixa_consumo BEFORE INSERT OR UPDATE ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.baixa_consumo();