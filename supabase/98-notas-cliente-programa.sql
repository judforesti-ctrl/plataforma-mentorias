-- 98 · Pedidos da Viviane pelo WhatsApp (17/12/2026, repassados pela Juliana: "faça tudo que a Vivi está pedindo no módulo
-- financeiro da plataforma"). Pode rodar de novo sem problema.
--  1) Nota fiscal ligada ao cliente atendido e ao programa: "na emissão da NF precisamos já alocar para qual programa aquela NF se
--     refere. Exemplo: NF do Instituto Cresol que se refere ao Ativa Idade de 3 cooperativas distintas: precisamos enxergar no
--     relatório qual a cooperativa (mesmo que não tenha sido ela quem pagou) e qual o programa".
--  2) DRE por competência: "fevereiro o faturamento foi zero, o valor de impostos tem que ser zero". Cada guia de imposto pode dizer
--     de que mês de faturamento ela é (ou que é parcelamento de imposto antigo).

-- ---------- 1) programa no plano e na linha ----------
alter table public.fin_planos add column if not exists programa_nome text;
comment on column public.fin_planos.programa_nome is
  'Programa para os relatórios (Ativa Idade, Potencializa Elas, Mentoria individual...). Vale para todas as linhas do plano.';
alter table public.fin_receber add column if not exists programa_nome text;
comment on column public.fin_receber.programa_nome is
  'Programa desta linha, quando é diferente do programa do plano (ou na linha avulsa, sem plano).';

-- ---------- 1) alocação das notas fiscais importadas ----------
-- Uma nota pode ser dividida entre clientes atendidos e programas (a nota do Instituto Cresol que paga o Ativa Idade de 3
-- cooperativas). Sem alocação, vale a linha do Financeiro com o mesmo número; sem ela, quem recebeu a nota (o tomador).
create table if not exists public.nota_alocacoes (
  id uuid primary key default gen_random_uuid(),
  nota_id uuid not null references public.notas_fiscais(id) on delete cascade,
  empresa_id uuid references public.empresas(id) on delete set null,
  programa_nome text,
  valor numeric(14,2) not null check (valor >= 0),
  origem text not null default 'manual' check (origem in ('manual', 'descricao')),
  conferir text,
  observacao text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
comment on table public.nota_alocacoes is
  'Cliente atendido e programa de cada nota fiscal importada (uma nota pode ter várias partes). origem descricao = feita pela leitura da descrição da nota; conferir = pergunta para a equipe.';
create index if not exists nota_alocacoes_nota on public.nota_alocacoes (nota_id);
alter table public.nota_alocacoes enable row level security;
drop policy if exists nota_alocacoes_admin on public.nota_alocacoes;
create policy nota_alocacoes_admin on public.nota_alocacoes for all to authenticated using (eh_admin()) with check (eh_admin());

-- nota cancelada (fica guardada, mas não é faturamento)
alter table public.notas_fiscais add column if not exists cancelada_em date;
alter table public.notas_fiscais add column if not exists cancelada_motivo text;

-- ---------- 2) competência das guias de imposto ----------
alter table public.fin_despesas add column if not exists competencia_imposto text;
alter table public.fin_despesas drop constraint if exists fin_despesas_competencia_imposto_check;
alter table public.fin_despesas add constraint fin_despesas_competencia_imposto_check
  check (competencia_imposto is null or competencia_imposto ~ '^\d{4}-(0[1-9]|1[0-2])$' or competencia_imposto in ('parcelamento', 'outro'));
comment on column public.fin_despesas.competencia_imposto is
  'Só para impostos: AAAA-MM = mês do faturamento a que a guia se refere (DRE por competência); parcelamento = parcelamento de imposto antigo (fora do imposto do mês); outro = multa, taxa ou outra coisa. Vazio = o mês anterior ao pagamento.';
