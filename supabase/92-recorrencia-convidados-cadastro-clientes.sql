-- 92 · Pedidos da Viviane e da Cintia pelo WhatsApp (16/12/2026, repassados pela Juliana: "tudo que minhas sócias e a Cintia
-- estão pedindo na plataforma, faça tudo"). Pode rodar de novo sem problema.
--  1) Reunião que se repete (Cintia: "colocar reunião recorrente quando criar uma reunião na agenda").
--  2) E-mails de convidados de fora guardados (Cintia: "ir salvando os e-mails de fornecedores que convidamos nos invites").
--  3) Segmento de mercado do cliente (Viviane: relatório de faturamento por segmento).
--  4) Cadastro completo do cliente, preenchido pela equipe ou pelo próprio cliente por um link (Viviane: "formulário de
--     cadastro do cliente para preenchermos ou para solicitarmos o preenchimento por parte do cliente").

-- ---------- 1) reunião recorrente ----------
-- {freq: 'semanal'|'quinzenal'|'mensal_semana'|'mensal_dia'|'dias_uteis', ate: 'AAAA-MM-DD'|null, vezes: N|null}
-- vazio = acontece uma vez. "dia" continua sendo a PRIMEIRA vez; as outras a tela calcula (agenda-regras.js) e o convite do
-- Google leva a regra (RRULE), então o Google mostra cada repetição na agenda de cada convidado.
alter table public.agenda_reunioes add column if not exists recorrencia jsonb;
comment on column public.agenda_reunioes.recorrencia is
  'Repetição da reunião: {freq, ate, vezes}. Vazio = uma vez só. dia = a primeira vez.';

-- ---------- 2) convidados de fora já usados ----------
create table if not exists public.convidados_salvos (
  email text primary key check (email = lower(email)),
  nome text,
  organizacao text,
  vezes integer not null default 1,
  ultimo_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
comment on table public.convidados_salvos is
  'E-mails de fora (clientes, fornecedores) que já foram convidados para reuniões: aparecem como sugestão ao marcar a próxima.';
alter table public.convidados_salvos enable row level security;
drop policy if exists convidados_ler on public.convidados_salvos;
create policy convidados_ler on public.convidados_salvos for select to authenticated using (eh_equipe());
drop policy if exists convidados_admin on public.convidados_salvos;
create policy convidados_admin on public.convidados_salvos for all to authenticated using (eh_admin()) with check (eh_admin());

-- o que já foi usado nas reuniões e nas atividades do checklist entra na lista (menos os e-mails da própria equipe)
insert into public.convidados_salvos (email, vezes, ultimo_em)
select lower(trim(e)), count(*), max(coalesce(r.atualizado_em, r.criado_em))
from public.agenda_reunioes r, unnest(coalesce(r.convidados, '{}')) e
where lower(trim(e)) ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
  and not exists (select 1 from public.perfis p where lower(p.email) = lower(trim(e)))
group by 1
on conflict (email) do nothing;

insert into public.convidados_salvos (email, nome, vezes, ultimo_em)
select lower(trim(x->>'email')), max(nullif(trim(x->>'nome'), '')), count(*), max(coalesce(a.atualizado_em, a.criado_em))
from public.atividades a, jsonb_array_elements(case when jsonb_typeof(a.externos) = 'array' then a.externos else '[]'::jsonb end) x
where lower(trim(x->>'email')) ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
  and not exists (select 1 from public.perfis p where lower(p.email) = lower(trim(x->>'email')))
group by 1
on conflict (email) do update set nome = coalesce(public.convidados_salvos.nome, excluded.nome);

-- ---------- 3) segmento de mercado ----------
alter table public.empresas add column if not exists segmento text;
comment on column public.empresas.segmento is 'Segmento de mercado (lista em public/assets/cadastro-cliente-regras.js), para os relatórios do Financeiro.';

-- ---------- 4) cadastro completo do cliente ----------
-- O que já tem coluna em empresas (razão social, CNPJ, endereço, cidade, UF, sistema, segmento...) continua lá; o resto
-- (inscrições, número de colaboradores, contatos de RH e financeiro, quem paga a nota, exigências da nota...) fica em "dados".
-- Só a administração lê (tem dado comercial: contato financeiro, prazo, retenções). O cliente responde pelo link secreto
-- (token) sem login: as funções abaixo só abrem e gravam a resposta dele em cliente_dados; nada muda no cadastro até a
-- equipe conferir e salvar.
create table if not exists public.empresa_cadastro (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  link_criado_em timestamptz,
  link_enviado_em timestamptz,
  cliente_dados jsonb,
  cliente_respondeu_em timestamptz,
  conferido_em timestamptz,
  conferido_por uuid references public.perfis(id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis(id)
);
alter table public.empresa_cadastro enable row level security;
drop policy if exists cadastro_admin on public.empresa_cadastro;
create policy cadastro_admin on public.empresa_cadastro for all to authenticated using (eh_admin()) with check (eh_admin());

-- campos que o cliente pode responder (os mesmos de CAMPOS em cadastro-cliente-regras.js)
create or replace function public.cadastro_cliente_chaves() returns text[] language sql immutable as $$
  select array['razao_social','nome_fantasia','cnpj','inscricao_municipal','inscricao_estadual','site','telefone','email',
    'cep','logradouro','numero','complemento','bairro','cidade','uf',
    'tipo','sistema','central','segmento','colaboradores','unidades','cooperados',
    'rh_nome','rh_cargo','rh_email','rh_whatsapp','fin_nome','fin_cargo','fin_email','fin_whatsapp',
    'dec_nome','dec_cargo','dec_email','dec_whatsapp',
    'quem_paga','pagador_nome','pagador_cnpj','email_nota','exigencias_nota','prazo_pagamento','retencoes','obs']::text[]
$$;

-- abre o formulário pelo link: nome do cliente e o que já se sabe (para ele só conferir e completar)
create or replace function public.cadastro_cliente_abrir(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.empresa_cadastro; e public.empresas;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into c from public.empresa_cadastro where token = p_token;
  if not found then return null; end if;
  select * into e from public.empresas where id = c.empresa_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'empresa', e.nome,
    'respondido_em', c.cliente_respondeu_em,
    'valores', jsonb_strip_nulls(jsonb_build_object('razao_social', e.razao_social, 'cnpj', e.cnpj, 'site', e.site,
      'telefone', e.telefone, 'email', e.email, 'cep', e.cep, 'cidade', e.cidade, 'uf', e.uf, 'tipo', e.tipo,
      'sistema', e.sistema, 'central', e.central, 'segmento', e.segmento))
      || coalesce(c.dados, '{}'::jsonb) || coalesce(c.cliente_dados, '{}'::jsonb));
end $$;

-- grava a resposta do cliente (só as chaves conhecidas, texto curto); a equipe confere depois
create or replace function public.cadastro_cliente_responder(p_token text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.empresa_cadastro; limpo jsonb := '{}'::jsonb; k text; v text;
begin
  if p_token is null or length(p_token) < 20 or jsonb_typeof(p_dados) <> 'object' then return jsonb_build_object('ok', false); end if;
  select * into c from public.empresa_cadastro where token = p_token;
  if not found then return jsonb_build_object('ok', false); end if;
  foreach k in array public.cadastro_cliente_chaves() loop
    v := left(trim(coalesce(p_dados->>k, '')), case when k in ('obs', 'exigencias_nota') then 2000 else 300 end);
    if v <> '' then limpo := limpo || jsonb_build_object(k, v); end if;
  end loop;
  update public.empresa_cadastro set cliente_dados = limpo, cliente_respondeu_em = now(), conferido_em = null, conferido_por = null
    where empresa_id = c.empresa_id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.cadastro_cliente_abrir(text) from public;
revoke all on function public.cadastro_cliente_responder(text, jsonb) from public;
grant execute on function public.cadastro_cliente_abrir(text) to anon, authenticated;
grant execute on function public.cadastro_cliente_responder(text, jsonb) to anon, authenticated;
