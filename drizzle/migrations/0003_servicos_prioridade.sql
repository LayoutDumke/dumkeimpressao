ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS prioridade text NOT NULL DEFAULT 'normal';
ALTER TABLE public.servicos ADD CONSTRAINT servicos_prioridade_check CHECK (prioridade IN ('normal', 'urgente', 'critico')) NOT VALID;
COMMENT ON COLUMN public.servicos.prioridade IS 'Prioridade de produção: normal (verde), urgente (amarelo), critico (vermelho).';