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
  END IF;
  NEW.estoque_baixado := unidades >= total_un;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.acao_impressor(_servico uuid, _acao text, _versao timestamptz, _quantidade integer DEFAULT NULL, _motivo text DEFAULT NULL, _status public.servico_status DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.servicos%ROWTYPE; novo integer; destino public.servico_status; descricao text; motivo text := nullif(btrim(_motivo),'');
BEGIN
 IF auth.uid() IS NULL OR NOT public.pode_editar(auth.uid()) THEN RAISE EXCEPTION 'Você não tem permissão para alterar a produção.'; END IF;
 SELECT * INTO s FROM public.servicos WHERE id = _servico FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
 IF _versao IS NULL OR s.updated_at IS DISTINCT FROM _versao THEN RAISE EXCEPTION 'O pedido foi alterado por outra pessoa. Atualize a lista e tente novamente.'; END IF;
 IF s.processo = 'recorte' OR s.status IN ('entregue','cancelado') THEN RAISE EXCEPTION 'Este pedido não pode ser alterado no painel do impressor.'; END IF;
 IF _acao IN ('somar','corrigir') THEN
   IF _quantidade IS NULL THEN RAISE EXCEPTION 'Informe uma quantidade inteira.'; END IF;
   novo := CASE WHEN _acao='somar' THEN s.quantidade_impressa + _quantidade ELSE _quantidade END;
   IF novo < 0 OR novo > s.quantidade OR (_acao='somar' AND _quantidade <= 0) OR novo = s.quantidade_impressa THEN RAISE EXCEPTION 'A quantidade deve estar entre zero e o total do pedido, sem repetir o valor atual.'; END IF;
   IF _acao='corrigir' AND motivo IS NULL THEN RAISE EXCEPTION 'Informe o motivo da correção.'; END IF;
   IF _acao='somar' AND (s.pausado OR s.status NOT IN ('entrada','arte')) THEN RAISE EXCEPTION 'Retome a impressão ou volte para produção antes de registrar novas unidades.'; END IF;
   destino := s.status;
   IF s.status='entrada' THEN destino := 'arte'; END IF;
   IF novo=s.quantidade AND destino='arte' THEN destino := 'impressao'; END IF;
   IF novo<s.quantidade AND s.status IN ('impressao','acabamento','conferencia') THEN destino := 'arte'; END IF;
   UPDATE public.servicos SET quantidade_impressa=novo, status=destino WHERE id=s.id;
   descricao := CASE WHEN _acao='somar' THEN '+' || _quantidade || ' impressos (' || novo || '/' || s.quantidade || ')' ELSE 'Correção: ' || s.quantidade_impressa || ' → ' || novo || ' impressos' END;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,quantidade,observacao) VALUES(s.id,auth.uid(),descricao,novo-s.quantidade_impressa,motivo);
 ELSIF _acao='pausar' THEN
   IF s.status NOT IN ('arte','impressao','acabamento') OR s.pausado THEN RAISE EXCEPTION 'Este pedido não está disponível para pausar.'; END IF;
   IF motivo IS NULL THEN RAISE EXCEPTION 'Informe o motivo da pausa.'; END IF;
   UPDATE public.servicos SET pausado=true, pausa_motivo=motivo WHERE id=s.id;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,observacao) VALUES(s.id,auth.uid(),'Impressão pausada',motivo);
 ELSIF _acao='retomar' THEN
   IF NOT s.pausado THEN RAISE EXCEPTION 'O pedido não está pausado.'; END IF;
   UPDATE public.servicos SET pausado=false, pausa_motivo=null WHERE id=s.id;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,observacao) VALUES(s.id,auth.uid(),'Impressão retomada',s.pausa_motivo);
 ELSIF _acao='voltar' THEN
   IF motivo IS NULL THEN RAISE EXCEPTION 'Informe o motivo do retorno.'; END IF;
   destino := CASE s.status WHEN 'arte' THEN 'entrada'::public.servico_status WHEN 'impressao' THEN 'arte'::public.servico_status WHEN 'acabamento' THEN 'impressao'::public.servico_status WHEN 'conferencia' THEN 'acabamento'::public.servico_status ELSE null END;
   IF destino IS NULL THEN RAISE EXCEPTION 'Não existe etapa anterior disponível.'; END IF;
   UPDATE public.servicos SET status=destino, pausado=false, pausa_motivo=null, data_entrega=null WHERE id=s.id;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,observacao) VALUES(s.id,auth.uid(),'Retorno de etapa: ' || s.status || ' → ' || destino,motivo);
 ELSIF _acao='avancar' THEN
   IF s.pausado THEN RAISE EXCEPTION 'Retome o pedido antes de avançar.'; END IF;
   IF _status IS NULL OR NOT ((s.status='entrada' AND _status='arte') OR (s.status='arte' AND _status='impressao') OR (s.status='impressao' AND _status='acabamento') OR (s.status IN ('arte','impressao','acabamento') AND _status='conferencia')) THEN RAISE EXCEPTION 'Etapa de destino inválida.'; END IF;
   UPDATE public.servicos SET status=_status, quantidade_impressa=CASE WHEN _status IN ('impressao','acabamento','conferencia') THEN quantidade ELSE quantidade_impressa END WHERE id=s.id;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,observacao) VALUES(s.id,auth.uid(),'Avanço: ' || s.status || ' → ' || _status,motivo);
 ELSE RAISE EXCEPTION 'Ação de impressão inválida.';
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.acao_impressor(uuid,text,timestamptz,integer,text,public.servico_status) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.acao_impressor(uuid,text,timestamptz,integer,text,public.servico_status) TO authenticated;

CREATE OR REPLACE FUNCTION public.excluir_pedido(_servico uuid, _os_inteira boolean DEFAULT false, _quantidade_esperada integer DEFAULT 1)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.servicos%ROWTYPE; ids uuid[]; total integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.usuario_ativo(auth.uid()) OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Somente administradores ativos podem excluir pedidos.'; END IF;
 SELECT * INTO s FROM public.servicos WHERE id=_servico;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado ou já excluído.'; END IF;
 PERFORM id FROM public.servicos WHERE id=s.id OR (_os_inteira AND s.numero_os IS NOT NULL AND numero_os=s.numero_os) ORDER BY id FOR UPDATE;
 SELECT array_agg(id ORDER BY id) INTO ids FROM public.servicos WHERE id=s.id OR (_os_inteira AND s.numero_os IS NOT NULL AND numero_os=s.numero_os);
 IF coalesce(cardinality(ids),0) IS DISTINCT FROM _quantidade_esperada THEN RAISE EXCEPTION 'A OS mudou desde a confirmação. Atualize a lista e confira todos os itens antes de excluir.'; END IF;
 DELETE FROM public.servicos WHERE id=ANY(ids);
 GET DIAGNOSTICS total=ROW_COUNT;
 RETURN total;
END; $$;
REVOKE ALL ON FUNCTION public.excluir_pedido(uuid,boolean,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.excluir_pedido(uuid,boolean,integer) TO authenticated;