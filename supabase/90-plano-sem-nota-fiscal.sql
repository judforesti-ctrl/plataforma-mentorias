-- 90 · Turma ou mentoria COBRADA SEM NOTA FISCAL (14/12/2026, pedido da Juliana: "a Cintia precisa tirar a mentoria da Marcia
-- das pendências de emissão de nota fiscal. O serviço da Marcia foi uma permuta e não teve emissão de nota").
-- Diferente do modo 'sem' do script 88 (não tem faturamento nenhum): aqui o plano continua com as linhas (valor, datas, recebimento,
-- margem), só que nenhuma delas pede nota. Com sem_nota preenchido, a linha em aberto nunca vai para "Emitir nota", nem para os
-- avisos de CNPJ do cliente ou de "nota emitida sem o número"; chegada a data, fica em A receber esperando o recebimento.
-- Vazio = emite nota normalmente. Pode rodar de novo sem problema.

alter table public.fin_planos add column if not exists sem_nota text;
comment on column public.fin_planos.sem_nota is
  'Por que esta turma ou mentoria não tem nota fiscal (ex.: Permuta). Vazio = emite nota. As linhas continuam valendo para recebimento e margem.';
