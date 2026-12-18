-- 101 · Conversas do Comercial (pedido da Juliana, 18/12/2026: "quero ter as mesmas funcionalidades da Startalk na nossa plataforma").
-- Central de atendimento: WhatsApp (API oficial da Meta), Instagram Direct e Messenger numa lista só, ligada à ficha de cada cliente.
-- As mensagens chegam pelo /api/meta-webhook (servidor) e saem pelo /api/conversa. Só a administração vê e mexe (RLS), como Vendas.
-- Pode rodar de novo.

-- 1) Tipo novo no histórico: 'mensagem' (Instagram e Messenger). O WhatsApp continua 'whatsapp'. Os dois fazem o funil andar
--    para "Primeiro contato feito", como ligação e e-mail.
alter table interacoes drop constraint if exists interacoes_tipo_check;
alter table interacoes add constraint interacoes_tipo_check check (tipo = any (array['email', 'whatsapp', 'mensagem', 'reuniao', 'apresentacao', 'ligacao', 'nota', 'proposta', 'etapa', 'sistema']));

create or replace function marcar_interacao() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  ordem constant text[] := array['prospectar', 'novo', 'contato', 'reuniao', 'apresentacao', 'proposta', 'negociacao'];
  atual text; alvo text;
begin
  if new.tipo in ('email', 'whatsapp', 'mensagem', 'reuniao', 'apresentacao', 'ligacao', 'proposta') then
    update oportunidades set ultima_interacao_em = greatest(ultima_interacao_em, new.quando) where id = new.oportunidade_id
      returning etapa into atual;
    alvo := case new.tipo when 'reuniao' then 'reuniao' when 'apresentacao' then 'apresentacao' when 'proposta' then 'proposta' else 'contato' end;
    if atual = any(ordem) and array_position(ordem, alvo) > array_position(ordem, atual) then
      update oportunidades set etapa = alvo, chance = null, responsavel_id = coalesce(responsavel_id, new.por) where id = new.oportunidade_id;
      insert into interacoes (oportunidade_id, tipo, texto, por) values (new.oportunidade_id, 'etapa', nome_etapa(atual) || ' → ' || nome_etapa(alvo) || ' · automático', new.por);
    end if;
  end if;
  return new;
end $$;

-- 2) Canais: cada número de WhatsApp, cada página do Facebook (Messenger) e cada perfil do Instagram ligados.
--    externo_id = ID do número no WhatsApp Manager / ID da página / ID da conta do Instagram. Os tokens NUNCA ficam aqui
--    (WhatsApp: variável WHATSAPP_TOKEN na Netlify; páginas: tabela integracoes, que só o servidor lê).
create table if not exists canais_mensagem (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('whatsapp', 'instagram', 'messenger')),
  nome text not null,
  externo_id text not null,
  exibicao text,
  pagina_id text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (tipo, externo_id)
);

-- 3) Conversas: uma por pessoa em cada canal.
create table if not exists conversas (
  id uuid primary key default gen_random_uuid(),
  canal_id uuid not null references canais_mensagem(id) on delete cascade,
  externo text not null,
  nome text,
  telefone text,
  contato_id uuid references contatos(id) on delete set null,
  empresa_id uuid references empresas(id) on delete set null,
  oportunidade_id uuid references oportunidades(id) on delete set null,
  responsavel_id uuid references perfis(id) on delete set null,
  situacao text not null default 'aberta' check (situacao in ('aberta', 'concluida')),
  esperando boolean not null default false,
  nao_lidas integer not null default 0,
  ultima_em timestamptz,
  ultima_previa text,
  ultima_direcao text,
  cliente_em timestamptz,
  origem jsonb,
  registrado_em date,
  concluida_em timestamptz,
  concluida_por uuid references perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (canal_id, externo)
);
create index if not exists conversas_ultima on conversas (situacao, ultima_em desc);
create index if not exists conversas_responsavel on conversas (responsavel_id);
create index if not exists conversas_empresa on conversas (empresa_id);

-- 4) Mensagens: entrada (cliente), saída (equipe), nota (só a equipe vê) e sistema (ex.: "Passou para Viviane").
create table if not exists mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references conversas(id) on delete cascade,
  direcao text not null check (direcao in ('entrada', 'saida', 'nota', 'sistema')),
  tipo text not null default 'texto',
  texto text,
  midia jsonb,
  transcricao text,
  externo_id text unique,
  status text,
  erro text,
  responde_a text,
  por uuid references perfis(id) on delete set null,
  por_nome text,
  em timestamptz not null default now()
);
create index if not exists mensagens_conversa on mensagens (conversa_id, em);

alter table canais_mensagem enable row level security;
alter table conversas enable row level security;
alter table mensagens enable row level security;
drop policy if exists canais_admin on canais_mensagem;
create policy canais_admin on canais_mensagem for all to authenticated using (eh_admin()) with check (eh_admin());
drop policy if exists conversas_admin on conversas;
create policy conversas_admin on conversas for all to authenticated using (eh_admin()) with check (eh_admin());
drop policy if exists mensagens_admin on mensagens;
create policy mensagens_admin on mensagens for all to authenticated using (eh_admin()) with check (eh_admin());

-- 5) Pasta privada dos arquivos das conversas (fotos, áudios, documentos que chegam e que a equipe manda): conversas/<conversa>/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('conversas', 'conversas', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
drop policy if exists conversas_ler on storage.objects;
create policy conversas_ler on storage.objects for select to authenticated using (bucket_id = 'conversas' and eh_admin());
drop policy if exists conversas_enviar on storage.objects;
create policy conversas_enviar on storage.objects for insert to authenticated with check (bucket_id = 'conversas' and eh_admin());
drop policy if exists conversas_apagar on storage.objects;
create policy conversas_apagar on storage.objects for delete to authenticated using (bucket_id = 'conversas' and eh_admin());
