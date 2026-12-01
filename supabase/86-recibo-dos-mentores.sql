-- 86 · Recibo para o mentor que não emite nota fiscal (pedido da Cintia, 01/12/2026: "alguns mentores não emitem nota, eu faço
-- recibo, alguns não possuem CNPJ; depois que eu marcar como pago na plataforma, ter a opção de emitir recibo com os dados da
-- pessoa para ela assinar").
-- O recibo fica guardado no próprio pagamento do mês (fin_pagamentos.recibo), com o número, os dados de quem recebeu e de quem
-- pagou e, quando voltar assinado, o arquivo (pasta privada "financeiro", recibos-mentores/<mês>/...).
-- A tabela já é só da administração (script 54); o mentor não lê esta coluna (meu_extrato_mentor devolve só linhas, total,
-- situação e pago_em).
-- Pode rodar de novo sem problema.

alter table public.fin_pagamentos add column if not exists recibo jsonb;
comment on column public.fin_pagamentos.recibo is
  'Recibo do pagamento (desde 01/12/2026): {numero "2026/001", emitido_em, emitido_por, nome, documento, pagador {chave, nome, cnpj}, '
  'descricao, forma_pagamento, cidade, data, detalhe, total, assinado {caminho, arquivo, enviado_em, enviado_por}}.';
