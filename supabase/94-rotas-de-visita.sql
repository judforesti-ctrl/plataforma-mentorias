-- 94 · Rotas de visita (no banco: migração 93_rotas_de_visita) (pedido da Juliana, 16/12/2026: prospecção presencial das cooperativas que ainda não são clientes;
-- "vamos descer no aeroporto de tal cidade, quais são as cooperativas num raio, e uma rota de 1, 2 ou 3 dias").
-- 1) empresas_local: onde fica a sede de cada empresa (latitude e longitude pelo CEP do endereço da Receita; sem CEP, a tela
--    usa o centro da cidade). Só a administração lê (é para vendas).
-- 2) rotas_visita: as rotas salvas (opções, o plano dia a dia e a situação de cada visita: a marcar, marcada, não deu, visitada).
-- Pode rodar de novo sem estragar nada.

create table if not exists public.empresas_local (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  precisao text not null default 'cep' check (precisao in ('endereco', 'cep', 'cidade')),
  fonte text,                       -- de onde veio o endereço (minhareceita, cnpja, cadastro)
  cep text,
  ibge text,                        -- código do município no IBGE
  situacao_receita text,            -- ATIVA, BAIXADA... (a tela tira das rotas quem não está ativa na Receita)
  atualizado_em timestamptz not null default now()
);
alter table public.empresas_local enable row level security;
drop policy if exists empresas_local_admin on public.empresas_local;
create policy empresas_local_admin on public.empresas_local for all to authenticated using (eh_admin()) with check (eh_admin());

create table if not exists public.rotas_visita (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  ida date,                         -- primeiro dia da viagem (vazio = ainda sem data)
  partida jsonb not null,           -- { tipo: 'aeroporto'|'cidade', nome, iata?, lat, lng, uf }
  termino jsonb,                    -- onde termina (vazio = não precisa voltar)
  opcoes jsonb not null default '{}'::jsonb,   -- raio, dias, horários, visita, máximo por dia, dormir, prioridade, filtros
  plano jsonb not null default '{}'::jsonb,    -- os dias com cada visita (empresa_id, horário), km e horas de carro
  paradas jsonb not null default '{}'::jsonb,  -- { <empresa_id>: { status: a_marcar|marcada|recusou|visitada, quando, obs, por, em } }
  quem_vai uuid[] not null default '{}',
  status text not null default 'planejada' check (status in ('planejada', 'feita', 'cancelada')),
  criado_por uuid references public.perfis(id) default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.rotas_visita enable row level security;
drop policy if exists rotas_visita_admin on public.rotas_visita;
create policy rotas_visita_admin on public.rotas_visita for all to authenticated using (eh_admin()) with check (eh_admin());
create index if not exists rotas_visita_criado on public.rotas_visita (criado_em desc);
