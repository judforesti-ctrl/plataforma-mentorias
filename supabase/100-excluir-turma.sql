-- 100 · Excluir turma com motivo (pedido da Juliana, 18/12/2026)
-- A Cintia e as sócias (administração) excluem uma turma inteira pela página da turma. O motivo é obrigatório e fica
-- registrado em turmas_excluidas: quem excluiu, quando, o que a turma tinha (resumo) e uma CÓPIA de tudo o que o banco
-- apagou ou desligou junto (retrato), para devolver se alguém excluir por engano. Os arquivos (slides, fotos, envios dos
-- alunos) continuam guardados na pasta. O plano financeiro da turma NÃO é apagado: continua no Financeiro, ganha o
-- registro nas observações e, se ainda tiver parcela em aberto ou nota sem pagamento, vai para Financeiro → Conferir.
-- Pode rodar de novo.

create table if not exists public.turmas_excluidas (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null,
  nome text not null,
  empresa_id uuid,
  empresa_nome text,
  motivo text not null,
  excluida_em timestamptz not null default now(),
  excluida_por uuid,
  excluida_por_nome text,
  resumo jsonb not null default '{}'::jsonb,
  retrato jsonb not null default '{}'::jsonb
);
create index if not exists turmas_excluidas_em on public.turmas_excluidas (excluida_em desc);
alter table public.turmas_excluidas enable row level security;
-- a administração lê; ninguém grava, muda ou apaga pela tela (só a função excluir_turma grava)
drop policy if exists admin_ler on public.turmas_excluidas;
create policy admin_ler on public.turmas_excluidas for select to authenticated using (eh_admin());
revoke insert, update, delete on public.turmas_excluidas from anon, authenticated;

-- O que a turma tem hoje: a janela mostra antes de excluir e a exclusão guarda.
create or replace function public.resumo_turma_para_excluir(p_turma uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  if not eh_admin() then raise exception 'Só a administração exclui turmas.'; end if;
  select jsonb_build_object(
      'modulos', count(*),
      'realizados', count(*) filter (where m.data_hora < now()),
      'futuros', count(*) filter (where m.data_hora >= now()),
      'sem_data', count(*) filter (where m.data_hora is null),
      'com_percepcoes', count(*) filter (where m.percepcoes_em is not null))
    into v from modulos m where m.turma_id = p_turma;
  return v || jsonb_build_object(
    'mentores', (select coalesce(jsonb_agg(distinct p.nome), '[]'::jsonb) from modulo_mentores mm
                   join modulos m on m.id = mm.modulo_id join perfis p on p.id = mm.mentor_id where m.turma_id = p_turma),
    'arquivos', (select count(*) from modulo_arquivos a join modulos m on m.id = a.modulo_id where m.turma_id = p_turma),
    'alunos', (select count(*) from turma_alunos where turma_id = p_turma),
    'presencas', (select count(*) from presencas pr join modulos m on m.id = pr.modulo_id where m.turma_id = p_turma),
    'envios', (select count(*) from entregas e join turma_alunos ta on ta.id = e.turma_aluno_id where ta.turma_id = p_turma),
    'respostas_ferramentas', (select count(*) from testes_alunos where turma_id = p_turma),
    'avaliacoes', (select count(*) from avaliacoes a
                    where a.turma_id = p_turma or a.modulo_id in (select id from modulos where turma_id = p_turma)),
    'certificados', (select count(*) from cert_certificados c join cert_pastas cp on cp.id = c.pasta_id where cp.turma_id = p_turma),
    'vendas', (select count(*) from oportunidades where turma_id = p_turma),
    'planos', (select count(*) from fin_planos where turma_id = p_turma),
    'em_aberto', (select coalesce(sum(r.valor), 0) from fin_receber r join fin_planos fp on fp.id = r.plano_id
                   where fp.turma_id = p_turma and r.situacao = 'aberto'),
    'faturado', (select coalesce(sum(r.valor), 0) from fin_receber r join fin_planos fp on fp.id = r.plano_id
                  where fp.turma_id = p_turma and r.situacao = 'faturado'),
    'recebido', (select coalesce(sum(coalesce(r.valor_recebido, r.valor)), 0) from fin_receber r join fin_planos fp on fp.id = r.plano_id
                  where fp.turma_id = p_turma and r.situacao = 'recebido'),
    'despesas', (select count(*) from fin_despesas where turma_id = p_turma));
end $$;

revoke all on function public.resumo_turma_para_excluir(uuid) from public, anon;
grant execute on function public.resumo_turma_para_excluir(uuid) to authenticated;

-- Exclui a turma de uma vez (tudo ou nada).
create or replace function public.excluir_turma(p_turma uuid, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t turmas%rowtype;
  v_motivo text := nullif(regexp_replace(trim(coalesce(p_motivo, '')), '\s+', ' ', 'g'), '');
  v_frase text;
  v_quem text := (select nome from perfis where id = auth.uid());
  v_empresa text;
  v_resumo jsonb;
  v_ligados jsonb := '{}'::jsonb;
  v_mods uuid[];
  v_alunos uuid[];
  v_arqs uuid[];
  v_ids uuid[];
  v_linhas jsonb;
  v_id uuid;
  v_recado text;
  f record;
begin
  if not eh_admin() then raise exception 'Só a administração exclui turmas.'; end if;
  if v_motivo is null or char_length(v_motivo) < 10 then
    raise exception 'Escreva o motivo da exclusão (pelo menos uma frase curta).';
  end if;
  select * into t from turmas where id = p_turma for update;
  if not found then raise exception 'Turma não encontrada (talvez alguém já tenha excluído).'; end if;
  select nome into v_empresa from empresas where id = t.empresa_id;
  v_resumo := resumo_turma_para_excluir(p_turma);

  select coalesce(array_agg(id), '{}') into v_mods from modulos where turma_id = p_turma;
  select coalesce(array_agg(id), '{}') into v_alunos from turma_alunos where turma_id = p_turma;
  select coalesce(array_agg(id), '{}') into v_arqs from modulo_arquivos where modulo_id = any(v_mods);

  -- cópia de tudo o que o banco apaga (cascade) ou desliga (set null) junto com a turma, os módulos, os alunos e os
  -- arquivos dos módulos. Lido das regras do próprio banco: tabela nova ligada à turma entra sozinha.
  for f in
    select c.conrelid::regclass as tabela, a.attname as coluna, c.confrelid::regclass::text as pai, c.confdeltype::text as tipo
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and cardinality(c.conkey) = 1
       and c.confrelid in ('public.turmas'::regclass, 'public.modulos'::regclass, 'public.turma_alunos'::regclass, 'public.modulo_arquivos'::regclass)
  loop
    v_ids := case f.pai when 'turmas' then array[p_turma] when 'modulos' then v_mods when 'turma_alunos' then v_alunos else v_arqs end;
    continue when cardinality(v_ids) = 0;
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from %s x where x.%I = any($1)', f.tabela, f.coluna)
      into v_linhas using v_ids;
    continue when jsonb_array_length(v_linhas) = 0;
    v_ligados := v_ligados || jsonb_build_object(f.tabela::text || '.' || f.coluna, jsonb_build_object(
      'ao_apagar', case f.tipo when 'c' then 'apagado' when 'n' then 'desligado' else f.tipo end, 'linhas', v_linhas));
  end loop;

  -- Financeiro: o plano fica (o banco só tira a ligação com a turma) e ganha o registro; com valor em aberto, vai para Conferir
  v_frase := regexp_replace(v_motivo, '[[:space:].]+$', '');
  v_recado := format('Turma "%s" excluída em %s por %s. Motivo: %s.', t.nome,
    to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'), coalesce(v_quem, 'administração'), v_frase);
  update fin_planos fp set
      observacoes = concat_ws(E'\n', nullif(fp.observacoes, ''), v_recado),
      conferir = case when exists (select 1 from fin_receber r where r.plano_id = fp.id and r.situacao in ('aberto', 'faturado'))
                      then concat_ws(' ', nullif(fp.conferir, ''), v_recado || ' Ver o que fazer com o que ficou em aberto (parcela sem nota ou nota sem pagamento).')
                      else fp.conferir end,
      atualizado_em = now()
   where fp.turma_id = p_turma;

  insert into turmas_excluidas (turma_id, nome, empresa_id, empresa_nome, motivo, excluida_por, excluida_por_nome, resumo, retrato)
  values (p_turma, t.nome, t.empresa_id, v_empresa, v_motivo, auth.uid(), v_quem, v_resumo,
          jsonb_build_object('turma', to_jsonb(t), 'ligados', v_ligados))
  returning id into v_id;

  insert into historico (perfil_id, acao, tabela, registro_id, antes, depois)
  values (auth.uid(), 'excluir_turma', 'turmas', p_turma::text, to_jsonb(t),
          jsonb_build_object('motivo', v_motivo, 'registro', v_id, 'resumo', v_resumo));

  delete from turmas where id = p_turma;

  return jsonb_build_object('registro', v_id, 'resumo', v_resumo);
end $$;

revoke all on function public.excluir_turma(uuid, text) from public, anon;
grant execute on function public.excluir_turma(uuid, text) to authenticated;
