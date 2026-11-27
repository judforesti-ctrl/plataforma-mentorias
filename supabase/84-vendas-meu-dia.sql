-- Vendas: "Meu dia" do vendedor e clientes inativos pela regra dos 90 dias (pedido da Juliana, 27/11/2026).
-- 1) situacao_clientes(): a situação automática de cada empresa, calculada no banco (uma regra só para telas e servidor):
--    CLIENTE ATIVO   = comprou nos últimos 90 dias (nota fiscal da planilha, nota emitida no Financeiro, aula de turma
--                      nos últimos 90 dias ou marcada para frente, venda fechada) OU tem programa de mentoria em andamento
--                      OU turma ainda não concluída sem nenhuma data (planejada).
--    CLIENTE INATIVO = já comprou alguma vez e nada disso acontece hoje (no banco continua 'ex_cliente').
--    NUNCA FOI       = nunca comprou.
--    A situação escolhida à mão na ficha da empresa (empresas.situacao) continua valendo por cima da automática.
-- 2) atualizar_clientes_inativos(): todo cliente inativo sem conversa aberta entra em "A prospectar" na lista
--    "Clientes inativos"; quem voltou a comprar sai de lá (só o que a plataforma criou e ninguém mexeu). Roda todo dia às 8h
--    (vendas-lembrete), ao abrir o "Meu dia" e depois de importar notas fiscais.
-- 3) configuracoes 'vendas_dia': metas do dia (clientes inativos e prospecção por pessoa) e quem cuida dos inativos.
-- 4) importar_notas_fiscais completa as notas já gravadas quando a planilha é importada de novo.
-- Pode rodar de novo sem problema. Precisa dos scripts 19, 23, 32 e 52.

create or replace function public.situacao_clientes()
returns table (empresa_id uuid, situacao text, ultima_compra date, comprando boolean)
language plpgsql stable security definer set search_path = public as $$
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
              when exists (select 1 from andamento a where a.emp = e.id) or r.ultima >= (now() at time zone 'America/Sao_Paulo')::date - 90 then 'ativa'
              when exists (select 1 from ja where ja.emp = e.id) then 'ex_cliente'
              else 'nunca' end,
         least(r.ultima, (now() at time zone 'America/Sao_Paulo')::date),
         exists (select 1 from andamento a where a.emp = e.id) or coalesce(r.ultima >= (now() at time zone 'America/Sao_Paulo')::date - 90, false)
    from empresas e left join resumo r on r.emp = e.id;
end $$;

create or replace function public.atualizar_clientes_inativos()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s record; op uuid; v_resp uuid; v_qtd integer; v_total numeric; v_ult date;
  novos integer := 0; mudaram integer := 0; sairam integer := 0; n integer;
begin
  -- a administração (pela tela) ou o servidor (função agendada, sem login)
  if auth.uid() is not null and not eh_admin() then raise exception 'Só a administração atualiza a lista de clientes inativos.'; end if;
  select nullif(valor->>'responsavel_inativos', '')::uuid into v_resp from configuracoes where chave = 'vendas_dia';

  for s in select * from situacao_clientes() loop
    if s.situacao = 'ex_cliente' then
      -- "Cliente sem nome (nota N)": não dá para prospectar até alguém completar o nome
      if exists (select 1 from empresas where id = s.empresa_id and nome ilike 'Cliente sem nome%') then continue; end if;
      if exists (select 1 from oportunidades where empresa_id = s.empresa_id and etapa = 'prospectar' and lista = 'Clientes inativos') then continue; end if;
      -- já estava em A prospectar por outra lista (ex.: a lista do Banco Central): muda para Clientes inativos
      update oportunidades set lista = 'Clientes inativos', origem = coalesce(origem, 'Cliente antigo'), responsavel_id = coalesce(responsavel_id, v_resp)
       where empresa_id = s.empresa_id and etapa = 'prospectar' and (lista is null or lista <> 'Cadastro repetido');
      get diagnostics n = row_count;
      if n > 0 then mudaram := mudaram + 1; continue; end if;
      -- já em conversa (qualquer oportunidade aberta): fica onde está
      if exists (select 1 from oportunidades where empresa_id = s.empresa_id and etapa not in ('fechado', 'perdido')) then continue; end if;
      insert into oportunidades (empresa_id, titulo, servico, etapa, origem, lista, responsavel_id)
      values (s.empresa_id, 'Nova contratação', 'treinamento', 'prospectar', 'Cliente antigo', 'Clientes inativos', v_resp)
      returning id into op;
      select coalesce(n2.qtd_notas, 0), coalesce(n2.total_notas, 0) into v_qtd, v_total from (select 1) x left join empresa_notas n2 on n2.empresa_id = s.empresa_id;
      v_ult := s.ultima_compra;
      insert into interacoes (oportunidade_id, tipo, texto) values (op, 'sistema',
        'Entrou em Clientes inativos: sem compra nos últimos 90 dias.'
        || coalesce(' Última compra em ' || to_char(v_ult, 'DD/MM/YYYY') || '.', '')
        || case when v_qtd > 0 then ' ' || v_qtd || case when v_qtd = 1 then ' nota fiscal' else ' notas fiscais' end || ' · R$ '
             || replace(replace(replace(to_char(v_total, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.') || '.' else '' end);
      novos := novos + 1;
    elsif s.situacao = 'ativa' then
      -- voltou a comprar: sai de "Clientes inativos" o que a plataforma pôs lá e ninguém mexeu
      delete from oportunidades o where o.empresa_id = s.empresa_id and o.etapa = 'prospectar' and o.lista = 'Clientes inativos'
         and o.proximo_contato_em is null and not exists (select 1 from interacoes i where i.oportunidade_id = o.id and i.tipo <> 'sistema');
      get diagnostics n = row_count;
      sairam := sairam + n;
    end if;
  end loop;
  insert into configuracoes (chave, valor) values ('clientes_inativos', jsonb_build_object('em', now(), 'novos', novos, 'mudaram', mudaram, 'sairam', sairam))
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
  return jsonb_build_object('novos', novos, 'mudaram', mudaram, 'sairam', sairam);
end $$;

-- metas do dia (podem ser mudadas na tela "Meu dia"): por pessoa, com um padrão para quem não tem
insert into configuracoes (chave, valor)
values ('vendas_dia', jsonb_build_object('padrao', jsonb_build_object('inativos', 5, 'prospeccao', 10), 'pessoas', '{}'::jsonb, 'responsavel_inativos', null))
on conflict (chave) do nothing;

-- 4) Importar notas fiscais (mesma função do script 32): importar de novo a planilha agora também COMPLETA o que faltava nas notas
--    já gravadas (descrição, impostos, código de verificação, endereço), sem trocar nada que já estava lá. Em 27/11/2026 as notas
--    de 2019 a 2026 entraram pelo Claude só com número, data, valor e a descrição da última nota de cada cliente; importar a
--    planilha pelo botão "Importar notas fiscais" completa o resto.
create or replace function public.importar_notas_fiscais(itens jsonb, fonte text default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  it jsonb; n jsonb; c jsonb; emp uuid; v_todas boolean; op uuid; v_nome text; v_cnpj text; v_raiz text; v_email text;
  novas_notas integer; n_fora integer; v_ult date; v_total numeric; v_qtd integer;
  novas integer := 0; ligadas integer := 0; notas integer := 0; contatos_novos integer := 0; ja integer := 0;
  inativos integer := 0; mudaram_lista integer := 0; sairam integer := 0;
begin
  if not eh_admin() then raise exception 'Só a administração importa notas fiscais.'; end if;
  for it in select value from jsonb_array_elements(itens) loop
    -- todas as notas já importadas antes: só completa o que faltava nelas (script 84) e confere a lista
    v_todas := not exists (select 1 from jsonb_array_elements(it->'notas') x
                           where not exists (select 1 from notas_fiscais f where f.numero = (x->>'numero')::int));
    -- empresa que já recebeu notas deste cliente (vale mesmo se o nome ou o CNPJ foi mudado na plataforma)
    select f.empresa_id into emp from notas_fiscais f join jsonb_array_elements(it->'notas') x on f.numero = (x->>'numero')::int
     where f.empresa_id is not null order by f.emissao desc limit 1;
    if v_todas then
      if emp is null then continue; end if;
      ja := ja + 1;
      for n in select value from jsonb_array_elements(it->'notas') loop
        update notas_fiscais set
          descricao = coalesce(descricao, nullif(n->>'descricao', '')), valor_liquido = coalesce(valor_liquido, nullif(n->>'valor_liquido', '')::numeric),
          iss = coalesce(iss, nullif(n->>'iss', '')::numeric), pis = coalesce(pis, nullif(n->>'pis', '')::numeric), cofins = coalesce(cofins, nullif(n->>'cofins', '')::numeric),
          inss = coalesce(inss, nullif(n->>'inss', '')::numeric), ir = coalesce(ir, nullif(n->>'ir', '')::numeric), csll = coalesce(csll, nullif(n->>'csll', '')::numeric),
          codigo_verificacao = coalesce(codigo_verificacao, nullif(n->>'codigo_verificacao', '')), endereco = coalesce(endereco, nullif(n->>'endereco', '')),
          cidade = coalesce(cidade, nullif(n->>'cidade', '')), uf = coalesce(uf, nullif(n->>'uf', '')), cep = coalesce(cep, nullif(n->>'cep', '')),
          telefone = coalesce(telefone, nullif(n->>'telefone', '')), email = coalesce(email, nullif(n->>'email', ''))
        where numero = (n->>'numero')::int;
      end loop;
    else
      v_cnpj := nullif(trim(coalesce(it->>'cnpj', '')), '');
      v_raiz := case when length(regexp_replace(coalesce(v_cnpj, ''), '\D', '', 'g')) = 14 then left(regexp_replace(v_cnpj, '\D', '', 'g'), 8) end;
      emp := coalesce(emp, nullif(it->>'empresa_id', '')::uuid);
      -- mesmo CNPJ (ou matriz/filial: mesma raiz de 8 números) = mesma empresa
      if emp is null and v_cnpj is not null then
        select id into emp from empresas
         where regexp_replace(coalesce(cnpj, ''), '\D', '', 'g') = regexp_replace(v_cnpj, '\D', '', 'g')
            or (v_raiz is not null and length(regexp_replace(coalesce(cnpj, ''), '\D', '', 'g')) = 14 and left(regexp_replace(cnpj, '\D', '', 'g'), 8) = v_raiz)
         order by (regexp_replace(coalesce(cnpj, ''), '\D', '', 'g') = regexp_replace(v_cnpj, '\D', '', 'g')) desc limit 1;
      end if;
      if emp is not null then
        update empresas set
          cnpj = coalesce(cnpj, case when v_cnpj is not null and not exists (select 1 from empresas x where x.cnpj = v_cnpj) then v_cnpj end),
          razao_social = coalesce(razao_social, nullif(it->>'razao_social', '')),
          tipo = coalesce(tipo, nullif(it->>'tipo', '')),
          sistema = coalesce(sistema, nullif(it->>'sistema', '')),
          telefone = coalesce(telefone, nullif(it->>'telefone', '')),
          email = coalesce(email, nullif(it->>'email', '')),
          cidade = coalesce(cidade, nullif(it->>'cidade', '')),
          uf = coalesce(uf, nullif(it->>'uf', '')),
          endereco = coalesce(endereco, nullif(it->>'endereco', '')),
          cep = coalesce(cep, nullif(it->>'cep', '')),
          observacoes = case when nullif(it->>'observacoes', '') is null or position(it->>'observacoes' in coalesce(observacoes, '')) > 0 then observacoes
                             else concat_ws(E'\n', observacoes, it->>'observacoes') end
        where id = emp;
        ligadas := ligadas + 1;
      else
        v_nome := left(trim(coalesce(it->>'nome', '')), 200);
        if v_nome = '' then v_nome := 'Cliente sem nome'; end if;
        if exists (select 1 from empresas where lower(nome) = lower(v_nome)) then
          v_nome := v_nome || coalesce(' (' || nullif(concat_ws('/', nullif(it->>'cidade', ''), nullif(it->>'uf', '')), '') || ')', '');
        end if;
        if exists (select 1 from empresas where lower(nome) = lower(v_nome)) then
          v_nome := v_nome || ' · ' || coalesce(v_cnpj, left(md5(random()::text), 6));
        end if;
        insert into empresas (nome, tipo, cnpj, razao_social, sistema, telefone, email, cidade, uf, endereco, cep, origem, observacoes)
        values (v_nome, nullif(it->>'tipo', ''), v_cnpj, nullif(it->>'razao_social', ''), nullif(it->>'sistema', ''), nullif(it->>'telefone', ''),
                nullif(it->>'email', ''), nullif(it->>'cidade', ''), nullif(it->>'uf', ''), nullif(it->>'endereco', ''), nullif(it->>'cep', ''),
                'Cliente antigo', nullif(it->>'observacoes', ''))
        returning id into emp;
        novas := novas + 1;
      end if;

      -- notas (número repetido é pulado)
      for n in select value from jsonb_array_elements(it->'notas') loop
        insert into notas_fiscais (numero, emissao, empresa_id, cnpj, razao_social, descricao, valor, valor_liquido, iss, pis, cofins, inss, ir, csll,
                                   codigo_verificacao, endereco, cidade, uf, cep, telefone, email)
        values ((n->>'numero')::int, (n->>'emissao')::date, emp, nullif(n->>'cnpj', ''), nullif(n->>'razao_social', ''), nullif(n->>'descricao', ''),
                nullif(n->>'valor', '')::numeric, nullif(n->>'valor_liquido', '')::numeric, nullif(n->>'iss', '')::numeric, nullif(n->>'pis', '')::numeric,
                nullif(n->>'cofins', '')::numeric, nullif(n->>'inss', '')::numeric, nullif(n->>'ir', '')::numeric, nullif(n->>'csll', '')::numeric,
                nullif(n->>'codigo_verificacao', ''), nullif(n->>'endereco', ''), nullif(n->>'cidade', ''), nullif(n->>'uf', ''), nullif(n->>'cep', ''),
                nullif(n->>'telefone', ''), nullif(n->>'email', ''))
        on conflict (numero) do nothing;
        get diagnostics novas_notas = row_count;
        notas := notas + novas_notas;
      end loop;

      -- pessoas que receberam a nota (e-mail com nome): viram contatos, sem repetir e-mail
      for c in select value from jsonb_array_elements(coalesce(it->'contatos', '[]'::jsonb)) loop
        v_email := lower(nullif(trim(c->>'email'), ''));
        if v_email is null or exists (select 1 from contatos where empresa_id = emp and lower(email) = v_email) then continue; end if;
        insert into contatos (empresa_id, nome, email, observacoes)
        values (emp, left(coalesce(nullif(trim(c->>'nome'), ''), v_email), 120), v_email, 'Veio das notas fiscais (e-mail que recebeu a nota). Confirmar nome e cargo.');
        contatos_novos := contatos_novos + 1;
      end loop;
    end if;

    select n.ultima_nota_em, coalesce(n.total_notas, 0), coalesce(n.qtd_notas, 0) into v_ult, v_total, v_qtd
      from (select 1) x left join empresa_notas n on n.empresa_id = emp;
    if coalesce((it->>'ativo')::boolean, false) then
      -- cliente ativo: tira de "A prospectar" o que só estava lá por causa de uma lista (nada registrado por ninguém)
      delete from oportunidades o where o.empresa_id = emp and o.etapa = 'prospectar' and o.proximo_contato_em is null
        and not exists (select 1 from interacoes i where i.oportunidade_id = o.id and i.tipo <> 'sistema');
      get diagnostics n_fora = row_count;
      sairam := sairam + n_fora;
    else
      if exists (select 1 from oportunidades where empresa_id = emp and lista = 'Clientes inativos') then continue; end if;
      update oportunidades set lista = 'Clientes inativos', origem = coalesce(origem, 'Cliente antigo')
       where empresa_id = emp and etapa = 'prospectar';
      if found then mudaram_lista := mudaram_lista + 1; continue; end if;
      -- já em conversa, ou com programa/turma em andamento: fica onde está
      if exists (select 1 from oportunidades where empresa_id = emp and etapa not in ('fechado', 'perdido'))
         or exists (select 1 from programas where empresa_id = emp and status <> 'concluido')
         or exists (select 1 from turmas where empresa_id = emp and status <> 'concluida') then continue; end if;
      insert into oportunidades (empresa_id, titulo, servico, etapa, origem, lista, responsavel_id)
      values (emp, 'Nova contratação', 'treinamento', 'prospectar', 'Cliente antigo', 'Clientes inativos', nullif(it->>'responsavel_id', '')::uuid)
      returning id into op;
      insert into interacoes (oportunidade_id, tipo, texto) values (op, 'sistema',
        'Entrou em Clientes inativos' || coalesce(' · ' || nullif(fonte, ''), '') || '. Última nota fiscal em ' || to_char(v_ult, 'DD/MM/YYYY')
        || ' · ' || v_qtd || case when v_qtd = 1 then ' nota' else ' notas' end || ' · R$ ' || replace(replace(replace(to_char(v_total, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.') || '.');
      inativos := inativos + 1;
    end if;
  end loop;
  return jsonb_build_object('novas', novas, 'ligadas', ligadas, 'notas', notas, 'contatos', contatos_novos, 'ja_importadas', ja,
                            'inativos', inativos, 'mudaram_lista', mudaram_lista, 'sairam', sairam);
end $$;

revoke execute on function public.situacao_clientes() from public, anon;
grant execute on function public.situacao_clientes() to authenticated, service_role;
revoke execute on function public.atualizar_clientes_inativos() from public, anon;
grant execute on function public.atualizar_clientes_inativos() to authenticated, service_role;

notify pgrst, 'reload schema';
