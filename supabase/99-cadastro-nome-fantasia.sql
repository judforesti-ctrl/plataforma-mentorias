-- 99: o formulário que o cliente abre pelo link (cadastro.html) passa a mostrar o nome fantasia já cadastrado.
-- Pedido da Viviane (17/12/2026): "os clientes devem ser cadastrados pela razão social que vai constar na NF e devem ter um nome
-- fantasia". O nome fantasia é empresas.nome (o nome nas listas e relatórios); a razão social é empresas.razao_social.
-- A tela da equipe (telas/clientes.js) grava o nome fantasia em empresas.nome. Pode rodar de novo.
create or replace function public.cadastro_cliente_abrir(p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare c public.empresa_cadastro; e public.empresas;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into c from public.empresa_cadastro where token = p_token;
  if not found then return null; end if;
  select * into e from public.empresas where id = c.empresa_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'empresa', e.nome,
    'respondido_em', c.cliente_respondeu_em,
    'valores', jsonb_strip_nulls(jsonb_build_object('razao_social', e.razao_social, 'cnpj', e.cnpj, 'site', e.site,
      'telefone', e.telefone, 'email', e.email, 'cep', e.cep, 'cidade', e.cidade, 'uf', e.uf, 'tipo', e.tipo,
      'sistema', e.sistema, 'central', e.central, 'segmento', e.segmento))
      || coalesce(c.dados, '{}'::jsonb)
      || jsonb_strip_nulls(jsonb_build_object('nome_fantasia', case when e.nome ilike 'cliente sem nome%' then null else e.nome end))
      || coalesce(c.cliente_dados, '{}'::jsonb));
end $function$;
