-- 109 · Dinamiquei grátis para quem ensina adultos (19/12/2026, pedido da Juliana)
-- Educadores de fora da Mentorei criam conta com e-mail e senha na página do presente do Dinamiquei e montam as
-- próprias aulas. Plano grátis: 2 aulas ao vivo por mês, até 30 pessoas em cada. A IA "Deixar do jeito Mentorei"
-- e os materiais por e-mail ficam trancados (plano completo).
-- A conta NÃO usa o login da plataforma (Supabase Auth): quem é de fora nunca recebe um login que enxergue algo da
-- Mentorei. Tudo passa pela função /api/dinamiquei da plataforma, com a chave secreta (as tabelas não têm política:
-- ninguém de fora lê direto).
-- Uma aula "conta" quando está acontecendo (depois do 1º slide ou atividade) com 3 pessoas ou mais na sala; ensaiar
-- com até 2 pessoas não conta. Cada dia conta uma vez por aula. Os meses são os de Brasília.
-- Pode rodar de novo.

create extension if not exists pgcrypto with schema extensions;

-- ---------- Educadores ----------
create table if not exists public.dinamiquei_educadores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  email text not null,
  whatsapp text,
  atuacao text,
  area text,
  onde text,
  turma text,
  quer_conteudos boolean not null default false,
  consentiu_em timestamptz,
  aceitou_termos_em timestamptz not null default now(),
  senha_hash text not null,
  senha_trocada_em timestamptz,
  plano text not null default 'gratis' check (plano in ('gratis', 'completo')),
  limite_aulas integer not null default 2 check (limite_aulas between 0 and 1000),
  limite_pessoas integer not null default 30 check (limite_pessoas between 1 and 5000),
  limite_salvas integer not null default 10 check (limite_salvas between 1 and 500),
  origem text,
  utm jsonb,
  tentativas integer not null default 0,
  bloqueado_ate timestamptz,
  ativo boolean not null default true,
  interesse_em timestamptz,
  interesse_vezes integer not null default 0,
  interesse_onde text[] not null default '{}',
  interesse_avisado_em timestamptz,
  criado_em timestamptz not null default now(),
  ultimo_acesso_em timestamptz,
  observacao text
);
create unique index if not exists dinamiquei_educadores_email on public.dinamiquei_educadores (lower(email));
alter table public.dinamiquei_educadores enable row level security;

-- tokens de entrada (sessão do navegador) e de troca de senha; guardamos só o sha256
create table if not exists public.dinamiquei_tokens (
  hash text primary key,
  educador_id uuid not null references public.dinamiquei_educadores(id) on delete cascade,
  tipo text not null check (tipo in ('sessao', 'senha')),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  usado_em timestamptz
);
create index if not exists dinamiquei_tokens_educador on public.dinamiquei_tokens (educador_id);
alter table public.dinamiquei_tokens enable row level security;

-- aulas que contaram (uma por aula por dia)
create table if not exists public.dinamiquei_usos (
  id bigint generated always as identity primary key,
  educador_id uuid not null references public.dinamiquei_educadores(id) on delete cascade,
  sessao_id uuid references public.aovivo_sessoes(id) on delete set null,
  titulo text,
  dia date not null,
  mes text not null,
  pessoas integer not null default 0,
  criado_em timestamptz not null default now()
);
create unique index if not exists dinamiquei_usos_sessao_dia on public.dinamiquei_usos (sessao_id, dia) where sessao_id is not null;
create index if not exists dinamiquei_usos_mes on public.dinamiquei_usos (educador_id, mes);
alter table public.dinamiquei_usos enable row level security;

alter table public.aovivo_sessoes add column if not exists educador_id uuid references public.dinamiquei_educadores(id) on delete cascade;
create index if not exists aovivo_sessoes_educador on public.aovivo_sessoes (educador_id) where educador_id is not null;

-- ---------- Datas de Brasília ----------
create or replace function public.dinamiquei_mes(p timestamptz default now()) returns text
language sql stable set search_path = '' as $$ select to_char(p at time zone 'America/Sao_Paulo', 'YYYY-MM') $$;

create or replace function public.dinamiquei_hoje() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- pessoas na sala agora (visto nos últimos 30 min pelo celular)
create or replace function public.dinamiquei_presentes(p_sessao uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.aovivo_participantes
   where sessao_id = p_sessao and coalesce(visto_em, criado_em) > now() - interval '30 minutes'
$$;

-- ---------- Créditos do mês ----------
create or replace function public.dinamiquei_creditos(p_educador uuid, p_sessao uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e public.dinamiquei_educadores; v_mes text := public.dinamiquei_mes(); v_usadas integer; v_hoje boolean := false;
begin
  select * into e from public.dinamiquei_educadores where id = p_educador;
  if not found then return null; end if;
  select count(*) into v_usadas from public.dinamiquei_usos where educador_id = e.id and mes = v_mes;
  if p_sessao is not null then
    v_hoje := exists (select 1 from public.dinamiquei_usos where sessao_id = p_sessao and dia = public.dinamiquei_hoje());
  end if;
  return jsonb_build_object(
    'plano', e.plano,
    'usadas', v_usadas,
    'limite', case when e.plano = 'gratis' then e.limite_aulas end,
    'limite_pessoas', case when e.plano = 'gratis' then e.limite_pessoas end,
    'limite_salvas', case when e.plano = 'gratis' then e.limite_salvas end,
    'mes', v_mes,
    'renova_em', (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month')::date,
    'contou_hoje', v_hoje,
    'esgotado', e.plano = 'gratis' and v_usadas >= e.limite_aulas and not v_hoje,
    'ensaio_pessoas', 2);
end $$;

-- ---------- Controle da aula (gatilho em aovivo_sessoes) ----------
create or replace function public.dinamiquei_controle_aula() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e public.dinamiquei_educadores; v_dia date; v_n integer; v_usadas integer;
begin
  if new.educador_id is null or new.comecou_em is null then return new; end if;
  -- voltar ao QR code ou encerrar não conta
  if new.fase in ('lobby', 'encerrada') and old.comecou_em is not null then return new; end if;
  -- só quando muda o que está na tela
  if old.comecou_em is not null and new.atividade is not distinct from old.atividade and new.fase is not distinct from old.fase then return new; end if;
  select * into e from public.dinamiquei_educadores where id = new.educador_id;
  if not found or e.plano <> 'gratis' then return new; end if;
  v_dia := public.dinamiquei_hoje();
  if exists (select 1 from public.dinamiquei_usos where sessao_id = new.id and dia = v_dia) then return new; end if;
  v_n := public.dinamiquei_presentes(new.id);
  if v_n < 3 then return new; end if;   -- ensaio: até 2 pessoas não conta
  select count(*) into v_usadas from public.dinamiquei_usos where educador_id = e.id and mes = public.dinamiquei_mes();
  if v_usadas >= e.limite_aulas then
    raise exception 'Você já usou as % aulas ao vivo grátis deste mês. Elas voltam no dia 1º do mês que vem; até lá dá para ensaiar com até 2 pessoas.', e.limite_aulas
      using hint = 'dinamiquei_limite';
  end if;
  insert into public.dinamiquei_usos (educador_id, sessao_id, titulo, dia, mes, pessoas)
    values (e.id, new.id, new.titulo, v_dia, public.dinamiquei_mes(), v_n) on conflict do nothing;
  return new;
end $$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'dinamiquei_aula' and tgrelid = 'public.aovivo_sessoes'::regclass) then
    create trigger dinamiquei_aula before update on public.aovivo_sessoes
      for each row execute function public.dinamiquei_controle_aula();
  end if;
end $$;

-- ---------- Controle de quem entra (gatilhos em aovivo_participantes) ----------
create or replace function public.dinamiquei_controle_entrada() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.aovivo_sessoes; e public.dinamiquei_educadores; v_tot integer; v_usadas integer;
begin
  select * into s from public.aovivo_sessoes where id = new.sessao_id;
  if not found or s.educador_id is null then return new; end if;
  select * into e from public.dinamiquei_educadores where id = s.educador_id;
  if not found or e.plano <> 'gratis' then return new; end if;
  perform 1 from public.aovivo_sessoes where id = s.id for update;   -- uma entrada por vez nesta aula
  select count(*) into v_tot from public.aovivo_participantes where sessao_id = s.id;
  if v_tot >= e.limite_pessoas then
    raise exception 'A aula está cheia: chegou a % pessoas, o limite do plano grátis do Dinamiquei. Avise quem está conduzindo a aula.', e.limite_pessoas
      using hint = 'dinamiquei_cheia';
  end if;
  -- aulas do mês já usadas: a sala aceita só o ensaio (2 pessoas), a não ser que a aula de hoje já tenha contado
  if not exists (select 1 from public.dinamiquei_usos where sessao_id = s.id and dia = public.dinamiquei_hoje()) then
    select count(*) into v_usadas from public.dinamiquei_usos where educador_id = e.id and mes = public.dinamiquei_mes();
    if v_usadas >= e.limite_aulas and public.dinamiquei_presentes(s.id) >= 2 then
      raise exception 'Esta aula não pode receber mais pessoas agora: as aulas grátis deste mês de quem conduz já foram usadas. Avise quem está conduzindo a aula.'
        using hint = 'dinamiquei_limite';
    end if;
  end if;
  return new;
end $$;

-- depois de entrar: com a aula acontecendo e 3 pessoas ou mais, a aula de hoje conta (sem esperar o próximo slide)
create or replace function public.dinamiquei_contar_entrada() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.aovivo_sessoes; e public.dinamiquei_educadores; v_n integer; v_usadas integer;
begin
  select * into s from public.aovivo_sessoes where id = new.sessao_id;
  if not found or s.educador_id is null or s.comecou_em is null or s.fase in ('lobby', 'encerrada') then return null; end if;
  select * into e from public.dinamiquei_educadores where id = s.educador_id;
  if not found or e.plano <> 'gratis' then return null; end if;
  if exists (select 1 from public.dinamiquei_usos where sessao_id = s.id and dia = public.dinamiquei_hoje()) then return null; end if;
  v_n := public.dinamiquei_presentes(s.id);
  if v_n < 3 then return null; end if;
  select count(*) into v_usadas from public.dinamiquei_usos where educador_id = e.id and mes = public.dinamiquei_mes();
  if v_usadas < e.limite_aulas then
    insert into public.dinamiquei_usos (educador_id, sessao_id, titulo, dia, mes, pessoas)
      values (e.id, s.id, s.titulo, public.dinamiquei_hoje(), public.dinamiquei_mes(), v_n) on conflict do nothing;
  end if;
  return null;
end $$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'dinamiquei_entrada' and tgrelid = 'public.aovivo_participantes'::regclass) then
    create trigger dinamiquei_entrada before insert on public.aovivo_participantes
      for each row execute function public.dinamiquei_controle_entrada();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'dinamiquei_entrou' and tgrelid = 'public.aovivo_participantes'::regclass) then
    create trigger dinamiquei_entrou after insert on public.aovivo_participantes
      for each row execute function public.dinamiquei_contar_entrada();
  end if;
end $$;

-- ---------- O que as telas do Ao Vivo leem: o plano da aula ----------
create or replace function public.aovivo_publico(p_sessao uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'id', s.id, 'codigo', s.codigo, 'titulo', s.titulo,
    'modo_equipes', s.modo_equipes, 'equipes', to_jsonb(s.equipes),
    'fase', s.fase, 'atividade', s.atividade, 'extra', s.extra, 'versao', s.versao,
    'tela_preta', s.tela_preta, 'comecou_em', s.comecou_em,
    'avaliacao', case when s.avaliacao_link = '-' then null
                      else coalesce(nullif(s.avaliacao_link, ''),
                        case when s.modulo_id is not null then 'https://plataforma.mentorei.com.br/avaliar.html?m=' || s.modulo_id::text end) end,
    'modulo', s.modulo_id is not null,
    'inicio', (select m.data_hora from public.modulos m where m.id = s.modulo_id),
    'duracao_min', (select m.duracao_min from public.modulos m where m.id = s.modulo_id),
    'turma', (select t.nome from public.modulos m join public.turmas t on t.id = m.turma_id where m.id = s.modulo_id),
    'empresa', coalesce((select e.nome from public.modulos m join public.turmas t on t.id = m.turma_id join public.empresas e on e.id = t.empresa_id where m.id = s.modulo_id),
                          (select e.nome from public.empresas e where e.id = s.empresa_id)),
    'capa', (select a.config->>'imagem' from public.aovivo_atividades a
              where a.sessao_id = s.id and not a.arquivada and a.tipo = 'slide'
                and exists (select 1 from public.aovivo_atividades e where e.sessao_id = s.id and not e.arquivada and e.tipo = 'entrada' and e.ordem > a.ordem)
              order by a.ordem, a.criado_em limit 1),
    'entrada_ordem', (select min(a.ordem) from public.aovivo_atividades a
              where a.sessao_id = s.id and not a.arquivada and a.tipo = 'entrada'),
    -- Dinamiquei grátis (script 109): aula de educador de fora da Mentorei
    'plano', (select d.plano from public.dinamiquei_educadores d where d.id = s.educador_id),
    'limite_pessoas', (select d.limite_pessoas from public.dinamiquei_educadores d where d.id = s.educador_id and d.plano = 'gratis'))
  from public.aovivo_sessoes s where s.id = p_sessao;
$function$;

create or replace function public.aovivo_painel(p_sessao uuid, p_chave text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_pub jsonb; v_ativ jsonb; v_part jsonb; v_atual uuid; v_resp jsonb; v_sala text; v_sala_mod text; v_mod uuid; v_perc timestamptz; v_edu uuid;
begin
  perform public.aovivo_checa_chave(p_sessao, p_chave);
  v_pub := public.aovivo_publico(p_sessao);
  v_atual := (v_pub->'atividade'->>'id')::uuid;

  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'ordem', a.ordem, 'tipo', a.tipo, 'pergunta', a.pergunta,
           'opcoes', a.opcoes, 'correta', a.correta, 'tempo', a.tempo, 'config', a.config, 'notas', a.notas,
           'encerrada', a.encerrada_em is not null,
           'respostas', case when a.tipo = 'slide' then 0 else (select count(distinct r.participante_id) from public.aovivo_respostas r where r.atividade_id = a.id) end)
           order by a.ordem, a.criado_em), '[]'::jsonb)
  into v_ativ from public.aovivo_atividades a where a.sessao_id = p_sessao and not a.arquivada;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'equipe', p.equipe,
           'pontos', p.pontos, 'sequencia', p.sequencia, 'sorteado', p.sorteado) order by p.pontos desc, p.criado_em), '[]'::jsonb)
  into v_part from public.aovivo_participantes p where p.sessao_id = p_sessao;

  if v_atual is not null then
    select coalesce(jsonb_agg(distinct r.participante_id), '[]'::jsonb) into v_resp
      from public.aovivo_respostas r where r.atividade_id = v_atual;
  end if;

  select s.sala_link, case when m.link ~ '^https?://\S+$' then m.link end, s.modulo_id, m.percepcoes_em, s.educador_id
    into v_sala, v_sala_mod, v_mod, v_perc, v_edu
    from public.aovivo_sessoes s left join public.modulos m on m.id = s.modulo_id where s.id = p_sessao;

  return v_pub || jsonb_build_object(
    'atividades', v_ativ,
    'participantes', v_part,
    'responderam', coalesce(v_resp, '[]'::jsonb),
    'ao_vivo', case when v_atual is not null and (v_pub->'atividade'->>'tipo') <> 'slide' then public.aovivo_resultado(v_atual) end,
    'ranking', public.aovivo_ranking_dados(p_sessao),
    'sala', case when v_sala = '-' then null else coalesce(v_sala, v_sala_mod) end,
    'sala_escolhida', v_sala,
    'sala_modulo', v_sala_mod,
    -- para o lembrete das percepções no fim da aula e o botão "← Plataforma"
    'modulo_id', v_mod,
    'percepcoes_em', v_perc,
    -- Dinamiquei grátis (script 109): aulas do mês e o limite de pessoas
    'creditos', case when v_edu is not null then public.dinamiquei_creditos(v_edu, p_sessao) end,
    'presentes', case when v_edu is not null then public.dinamiquei_presentes(p_sessao) end,
    'agora', now());
end $function$;

-- IA trancada no plano grátis (o servidor também confere)
create or replace function public.aovivo_pedir_sugestao(p_sessao uuid, p_chave text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_id uuid;
begin
  perform public.aovivo_checa_chave(p_sessao, p_chave);
  if exists (select 1 from public.aovivo_sessoes s join public.dinamiquei_educadores d on d.id = s.educador_id
              where s.id = p_sessao and d.plano <> 'completo') then
    raise exception 'A IA que monta as atividades sozinha é do plano completo do Dinamiquei.' using hint = 'dinamiquei_completo';
  end if;
  if (select count(*) from public.aovivo_sugestoes where sessao_id = p_sessao and criado_em > now() - interval '1 hour') >= 12 then
    raise exception 'Muitos pedidos à IA nesta aula na última hora. Espere um pouco.';
  end if;
  insert into public.aovivo_sugestoes (sessao_id) values (p_sessao) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $function$;

-- materiais por e-mail: só nas aulas da Mentorei (o aluno da aula de outra pessoa não entra nos e-mails da Mentorei)
create or replace function public.aovivo_pedir_email(p_sessao uuid, p_participante uuid, p_token uuid, p_email text, p_conteudos boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v text := lower(btrim(coalesce(p_email, ''))); v_fase text; p public.aovivo_participantes;
begin
  if exists (select 1 from public.aovivo_sessoes where id = p_sessao and educador_id is not null) then
    raise exception 'Nesta aula os materiais não vão por e-mail. Peça a quem conduz a aula.';
  end if;
  if v !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(v) > 160 then raise exception 'Confira o e-mail.'; end if;
  select * into p from public.aovivo_participantes where id = p_participante and token = p_token and sessao_id = p_sessao for update;
  if not found then raise exception 'Você saiu da sala. Entre de novo.'; end if;
  if p.turma_aluno_id is not null then raise exception 'Você entrou pela plataforma: os materiais da aula já ficam na sua área.'; end if;
  -- depois de enviado, dá para corrigir o e-mail só duas vezes (para ninguém usar a aula para mandar e-mail a qualquer um)
  if p.email_enviado_em is not null and p.email is distinct from v then
    if p.email_trocas >= 2 then raise exception 'Você já trocou o e-mail duas vezes. Peça ajuda a quem conduz a aula.'; end if;
    update public.aovivo_participantes set email_trocas = email_trocas + 1, email_enviado_em = null where id = p.id;
  end if;
  update public.aovivo_participantes set email = v, quer_conteudos = coalesce(p_conteudos, false), email_pedido_em = now() where id = p.id;
  select fase into v_fase from public.aovivo_sessoes where id = p_sessao;
  return jsonb_build_object('ok', true, 'encerrada', v_fase = 'encerrada');
end $function$;

-- Gestão › Aulas ao vivo: só as aulas da Mentorei (as dos educadores ficam na aba "Dinamiquei grátis")
create or replace function public.aovivo_gestao_lista()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
begin
  if not public.eh_admin() then raise exception 'Só a administração vê todas as aulas ao vivo.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(z.x order by z.quando desc) from (
    select coalesce(s.comecou_em, s.criado_em) as quando, jsonb_build_object(
      'id', s.id, 'codigo', s.codigo, 'titulo', s.titulo, 'fase', s.fase,
      'criado_em', s.criado_em, 'comecou_em', s.comecou_em, 'atualizado_em', s.atualizado_em,
      'escondida', s.escondida_em is not null,
      'chave', (select c.chave from public.aovivo_chaves c where c.sessao_id = s.id limit 1),
      'modulo', case when m.id is not null then jsonb_build_object('id', m.id, 'numero', m.numero, 'titulo', m.titulo,
                  'data_hora', m.data_hora, 'percepcoes_em', m.percepcoes_em) end,
      'turma', case when t.id is not null then jsonb_build_object('id', t.id, 'nome', t.nome) end,
      'empresa', case when e.id is not null then jsonb_build_object('id', e.id, 'nome', e.nome) end,
      'mentores', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) order by p.nome)
          from public.modulo_mentores mm join public.perfis p on p.id = mm.mentor_id where mm.modulo_id = m.id), '[]'::jsonb),
      'criado_por', (select jsonb_build_object('id', p.id, 'nome', p.nome) from public.perfis p where p.id = s.criado_por),
      'participantes', (select count(*) from public.aovivo_participantes pa where pa.sessao_id = s.id),
      'atividades', (select count(*) from public.aovivo_atividades a where a.sessao_id = s.id and not a.arquivada and a.tipo not in ('slide', 'entrada')),
      'slides', (select count(*) from public.aovivo_atividades a where a.sessao_id = s.id and not a.arquivada and a.tipo = 'slide'),
      'respostas', (select count(*) from public.aovivo_respostas r where r.sessao_id = s.id)) as x
    from public.aovivo_sessoes s
    left join public.modulos m on m.id = s.modulo_id
    left join public.turmas t on t.id = m.turma_id
    left join public.empresas e on e.id = coalesce(t.empresa_id, s.empresa_id)
    where s.educador_id is null) z), '[]'::jsonb);
end $function$;

-- ---------- Minhas aulas (só o servidor chama, com o educador já conferido pelo token) ----------
create or replace function public.dinamiquei_minhas_aulas(p_educador uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'creditos', public.dinamiquei_creditos(p_educador),
    'aulas', coalesce((select jsonb_agg(x.j order by x.quando desc) from (
      select coalesce(s.atualizado_em, s.criado_em) quando, jsonb_build_object(
        'id', s.id, 'codigo', s.codigo, 'titulo', s.titulo, 'fase', s.fase,
        'criado_em', s.criado_em, 'comecou_em', s.comecou_em, 'atualizado_em', s.atualizado_em,
        'chave', (select c.chave from public.aovivo_chaves c where c.sessao_id = s.id limit 1),
        'slides', (select count(*) from public.aovivo_atividades a where a.sessao_id = s.id and not a.arquivada and a.tipo = 'slide'),
        'atividades', (select count(*) from public.aovivo_atividades a where a.sessao_id = s.id and not a.arquivada and a.tipo not in ('slide', 'entrada')),
        'participantes', (select count(*) from public.aovivo_participantes p where p.sessao_id = s.id),
        'vezes', (select count(*) from public.dinamiquei_usos u where u.sessao_id = s.id),
        'ultima_vez', (select max(u.dia) from public.dinamiquei_usos u where u.sessao_id = s.id)) j
      from public.aovivo_sessoes s where s.educador_id = p_educador) x), '[]'::jsonb),
    'historico', coalesce((select jsonb_agg(jsonb_build_object('dia', u.dia, 'titulo', u.titulo, 'pessoas', u.pessoas) order by u.dia desc, u.id desc)
      from (select * from public.dinamiquei_usos where educador_id = p_educador order by dia desc, id desc limit 24) u), '[]'::jsonb))
$$;

-- aula nova (ou a de exemplo, com 4 atividades prontas)
create or replace function public.dinamiquei_nova_aula(p_educador uuid, p_titulo text, p_exemplo boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.dinamiquei_educadores; r jsonb; v_id uuid; v_n integer;
begin
  select * into e from public.dinamiquei_educadores where id = p_educador and ativo;
  if not found then raise exception 'Conta não encontrada.'; end if;
  select count(*) into v_n from public.aovivo_sessoes where educador_id = e.id;
  if e.plano = 'gratis' and v_n >= e.limite_salvas then
    raise exception 'O plano grátis guarda até % aulas. Apague uma que não usa mais para criar outra.', e.limite_salvas using hint = 'dinamiquei_salvas';
  end if;
  r := public.aovivo_criar_sessao(coalesce(nullif(btrim(p_titulo), ''), 'Minha aula'), false, '{}');
  v_id := (r->>'id')::uuid;
  update public.aovivo_sessoes set educador_id = e.id, avaliacao_link = '-' where id = v_id;
  if p_exemplo then
    insert into public.aovivo_atividades (sessao_id, ordem, tipo, pergunta, opcoes, correta, tempo, config) values
      (v_id, 1, 'nuvem', 'Em uma palavra: como você está chegando hoje?', '[]', null, 0, '{"max_respostas": 2}'),
      (v_id, 2, 'quiz', 'Como a turma entra numa aula do Dinamiquei?',
        '["Pelo QR code ou digitando o código", "Baixando um aplicativo", "Criando uma conta com senha", "Por um link no e-mail"]', 0, 20, '{}'),
      (v_id, 3, 'votacao', 'Qual destas você quer usar primeiro nas suas aulas?',
        '["Nuvem de palavras", "Quiz com ranking", "Exercício em grupo com cronômetro", "Mural de ideias"]', null, 0, '{}'),
      (v_id, 4, 'escala', 'De 0 a 10, quanto a sua turma costuma participar hoje?', '[]', null, 0,
        '{"min": 0, "max": 10, "rotulo_min": "Quase nada", "rotulo_max": "Muito"}');
  end if;
  return r;
end $$;

create or replace function public.dinamiquei_duplicar(p_educador uuid, p_sessao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.dinamiquei_educadores; s public.aovivo_sessoes; v_chave text; r jsonb; v_n integer;
begin
  select * into e from public.dinamiquei_educadores where id = p_educador and ativo;
  if not found then raise exception 'Conta não encontrada.'; end if;
  select * into s from public.aovivo_sessoes where id = p_sessao and educador_id = e.id;
  if not found then raise exception 'Aula não encontrada.'; end if;
  select count(*) into v_n from public.aovivo_sessoes where educador_id = e.id;
  if e.plano = 'gratis' and v_n >= e.limite_salvas then
    raise exception 'O plano grátis guarda até % aulas. Apague uma que não usa mais para fazer a cópia.', e.limite_salvas using hint = 'dinamiquei_salvas';
  end if;
  select chave into v_chave from public.aovivo_chaves where sessao_id = s.id limit 1;
  r := public.aovivo_duplicar(s.id, v_chave, left(s.titulo, 70) || ' (cópia)');
  update public.aovivo_sessoes set educador_id = e.id, avaliacao_link = s.avaliacao_link, sala_link = s.sala_link where id = (r->>'id')::uuid;
  return r;
end $$;

-- antes de apagar a aula (o servidor apaga a linha depois): confere a dona e diz se a pasta de slides pode ir junto
-- (uma cópia da aula usa as mesmas imagens)
create or replace function public.dinamiquei_apagar_aula(p_educador uuid, p_sessao uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_usada boolean;
begin
  if not exists (select 1 from public.aovivo_sessoes where id = p_sessao and educador_id = p_educador) then
    raise exception 'Aula não encontrada.';
  end if;
  v_usada := exists (select 1 from public.aovivo_atividades a
                      where a.sessao_id <> p_sessao and a.config::text like '%aovivo-slides/' || p_sessao::text || '/%');
  return jsonb_build_object('ok', true, 'apagar_pasta', not v_usada, 'pasta', p_sessao::text);
end $$;

-- ---------- Uso do banco (para o aviso de quando precisar do plano pago do Supabase) ----------
create or replace function public.uso_do_banco() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_pico integer;
begin
  if auth.role() <> 'service_role' and not public.eh_admin() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  -- maior número de celulares na mesma hora nas últimas 24 h (cada participante, da entrada à última vez visto)
  select coalesce(max(n), 0) into v_pico from (
    select sum(d) over (order by t, d desc) n from (
      select criado_em t, 1 d from public.aovivo_participantes where coalesce(visto_em, criado_em) > now() - interval '1 day'
      union all
      select coalesce(visto_em, criado_em) + interval '1 minute', -1 from public.aovivo_participantes where coalesce(visto_em, criado_em) > now() - interval '1 day'
    ) ev) z;
  return jsonb_build_object(
    'banco_bytes', pg_database_size(current_database()),
    'arquivos_bytes', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o),
    'por_pasta', (select coalesce(jsonb_object_agg(b.bucket_id, b.bytes), '{}'::jsonb) from (
       select o.bucket_id, sum((o.metadata->>'size')::bigint) bytes from storage.objects o group by 1) b),
    'pico_24h', v_pico,
    'educadores', (select count(*) from public.dinamiquei_educadores),
    'educadores_24h', (select count(*) from public.dinamiquei_educadores where criado_em > now() - interval '1 day'),
    'aulas_gratis_mes', (select count(*) from public.dinamiquei_usos where mes = public.dinamiquei_mes()),
    'em', now());
end $$;

-- ---------- Gestão na plataforma (só administração) ----------
create or replace function public.dinamiquei_gestao() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só a administração vê os educadores do Dinamiquei.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'educadores', coalesce((select jsonb_agg(jsonb_build_object(
        'id', d.id, 'nome', d.nome, 'email', d.email, 'whatsapp', d.whatsapp, 'atuacao', d.atuacao, 'area', d.area,
        'onde', d.onde, 'turma', d.turma, 'quer_conteudos', d.quer_conteudos, 'plano', d.plano,
        'limite_aulas', d.limite_aulas, 'limite_pessoas', d.limite_pessoas, 'ativo', d.ativo,
        'criado_em', d.criado_em, 'ultimo_acesso_em', d.ultimo_acesso_em,
        'interesse_em', d.interesse_em, 'interesse_vezes', d.interesse_vezes, 'interesse_onde', to_jsonb(d.interesse_onde),
        'origem', d.origem, 'utm', d.utm,
        'aulas_salvas', (select count(*) from public.aovivo_sessoes s where s.educador_id = d.id),
        'aulas_dadas', (select count(*) from public.dinamiquei_usos u where u.educador_id = d.id),
        'aulas_mes', (select count(*) from public.dinamiquei_usos u where u.educador_id = d.id and u.mes = public.dinamiquei_mes()),
        'pessoas', (select count(*) from public.aovivo_participantes p join public.aovivo_sessoes s on s.id = p.sessao_id where s.educador_id = d.id),
        'ultima_aula', (select max(u.dia) from public.dinamiquei_usos u where u.educador_id = d.id)
      ) order by d.criado_em desc) from public.dinamiquei_educadores d), '[]'::jsonb),
    'uso', public.uso_do_banco());
end $$;

create or replace function public.dinamiquei_mudar_plano(p_educador uuid, p_plano text, p_limite_aulas integer default null,
  p_limite_pessoas integer default null, p_ativo boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb;
begin
  if not public.eh_admin() then raise exception 'Só a administração muda o plano.' using errcode = '42501'; end if;
  if p_plano not in ('gratis', 'completo') then raise exception 'Plano inválido.'; end if;
  select jsonb_build_object('plano', plano, 'limite_aulas', limite_aulas, 'limite_pessoas', limite_pessoas, 'ativo', ativo)
    into v_antes from public.dinamiquei_educadores where id = p_educador;
  if v_antes is null then raise exception 'Educador não encontrado.'; end if;
  update public.dinamiquei_educadores set plano = p_plano,
    limite_aulas = coalesce(p_limite_aulas, limite_aulas), limite_pessoas = coalesce(p_limite_pessoas, limite_pessoas),
    ativo = coalesce(p_ativo, ativo)
   where id = p_educador;
  insert into public.historico (perfil_id, acao, tabela, registro_id, antes, depois)
    values (auth.uid(), 'mudar_plano', 'dinamiquei_educadores', p_educador::text, v_antes,
            jsonb_build_object('plano', p_plano, 'limite_aulas', p_limite_aulas, 'limite_pessoas', p_limite_pessoas, 'ativo', p_ativo));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Quem chama o quê ----------
revoke all on function public.dinamiquei_creditos(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dinamiquei_presentes(uuid) from public, anon, authenticated;
revoke all on function public.dinamiquei_minhas_aulas(uuid) from public, anon, authenticated;
revoke all on function public.dinamiquei_nova_aula(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.dinamiquei_duplicar(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dinamiquei_apagar_aula(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dinamiquei_controle_aula() from public, anon, authenticated;
revoke all on function public.dinamiquei_controle_entrada() from public, anon, authenticated;
revoke all on function public.dinamiquei_contar_entrada() from public, anon, authenticated;
revoke all on function public.uso_do_banco() from public, anon;
revoke all on function public.dinamiquei_gestao() from public, anon;
revoke all on function public.dinamiquei_mudar_plano(uuid, text, integer, integer, boolean) from public, anon;
grant execute on function public.dinamiquei_creditos(uuid, uuid), public.dinamiquei_presentes(uuid), public.dinamiquei_minhas_aulas(uuid),
  public.dinamiquei_nova_aula(uuid, text, boolean), public.dinamiquei_duplicar(uuid, uuid), public.dinamiquei_apagar_aula(uuid, uuid),
  public.uso_do_banco() to service_role;
grant execute on function public.uso_do_banco(), public.dinamiquei_gestao(), public.dinamiquei_mudar_plano(uuid, text, integer, integer, boolean) to authenticated;

-- quem recebe o aviso de "quero o plano completo" (vazio = Juliana pelo e-mail do cadastro)
insert into public.configuracoes (chave, valor)
  values ('dinamiquei', jsonb_build_object('avisar', coalesce((select jsonb_agg(p.id) from public.perfis p where lower(p.email) = 'judforesti@gmail.com'), '[]'::jsonb)))
  on conflict (chave) do nothing;

-- ---------- Funil dos educadores (criado PARADO: a Juliana revisa em Vendas › Funis de e-mail e liga) ----------
-- Só entra quem marcou no cadastro que quer receber conteúdos e convites da Mentorei.
insert into public.funis (id, nome, descricao, publico, ativo, arquivado, dias_semana, hora_inicio, hora_fim, regra_passagem, regra_limpeza)
values ('5d1f0c3e-9a2b-4c7d-8e61-d1a9e0b2c419', 'Educadores · Dinamiquei grátis',
  'Professores, consultores, mentores e treinadores que criaram conta no Dinamiquei grátis e pediram conteúdos. Dicas de uso, aula de adulto com conversa e o convite para a Formação de Mentores.',
  'clientes', false, false, '{2,3,4}', 9, 12, '{}', '{}')
on conflict (id) do nothing;

insert into public.funil_emails (funil_id, ordem, dias_depois, assunto, preheader, formato, corpo, ativo)
select '5d1f0c3e-9a2b-4c7d-8e61-d1a9e0b2c419', x.ordem, x.dias, x.assunto, x.pre, 'texto', x.corpo, true
from (values
 (1, 1, 'Três jeitos de usar o Dinamiquei na sua próxima aula', 'Começo, meio e fim: uma interação em cada parte.',
  E'Olá, {nome}!\n\nUma aula com conversa não precisa de muita coisa. Três interações bem colocadas já mudam o clima da sala:\n\n- **No começo, uma nuvem de palavras.** "Em uma palavra: como você está chegando hoje?" Em 1 minuto todo mundo já falou alguma coisa.\n- **No meio, um quiz curto.** Duas ou três perguntas sobre o que acabou de ser explicado. O ranking acorda até quem estava quieto.\n- **No fim, uma escala de 0 a 10.** "Quanto disso você vai usar amanhã?" Você sai da aula sabendo o que pegou.\n\nA aula de exemplo da sua conta já tem esse desenho. É só trocar as perguntas pelas suas.\n\n[Abrir Minhas aulas](https://mentorei-aovivo.netlify.app/minhas-aulas.html)\n\nUm abraço,\nEquipe Mentorei'),
 (2, 3, 'Adulto aprende quando fala', 'O silêncio da sala online tem jeito.',
  E'Olá, {nome}!\n\nQuem ensina adultos conhece a cena: a pergunta cai na sala, as câmeras estão fechadas e ninguém responde. Não é falta de interesse. Na maioria das vezes, é falta de um jeito fácil e seguro de participar.\n\nPor isso o Dinamiquei funciona pelo celular: cada pessoa responde do seu jeito, ao mesmo tempo, e a resposta aparece na tela sem expor ninguém. A conversa começa pelo que a turma pensou, e não pelo que você falou.\n\nUma dica para a próxima aula: depois de mostrar uma nuvem ou uma votação, pergunte "o que chamou a sua atenção aqui?". O resultado vira o assunto.\n\nUm abraço,\nEquipe Mentorei'),
 (3, 4, 'Exercício em grupo on-line sem ninguém se perder', 'Instruções e cronômetro no celular de cada um.',
  E'Olá, {nome}!\n\nNo exercício em grupo on-line, o problema costuma ser o mesmo: os grupos vão para as salas e alguém volta perguntando o que era para fazer.\n\nNo Dinamiquei, a atividade "Exercício em grupo" leva para o celular de cada pessoa o passo a passo, o tempo e o que o grupo precisa trazer de volta. O cronômetro corre no celular de todos e, quando acaba, aparece o aviso para voltar à sala principal. O grupo ainda manda a resposta por ali, e você mostra tudo na tela.\n\nExperimente com um exercício de 10 minutos: três passos curtos e uma pergunta para trazer de volta.\n\n[Montar a minha aula](https://mentorei-aovivo.netlify.app/minhas-aulas.html)\n\nUm abraço,\nEquipe Mentorei'),
 (4, 7, 'Você ensina o que sabe. Já pensou em mentorar?', 'O que a sua experiência pode virar.',
  E'Olá, {nome}!\n\nQuem usa o Dinamiquei já faz o mais difícil: transforma o que sabe em conversa com outras pessoas.\n\nNa Mentorei, acreditamos que a experiência compartilhada é a maneira mais rápida de desenvolver pessoas. É por isso que temos a **Formação de Mentores**: para ensinar quem é especialista a criar e conduzir a própria mentoria, com método, ferramentas e o selo Mentorei.\n\nSe isso faz sentido para você agora ou mais para a frente, dá uma olhada:\n\n[Conhecer a Formação de Mentores](https://sejamentor.mentorei.com.br/)\n\nUm abraço,\nEquipe Mentorei'),
 (5, 7, 'E se a sua aula se montasse sozinha?', 'A IA que lê os seus slides e sugere as interações.',
  E'Olá, {nome}!\n\nVocê já deve ter visto, no Dinamiquei, o botão "Deixar do jeito Mentorei". No plano completo, a IA lê o texto e as anotações dos seus slides e sugere as interações na medida certa, já com as perguntas e as instruções prontas. Você só marca o que quer usar.\n\nO plano completo também tira o limite de aulas e de pessoas, manda os materiais por e-mail para a turma e põe a sua marca nas telas.\n\nSe você quer saber quando ele abrir, é só responder este e-mail com um "quero". A gente avisa você primeiro.\n\nUm abraço,\nEquipe Mentorei')
) as x(ordem, dias, assunto, pre, corpo)
where not exists (select 1 from public.funil_emails e where e.funil_id = '5d1f0c3e-9a2b-4c7d-8e61-d1a9e0b2c419');

update public.configuracoes set valor = valor || jsonb_build_object('funil', '5d1f0c3e-9a2b-4c7d-8e61-d1a9e0b2c419')
 where chave = 'dinamiquei' and not (valor ? 'funil');
