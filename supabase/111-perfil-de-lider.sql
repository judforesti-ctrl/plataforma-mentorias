-- "Qual é o seu perfil de líder?" (MNT-LID-11, 20/12/2026, pedido da Juliana: teste de perfil próprio da Mentorei, no estilo do
-- 16 Personalidades, com viés de liderança, laudo completo e a opção de mandar uma cópia para a Mentorei ou para o RH).
-- 1) Ficha no arsenal (ferramenta online, também aberta ao público pelo link/QR code; contatos em Vendas › Pessoa física).
-- 2) perfis_lider: a CÓPIA do resultado, gravada só quando a pessoa marca "Enviar uma cópia" no fim (pela função /api/perfil-lider,
--    com a chave do servidor). Vai o resumo (perfil e as 5 porcentagens), nunca as 60 respostas.
--    QUEM VÊ: a administração vê as que têm copia_mentorei; o RH da empresa vê, pela função perfis_lider_rh, as que têm copia_rh
--    da empresa dele (só existe com o link de uma turma). Mentores, alunos e mentorados não leem a tabela.
-- Pode rodar de novo sem problema.

-- ---------- 1. Ficha no arsenal ----------
insert into public.ferramentas (id, numero, nome, lote, arquivo, dados, atualizado_em)
values ('MNT-LID-11', '74', 'Qual é o seu perfil de líder?', '16 (ferramentas online)', null, $ficha$
{
  "id": "MNT-LID-11",
  "numero": "74",
  "nome": "Qual é o seu perfil de líder?",
  "arquivo_pdf": "",
  "lote": "16 (ferramentas online)",
  "tambem_conhecida_como": [
    "Perfil de liderança Mentorei",
    "Teste de perfil do líder",
    "Os 16 perfis de liderança",
    "Teste de personalidade do líder",
    "Mapa de perfil"
  ],
  "resumo": "Autoavaliação online com 60 frases de situações de liderança (régua de 7 pontos, de discordo totalmente a concordo totalmente), cerca de 10 minutos. Modelo próprio da Mentorei com base no Big Five: 5 eixos (Presença: Expansivo ou Reservado; Visão: Visionário ou Concreto; Critério: Lógica ou Pessoas; Condução: Planejador ou Flexível; Pressão: Sereno ou Alerta), em porcentagem, que formam 16 perfis em 4 famílias (Estrategistas, Inspiradores, Realizadores e Agregadores). Laudo completo: o perfil, como se comunica e gosta que falem com ele, feedback, liderando e sendo liderado, conflito e pressão, forças, pontos de atenção para líderes (a força que vira risco e o que treinar), plano de 30 dias, próxima ferramenta indicada e a página \"Como trabalhar comigo\" para mostrar à equipe. Também é aberta ao público pelo link ou QR code: a pessoa deixa nome, e-mail, WhatsApp e cargo (chegam em Vendas › Pessoa física), recebe o laudo no e-mail e escolhe se manda uma cópia do resultado para a Mentorei e, pelo link de uma turma, para o RH da empresa.",
  "categoria": "Liderança",
  "nivel": "Liderar a si",
  "formato": "Ferramenta online já automatizada. Na mentoria: enviada pela plataforma, o resultado fica guardado na ficha do mentorado. Em treinamentos: link ou QR code da turma (Gestão › Perfis de liderança), cada participante vê o laudo no celular, baixa em PDF, recebe no e-mail e decide se manda a cópia; a turma ganha o mapa dos perfis",
  "tempo": "10 a 12 min online + 30 a 40 min de conversa na sessão",
  "momento_trilha": "Abertura da mentoria ou da trilha de liderança, para o líder se conhecer e o mentor ajustar o jeito de conduzir; em turmas, antes do encontro, para abrir a aula com o mapa da turma e montar grupos misturados nas dinâmicas",
  "combina_com": {
    "antes": [],
    "mesma_sessao": [
      "Qual é o seu canal?",
      "Você é Assertivo?"
    ],
    "depois": [
      "Escada da Delegação",
      "Gatilho–Reação–Escolha",
      "Plano de Ação: Meu Próximo Passo"
    ]
  },
  "observacao": "Ficha sem PDF: a ferramenta é aplicada na versão online. Cada eixo tem 12 frases (6 para cada lado); concordar com uma frase de um lado soma para ele. O resultado é contínuo (porcentagem): até 5 pontos do meio o laudo diz que a pessoa transita entre os dois lados. O perfil é preferência, não rótulo. É uma ferramenta de autoconhecimento e de conversa, não um teste psicológico: não usar para selecionar, promover ou desligar ninguém.",
  "tags": [
    "autoconhecimento",
    "estilo-de-lideranca",
    "papel-do-lider",
    "comunicacao-assertiva",
    "desenvolvimento-da-equipe",
    "diagnostico-inicial"
  ],
  "palavras_chave": [
    "perfil de liderança",
    "perfil comportamental",
    "estilo de liderança",
    "teste de personalidade",
    "16 personalidades",
    "MBTI",
    "Big Five",
    "DISC",
    "autoconhecimento",
    "como eu lidero",
    "pontos cegos",
    "como trabalhar comigo",
    "mapa da turma",
    "introvertido",
    "extrovertido"
  ],
  "linguagem_dia_a_dia": [
    "não sei qual é o meu estilo de liderar",
    "a equipe não me entende",
    "eu sou muito direto",
    "eu evito conflito",
    "eu controlo demais",
    "eu me perco no improviso",
    "sou muito quieto nas reuniões",
    "fico ansioso com a pressão",
    "quero me conhecer melhor como líder"
  ],
  "sinais": [
    "líder novo, ainda descobrindo o próprio jeito de liderar",
    "choque de estilos entre o líder e a equipe ou entre líderes",
    "o líder repete os mesmos tropeços sem entender por quê",
    "equipe que não sabe como se comunicar com o líder",
    "início de mentoria ou de trilha de liderança"
  ],
  "nao_usar_quando": "Para selecionar, promover ou desligar pessoas, ou para rotular alguém da equipe. Quando o problema é uma conversa difícil próxima e específica (usar Roteiro de Conversas Difíceis) ou a postura diante da tensão (usar Você é Assertivo?).",
  "como_aplicar": [
    "Envie a ferramenta pela plataforma antes da sessão (ou o link da turma antes do encontro) e peça que a pessoa responda pensando em como age de verdade, não em como gostaria de agir.",
    "Abram o laudo juntos: em que frases do perfil ela se reconhece? Em quais não?",
    "Olhem os 2 pontos de atenção: quando essa força passou do ponto nos últimos 30 dias? Quem sentiu?",
    "Escolham um passo do plano de 30 dias e marquem a data na agenda.",
    "Peça que ela mostre a página \"Como trabalhar comigo\" para alguém da equipe e traga a reação para a próxima sessão.",
    "Em turmas: abra o encontro com o mapa da turma (Gestão › Perfis de liderança) e monte os grupos misturando famílias."
  ],
  "perguntas_poderosas": [
    "Que parte do laudo descreve melhor o seu jeito de liderar? E qual não tem nada a ver com você?",
    "Quando a sua maior força já atrapalhou a equipe?",
    "Quem do seu time tem o perfil mais diferente do seu? O que você pode aprender com essa pessoa?",
    "O que a sua equipe precisaria saber sobre você para trabalhar melhor ao seu lado?",
    "Qual dos pontos de atenção você quer treinar primeiro, e como vai perceber que melhorou?"
  ],
  "entregavel": "Perfil (1 de 16) com a família, as porcentagens dos 5 eixos e o laudo completo com pontos de atenção para líderes, plano de 30 dias e a página \"Como trabalhar comigo\"; na plataforma, guardado na ficha do mentorado; para o público, na tela, em PDF e no e-mail, com a cópia opcional para a Mentorei e para o RH.",
  "dica_mentora": "O laudo rende mais quando vira conversa sobre comportamento, não sobre rótulo. Volte sempre à pergunta: em que situação concreta isso aparece? E feche com um passo pequeno e com data.",
  "candidata_a_automacao": true
}
$ficha$::jsonb, now())
on conflict (id) do update set numero = excluded.numero, nome = excluded.nome, lote = excluded.lote,
  arquivo = excluded.arquivo, dados = excluded.dados, atualizado_em = now();

-- ---------- 2. Cópias do resultado ----------
create table if not exists public.perfis_lider (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  nome text not null,
  email text not null,
  whatsapp text,
  cargo text,
  empresa_texto text,                                                     -- o que a pessoa escreveu
  turma_id uuid references public.turmas (id) on delete set null,          -- do link da turma (?t=)
  empresa_id uuid references public.empresas (id) on delete set null,      -- a empresa da turma
  codigo text not null check (codigo ~ '^\d{1,3}-\d{1,3}-\d{1,3}-\d{1,3}-\d{1,3}$'),  -- % do 1º lado de cada eixo
  perfil text not null,                                                   -- chave de 4 letras (ex.: ECPF)
  perfil_nome text not null,
  familia text not null,
  copia_mentorei boolean not null default false,
  copia_rh boolean not null default false,
  origem text not null default 'publica' check (origem in ('publica', 'aovivo'))
);
create index if not exists perfis_lider_turma on public.perfis_lider (turma_id);
create index if not exists perfis_lider_empresa on public.perfis_lider (empresa_id);
create index if not exists perfis_lider_email on public.perfis_lider (email);

alter table public.perfis_lider enable row level security;
drop policy if exists perfis_lider_admin_ler on public.perfis_lider;
create policy perfis_lider_admin_ler on public.perfis_lider for select using (eh_admin() and copia_mentorei);
drop policy if exists perfis_lider_admin_apagar on public.perfis_lider;
create policy perfis_lider_admin_apagar on public.perfis_lider for delete using (eh_admin());
-- gravar e mudar: só o servidor (chave secreta, que passa por cima da RLS)

-- ---------- 3. O que o RH vê ----------
create or replace function public.eh_rh_da_empresa(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empresa_rh r where r.empresa_id = p_empresa and r.perfil_id = auth.uid() and r.ativo);
$$;

create or replace function public.perfis_lider_rh(p_empresa uuid)
returns table (id uuid, criado_em timestamptz, nome text, cargo text, turma text, codigo text, perfil text, perfil_nome text, familia text)
language sql stable security definer set search_path = public as $$
  select p.id, p.criado_em, p.nome, p.cargo, t.nome, p.codigo, p.perfil, p.perfil_nome, p.familia
    from perfis_lider p left join turmas t on t.id = p.turma_id
   where p.empresa_id = p_empresa and p.copia_rh
     and (eh_admin() or eh_rh_da_empresa(p_empresa))
   order by p.criado_em desc;
$$;
revoke all on function public.perfis_lider_rh(uuid) from public;
grant execute on function public.perfis_lider_rh(uuid) to authenticated;
