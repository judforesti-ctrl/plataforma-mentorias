-- 110 · Dinamiquei grátis: o aviso do limite chega ANTES da aula (19/12/2026, pedido da Juliana)
-- Antes, quem entrava pelo celular só descobria que a aula estava cheia (ou sem aulas grátis no mês) depois de digitar o nome.
-- Agora a mesma conta do gatilho de entrada (script 109) fica numa função só, e aovivo_info (lida assim que o código é
-- digitado ou o QR code é lido) já diz se a sala recebe mais gente. Nada é apagado; pode rodar de novo.

-- ---------- a sala recebe mais uma pessoa? (a mesma regra do gatilho dinamiquei_entrada) ----------
create or replace function public.dinamiquei_lotacao(p_sessao uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.aovivo_sessoes; e public.dinamiquei_educadores; v_tot integer; v_usadas integer;
begin
  select * into s from public.aovivo_sessoes where id = p_sessao;
  if not found or s.educador_id is null then return null; end if;
  select * into e from public.dinamiquei_educadores where id = s.educador_id;
  if not found or e.plano <> 'gratis' then return null; end if;
  select count(*) into v_tot from public.aovivo_participantes where sessao_id = s.id;
  if v_tot >= e.limite_pessoas then
    return jsonb_build_object('motivo', 'cheia', 'limite_pessoas', e.limite_pessoas,
      'mensagem', 'Esta aula já está cheia: chegou a ' || e.limite_pessoas || ' pessoas, o limite do plano grátis do Dinamiquei. Avise quem está conduzindo a aula.');
  end if;
  if not exists (select 1 from public.dinamiquei_usos where sessao_id = s.id and dia = public.dinamiquei_hoje()) then
    select count(*) into v_usadas from public.dinamiquei_usos where educador_id = e.id and mes = public.dinamiquei_mes();
    if v_usadas >= e.limite_aulas and public.dinamiquei_presentes(s.id) >= 2 then
      return jsonb_build_object('motivo', 'sem_aulas', 'limite_aulas', e.limite_aulas,
        'mensagem', 'Esta aula ainda não pode receber a turma: quem conduz já usou as aulas grátis do Dinamiquei deste mês. Avise quem está conduzindo a aula.');
    end if;
  end if;
  return null;
end $$;
revoke all on function public.dinamiquei_lotacao(uuid) from public, anon, authenticated;

-- ---------- o celular lê isso assim que o código é digitado (antes do nome) ----------
create or replace function public.aovivo_info(p_codigo text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare s public.aovivo_sessoes; v_lot jsonb;
begin
  select * into s from public.aovivo_sessoes
   where codigo = regexp_replace(coalesce(p_codigo, ''), '\D', '', 'g') and fase <> 'encerrada'
   order by criado_em desc limit 1;
  if not found then raise exception 'Código não encontrado. Confira o número na tela da aula.'; end if;
  v_lot := public.dinamiquei_lotacao(s.id);
  return jsonb_build_object('titulo', s.titulo, 'modo_equipes', s.modo_equipes, 'equipes', to_jsonb(s.equipes),
    'lotada', v_lot is not null, 'aviso', v_lot->>'mensagem');
end $function$;
