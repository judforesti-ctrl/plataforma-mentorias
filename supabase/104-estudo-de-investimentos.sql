-- 104 · Estudo de novos investimentos (pedido da Juliana, 18/12/2026: "dentro da parte de gestão, uma aba que seja estudo de
-- novos investimentos, conectada com todas as informações do financeiro, para simular o impacto que um curso, uma formação ou uma
-- contratação nova podem ter nos nossos custos ao longo dos meses ou anos").
-- Cada estudo guarda o que a pessoa escreveu (custos, o que ele traz de volta, mudanças na base) em `dados`; as contas são feitas na
-- tela com os números do Financeiro de hoje (public/assets/investimentos-regras.js). Só a administração (sócias e Cintia), como o
-- Financeiro. A parte de cada sócia (pró-labore e distribuição) só aparece na tela para as sócias.
-- Pode rodar de novo sem estragar nada.

create table if not exists public.investimentos_estudos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null default 'Estudo sem nome',
  tipo text not null default 'outro',
  situacao text not null default 'estudo' check (situacao in ('estudo', 'aprovacao', 'aprovado', 'descartado')),
  area text,
  dados jsonb not null default '{}'::jsonb,
  aprovacao_id uuid references public.aprovacoes(id) on delete set null,
  criado_por uuid references public.perfis(id) on delete set null,
  criado_por_nome text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis(id) on delete set null,
  atualizado_por_nome text
);

create index if not exists investimentos_estudos_atualizado on public.investimentos_estudos (atualizado_em desc);

-- quem mexeu por último e quando (a tela não precisa mandar)
create or replace function public.investimentos_estudos_carimbo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();
  if auth.uid() is not null then
    new.atualizado_por := auth.uid();
    new.atualizado_por_nome := (select nome from perfis where id = auth.uid());
    if tg_op = 'INSERT' then
      new.criado_por := coalesce(new.criado_por, auth.uid());
      new.criado_por_nome := coalesce(new.criado_por_nome, new.atualizado_por_nome);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists investimentos_estudos_carimbo on public.investimentos_estudos;
create trigger investimentos_estudos_carimbo before insert or update on public.investimentos_estudos
  for each row execute function public.investimentos_estudos_carimbo();

alter table public.investimentos_estudos enable row level security;

drop policy if exists admin_ler on public.investimentos_estudos;
create policy admin_ler on public.investimentos_estudos for select to authenticated using (public.eh_admin());
drop policy if exists admin_criar on public.investimentos_estudos;
create policy admin_criar on public.investimentos_estudos for insert to authenticated with check (public.eh_admin());
drop policy if exists admin_mudar on public.investimentos_estudos;
create policy admin_mudar on public.investimentos_estudos for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists admin_apagar on public.investimentos_estudos;
create policy admin_apagar on public.investimentos_estudos for delete to authenticated using (public.eh_admin());

grant select, insert, update, delete on public.investimentos_estudos to authenticated;
