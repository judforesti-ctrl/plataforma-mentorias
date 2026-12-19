-- 106 · Carteira de cada cliente (pedido da Juliana, 19/12/2026: "queremos colocar clientes nas carteiras das pessoas" e ver os
-- melhores clientes por carteira, segmento e estado). Cada cliente tem UMA dona da carteira (perfil da administração); vazio = sem
-- carteira. Quem escolhe: a administração (ficha da empresa em Vendas e Financeiro → Visão geral → Melhores clientes → "Ver por:
-- Carteira" → "Escolher a carteira"). Quando alguém ACEITA um cliente passado por outra pessoa (repasses, script 103), a carteira
-- do cliente passa para quem aceitou (se estava vazia ou era de quem passou).
-- Pode rodar de novo sem estragar nada.

alter table public.empresas add column if not exists carteira_id uuid references public.perfis(id) on delete set null;
comment on column public.empresas.carteira_id is 'Dona da carteira do cliente (perfil da administração). Vazio = sem carteira. Script 106.';
create index if not exists empresas_carteira_idx on public.empresas (carteira_id) where carteira_id is not null;

-- repasse aceito também muda a carteira do cliente
create or replace function public.responder_repasse(p_ids uuid[], p_aceitar boolean, p_resposta text DEFAULT NULL::text)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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
      if r.empresa_id is not null and to_regclass('public.conversas') is not null then
        execute 'update conversas set responsavel_id = $1 where empresa_id = $2 and situacao = ''aberta'' and (responsavel_id is null or responsavel_id = $3)'
          using r.para_id, r.empresa_id, r.de_id;
      end if;
      -- script 106: a carteira do cliente vai para quem aceitou (se estava vazia ou era de quem passou)
      if r.empresa_id is not null then
        update empresas set carteira_id = r.para_id
         where id = r.empresa_id and (carteira_id is null or carteira_id = r.de_id or carteira_id = r.pedido_por);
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
end $function$;
