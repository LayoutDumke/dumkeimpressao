ALTER TABLE public.servicos ADD COLUMN quantidade_acabada integer NOT NULL DEFAULT 0;
ALTER TABLE public.servicos ADD COLUMN fluxo_continuo boolean NOT NULL DEFAULT false;
ALTER TABLE public.servicos ALTER COLUMN fluxo_continuo SET DEFAULT true;
ALTER TABLE public.servicos ADD CONSTRAINT acabamento_quantidade_valida CHECK (quantidade_acabada >= 0 AND quantidade_acabada <= quantidade AND (NOT fluxo_continuo OR processo='recorte' OR quantidade_acabada <= quantidade_impressa));

CREATE OR REPLACE FUNCTION public.validar_fluxo_continuo() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.quantidade_acabada IS DISTINCT FROM OLD.quantidade_acabada AND current_setting('app.acabamento_rpc',true) IS DISTINCT FROM NEW.id::text THEN
  RAISE EXCEPTION 'Registre ou corrija o acabamento pela ação de produção.';
 END IF;
 IF NEW.fluxo_continuo AND NEW.processo <> 'recorte' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('conferencia','entregue') AND (NEW.quantidade_impressa<>NEW.quantidade OR NEW.quantidade_acabada<>NEW.quantidade) THEN
  RAISE EXCEPTION 'Conclua a impressão e o acabamento de todas as peças antes de finalizar ou entregar.';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER validar_fluxo_continuo BEFORE UPDATE ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.validar_fluxo_continuo();

CREATE OR REPLACE FUNCTION public.acao_impressor(_servico uuid, _acao text, _versao timestamptz, _quantidade integer DEFAULT NULL, _motivo text DEFAULT NULL, _status public.servico_status DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.servicos%ROWTYPE; novo integer; destino public.servico_status; descricao text; motivo text := nullif(btrim(_motivo),'');
BEGIN
 IF auth.uid() IS NULL OR NOT public.pode_editar(auth.uid()) THEN RAISE EXCEPTION 'Você não tem permissão para alterar a produção.'; END IF;
 SELECT * INTO s FROM public.servicos WHERE id = _servico FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
 IF _versao IS NULL OR s.updated_at IS DISTINCT FROM _versao THEN RAISE EXCEPTION 'O pedido foi alterado por outra pessoa. Atualize a lista e tente novamente.'; END IF;
 IF s.status IN ('entregue','cancelado') THEN RAISE EXCEPTION 'Este pedido não pode ser alterado na produção.'; END IF;
 IF s.processo='recorte' AND _acao NOT IN ('mover') THEN RAISE EXCEPTION 'Este pedido é somente de recorte.'; END IF;
 IF _acao IN ('somar','corrigir') THEN
   IF _quantidade IS NULL THEN RAISE EXCEPTION 'Informe uma quantidade inteira.'; END IF;
   novo := CASE WHEN _acao='somar' THEN s.quantidade_impressa + _quantidade ELSE _quantidade END;
   IF novo < s.quantidade_acabada OR novo > s.quantidade OR (_acao='somar' AND _quantidade <= 0) OR novo = s.quantidade_impressa THEN RAISE EXCEPTION 'O total impresso deve respeitar as peças já acabadas e o total do pedido.'; END IF;
   IF _acao='corrigir' AND motivo IS NULL THEN RAISE EXCEPTION 'Informe o motivo da correção.'; END IF;
   IF _acao='somar' AND (s.pausado OR s.status NOT IN ('entrada','arte','impressao','acabamento')) THEN RAISE EXCEPTION 'Retome a impressão ou volte para produção antes de registrar novas unidades.'; END IF;
   destino := s.status;
   IF novo<s.quantidade THEN destino := 'arte';
   ELSIF s.quantidade_acabada=s.quantidade THEN destino := 'conferencia';
   ELSIF s.quantidade_acabada>0 THEN destino := 'acabamento';
   ELSIF destino IN ('entrada','arte') THEN destino := 'impressao'; END IF;
   UPDATE public.servicos SET quantidade_impressa=novo, status=destino, fluxo_continuo=true WHERE id=s.id;
   descricao := CASE WHEN _acao='somar' THEN '+' || _quantidade || ' impressos (' || novo || '/' || s.quantidade || ')' ELSE 'Correção: ' || s.quantidade_impressa || ' → ' || novo || ' impressos' END;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,quantidade,observacao) VALUES(s.id,auth.uid(),descricao,novo-s.quantidade_impressa,motivo);
 ELSIF _acao IN ('registrar_acabamento','corrigir_acabamento') THEN
   IF _quantidade IS NULL THEN RAISE EXCEPTION 'Informe a quantidade acabada.'; END IF;
   IF _acao='registrar_acabamento' AND s.status NOT IN ('arte','impressao','acabamento') THEN RAISE EXCEPTION 'Este pedido não está em produção.'; END IF;
   novo := CASE WHEN _acao='registrar_acabamento' THEN s.quantidade_acabada+_quantidade ELSE _quantidade END;
   IF novo<0 OR novo>s.quantidade_impressa OR novo>s.quantidade OR novo=s.quantidade_acabada OR (_acao='registrar_acabamento' AND _quantidade<=0) THEN RAISE EXCEPTION 'Só é possível acabar peças já impressas e ainda disponíveis.'; END IF;
   IF _acao='corrigir_acabamento' AND motivo IS NULL THEN RAISE EXCEPTION 'Informe o motivo da correção do acabamento.'; END IF;
   destino := CASE WHEN novo=s.quantidade THEN 'conferencia'::public.servico_status WHEN s.quantidade_impressa<s.quantidade THEN 'arte'::public.servico_status ELSE 'acabamento'::public.servico_status END;
   PERFORM set_config('app.acabamento_rpc',s.id::text,true);
   UPDATE public.servicos SET quantidade_acabada=novo,status=destino,fluxo_continuo=true WHERE id=s.id;
   descricao := CASE WHEN _acao='registrar_acabamento' THEN '+' || _quantidade || ' acabados (' || novo || '/' || s.quantidade || ')' ELSE 'Correção acabamento: ' || s.quantidade_acabada || ' → ' || novo END;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,quantidade,observacao) VALUES(s.id,auth.uid(),descricao,novo-s.quantidade_acabada,motivo);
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
 ELSIF _acao IN ('avancar','mover') THEN
   IF s.pausado THEN RAISE EXCEPTION 'Retome o pedido antes de avançar.'; END IF;
   IF _status IS NULL OR NOT ((s.status='entrada' AND _status='arte') OR (s.status='arte' AND _status='impressao') OR (s.status='impressao' AND _status='acabamento') OR (s.status IN ('arte','impressao','acabamento') AND _status='conferencia') OR (_acao='mover' AND s.status='conferencia' AND _status='entregue')) THEN RAISE EXCEPTION 'Etapa de destino inválida. Use as ações de impressão e acabamento.'; END IF;
   IF _status='conferencia' AND s.fluxo_continuo AND s.processo<>'recorte' AND s.quantidade_acabada<s.quantidade THEN RAISE EXCEPTION 'Registre o acabamento das peças antes de finalizar o pedido.'; END IF;
   UPDATE public.servicos SET status=_status, quantidade_impressa=CASE WHEN _status='impressao' THEN quantidade ELSE quantidade_impressa END, data_entrega=CASE WHEN _status='entregue' THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date ELSE data_entrega END WHERE id=s.id;
   INSERT INTO public.servico_baixas(servico_id,usuario_id,acao,observacao) VALUES(s.id,auth.uid(),'Avanço: ' || s.status || ' → ' || _status,motivo);
 ELSE RAISE EXCEPTION 'Ação de impressão inválida.';
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.acao_impressor(uuid,text,timestamptz,integer,text,public.servico_status) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.acao_impressor(uuid,text,timestamptz,integer,text,public.servico_status) TO authenticated;
COMMENT ON COLUMN public.servicos.fluxo_continuo IS 'Legacy orders retain their workflow until a production quantity is registered; new orders require complete printing and finishing.';