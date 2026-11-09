ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS processo text NOT NULL DEFAULT 'impressao';
ALTER TABLE public.servicos ADD CONSTRAINT servicos_processo_chk CHECK (processo IN ('impressao','recorte','impressao_recorte'));
ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS perda_estimada numeric NOT NULL DEFAULT 0;
ALTER TABLE public.estoque_itens ADD COLUMN IF NOT EXISTS largura_rolo numeric;
ALTER TABLE public.estoque_itens ADD COLUMN IF NOT EXISTS comprimento_rolo numeric;
ALTER TABLE public.estoque_itens ADD COLUMN IF NOT EXISTS uso text NOT NULL DEFAULT 'ambos';
ALTER TABLE public.estoque_itens ADD CONSTRAINT estoque_itens_uso_chk CHECK (uso IN ('impressao','recorte','ambos'));
ALTER TABLE public.estoque_itens ADD COLUMN IF NOT EXISTS perda_padrao numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.consumo_bobina(_w numeric, _h numeric, _n numeric, _rolo numeric)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE a1 int; a2 int; l1 numeric; l2 numeric;
BEGIN
  IF _rolo IS NULL OR _rolo <= 0 OR _w <= 0 OR _h <= 0 OR _n <= 0 THEN RETURN NULL; END IF;
  a1 := floor(_rolo / _w); a2 := floor(_rolo / _h);
  l1 := CASE WHEN a1 >= 1 THEN ceil(_n / a1) * _h END;
  l2 := CASE WHEN a2 >= 1 THEN ceil(_n / a2) * _w END;
  RETURN LEAST(COALESCE(l1, l2), COALESCE(l2, l1)); -- metros lineares
END; $$;

CREATE OR REPLACE FUNCTION public.baixa_consumo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
  END IF;
  NEW.estoque_baixado := unidades >= total_un;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.baixa_consumo() FROM PUBLIC, anon, authenticated;