-- 107 · Propostas antigas da planilha (pedido da Juliana, 19/12/2026: "traga as propostas todas; as de clientes que já estão na
-- plataforma, coloque nos históricos; as de empresas que não estão, crie um cadastro e gere uma lista para a gente flegar fechou,
-- não fechou e o motivo, assim vamos poder gerar um relatório de conversão bem melhor").
-- Uma linha por proposta da aba "Pipeline de propostas 2025" da planilha "Controle de NF e recebimentos". A carga (com contatos)
-- é feita pelo Claude fora do git; aqui fica só a tabela.
-- empresa_id vazio = cliente a conferir (sugestao_id é o palpite); interacao_id = a proposta já está no histórico do cliente;
-- repetida_de = parece o mesmo arquivo de outra linha (a tela pergunta); resultado = o que a equipe marcou na tela
-- Comercial › Vendas › Relatórios › "Propostas de 2025" (fechou / não fechou / ainda em conversa / já estava na plataforma /
-- repetida). Fechou, não fechou e em conversa criam a oportunidade (criou_oportunidade = true) que entra no relatório de conversão.
-- Só a administração. Pode rodar de novo sem estragar nada.

create table if not exists public.propostas_planilha (
  id uuid primary key default gen_random_uuid(),
  origem text not null default 'Pipeline de propostas 2025',
  linha int not null,
  enviada_em date,
  data_aproximada boolean not null default false,
  cliente_texto text not null,
  contato text,
  publico text,
  servico text,
  valor numeric,
  status_planilha text,
  sugestao_id uuid references public.empresas(id) on delete set null,
  sugestao_motivo text,
  empresa_id uuid references public.empresas(id) on delete set null,
  interacao_id uuid references public.interacoes(id) on delete set null,
  repetida_de uuid references public.propostas_planilha(id) on delete set null,
  resultado text check (resultado in ('fechou', 'nao_fechou', 'em_conversa', 'ja_esta', 'repetida')),
  decidido_em date,
  motivo_perda text,
  motivo_texto text,
  oportunidade_id uuid references public.oportunidades(id) on delete set null,
  criou_oportunidade boolean not null default false,
  revisado_por uuid references public.perfis(id) on delete set null,
  revisado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (origem, linha)
);
comment on table public.propostas_planilha is 'Propostas antigas da planilha de controle (script 107): ligação ao cliente e o que aconteceu com cada uma.';

alter table public.propostas_planilha enable row level security;
drop policy if exists propostas_planilha_admin on public.propostas_planilha;
create policy propostas_planilha_admin on public.propostas_planilha for all using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.propostas_planilha to authenticated;
