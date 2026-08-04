WITH c AS (
  INSERT INTO public.clientes (nome, empresa, telefone, cidade) VALUES
    ('Marcos Andrade','Supermercado Bom Preço','(47) 99812-4410','Jaraguá do Sul'),
    ('Fernanda Lima','Auto Center Lima','(47) 99745-2201','Joinville'),
    ('Rogério Kunz','Padaria Trigo Dourado','(47) 98811-7723','Guaramirim'),
    ('Aline Beckert','Studio Beckert','(47) 99123-8890','Blumenau')
  RETURNING id, nome
), m AS (
  INSERT INTO public.maquinas (nome, descricao) VALUES
    ('Roland XR-640','Impressora solvente 1,60m'),
    ('Mimaki JV300','Impressora eco-solvente 1,30m'),
    ('Router CNC 1325','Corte de ACM e PVC')
  RETURNING id, nome
), o AS (
  INSERT INTO public.operadores (nome, telefone) VALUES
    ('Jonas Dumke','(47) 99900-1010'),
    ('Patrícia Souza','(47) 99900-2020'),
    ('Éverton Rocha','(47) 99900-3030')
  RETURNING id, nome
)
INSERT INTO public.servicos (cliente_id, previsao_entrega, data_entrega, material, largura, altura, quantidade, maquina_id, operador_id, status, valor, observacao, data_entrada)
SELECT cl.id, v.previsao, v.entrega, v.material, v.largura, v.altura, v.qtd, mq.id, op.id, v.status, v.valor, v.obs, v.entrada
FROM (VALUES
  ('Marcos Andrade','Roland XR-640','Jonas Dumke', CURRENT_DATE + 2, NULL::date, 'lona'::public.material_tipo, 3.00, 1.00, 2, 'entrada'::public.servico_status, 420.00, 'Fachada promocional - acabamento com bastão', CURRENT_DATE),
  ('Fernanda Lima','Mimaki JV300','Patrícia Souza', CURRENT_DATE + 1, NULL, 'adesivo'::public.material_tipo, 1.20, 0.80, 4, 'arte'::public.servico_status, 260.00, 'Aguardando aprovação da arte', CURRENT_DATE),
  ('Rogério Kunz','Roland XR-640','Éverton Rocha', CURRENT_DATE + 3, NULL, 'banner'::public.material_tipo, 2.00, 1.00, 1, 'impressao'::public.servico_status, 180.00, NULL, CURRENT_DATE),
  ('Aline Beckert','Router CNC 1325','Jonas Dumke', CURRENT_DATE + 5, NULL, 'acm'::public.material_tipo, 2.50, 1.20, 1, 'acabamento'::public.servico_status, 1450.00, 'Letra caixa em ACM preto', CURRENT_DATE),
  ('Marcos Andrade','Mimaki JV300','Patrícia Souza', CURRENT_DATE, NULL, 'pvc'::public.material_tipo, 0.60, 0.40, 10, 'conferencia'::public.servico_status, 350.00, 'Placas de sinalização interna', CURRENT_DATE),
  ('Fernanda Lima','Roland XR-640','Éverton Rocha', CURRENT_DATE - 1, CURRENT_DATE - 1, 'lona'::public.material_tipo, 4.00, 2.00, 1, 'entregue'::public.servico_status, 640.00, NULL, CURRENT_DATE - 2),
  ('Rogério Kunz','Mimaki JV300','Jonas Dumke', CURRENT_DATE - 3, CURRENT_DATE - 3, 'papel'::public.material_tipo, 0.30, 0.45, 50, 'entregue'::public.servico_status, 275.00, 'Cartazes de ofertas', CURRENT_DATE - 4),
  ('Aline Beckert','Roland XR-640','Patrícia Souza', CURRENT_DATE - 6, CURRENT_DATE - 5, 'adesivo'::public.material_tipo, 1.50, 1.50, 3, 'entregue'::public.servico_status, 520.00, NULL, CURRENT_DATE - 8)
) AS v(cliente, maquina, operador, previsao, entrega, material, largura, altura, qtd, status, valor, obs, entrada)
JOIN c cl ON cl.nome = v.cliente
JOIN m mq ON mq.nome = v.maquina
JOIN o op ON op.nome = v.operador;