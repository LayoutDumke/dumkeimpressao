ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS quantidade_impressa integer NOT NULL DEFAULT 0;
ALTER TABLE public.servico_baixas ADD COLUMN IF NOT EXISTS quantidade integer;