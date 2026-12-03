DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='servicos') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.servicos; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='servico_retrabalhos') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.servico_retrabalhos; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='servico_baixas') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.servico_baixas; END IF;
END $$;