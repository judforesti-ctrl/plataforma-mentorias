-- 108 · Lançamentos (pedido da Juliana, 19/12/2026: "uma maneira de fazer a gestão do lançamento completo dentro da plataforma;
-- dentro da aba Gestão cabe Lançamentos; a primeira coisa é um painel": o site e os números dele, as artes das redes (patrocinadas
-- ou não) com os números, os reels, os vídeos, as artes e materiais de marketing, o comercial (contatos, funil, conversão de vários
-- jeitos) e, em cada parte, clicar, abrir a pasta e "inserir novo". No mesmo dia ela aceitou as partes que o Claude sugeriu:
-- placar da meta, a lista de cada sócia, linha do tempo com tarefas e alertas, entrevistas, matrícula e pagamento, objeções ouvidas,
-- dinheiro do lançamento, decisões pendentes e fechamento). Vídeos e reels ficam no Google Drive (decisão dela, 19/12): o banco da
-- plataforma está no plano grátis do Supabase, que guarda arquivos de até 50 MB e 1 GB no total (e já passou de 1 GB). Por isso
-- as artes e os materiais também vão para o Drive (pela plataforma, na pasta certa) e aqui fica só o que se escreve.
-- Só a administração (sócias e Cintia), como Vendas e Financeiro. Pode rodar de novo sem estragar nada.

-- ---------- o lançamento ----------
create table if not exists public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,                 -- nome curto usado pelo contador do site
  nome text not null,
  produto text,
  situacao text not null default 'preparando' check (situacao in ('preparando', 'no_ar', 'encerrado')),
  meta_alunos integer,
  preco numeric(12, 2),
  preco_extra numeric(12, 2),                -- algo opcional vendido à parte (a imersão em São Paulo)
  nome_extra text,
  inicio_turma date,
  site_url text,
  empresa_id uuid references public.empresas(id) on delete set null,  -- cadastro onde o site põe os candidatos (Vendas)
  grupo_checklist text,                      -- tarefas do lançamento = atividades do Checklist com este grupo
  prefixo_anuncios text,                     -- nome das campanhas na Meta começa com isto (ex.: FM)
  verba_anuncios numeric(12, 2),
  marcos jsonb not null default '[]'::jsonb, -- linha do tempo: [{id, titulo, de, ate, tipo}]
  drive jsonb not null default '{}'::jsonb,  -- pastas do Drive: {pasta:{id,link}, reels, videos, artes, materiais, acesso:[...]}
  config jsonb not null default '{}'::jsonb, -- {hashtag, meta: {...última leitura}}
  licoes jsonb not null default '{}'::jsonb, -- fechamento: {funcionou, mudar}
  observacoes text,
  criado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- pessoas do lançamento (lista de cada sócia, site, Antessala, indicações) ----------
create table if not exists public.lancamento_pessoas (
  id uuid primary key default gen_random_uuid(),
  lancamento_id uuid not null references public.lancamentos(id) on delete cascade,
  nome text not null,
  whatsapp text,
  email text,
  cidade text,
  profissao text,
  socia_id uuid references public.perfis(id) on delete set null,       -- da lista de quem (vazio = não veio de uma sócia)
  origem text not null default 'lista' check (origem in ('lista', 'site', 'antessala', 'indicacao', 'redes', 'outro')),
  indicado_por text,
  etapa text not null default 'a_convidar' check (etapa in ('a_convidar', 'convidada', 'interessada', 'entrevista_marcada',
    'entrevistada', 'aprovada', 'matriculada', 'agora_nao', 'nao_aprovada')),
  etapas jsonb not null default '{}'::jsonb,  -- quando entrou em cada etapa (o banco anota sozinho)
  entrevista_em timestamptz,
  entrevistador_id uuid references public.perfis(id) on delete set null,
  na_antessala boolean not null default false,
  objecoes text[] not null default '{}',
  objecao_texto text,
  motivo text,                                -- por que "agora não" ou "não é o momento"
  voltar_em date,                             -- "agora não": quando falar de novo
  imersao boolean,
  pagamento text check (pagamento in ('cartao', 'pix', 'boleto', 'outro')),
  parcelas integer,
  valor numeric(12, 2),
  pago_em date,
  contrato_assinado boolean not null default false,
  utm jsonb not null default '{}'::jsonb,     -- {origem, campanha, conteudo} de quem veio do site
  oportunidade_id uuid references public.oportunidades(id) on delete set null,
  observacoes text,
  criado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists lancamento_pessoas_lanc on public.lancamento_pessoas (lancamento_id, etapa);
create unique index if not exists lancamento_pessoas_oport on public.lancamento_pessoas (lancamento_id, oportunidade_id) where oportunidade_id is not null;

-- ---------- peças (arquivos do Drive: reels, vídeos, artes, materiais) ----------
create table if not exists public.lancamento_pecas (
  id uuid primary key default gen_random_uuid(),
  lancamento_id uuid not null references public.lancamentos(id) on delete cascade,
  pasta text not null check (pasta in ('reels', 'videos', 'artes', 'materiais')),
  titulo text not null,
  drive_id text,
  link text,
  mime text,
  tamanho bigint,
  codigo text,                                -- código do criativo (vai no nome do anúncio e no utm_content)
  situacao text not null default 'pronto' check (situacao in ('ideia', 'gravar', 'editar', 'aprovar', 'pronto', 'publicado', 'pausado')),
  responsavel_id uuid references public.perfis(id) on delete set null,
  observacoes text,
  criado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- índice inteiro (não parcial) para o servidor gravar com on_conflict; vazio pode repetir
drop index if exists public.lancamento_pecas_drive;
create unique index if not exists lancamento_pecas_drive_u on public.lancamento_pecas (lancamento_id, drive_id);

-- ---------- posts e anúncios (redes sociais e conteúdo da Antessala) com os números ----------
create table if not exists public.lancamento_posts (
  id uuid primary key default gen_random_uuid(),
  lancamento_id uuid not null references public.lancamentos(id) on delete cascade,
  peca_id uuid references public.lancamento_pecas(id) on delete set null,
  rede text not null check (rede in ('instagram', 'facebook', 'meta', 'linkedin', 'youtube', 'tiktok', 'google', 'antessala', 'outro')),
  patrocinado boolean not null default false,
  titulo text,
  link text,
  externo_id text,                            -- id do post no Instagram ("ig:…") ou do anúncio na Meta ("ad:…")
  publicado_em date,
  responsavel_id uuid references public.perfis(id) on delete set null,
  numeros jsonb not null default '{}'::jsonb, -- {alcance, visualizacoes, curtidas, comentarios, compartilhamentos, salvos, cliques, gasto, cadastros}
  numeros_em timestamptz,
  numeros_origem text not null default 'manual' check (numeros_origem in ('manual', 'meta')),
  criado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
drop index if exists public.lancamento_posts_externo;
create unique index if not exists lancamento_posts_externo_u on public.lancamento_posts (lancamento_id, externo_id);

-- ---------- decisões pendentes ----------
create table if not exists public.lancamento_decisoes (
  id uuid primary key default gen_random_uuid(),
  lancamento_id uuid not null references public.lancamentos(id) on delete cascade,
  pergunta text not null,
  detalhe text,
  dona_id uuid references public.perfis(id) on delete set null,
  prazo date,
  situacao text not null default 'aberta' check (situacao in ('aberta', 'decidida')),
  decisao text,
  decidido_em timestamptz,
  decidido_por uuid references public.perfis(id) on delete set null,
  aprovacao_id uuid references public.aprovacoes(id) on delete set null,
  ordem integer not null default 0,
  criado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- visitas e cliques do site (contador sem cookie e sem dado pessoal: só a soma por dia) ----------
create table if not exists public.lancamento_visitas (
  lancamento_id uuid not null references public.lancamentos(id) on delete cascade,
  dia date not null,
  evento text not null check (evento in ('visita', 'clique')),
  pagina text not null default '',
  origem text not null default '',
  campanha text not null default '',
  conteudo text not null default '',
  n integer not null default 0,
  primary key (lancamento_id, dia, evento, pagina, origem, campanha, conteudo)
);

-- gastos do lançamento ficam no Financeiro, ligados ao lançamento
alter table public.fin_despesas add column if not exists lancamento_id uuid references public.lancamentos(id) on delete set null;
create index if not exists fin_despesas_lancamento on public.fin_despesas (lancamento_id) where lancamento_id is not null;

-- ---------- carimbo de "mudou em" ----------
create or replace function public.lancamento_carimbo() returns trigger
language plpgsql set search_path = public as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['lancamentos', 'lancamento_pessoas', 'lancamento_pecas', 'lancamento_posts', 'lancamento_decisoes'] loop
    execute format('drop trigger if exists %I_carimbo on public.%I', t, t);
    execute format('create trigger %I_carimbo before update on public.%I for each row execute function public.lancamento_carimbo()', t, t);
  end loop;
end $$;

-- ---------- etapas da pessoa: o banco anota quando ela entrou em cada uma e acerta a venda ligada ----------
create or replace function public.lancamento_pessoa_etapa() returns trigger
language plpgsql security definer set search_path = public as $$
declare mudou boolean;
begin
  if tg_op = 'INSERT' then mudou := true; else mudou := new.etapa is distinct from old.etapa; end if;
  if mudou and not (coalesce(new.etapas, '{}'::jsonb) ? new.etapa) then
    new.etapas := coalesce(new.etapas, '{}'::jsonb) || jsonb_build_object(new.etapa, now());
  end if;
  return new;
end $$;
drop trigger if exists lancamento_pessoa_etapa on public.lancamento_pessoas;
create trigger lancamento_pessoa_etapa before insert or update on public.lancamento_pessoas
  for each row execute function public.lancamento_pessoa_etapa();

-- Quem veio do site já tem uma venda em Comercial › Vendas: matrícula fecha a venda; "agora não" e "não é o momento" a perdem
-- (com o motivo, que o banco exige). Nunca impede de gravar a pessoa.
create or replace function public.lancamento_pessoa_venda() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_preco numeric;
begin
  if new.oportunidade_id is null or new.etapa is not distinct from old.etapa then return new; end if;
  begin
    if new.etapa = 'matriculada' then
      select preco into v_preco from lancamentos where id = new.lancamento_id;
      update oportunidades set etapa = 'fechado', fechado_em = now(), valor = coalesce(new.valor, valor, v_preco)
        where id = new.oportunidade_id and etapa not in ('fechado');
    elsif new.etapa in ('agora_nao', 'nao_aprovada') then
      update oportunidades set etapa = 'perdido', perdido_em = now(),
        motivo_perda = case when new.etapa = 'agora_nao' then 'momento' else 'sem_perfil' end,
        motivo_perda_texto = coalesce(nullif(new.motivo, ''), case when new.etapa = 'agora_nao' then 'Agora não (lançamento)' else 'Não aprovada na seleção' end)
        where id = new.oportunidade_id and etapa not in ('fechado', 'perdido');
    end if;
  exception when others then
    null;  -- a venda fica como estava; a pessoa do lançamento grava do mesmo jeito
  end;
  return new;
end $$;
drop trigger if exists lancamento_pessoa_venda on public.lancamento_pessoas;
create trigger lancamento_pessoa_venda after update on public.lancamento_pessoas
  for each row execute function public.lancamento_pessoa_venda();

-- Candidato novo pelo site (a função lead-formacao-mentores cria a venda no cadastro do lançamento): entra sozinho na lista
-- do lançamento como "interessada". Nunca impede a venda de ser criada.
create or replace function public.lancamento_pessoa_do_site() returns trigger
language plpgsql security definer set search_path = public as $$
declare l record; c record;
begin
  begin
    for l in select id from lancamentos where empresa_id = new.empresa_id and situacao <> 'encerrado' loop
      select nome, whatsapp, email, cargo into c from contatos where id = new.contato_id;
      insert into lancamento_pessoas (lancamento_id, nome, whatsapp, email, profissao, origem, etapa, oportunidade_id, observacoes, criado_por)
      values (l.id, coalesce(nullif(c.nome, ''), nullif(regexp_replace(coalesce(new.titulo, ''), '^.*·\s*', ''), ''), 'Sem nome'),
        c.whatsapp, c.email, c.cargo, 'site', 'interessada', new.id, new.observacoes, null)
      on conflict do nothing;
    end loop;
  exception when others then
    null;
  end;
  return new;
end $$;
drop trigger if exists lancamento_pessoa_do_site on public.oportunidades;
create trigger lancamento_pessoa_do_site after insert on public.oportunidades
  for each row when (new.empresa_id is not null) execute function public.lancamento_pessoa_do_site();

-- ---------- contador do site (chamado pelo próprio site, sem login) ----------
create or replace function public.contar_visita_lancamento(p_slug text, p_evento text default 'visita', p_pagina text default '',
  p_origem text default '', p_campanha text default '', p_conteudo text default '') returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
  limpa text := '[^[:alnum:][:space:]./_:#@+-]';
begin
  if p_evento not in ('visita', 'clique') then return; end if;
  select id into v_id from lancamentos where slug = p_slug and situacao <> 'encerrado';
  if v_id is null then return; end if;
  -- trava contra enxurrada: no máximo 3.000 combinações por dia
  if (select count(*) from lancamento_visitas where lancamento_id = v_id and dia = v_dia) >= 3000 then return; end if;
  insert into lancamento_visitas as v (lancamento_id, dia, evento, pagina, origem, campanha, conteudo, n)
  values (v_id, v_dia, p_evento,
    left(regexp_replace(coalesce(p_pagina, ''), limpa, '', 'g'), 80),
    lower(left(regexp_replace(coalesce(p_origem, ''), limpa, '', 'g'), 60)),
    left(regexp_replace(coalesce(p_campanha, ''), limpa, '', 'g'), 80),
    left(regexp_replace(coalesce(p_conteudo, ''), limpa, '', 'g'), 80), 1)
  on conflict (lancamento_id, dia, evento, pagina, origem, campanha, conteudo) do update set n = v.n + 1;
end $$;
revoke all on function public.contar_visita_lancamento(text, text, text, text, text, text) from public;
grant execute on function public.contar_visita_lancamento(text, text, text, text, text, text) to anon, authenticated;

-- ---------- quem vê: só a administração ----------
do $$
declare t text;
begin
  foreach t in array array['lancamentos', 'lancamento_pessoas', 'lancamento_pecas', 'lancamento_posts', 'lancamento_decisoes', 'lancamento_visitas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_tudo on public.%I', t);
    execute format('create policy admin_tudo on public.%I for all to authenticated using (public.eh_admin()) with check (public.eh_admin())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------- o primeiro lançamento: Formação de Mentores, turma de janeiro de 2027 ----------
insert into public.lancamentos (slug, nome, produto, situacao, meta_alunos, preco, preco_extra, nome_extra, inicio_turma, site_url,
  empresa_id, grupo_checklist, prefixo_anuncios, marcos, config)
values ('formacao-mentores-2027', 'Formação de Mentores · turma de janeiro de 2027', 'Formação de Mentores Mentorei', 'no_ar', 20,
  15000, 6900, 'Imersão em São Paulo (opcional)', '2027-01-26', 'https://sejamentor.mentorei.com.br',
  (select id from public.empresas where nome = 'Formação de Mentores · candidatos' order by criado_em limit 1),
  'Lançamento Formação de Mentores', 'FM',
  '[{"id":"m1","titulo":"Listas das sócias e convites","de":"2026-12-19","ate":"2026-12-23","tipo":"acao"},
    {"id":"m2","titulo":"Antessala no ar","de":"2026-12-22","ate":"2027-01-25","tipo":"aquecimento"},
    {"id":"m3","titulo":"Gravações e agendas fechadas","de":"2026-12-24","ate":"2026-12-30","tipo":"acao"},
    {"id":"m4","titulo":"Férias das sócias","de":"2026-12-31","ate":"2027-01-17","tipo":"pausa"},
    {"id":"m5","titulo":"SDR marca as entrevistas","de":"2027-01-04","ate":"2027-01-17","tipo":"acao"},
    {"id":"m6","titulo":"Decidir se tem o Zoom de 19/01","de":"2027-01-15","ate":"2027-01-15","tipo":"decisao"},
    {"id":"m7","titulo":"Entrevistas de seleção","de":"2027-01-18","ate":"2027-01-22","tipo":"acao"},
    {"id":"m8","titulo":"Zoom das três sócias, 20h (se confirmado)","de":"2027-01-19","ate":"2027-01-19","tipo":"evento"},
    {"id":"m9","titulo":"Matrículas","de":"2027-01-18","ate":"2027-01-25","tipo":"acao"},
    {"id":"m10","titulo":"Começa a turma","de":"2027-01-26","ate":"2027-01-26","tipo":"chegada"}]'::jsonb,
  '{"hashtag": ""}'::jsonb)
on conflict (slug) do nothing;

-- decisões que estavam em aberto no briefing do lançamento (19/12/2026); só entram se o lançamento ainda não tem nenhuma
insert into public.lancamento_decisoes (lancamento_id, pergunta, detalhe, prazo, ordem, criado_por)
select l.id, d.pergunta, d.detalhe, d.prazo::date, d.ordem, null
from public.lancamentos l
cross join (values
  ('Quem vai ser o SDR?', 'O SDR entra depois da primeira mensagem da sócia, pelo WhatsApp da plataforma, e marca as entrevistas de 04 a 17/01.', '2026-12-23', 1),
  ('Quem entrevista quem vem das redes, da Antessala e das indicações?', 'A lista de cada sócia é entrevistada pela própria sócia. A outra trilha ainda não tem dona.', '2027-01-04', 2),
  ('Qual é o desconto no PIX à vista?', 'Sugestão: 10%.', '2026-12-23', 3),
  ('O parcelamento em até 10x no cartão é sem juros?', null, '2026-12-23', 4),
  ('Data, local e noites de hotel da imersão em São Paulo. A imersão também parcela?', 'A imersão é opcional, R$ 6.900, entre o 3º e o 4º mês.', '2027-01-15', 5),
  ('Qual é o horário dos encontros online?', 'Sugestão: última terça do mês, das 8h às 11h.', '2027-01-15', 6),
  ('Quem faltar a um encontro recebe a gravação?', null, '2027-01-15', 7),
  ('A formação vai ter garantia? Qual?', null, '2026-12-23', 8),
  ('Qual é o nome do método?', 'Em português, sem inglês, que pareça caro.', '2026-12-23', 9),
  ('O Zoom das três sócias de 19/01 acontece?', 'Só se em 15/01 houver 15 pessoas da Antessala e das indicações sem entrevista marcada.', '2027-01-15', 10)
) as d(pergunta, detalhe, prazo, ordem)
where l.slug = 'formacao-mentores-2027'
  and not exists (select 1 from public.lancamento_decisoes x where x.lancamento_id = l.id);
