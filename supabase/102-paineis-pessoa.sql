-- 102 · Painéis que cada pessoa arruma do seu jeito (pedido da Juliana, 18/12/2026: "o painel tem que ser customizável; cada
-- pessoa pode escolher as coisas que coloca lá no seu painel, tanto no painel de vendas quanto no painel das sócias").
-- Uma linha por pessoa e por painel: quais blocos aparecem, em que ordem e em qual coluna. Cada um lê e muda só o seu.
-- Sem esta tabela as telas guardam o arranjo só no navegador (localStorage) e continuam funcionando.

create table if not exists public.paineis_pessoa (
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  painel text not null check (painel in ('consultor', 'socias')),
  arranjo jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (perfil_id, painel)
);

alter table public.paineis_pessoa enable row level security;

drop policy if exists proprio_ler on public.paineis_pessoa;
create policy proprio_ler on public.paineis_pessoa for select to authenticated using (perfil_id = auth.uid());
drop policy if exists proprio_criar on public.paineis_pessoa;
create policy proprio_criar on public.paineis_pessoa for insert to authenticated with check (perfil_id = auth.uid());
drop policy if exists proprio_mudar on public.paineis_pessoa;
create policy proprio_mudar on public.paineis_pessoa for update to authenticated using (perfil_id = auth.uid()) with check (perfil_id = auth.uid());
drop policy if exists proprio_apagar on public.paineis_pessoa;
create policy proprio_apagar on public.paineis_pessoa for delete to authenticated using (perfil_id = auth.uid());

grant select, insert, update, delete on public.paineis_pessoa to authenticated;
