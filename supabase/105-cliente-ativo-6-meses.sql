-- 105 · Cliente ativo = comprou nos últimos 6 MESES (decisão da Juliana, 18/12/2026: "nossos clientes que compraram nos últimos 6 meses
-- são clientes ativos"; desde o script 84, em 27/11/2026, eram 90 dias). A mesma regra está nas telas em public/assets/cliente-ativo.js.
-- Também: quem volta a ser cliente ativo sai dos funis "Clientes inativos…" (status 'removido', com o motivo; nada é apagado), para não
-- receber os e-mails de "vamos voltar a conversar".
-- Pode rodar de novo sem estragar nada.

create or replace function public.situacao_clientes()
 returns table(empresa_id uuid, situacao text, ultima_compra date, comprando boolean)
 language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  corte date := ((now() at time zone 'America/Sao_Paulo')::date - interval '6 months')::date;
begin
  if auth.uid() is not null and not eh_admin() then raise exception 'Só a administração vê a situação dos clientes.'; end if;
  return query
  with compras as (
    select n.empresa_id as emp, n.emissao as dia from notas_fiscais n where n.empresa_id is not null
    union all
    select coalesce(r.empresa_id, p.empresa_id, t.empresa_id, g.empresa_id), r.nota_emitida_em
      from fin_receber r left join fin_planos p on p.id = r.plano_id left join turmas t on t.id = p.turma_id left join programas g on g.id = p.programa_id
     where r.nota_emitida_em is not null and r.situacao <> 'cancelado'
    union all
    select t.empresa_id, (m.data_hora at time zone 'America/Sao_Paulo')::date from modulos m join turmas t on t.id = m.turma_id where m.data_hora is not null
    union all
    select o.empresa_id, (o.fechado_em at time zone 'America/Sao_Paulo')::date from oportunidades o where o.etapa = 'fechado' and o.fechado_em is not null
  ), resumo as (
    select c.emp, max(c.dia) as ultima from compras c where c.emp is not null group by c.emp
  ), andamento as (
    select g.empresa_id as emp from programas g where g.status not in ('concluido', 'desligado', 'suspenso')
    union
    select t.empresa_id from turmas t where t.status <> 'concluida' and not exists (select 1 from modulos m where m.turma_id = t.id and m.data_hora is not null)
  ), ja as (
    select resumo.emp from resumo union select programas.empresa_id from programas union select turmas.empresa_id from turmas
  )
  select e.id,
         case when e.situacao is not null then e.situacao
              when exists (select 1 from andamento a where a.emp = e.id) or r.ultima >= corte then 'ativa'
              when exists (select 1 from ja where ja.emp = e.id) then 'ex_cliente'
              else 'nunca' end,
         least(r.ultima, (now() at time zone 'America/Sao_Paulo')::date),
         exists (select 1 from andamento a where a.emp = e.id) or coalesce(r.ultima >= corte, false)
    from empresas e left join resumo r on r.emp = e.id;
end $function$;

create or replace function public.atualizar_clientes_inativos()
 returns jsonb
 language plpgsql security definer set search_path to 'public'
as $function$
declare
  s record; op uuid; v_resp uuid; v_qtd integer; v_total numeric; v_ult date;
  novos integer := 0; mudaram integer := 0; sairam integer := 0; fora_funil integer := 0; n integer;
begin
  if auth.uid() is not null and not eh_admin() then raise exception 'Só a administração atualiza a lista de clientes inativos.'; end if;
  select nullif(valor->>'responsavel_inativos', '')::uuid into v_resp from configuracoes where chave = 'vendas_dia';

  for s in select * from situacao_clientes() loop
    if s.situacao = 'ex_cliente' then
      if exists (select 1 from empresas where id = s.empresa_id and nome ilike 'Cliente sem nome%') then continue; end if;
      if exists (select 1 from oportunidades where empresa_id = s.empresa_id and etapa = 'prospectar' and lista = 'Clientes inativos') then continue; end if;
      update oportunidades set lista = 'Clientes inativos', origem = coalesce(origem, 'Cliente antigo'), responsavel_id = coalesce(responsavel_id, v_resp)
       where empresa_id = s.empresa_id and etapa = 'prospectar' and (lista is null or lista <> 'Cadastro repetido');
      get diagnostics n = row_count;
      if n > 0 then mudaram := mudaram + 1; continue; end if;
      if exists (select 1 from oportunidades where empresa_id = s.empresa_id and etapa not in ('fechado', 'perdido')) then continue; end if;
      insert into oportunidades (empresa_id, titulo, servico, etapa, origem, lista, responsavel_id)
      values (s.empresa_id, 'Nova contratação', 'treinamento', 'prospectar', 'Cliente antigo', 'Clientes inativos', v_resp)
      returning id into op;
      select coalesce(n2.qtd_notas, 0), coalesce(n2.total_notas, 0) into v_qtd, v_total from (select 1) x left join empresa_notas n2 on n2.empresa_id = s.empresa_id;
      v_ult := s.ultima_compra;
      insert into interacoes (oportunidade_id, tipo, texto) values (op, 'sistema',
        'Entrou em Clientes inativos: sem compra nos últimos 6 meses.'
        || coalesce(' Última compra em ' || to_char(v_ult, 'DD/MM/YYYY') || '.', '')
        || case when v_qtd > 0 then ' ' || v_qtd || case when v_qtd = 1 then ' nota fiscal' else ' notas fiscais' end || ' · R$ '
             || replace(replace(replace(to_char(v_total, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.') || '.' else '' end);
      novos := novos + 1;
    elsif s.situacao = 'ativa' then
      delete from oportunidades o where o.empresa_id = s.empresa_id and o.etapa = 'prospectar' and o.lista = 'Clientes inativos'
         and o.proximo_contato_em is null and not exists (select 1 from interacoes i where i.oportunidade_id = o.id and i.tipo <> 'sistema');
      get diagnostics n = row_count;
      sairam := sairam + n;
      -- voltou a comprar: sai dos funis de reativação (não recebe "vamos voltar a conversar")
      update funil_membros m set status = 'removido', saiu_em = now(),
             motivo = 'Voltou a ser cliente ativo (comprou nos últimos 6 meses).'
        from funis f
       where f.id = m.funil_id and f.nome ilike 'Clientes inativos%' and m.empresa_id = s.empresa_id and m.status in ('ativo', 'pausado');
      get diagnostics n = row_count;
      fora_funil := fora_funil + n;
    end if;
  end loop;
  insert into configuracoes (chave, valor) values ('clientes_inativos', jsonb_build_object('em', now(), 'novos', novos, 'mudaram', mudaram, 'sairam', sairam, 'fora_do_funil', fora_funil))
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
  return jsonb_build_object('novos', novos, 'mudaram', mudaram, 'sairam', sairam, 'fora_do_funil', fora_funil);
end $function$;
