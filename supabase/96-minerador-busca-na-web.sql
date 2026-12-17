-- 96 · Minerador de mentores: botão "Buscar na web" (pedido da Juliana, 17/12/2026).
-- Cada busca vira uma linha em mentores_buscas (o pedido, a situação e o resultado, com o custo de verdade).
-- A função /api/minerar-mentores (segundo plano) pesquisa na web com a IA e grava os achados em mentores_candidatos,
-- marcados com busca_id. Só a administração lê e escreve (RLS), como o resto do minerador.
-- Pode rodar de novo sem estragar nada.

create table if not exists public.mentores_buscas (
  id uuid primary key default gen_random_uuid(),
  pedido jsonb not null default '{}'::jsonb,          -- {area, especialidade, cidade, uf, universidade, genero, quantos, extra}
  status text not null default 'processando' check (status in ('processando', 'pronto', 'erro')),
  erro text,
  resultado jsonb,                                     -- {novos, repetidos, nomes, buscas, custo_usd, resumo}
  criado_por uuid default auth.uid() references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  terminado_em timestamptz
);

alter table public.mentores_buscas enable row level security;
drop policy if exists mentores_buscas_admin on public.mentores_buscas;
create policy mentores_buscas_admin on public.mentores_buscas
  for all using (public.eh_admin()) with check (public.eh_admin());
create index if not exists mentores_buscas_criado_em on public.mentores_buscas (criado_em desc);

alter table public.mentores_candidatos add column if not exists busca_id uuid references public.mentores_buscas(id) on delete set null;
create index if not exists mentores_candidatos_busca on public.mentores_candidatos (busca_id);
