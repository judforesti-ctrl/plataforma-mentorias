-- 85 · Vendas: motivo da perda obrigatório, mensagens e roteiros por tipo de contato, metas e comissão por pessoa
-- e o funil de e-mails dos clientes inativos (pedido da Juliana, 27/11/2026). Pode rodar de novo sem repetir nada.

-- 1) MOTIVO DA PERDA: mais motivos e obrigatório ao marcar como perdida (as perdidas antigas sem motivo continuam como estão;
--    a tela de Conversão mostra quantas faltam e deixa completar).
alter table public.oportunidades drop constraint if exists oportunidades_motivo_perda_check;
alter table public.oportunidades add constraint oportunidades_motivo_perda_check check (motivo_perda in
  ('preco', 'momento', 'concorrente', 'interno', 'escopo', 'decisor', 'sem_resposta', 'cancelado', 'sem_perfil', 'outro'));

create or replace function public.exigir_motivo_perda() returns trigger language plpgsql as $$
begin
  if new.etapa = 'perdido' and (tg_op = 'INSERT' or old.etapa is distinct from 'perdido') and new.motivo_perda is null then
    raise exception 'Para marcar como perdida, escolha o motivo da perda.' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists oportunidades_exigir_motivo on public.oportunidades;
create trigger oportunidades_exigir_motivo before insert or update of etapa, motivo_perda on public.oportunidades
  for each row execute function public.exigir_motivo_perda();

-- 2) MODELOS: para quem é o modelo (público) e roteiros de ligação (canal 'ligacao')
alter table public.modelos_mensagem add column if not exists publico text not null default 'geral';
alter table public.modelos_mensagem drop constraint if exists modelos_mensagem_publico_check;
alter table public.modelos_mensagem add constraint modelos_mensagem_publico_check check (publico in ('geral', 'inativo', 'prospeccao', 'retorno'));
alter table public.modelos_mensagem drop constraint if exists modelos_mensagem_canal_check;
alter table public.modelos_mensagem add constraint modelos_mensagem_canal_check check (canal in ('email', 'whatsapp', 'ligacao'));

insert into public.modelos_mensagem (nome, canal, etapa, publico, assunto, texto, ordem)
select v.nome, v.canal, v.etapa, v.publico, v.assunto, v.texto, v.ordem
from (values
-- ---------- cliente inativo ----------
('Cliente inativo: retomar o contato', 'email', 'prospectar', 'inativo', 'Como estão as lideranças da {empresa}?', $t$Olá, {contato}!

Aqui é {responsavel}, da Mentorei. Já fizemos trabalhos juntos com a {empresa} e eu queria saber como estão as coisas por aí.

Muita coisa mudou na Mentorei desde então: hoje acompanhamos cada turma e cada mentoria por uma plataforma própria, com presença, avaliação dos participantes e relatório de resultados para o RH e a diretoria.

Vocês estão planejando o desenvolvimento das lideranças e das equipes para 2027? Se fizer sentido, eu gostaria de marcar uma conversa de 20 minutos para entender o momento de vocês e mostrar o que temos de novo.

Qual dia fica melhor para você na próxima semana?

Um abraço,
{responsavel}
Mentorei$t$, 20),
('Cliente inativo: retomar o contato', 'whatsapp', 'prospectar', 'inativo', null, $t$Olá, {contato}! Aqui é {responsavel}, da Mentorei. Já trabalhamos juntos com a {empresa} e lembrei de vocês. Como estão os planos de desenvolvimento das lideranças para 2027? Se fizer sentido, podemos marcar 20 minutos para eu entender o momento de vocês e contar o que temos de novo. Qual dia fica bom?$t$, 21),
('Cliente inativo: roteiro da ligação', 'ligacao', 'prospectar', 'inativo', null, $t$OBJETIVO: reconectar com quem já comprou e marcar uma conversa de 20 minutos.

1. ABERTURA (até 20 segundos)
"Olá, {contato}, tudo bem? Aqui é {responsavel}, da Mentorei. Já fizemos trabalhos juntos com a {empresa}. Você tem 2 minutinhos agora?"
Se não puder: "Sem problema! Qual o melhor dia e horário para eu te ligar?" Marque no 📅 Próximo passo.

2. RECONECTAR
"Como foi para vocês o trabalho que fizemos? O que ficou de bom para as lideranças e para a equipe?"
Ouça e anote. Se quem contratou saiu da empresa: "Quem cuida hoje do desenvolvimento das pessoas aí?"

3. ENTENDER O MOMENTO (escolha 2 ou 3 perguntas)
• "Quais são os maiores desafios das lideranças hoje?"
• "Vocês já estão planejando os treinamentos de 2027?"
• "Tem algum grupo que precisa de atenção agora: gerentes, líderes novos, sucessão?"
• "Quem participa da decisão e quando o orçamento é aprovado?"

4. PRÓXIMO PASSO
"Faz sentido marcarmos uma conversa de 20 minutos, com calma, para eu entender melhor e mostrar o que temos de novo?"
Combine dia e hora ali mesmo e mande o convite.

5. SE DISSER QUE AGORA NÃO
"Entendo. Quando seria um bom momento para voltarmos a conversar?" Anote o motivo e use ⏭ Adiar com a data combinada.

DEPOIS DA LIGAÇÃO: registre no 📞 Liguei o que a pessoa disse e o próximo passo.$t$, 22),
-- ---------- cooperativa (prospecção, nunca comprou) ----------
('Cooperativa: primeiro contato', 'email', 'prospectar', 'prospeccao', 'Desenvolvimento de lideranças na {empresa}', $t$Olá, {contato}!

Meu nome é {responsavel} e sou da Mentorei. Trabalhamos com cooperativas de crédito de vários sistemas no desenvolvimento de lideranças, gerentes e equipes, com trilhas presenciais e online, workshops e mentorias individuais e em grupo.

Gostaria de entender como vocês cuidam hoje do desenvolvimento das lideranças e mostrar, em 20 minutos, como acompanhamos cada turma: presença, avaliação dos participantes e relatório de resultados para o RH e a diretoria.

Você é a pessoa certa para essa conversa? Se não for, pode me indicar quem cuida desse tema aí na {empresa}?

Um abraço,
{responsavel}
Mentorei$t$, 30),
('Cooperativa: primeiro contato', 'whatsapp', 'prospectar', 'prospeccao', null, $t$Olá, {contato}! Aqui é {responsavel}, da Mentorei. Trabalhamos com cooperativas de crédito no desenvolvimento de lideranças, gerentes e equipes (trilhas, workshops e mentorias). Quem cuida desse tema aí na {empresa}? Gostaria de marcar 20 minutos para entender o momento de vocês.$t$, 31),
('Cooperativa: roteiro da ligação', 'ligacao', 'prospectar', 'prospeccao', null, $t$OBJETIVO: descobrir quem cuida do desenvolvimento de pessoas e marcar uma conversa de 20 minutos. Não é para vender pelo telefone.

1. NA RECEPÇÃO OU NA CENTRAL
"Bom dia! Aqui é {responsavel}, da Mentorei. Quem cuida dos treinamentos e do desenvolvimento das lideranças aí na {empresa}? É o RH, a gestão de pessoas ou a diretoria?"
Anote nome, cargo, e-mail e WhatsApp. Peça para transferir.

2. COM A PESSOA CERTA (até 30 segundos)
"Oi, {contato}, tudo bem? Aqui é {responsavel}, da Mentorei. Trabalhamos com cooperativas de crédito de vários sistemas no desenvolvimento de lideranças, gerentes e equipes. Posso te fazer duas perguntas rápidas?"

3. PERGUNTAS (escolha 2 ou 3)
• "Como vocês desenvolvem as lideranças hoje? Tem algum programa em andamento?"
• "Qual é o desafio que mais aparece com os gerentes e líderes?"
• "Vocês já planejaram os treinamentos do próximo ano? Quando o orçamento é definido?"
• "Vocês usam os recursos do Sescoop para os treinamentos?"

4. PRÓXIMO PASSO
"Pelo que você contou, acho que vale uma conversa de 20 minutos para eu entender melhor e mostrar como trabalhamos. Qual dia fica bom: terça ou quinta?"
Marque e mande o convite.

5. SE PEDIR MATERIAL
"Claro! Te mando por e-mail agora. E já deixo combinado: posso te ligar na semana que vem para saber o que achou?" Marque o 📅 Próximo passo.

6. SE NÃO TIVER INTERESSE
Pergunte o motivo com calma e anote. Se a cooperativa não tem perfil para a Mentorei, use ⏭ Adiar e tire da lista.

DEPOIS DA LIGAÇÃO: registre no 📞 Liguei com quem falou (nome, cargo, e-mail e WhatsApp).$t$, 32),
-- ---------- retorno de proposta ----------
('Retorno da proposta', 'email', 'proposta', 'retorno', 'Proposta da Mentorei para a {empresa}', $t$Olá, {contato}!

Passando para saber se você conseguiu ver a proposta que enviamos para a {empresa}.

Ficou alguma dúvida? Se quiser, posso ajustar formato, datas ou investimento para caber no momento de vocês. Também posso explicar a proposta em 20 minutos para você ou para quem participa da decisão.

Qual o melhor caminho para seguirmos?

Um abraço,
{responsavel}
Mentorei$t$, 40),
('Retorno da proposta', 'whatsapp', 'proposta', 'retorno', null, $t$Olá, {contato}! Aqui é {responsavel}, da Mentorei. Conseguiu ver a proposta que enviamos para a {empresa}? Se ficou alguma dúvida, posso explicar em 20 minutos para você ou para quem participa da decisão. Qual o melhor caminho?$t$, 41),
('Retorno da proposta: roteiro da ligação', 'ligacao', 'proposta', 'retorno', null, $t$OBJETIVO: saber em que pé está a decisão, tirar dúvidas e sair com um próximo passo com data.

1. ABERTURA
"Oi, {contato}, tudo bem? Aqui é {responsavel}, da Mentorei. Estou ligando sobre a proposta que mandamos para a {empresa}. Você conseguiu olhar?"

2. SE AINDA NÃO VIU
"Sem problema! Quer que eu te explique os pontos principais em 5 minutos agora, ou prefere marcar um horário?"

3. SE JÁ VIU (perguntas)
• "O que você achou? O que mais fez sentido para vocês?"
• "Ficou alguma dúvida sobre formato, datas ou investimento?"
• "Quem mais participa da decisão? Essas pessoas já viram a proposta?"
• "Qual é o prazo de vocês para decidir e começar?"

4. SE A DÚVIDA FOR O PREÇO
"Entendo. O que pesa mais: o valor total ou a forma de pagamento? Podemos ajustar o número de encontros, o formato (online ou presencial) ou dividir em etapas."
Não dê desconto na hora: combine de voltar com uma nova versão.

5. SE FOR O MOMENTO
"Faz sentido. Quando seria o momento certo? Posso te procurar nessa data?" Marque o 📅 Próximo passo.

6. PARA FECHAR A LIGAÇÃO
Saia sempre com um próximo passo com data: reunião com quem decide, nova versão da proposta ou o dia da resposta.

DEPOIS DA LIGAÇÃO: registre no 📞 Liguei e marque o próximo passo. Se fechar, mova para Fechado; se perder, escolha o motivo.$t$, 42)
) as v(nome, canal, etapa, publico, assunto, texto, ordem)
where not exists (select 1 from public.modelos_mensagem m where m.nome = v.nome and m.canal = v.canal);

-- 3) METAS E COMISSÃO POR PESSOA (painel "Metas do mês" em Vendas). pessoa = id do perfil, ou 'vendedor1' para a vaga que ainda
--    não tem login (quando a pessoa de vendas entrar, as metas passam para o perfil dela).
create table if not exists public.vendas_metas_pessoa (
  mes date not null,
  pessoa text not null,
  meta numeric check (meta >= 0),
  comissao_pct numeric check (comissao_pct >= 0 and comissao_pct <= 100),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid(),
  primary key (mes, pessoa)
);
alter table public.vendas_metas_pessoa enable row level security;
drop policy if exists admin_tudo on public.vendas_metas_pessoa;
create policy admin_tudo on public.vendas_metas_pessoa for all to authenticated using (eh_admin()) with check (eh_admin());
grant select, insert, update, delete on public.vendas_metas_pessoa to authenticated;

-- 4) FUNIL "Clientes inativos: voltar a conversar": nasce PARADO (ativo = false). A Juliana revisa os e-mails em
--    Vendas › Funis de e-mail e liga quando quiser. Entram os contatos com e-mail das empresas da lista "Clientes inativos"
--    (sem contato, o e-mail geral da empresa); quem pediu para sair ou tem e-mail errado fica de fora.
insert into public.funis (nome, descricao, publico, ativo, dias_semana, hora_inicio, hora_fim)
select 'Clientes inativos: voltar a conversar',
  'Quem já comprou da Mentorei e está sem compra há mais de 90 dias. 4 e-mails em cerca de 2 semanas, para reabrir a conversa.',
  'clientes', false, '{2,3,4}', 9, 12
where not exists (select 1 from public.funis where nome = 'Clientes inativos: voltar a conversar');

insert into public.funil_emails (funil_id, ordem, dias_depois, assunto, preheader, formato, corpo)
select f.id, v.ordem, v.dias, v.assunto, v.pre, 'texto', v.corpo
from public.funis f cross join (values
(1, 0, 'Como estão as lideranças da {empresa}?', 'Uma conversa rápida sobre os planos de 2027.', $t$Olá, {nome}!

Aqui é a equipe da Mentorei. Já fizemos trabalhos juntos com a {empresa} e queremos saber como estão as coisas por aí.

Desde o nosso último projeto, muita coisa mudou por aqui:

• cada turma e cada mentoria é acompanhada por uma plataforma própria, com presença, materiais e avaliação dos participantes;
• o RH acompanha a participação e recebe um relatório do programa para levar à diretoria;
• as aulas online ficaram mais dinâmicas, com atividades pelo celular durante o encontro.

Se vocês estão planejando o desenvolvimento das lideranças e das equipes para 2027, vamos conversar? É só responder este e-mail com o melhor dia para uma conversa de 20 minutos.

Um abraço,
Equipe Mentorei$t$),
(2, 4, '3 sinais de que a liderança precisa de apoio', 'Um checklist rápido para o planejamento do próximo ano.', $t$Olá, {nome}!

Na hora de planejar o próximo ano, muitas empresas e cooperativas se perguntam por onde começar. Separamos três sinais que costumam aparecer quando as lideranças precisam de apoio:

## 1. A equipe espera o líder para tudo

Decisões simples param na mesa do gestor e o time perde autonomia.

## 2. As conversas difíceis ficam para depois

Feedback, cobrança e alinhamento viram ruído, e os problemas crescem.

## 3. Líderes novos aprendem sozinhos

Quem foi promovido por ser bom no que faz ainda não aprendeu a liderar pessoas.

Se algum desses sinais apareceu na {empresa}, temos trilhas, workshops e mentorias que trabalham exatamente esses pontos, no formato presencial ou online.

Quer que a gente monte uma sugestão para vocês? É só responder este e-mail.

Um abraço,
Equipe Mentorei$t$),
(3, 5, 'Como mostrar para a diretoria que o treinamento valeu a pena', 'O que o RH acompanha durante um programa da Mentorei.', $t$Olá, {nome}!

Uma pergunta que ouvimos muito dos RHs é como mostrar para a diretoria que o treinamento valeu a pena.

Por isso, nos programas da Mentorei o RH acompanha tudo pela plataforma:

• a presença de cada participante em cada encontro;
• a avaliação de cada aula, feita pelos próprios participantes;
• a entrega das tarefas e das ferramentas;
• no fim, um relatório do programa para levar à diretoria.

Fica tudo em um lugar só, sem planilha.

Se quiser ver como funciona na prática, mostramos em 20 minutos. É só responder este e-mail com o melhor horário.

Um abraço,
Equipe Mentorei$t$),
(4, 7, 'Fica para outro momento?', 'Deixamos a porta aberta para quando fizer sentido.', $t$Olá, {nome}!

Mandamos alguns e-mails nas últimas semanas e entendemos se agora não for o momento.

Só queremos deixar a porta aberta: quando a {empresa} pensar em desenvolver lideranças, gerentes ou equipes, estaremos aqui para ajudar, como fizemos antes.

Se fizer sentido conversar agora, é só responder este e-mail. Se for melhor mais adiante, responda com o mês e voltamos a falar com você nessa época.

Um abraço,
Equipe Mentorei$t$)
) as v(ordem, dias, assunto, pre, corpo)
where f.nome = 'Clientes inativos: voltar a conversar'
  and not exists (select 1 from public.funil_emails x where x.funil_id = f.id and x.ordem = v.ordem);

with alvo as (
  select distinct o.empresa_id from public.oportunidades o where o.lista = 'Clientes inativos' and o.etapa = 'prospectar'
), pessoas as (
  select lower(trim(c.email)) as email, c.nome, c.id as contato_id, c.empresa_id, 1 as prio
    from public.contatos c join alvo a on a.empresa_id = c.empresa_id
   where coalesce(c.ativo, true) and nullif(trim(c.email), '') is not null
  union all
  select lower(trim(e.email)), null, null, e.id, 2
    from public.empresas e join alvo a on a.empresa_id = e.id
   where nullif(trim(e.email), '') is not null
     and not exists (select 1 from public.contatos c where c.empresa_id = e.id and coalesce(c.ativo, true) and nullif(trim(c.email), '') is not null)
)
insert into public.funil_membros (funil_id, email, nome, empresa_id, contato_id, origem, status)
select distinct on (p.email) f.id, p.email, p.nome, p.empresa_id, p.contato_id, 'Clientes inativos (lista automática)', 'ativo'
  from pessoas p cross join (select id from public.funis where nome = 'Clientes inativos: voltar a conversar') f
 where p.email ~* '^[^[:space:]@,;<>()]+@[^[:space:]@,;<>()]+\.[a-z]{2,}$'
   and not exists (select 1 from public.descadastros d where d.email = p.email)
   and not exists (select 1 from public.contatos_atualizar x where x.email = p.email and x.resolvido_em is null)
 order by p.email, p.prio
on conflict (funil_id, email) do nothing;
