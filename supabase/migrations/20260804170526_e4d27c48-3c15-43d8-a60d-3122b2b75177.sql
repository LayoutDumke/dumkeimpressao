CREATE POLICY "artes_select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'artes');
CREATE POLICY "artes_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'artes');
CREATE POLICY "artes_update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'artes') WITH CHECK (bucket_id = 'artes');
CREATE POLICY "artes_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'artes' AND public.has_role(auth.uid(),'admin'));