-- 97 · Aprovações internas (pedido da Juliana, 17/12/2026: "com as diretorias divididas, cada uma desenvolve os seus projetos e
-- volta para as outras aprovarem; quero uma aba para subir as aprovações, ticar para quem vai, e a plataforma manda um WhatsApp
-- avisando que existe uma aprovação pendente; a pessoa aprova, discorda, põe ressalvas ou aceita a reunião").
-- Decisões dela (17/12): três tipos de pedido (para ciência, votação, reunião); vale UNANIMIDADE de quem foi marcado; quando o
-- prazo vence e falta alguém, só essa pessoa recebe a mensagem de "travado"; toda diretora pode liberar tudo (decide sozinha e só
-- avisa, se quiser); a Cintia e os mentores são marcados ou não em cada pedido e, quando marcados, votam; WhatsApp por um número
-- novo, só da plataforma (API oficial da Meta). A reunião fixa das sócias já existe (pausada nas festas).
-- Quem vê: quem pediu, quem foi marcado e as sócias (admin + também mentora). A Cintia vê só os pedidos em que está.
-- Quem cria: a administração (sócias e Cintia). Respostas e mudanças de situação só pelas funções abaixo (o banco confere a regra).
-- Pode rodar de novo sem estragar nada.

-- 1. O pedido
create table if not exists public.aprovacoes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) between 2 and 200),
  tipo text not null default 'votacao' check (tipo in ('ciencia', 'votacao', 'reuniao')),
  area text,                          -- diretoria / área do assunto
  vertente text,                      -- parte do planejamento 2027 a que se liga (opcional)
  descricao text,                     -- o que é e por quê
  custo text,                         -- quanto custa (texto livre: "R$ 3.000 por mês")
  se_nao text,                        -- o que acontece se não aprovar
  anexos jsonb not null default '[]'::jsonb,   -- [{tipo: 'arquivo'|'link', nome, caminho|url, tamanho}]
  prazo timestamptz,                  -- responder até (votação)
  situacao text not null default 'aberta'
    check (situacao in ('aberta', 'em_reuniao', 'aprovada', 'nao_aprovada', 'retirada', 'informada')),
  versao int not null default 1,
  historico jsonb not null default '[]'::jsonb, -- versões anteriores: [{versao, em, mudancas, respostas: [...]}]
  reuniao_pedida_por uuid references public.perfis(id) on delete set null,
  reuniao_pedida_por_nome text,
  reuniao_pedida_em timestamptz,
  reuniao_motivo text,
  reuniao_avisada_em timestamptz,
  reuniao_id uuid,                    -- agenda_reunioes: reunião marcada para este pedido
  reuniao_quando timestamptz,
  decisao text,                       -- o que ficou decidido (em poucas linhas)
  decidido_em timestamptz,
  decidido_por uuid references public.perfis(id) on delete set null,   -- vazio = decidido pelas respostas
  decidido_por_nome text,
  resultado_avisado_em timestamptz,
  atividade_id uuid,                  -- tarefa criada no checklist depois de aprovada
  criado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_por_nome text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists aprovacoes_situacao on public.aprovacoes (situacao);
create index if not exists aprovacoes_criado_por on public.aprovacoes (criado_por);

-- 2. Quem foi marcado e o que respondeu
create table if not exists public.aprovacao_pessoas (
  aprovacao_id uuid not null references public.aprovacoes(id) on delete cascade,
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  nome text,                          -- guardado: o mentor não lê os perfis da equipe
  resposta text check (resposta in ('concordo', 'ressalva', 'discordo', 'reuniao', 'vi')),
  comentario text,
  respondido_em timestamptz,
  avisado_em timestamptz,             -- aviso do pedido (desta versão)
  avisado_por text,                   -- 'whatsapp' | 'email'
  lembrete_em timestamptz,            -- lembrete de 1 dia antes do prazo
  travado_em timestamptz,             -- mensagem "travado esperando a sua resposta" (prazo vencido)
  cobrado_em timestamptz,             -- cobrança à mão de quem pediu
  dono_avisado_em timestamptz,        -- quem pediu soube do "Discordo" desta pessoa
  primary key (aprovacao_id, perfil_id)
);
create index if not exists aprovacao_pessoas_perfil on public.aprovacao_pessoas (perfil_id);

alter table public.aprovacoes enable row level security;
alter table public.aprovacao_pessoas enable row level security;

-- 3. Quem vê e quem manda no pedido
create or replace function public.aprovacao_visivel(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_socia()
    or exists (select 1 from aprovacoes a where a.id = p and a.criado_por = auth.uid())
    or exists (select 1 from aprovacao_pessoas x where x.aprovacao_id = p and x.perfil_id = auth.uid());
$$;
-- dono = quem pediu ou uma sócia
create or replace function public.aprovacao_dono(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_socia() or exists (select 1 from aprovacoes a where a.id = p and a.criado_por = auth.uid() and eh_admin());
$$;

drop policy if exists aprovacoes_ler on public.aprovacoes;
create policy aprovacoes_ler on public.aprovacoes for select to authenticated using (aprovacao_visivel(id));
drop policy if exists aprovacoes_criar on public.aprovacoes;
create policy aprovacoes_criar on public.aprovacoes for insert to authenticated with check (eh_admin() and criado_por = auth.uid());
drop policy if exists aprovacoes_mudar on public.aprovacoes;
create policy aprovacoes_mudar on public.aprovacoes for update to authenticated using (aprovacao_dono(id)) with check (aprovacao_dono(id));
drop policy if exists aprovacoes_apagar on public.aprovacoes;
create policy aprovacoes_apagar on public.aprovacoes for delete to authenticated using (aprovacao_dono(id));

drop policy if exists aprovacao_pessoas_ler on public.aprovacao_pessoas;
create policy aprovacao_pessoas_ler on public.aprovacao_pessoas for select to authenticated using (aprovacao_visivel(aprovacao_id));
drop policy if exists aprovacao_pessoas_incluir on public.aprovacao_pessoas;
create policy aprovacao_pessoas_incluir on public.aprovacao_pessoas for insert to authenticated with check (aprovacao_dono(aprovacao_id));
drop policy if exists aprovacao_pessoas_mudar on public.aprovacao_pessoas;
create policy aprovacao_pessoas_mudar on public.aprovacao_pessoas for update to authenticated using (aprovacao_dono(aprovacao_id)) with check (aprovacao_dono(aprovacao_id));
drop policy if exists aprovacao_pessoas_tirar on public.aprovacao_pessoas;
create policy aprovacao_pessoas_tirar on public.aprovacao_pessoas for delete to authenticated using (aprovacao_dono(aprovacao_id));

-- 4. Guardas: situação, versão, decisão e respostas só mudam pelas funções (ou pelo servidor da plataforma)
create or replace function public.aprovacao_pode_regra() returns boolean language sql stable as $$
  select coalesce(current_setting('mentorei.aprovacao_regra', true), '') = '1' or coalesce(auth.role(), '') = 'service_role';
$$;

create or replace function public.aprovacoes_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por_nome := coalesce((select nome from perfis where id = new.criado_por), new.criado_por_nome);
    if not aprovacao_pode_regra() then
      new.situacao := case new.tipo when 'ciencia' then 'informada' when 'reuniao' then 'em_reuniao' else 'aberta' end;
      new.versao := 1; new.historico := '[]'::jsonb; new.decisao := null; new.decidido_em := null; new.decidido_por := null;
      new.decidido_por_nome := null; new.resultado_avisado_em := null; new.reuniao_avisada_em := null;
      new.reuniao_pedida_por := case when new.tipo = 'reuniao' then new.criado_por end;
      new.reuniao_pedida_por_nome := case when new.tipo = 'reuniao' then new.criado_por_nome end;
      new.reuniao_pedida_em := case when new.tipo = 'reuniao' then now() end;
    end if;
    return new;
  end if;
  new.atualizado_em := now();
  if not aprovacao_pode_regra() then
    new.tipo := old.tipo; new.situacao := old.situacao; new.versao := old.versao; new.historico := old.historico;
    new.decisao := old.decisao; new.decidido_em := old.decidido_em; new.decidido_por := old.decidido_por;
    new.decidido_por_nome := old.decidido_por_nome; new.resultado_avisado_em := old.resultado_avisado_em;
    new.reuniao_pedida_por := old.reuniao_pedida_por; new.reuniao_pedida_por_nome := old.reuniao_pedida_por_nome;
    new.reuniao_pedida_em := old.reuniao_pedida_em; new.reuniao_motivo := old.reuniao_motivo;
    new.reuniao_avisada_em := old.reuniao_avisada_em; new.criado_por := old.criado_por; new.criado_por_nome := old.criado_por_nome;
    new.criado_em := old.criado_em;
  end if;
  return new;
end $$;
drop trigger if exists aprovacoes_guarda on public.aprovacoes;
create trigger aprovacoes_guarda before insert or update on public.aprovacoes for each row execute function public.aprovacoes_guarda();

create or replace function public.aprovacao_pessoas_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if tg_op = 'INSERT' then
    select nome, papel, tambem_mentor, ativo into p from perfis where id = new.perfil_id;
    if p is null or not coalesce(p.ativo, true) or not (p.papel in ('admin', 'mentor') or coalesce(p.tambem_mentor, false)) then
      raise exception 'Só pessoas ativas da equipe (sócias, coordenação e mentores) podem ser marcadas num pedido.' using errcode = '23514';
    end if;
    new.nome := p.nome;
    if not aprovacao_pode_regra() then
      new.resposta := null; new.comentario := null; new.respondido_em := null; new.avisado_em := null; new.avisado_por := null;
      new.lembrete_em := null; new.travado_em := null; new.cobrado_em := null; new.dono_avisado_em := null;
    end if;
    return new;
  end if;
  if not aprovacao_pode_regra() then
    new.aprovacao_id := old.aprovacao_id; new.perfil_id := old.perfil_id; new.resposta := old.resposta;
    new.comentario := old.comentario; new.respondido_em := old.respondido_em; new.avisado_em := old.avisado_em;
    new.avisado_por := old.avisado_por; new.lembrete_em := old.lembrete_em; new.travado_em := old.travado_em;
    new.cobrado_em := old.cobrado_em; new.dono_avisado_em := old.dono_avisado_em;
  end if;
  return new;
end $$;
drop trigger if exists aprovacao_pessoas_guarda on public.aprovacao_pessoas;
create trigger aprovacao_pessoas_guarda before insert or update on public.aprovacao_pessoas for each row execute function public.aprovacao_pessoas_guarda();

-- 5. A regra da unanimidade: com todas as respostas e nenhum "Discordo" = aprovada; com algum "Discordo" = não aprovada;
--    alguém pediu reunião = vai para a reunião. Decisão registrada à mão (decidido_por) não é refeita pelas respostas.
create or replace function public.aprovacao_recalcular(p uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a record; total int; feitas int; contra int; nova text; antes text := current_setting('mentorei.aprovacao_regra', true);
begin
  select * into a from aprovacoes where id = p;
  if a is null or a.tipo <> 'votacao' or a.decidido_por is not null or a.situacao not in ('aberta', 'nao_aprovada', 'aprovada') then
    return coalesce(a.situacao, null);
  end if;
  select count(*), count(*) filter (where resposta in ('concordo', 'ressalva', 'discordo')), count(*) filter (where resposta = 'discordo')
    into total, feitas, contra from aprovacao_pessoas where aprovacao_id = p;
  nova := case when total > 0 and feitas = total and contra = 0 then 'aprovada'
               when total > 0 and feitas = total then 'nao_aprovada' else 'aberta' end;
  if nova <> a.situacao then
    perform set_config('mentorei.aprovacao_regra', '1', true);
    update aprovacoes set situacao = nova, decidido_em = case when nova = 'aberta' then null else now() end,
      resultado_avisado_em = null where id = p;
    perform set_config('mentorei.aprovacao_regra', coalesce(antes, ''), true);
  end if;
  return nova;
end $$;
revoke all on function public.aprovacao_recalcular(uuid) from public, anon, authenticated;

-- tirar ou incluir alguém refaz a conta
create or replace function public.aprovacao_pessoas_depois() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform aprovacao_recalcular(coalesce(new.aprovacao_id, old.aprovacao_id));
  return null;
end $$;
drop trigger if exists aprovacao_pessoas_depois on public.aprovacao_pessoas;
create trigger aprovacao_pessoas_depois after insert or delete on public.aprovacao_pessoas for each row execute function public.aprovacao_pessoas_depois();

-- 6. Responder: concordo | ressalva | discordo | reuniao | vi (para ciência)
create or replace function public.responder_aprovacao(p_id uuid, p_resposta text, p_comentario text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; eu record; com text := nullif(trim(coalesce(p_comentario, '')), ''); nova text;
begin
  select * into a from aprovacoes where id = p_id;
  if a is null then raise exception 'Pedido não encontrado.'; end if;
  select * into eu from aprovacao_pessoas where aprovacao_id = p_id and perfil_id = auth.uid();
  if eu is null then raise exception 'Você não foi marcada(o) neste pedido.'; end if;
  if p_resposta not in ('concordo', 'ressalva', 'discordo', 'reuniao', 'vi') then raise exception 'Resposta desconhecida.'; end if;
  if a.tipo = 'ciencia' then
    if p_resposta <> 'vi' then raise exception 'Este pedido é só para ciência: basta marcar que viu.'; end if;
  elsif a.tipo = 'reuniao' or a.situacao = 'em_reuniao' then
    raise exception 'Este assunto foi para a reunião: a decisão será registrada depois da conversa.';
  elsif a.decidido_por is not null or a.situacao not in ('aberta', 'nao_aprovada') then
    raise exception 'Este pedido já foi encerrado.';
  elsif p_resposta = 'vi' then
    raise exception 'Escolha Concordo, Concordo com ressalvas, Discordo ou Precisa de reunião.';
  end if;
  if p_resposta in ('ressalva', 'discordo') and com is null then
    raise exception 'Escreva a sua ressalva ou o motivo de discordar: quem pediu precisa saber o que ajustar.';
  end if;
  perform set_config('mentorei.aprovacao_regra', '1', true);
  update aprovacao_pessoas set resposta = p_resposta, comentario = com, respondido_em = now(),
    dono_avisado_em = case when p_resposta = 'discordo' and resposta is distinct from 'discordo' then null else dono_avisado_em end
    where aprovacao_id = p_id and perfil_id = auth.uid();
  if p_resposta = 'reuniao' then
    update aprovacoes set situacao = 'em_reuniao', reuniao_pedida_por = auth.uid(), reuniao_pedida_por_nome = eu.nome,
      reuniao_pedida_em = now(), reuniao_motivo = com, reuniao_avisada_em = null where id = p_id;
    nova := 'em_reuniao';
  else
    nova := coalesce(aprovacao_recalcular(p_id), a.situacao);
  end if;
  perform set_config('mentorei.aprovacao_regra', '', true);
  return jsonb_build_object('situacao', nova, 'antes', a.situacao);
end $$;
grant execute on function public.responder_aprovacao(uuid, text, text) to authenticated;

-- 7. Nova versão: quem pediu ajusta o texto (update normal) e reenvia; as respostas da versão anterior vão para o histórico
create or replace function public.reenviar_aprovacao(p_id uuid, p_mudancas text default null, p_prazo timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; resp jsonb;
begin
  select * into a from aprovacoes where id = p_id;
  if a is null then raise exception 'Pedido não encontrado.'; end if;
  if not aprovacao_dono(p_id) then raise exception 'Só quem pediu (ou uma sócia) pode reenviar.'; end if;
  if a.situacao in ('aprovada', 'retirada') then raise exception 'Este pedido já foi encerrado.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('perfil_id', perfil_id, 'nome', nome, 'resposta', resposta, 'comentario', comentario,
    'em', respondido_em) order by nome), '[]'::jsonb) into resp from aprovacao_pessoas where aprovacao_id = p_id;
  perform set_config('mentorei.aprovacao_regra', '1', true);
  update aprovacoes set
    historico = historico || jsonb_build_array(jsonb_build_object('versao', versao, 'em', now(), 'situacao', situacao,
      'mudancas', nullif(trim(coalesce(p_mudancas, '')), ''), 'decisao', decisao, 'respostas', resp)),
    versao = versao + 1, tipo = case when tipo = 'reuniao' then 'votacao' else tipo end,
    situacao = case when tipo = 'ciencia' then 'informada' else 'aberta' end,
    prazo = coalesce(p_prazo, prazo), decisao = null, decidido_em = null, decidido_por = null, decidido_por_nome = null,
    resultado_avisado_em = null, reuniao_pedida_por = null, reuniao_pedida_por_nome = null, reuniao_pedida_em = null,
    reuniao_motivo = null, reuniao_avisada_em = null
  where id = p_id;
  update aprovacao_pessoas set resposta = null, comentario = null, respondido_em = null, avisado_em = null, avisado_por = null,
    lembrete_em = null, travado_em = null, cobrado_em = null, dono_avisado_em = null where aprovacao_id = p_id;
  perform set_config('mentorei.aprovacao_regra', '', true);
  return jsonb_build_object('versao', a.versao + 1);
end $$;
grant execute on function public.reenviar_aprovacao(uuid, text, timestamptz) to authenticated;

-- 8. Decisão à mão: depois da reunião (aprovada / não aprovada), retirar o pedido, ou levar para a reunião (em_reuniao)
create or replace function public.decidir_aprovacao(p_id uuid, p_situacao text, p_decisao text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; meu_nome text; txt text := nullif(trim(coalesce(p_decisao, '')), '');
begin
  select * into a from aprovacoes where id = p_id;
  if a is null then raise exception 'Pedido não encontrado.'; end if;
  if not aprovacao_dono(p_id) then raise exception 'Só quem pediu (ou uma sócia) pode registrar a decisão.'; end if;
  if p_situacao not in ('aprovada', 'nao_aprovada', 'retirada', 'em_reuniao') then raise exception 'Situação desconhecida.'; end if;
  if a.situacao = 'retirada' then raise exception 'Este pedido foi retirado.'; end if;
  if a.tipo = 'ciencia' and p_situacao <> 'retirada' then raise exception 'Pedido para ciência não tem votação nem reunião: dá só para retirar.'; end if;
  if p_situacao in ('aprovada', 'nao_aprovada') and txt is null then raise exception 'Escreva em poucas linhas o que ficou decidido.'; end if;
  select nome into meu_nome from perfis where id = auth.uid();
  perform set_config('mentorei.aprovacao_regra', '1', true);
  if p_situacao = 'em_reuniao' then
    update aprovacoes set situacao = 'em_reuniao', reuniao_pedida_por = auth.uid(), reuniao_pedida_por_nome = meu_nome,
      reuniao_pedida_em = now(), reuniao_motivo = txt, reuniao_avisada_em = null, decidido_em = null, decidido_por = null,
      decidido_por_nome = null, decisao = null where id = p_id;
  else
    update aprovacoes set situacao = p_situacao, decisao = coalesce(txt, decisao), decidido_em = now(), decidido_por = auth.uid(),
      decidido_por_nome = meu_nome, resultado_avisado_em = null where id = p_id;
  end if;
  perform set_config('mentorei.aprovacao_regra', '', true);
  return jsonb_build_object('situacao', p_situacao);
end $$;
grant execute on function public.decidir_aprovacao(uuid, text, text) to authenticated;

-- 9. Anexos: pasta privada "aprovacoes", um diretório por pedido (<id>/<arquivo>), até 20 MB por arquivo
insert into storage.buckets (id, name, public, file_size_limit)
values ('aprovacoes', 'aprovacoes', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

create or replace function public.aprovacao_da_pasta(nome text) returns uuid
language plpgsql immutable as $$
begin return split_part(nome, '/', 1)::uuid; exception when others then return null; end $$;

drop policy if exists aprovacoes_arquivos_ler on storage.objects;
create policy aprovacoes_arquivos_ler on storage.objects for select to authenticated
  using (bucket_id = 'aprovacoes' and public.aprovacao_visivel(public.aprovacao_da_pasta(name)));
drop policy if exists aprovacoes_arquivos_enviar on storage.objects;
create policy aprovacoes_arquivos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'aprovacoes' and public.aprovacao_dono(public.aprovacao_da_pasta(name)));
drop policy if exists aprovacoes_arquivos_apagar on storage.objects;
create policy aprovacoes_arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'aprovacoes' and public.aprovacao_dono(public.aprovacao_da_pasta(name)));

-- 10. Próxima reunião das sócias (a pauta mostra a data; pausada nas festas = sem data)
insert into public.configuracoes (chave, valor) values ('aprovacoes', '{"proxima_reuniao": null}') on conflict (chave) do nothing;
