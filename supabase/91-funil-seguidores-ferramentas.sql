-- 91 · FUNIL DOS SEGUIDORES: FERRAMENTAS GRATUITAS (16/12/2026, pedido da Juliana: pôr todas as ferramentas automatizadas no link
-- da bio para os seguidores e garantir antes que quem preenche chegue aos funis da plataforma; "um envio de ferramenta nova por
-- semana, sem mandar repetida").
-- Antes: o contato ia para Vendas › Pessoa física (rpc registrar_pessoa_fisica, função /api/contato-ferramenta) e parava ali.
-- Agora:
-- 1) Funil "Seguidores · Ferramentas gratuitas" (id fixo ffb81394…; público clientes = conta principal do Brevo; ter a qui, 9h
--    a 12h), criado PARADO com 11 e-mails escritos pelo Claude: boas-vindas (1 dia depois de entrar) e uma ferramenta por semana.
--    Ela revisa em Vendas › Funis de e-mail e liga.
-- 2) registrar_pessoa_fisica de 5 argumentos (usada quando a página não manda "receber"): nas 7 ferramentas em que a pessoa só
--    segue se marcar "Autorizo a Mentorei a ... me enviar conteúdos", quer_conteudos passa a ser SIM; um NÃO dado antes vale mais.
-- 3) Gatilho em pessoas_fisicas: quem quer conteúdos e fez uma das 10 ferramentas abertas ao público entra sozinho no funil
--    (uma vez só: funil + e-mail é único; quem pediu para sair, em descadastros, não entra; funil arquivado não recebe ninguém).
-- 4) Carga: quem passou pelas 7 ferramentas e estava sem resposta vira "quer conteúdos"; todos os que querem entram no funil
--    (109 pessoas em 16/12). Fica fora quem disse NÃO na Roda do Comunicador (23, mesmo tendo autorizado em outra ferramenta) e
--    quem fez só a Roda do Profissional do Futuro, que até 16/12 não pedia autorização (agora tem a caixinha "Quero receber…").
-- O ENVIO pula o e-mail que leva a uma ferramenta que a pessoa já fez (pessoas_fisicas.ferramentas; `proximoDaSequencia` em
-- public/assets/funis-regras.js, no mesmo commit). Pode rodar de novo sem problema.

-- ---------------------------------------------------------------- listas de ferramentas (nomes de Vendas › Pessoa física)
create or replace function public.ferramentas_abertas() returns text[] language sql immutable as $$
  select array['Roda do Profissional do Futuro','Você é Assertivo?','Qual é o seu canal?','Roda do Comunicador Influente',
    'Plano de Ação: Meu Próximo Passo','Gatilho–Reação–Escolha','Escada da Delegação','Roda da Diplomacia','SWOT do Time',
    'Roda da Vida']::text[]
$$;
comment on function public.ferramentas_abertas() is
  'As 10 ferramentas da plataforma abertas ao público (mesmos nomes de public/assets/ferramentas-publicas.js). O Radar da Liderança fica fora.';

create or replace function public.ferramentas_autorizacao_obrigatoria() returns text[] language sql immutable as $$
  select array['Você é Assertivo?','Qual é o seu canal?','Gatilho–Reação–Escolha','Escada da Delegação','Roda da Diplomacia',
    'SWOT do Time','Roda da Vida']::text[]
$$;
comment on function public.ferramentas_autorizacao_obrigatoria() is
  'Ferramentas em que a pessoa só segue se marcar a autorização que inclui receber conteúdos (conferido no código em 16/12/2026).';

-- ---------------------------------------------------------------- cadastro sem "receber"
create or replace function public.registrar_pessoa_fisica(p_nome text, p_email text, p_whatsapp text, p_cargo text, p_ferramenta text)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare
  v_id uuid;
  v_autorizou boolean := case when p_ferramenta = any(ferramentas_autorizacao_obrigatoria()) then true end;
begin
  insert into pessoas_fisicas (nome, email, whatsapp, cargo, origem, ferramentas, quer_conteudos)
  values (p_nome, lower(trim(p_email)), nullif(p_whatsapp, ''), nullif(p_cargo, ''), p_ferramenta, array[p_ferramenta], v_autorizou)
  on conflict ((lower(email))) do update set
    nome = excluded.nome,
    whatsapp = coalesce(excluded.whatsapp, pessoas_fisicas.whatsapp),
    cargo = coalesce(excluded.cargo, pessoas_fisicas.cargo),
    ferramentas = case when p_ferramenta = any(pessoas_fisicas.ferramentas) then pessoas_fisicas.ferramentas
                       else pessoas_fisicas.ferramentas || p_ferramenta end,
    quer_conteudos = coalesce(pessoas_fisicas.quer_conteudos, excluded.quer_conteudos),   -- um NÃO dado antes continua NÃO
    vezes = pessoas_fisicas.vezes + 1,
    ultimo_em = now()
  returning id into v_id;
  return v_id;
end $function$;

-- ---------------------------------------------------------------- o funil
insert into public.funis (id, nome, descricao, publico, ativo, arquivado, dias_semana, hora_inicio, hora_fim)
values ('ffb81394-e4e7-5478-a2eb-aa634dbdea58', 'Seguidores · Ferramentas gratuitas',
  'Quem preencheu uma ferramenta gratuita da Mentorei (link da bio, QR code) e autorizou receber conteúdos. Entra sozinho pelo cadastro de Pessoa física. Um e-mail de ferramenta por semana; quem já fez a ferramenta pula o e-mail dela. Criado pelo Claude em 16/12/2026: começa parado; revise os e-mails e ligue.',
  'clientes', false, false, '{2,3,4}', 9, 12)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- entrada automática no funil
create or replace function public.pessoa_fisica_no_funil_ferramentas() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_funil constant uuid := 'ffb81394-e4e7-5478-a2eb-aa634dbdea58';
  v_ferramenta text;
begin
  if new.quer_conteudos is not true or coalesce(new.email, '') = '' then return new; end if;
  if not (coalesce(new.ferramentas, '{}') && ferramentas_abertas()) then return new; end if;
  if not exists (select 1 from funis where id = v_funil and not arquivado) then return new; end if;
  if exists (select 1 from descadastros where lower(email) = lower(new.email)) then return new; end if;
  -- a ferramenta aberta ao público mais recente da pessoa vira a origem
  select f into v_ferramenta from unnest(new.ferramentas) with ordinality as t(f, i)
   where f = any(ferramentas_abertas()) order by i desc limit 1;
  insert into funil_membros (funil_id, email, nome, origem, status, proximo_envio_em)
  values (v_funil, lower(new.email), new.nome, 'Ferramenta · ' || v_ferramenta, 'ativo', now())
  on conflict (funil_id, email) do nothing;
  return new;
end $function$;
revoke all on function public.pessoa_fisica_no_funil_ferramentas() from public, anon, authenticated;

drop trigger if exists pessoas_fisicas_funil_ferramentas on public.pessoas_fisicas;
create trigger pessoas_fisicas_funil_ferramentas
  after insert or update of quer_conteudos, ferramentas on public.pessoas_fisicas
  for each row execute function public.pessoa_fisica_no_funil_ferramentas();

-- ---------------------------------------------------------------- os e-mails (11, um por semana)
insert into public.funil_emails (id, funil_id, ordem, dias_depois, assunto, preheader, formato, corpo, ativo) values
('b78b05eb-d77b-5df8-9618-cb1f7b644031', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 1, 1,
 'Toda semana, uma ferramenta nova para você',
 'Ferramentas práticas da Mentorei, de graça, direto no seu e-mail.', 'texto',
'Olá, {nome}!

Que bom que você usou uma ferramenta da Mentorei e pediu para receber conteúdos.

A partir de agora, toda semana chega aqui uma ferramenta nova: autoavaliações rápidas, com o resultado na hora e um plano prático para usar no trabalho. Todas gratuitas e feitas pelo celular.

Se você já fez alguma delas, não se preocupe: a gente pula essa e manda a próxima.

Um abraço,
Equipe Mentorei', true),

('c30b7911-5894-51ab-814e-8928a069f7dd', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 2, 3,
 'Você aprende mais vendo, ouvindo ou fazendo?',
 'Um teste de 3 minutos com o resultado na hora.', 'texto',
'Olá, {nome}!

Cada pessoa aprende e se comunica de um jeito: umas pelo que veem, outras pelo que ouvem, outras pelo que fazem. Saber o seu canal muda a forma de conversar, de ensinar e de dar retorno.

A ferramenta desta semana é o **Qual é o seu canal?**: 15 perguntas rápidas, cerca de 3 minutos, e um laudo com dicas de como falar com cada pessoa.

[Descobrir o meu canal](https://plataforma.mentorei.com.br/ferramentas/qual-e-o-seu-canal/)

Dica: depois, peça para o seu time fazer também e comparem os resultados.

Um abraço,
Equipe Mentorei', true),

('79107630-ad3c-5cd7-92b2-5b6d0640fc1d', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 3, 7,
 'Como está a sua comunicação hoje?',
 '8 habilidades, um retrato rápido e um plano de 3 ações.', 'texto',
'Olá, {nome}!

Comunicar bem não é falar bonito. É ser claro, escutar de verdade, ter segurança para falar em grupo e saber conduzir uma conversa difícil.

A ferramenta desta semana é a **Roda do Comunicador Influente**. Em 5 a 7 minutos você se avalia em 8 habilidades de comunicação e recebe a sua roda, os seus 3 pontos fortes, as 3 habilidades que mais pedem atenção e um plano com 3 ações e prazo.

[Fazer a minha roda](https://plataforma.mentorei.com.br/ferramentas/roda-do-comunicador/)

Um abraço,
Equipe Mentorei', true),

('0dd00dd8-8646-57c4-b6f2-d18148e98270', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 4, 7,
 'Você diz o que pensa ou engole para evitar conflito?',
 'Descubra o seu estilo em 20 frases do dia a dia.', 'texto',
'Olá, {nome}!

Tem gente que cede para não criar clima. Tem gente que defende o ponto e passa por cima. E tem quem diga que está tudo bem, mas deixa a insatisfação sair na ironia ou no silêncio.

O teste desta semana, **Você é Assertivo?**, mostra qual desses estilos aparece mais em você, em 20 frases do dia a dia de trabalho. No fim, você recebe sugestões práticas e monta 2 compromissos para treinar a assertividade.

[Fazer o teste](https://plataforma.mentorei.com.br/ferramentas/voce-e-assertivo/)

Um abraço,
Equipe Mentorei', true),

('27a3fe32-7fe2-5a1b-aaae-6779d67efaae', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 5, 7,
 'Como estão as áreas da sua vida?',
 'Uma pausa de 10 minutos para olhar para você.', 'texto',
'Olá, {nome}!

Na correria, a gente cuida de tudo e de todos e esquece de olhar para o conjunto: saúde, descanso, relações, trabalho, finanças, lazer, aprendizado.

A ferramenta desta semana é a **Roda da Vida**: 40 frases curtas sobre 8 áreas da vida, cerca de 10 minutos. Você vê a sua roda, qual área está te sustentando, qual pede mais cuidado e escolhe um pequeno próximo passo. Dá para baixar o mapa em PDF.

[Fazer a minha Roda da Vida](https://plataforma.mentorei.com.br/ferramentas/roda-da-vida/)

Não é uma nota sobre quem você é. É um retrato de agora.

Um abraço,
Equipe Mentorei', true),

('2d11ad97-a530-5432-8538-b9a1310fc9a7', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 6, 7,
 'O que faz você perder a calma no trabalho?',
 'Entre o que acontece e o que você faz, existe uma escolha.', 'texto',
'Olá, {nome}!

Retrabalho, um erro que se repete, uma mensagem atravessada. Todo mundo tem situações que disparam uma reação no automático, e depois vem o arrependimento.

A ferramenta desta semana, **Gatilho, Reação e Escolha**, ajuda você a perceber o que dispara as suas reações e a criar uma pausa para escolher a resposta, em vez de reagir no calor do momento. No fim, você sai com compromissos práticos para as próximas semanas.

[Mapear os meus gatilhos](https://plataforma.mentorei.com.br/ferramentas/gatilho-reacao-escolha/)

Um abraço,
Equipe Mentorei', true),

('82c0ed53-3bcc-590b-a69e-e227455b3f10', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 7, 7,
 'Que imagem você passa no trabalho?',
 'Marca pessoal e postura profissional em 9 pontos.', 'texto',
'Olá, {nome}!

A forma como você se veste, se apresenta, escreve um e-mail ou se comporta numa reunião fala por você antes mesmo de você abrir a boca.

A ferramenta desta semana é a **Roda da Diplomacia**: em 8 a 10 minutos você avalia a sua marca pessoal e a sua postura profissional em 9 pontos, da comunicação escrita à etiqueta profissional. No fim, monta um plano para os 3 pontos que mais pedem atenção.

[Fazer a minha Roda da Diplomacia](https://plataforma.mentorei.com.br/ferramentas/roda-da-diplomacia/)

Um abraço,
Equipe Mentorei', true),

('c92de9ba-cd7d-5d65-8fe1-875d66c5f375', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 8, 7,
 'O profissional do futuro já está no seu dia a dia?',
 '12 habilidades, 4 partes curtas e um plano de ação.', 'texto',
'Olá, {nome}!

Inovação, autorresponsabilidade, protagonismo e comunicação assertiva: são as habilidades que fazem diferença em qualquer área, hoje e nos próximos anos.

A ferramenta desta semana é a **Roda do Profissional do Futuro**. Em 4 partes curtas (15 a 20 minutos no total), você avalia como coloca em prática 12 habilidades e recebe a sua roda, a sua maior e a sua menor nota e um plano de ação pronto para a habilidade que mais pede atenção.

[Fazer a minha roda](https://plataforma.mentorei.com.br/ferramentas/roda-profissional-futuro/)

Um abraço,
Equipe Mentorei', true),

('3cebd220-7721-50ef-8df4-a39d2fd303f6', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 9, 7,
 'Delegar sem largar e sem ficar em cima',
 'Para cada tarefa, o nível certo de autonomia.', 'texto',
'Olá, {nome}!

Delegar não é só passar a tarefa. É saber quanta autonomia cada pessoa consegue ter naquele momento e combinar como vocês vão acompanhar, sem largar de vez e sem ficar em cima.

A ferramenta desta semana é a **Escada da Delegação**: você lista tarefas e pessoas do seu time, avalia a competência e o comprometimento de cada uma e descobre em que degrau delegar, com os pontos de acompanhamento combinados.

[Montar a minha escada](https://plataforma.mentorei.com.br/ferramentas/escada-da-delegacao/)

Um abraço,
Equipe Mentorei', true),

('d6099189-ee54-5801-8281-87d8f0c9fdd3', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 10, 7,
 'Quem do seu time pode ensinar o quê?',
 'Um retrato do seu time e as duplas de aprendizado.', 'texto',
'Olá, {nome}!

Todo time tem talentos que nem sempre aparecem: a pessoa que domina o processo, a que tem iniciativa, a que se dá bem com o cliente. E muitas vezes uma pode ensinar a outra.

A ferramenta desta semana é o **SWOT do Time**. Em 15 a 25 minutos, você faz um retrato rápido de 3 a 5 pessoas da sua equipe (forças, fraquezas, oportunidades e ameaças) e recebe um relatório com o que mais se repete no grupo, os pontos de atenção e sugestões de duplas de aprendizado.

[Fazer o SWOT do meu time](https://plataforma.mentorei.com.br/ferramentas/swot-do-time/)

Um abraço,
Equipe Mentorei', true),

('ea3ba323-5886-5208-9ec7-3cca42254805', 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', 11, 7,
 'Do que você aprendeu para a prática',
 '6 perguntas, 5 minutos e um plano pronto.', 'texto',
'Olá, {nome}!

Nas últimas semanas você recebeu várias ferramentas. Agora é a hora de escolher **uma** coisa e colocar em prática.

A ferramenta desta semana é o **Meu Próximo Passo**: 6 perguntas, cerca de 5 minutos, e você sai com um plano pronto: o que vai fazer, em que situação, com quem, quando dá o primeiro passo e como vai saber que deu certo. Dá para baixar em PDF, mandar para o seu WhatsApp e colocar na agenda.

[Montar o meu próximo passo](https://plataforma.mentorei.com.br/ferramentas/meu-proximo-passo/)

Se quiser levar esse tipo de trabalho para a sua equipe ou empresa, é só responder este e-mail.

Um abraço,
Equipe Mentorei', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- carga de quem já passou pelas ferramentas
-- (aprovada por ela em 16/12/2026; o update dispara o gatilho, o insert completa quem já queria conteúdos)
update public.pessoas_fisicas set quer_conteudos = true
 where quer_conteudos is null and ferramentas && public.ferramentas_autorizacao_obrigatoria();

insert into public.funil_membros (funil_id, email, nome, origem, status, proximo_envio_em)
select 'ffb81394-e4e7-5478-a2eb-aa634dbdea58', lower(p.email), p.nome,
       'Ferramenta · ' || (select f from unnest(p.ferramentas) with ordinality as t(f, i)
                            where f = any(public.ferramentas_abertas()) order by i desc limit 1),
       'ativo', now()
  from public.pessoas_fisicas p
 where p.quer_conteudos is true and coalesce(p.email, '') <> '' and p.ferramentas && public.ferramentas_abertas()
   and not exists (select 1 from public.descadastros d where lower(d.email) = lower(p.email))
on conflict (funil_id, email) do nothing;
