-- 103 · Passar um cliente para outra pessoa do time (pedido da Juliana, 18/12/2026: "quero poder assinalar um contato comercial
-- meu para outra pessoa do time; aí entra direto na agenda da outra pessoa também e só sai da minha quando a outra pessoa aceita o
-- cliente na carteira; quero isso para todos do time").
--
-- Como funciona:
--  * Quem pede escolhe uma ou várias oportunidades (o cliente inteiro: as outras conversas abertas do mesmo cliente com o mesmo
--    responsável vão junto) e a pessoa que vai receber. Nasce um repasse "pendente" por oportunidade (todas do mesmo pedido com o
--    mesmo "lote") e a oportunidade ganha repasse_para: a partir daí ela aparece no Meu dia e na agenda das DUAS pessoas.
--  * Só quem recebe aceita ou recusa. Aceitou: vira a responsável (e quem faz o próximo contato, se era de quem passou), as
--    conversas abertas do WhatsApp/Instagram do cliente que eram de quem passou também vão para ela, e sai da lista de quem passou.
--    Recusou: continua com quem tinha. Quem pediu (ou quem tinha o cliente) pode cancelar enquanto está pendente.
--  * Tudo fica no histórico da oportunidade (interações do tipo "sistema").
-- Só a administração (as sócias e a Cintia) vê Vendas; quem pode receber cliente = perfil ativo da administração.
-- Rodar de novo não estraga nada.

create table if not exists public.repasses (
  id uuid primary key default gen_random_uuid(),
  lote uuid not null default gen_random_uuid(),                       -- o mesmo pedido (várias oportunidades de uma vez)
  oportunidade_id uuid not null references public.oportunidades(id) on delete cascade,
  empresa_id uuid references public.empresas(id) on delete cascade,
  de_id uuid references public.perfis(id) on delete set null,          -- quem era a responsável na hora do pedido (vazio = sem responsável)
  para_id uuid not null references public.perfis(id) on delete cascade,
  pedido_por uuid references public.perfis(id) on delete set null default auth.uid(),
  recado text,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'aceito', 'recusado', 'cancelado')),
  resposta text,
  criado_em timestamptz not null default now(),
  respondido_em timestamptz,
  respondido_por uuid references public.perfis(id) on delete set null,
  avisado_em timestamptz,                                              -- e-mail para quem recebe
  visto_em timestamptz                                                 -- quem pediu já viu a resposta
);
create unique index if not exists repasses_um_pendente on public.repasses (oportunidade_id) where situacao = 'pendente';
create index if not exists repasses_para_pendente on public.repasses (para_id) where situacao = 'pendente';
create index if not exists repasses_lote on public.repasses (lote);

alter table public.oportunidades add column if not exists repasse_para uuid references public.perfis(id) on delete set null;

alter table public.repasses enable row level security;
drop policy if exists repasses_admin_ler on public.repasses;
create policy repasses_admin_ler on public.repasses for select to authenticated using (public.eh_admin());
-- criar, responder e cancelar só pelas funções abaixo (para a oportunidade e o histórico mudarem juntos)
grant select on public.repasses to authenticated;

-- quem pode receber cliente na carteira
create or replace function public.pode_receber_clientes(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = p_perfil and ativo and papel = 'admin');
$$;

create or replace function public.primeiro_nome_de(p_perfil uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(split_part((select nome from perfis where id = p_perfil), ' ', 1), 'alguém');
$$;

-- Pede o repasse. p_cliente_inteiro: as outras oportunidades abertas do mesmo cliente com o mesmo responsável vão junto.
-- Devolve { lote, criados, ja_pendentes, ja_eram }.
create or replace function public.pedir_repasse(p_oportunidades uuid[], p_para uuid, p_recado text default null, p_cliente_inteiro boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_lote uuid := gen_random_uuid();
  v_eu uuid := auth.uid();
  v_criados int := 0; v_pendentes int := 0; v_ja int := 0;
  v_recado text := nullif(btrim(coalesce(p_recado, '')), '');
  o record;
begin
  if not eh_admin() then raise exception 'Só a administração passa clientes.'; end if;
  if p_para is null or not pode_receber_clientes(p_para) then raise exception 'Escolha uma pessoa do time comercial para receber.'; end if;
  if p_para = v_eu then raise exception 'Você não pode passar um cliente para você mesma. Para pegar um cliente, use Editar na oportunidade.'; end if;
  if coalesce(array_length(p_oportunidades, 1), 0) = 0 then raise exception 'Escolha pelo menos um cliente.'; end if;
  if length(coalesce(v_recado, '')) > 1000 then v_recado := left(v_recado, 1000); end if;

  for o in
    with escolhidas as (select * from oportunidades where id = any(p_oportunidades)),
    juntas as (
      select * from escolhidas
      union
      select x.* from oportunidades x join escolhidas e on e.empresa_id = x.empresa_id
       where p_cliente_inteiro and x.etapa not in ('fechado', 'perdido')
         and x.responsavel_id is not distinct from e.responsavel_id
    )
    select j.*, e.nome as empresa_nome from juntas j left join empresas e on e.id = j.empresa_id
  loop
    if o.responsavel_id = p_para then v_ja := v_ja + 1; continue; end if;
    if exists (select 1 from repasses where oportunidade_id = o.id and situacao = 'pendente') then v_pendentes := v_pendentes + 1; continue; end if;
    insert into repasses (lote, oportunidade_id, empresa_id, de_id, para_id, pedido_por, recado)
      values (v_lote, o.id, o.empresa_id, o.responsavel_id, p_para, v_eu, v_recado);
    update oportunidades set repasse_para = p_para where id = o.id;
    insert into interacoes (oportunidade_id, tipo, texto, por)
      values (o.id, 'sistema', '🔁 ' || primeiro_nome_de(v_eu) || ' passou este cliente para ' || primeiro_nome_de(p_para)
        || ' (esperando ' || primeiro_nome_de(p_para) || ' aceitar).' || coalesce(E'\nRecado: ' || v_recado, ''), v_eu);
    v_criados := v_criados + 1;
  end loop;
  return jsonb_build_object('lote', v_lote, 'criados', v_criados, 'ja_pendentes', v_pendentes, 'ja_eram', v_ja);
end $$;

-- Quem recebeu aceita ou recusa (um ou vários). Devolve quantos foram respondidos.
create or replace function public.responder_repasse(p_ids uuid[], p_aceitar boolean, p_resposta text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_eu uuid := auth.uid();
  v_n int := 0;
  v_resposta text := left(nullif(btrim(coalesce(p_resposta, '')), ''), 1000);
  r record;
begin
  if not eh_admin() then raise exception 'Só a administração responde repasses.'; end if;
  for r in select * from repasses where id = any(p_ids) and situacao = 'pendente' for update loop
    if r.para_id <> v_eu then raise exception 'Só % pode aceitar ou recusar este cliente.', primeiro_nome_de(r.para_id); end if;
    update repasses set situacao = case when p_aceitar then 'aceito' else 'recusado' end, resposta = v_resposta,
      respondido_em = now(), respondido_por = v_eu where id = r.id;
    if p_aceitar then
      update oportunidades set responsavel_id = r.para_id, repasse_para = null,
        proximo_contato_por = case when proximo_contato_por is null or proximo_contato_por = r.de_id or proximo_contato_por = r.pedido_por
                                   then r.para_id else proximo_contato_por end
       where id = r.oportunidade_id;
      -- as conversas abertas do cliente (WhatsApp, Instagram, Messenger) que eram de quem passou vão junto
      if r.empresa_id is not null and to_regclass('public.conversas') is not null then
        execute 'update conversas set responsavel_id = $1 where empresa_id = $2 and situacao = ''aberta'' and (responsavel_id is null or responsavel_id = $3)'
          using r.para_id, r.empresa_id, r.de_id;
      end if;
      insert into interacoes (oportunidade_id, tipo, texto, por)
        values (r.oportunidade_id, 'sistema', '✓ ' || primeiro_nome_de(v_eu) || ' aceitou o cliente na carteira'
          || case when r.de_id is not null then ' (veio de ' || primeiro_nome_de(r.de_id) || ').' else '.' end || coalesce(E'\n' || v_resposta, ''), v_eu);
    else
      update oportunidades set repasse_para = null where id = r.oportunidade_id and repasse_para = r.para_id;
      insert into interacoes (oportunidade_id, tipo, texto, por)
        values (r.oportunidade_id, 'sistema', '✕ ' || primeiro_nome_de(v_eu) || ' não aceitou o repasse; o cliente continua '
          || case when r.de_id is null then 'sem responsável' else 'com ' || primeiro_nome_de(r.de_id) end || '.' || coalesce(E'\nMotivo: ' || v_resposta, ''), v_eu);
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Quem pediu (ou quem tinha o cliente) desiste enquanto ninguém respondeu.
create or replace function public.cancelar_repasse(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); v_n int := 0; r record;
begin
  if not eh_admin() then raise exception 'Só a administração mexe nos repasses.'; end if;
  for r in select * from repasses where id = any(p_ids) and situacao = 'pendente' for update loop
    if v_eu is distinct from r.pedido_por and v_eu is distinct from r.de_id then
      raise exception 'Só quem pediu o repasse pode desistir dele.';
    end if;
    update repasses set situacao = 'cancelado', respondido_em = now(), respondido_por = v_eu, visto_em = now() where id = r.id;
    update oportunidades set repasse_para = null where id = r.oportunidade_id and repasse_para = r.para_id;
    insert into interacoes (oportunidade_id, tipo, texto, por)
      values (r.oportunidade_id, 'sistema', '↩ ' || primeiro_nome_de(v_eu) || ' desistiu de passar este cliente para ' || primeiro_nome_de(r.para_id) || '.', v_eu);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Quem pediu marca que já viu a resposta (some do Meu dia).
create or replace function public.repasse_visto(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not eh_admin() then raise exception 'Só a administração mexe nos repasses.'; end if;
  update repasses set visto_em = now() where id = any(p_ids) and situacao in ('aceito', 'recusado') and visto_em is null
    and (pedido_por = auth.uid() or de_id = auth.uid());
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.pode_receber_clientes(uuid) from public, anon;
revoke all on function public.primeiro_nome_de(uuid) from public, anon;
revoke all on function public.pedir_repasse(uuid[], uuid, text, boolean) from public, anon;
revoke all on function public.responder_repasse(uuid[], boolean, text) from public, anon;
revoke all on function public.cancelar_repasse(uuid[]) from public, anon;
revoke all on function public.repasse_visto(uuid[]) from public, anon;
grant execute on function public.pedir_repasse(uuid[], uuid, text, boolean) to authenticated;
grant execute on function public.responder_repasse(uuid[], boolean, text) to authenticated;
grant execute on function public.cancelar_repasse(uuid[]) to authenticated;
grant execute on function public.repasse_visto(uuid[]) to authenticated;
