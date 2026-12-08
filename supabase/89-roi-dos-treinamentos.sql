-- ROI dos treinamentos para o RH (pedido da Juliana em 08/12/2026: "vender a plataforma também para a área de RH como uma
-- plataforma de gestão da educação, para calcular o ROI de todos os treinamentos, preenchendo as informações antes de cada um").
-- Desenho aprovado no quadro "Painel do RH e Acordo de Resultados" (10/11/2026). Regras das contas em public/assets/roi-regras.js.
--
-- 1. roi_acordos: o Acordo de Resultados de um treinamento (trilha ou mentoria da Mentorei, ou treinamento de outro fornecedor /
--    interno, só com o nome). O que medir, como medir, método, calendário e investimento ficam em config (jsonb), editado pelas telas.
-- 2. roi_medicoes: os números lançados por recorte e momento (antes, fim, 30/60/90 dias, 6 e 12 meses), com quem lançou e o histórico.
-- 3. roi_pesquisas + roi_respostas: pesquisas ANÔNIMAS para participantes, gestores, equipes e áreas parceiras (link público com
--    código); as respostas só saem do banco em grupos de 3 ou mais.
-- QUEM VÊ: a administração vê tudo; o RH da empresa (empresa_rh, script 49) vê e preenche os acordos da empresa dele, menos as
-- simulações (simulacao = true, só a administração). Mentores, alunos e mentorados não veem nada disto.
-- Pode rodar de novo sem problema.

-- ---------- quem é RH de qual empresa ----------
create or replace function public.eh_rh_da_empresa(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empresa_rh r where r.empresa_id = p_empresa and r.perfil_id = auth.uid() and r.ativo);
$$;

-- ---------- 1. Acordos ----------
create table if not exists public.roi_acordos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  turma_id uuid references public.turmas (id) on delete set null,
  programa_id uuid references public.programas (id) on delete set null,
  titulo text not null,
  fornecedor text,                      -- vazio = Mentorei; preenchido = treinamento de outro fornecedor ou interno
  participantes integer check (participantes is null or participantes >= 0),
  inicio date,
  fim date,
  status text not null default 'rascunho' check (status in ('rascunho', 'combinado', 'medindo', 'concluido')),
  simulacao boolean not null default false,
  exibir_como text,                     -- nome fictício da empresa para apresentar a simulação a outros clientes
  config jsonb not null default '{}'::jsonb,
  combinado_em timestamptz,
  combinado_por uuid references public.perfis (id) on delete set null,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id) on delete set null default auth.uid()
);
create index if not exists roi_acordos_empresa on public.roi_acordos (empresa_id);
create index if not exists roi_acordos_turma on public.roi_acordos (turma_id);

create or replace function public.roi_acordo_atualizado() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  if auth.uid() is not null then new.atualizado_por := auth.uid(); end if;
  -- simulação só a administração cria ou muda
  if new.simulacao and auth.uid() is not null and not eh_admin() then raise exception 'Só a administração mexe nas simulações.'; end if;
  return new;
end $$;
drop trigger if exists roi_acordo_atualizado on public.roi_acordos;
create trigger roi_acordo_atualizado before insert or update on public.roi_acordos for each row execute function public.roi_acordo_atualizado();

create or replace function public.pode_ver_roi(p_acordo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_admin() or exists (select 1 from roi_acordos a where a.id = p_acordo and not a.simulacao and eh_rh_da_empresa(a.empresa_id));
$$;

alter table public.roi_acordos enable row level security;
drop policy if exists admin_tudo on public.roi_acordos;
create policy admin_tudo on public.roi_acordos for all to authenticated using (eh_admin()) with check (eh_admin());
drop policy if exists rh_ler on public.roi_acordos;
create policy rh_ler on public.roi_acordos for select to authenticated using (not simulacao and eh_rh_da_empresa(empresa_id));
drop policy if exists rh_criar on public.roi_acordos;
create policy rh_criar on public.roi_acordos for insert to authenticated with check (not simulacao and eh_rh_da_empresa(empresa_id));
drop policy if exists rh_mudar on public.roi_acordos;
create policy rh_mudar on public.roi_acordos for update to authenticated
  using (not simulacao and eh_rh_da_empresa(empresa_id)) with check (not simulacao and eh_rh_da_empresa(empresa_id));
drop policy if exists rh_apagar on public.roi_acordos;
create policy rh_apagar on public.roi_acordos for delete to authenticated using (not simulacao and status = 'rascunho' and eh_rh_da_empresa(empresa_id));

-- ---------- 2. Números lançados ----------
create table if not exists public.roi_medicoes (
  id uuid primary key default gen_random_uuid(),
  acordo_id uuid not null references public.roi_acordos (id) on delete cascade,
  indicador_id text not null,
  recorte_id text not null,
  momento text not null check (momento in ('antes', 'fim', '30d', '60d', '90d', '6m', '12m')),
  valor numeric,
  obs text,
  lancado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  lancado_por_nome text,
  lancado_em timestamptz not null default now(),
  historico jsonb not null default '[]'::jsonb,
  unique (acordo_id, recorte_id, momento)
);
create index if not exists roi_medicoes_acordo on public.roi_medicoes (acordo_id);

-- guarda quem lançou e, quando o número muda, o valor anterior (quem, quando)
create or replace function public.roi_medicao_registrar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.lancado_por := auth.uid();
    select nome into new.lancado_por_nome from perfis where id = auth.uid();
  end if;
  if tg_op = 'UPDATE' then
    if new.valor is distinct from old.valor then
      new.lancado_em := now();
      new.historico := coalesce(old.historico, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('valor', old.valor, 'por', old.lancado_por_nome, 'em', old.lancado_em));
    else
      new.lancado_por := old.lancado_por; new.lancado_por_nome := old.lancado_por_nome; new.lancado_em := old.lancado_em;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists roi_medicao_registrar on public.roi_medicoes;
create trigger roi_medicao_registrar before insert or update on public.roi_medicoes for each row execute function public.roi_medicao_registrar();

alter table public.roi_medicoes enable row level security;
drop policy if exists roi_tudo on public.roi_medicoes;
create policy roi_tudo on public.roi_medicoes for all to authenticated using (pode_ver_roi(acordo_id)) with check (pode_ver_roi(acordo_id));

-- ---------- 3. Pesquisas anônimas ----------
create table if not exists public.roi_pesquisas (
  id uuid primary key default gen_random_uuid(),
  acordo_id uuid not null references public.roi_acordos (id) on delete cascade,
  publico text not null check (publico in ('participante', 'gestor', 'equipe', 'pares', 'mentor')),
  momento text not null check (momento in ('inicio', 'fim', '30d', '60d', '90d', '6m', '12m')),
  retro boolean not null default false,   -- pergunta "antes" (lembrando) e "agora" na mesma resposta
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  aberta boolean not null default true,
  fecha_em date,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists roi_pesquisas_acordo on public.roi_pesquisas (acordo_id);
alter table public.roi_pesquisas enable row level security;
drop policy if exists roi_tudo on public.roi_pesquisas;
create policy roi_tudo on public.roi_pesquisas for all to authenticated using (pode_ver_roi(acordo_id)) with check (pode_ver_roi(acordo_id));

-- ANÔNIMO: nada de quem respondeu. Só a administração lê a tabela; o RH recebe pela função roi_pesquisas_resumo (3 ou mais).
create table if not exists public.roi_respostas (
  id uuid primary key default gen_random_uuid(),
  pesquisa_id uuid not null references public.roi_pesquisas (id) on delete cascade,
  respostas jsonb not null,
  criado_em timestamptz not null default now()
);
create index if not exists roi_respostas_pesquisa on public.roi_respostas (pesquisa_id);
alter table public.roi_respostas enable row level security;
drop policy if exists admin_ler on public.roi_respostas;
create policy admin_ler on public.roi_respostas for select to authenticated using (eh_admin());
drop policy if exists admin_apagar on public.roi_respostas;
create policy admin_apagar on public.roi_respostas for delete to authenticated using (eh_admin());

-- Pesquisas do acordo com o número de respostas; as respostas (sem data) só vão quando há 3 ou mais.
create or replace function public.roi_pesquisas_resumo(p_acordo uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not pode_ver_roi(p_acordo) then raise exception 'Sem permissão para este acordo.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'publico', p.publico, 'momento', p.momento, 'retro', p.retro, 'token', p.token, 'aberta', p.aberta, 'fecha_em', p.fecha_em,
      'criado_em', p.criado_em, 'n', x.n,
      'respostas', case when x.n >= 3 then x.lista end
    ) order by p.criado_em), '[]'::jsonb)
    from roi_pesquisas p
    cross join lateral (select count(*)::int as n, coalesce(jsonb_agg(r.respostas order by random()), '[]'::jsonb) as lista from roi_respostas r where r.pesquisa_id = p.id) x
    where p.acordo_id = p_acordo);
end $$;
revoke all on function public.roi_pesquisas_resumo(uuid) from anon;

-- Página pública da pesquisa: só o que a pessoa precisa para responder (nunca números nem investimento do acordo).
create or replace function public.roi_pesquisa_abrir(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p roi_pesquisas; a roi_acordos; e empresas;
begin
  select * into p from roi_pesquisas where token = p_token;
  if p.id is null then return jsonb_build_object('ok', false, 'mensagem', 'Não encontramos esta pesquisa. Confira o link.'); end if;
  select * into a from roi_acordos where id = p.acordo_id;
  select * into e from empresas where id = a.empresa_id;
  return jsonb_build_object('ok', true,
    'aberta', p.aberta and (p.fecha_em is null or p.fecha_em >= (now() at time zone 'America/Sao_Paulo')::date),
    'publico', p.publico, 'momento', p.momento, 'retro', p.retro,
    'titulo', a.titulo, 'empresa', coalesce(nullif(a.exibir_como, ''), e.nome), 'marca', case when nullif(a.exibir_como, '') is null then e.marca end,
    'simulacao', a.simulacao,
    'criterios', (select coalesce(jsonb_agg(jsonb_build_object('id', i->>'id', 'nome', i->>'nome', 'comportamentos', coalesce(i->'comportamentos', '[]'::jsonb))), '[]'::jsonb)
       from jsonb_array_elements(coalesce(a.config->'indicadores', '[]'::jsonb)) i where i->>'tipo' = 'percepcao' and coalesce(i->'avaliadores', '[]'::jsonb) ? p.publico),
    'tem_numeros', exists (select 1 from jsonb_array_elements(coalesce(a.config->'indicadores', '[]'::jsonb)) i where i->>'tipo' = 'numero'),
    'tem_horas', exists (select 1 from jsonb_array_elements(coalesce(a.config->'indicadores', '[]'::jsonb)) i where i->>'tipo' = 'horas'));
end $$;
grant execute on function public.roi_pesquisa_abrir(text) to anon, authenticated;

-- Grava uma resposta anônima, limpando tudo o que chega (só os campos e as faixas esperadas).
create or replace function public.roi_pesquisa_responder(p_token text, p_respostas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p roi_pesquisas; a roi_acordos; limpo jsonb := '{}'::jsonb; crit jsonb := '{}'::jsonb; k text; v jsonb; x numeric; y numeric; validos text[];
begin
  select * into p from roi_pesquisas where token = p_token;
  if p.id is null then return jsonb_build_object('ok', false, 'mensagem', 'Não encontramos esta pesquisa.'); end if;
  if not p.aberta or (p.fecha_em is not null and p.fecha_em < (now() at time zone 'America/Sao_Paulo')::date) then
    return jsonb_build_object('ok', false, 'mensagem', 'Esta pesquisa já foi encerrada. Obrigada pela vontade de ajudar!');
  end if;
  if (select count(*) from roi_respostas where pesquisa_id = p.id) >= 3000 then return jsonb_build_object('ok', false, 'mensagem', 'Esta pesquisa já recebeu respostas demais.'); end if;
  if jsonb_typeof(p_respostas) is distinct from 'object' or length(p_respostas::text) > 20000 then return jsonb_build_object('ok', false, 'mensagem', 'Resposta inválida.'); end if;
  select * into a from roi_acordos where id = p.acordo_id;
  select coalesce(array_agg(i->>'id'), '{}') into validos from jsonb_array_elements(coalesce(a.config->'indicadores', '[]'::jsonb)) i
   where i->>'tipo' = 'percepcao' and coalesce(i->'avaliadores', '[]'::jsonb) ? p.publico;
  if jsonb_typeof(p_respostas->'criterios') = 'object' then
    for k, v in select * from jsonb_each(p_respostas->'criterios') loop
      if k = any(validos) and jsonb_typeof(v) = 'object' then
        x := case when jsonb_typeof(v->'agora') = 'number' and (v->>'agora')::numeric between 1 and 5 then round((v->>'agora')::numeric) end;
        y := case when p.retro and jsonb_typeof(v->'antes') = 'number' and (v->>'antes')::numeric between 1 and 5 then round((v->>'antes')::numeric) end;
        if x is not null then crit := crit || jsonb_build_object(k, jsonb_strip_nulls(jsonb_build_object('agora', x, 'antes', y))); end if;
      end if;
    end loop;
  end if;
  if crit <> '{}'::jsonb then limpo := limpo || jsonb_build_object('criterios', crit); end if;
  if p.publico = 'participante' and jsonb_typeof(p_respostas->'horas') = 'number' and (p_respostas->>'horas')::numeric between 0 and 40 then
    limpo := limpo || jsonb_build_object('horas', round((p_respostas->>'horas')::numeric, 1));
  end if;
  if jsonb_typeof(p_respostas->'atribuicao') = 'number' and (p_respostas->>'atribuicao')::numeric between 0 and 100 then
    limpo := limpo || jsonb_build_object('atribuicao', round((p_respostas->>'atribuicao')::numeric));
  end if;
  if jsonb_typeof(p_respostas->'certeza') = 'number' and (p_respostas->>'certeza')::numeric between 0 and 100 then
    limpo := limpo || jsonb_build_object('certeza', round((p_respostas->>'certeza')::numeric));
  end if;
  if p_respostas->>'aplicacao' in ('nada', 'uma_ou_outra', 'boa_parte', 'quase_tudo') then limpo := limpo || jsonb_build_object('aplicacao', p_respostas->>'aplicacao'); end if;
  if jsonb_typeof(p_respostas->'barreiras') = 'array' then
    limpo := limpo || jsonb_build_object('barreiras', (select coalesce(jsonb_agg(distinct left(btrim(b), 80)), '[]'::jsonb)
      from (select jsonb_array_elements_text(p_respostas->'barreiras') b limit 8) s where btrim(b) <> ''));
  end if;
  if nullif(btrim(coalesce(p_respostas->>'exemplo', '')), '') is not null then limpo := limpo || jsonb_build_object('exemplo', left(btrim(p_respostas->>'exemplo'), 2000)); end if;
  if limpo = '{}'::jsonb then return jsonb_build_object('ok', false, 'mensagem', 'Responda pelo menos uma pergunta.'); end if;
  insert into roi_respostas (pesquisa_id, respostas) values (p.id, limpo);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.roi_pesquisa_responder(text, jsonb) to anon, authenticated;

-- ---------- 4. Leitura para as telas do RH ----------
-- empresas que a pessoa acompanha (RH) ou todas as que já tiveram turma ou programa (administração)
create or replace function public.roi_minhas_empresas() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'marca', e.marca) order by e.nome), '[]'::jsonb)
    from empresas e
   where (eh_admin() and (exists (select 1 from turmas t where t.empresa_id = e.id) or exists (select 1 from programas p where p.empresa_id = e.id)
                          or exists (select 1 from roi_acordos a where a.empresa_id = e.id)))
      or eh_rh_da_empresa(e.id);
$$;
revoke all on function public.roi_minhas_empresas() from anon;

-- trilhas e mentorias da Mentorei de uma empresa, para ligar ao acordo (o RH não lê turmas nem programas direto)
create or replace function public.roi_treinamentos_da_empresa(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (eh_admin() or eh_rh_da_empresa(p_empresa)) then raise exception 'Sem permissão para esta empresa.'; end if;
  return jsonb_build_object(
    'trilhas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'status', t.status, 'inicio', t.inicio, 'fim', t.fim_previsto,
        'previstos', t.participantes_previstos,
        'alunos', (select count(*) from turma_alunos a where a.turma_id = t.id and a.ativo),
        'primeiro', (select min(m.data_hora) from modulos m where m.turma_id = t.id),
        'ultimo', (select max(m.data_hora) from modulos m where m.turma_id = t.id),
        'modulos', (select count(*) from modulos m where m.turma_id = t.id),
        'horas', (select round(coalesce(sum(coalesce(m.duracao_min, 180)), 0) / 60.0, 1) from modulos m where m.turma_id = t.id),
        'presentes_max', (select max(m.participantes_presentes) from modulos m where m.turma_id = t.id)
      ) order by t.inicio desc nulls last), '[]'::jsonb) from turmas t where t.empresa_id = p_empresa),
    'programas', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'nome', pr.nome, 'status', pr.status, 'inicio', pr.inicio, 'fim', pr.fim_previsto,
        'mentorados', (select count(*) from mentorados mt where mt.programa_id = pr.id and mt.status in ('ativo', 'concluido', 'pausado')),
        'horas', round(coalesce(pr.sessoes_por_mentorado, 0) * coalesce(pr.duracao_min, 60) / 60.0, 1)
      ) order by pr.inicio desc nulls last), '[]'::jsonb) from programas pr where pr.empresa_id = p_empresa));
end $$;
revoke all on function public.roi_treinamentos_da_empresa(uuid) from anon;

-- Os "andares" do treinamento que a plataforma já conhece: participação, satisfação e intenção de usar no trabalho.
-- Notas e respostas só com 3 ou mais (avaliação anônima). Nada de comentários, nomes ou anotações.
create or replace function public.roi_dados_treinamento(p_acordo uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a roi_acordos;
begin
  if not pode_ver_roi(p_acordo) then raise exception 'Sem permissão para este acordo.'; end if;
  select * into a from roi_acordos where id = p_acordo;
  if a.turma_id is not null then
    return jsonb_build_object('tipo', 'trilha',
      'turma', (select jsonb_build_object('nome', t.nome, 'status', t.status, 'previstos', t.participantes_previstos,
          'alunos', (select count(*) from turma_alunos x where x.turma_id = t.id and x.ativo)) from turmas t where t.id = a.turma_id),
      'modulos', (select coalesce(jsonb_agg(jsonb_build_object('numero', m.numero, 'titulo', m.titulo, 'data_hora', m.data_hora, 'duracao_min', m.duracao_min,
          'realizado', m.data_hora is not null and m.data_hora + make_interval(mins => coalesce(m.duracao_min, 180)) <= now(),
          'presentes', case when exists (select 1 from presencas p where p.modulo_id = m.id)
                            then (select count(*) from presencas p join turma_alunos x on x.id = p.turma_aluno_id where p.modulo_id = m.id and p.presente and x.ativo)
                            else m.participantes_presentes end,
          'avaliacoes', (select count(*) from avaliacoes v where v.modulo_id = m.id)
        ) order by m.numero), '[]'::jsonb) from modulos m where m.turma_id = a.turma_id),
      'avaliacao', (select case when count(*) >= 3 then jsonb_build_object('n', count(*),
          'geral', round(avg(v.geral)::numeric, 1),
          'nps_n', count(v.nps), 'promotores', count(*) filter (where v.nps >= 9), 'detratores', count(*) filter (where v.nps <= 6),
          'aplicar_n', count(v.aplicar), 'aplicar_boa', count(*) filter (where v.aplicar in ('boa_parte', 'quase_tudo')),
          'aprendeu_n', count(v.aprendeu), 'aprendeu_bastante', count(*) filter (where v.aprendeu in ('bastante', 'muito')))
        else jsonb_build_object('n', count(*)) end
        from avaliacoes v join modulos m on m.id = v.modulo_id where m.turma_id = a.turma_id));
  elsif a.programa_id is not null then
    return jsonb_build_object('tipo', 'mentoria',
      'programa', (select jsonb_build_object('nome', pr.nome, 'status', pr.status, 'sessoes_por_mentorado', pr.sessoes_por_mentorado) from programas pr where pr.id = a.programa_id),
      'mentorados', (select count(*) from mentorados mt where mt.programa_id = a.programa_id and mt.status in ('ativo', 'concluido', 'pausado')),
      'realizadas', (select count(*) from sessoes s join mentorados mt on mt.id = s.mentorado_id where mt.programa_id = a.programa_id and s.situacao = 'realizada'),
      'faltas', (select count(*) from sessoes s join mentorados mt on mt.id = s.mentorado_id where mt.programa_id = a.programa_id and s.situacao in ('falta_avisada', 'falta_sem_aviso')),
      'avaliacao', (select case when count(*) >= 3 then jsonb_build_object('n', count(*), 'geral', round(avg(v.nota)::numeric, 1)) else jsonb_build_object('n', count(*)) end
        from avaliacoes_sessao v join sessoes s on s.id = v.sessao_id join mentorados mt on mt.id = s.mentorado_id where mt.programa_id = a.programa_id));
  end if;
  return jsonb_build_object('tipo', 'externo');
end $$;
revoke all on function public.roi_dados_treinamento(uuid) from anon;

select 'ok' as roi_dos_treinamentos;
