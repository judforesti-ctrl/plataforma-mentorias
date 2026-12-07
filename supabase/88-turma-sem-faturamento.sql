-- 88 · Turma ou mentoria SEM FATURAMENTO (07/12/2026, feedback da Cintia pela Juliana, com print do Conferir:
-- "também precisa me dar opção de não tem faturamento, porque ele me obriga a colocar plano de faturamento pra algumas turmas
-- que foram importadas e não possui").
-- O plano dessas turmas e mentorias passa a existir com modo 'sem' e o motivo em sem_motivo: sai da lista "sem plano de
-- faturamento" (Conferir, Visão geral, Turmas e mentorias) e não cria nenhuma linha a receber. Apagar esse plano ("Desfazer")
-- devolve a turma para a lista. Pode rodar de novo sem problema.

alter table public.fin_planos drop constraint if exists fin_planos_modo_check;
alter table public.fin_planos add constraint fin_planos_modo_check check (modo in ('modulo', 'parcelas', 'sem'));

alter table public.fin_planos add column if not exists sem_motivo text;
comment on column public.fin_planos.sem_motivo is
  'Só no modo ''sem'' (turma ou mentoria sem faturamento): por que não se cobra (outro contrato, já faturada fora, cortesia ou o texto da pessoa).';
