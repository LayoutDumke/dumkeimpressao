CREATE OR REPLACE FUNCTION public.desvincular_os(_servico_id uuid)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _nova bigint;
BEGIN
  IF auth.uid() IS NULL OR NOT public.pode_editar(auth.uid()) THEN
    RAISE EXCEPTION 'Sem permissão para alterar a OS';
  END IF;
  _nova := nextval('public.servicos_os_seq');
  UPDATE public.servicos SET numero_os = _nova WHERE id = _servico_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  RETURN _nova;
END $$;
REVOKE EXECUTE ON FUNCTION public.desvincular_os(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.desvincular_os(uuid) TO authenticated, service_role;