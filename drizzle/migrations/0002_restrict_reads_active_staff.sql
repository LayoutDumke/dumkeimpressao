CREATE OR REPLACE FUNCTION public.usuario_ativo(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id = r.user_id WHERE r.user_id = _uid AND p.ativo)
$$;
REVOKE EXECUTE ON FUNCTION public.usuario_ativo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_ativo(uuid) TO authenticated;

ALTER POLICY clientes_read ON public.clientes USING (public.usuario_ativo(auth.uid()));
ALTER POLICY operadores_read ON public.operadores USING (public.usuario_ativo(auth.uid()));
ALTER POLICY servicos_read ON public.servicos USING (public.usuario_ativo(auth.uid()));
ALTER POLICY comp_read ON public.estoque_compras USING (public.usuario_ativo(auth.uid()));
ALTER POLICY maquinas_read ON public.maquinas USING (public.usuario_ativo(auth.uid()));
ALTER POLICY forn_read ON public.fornecedores USING (public.usuario_ativo(auth.uid()));
ALTER POLICY profiles_select_all ON public.profiles USING (auth.uid() = id OR public.usuario_ativo(auth.uid()));
ALTER POLICY estoque_itens_read ON public.estoque_itens USING (public.usuario_ativo(auth.uid()));
ALTER POLICY baixas_read ON public.servico_baixas USING (public.usuario_ativo(auth.uid()));
ALTER POLICY estoque_mov_read ON public.estoque_movimentos USING (public.usuario_ativo(auth.uid()));
ALTER POLICY historico_read ON public.servico_historico USING (public.usuario_ativo(auth.uid()));
DROP POLICY IF EXISTS historico_insert ON public.servico_historico;

ALTER POLICY artes_select ON storage.objects USING (bucket_id = 'artes' AND public.usuario_ativo(auth.uid()));
ALTER POLICY artes_insert ON storage.objects WITH CHECK (bucket_id = 'artes' AND public.pode_editar(auth.uid()));
ALTER POLICY artes_update ON storage.objects USING (bucket_id = 'artes' AND public.pode_editar(auth.uid())) WITH CHECK (bucket_id = 'artes' AND public.pode_editar(auth.uid()));