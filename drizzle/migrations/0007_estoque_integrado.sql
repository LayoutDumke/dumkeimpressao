ALTER TABLE public.estoque_itens ADD COLUMN IF NOT EXISTS padrao boolean NOT NULL DEFAULT false;
ALTER TABLE public.estoque_itens ADD COLUMN IF NOT EXISTS codigo text;
ALTER TABLE public.estoque_compras ADD COLUMN IF NOT EXISTS lote text;
ALTER TABLE public.estoque_movimentos ADD COLUMN IF NOT EXISTS servico_id uuid;
ALTER TABLE public.estoque_movimentos ADD COLUMN IF NOT EXISTS motivo text NOT NULL DEFAULT 'manual';
ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS estoque_consumido numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.compra_entrada() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.estoque_movimentos (item_id, tipo, quantidade, observacao, usuario_id, motivo)
  VALUES (NEW.item_id, 'entrada', NEW.quantidade,
    'Compra' || COALESCE(' NF ' || NEW.nota_fiscal, '') || COALESCE(' · Lote ' || NEW.lote, ''), NEW.usuario_id, 'compra');
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.compra_entrada() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.baixa_consumo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE un text; por_un numeric; unidades numeric; alvo numeric; delta numeric; total_un numeric;
BEGIN
  IF NEW.status = 'cancelado' THEN RETURN NEW; END IF;
  IF NEW.estoque_item_id IS NULL THEN
    SELECT id INTO NEW.estoque_item_id FROM public.estoque_itens
     WHERE padrao AND material = NEW.material ORDER BY created_at LIMIT 1;
  END IF;
  IF NEW.estoque_item_id IS NULL THEN RETURN NEW; END IF;
  SELECT unidade INTO un FROM public.estoque_itens WHERE id = NEW.estoque_item_id;
  total_un := GREATEST(COALESCE(NEW.quantidade,1),1);
  por_un := CASE WHEN un = 'un' THEN 1
                 ELSE COALESCE(NULLIF(NEW.largura*NEW.altura,0), COALESCE(NEW.area,0)/total_un) END;
  unidades := CASE WHEN NEW.status IN ('impressao','acabamento','conferencia','entregue') THEN total_un
                   ELSE LEAST(COALESCE(NEW.quantidade_impressa,0), total_un) END;
  alvo := round(por_un * unidades, 4);
  delta := alvo - COALESCE(NEW.estoque_consumido,0);
  IF delta > 0.0001 THEN
    INSERT INTO public.estoque_movimentos (item_id, tipo, quantidade, observacao, usuario_id, servico_id, motivo)
    VALUES (NEW.estoque_item_id, 'saida', delta,
      'Consumo pedido #' || NEW.numero_pedido || ' (' || unidades || '/' || total_un || ' un)', auth.uid(), NEW.id,
      CASE WHEN unidades < total_un THEN 'consumo_parcial' ELSE 'consumo' END);
    NEW.estoque_consumido := alvo;
  END IF;
  NEW.estoque_baixado := unidades >= total_un;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.baixa_consumo() FROM PUBLIC, anon, authenticated;

UPDATE public.servicos SET estoque_consumido = round(
  COALESCE(NULLIF(largura*altura,0), COALESCE(area,0)/GREATEST(quantidade,1)) * GREATEST(quantidade,1), 4)
 WHERE estoque_baixado AND estoque_item_id IS NOT NULL;