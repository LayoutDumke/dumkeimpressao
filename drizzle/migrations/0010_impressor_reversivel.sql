ALTER TABLE public.servico_retrabalhos DROP CONSTRAINT servico_retrabalhos_servico_id_fkey;
ALTER TABLE public.servico_retrabalhos ADD CONSTRAINT servico_retrabalhos_servico_id_fkey FOREIGN KEY (servico_id) REFERENCES public.servicos(id) ON DELETE CASCADE;

ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS pausado boolean NOT NULL DEFAULT false;
ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS pausa_motivo text;

CREATE OR REPLACE FUNCTION public.baixa_consumo()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE it record; unidades numeric; total_un numeric; util numeric; linear numeric; alvo numeric; delta numeric;
BEGIN
  IF NEW.status = 'cancelado' THEN RETURN NEW; END IF;
  IF NEW.estoque_item_id IS NULL THEN
    SELECT id INTO NEW.estoque_item_id FROM public.estoque_itens
     WHERE padrao AND material = NEW.material
       AND (uso = 'ambos' OR uso = CASE WHEN NEW.processo = 'recorte' THEN 'recorte' ELSE 'impressao' END)
     ORDER BY (uso <> 'ambos') DESC, created_at LIMIT 1;
  END IF;
  IF NEW.estoque_item_id IS NULL THEN RETURN NEW; END IF;
  SELECT unidade, largura_rolo, comprimento_rolo, perda_padrao INTO it FROM public.estoque_itens WHERE id = NEW.estoque_item_id;
  total_un := GREATEST(COALESCE(NEW.quantidade,1),1);
  unidades := CASE WHEN NEW.status IN ('impressao','acabamento','conferencia','entregue') THEN total_un
                   WHEN NEW.processo = 'recorte' AND NEW.status = 'arte' THEN 0
                   ELSE LEAST(COALESCE(NEW.quantidade_impressa,0), total_un) END;
  util := COALESCE(NULLIF(NEW.largura*NEW.altura,0), COALESCE(NEW.area,0)/total_un) * unidades;
  linear := public.consumo_bobina(NEW.largura, NEW.altura, unidades, it.largura_rolo);
  IF it.unidade = 'un' THEN alvo := unidades;
  ELSIF linear IS NOT NULL AND it.unidade = 'm' THEN alvo := linear;
  ELSIF linear IS NOT NULL AND it.unidade = 'rolo' AND COALESCE(it.comprimento_rolo,0) > 0 THEN alvo := linear / it.comprimento_rolo;
  ELSIF linear IS NOT NULL THEN alvo := linear * it.largura_rolo;
  ELSE alvo := util; END IF;
  alvo := round(alvo * (1 + COALESCE(it.perda_padrao,0)/100), 4);
  IF linear IS NOT NULL THEN NEW.perda_estimada := round(GREATEST(linear * it.largura_rolo - util, 0), 4); END IF;
  delta := alvo - COALESCE(NEW.estoque_consumido,0);
  IF delta > 0.0001 THEN
    INSERT INTO public.estoque_movimentos (item_id, tipo, quantidade, observacao, usuario_id, servico_id, motivo)
    VALUES (NEW.estoque_item_id, 'saida', delta,
      'Consumo pedido #' || NEW.numero_pedido || ' (' || unidades || '/' || total_un || ' un · útil ' || round(util,2) || ' m²'
        || COALESCE(' · ' || round(linear,2) || ' m lineares · refile ' || round(NEW.perda_estimada,2) || ' m²', '') || ')',
      auth.uid(), NEW.id,
      CASE WHEN unidades < total_un THEN 'consumo_parcial' ELSE 'consumo' END);
    NEW.estoque_consumido := alvo;
  ELSIF delta < -0.0001 AND TG_OP = 'UPDATE' AND NEW.estoque_item_id IS NOT DISTINCT FROM OLD.estoque_item_id THEN
    INSERT INTO public.estoque_movimentos (item_id, tipo, quantidade, observacao, usuario_id, servico_id, motivo)
    VALUES (NEW.estoque_item_id, 'entrada', -delta,
      'Estorno pedido #' || NEW.numero_pedido || ' (correção para ' || unidades || '/' || total_un || ' un)',
      auth.uid(), NEW.id, 'estorno');
    NEW.estoque_consumido := alvo;
  END IF;
  NEW.estoque_baixado := unidades >= total_un;
  RETURN NEW;
END; $function$;