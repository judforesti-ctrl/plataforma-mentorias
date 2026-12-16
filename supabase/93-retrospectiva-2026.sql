-- 93 · Retrospectiva 2026 dentro da plataforma (16/12/2026, pedido da Juliana: "quero que todos os mentores, na próxima vez que
-- entrarem na plataforma, já recebam suas retrospectivas; a Cintia também, e as sócias também"). Pode rodar de novo sem problema.
-- Cada pessoa da equipe tem o endereço da retrospectiva dela (site próprio retrospectiva-mentorei.netlify.app, uma pasta por pessoa
-- com um código difícil de adivinhar). Na primeira entrada depois disso, a plataforma abre a retrospectiva em tela cheia sozinha e
-- grava visto_em; o botão "Retrospectiva 2026" no canto da tela deixa rever quando quiser.
-- Os ENDEREÇOS NÃO FICAM NESTE ARQUIVO (o repositório é público e o código de cada pasta é o que protege a página): a administração
-- grava as linhas pelo banco (insert em public.retrospectivas).

create table if not exists public.retrospectivas (
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  ano integer not null default 2026,
  url text not null check (url ~ '^https://'),
  ativo boolean not null default true,
  visto_em timestamptz,
  vezes integer not null default 0,
  ultima_vez_em timestamptz,
  criado_em timestamptz not null default now(),
  primary key (perfil_id, ano)
);
comment on table public.retrospectivas is
  'Retrospectiva do ano de cada pessoa da equipe: endereço da página, se já abriu sozinha (visto_em) e quantas vezes foi vista.';

alter table public.retrospectivas enable row level security;
drop policy if exists retrospectiva_ler on public.retrospectivas;
create policy retrospectiva_ler on public.retrospectivas for select to authenticated using (perfil_id = auth.uid() or eh_admin());
drop policy if exists retrospectiva_admin on public.retrospectivas;
create policy retrospectiva_admin on public.retrospectivas for all to authenticated using (eh_admin()) with check (eh_admin());

-- quem está usando marca a própria retrospectiva como vista (a pessoa não muda a tabela; só esta função)
create or replace function public.retrospectiva_vista(p_ano integer default 2026)
returns void language sql security definer set search_path = public as $$
  update public.retrospectivas
     set visto_em = coalesce(visto_em, now()), vezes = vezes + 1, ultima_vez_em = now()
   where perfil_id = auth.uid() and ano = p_ano and ativo;
$$;
revoke all on function public.retrospectiva_vista(integer) from public, anon;
grant execute on function public.retrospectiva_vista(integer) to authenticated;
