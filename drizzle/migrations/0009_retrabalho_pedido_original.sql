CREATE TABLE public.servico_retrabalhos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), servico_id uuid NOT NULL REFERENCES public.servicos(id),
 modo text NOT NULL CHECK (modo IN ('folhas','unidades','area')), quantidade numeric NOT NULL CHECK (quantidade > 0), folhas_por_unidade integer NOT NULL DEFAULT 16 CHECK (folhas_por_unidade > 0),
 area_perdida numeric NOT NULL CHECK (area_perdida > 0), consumo_estoque numeric NOT NULL CHECK (consumo_estoque > 0),
 item_id uuid NOT NULL REFERENCES public.estoque_itens(id), maquina_id uuid REFERENCES public.maquinas(id), motivo text NOT NULL, observacao text,
 usuario_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), concluido_at timestamptz, concluido_por uuid
);
GRANT SELECT ON public.servico_retrabalhos TO authenticated;
GRANT ALL ON public.servico_retrabalhos TO service_role;
ALTER TABLE public.servico_retrabalhos ENABLE ROW LEVEL SECURITY;
CREATE POLICY retrabalho_leitura ON public.servico_retrabalhos FOR SELECT TO authenticated USING (public.usuario_ativo(auth.uid()));
CREATE INDEX retrabalho_servico ON public.servico_retrabalhos(servico_id);
CREATE OR REPLACE FUNCTION public.registrar_retrabalho(_servico uuid, _modo text, _quantidade numeric, _folhas integer, _motivo text, _maquina uuid DEFAULT NULL, _observacao text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.servicos%rowtype; it public.estoque_itens%rowtype; a numeric; c numeric; r uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.pode_editar(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão para registrar retrabalho.'; END IF;
 SELECT * INTO s FROM public.servicos WHERE id=_servico FOR UPDATE;
 IF NOT FOUND OR s.status IN ('entrada','cancelado') THEN RAISE EXCEPTION 'Libere o pedido antes de registrar retrabalho.'; END IF;
 IF _modo IS NULL OR _modo NOT IN ('folhas','unidades','area') OR _quantidade IS NULL OR _quantidade <= 0 OR _quantidade::text IN ('NaN','Infinity','-Infinity') OR _folhas IS NULL OR _folhas < 1 OR _folhas > 10000 THEN RAISE EXCEPTION 'Quantidade ou modo inválido.'; END IF;
 IF _motivo IS NULL OR _motivo NOT IN ('Falha de impressão / cabeçote','Atolamento / puxada','Problema mecânico','Cor / perfil','Acabamento / recorte','Outro') OR length(COALESCE(_observacao,''))>1000 THEN RAISE EXCEPTION 'Motivo ou observação inválido.'; END IF;
 IF _modo <> 'area' AND (_quantidade <> trunc(_quantidade) OR _quantidade > s.quantidade * CASE WHEN _modo='folhas' THEN _folhas ELSE 1 END) THEN RAISE EXCEPTION 'Quantidade ultrapassa o pedido ou não é inteira.'; END IF;
 a := CASE WHEN _modo='area' THEN _quantidade ELSE s.largura*s.altura*_quantidade/CASE WHEN _modo='folhas' THEN _folhas ELSE 1 END END;
 IF a IS NULL OR a<=0 THEN RAISE EXCEPTION 'Pedido sem medidas válidas.'; END IF;
 SELECT * INTO it FROM public.estoque_itens WHERE id=s.estoque_item_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Vincule o material de estoque ao pedido antes de registrar a perda.'; END IF;
 IF it.unidade='m²' THEN c:=a;
 ELSIF it.unidade='m' AND it.largura_rolo>0 THEN c:=a/it.largura_rolo;
 ELSIF it.unidade='rolo' AND it.largura_rolo>0 AND it.comprimento_rolo>0 THEN c:=a/(it.largura_rolo*it.comprimento_rolo);
 ELSIF it.unidade='un' AND _modo='unidades' THEN c:=_quantidade;
 ELSE RAISE EXCEPTION 'Unidade de estoque incompatível: use material em m² ou bobina com medidas cadastradas.'; END IF;
 c:=round(c*(1+it.perda_padrao/100),4);
 IF c<=0 THEN RAISE EXCEPTION 'Consumo abaixo da precisão permitida.'; END IF;
 INSERT INTO public.servico_retrabalhos(servico_id,modo,quantidade,folhas_por_unidade,area_perdida,consumo_estoque,item_id,maquina_id,motivo,observacao,usuario_id)
 VALUES(s.id,_modo,_quantidade,_folhas,a,c,it.id,COALESCE(_maquina,s.maquina_id),_motivo,NULLIF(trim(_observacao),''),auth.uid()) RETURNING id INTO r;
 INSERT INTO public.estoque_movimentos(item_id,tipo,quantidade,observacao,usuario_id,servico_id,motivo)
 VALUES(it.id,'saida',c,'Retrabalho pedido #'||s.numero_pedido||' · '||_quantidade||' '||_modo||' · perda '||round(a,3)||' m² · '||_motivo,auth.uid(),s.id,'perda');
 UPDATE public.servicos SET status='arte',data_entrega=NULL WHERE id=s.id;
 INSERT INTO public.servico_baixas(servico_id,acao,observacao,usuario_id) VALUES(s.id,'Retrabalho registrado: '||_quantidade||' '||_modo,_motivo||' · '||round(a,3)||' m²',auth.uid());
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.registrar_retrabalho(uuid,text,numeric,integer,text,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_retrabalho(uuid,text,numeric,integer,text,uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.concluir_retrabalho(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.servico_retrabalhos%rowtype; sid uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.pode_editar(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão para concluir retrabalho.'; END IF;
 SELECT servico_id INTO sid FROM public.servico_retrabalhos WHERE id=_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Retrabalho não encontrado.'; END IF;
 PERFORM id FROM public.servicos WHERE id=sid FOR UPDATE;
 SELECT * INTO r FROM public.servico_retrabalhos WHERE id=_id FOR UPDATE;
 IF r.concluido_at IS NOT NULL THEN RAISE EXCEPTION 'Retrabalho já concluído.'; END IF;
 UPDATE public.servico_retrabalhos SET concluido_at=now(),concluido_por=auth.uid() WHERE id=_id;
 IF NOT EXISTS(SELECT 1 FROM public.servico_retrabalhos WHERE servico_id=sid AND concluido_at IS NULL) THEN
 UPDATE public.servicos SET status=CASE WHEN quantidade_impressa>=quantidade OR estoque_baixado THEN 'impressao'::public.servico_status ELSE 'arte'::public.servico_status END WHERE id=sid AND status='arte';
 END IF;
 INSERT INTO public.servico_baixas(servico_id,acao,observacao,usuario_id) VALUES(sid,'Retrabalho concluído',r.quantidade||' '||r.modo||' · '||r.motivo,auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.concluir_retrabalho(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_retrabalho(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.bloquear_avanco_retrabalho() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.status IN ('impressao','acabamento','conferencia','entregue') AND EXISTS(SELECT 1 FROM public.servico_retrabalhos WHERE servico_id=NEW.id AND concluido_at IS NULL) THEN RAISE EXCEPTION 'Conclua o retrabalho pendente antes de avançar o pedido.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER a_retrabalho_pendente BEFORE UPDATE ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.bloquear_avanco_retrabalho();