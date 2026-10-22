CREATE TABLE public.placar_coca (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  quantidade int NOT NULL DEFAULT 0,
  visivel boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.placar_coca TO authenticated;
GRANT ALL ON public.placar_coca TO service_role;
ALTER TABLE public.placar_coca ENABLE ROW LEVEL SECURITY;
CREATE POLICY "placar leitura" ON public.placar_coca FOR SELECT TO authenticated
  USING (visivel OR lower(auth.jwt()->>'email') = 'elsondion@gmail.com');
CREATE POLICY "placar edicao" ON public.placar_coca FOR UPDATE TO authenticated
  USING (lower(auth.jwt()->>'email') = 'elsondion@gmail.com')
  WITH CHECK (lower(auth.jwt()->>'email') = 'elsondion@gmail.com');
INSERT INTO public.placar_coca (id) VALUES (1) ON CONFLICT DO NOTHING;