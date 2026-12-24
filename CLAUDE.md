# Plataforma de Mentorias Mentorei — instruções para o Claude

Site no ar: https://plataforma.mentorei.com.br (Netlify, projeto "mentormentorei"; publica sozinho a cada push no `main`
de github.com/judforesti-ctrl/plataforma-mentorias). Os endereços antigos (mentorias.mentorei.com.br e
mentormentorei.netlify.app) redirecionam pelo `netlify.toml`. O DNS do mentorei.com.br fica na Hostinger.
Banco: Supabase próprio (projeto `mixnubenhaleohkcanma`, nome "mentorei-mentorias", org "Mentorei", servidor us-east-1),
separado do Radar e do Calendário.

## ACESSO DIRETO: o Claude faz, ela não copia e cola (decisão dela, 2026-11-11)
Pedido dela: "toda conversa daqui pra frente, você tem acesso direto e faz mais coisas automáticas, sem eu ficar copiando e colando".
- Código: no começo de qualquer conversa que mexa na plataforma, anexar e clonar `judforesti-ctrl/plataforma-mentorias` (add_repo,
  acesso push) sem perguntar. O GitHub da conta já está autorizado.
- Navegador do Claude (built-in browser, `mcp__remote-devices__Claude_Browser__*`; funciona com o app do Claude aberto no PC dela):
  plataforma.mentorei.com.br, supabase.com e app.netlify.com estão em "permitir sempre" (11/11) e ela está LOGADA nos três
  (plataforma como administração; Supabase na org "Mentorei"; Netlify no time "judforesti"). Login que cair: pedir só que ela entre de novo.
- CONECTORES (ligados por ela em 11/11, funcionam mesmo com o computador dela desligado; testados no mesmo dia): Supabase
  (`mcp__Supabase__execute_sql` / `apply_migration` com project_id `mixnubenhaleohkcanma`) e Netlify (site id
  `62fa5db8-71e9-4daa-ac8f-343c85cd376a`, nome "mentormentorei", time judforesti; `netlify-open-deployments` para ver se o push
  entrou no ar). São o PRIMEIRO caminho; o navegador do Claude fica de reserva. Se não aparecerem na conversa, procurar com ToolSearch.
- SCRIPTS SQL: o Claude roda, não entrega para ela colar. Caminho: conector Supabase (acima); se não estiver ligado, o SQL Editor
  no navegador do Claude: abrir https://supabase.com/dashboard/project/mixnubenhaleohkcanma/sql/new, pôr o texto com
  `javascript_tool`: `window.monaco.editor.getModels()[0].setValue(<sql>)`, clicar no botão verde "Run" (alto, à direita; na 1ª vez
  pode aparecer o aviso "Snippets no longer save automatically" → "Understood") e ler o resultado com `get_page_text`. Testado em
  11/11 com um select. Depois de rodar, conferir com select de verdade e contar a ela o resultado em uma frase. Rodar sem perguntar o
  script que faz parte do que ela pediu; PERGUNTAR ANTES de qualquer comando que apague ou sobrescreva dados reais (delete, truncate,
  drop de tabela com dados, update em massa). Só se nada disso funcionar (app fechado, sem conector) entregar o bloco para ela.
- Publicação: conferir na Netlify (navegador ou conector) se o push entrou no ar, em vez de pedir print.
- Continua precisando da confirmação dela: mandar e-mail, convite ou WhatsApp a alguém, apagar dados, pagamentos e digitar senhas.

## Quem pede
A Juliana (sócia da Mentorei, também é mentora) é leiga em tecnologia: responda em português, passo a passo, sem jargão,
um clique por passo, dizendo onde clicar e o que vai aparecer. Faça você o que der; peça a ela só o mínimo.
Administração: Cintia (contato@mentorei.com.br) e Juliana (judforesti@gmail.com). Mentores: Cláudia, Isaac, Lorena, Luciane, Viviane.
Commits: `git -c user.name=judforesti-ctrl -c user.email=judforesti@gmail.com commit ...` (o Git desta máquina não tem identidade).

## Como é feita
- Site estático em `public/` (módulos JS sem build, rotas por `#/rota/parametros` em `public/assets/app.js`; cada tela em `public/assets/telas/`).
- Funções do servidor em `netlify/functions/*.mjs` (`export const config = { path, method }`): convidar, resumo e apresentacao (IA),
  agenda, google-conectar/retorno (Google Agenda), proposta (importar proposta em PDF), agenda-email, reserva-resposta (link sem senha),
  agenda-celular (.ics), resumo-semanal (agendada: sextas 9h, com a semana seguinte), reuniao (reuniões com Meet pela Google Agenda),
  backup (status, baixar Excel, e-mails), backup-fundo (background), backup-semanal (seg 6h → Drive) e backup-mensal (dia 1, 7h → Drive + e-mail).
- Cópias de segurança (`netlify/lib/backup.mjs`, dependência `xlsx` da SheetJS): planilha Excel com uma aba por tabela (sem integracoes,
  agenda_links, google_eventos, acessos, historico) vai para a pasta "Backups da Plataforma Mentorei" do Drive da conta Google conectada
  (precisa do escopo drive.file: a Juliana reconecta uma vez) e guarda 6 meses; dia 1 vai por e-mail (anexo Brevo) para configuracoes.backup.emails
  (sem lista = admins). Cartão no Painel (`telas/backup.js`). O arquivo de RESTAURAÇÃO (todas as tabelas em JSON + fotos/PDFs) é feito
  SÓ no computador dela por `ferramentas/backup-restauracao.ps1` (tarefa agendada do Windows, segundas 8h; precisa de `.env` com
  SUPABASE_SECRET_KEY) em `programacoes sites e radares/backups-plataforma-mentorias/`. Ela decidiu: restauração não sai do PC dela;
  a planilha leva tudo. Passo a passo de restauração em `ferramentas/COMO-RESTAURAR.md`.
- Variáveis na Netlify: `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BREVO_API_KEY`
  (e-mails da agenda; sem ela os avisos ficam só na plataforma), `BREVO_API_KEY_MARKETING` (opcional: conta do Brevo dos funis de
  listas frias) e `BREVO_REMETENTE_MARKETING` (opcional). Nunca mostrar chaves.
  CHAVE DO CLAUDE TROCADA em 15/12/2026: a de 06/11 passou a dar 401 (recibos falhando desde 08/12, "Deixar do jeito Mentorei"
  do Dinamiquei em 15/12); não estava no repositório (histórico conferido). A Ju criou "plataforma-mentorei-2" no Claude Console e
  colou em ANTHROPIC_API_KEY (Produção); depois Deploys → Trigger deploy (as funções só leem a chave nova depois do deploy) e teste
  pela aula de teste do Ao Vivo (a934f760…). Decisão dela: chave própria do Claude, NÃO a IA da Netlify (AI Gateway), para a IA
  não gastar os créditos da Netlify (se acabam, todos os sites saem do ar). O Claude não cria nem cola a chave: só deixa o campo
  aberto no navegador e confere pelo conector que o fim da chave salva parece uma chave (na 1ª tentativa ela colou o nome).
- CHAVES DO SUPABASE (07/12/2026, e-mail avisando que a API ia vencer): as chaves antigas `anon` e `service_role` (JWT) param de
  funcionar no fim de 2026. Conferido pelo conector e pelos logs (`request.sb.apikey.apikey.prefix` em edge_logs): o site e o
  Dinamiquei usam a publicável (`sb_publishable_`), as funções da Netlify e o backup do PC usam a secreta (`sb_secret_`); o banco não
  tem webhook, pg_net nem cron com chave. As duas Edge Functions do Supabase que recebem os formulários dos sites (`lead-do-site`,
  cooperativas; `lead-formacao-mentores`, sejamentor) ainda liam `SUPABASE_SERVICE_ROLE_KEY`: trocadas no mesmo dia para a secreta
  nova (`SUPABASE_SECRET_KEYS`, 'default' ou a primeira; a antiga só de reserva; chave só no cabeçalho apikey, sem Bearer) e
  testadas com `?verificar=1&chave=<a do webhook>` (GET, só lê `empresas`, responde `chave_do_banco: "nova"`). O código das duas
  NÃO fica no git (tem a chave do webhook e o repositório é público): ler com `get_edge_function`. Radar e Calendário usam outro
  projeto (ywdkpmwdgsjhepaxehpo, outra conta do Supabase, fora do conector): pelas notas, já com publicável e secreta.
  Código novo: nunca usar `anon`/`service_role`.
- Banco: scripts numerados em `supabase/` (01, 02...). Desde 11/11/2026 o CLAUDE roda cada script novo (ver "ACESSO DIRETO" no alto);
  só sem acesso entregue o bloco SQL completo para ela colar (SQL Editor → New query → colar → Run). Segurança por Row Level Security (admin vê tudo; mentor só os seus
  mentorados; mentorado só o que é dele). Código novo deve funcionar mesmo antes de ela rodar o script (ou avisar claramente).
- IA: modelo `claude-opus-5-5` pelo SDK oficial `@anthropic-ai/sdk`. Informações delicadas da sessão NUNCA vão para a IA.
- E-mail: Supabase Auth com SMTP do Brevo, remetente contato@mentorei.com.br (domínio autenticado). Modelos em `supabase/emails/`
  (link para `{{ .SiteURL }}/definir-senha.html?token_hash=...`). E-mail pode cair no spam: o convite também sai por WhatsApp
  (botão "Convite por WhatsApp", que gera o link sem mandar e-mail).
- WhatsApp: só links wa.me com mensagem pronta (sem API). Mensagem ao mentorado só se ele autorizou. EXCEÇÃO (17/12/2026): os avisos das
  APROVAÇÕES INTERNAS usam a API oficial da Meta com um número novo só da plataforma (ver "APROVAÇÕES INTERNAS").
- Agenda (`#/agenda`, script 14): regras puras em `public/assets/agenda-regras.js`, usadas pelas telas e pelas funções
  (manhã/tarde/noite; presencial ocupa o dia e reserva véspera e dia seguinte de deslocamento; feriados nacionais calculados).
  Telas em `telas/agenda*.js`. Pré-bloqueio: mentor aceita pelo link `reserva.html?t=<token>` (e-mail e WhatsApp); depois de
  5 dias pede confirmar ou liberar. Mentor só vê a própria agenda. Resumo semanal começa DESLIGADO (só a administração liga).
  Resumo pelo WhatsApp: sem API, são mensagens prontas por mentor (wa.me) em Agenda → Google, celular e e-mail, com lembrete
  às sextas no Painel/Agenda (configuracoes.resumo_semanal.whatsapp).
  Turma tem formato obrigatório (online, presencial, misto; script 15) e módulo nunca nasce "indefinido"; ao criar ou importar
  (PDF ou .pptx) a plataforma confere a agenda e mostra os conflitos. Bloqueio do mentor tem tipo: pessoal, tempo de criação,
  tempo operacional, reunião entre mentores, férias ou outro (texto dele).
  Vista padrão da aba "Agenda da equipe" é a SEMANA (`telas/agenda-semana.js`): um dia por linha (seg a sáb; domingo só se tiver algo),
  data grande à esquerda (ela pediu, 2026-10-08), dias livres em verde; "Quadro por mentor" é a vista antiga de 3 faixas, e o mês continua lá.
  As FLAGS de 2026-10-09 foram DESFEITAS em 2026-10-10 ("não ficou bom, quero voltar como estava"): Semana e Quadro voltaram às
  4 caixas de seleção (mentor, empresa, tipo, formato). A vista é redesenhada num elemento novo a cada mudança (os cliques não se acumulam).
  Filtro DE VERDADE (2026-10-10, print dela: empresa escolhida e a agenda pessoal de todos continuava aparecendo): nada passa mais
  "por fora"; empresa/tipo/formato mostram só o que combina (feriado continua). Tipo = `TIPOS_FILTRO` em agenda.js (todos, individual,
  turmas, pré-bloqueios, reuniões, agenda pessoal, bloqueios, checklist, contatos). Valem na hora (sem botão); com filtro aparecem
  "Limpar filtros" e a faixa "Filtro ligado: mostrando só…". Com filtro de empresa/tipo/formato a semana não pinta "dia livre"
  (`semLivre`; dia vazio = "Nada com esse filtro neste dia"). Na equipe toda, o mesmo compromisso da agenda pessoal de várias pessoas
  (mesmo título e horário) vira um cartão só com os nomes (`juntarRepetidos` em agenda-semana.js).
  ATALHOS (2026-10-10, lugar escolhido por ela no print): na linha de "Semana / Quadro por mentor / Planilha", à direita (`.ag-atalhos`),
  "+ Agendar reunião" (abrirFormReuniao) e "+ Atividade no checklist" (`novaAtividade()` exportada de checklist.js: o mesmo formulário,
  ali mesmo; depois de criar a agenda se redesenha). Valem nas três vistas; o botão de reunião que ficava na barra da semana da equipe saiu
  (`agendar: false`) para não repetir. Em Minha agenda do mentor nada mudou.
  PLANILHA (2026-10-10, para a Viviane, que trabalha no Excel online): terceira vista "Planilha" (`telas/agenda-planilha.js`), com a
  cara do Excel: letras das colunas, números das linhas, cabeçalho fixo e, em cada coluna, a setinha do filtro do Excel (classificar
  A→Z/Z→A, "Limpar filtro de…", pesquisar, "(Selecionar tudo)", "(Vazias)", contagem; Data em árvore mês → dia). A lista de cada coluna
  mostra só o que sobra com os outros filtros. Uma linha por compromisso DE CADA PESSOA (módulo com 2 mentores = 2 linhas; recesso e
  feriado = "Toda a equipe"; sem mentor = vazia). Colunas: Data, Dia, Horário, Período, Pessoa, Empresa, Turma ou programa, Compromisso
  (link que abre como na semana), Tipo, Formato, Local, Detalhes. No alto: pesquisa em tudo, período (padrão "De hoje em diante"),
  Limpar filtros e Baixar em Excel (o filtrado, com filtro do Excel no cabeçalho). Rodapé: "N de M registros" e horas de mentoria e aula.
  Filtros/ordem/período em localStorage "mentorei.agendaPlanilha"; a vista escolhida em "mentorei.agendaVista" (quem usa a planilha
  já entra nela). No celular a caixa do filtro vira gaveta embaixo.
  Reuniões (script 18, tabela `agenda_reunioes`, função `/api/reuniao`): botão "+ Agendar reunião" na semana e na aba Bloqueios
  (o mentor também tem, em Minha agenda). Aceita gente da equipe e e-mails de fora sem cadastro; o servidor cria o convite na
  Google Agenda conectada com link do Meet (`conferenceDataVersion=1`) e o Google avisa todos. O convite fica em
  `agenda_reunioes.google_evento_id`, FORA de `google_eventos`: a sincronização automática nunca mexe nele (senão apagaria).
  Sem Google conectado, a reunião fica na agenda e a tela oferece "Enviar convites" depois. Mudar/cancelar só quem marcou ou a administração.
  AGENDA PESSOAL (2026-10-09, script 24, `telas/agenda-pessoal.js`, `/api/agenda-pessoal`, `netlify/lib/agenda-pessoal.mjs` + `ics.mjs`):
  pedido da Juliana: reuniões que clientes marcam direto no e-mail de alguém da equipe entram na agenda. Cada pessoa cola o
  "endereço secreto no formato iCal" (Gmail) ou o link ICS publicado (Hotmail/Outlook) em Minha agenda; a administração vê a equipe e
  pode colar por alguém em Agenda → Google, celular e e-mail. O link fica em `agenda_pessoal_links` (só o servidor lê; nunca volta à tela).
  A cada 15 min (`agenda-pessoal-agendada` → `agenda-pessoal-fundo`) lê de 30 dias atrás a 6 meses à frente e troca a lista da pessoa em
  `agenda_pessoal` (rpc `trocar_agenda_pessoal`). Decisão dela: TUDO aparece com o nome (tipo `pessoal`, rosa), menos o marcado como
  Particular/Privado na origem (vira "Particular"). Ocupa o horário (choques, encaixe); o que está "disponível" na origem (TRANSP) aparece
  tracejado e não ocupa, mas dia inteiro assim (viagem no Google nasce "disponível") avisa no encaixe e nos choques. Fica de fora: cancelado,
  convite recusado pelo dono, o que a própria plataforma criou (uid `mnt…`, `google_eventos`, `agenda_reunioes.google_evento_id`) e, na tela,
  compromisso "interno" (marcado pela pessoa ou pela equipe) no mesmo horário (±10 min) de algo da plataforma. Só leitura: nunca muda a
  agenda de origem. NÃO entra no resumo semanal, na agenda do celular nem nos convites do Google (dadosAgenda do servidor não lê).
  CONVITES DA COORDENAÇÃO (2026-10-09, script 26, que já inclui o 24): a Cláudia marcou reunião no Gmail pessoal convidando o contato@
  e nada apareceu (ninguém tinha ligado link). Agora `atualizarCoordenacao()` (no mesmo ciclo de 15 min) lê a agenda principal da conta
  Google conectada pela API (singleEvents, sem link) e grava em `agenda_pessoal` com `fonte='google'` (rpc `trocar_agenda_google`; o link
  de cada um é `fonte='pessoal'`). Cada evento vai para quem da equipe está nele (organizador + convidados que não recusaram), reconhecido
  pelo e-mail do cadastro, por `perfis.outros_emails` (botão "E-mails" no quadro da equipe, só administração) ou pelo e-mail do link do
  Google; a dona da conta (contato@ = Cintia) só fica com o evento quando ninguém da equipe é reconhecido, e nunca se for convite interno
  no mesmo horário (±10 min) de sessão ou aula. A tela junta as duas fontes sem repetir (perfil + UID + início). "Ler todas agora" e salvar
  e-mails disparam a função de fundo. Situação da última leitura em `configuracoes.agenda_coordenacao`.
  VIAGENS (2026-10-09, script 25): passagem, hotel e transporte têm "quem paga" e "quem compra/reserva/combina" (Mentorei ou empresa).
  Padrão na turma (`turmas.viagem_padrao`, cartão na página da turma); cada viagem (`modulo_mentores.viagem.paga_<item>`/`compra_<item>`)
  pode mudar, vazio = padrão. Regras em agenda-regras.js (`ITENS_VIAGEM`, `quemCuidaDaViagem`); o mentor vê só leitura no dia; o resumo
  semanal da coordenação diz "(a empresa compra)" nas pendências.
- CHECKLIST (2026-10-09, script 25, tabela `atividades`, `telas/checklist.js`, menu "Checklist" para equipe e administração): atividade
  com responsáveis (quantos quiser, `responsaveis_nomes` guardado porque o mentor não lê os perfis), data de entrega opcional (muda depois;
  hora opcional), lista/projeto (`grupo`), ligada a turma ou empresa, passos com caixinhas. Decisão dela: TODOS criam e atribuem; cada um
  vê as suas e as que criou; administração vê tudo (RLS). Entrega entra na agenda de cada responsável (tipo `atividade`, não ocupa o
  horário, link `#/checklist/<id>`). E-mail ao virar responsável (`/api/atividade`, uma vez por pessoa, coluna `avisados`) e lembrete às
  8h para quem tem entrega hoje ou amanhã (`atividades-lembrete`); só para quem já usa a plataforma (termo aceito). Aviso no Painel e em
  Minha agenda (`cartaoChecklist`).
  Script 27 (pedido dela, 2026-10-09): `categoria` (operacional, gestao, estrategica; filtro e contagem por tipo na tela) e `na_agenda`:
  prazo (como antes, não ocupa), bloqueio (ocupa do início `prazo_hora` ao fim `hora_fim` na plataforma) ou convite (ocupa e o servidor
  `/api/atividade` acao `salvo` cria/muda o convite na Google Agenda conectada com sala do Meet para os responsáveis + `convidados` de fora;
  `google_evento_id`/`meet_link` na atividade, FORA de google_eventos; deixou de ser convite = convite cancelado; `apagar` cancela e apaga).
  Quem recebe o convite do Google não recebe o e-mail da plataforma. Esses convites ficam fora da leitura da conta da coordenação
  (contextoLeitura) e da procura de duplicados (marcador "Atividade do checklist da Mentorei" na descrição).
  Script 28 + decisões dela (2026-10-09): NA AGENDA SÓ ENTRA bloqueio e reunião com link ("Só no checklist" não aparece na agenda nem em
  Minha agenda). Convidados (só para bloqueio/reunião): `participantes` da equipe (horário na agenda deles, e-mail ou convite do Google,
  leem a atividade; filtro "Em que fui convidado(a)") e `externos` [{nome, email, whatsapp}] (e-mail recebe o convite do Google na
  reunião; WhatsApp e, no bloqueio, e-mail = janela "Avisar quem é de fora" com mensagem pronta via janelaWhatsApp/mailto, aberta depois
  de salvar). Na aba Checklist CADA UM VÊ SÓ O SEU (inclusive a administração); a visão de todos por pessoa fica SÓ no Painel
  (`cartaoChecklistEquipe`: a fazer, atrasadas, feitas no período, barra de equilíbrio operacional/gestão/estratégica/sem tipo com %,
  cores categóricas validadas #2a78d6/#eb6834/#1baf7a + cinza; "Ver" lista as atividades da pessoa).
- RELATÓRIO DAS TURMAS PARA A EMPRESA (2026-10-09, script 25, `relatorios_turmas`, `telas/relatorio-turmas.js`, `#/relatorio-turmas`,
  botões em Relatórios e Turmas): decisão dela: para o CLIENTE, uma empresa por vez com as turmas escolhidas. `/api/relatorio-turmas-gerar`
  (background, Claude com json_schema, fallbacks "default") calcula os números (presença = média de presentes ÷ participantes previstos;
  realizado = 2 h depois do início) e a IA reescreve as percepções dos mentores para o cliente (sem nomes de participantes, nada interno,
  sem números). Ela revisa tudo na tela (salva sozinho; o texto original do mentor aparece só ali, em "O que o mentor escreveu"), pede
  ajuste à IA ou reescreve. PDF = `public/relatorio.html?id=` + `assets/relatorio.js` (A4, capa petróleo, uma página por turma, impressão
  do navegador "Salvar como PDF"; testado com o Edge em modo headless).
- RELATÓRIO DA JORNADA DO MENTORADO (2026-11-06, script 67, pedido da Juliana): na mentoria individual, a administração aperta
  "✨ Relatório da jornada" (alto da ficha, só admin) ou vai por Relatórios → "Relatório da jornada de cada mentorado"
  (`#/relatorio-mentorado`: todos, com filtros e "Gerar" num clique; `#/relatorio-mentorado/m/<mentorado>`: os relatórios dele e
  "Gerar" com pedido opcional; `#/relatorio-mentorado/<id>`: editor; `telas/relatorio-mentorado.js`). Tabela `relatorios_mentorado`
  (só admin pela RLS; status gerando/rascunho/erro como relatorios_turmas; `opcoes` {evolucao, notas}; `observacoes` = pedido interno).
  `/api/relatorio-mentorado-gerar` (background, claude-opus-5-5 com json_schema, fallbacks "default"): contas e textos da IA em
  `netlify/lib/jornada.mjs` (montarDados, entradaParaIA, INSTRUCOES, textoFinal; testável no Node). Números calculados pela plataforma
  (realizadas de previstas sem canceladas, presença = realizadas ÷ (realizadas + faltas), horas = duracao_min ou a do programa,
  tarefas só de sessão concluída, nota do mentorado 0–10, dobrada antes do script 64, evolução 1–5 por ponto a desenvolver).
  A IA lê anotações dos mentores (resumo_mentor), resumos enviados, tema, roteiro, tarefas e ferramentas das sessões REALIZADAS; as
  informações delicadas nem são lidas (o select não pede), nem as visões do gestor/SWOT. Escreve para o mentorado ("você"): título,
  abertura, por sessão temas (1 a 4) + resumo curto, e a síntese: pontos altos, o que ELE reconhece que melhorou (lista vazia se não
  houver registro; o bloco some no PDF), desafios, palavra final. Sessão passada sem "Realizada" fica de fora com aviso na tela.
  PDF = `public/relatorio-mentorado.html?id=` + `assets/relatorio-mentorado.js` (mesmo desenho do relatório das turmas: capa, visão
  geral com 4 números, objetivo e pontos, linha do tempo e mentores; "Seus números" com a evolução início → atual e as notas das
  sessões (cada gráfico desligável no editor); sessão a sessão; síntese). ENTREGA AO MENTORADO: "Liberar na área de X" grava um
  RETRATO em `liberado` (titulo, opcoes, dados sem `avisos`, texto); o mentorado NUNCA lê a tabela, só a rpc `minha_jornada()`
  (security definer) → cartão "Relatório da sua jornada" em Minha mentoria e a mesma página A4. Editar depois não muda o que ele vê
  até "Atualizar a versão de X" (a tela compara com JSON de chaves ordenadas); "Tirar da área"; "Ver o que X vê" (&versao=liberada);
  "Avisar por e-mail" (`/api/relatorio-mentorado` acao 'avisar', Brevo, só se ele autorizou e-mails; grava avisado_em) e WhatsApp
  (wa.me, só se autorizou). Mentores não veem o relatório (só a administração e o mentorado, depois de liberado).
  Testes (Node com Supabase/Claude de mentira e telas no Chrome sem janela com supabase-js falso): scratch /home/claude/teste-jornada
  da sessão de 06/11 (não fica no git).
- RELATÓRIO DA MENTORIA PARA A EMPRESA (2026-11-06, script 68, pedido da Juliana depois da leitura macro da Brasdiesel feita à mão
  num doc para a reunião com o diretor): Relatórios → "Relatório da mentoria para a empresa (diretoria e RH)" (`#/relatorio-empresa`,
  `telas/relatorio-empresa.js`, só admin): escolhe a empresa e os programas de mentoria individual (já marcados os que têm sessão
  realizada), pedido opcional, "✨ Gerar". Tabela `relatorios_empresa` (empresa_id, programas uuid[], status gerando/rascunho/erro como
  relatorios_turmas; `opcoes` {tarefas, avaliacao, mentores}; só admin pela RLS). `/api/relatorio-empresa-gerar` (background,
  claude-opus-5-5 com json_schema, fallbacks "default"); contas em `netlify/lib/leitura-empresa.mjs` (usa montarDados da jornada por
  mentorado e soma; entram ativo/concluído/pausado, sem "modelo/teste"; desligado e suspenso ficam de fora com aviso). Para a IA vão
  só CÓDIGOS (L3 = líder, L3.S2 = sessão), cargo, objetivo, pontos e as sessões REALIZADAS (anotações do mentor, resumo enviado, tema,
  tarefas), com o nome de cada mentorado trocado por [líder] (`tiraNomes`) e os textos cortados para caber (programas grandes); nunca
  as informações delicadas nem as visões do gestor. A IA devolve as 4 perguntas (dificuldades, temas mais trabalhados, medos, próximos
  passos para mentoria/diretoria/RH) com as listas de códigos; a PLATAFORMA conta (n) e confere (código inexistente sai, cada sessão
  em um tema só, grupo por área de uma pessoa vira "Outras áreas"). Editor: cada item (título, número, descrição) editável e com
  "Nos registros de: <nomes>" (só na tela, para conferir), + incluir/✕, ajuste à IA. PDF = `public/relatorio-empresa.html?id=` +
  `assets/relatorio-empresa.js`, com o MESMO desenho do relatório da jornada (o CSS dos dois agora fica em `assets/relatorio-a4.css`):
  capa, Em uma página (4 respostas com os 3 maiores itens), O programa em números (cartões, tabela, mentores), uma página por pergunta
  (barras de líderes e de sessões, tabela dos medos) e "Como esta leitura foi feita". Nenhum nome de mentorado no PDF.
  Testes: /home/claude/teste-jornada (teste-empresa.mjs, seed-empresa.mjs, teste-telas-empresa.py com Inter/Manrope do npm em
  /home/claude/fontes), fora do git.
- RANKING DE HORAS DOS MENTORES (2026-11-17, pedido da Juliana: "ranking de horas de todos os mentores, sessões individuais, módulos
  online e presenciais; quero dentro da plataforma, na parte de relatórios, e poder escolher o filtro do período"). Sem script novo.
  Relatórios → "Ranking de horas dos mentores" (`#/horas-mentores`, `telas/horas-mentores.js`, só administração). Contas em
  `public/assets/horas-regras.js` (testadas no Node com os dados reais: bateram com o ranking feito à mão pelo SQL no mesmo dia).
  Filtros (guardados em localStorage "mentorei.horasMentores"): Período (últimos 2 meses = padrão, 30 dias, 3 meses, este mês, mês
  passado, dos últimos 2 meses até o fim do ano, de hoje até o fim do ano, este ano, escolher as datas), O que contar (tudo, só
  individuais, só módulos, só online, só presenciais), "Contar também o que ainda está agendado" e "Contar como feitas as sessões que
  já passaram e continuam como agendada" (as duas já marcadas: decisão dela). REGRAS: sessão realizada conta; agendada/remarcada que já
  passou conta como feita (com a caixinha) e aparece no aviso "já passaram e continuam como agendada" com link; falta e cancelada não
  contam; mentorado "modelo"/"teste" fora; duração = a da sessão, senão a do programa, senão 60 min. Módulo conta a partir da hora de
  início; sem duração = estimativa (presencial de manhã 8 h, à tarde/noite 2 h, online 3 h) com aviso; sem mentor em modulo_mentores
  = fora do ranking com aviso e link. Sessão em dupla (script 83) e módulo com 2+ mentores: horas inteiras para cada um. Posição de
  competição (empate = mesma posição). Tela: 4 números, tabela (horas e quantidade por tipo, total com barra feito/agendado), clique no
  nome abre cada sessão e módulo que entrou (com "junto com…"), avisos e "Como a conta é feita". "Baixar em Excel": abas Ranking (horas
  em [h]:mm, com total), Detalhe e Avisos. Teste (fora do git): /home/claude/teste-horas (t.mjs regras com dados.json real; t.py tela
  no Chrome sem janela com base.js de mentira e SheetJS local).
- Google Agenda (script 17, `netlify/lib/google-sync.mjs`): a conta conectada no Painel cria um evento por compromisso com os
  envolvidos como convidados; a chave de cada um fica em `google_eventos` (id fixo `mnt`+sha1, nunca duplica). Liga e desliga em
  Agenda → Google, celular e e-mail (equipe e mentorados separados; começam DESLIGADOS). Sincroniza depois de cada mudança nas telas
  (`avisarGoogle()`), a cada 15 min (agendada → função de fundo) e ao remarcar. Convites feitos à mão são aproveitados (mesmo horário +
  sala do Meet, e-mail ou nome). REGRA: convites RECORRENTES nunca são apagados (nem na limpeza de duplicados, nem quando a sessão some).
  Remarcar nunca cria convite novo sozinho (isso duplicava): se não acha, a tela oferece "Criar convite novo".
  REMARCAR VÁRIAS (2026-10-10, pedido da Cintia): botão "Remarcar várias de uma vez" no Plano de sessões da ficha (com 2+ sessões em
  aberto), `telas/remarcar-varias.js`. Regra (novo horário; passar para um dia da semana, na mesma semana de cada sessão; mover ±N
  semanas) + lista "hoje está → vai ficar" editável à mão por sessão; concluída/cancelada não aparece; já vêm marcadas só as futuras;
  data que cairia no passado não conta. Confere choques (`choques()` aceita `ignorar` com LISTA de ids, para a hora antiga de uma não
  chocar com a nova de outra) e repetidos na própria lista; grava uma por uma (+ remarcacoes), chama /api/agenda por sessão (mesmo
  caminho, sem duplicar; "Criar os convites" para as não achadas) e faz UMA mensagem de WhatsApp para o mentorado e uma por mentor.

- Vendas / Fase 4 (script 19, `telas/vendas.js`, menu "Vendas", só administração; as sócias entram como administração):
  empresas ganham tipo/cidade/UF/porte/origem; `contatos` (quantos quiser, flag marketing com data e quem marcou, para a Fase 5);
  `oportunidades` (etapas: ver Prospecção abaixo; chance padrão por etapa; valor; responsável;
  próximo contato = data + quem + o que, que vira evento "contato" na agenda da semana e no Painel; ultima_interacao_em define
  🔥 quente < 20 dias e ❄ esfriando > 90 dias); `propostas` (versões); `interacoes` (histórico; trigger atualiza ultima_interacao_em);
  `modelos_mensagem` ({contato} {empresa} {responsavel} {servico} {valor}); `metas_vendas`. Toda proposta importada vira oportunidade
  sozinha (proposta.mjs → criarOportunidade; o esquema da IA ganhou "comercial": servico, valor_total, validade, contato, condicoes);
  criar a turma pela importação fecha a oportunidade e liga turma_id. E-mail ao cliente por `/api/vendas-email` (Brevo);
  WhatsApp por wa.me; reunião pelo botão da agenda (convidados pré-preenchidos). `vendas-lembrete` (agendada, 8h): e-mail dos
  contatos do dia por responsável + cria "Renovação ·" para programa/turma terminados (30 dias depois, responsável = 1º admin).

- MEU DIA DO VENDEDOR E CLIENTES INATIVOS (2026-11-27, script 84 rodado pelo conector no mesmo dia; pedido da Juliana: vai
  entrar uma pessoa em vendas e "todos os dias ela abre a plataforma e tem a lista dos contatos do pipeline, dos clientes inativos e
  da prospecção das cooperativas"). Vendas abre na aba nova "Meu dia" (`#/vendas/hoje`, `telas/vendas-dia.js`; o Painel e o e-mail
  das 8h levam para lá). Três partes: 1) retornos do pipeline (próximo contato vencido ou de hoje de quem está na lista, + bloco
  "Sem próximo passo marcado"); 2) Clientes inativos (etapa prospectar, lista 'Clientes inativos', situação ≠ ativa; quem mais
  comprou primeiro; mostra quanto comprou, a última nota e o que comprou); 3) Prospecção (etapa prospectar, sem lista, empresa que
  nunca comprou; nota = estado com clientes da Mentorei +2, porte Grande +2 / Central +1, e-mail +0,5, telefone +0,5). As partes 2 e 3
  têm META POR DIA (`configuracoes.vendas_dia` {padrao {inativos 5, prospeccao 10}, pessoas {<perfil>: {...}}, responsavel_inativos};
  botão "Metas do dia"; escolher quem cuida dos inativos passa para ela os que estão sem responsável). A lista do dia fica parada: o
  feito hoje (qualquer interação que não seja sistema/etapa, inclusive tentativa e "Adiar") continua com ✓ e conta na meta; retornos
  vencidos entram sempre; quem foi tocado nos últimos 7 dias ou tem próximo contato no futuro descansa. "Lista de" = a pessoa (padrão:
  quem entrou) ou toda a equipe; item de lista sem responsável aparece para todos. Ações: 📞 Liguei (`janelaLiguei`, exportada de
  prospeccao.js), WhatsApp, E-mail, 📅 Próximo passo (atalhos amanhã/3 dias/1 semana/15 dias/1 mês, dia útil 9h) e ⏭ Adiar
  (volta em 1 semana a 3 meses, com motivo; na prospecção dá para tirar da lista = Perdido "sem perfil"). Números da semana no alto.
  Regras puras `montarDia`/`numerosDaSemana` testadas no Node (fora do git: /home/claude/teste-vendas/scripts/regras.mjs; telas no
  Chromium sem janela: tela.mjs e subir.mjs com web/teste.html e supabase-falso.js).
  REGRA DOS 6 MESES (decisão dela, 18/12/2026; de 27/11 a 18/12 eram 90 dias, antes 1 ano; script 105 rodado pelo conector no mesmo
  dia; a conta da tela fica em `public/assets/cliente-ativo.js`: `MESES_ATIVO`, `corteAtivo(hoje)` = mesmo dia 6 meses antes, fim de
  mês como o Postgres, usado por vendas.js, notas-fiscais.js e relatorios-financeiros.js). Rodar o 105 tirou da lista de inativos quem
  voltou a ser ativo (Ocepar, Sicoob Centro BR, Sicoob Confederação; CCS já não estava) e o Centro BR do funil parado "Clientes
  inativos: voltar a conversar" (`atualizar_clientes_inativos` agora também tira do funil quem voltou a ser ativo); ficaram 29 ativos e
  60 inativos. Onde abaixo diz "90 dias" na regra de cliente ativo, vale 6 meses. `situacao_clientes()` (security definer; admin ou servidor) = situação
  automática no banco: ATIVO = nota fiscal, nota emitida no Financeiro (fin_receber.nota_emitida_em pela empresa do plano), aula de
  turma (nos últimos 90 dias ou marcada para frente) ou venda fechada nos últimos 90 dias, OU programa não concluído/desligado/suspenso,
  OU turma não concluída sem nenhuma data; INATIVO = já comprou; senão NUNCA. A situação manual da ficha vale por cima. As telas leem
  em `empresa.situacao_auto` (carregar() de vendas.js; sem o 84, `situacaoAuto` com 90 dias). `atualizar_clientes_inativos()`: inativo
  sem conversa aberta → "A prospectar" na lista "Clientes inativos" (muda a lista se já estava em A prospectar por outra lista; cria
  'Nova contratação' com histórico "sem compra nos últimos 90 dias…" se não tinha nada); quem voltou a comprar sai (só o que ninguém
  mexeu). "Cliente sem nome%" fica de fora; lista 'Cadastro repetido' não é mexida. Roda às 8h (vendas-lembrete), ao abrir o Meu dia
  (uma vez por dia por aparelho, localStorage 'mentorei.inativosEm') e depois de importar notas. `importar_notas_fiscais` (84) agora,
  quando a planilha é importada de novo, COMPLETA o que faltava nas notas já gravadas (descrição, impostos, código, endereço).
  NOTAS IMPORTADAS EM 27/11 pelo Claude (planilha Notas_Fiscais_Mentorei_2019_2026_Atualizada_1.xlsx, 537 notas de 13/02/2019 a
  02/10/2026, 79 clientes, só o CNPJ principal FSK): por tamanho, entrou o ESSENCIAL (número, data, valor, valor líquido, CNPJ e razão
  da nota, UF e a descrição só da ÚLTIMA nota de cada cliente); importar a mesma planilha pelo botão "Importar notas fiscais" completa o
  resto. Ligados à mão (sem CNPJ na plataforma): Crefaz, Isidorus Flores (Johannes T. J. Kortstee), Sicoob Confederação, PRC, Veiling,
  Sicoob Unique (Unique BR), Unicred (Integração), Cresol Grandes Lagos (o cadastro com a turma; o da lista do BC tem o mesmo CNPJ) e
  Sicoob Cooprem (Jataí e Região). Resultado: 27 ativos, 62 inativos (58 na lista Clientes inativos; antes era 0), o maior é
  "Cooperativa de Crédito de Livre Admissão do Centro Norte Brasileiro" (R$ 1,98 mi, última nota 15/07/2026).
- SUBIR PROPOSTAS ENVIADAS (2026-11-27, pedido da Cintia: "Importar proposta vai para criar turma e não deixa não criar; quero só
  subir os PDFs das propostas em análise e criar a turma quando fechar"). Sem script novo. Vendas → "📄 Subir propostas enviadas"
  (no lugar do link "Importar proposta" do alto de Vendas; `#/vendas/subir-propostas`; na oportunidade, "📄 Subir a proposta enviada"
  no lugar de "Importar PDF"), `telas/propostas-enviadas.js`: VÁRIOS arquivos (PDF/.pptx até 25 MB); para cada um o navegador lê o
  texto, guarda o original em `propostas/importadas/<importação>/` (`guardarOriginal`, exportada de importar-proposta.js) e chama
  `/api/proposta` com `sem_vendas` (a IA só lê, não cria nada); a tela preenche cliente, o que foi proposto (1ª turma), serviço, valor,
  contato, condições e validade sem trocar o que a pessoa já digitou (pode guardar antes da IA terminar). Guardar: cliente
  (`acharEmpresa`: nome igual, senão o único contido) ou novo; contato sem repetir; a oportunidade aberta mais adiantada do cliente
  (inclusive a de A prospectar / Clientes inativos) ou nova; proposta `status 'enviada'` com `enviada_em`, arquivo, `importacao_id`;
  `proposta_envios` canal 'outro'; etapa → Proposta enviada; retorno = 4 dias depois do envio em dia útil 9h (`diaDoRetorno`; se já
  passou, o próximo dia útil); interação 'proposta' com a data do envio. NADA de turma: ao fechar, "Criar turma a partir da proposta"
  usa a mesma leitura (fonte 'importacao', sem IA de novo). Em Importar proposta (Turmas): aviso no alto com o atalho e, na revisão,
  "Não criar turma agora: só guardar no pipeline" (`soNoPipeline`: acha a proposta que a importação pôs em Vendas e pergunta se já foi
  enviada → enviada + retorno, ou fica pronta para enviar).
- VENDAS PROFISSIONAL, 2ª PARTE (2026-11-27, script 85; pedido da Juliana). DECISÃO DELA: o login/perfil da pessoa de vendas NÃO
  foi criado: "quando eu contratar, eu venho e falo para você". Por enquanto vendem as sócias e a Cintia (administração).
  MOTIVO DA PERDA OBRIGATÓRIO: gatilho `oportunidades_exigir_motivo` (função exigir_motivo_perda: virar 'perdido' sem motivo_perda =
  erro 23514; as perdidas antigas continuam). Motivos (MOTIVOS em vendas.js): preco, momento, concorrente, interno, escopo, decisor,
  sem_resposta, cancelado, sem_perfil, outro (outro exige texto). Janela de perdida e Editar da oportunidade pedem o motivo
  (`camposMotivo`/`lerMotivo`). `gravarOportunidade` grava; se o banco ainda recusar o motivo novo (check antigo), grava 'outro' com
  "<nome do motivo>: <texto>" e `motivoDe`/`textoPerda` leem de volta. "Tirar da lista" do Meu dia = sem_perfil.
  CONVERSÃO (Vendas › Relatórios abre em "Conversão de vendas", `#/vendas/relatorios/conversao`; o antigo virou "Pipeline e
  resultados" `/geral`; botão também em Relatórios do menu): `telas/vendas-conversao.js` + contas puras em
  `public/assets/conversao-regras.js` (testadas no Node: /home/claude/teste-vendas/scripts/conversao.mjs). Alcance de cada oportunidade
  = maior entre etapa atual, etapas do histórico ("A → B"), registros (ligação/e-mail/WhatsApp = conversa, reunião, apresentação,
  proposta) e propostas enviadas. Período: decididas pela data de fechar/perder; abertas pela criação. Conversão = fechadas ÷
  (fechadas + perdidas com conversa); tirada da lista sem conversa só entra nos motivos. Cartões, funil, por que perdemos, em que etapa
  perdemos, por serviço/origem/responsável, mês a mês, e "Completar os motivos" (`janelaCompletarMotivos`, também no botão "Escolher o
  motivo" da oportunidade perdida sem motivo). As 26 propostas perdidas importadas pela Cintia em 27/11 ("Não aprovada (planilha de
  controle de propostas 2026)") estão sem motivo: ela completa por ali.
  MODELOS E ROTEIROS: `modelos_mensagem.publico` (geral, inativo, prospeccao, retorno) e canal 'ligacao' (roteiro). `telas/vendas-roteiros.js`:
  `publicoDe(o)` (proposta/negociação = retorno; lista Clientes inativos = inativo; A prospectar = prospecção), e-mail e WhatsApp já
  abrem com o modelo indicado (grupo "Indicados para este contato"), botão "📋 Roteiro" no Meu dia e "📋 Roteiro da ligação" na
  oportunidade (`janelaRoteiro`, com "Registrar como foi a ligação"). Gravados: e-mail e WhatsApp para inativo, cooperativa e retorno
  de proposta, e os 3 roteiros de ligação (canal 'ligacao', desde 30/11; ROTEIROS_PADRAO no código só entra se faltar no banco); aba
  Modelos mostra o bloco "Roteiros de ligação" e permite criar e mudar modelos (Para quem, Tipo).
  METAS DO MÊS (aba nova `#/vendas/metas[/AAAA-MM]`, `telas/vendas-metas.js`, tabela `vendas_metas_pessoa` (mes, pessoa = perfil ou
  'vendedor1', meta, comissao_pct; só admin)): sócias, Cintia, quem fechou no mês e a linha "Vendedor 1 (a contratar)" (só meta e %
  guardados; quando houver login, passar para o perfil dela). Fechado pelo responsável da oportunidade; comissão = % × fechado no mês;
  propostas enviadas (enviada_em no mês, responsável da oportunidade); reuniões e contatos pelo `por` do histórico; conversão do mês;
  pipeline em aberto; "Copiar as metas do mês anterior"; meta da Mentorei (metas_vendas) no mesmo lugar; últimos 6 meses.
  FUNIL "Clientes inativos: voltar a conversar" (id ac6fcab2-52ad-4804-9112-a3e50020a3c3, publico clientes, ter a qui, 9h a 12h)
  criado PARADO com 4 e-mails (dias 0, 4, 5, 7) e 40 contatos de 40 das 59 empresas da lista (as outras 19 não têm e-mail). Ela
  revisa em Vendas › Funis de e-mail e liga.
  Script 85 rodado INTEIRO: a troca das regras (oportunidades_motivo_perda_check com os 10 motivos e modelos_mensagem_canal_check com
  'ligacao') e os 3 roteiros entraram em 30/11, com a aprovação dela (conferido com select). Testes das telas:
  /home/claude/teste-vendas/scripts/tela2.mjs (Chromium sem janela, web/teste.html com __CHECAR que imita o banco antigo).
- HISTÓRICO DE CONVERSAS DA EMPRESA (2026-11-27). Outra conversa (migração `84_historico_do_cliente`, 13:56 UTC) criou
  `interacoes.empresa_id` (oportunidade_id passou a aceitar vazio) e importou a planilha da equipe "Reuniões e Propostas Não aprovadas
  2026" (abas Nov/2025 a Nov/2026 + Propostas Não Aprovadas): empresas e contatos novos, 26 propostas perdidas e ~122 conversas SEM
  oportunidade, com `por` vazio (não contam nas Metas de ninguém) e o texto terminando em "(planilha de controle)", gravadas à
  meia-noite UTC (só o dia: `quandoConversa`/`diaConversa` em vendas.js mostram o dia certo, sem hora). As telas passaram a mostrar:
  ficha da empresa → cartão "Conversas com a empresa" (as da empresa + as das oportunidades, sem sistema/etapa; 12 e "Ver todas";
  "+ Registrar conversa" = `janelaConversaEmpresa`: tipo, com quem, quando, em qual oportunidade aberta (a mais adiantada já vem
  escolhida; ligada a ela o funil anda) ou "Só no histórico da empresa"); histórico da oportunidade inclui as da empresa (selo
  "conversa com a empresa"); Clientes → "Último contato" e Meu dia ("💬 Última conversa registrada") usam `d.conversas` (carregar()).
  ACERTOS DE 27/11 (pedido dela): Eduardo e Denise e as 3 reuniões deles foram para o Centro BR, que passou a se chamar "Sicoob Centro
  Norte Brasileiro (Centro BR)" (razão social guardada); André e a apresentação para a Sicoob Paulista; Beth = dona da Isidorus Flores
  (contato + reunião "Jornada GN"); Simone (Simony) = dona do Joost Kalanchoe (empresa nova; reuniões de 04/12/2025 e 14/10/2026);
  Mais Delivery (empresa da mentorada Marcia) e Box Delivery (cliente antigo) são DIFERENTES (anotado nas duas); os produtores de
  Holambra ("Gradus ... Kortstee e Outros", "Jean Filipe Kortstee Ferreira" etc.) têm cada um a sua empresa: não juntar.
  30/11: os cadastros vazios "Sicoob Centro Norte" e "Sicoob Prudente" foram APAGADOS (aprovação dela; conferido que não tinham
  nada ligado). "Sicoob União" (6a98f366…, 1 apresentação de 18/11/2025): ela não sabe qual cooperativa é; decisão dela: deixar
  como está, sem juntar.
- Propostas geradas pela IA (2026-10-08, script 20, `telas/proposta.js`, rota `#/vendas/proposta/<id>`): na ficha da oportunidade,
  "✨ Gerar com a IA" → cola o pedido (briefing) → `/api/proposta-gerar` (background; Claude com json_schema) escreve o conteúdo
  nos moldes do PowerPoint da Mentorei e monta o .pptx → status gerando → rascunho (tela revisa/edita, pede ajustes à IA,
  "Salvar e montar o arquivo de novo" = `/api/proposta-arquivo`) → Aprovar (Cintia) → Enviar: contato da empresa, busca na lista
  de clientes ou pessoa nova; e-mail com anexo (`/api/proposta-email`, Brevo) ou WhatsApp (wa.me + baixar arquivo) → enviada:
  etapa "proposta", retorno na agenda 4 dias depois (dia útil, 9h; `retornoEm4Dias()` em vendas.js, também usado por
  "Registrar proposta" e pela importação). Arquivo na pasta privada `propostas/<oportunidade>/<proposta>/<nome>.pptx`.
  MODELO ÚNICO (2026-10-11, pedido dela: "Modelo de proposta Mentorei - revisado.pptx", petróleo e bege, títulos em Manrope):
  substituiu os dois modelos claro/escuro de 09/10 (ela não quer dois modelos por enquanto). Não há escolha de modelo na tela;
  `conteudo.modelo` das propostas antigas é ignorado (remontar usa o modelo novo). Ordem das páginas: capa, demanda, visão geral,
  módulos (+ páginas extras), metodologia, personalização, organização, investimento, próximos passos, quem somos, expertise,
  sócias, "Liderar pode ser inspirador" (fixa) e frase final. Os espaços de foto de "Quem somos" e "Expertise" ficaram vazios
  (as "fotos" do modelo antigo eram desenhos verdes do visual anterior): se ela mandar fotos, pôr no modelo.
  O pedido traz SÓ o conteúdo; páginas institucionais (números da Mentorei, sócias, contatos) são fixas no modelo. Preço em caixa
  separada (até 3 opções: por módulo, mentoria individual, turma, mentoria em grupo, pessoa, valor fechado ou outro; valor,
  quantidade opcional → total calculado, nome e detalhe), condições de pagamento e validade (dias; sai no selo do contato em
  "Próximos passos"). A IA NUNCA escreve valores. Logo do cliente opcional: a tela converte para PNG, corta a margem e guarda na
  pasta pública `fotos/logos/<empresa>/<data>.png` (oferece o logo da proposta anterior da mesma empresa); sem logo, o espaço some.
  Tudo isso fica em `propostas.conteudo` (`precos`, `pagamento`, `validade_dias`, `logo`) junto com o texto da IA
  (`versao: 2`); `OPCOES_DA_TELA`/`separarOpcoes` em `netlify/lib/propostas.mjs`. Regras puras (cobrança, total, ícones, conversão
  das propostas do modelo provisório) em `public/assets/proposta-comum.js`, usadas pela tela e pelo servidor.
  MOTOR: `netlify/lib/proposta-pptx.mjs` edita o XML do .pptx (jszip): `MAPA` = páginas e nomes das peças do modelo; títulos com a
  parte final destacada ({texto, destaque}), tópicos com começo em negrito ({destaque, texto}), ícones escolhidos pela IA (15
  desenhos do próprio modelo, `ICONE_PECA`), cartões da visão geral para 1 a 6 módulos, página por módulo, 0 a 2 páginas extras,
  tabela com 1 a 8 linhas (barras por período), investimento com 1 a 3 caixas. Mede cada texto com as larguras reais das fontes
  (`proposta-letras.mjs`, gerado por `ferramentas/larguras-letras.py`: Inter nos textos, Manrope ExtraBold nos títulos): diminui a
  letra se não couber (palavra mais larga que a caixa também não cabe: o PowerPoint quebraria no meio) e devolve avisos para a tela.
  Se a IA deixar item vazio, o texto do modelo (Sicoob) é apagado, nunca fica. Modelo em `netlify/lib/modelos/proposta-modelo.pptx`,
  embutido em `proposta-modelos.mjs` (`python ferramentas/modelo-proposta.py`). O PowerPoint renumera os arquivos slideN.xml pela
  ordem ao salvar: o MAPA usa a ORDEM das páginas, nunca o nome do arquivo.
  FONTES EMBUTIDAS (o cliente vê certo sem ter as fontes): Inter Regular/Bold e Manrope ExtraBold/SemiBold/Light. O PowerPoint só
  embute TrueType fixa e trata peso ≥ 600 como negrito (títulos sairiam finos): por isso as fontes embutidas têm peso 400 e não têm
  os nomes 16/17 (cada peso vira uma família "normal"). Inter: TTF convertidas da OTF dela, instaladas no Windows dela (usuário).
  Manrope: no Windows dela está a VARIÁVEL (o PowerPoint a embute errado, sai ExtraLight em todas); as fixas saem de
  `ferramentas/manrope-fixa.py`. Para trocar o modelo: `python ferramentas/preparar-modelo.py <novo.pptx> <preparado.pptx>` (tira
  anotações, espaço de foto vazio e `saveSubsetFonts`) → `ferramentas/embutir-fontes-modelo.ps1` (PowerPoint fechado; troca a
  Manrope variável pelas fixas só durante o processo, sem mexer na instalação, e salva com fontes embutidas) → conferir em
  presentation.xml que cada fonte está em `<p:regular>` → `modelo-proposta.py` e `larguras-letras.py`. Conferir a fonte embutida
  pelo PDF do PowerPoint com a fonte descarregada do Windows (o PNG de Slide.Export ignora fonte embutida).
  Teste local: o Photoshop traz um Node 22 (`C:\Program Files\Adobe\Adobe Photoshop 2026\node.exe`); jszip em node_modules
  (ignorado pelo git) com `main` apontando para `dist/jszip.min.js`; exportar páginas para PNG/PDF pelo PowerShell (COM do PowerPoint).

- ENVIO DE PROPOSTAS (2026-10-15, script 38, tabela `proposta_envios`; reclamação dela: gerava a proposta e não conseguia enviar).
  Antes: a importada não guardava o arquivo e já nascia "enviada"; a gerada só mostrava "Enviar" depois de "Aprovar"; um destinatário só.
  Agora: a importação guarda o arquivo original em `propostas/importadas/<importação>/<arquivo>` (`guardarOriginal` em
  importar-proposta.js; o servidor só aceita esse caminho) e a proposta nasce `status='aprovada'` ("Pronta para enviar"), sem
  enviada_em; a oportunidade NÃO muda de etapa na importação (nova = "contato"; próximo contato "Enviar a proposta" se não houver
  outro). "✉ Enviar proposta" aparece em rascunho, pronta e enviada ("Enviar de novo": só histórico, sem mexer em etapa/retorno);
  "Aprovar" continua opcional. Janela (`janelaEnviar` em proposta.js): contatos da empresa com e-mail em caixinhas (o principal já
  marcado), "Outros e-mails" (viram contatos da empresa com nome tirado do e-mail e "Confirmar nome e cargo", se marcado), "Mandar uma
  cópia para mim" (cópia oculta pelo Brevo), mensagem padrão se não houver modelo; proposta sem arquivo (antigas/registradas) pede o
  PDF ou .pptx ali e guarda em `<oportunidade>/<proposta>/`. `/api/proposta-email` aceita `para` em lista (até 15), anexa até 4 MB
  e acima disso (ou se o Brevo recusar o anexo) manda botão com link assinado de 60 dias (`linkAssinado` em lib/propostas.mjs), e grava
  `proposta_envios` (e-mail); WhatsApp e "mandei por fora" a tela grava. Cartão "Envios desta proposta" na página da proposta; a
  oportunidade tem no histórico "Proposta importada… Pronta para enviar", "Proposta (versão N) pedida à IA" e "Proposta enviada… para
  Fulano <e-mail>, …". Teste local: "tarefas-teste" (8804), propostas pr1/pr2 do base-falso (pôr status e `__T.proposta_envios = []`).
- DESCRITIVO DOS MÓDULOS PELA PROPOSTA (2026-10-09, pedido dela: ao entrar no módulo, ela e o mentor precisam ver o que deve ser
  abordado, que está na proposta). As turmas da planilha ficaram sem `modulos.tematica`. Botão "Descritivo da proposta" na página da
  turma (e "Trazer da proposta" no módulo sem descritivo), `telas/descritivo-proposta.js`: proposta já na plataforma
  (`importacoes_proposta` prontas ou `propostas.conteudo` da IA; as da mesma empresa primeiro) ou arquivo PDF/.pptx (mesma leitura da
  importação, `lerTextoPdf`/`lerTextoPptx` exportadas de importar-proposta.js) → `/api/proposta-modulos` (background, Claude com
  json_schema; NÃO cria oportunidade) liga cada parte da proposta ao módulo existente pelo tema → resultado em `importacoes_proposta`
  (`resultado.tipo = 'modulos'`, fora da lista de propostas) → a administração confere e marca (módulo que já tem texto vem desmarcado)
  → grava `tematica`, e se marcado `perfil_turma` e `observacoes` da turma. O mentor vê temática e recomendações como texto (não caixa
  desabilitada) e a metodologia da turma no alto do módulo. Sem script novo.
  Desde 09/11 a lista de "Trazer da proposta" também traz as propostas ENVIADAS COMO ARQUIVO (PDF/.pptx em `propostas.arquivo_storage`,
  "Enviada ao cliente"): o navegador baixa da pasta privada e lê (`textoDoArquivoGuardado` em importar-proposta.js).
- DESCRITIVO AUTOMÁTICO (2026-11-09, pedido da Juliana com print do módulo da Unicred "Todos os colaboradores da Sede administrativa"
  vazio: "toda vez que formos criar uma turma a partir da proposta enviada para o cliente, objetivo, descritivo e temas dos módulos
  entram nesse campo"). Sem script novo. Regras puras em `public/assets/descritivo-regras.js` (textoDaImportacao, textoDaPropostaIA,
  mesmaEmpresa, fonteDaProposta, `escolherProposta`), usadas pelas telas e pelo servidor.
  DISPARO: depois de "+ Novo módulo" (turmas.js) e do pré-bloqueio que vira turma (agenda-reservas.js, inclusive "acrescentar a uma
  turma que já existe") a tela chama `descritivoAutomatico(turma)` (descritivo-proposta.js): cria a linha em `importacoes_proposta`
  com `resultado = {tipo:'modulos', automatico:true, turma_id}` e chama `/api/proposta-modulos` com `automatico: true`. A importação
  da proposta não dispara (já traz a temática).
  SERVIDOR (proposta-modulos.mjs): espera outro automático da mesma turma que começou antes (módulos criados um atrás do outro);
  se nenhum módulo está vazio, nem chama a IA; acha a proposta: a da oportunidade com `turma_id` desta turma > mesma empresa
  (enviada > pronta > rascunho; venda fechada +; já virou outra turma −; perdida −; a mais nova) > empresa de nome parecido (cadastro
  repetido) > importação antiga sem Vendas pelo nome. Lê: resultado da importação, `conteudo` da proposta da IA, ou o arquivo guardado
  (PDF vai INTEIRO para o Claude como documento, até 20 MB; .pptx vira texto no servidor por `netlify/lib/texto-pptx.mjs`). A IA
  devolve também `proposta_da_turma` (false = outro programa: não grava nada). Título genérico ("Módulo 3", do pré-bloqueio) liga pela
  ordem. GRAVA SÓ O VAZIO: temática dos módulos e perfil/metodologia da turma, cada PATCH com o filtro "o campo continua como foi lido"
  (`is.null`), então o que alguém escreveu enquanto a IA lia nunca é trocado. Resultado na mesma linha: `gravados` (ids), `proposta`
  {nome, fonte, proposta_id}, `perfil_gravado`, `metodologia_gravada`, `nada` (o motivo quando não fez nada) ou status erro.
  TELAS: módulo vazio mostra "⏳ Trazendo da proposta…" enquanto a linha está processando (`acompanharAutomatico`, a cada 4 s, só os
  últimos 10 min) e põe o texto no campo ao terminar ("✓ Trazido da proposta X. Confira"); sem achar, o aviso diz o porquê
  (`motivoSemDescritivo`) e o botão "Trazer da proposta" continua. A turma mostra a mesma situação no cartão Módulos e põe o perfil e a
  metodologia nos campos vazios. SALVAMENTO AUTOMÁTICO: módulo (tematica) e turma (perfil_turma, observacoes) não mandam "apagar"
  campo vazio que nunca teve texto gravado (senão apagariam o que o servidor acabou de escrever); apagar o que já tinha texto continua
  valendo.
  CRIAR TURMA PELA PROPOSTA ENVIADA: Importar proposta (`#/importar-proposta[/<oportunidade>]`) lista as propostas de Vendas enviadas
  ou prontas que ainda não viraram turma nem programa (última versão de cada oportunidade que dá para ler; venda fechada e enviada
  primeiro) com "Usar esta": importada abre a revisão na hora (sem IA); gerada pela IA ou arquivo vai para `/api/proposta` com
  `sem_vendas: true` (NÃO cria oportunidade nem versão nova). Vendas → "Fechou!" → "Criar turma a partir da proposta" e o link da
  oportunidade fechada abrem `#/importar-proposta/<oportunidade>`, que já começa com a proposta dessa venda. Criar liga a turma à
  oportunidade (`turma_id`; fecha se ainda não estava fechada).
  Testes (fora do git): /home/claude/teste-desc (regras.mjs; servidor.mjs com Supabase e Claude de mentira; telas.mjs no Chrome sem
  janela com `web/supabase-falso.js`, banco em window.__DB).

- Prospecção (2026-10-08, script 23, `telas/prospeccao.js`, aba Vendas → Prospecção, rota `#/vendas/prospeccao[/<sistema>]`):
  listas de cooperativas por sistema (1ª lista: Banco Central set/2026, 457 cooperativas; arquivo único em
  `Downloads\Cooperativas para importar na plataforma.xlsx`, mesmo modelo das planilhas "importar no RD"). Etapas do funil agora:
  prospectar (A prospectar) → contato (Primeiro contato feito) → reuniao (Reunião marcada) → apresentacao (Apresentação feita) →
  proposta → negociacao → fechado | perdido. O funil ANDA SOZINHO pelo trigger `marcar_interacao`: ligação/e-mail/WhatsApp →
  contato; reunião → reuniao; apresentação → apresentacao; proposta → proposta; só avança, nunca volta; quem registra vira
  responsável se não houver. "A prospectar" fica FORA das colunas e das contas do pipeline/Painel (`noFunil()`), só na aba.
  Empresa ganhou cnpj (único), razao_social, sistema, central, telefone, email (geral) e situacao (manual; vazio = automática:
  programa/turma em andamento ou venda fechada < 1 ano = cliente ativa; já teve = ex-cliente; senão nunca foi). Fechar venda limpa
  a situação manual. Importação: o navegador lê o .xlsx (SheetJS), compara nomes com as empresas já cadastradas (`conferirCadastradas`:
  igual = marcada; parecida/sigla de UF repetida = ela confere) e manda em blocos de 100 para `importar_prospeccao` (pula CNPJ
  já importado: dá para importar de novo). Empresa ligada só ganha "A prospectar" se não tiver venda, programa nem turma.
  Responsável por sistema: escolhida na importação, guardada em `configuracoes.prospeccao.responsaveis`, trocada por
  `definir_responsavel_sistema` (só o que está em A prospectar). "📞 Liguei" registra a ligação (ou tentativa = anotação, não anda),
  cria o contato com quem falou e o próximo passo. E-mail aceita o e-mail geral da empresa ("Olá, {contato}!" vira "Olá!").
  Relatórios têm "Prospecção: funil por sistema". Proposta importada reaproveita a oportunidade aberta mais adiantada da empresa.
  TELA EM GRUPOS (18/12/2026, pedido dela: "essa parte está muito poluída e meio confusa"; sem script novo): no alto, 4 cartões de
  grupo (`GRUPOS` e `grupoDe` em `public/assets/prospeccao-regras.js`, testadas no Node com os dados reais: crédito 506, agro 261,
  empresas 40, franqueadoras 332) + "Ver todos juntos". Grupo = sistema Franquias ou segmento de franquia → franqueadoras; sistema Agro
  ou cooperativa com segmento agro → agro; sistema de crédito (Sicoob, Sicredi, Cresol, Unicred, Ailos, Credisis, Uniprime,
  Independentes), segmento de crédito ou cooperativa sem segmento → crédito; o resto → empresas. Dentro do grupo, em linhas com
  rótulo: QUEM (todas, nunca compraram, clientes inativos, clientes ativos: a situação da ficha, `situacaoDe`, não mais a "lista"),
  ETAPA (a prospectar, em conversa, fechadas, perdidas, todas: o detalhe de cada etapa fica no Pipeline), SISTEMA (só crédito) e
  as caixas do grupo (crédito: central, estado, porte; agro: estado, porte; empresas: segmento, estado; franqueadoras: porte,
  estado; caixa com menos de 2 opções não aparece) + responsável + busca + "Limpar filtros". Grupo, quem e etapa ficam em
  localStorage "mentorei.prospeccao". "Responsáveis por sistema" e "Importar notas fiscais" foram para "Mais opções". A lista
  "Cadastro repetido" fica de fora (link no rodapé). `abrirLista('Clientes inativos')` (Meu dia, notas) abre todos os grupos só
  com os inativos. Caixinhas em cada linha + "marcar todas" + barra presa embaixo "🔁 Passar para outra pessoa" (script 103).
  CLIENTES ATIVOS NA PROSPECÇÃO (18/12/2026, print dela com "Clientes ativos 0": "vc não está conectando nossos clientes que compraram
  nos últimos 6 meses?"). Três causas, todas corrigidas: a regra era 90 dias (agora 6 meses, script 105); os números de QUEM seguiam a
  Etapa escolhida (padrão "A prospectar", onde cliente ativo nunca está); e a base só tinha oportunidades em A prospectar, de lista ou de
  empresa com sistema. Agora a base também tem toda conversa de quem já comprou e, para cliente sem conversa nenhuma (ex.: Centro BR,
  Sescoop/PR), uma linha "Sem conversa" (`linhasSemConversa` em prospeccao-regras.js, etapa nova 'sem' que só aparece com algo; a linha
  abre a ficha da empresa e não tem caixinha). Os números de QUEM contam EMPRESAS e ignoram a Etapa (`contaEmpresas`); o total do cartão
  do grupo = empresas. Clicar em "Clientes ativos" passa a Etapa para "Todas"; o rodapé diz quantas empresas quando há mais de uma
  conversa por empresa. Em 18/12: crédito 19 ativos (34 linhas), empresas 10, agro e franquias 0. Testes (fora do git):
  /home/claude/teste-prosp (t2.mjs regras com ops.json/emps.json do banco; t.py tela no Chrome sem janela).
- Notas fiscais e CLIENTES INATIVOS (2026-10-12, script 32, `telas/notas-fiscais.js`): botão "Importar notas fiscais" em Vendas →
  Clientes e → Prospecção. Lê a planilha de controle das notas (aba "Notas fiscais": Número NF, Data emissão, Cliente, CNPJ/CPF,
  valores e impostos, endereço, Código município, Cidade, UF, CEP, Telefone, E-mail; arquivo pronto em
  `Downloads\Notas fiscais para importar na plataforma.xlsx`, com a coluna Cidade tirada do código do IBGE). Um cliente por
  CNPJ/CPF (sem documento = "Cliente sem nome (nota N)", a Juliana completa depois). Nome curto: parte depois do " - " da razão
  social (o traço às vezes virou dois espaços ou vem depois do LTDA), "Sescoop/UF", ou a razão sem LTDA/S.A. Já cadastrada =
  mesmo CNPJ ou mesma raiz (matriz/filial), ou nome/domínio do e-mail parecido que ela confirma num select (nunca duplica).
  Tabela `notas_fiscais` (número único; reimportar não repete) e resumo na empresa (`qtd_notas`, `total_notas`,
  `primeira_nota_em`, `ultima_nota_em`, por gatilho) + `endereco`, `cep`. Nota há menos de 1 ano = cliente ativo; mais antiga =
  inativo (situação automática conta as notas; rótulos agora "Cliente ativo / Cliente inativo / Nunca foi cliente", no banco
  continua `ex_cliente`). Inativo entra em A prospectar com `oportunidades.lista = 'Clientes inativos'` (chips "Lista:" na
  Prospecção: Nunca compraram × Clientes inativos; ordenada por quem mais comprou); ativo sai de A prospectar se estava lá só por
  lista (sem nada registrado). E-mail com cara de pessoa (nome.sobrenome) vira contato "confirmar nome e cargo"; e-mail de setor
  vai para o e-mail geral. Reimportar a planilha atualizada também leva para a lista quem passou de 1 ano sem nota.
  Ficha da empresa tem o cartão "Notas fiscais". Teste local: launch.json "notas-teste" (porta 8803) do site do Radar,
  scratchpad da sessão 38fee57a (teste/ com `simularNotas` no base-falso.js).
  RESUMO FORA DA EMPRESA (31/10): o resumo (`qtd_notas`, `total_notas`, `primeira_nota_em`, `ultima_nota_em`) fica em
  `empresa_notas` (só administração; gatilho `resumir_notas`), NÃO em `empresas` (que o mentor e o mentorado leem). O SCRIPT 32
  NUNCA FOI RODADO no banco dela (o 62 deu "notas_fiscais does not exist" em 31/10) e foi reescrito já assim; o 62 só serve para
  banco que rodou o 32 antigo. As telas leem pelo `juntarNotas()` de vendas.js, que põe os 4 campos de volta em cada empresa.
  Teste: launch.json "faturamento-teste" (porta 8862) do worktree, kit em %TEMP%\fat62 (`?s62=1` = depois do script).

- FUNIS DE E-MAIL (2026-10-12, script 34, `telas/funis.js`, aba Vendas → Funis de e-mail, rotas `#/vendas/funis[/<id>[/pessoas|emails|regras]]`
  e `#/vendas/funis/atualizar`): substitui o RD Station (pedido dela; RD tinha só 2 meses e os mesmos contatos da plataforma).
  Funil = sequência de e-mails (`funil_emails`, `dias_depois` = dias depois do anterior; o 1º, depois de entrar) + dias da semana e
  horário de Brasília. "+ Colocar empresas no funil": filtros situação/lista/sistema/UF/tipo; quem recebe = contatos com e-mail (sem
  contato, o e-mail geral) ou só os marcados para marketing; quem pediu para sair não entra; e-mail com formato errado vai para
  `contatos_atualizar`. Tabelas: `funis`, `funil_emails`, `funil_membros` (único funil+email), `funil_envios` (único membro+e-mail;
  a linha é criada ANTES de mandar: nunca repete), `funil_eventos` (chave única), `descadastros`, `contatos_atualizar`, view
  `funil_membros_resumo` (recebidos, abertos, automaticos, cliques, leram, sem_sinal_seguidos). Regras puras e montagem do e-mail
  (texto com **negrito**, [link](url), "## " subtítulo, "- " lista, {nome}, {empresa}, marcador `[continuar lendo]`, rodapé com
  "sair da lista") em `public/assets/funis-regras.js`, usadas pela tela (prévia) e pelo servidor.
  SERVIDOR (`netlify/lib/funis.mjs`): `funis-agendada` (minuto 7 de cada hora) → `funis-fundo` (background) → `rodarFunis()`:
  1) lê no Brevo os eventos dos últimos 3 dias (`/v3/smtp/statistics/events` por tipo) e liga pelo message_id (sem <>);
  loadedByProxy (iPhone) e clique até 120 s depois do envio (antivírus) = 'automatico', não contam como interesse; hardBounce,
  invalid, blocked e 3 softBounce seguidos = e-mail errado (sai de todos os funis + `contatos_atualizar`); spam/unsubscribed =
  descadastro (todos os funis + `contatos.marketing=false`); `recontar_envios` refaz as contas. 2) regras de cada funil:
  passagem (clique/leitura/abertura N vezes → outro funil; opcional avisar Vendas = interação tipo e-mail na oportunidade aberta
  ou oportunidade nova "Engajou no funil · X" em Primeiro contato, próximo contato no dia útil seguinte 9h, responsável da regra ou
  do sistema na Prospecção) e limpeza (N e-mails seguidos sem sinal). 3) envios devidos dentro do horário, limite por dia por conta
  (`configuracoes.funis`: principal 150, marketing 280; plano grátis do Brevo = 300/dia contando convites). Estado da última rodada em
  `configuracoes.funis_estado` (cartão "Envio dos e-mails" na lista de funis, botão "Rodar agora").
  DUAS CONTAS DO BREVO (decisão dela): funil "Clientes e conhecidos" sai pela `BREVO_API_KEY`; "Lista fria" pela
  `BREVO_API_KEY_MARKETING` (conta separada, para reclamação de spam não derrubar convites e o laudo do Radar; remetente padrão
  `BREVO_REMETENTE_MARKETING` ou contato@). Sem a chave, os funis frios não enviam e o cartão avisa ("Como ligar").
  "Leu até o fim": só pela página `public/ler.html?t=` (o e-mail mostra o texto até `[continuar lendo]`); conta 90% da página com
  tempo mínimo de leitura (palavras/7 s). `public/sair.html?t=` + cabeçalho List-Unsubscribe (1 clique do Gmail, POST
  `/api/m/sair`). Links assinados com HMAC da SUPABASE_SECRET_KEY (`token('v', envioId)`; `'e'` = prévia do e-mail de teste, não
  conta nada). Funções: `/api/funis` (admin: situacao, rodar, teste, mover) e `/api/m` (público: ler, progresso, info, sair).
  Teste local: launch.json "funis-teste" (porta 8805) do site do Radar, scratchpad da sessão 16a45b4a (base-falso.js com funis e
  `servidor-teste.mjs`, que roda `rodarFunis()` com Supabase e Brevo de mentira no Node do Photoshop).
  RD STATION FORA (17/12/2026, decisão dela): "daqui pra frente tudo vai ser enviado da nossa plataforma". Os e-mails marketing
  (projeto "email marketing mentorei" do Claude) saem pelos funis.
  E-MAIL COM DESENHO PRÓPRIO (17/12/2026, e-mail de apresentação para cooperativas): HTML colado que é DOCUMENTO INTEIRO (tem <html>)
  sai como está, sem a moldura da plataforma (`ehDocumento`/`montarDocumento` em funis-regras.js). No HTML: `{ler}` = página que mede
  a leitura, `{sair}` = sair da lista (sem ele, o rodapé "sair" entra antes do </body>), {nome}/{empresa} (empresa protegida);
  marcadores `<!--so-email-->…<!--/so-email-->` e `<!--so-pagina-->…<!--/so-pagina-->`: o e-mail leva o começo + o convite
  "Ver a apresentação completa" e a PÁGINA (`montarPagina` → `{documento: true}`) leva o documento inteiro sem o "só no e-mail"
  ({ler} vira #). O pré-cabeçalho do campo entra escondido logo depois do <body> (`data-preheader`). ler.html mostra o documento numa
  moldura (iframe srcdoc) da largura da tela e da altura do conteúdo (a página rola) e mede como antes; os CLIQUES dentro da página vão
  para `/api/m` acao `clique` → `funil_eventos` tipo 'clicou' (um por link, chave `pagina-clique:<envio>:<sha1>`) + `recontar_envios`
  (o Brevo só vê os cliques do e-mail). Editor: ajuda dos marcadores e prévia "Página" do documento. Imagens dos e-mails ficam em
  `public/email/<campanha>/` (endereço plataforma.mentorei.com.br/email/...). Aba nova RESULTADOS do funil (`telas/funis-resultados.js`,
  por pessoa): recebeu → chegou → abriu (iPhone à parte) → abriu a apresentação → leu até o fim → clicou para o site; empresas que
  conversaram depois do 1º envio (interações email/whatsapp/ligação/reunião/apresentação/proposta, sem o "Engajou no funil") e com
  reunião; até onde leram (25/50/75/90%), tempo típico, onde clicaram (por utm_content: `NOME_LINK`), por sistema, quem saiu e
  "Quem engajou" (lista para Vendas). Sem script novo. Funil "Apresentação Mentorei para cooperativas de crédito" (lista fria, ter a qui 9h a 12h)
  criado PARADO com o e-mail 1 (documento de `public/email/apresentacao/email.html`, gerado fora do git em /home/claude/email da
  sessão de 17/12); ela escolhe as empresas e liga.
  LISTA FRIA DAS COOPERATIVAS (17/12/2026, pedido dela: funis automáticos "com começo, meio e fim", sem passar do limite por dia, e
  no fim a lista dos quentes). Funil 1 "Apresentação Mentorei para cooperativas de crédito" (015f8461…, frio, ter a qui 9h a 12h,
  remetente "Juliana Foresti | Mentorei"): e-mail 1 = a apresentação (documento) e 2 a 5 em texto (dias 4, 5, 6, 7: Somos Todos
  Negócios, depoimento do Sicoob Centro BR, plano de 2027 + Sescoop, "Último e-mail, prometo" pedindo resposta agora/depois/não);
  textos em /home/claude/email/sequencia/emails.mjs (fora do git). REGRA: 1 clique (abrir a apresentação ou qualquer link, menos os
  automáticos de até 120 s) → funil 2 "Apresentação Mentorei · cooperativas interessadas" (7c1e2a40…, 2 e-mails: convite para 20
  minutos em /agendar/ e "Três perguntas para o plano de pessoas de 2027") + aviso em Vendas (a oportunidade de A prospectar anda
  para Primeiro contato, próximo contato no dia útil seguinte 9h, responsável Juliana): a lista dos quentes = Meu dia, e-mail das 8h
  e aba Resultados ("Quem engajou"). Respostas aos e-mails chegam no contato@ (não são contadas pela plataforma). ENTRARAM 371
  cooperativas de crédito que nunca compraram (A prospectar sem lista, sem conversa aberta, sem turma/programa; e-mail do contato
  com marketing ou, sem ele, o e-mail geral do Banco Central; fora valoresareceber/ouvidoria/sac/noreply etc. e descadastros), na
  ordem de prioridade por `entrou_em` (estado com clientes +2, porte Grande +2/Central +1, contato com nome +1, Sicoob +0,5).
  Agro e franquias ficam para funis próprios (o texto é de crédito). MOTOR (17/12): AQUECIMENTO em `configuracoes.funis.aquecimento`
  {marketing: [25,35,50,70,90,120,150,200,250], principal: [30,40,60,80,100,120,150]}: o limite do dia é o degrau dos dias em que a
  conta já mandou e-mail de funil (`limiteDoDia`/`diasDistintos` em funis-regras.js, `limitesDeHoje` em lib/funis.mjs, também na tela
  do LIGAR e no cartão "Envio dos e-mails"; "Salvar limites" mantém a escada). FILA: quem já começou a sequência vem antes dos novos
  (a cadência não atrasa) e, entre os novos, a ordem de `entrou_em`. RODAPÉ da lista fria (funil publico 'frio', e-mail em texto):
  `RODAPE_FRIO` "…porque este endereço aparece como contato profissional público da sua organização." Teste (fora do git):
  /home/claude/teste-aquecimento/t.mjs (banco e Brevo de mentira, 9 dias). ENTREGABILIDADE (mail-tester 17/12: 4,7/10): o DMARC
  FALHA porque o Brevo assina com o domínio dele (d=…brevosend.com), não com mentorei.com.br: falta terminar a autenticação do
  domínio na conta do Brevo (judforesti@gmail.com, plano grátis; o TXT "brevo-code" não existe na raiz) e fazer o mesmo na conta de
  marketing quando ela for criada. O SPF da raiz ainda tem RD Station e não tem o Brevo. IP compartilhado do Brevo em 2 listas
  pequenas (Hostkarma, SWINOG). Antes de LIGAR: autenticar o domínio, criar a conta de marketing e ver a nota de novo. Testes (fora do git): /home/claude/email/plataforma/teste.mjs (montagem) e
  visual.py (ler.html com /api/m de mentira), /home/claude/email/tres (aba Resultados com banco de mentira).
- Visual (2026-10-08, aprovado por prévia): petróleo escuro + branco + bege escuro, contraste alto, SEM mudar layout (ela não quer
  reaprender a navegar). Tudo em `public/assets/app.css`: `--lima`/`--verde` apontam para o bege (código antigo continua valendo);
  `--ok` verde só para estados ok; `.cab` é a faixa clara de título; `.cartao.destaque` = cartão petróleo; `.cartao.numero` com borda bege.
  Barra do topo petróleo com `logo-clara.png`. Toda tela nova deve seguir essas classes, não cores soltas.
- MARCA DA PLATAFORMA (18/11/2026): o logo Mentorizar (17/11) CONFUNDIU as pessoas e ela pediu para VOLTAR o logo da MENTOREI com o ®
  na plataforma, com "GESTÃO DE PROGRAMAS DE MENTORIA" embaixo. Imagem `public/assets/mentorei-gestao-clara.png` (660×133: o
  logo-clara.png de sempre + a frase em Manrope 700 bege #C8AE7C, com espaço entre as letras para ir do M ao I, sem passar do ®;
  gerada por PIL em /home/claude/logo-volta, fora do git). Usada no menu (topo 42 px de altura, 38 px entre 900 e 1240 px; lateral
  180 px de largura; celular e gaveta 36 px), no login (300 px de largura, 230 no celular), em criar senha, nos vídeos de boas-vindas
  e no pré-bloqueio do mentor. Abas voltaram a "Mentorei Mentorias"/"… · Mentorei". O SLOGAN "Menos planilha. Mais mentoria."
  CONTINUA (título do login e pé de criar senha). `mentorizar-clara.png` ficou no repositório sem uso (caso ela queira de volta).
  Favicon continua o M. O Dinamiquei NÃO mudou (o Ao Vivo continua com o logo Dinamiquei).
  DINAMIQUEI (17/11, decisão dela): o Mentorei Ao Vivo passou a se chamar Dinamiquei ("Interação para encontros ao vivo", by Mentorei;
  slogan "Slides que puxam conversa."). Logo para fundo claro em `public/assets/dinamiquei-escura.png` (tinta #0A0A0A + ponto #A8DB0A,
  1000×268, sem o slogan). Na plataforma, o cartão do módulo virou "Rodar mentoria no" + logo (`.av-titulo` em app.css) e o botão do
  cartão e o do alto do módulo viraram "▶ Deixar a aula mais dinâmica". No site do Ao Vivo (aovivo/, 17/11): logo para fundo escuro
  `aovivo/img/dinamiquei-clara.png` (letras creme #EEE7DE + ponto verde) no lugar do logo Mentorei + "Ao Vivo" (entrada do aluno 34 px,
  editor 36 px, painel 32 px, telão 6cqh, cartão de compartilhar 112 px); títulos das abas "Dinamiquei"; textos "Mentorei Ao Vivo" →
  "Dinamiquei" (também na plataforma, 17/11: Gestão › Aulas ao vivo, aviso da presença, rodapé do e-mail de materiais, prompt da IA;
  contatos novos em Pessoa física e no funil entram como "Dinamiquei · <aula>", os antigos ficam "Ao Vivo · <aula>"). O endereço continua mentorei-aovivo.netlify.app. DEPLOY DO AO VIVO (o shell não alcança a Netlify): push no GitHub
  (repo público) → no navegador do Claude, em mentorei-aovivo.netlify.app, JSZip de /js/vendor/jszip.min.js monta o zip com os
  arquivos de aovivo/ lidos de raw.githubusercontent.com/<commit> + js/vendor do próprio site (sem sql/) e manda POST multipart
  (campo "zip", mode no-cors) para <proxy-path do deploy-site do conector>/api/v1/sites/<site>/builds; conferir no conector.
- MENU (2026-10-09, pedido dela com as Propostas 3 e 4): 3 grupos (Mentoria, Gestão, Negócio) em DOIS formatos que cada pessoa escolhe
  (topo com menus suspensos ou barra lateral de 264 px; abaixo de 900 px vira barra + gaveta). UMA lista `GRUPOS` em `app.js`
  (item: nome, ícone Lucide, rota, `pode` = mesmas permissões do menu antigo; grupo vazio some; mentorado tem Minha mentoria,
  Ferramentas e Meus dados em Mentoria). Desenho em `public/assets/menu.js` (ícones Lucide embutidos) e `menu.css` (cores em
  variáveis --mn-*: fundo #091216, destaque LIMA #C8F04A só no menu, conteúdo #F3F5F4). Escolha em localStorage
  "mentorei.formatoMenu" (topo|lateral, padrão topo), aplicada no <head> do app.html antes de desenhar. Caminho "Grupo › Página"
  (`.mn-caminho`) entra no começo de cada tela; quando a tela começa com `.cab`, ele fica dentro da faixa clara. Papel embaixo do
  nome: "Admin · Mentor(a)" (sem gênero no cadastro, então "(a)"). Para achar o item atual, app.js mapeia rotas de detalhe
  (turma, módulo, sessão, pessoa...) para o item do menu. privacidade.html ainda usa o cabeçalho antigo (.topo em app.css).
- FOTOS (2026-10-10, um mentor não conseguia colocar a foto): o envio usava `upsert: true`, que no Storage exige permissão de SELECT
  e UPDATE na pasta, e a pasta pública `fotos` (script 03) só tem INSERT da própria pasta → "Você não tem permissão". Agora
  `enviarFotoPerfil()` em `perfil-comum.js` envia com nome novo SEM upsert e já grava `perfis.foto_url` (não espera o salvamento
  automático). Abre também foto que o `createImageBitmap` não abre (tenta pela imagem comum) e reduz para 400 px. Incentivo:
  faixa "Coloque a sua foto" abaixo do título de qualquer tela para quem está sem foto (`telas/foto-lembrete.js`, ligada no app.js;
  "Agora não" = 3 dias em localStorage), foto no menu (`menu.foto(url)`, evento `mentorei:foto`), e cartão "Fotos de perfil" no
  Painel (quantos têm foto, quem já entra e está sem, "Lembrar pelo WhatsApp" e "Colocar a foto" pela administração em #/pessoa/id).
- FOTOS DA AULA (2026-10-10, script 29): cartão "Fotos da aula" no módulo da turma; mentor do módulo e administração colocam várias
  de uma vez (reduzidas no navegador: 2000 px + miniatura 480 px) em `turmas/<módulo>/foto/` e `foto-mini/`, linha em
  `modulo_arquivos` com tipo 'foto'. Foto grande com anterior/próxima (setas), Baixar; mentor apaga só as dele. Sem o script 29 a
  tela avisa (administração: "falta rodar o script 29"; mentor: "avise a Cintia"). Os nomes dos mentores no módulo aparecem com foto.
- PERCEPÇÕES POR VOZ (2026-11-09, pedido dela: "gravar as percepções assim como o mentor faz nas mentorias individuais"): botão
  "🎤 Falar" no cartão "Percepções sobre a aula" do módulo (mentor do módulo e administração; quem só lê não vê). Mesmo ditado das
  anotações da sessão (reconhecimento do navegador, pt-BR, sem gravar áudio nem mandar nada ao servidor): a frase entra no fim da
  caixa e o salvamento automático grava (1ª vez marca percepcoes_em/por, como digitando). Lógica em `public/assets/voz.js`
  (`ditado({ avisar })` → `ligar(botao, area, aviso)` / `parar()`; sair da tela desliga); sessao.js continua com a cópia própria.
  Texto digitado sem ponto final ganha o ponto antes da frase falada (só no voz.js). Sem script novo.
- MATERIAIS NECESSÁRIOS NO MÓDULO (2026-10-21, script 40, `telas/materiais-modulo.js`, pedido dela: lugar no módulo da turma para
  colar, preencher ou subir o checklist de ferramentas, áudio e vídeo e materiais de apoio). Cartão "Materiais necessários" na coluna
  da esquerda (depois de Recomendações): itens em `modulo_materiais` (categoria ferramenta/audio_video/apoio/outro, texto, quem
  providencia opcional mentorei/mentor/cliente, pronto com quem marcou e quando, ordem). Incluir um a um (o tipo acompanha o que se
  escreve), "Colar ou importar lista" (texto colado ou arquivo .docx/.xlsx/.csv/.pdf/.pptx/.txt lido no navegador → `lerLista`: títulos
  "Ferramentas:", "Áudio e vídeo", "Material de apoio:" separam; sem título adivinha por palavras; [x]/☑/coluna "x" = pronto; prévia com
  o tipo para trocar; repetidos não entram; opção de guardar o arquivo), "📎 Anexar arquivo" (tipo 'material' em `modulo_arquivos`,
  `turmas/<módulo>/material/`, até 50 MB; vídeo maior = link do Drive/YouTube como item, que ganha botão "Abrir") e "Copiar para outros
  módulos" da turma (sem o pronto, sem repetir). Editam e marcam: administração e mentor do módulo; outros mentores da turma só leem.
  Sem o script 40 o cartão avisa (administração: "falta rodar o script 40"; mentor: "avise a Cintia"). Teste local: launch.json
  "materiais-teste" (porta 8809) do site do Radar, scratchpad da sessão f7f49e9c (`?sem40=1` = sem o script; md1 tem itens).
- ALUNOS DAS TURMAS E ÁREA DO ALUNO (2026-10-27, script 44, pedido da Juliana: os alunos das trilhas recebem convite, entram com
  senha e veem a trilha). Papel novo `aluno` (perfis/convites). Tabela `turma_alunos` (uma linha por turma; e-mail minúsculo e ligado
  ao login pelo gatilho `ligar_aluno_perfil` e por `criar_perfil_do_convite`; `ativo` = está na turma; `convidado_em`). Página da turma:
  cartão "Alunos da trilha" (`telas/alunos-turma.js`): administração cola a lista da planilha (nome, e-mail, WhatsApp, cargo; tab, ; ou ,)
  ou IMPORTA a planilha (.xlsx/.xls/.csv/.ods, SheetJS do CDN; `linhasDaPlanilha` acha o cabeçalho Nome/E-mail/WhatsApp-Celular/Cargo
  nas 10 primeiras linhas e ignora as outras colunas; sem cabeçalho, manda a linha inteira; o resultado cai na mesma caixa e prévia),
  corrige e-mail/WhatsApp na tabela, manda convite por e-mail ("Convidar todos de uma vez" = todos ainda sem convite; ou os marcados;
  ou "Enviar convite"/"Reenviar" em cada linha, pedido dela 27/10) ou WhatsApp (link que não expira), tira/volta aluno; mentor só vê
  os nomes. Nada sai sozinho. `/api/convidar` aceita `papel: 'aluno'` + `turma_aluno_id` (e-mail do convite fala da trilha:
  `enviarLinkPorEmail({ trilha })`); quem já tem login (mentorado individual, ou aluno de outra trilha que já entrou) só é ligado, sem
  e-mail (`ja_tem_login`; `reenviar: true` força o link novo). "Ver como o aluno vê" = `#/trilha/<turma>` em PRÉVIA para equipe.
  ÁREA DO ALUNO `#/trilha[/<turma>]` (`telas/minha-trilha.js`, menu "Minha trilha" + "Meus dados"; mentorado com trilha também ganha o
  item): tudo vem da função `minhas_trilhas()` (security definer) — o aluno NUNCA lê turmas/modulos direto (percepções e recomendações
  são internas). Mostra empresa, trilha, próxima aula com "Entrar na aula" (link do módulo), módulos com data, mentores, slides para
  alunos, tarefas, gravação e "Avaliar esta aula" (janela de `avaliacao-regras.js`). Primeiro acesso do aluno: `TERMO_ALUNO` e
  `AUTORIZACOES_ALUNO` (termos.js; WhatsApp opcional); sem lembrete de foto.
  LOGO E CORES DO CLIENTE (pedido dela 27/10): `empresas.marca` jsonb { logo: {caminho, largura, altura}, principal, destaque, paleta
  ('azul'… de PALETAS, 'logo' ou 'propria'; vazio = Mentorei) }, vale para todas as trilhas da empresa. Cartão "Logo e cores da área do
  aluno" na página da turma, só administração (`telas/marca-cliente.js`): logo na pasta pública `fotos/logos/<empresa>/` (mesmo
  `paraPng`/`logoAnterior` das propostas, exportados de proposta.js; "Usar o logo da proposta"), 9 paletas, "Usar as cores do logo"
  (`coresDaImagem`), duas cores à mão e prévia. Regras em `public/assets/marca.js`: `tema()` ajusta o tom até ler bem (principal × branco
  ≥ 7; destaque × principal ≥ 4,5; texto do botão preto ou branco ≥ 4,5) e devolve as variáveis (--petroleo, --bege…, --tr-btn-texto)
  que minha-trilha.js põe no elemento da tela (classe `tr-marca`); o menu continua da Mentorei. Logo também no e-mail do convite
  (`modeloEmail({ logo })`). A tela de login é a mesma para todos (antes de entrar não se sabe a empresa).
  MÓDULO: cartão "Para os alunos" (`telas/alunos-modulo.js`): `modulo_arquivos.tipo` 'aluno' (PDF dos slides para alunos; os slides
  oficiais/do mentor continuam só da equipe, decisão dela) e 'tarefa' (tarefa/ferramenta: PDF, Office, ZIP, imagem), pastas
  `turmas/<módulo>/aluno|tarefa/`; envia administração e mentor do módulo; o aluno baixa pelo storage (política `turmas_aluno_ler`).
  SLIDES DO MENTOR TAMBÉM PARA OS ALUNOS (2026-10-31, pedido dela para o tutorial do mentor): ao enviar em "Slides dos mentores", uma
  janela (`janelaSlidesMentor` em turmas.js, no lugar do confirm) pede "O QR code está no último slide" (obrigatório) e "Liberar
  também para os alunos" (já marcado se for PDF; se for PowerPoint/Keynote, escolhe ali o PDF). Grava o do mentor (tipo 'mentor') e
  uma cópia em `<módulo>/aluno/` (tipo 'aluno'), que entra em "Para os alunos". Sem script novo.
  GRAVAÇÕES (decisões dela: gravações do Zoom TODAS numa pasta só do Drive da contato@; link "qualquer pessoa com o link", visível só
  dentro da plataforma): tabela `gravacoes` (drive_id único; modulo_id vazio = sem aula; `ignorada`; `compartilhada`; `aviso`).
  `netlify/lib/gravacoes.mjs`: lê a pasta e subpastas (3 níveis, só vídeo), data pelo nome (GMT… do Zoom na nuvem = UTC; pasta
  "AAAA-MM-DD hh.mm.ss Tópico" = Brasília; dd-mm-aaaa = dia) ou pela chegada no Drive; liga ao módulo online cujo horário bate
  (−90 min a fim+30); empate = palavras do nome vs empresa/turma/título, senão fica para a administração; ignora antes de 25/07/2026;
  libera `anyone/reader` só no que está ligado a módulo (desligar/ignorar fecha). Regras testadas com node (scratchpad 81051e2a
  testes/regras.mjs). `/api/gravacoes` (status, pasta, ler, ligar, ignorar, colar [admin ou mentor do módulo]), `gravacoes-agendada`
  (minuto 40 de cada hora) → `gravacoes-fundo` (background). Cartão "Gravações das aulas" na lista de Turmas (`telas/gravacoes-admin.js`):
  conectar o Google de novo (o escopo passou de drive.file para `drive` completo em google-conectar), colar a pasta, procurar agora,
  "Gravações sem aula" para escolher e "Colocar gravação à mão" (escolhe a aula + link). GRAVAÇÃO À MÃO (pedido dela 27/10): também
  no módulo, botão "+ Colocar gravação à mão" (link do Drive, YouTube, Vimeo ou Zoom; `/api/gravacoes` acao colar, `gravada_em` = data
  do módulo; link do Drive é liberado sozinho); a colocada à mão tem "Apagar" (administração ou quem colocou). Vídeo só no computador:
  subir para o Drive (arquivo de vídeo não vai para o Supabase, limite de 50 MB). Se o Workspace bloquear compartilhar fora do domínio, o aviso aparece com o passo a passo do admin.
  GRAVAÇÕES DO ZOOM (script 46, 27/10; ela descobriu que as aulas ficam na NUVEM DO ZOOM, com link e senha; são 2 contas pagas e ela é
  administradora): `netlify/lib/zoom.mjs`. Cada conta = app "Server-to-Server OAuth" no marketplace.zoom.us (escopos: View all user
  recordings `cloud_recording:read:list_user_recordings:admin` e View all user information `user:read:list_users:admin`); Account ID,
  Client ID e Client Secret colados no cartão "Gravações das aulas" (Turmas) → `/api/gravacoes` acao `zoom_ligar` testa e guarda em
  `integracoes` chave 'zoom' ({contas: [...]}; nunca volta à tela; `zoom_tirar` desliga). `lerGravacoes()` lê Zoom e depois Drive
  (opcional, agora num <details>). Por conta: usuários (sem permissão = 'me') → `/users/{id}/recordings` em janelas de 30 dias (1ª
  leitura desde 25/07, depois 45 dias para trás); só reunião com MP4; `escolherModulo({ inicio: start_time, nomes: [topic] })`; SEM
  aula de turma no horário (ex.: mentoria individual) NÃO é guardada; ambígua vai para "Gravações sem aula". Guarda `zoom_id` (uuid,
  único), `senha` (password), `link` = share_url + `?pwd=` recording_play_passcode (documentado pelo Zoom). Aluno vê "Assistir" + senha
  com "Copiar" (`minhas_trilhas` do 46 devolve `senha`). Colar à mão aceita senha. O passo a passo do cartão (09/11) já pede os 4 escopos
  de uma vez (gravações, usuários e os 2 da presença, pelo grupo e pelo código) e o ajuste de autenticação das gravações; está em
  PORTUGUÊS com o inglês entre parênteses (o Zoom dela é em português) e os campos se chamam ID da conta, ID do cliente, Segredo do cliente. Telas leem `gravacoes` com `select('*')` (funciona
  antes e depois do 46). Ajustes no Zoom para o aluno assistir: desligar "exigir autenticação para ver gravações na nuvem"; conferir
  se apaga gravações depois de N dias. Testes com Zoom e banco de mentira: scratchpad 81051e2a testes/zoom.mjs.
  Teste local: launch.json "alunos-teste" (porta 8820) do site do Radar, scratchpad da sessão 81051e2a (teste/, `?quem=u-aluno`, `?sem44`).
- VISUAL NOVO DA ÁREA DO ALUNO E DO MENTORADO (2026-10-28, opção A da prévia https://claude.ai/artifact/LpvHnCNkQNPoE4LkZHHhPK,
  fase 1 de 4). Peças em `telas/area-aluno.js` (saudação, cartão escuro com anel de %, números, bloco da data, jornada em bolinhas,
  `aplicarMarca`) e classes `.aa-*` no fim do app.css; usadas por minha-trilha.js e minha-area.js (Minha mentoria perdeu a tabela
  "Próximas sessões": a jornada mostra as sessões; falta/cancelada = bolinha riscada). Decisões dela: para aluno e mentorado o menu é
  SEMPRE lateral (sem a escolha topo/lateral; `html.area-aluno` esconde o seletor e o caminho "Grupo › Página"; o grupo se chama
  "Minha área") e o MENU TAMBÉM GANHA AS CORES DO CLIENTE (app.js chama `aplicarMarca`: --mn-fundo/--mn-destaque e as variáveis da
  tela; marca do programa do mentorado, senão a da 1ª trilha; sem marca = petróleo e bege, não o lima da equipe). A equipe não muda.
  FASE 2, FERRAMENTAS DA TRILHA (2026-10-28, script 48): `turma_ferramentas` (turma, ferramenta do arsenal, `modulo_id` = abre no DIA
  do módulo, vazio = desde o começo; administração muda tudo, mentor da turma lê; desde o script 61 o mentor inclui para os módulos
  que ELE dá e muda/tira só as que incluiu, pelo `criado_por`) e `testes_alunos` (resultado do aluno: turma + perfil;
  aluno cria/atualiza/lê o dele, mentor da turma e administração leem; a empresa nunca). Cartão "Ferramentas da trilha" na página da
  turma (`telas/ferramentas-turma.js`; o mesmo cartão vai no MÓDULO como "Ferramentas para os alunos neste módulo", `{ modulo, souMentor }`,
  só com as daquele módulo, script 61): incluir (só as ONLINE `interna` com ficha no arsenal), escolher o módulo em que abre, tirar
  (respostas ficam), "N de M alunos já fizeram" (M = todos os ativos, até quem não entrou), "Ver respostas" (janela com quem fez,
  quem falta e o resultado por `htmlResultado`), "Ver a ferramenta" (prévia). Aluno: rpc `ferramentas_da_trilha(turma)` (security
  definer; nome, resumo, módulo, data e o `feito_em` dele) → seção "Ferramentas da sua trilha" em minha-trilha.js (feita / aberta com
  "Fazer agora" / fechada com cadeado "Abre no módulo N · data"; "Nova" = aberta há menos de 14 dias e não feita; "Ver meu resultado")
  e o número do meio do cartão vira "ferramentas feitas". A ferramenta abre em `#/ferramenta/<id>/<turma>`: ferramenta-online.js
  guarda em `testes_alunos` (aluno ou mentorado que faz a trilha), manda nome/e-mail/WhatsApp/cargo de `turma_alunos` e a empresa da
  trilha; sem turma continua o caminho do mentorado (`testes`). Sem o script 48 a seção do aluno some e o cartão avisa.
  FASE 3, "SUA PARTICIPAÇÃO" (2026-10-28, SEM script novo): a presença, o envio de tarefas e o painel do RH já tinham sido feitos no
  mesmo dia pela conversa do escopo da Cláudia (script 49, abaixo); a fase 3 só desenha a grade em cima disso. Aluno (minha-trilha.js,
  fora da prévia): linhas Presença (`presente` de cada módulo em minhas_trilhas: Presente/Faltou/Sem registro/futuro), Tarefas enviadas
  (arquivo 'tarefa' com `entregas.arquivo_id` do aluno) e Ferramentas (script 48; as "desde o começo" contam no 1º módulo), "Você fez X
  de Y combinados" e aviso de que pode ir para a empresa. Mentorado (minha-area.js): a mesma grade por sessão (presença pela situação
  da sessão: falta = Faltou, cancelada = sem bolinha; tarefas das concluídas). `grade`/`legendaGrade` em area-aluno.js, `.aa-pt
  sim|parcial|pendente|nao|sem|futuro|nada`. Uma 1ª versão desta fase (outro script 49, leitura do Zoom própria, "Marcar como feita",
  tabela da turma) foi DESCARTADA por repetir o escopo da Cláudia: ficou só na branch `claude/fase3-presenca-guardada`, nunca publicada.
  Decisão dela (28/10): a participação de cada aluno com o nome pode ir para a empresa; as respostas das ferramentas e a pausa, nunca.
  Próxima fase (decidida, ainda não feita): 4) "Pausa só para você": autoavaliação que SÓ o aluno lê (nem a administração; RLS de verdade). Teste local: launch.json "area-aluno-teste" (porta 8830) do worktree, servidor em
  `%TEMP%\aa-teste` (cópia do kit da sessão 81051e2a; caminho curto porque o Python não abre o scratchpad, longo demais);
  `?quem=u-aluno`, `?quem=u-mtd`, `&marca=verde`. Prints de página inteira: Edge headless (`--screenshot`, largura mínima ~500 px).
- ESCOPO DA CLÁUDIA (LMS), 2026-10-28, script 49 (`supabase/49-presenca-rh-envios-lembretes.sql`). A Cláudia mandou um escopo de LMS;
  a Juliana escolheu fazer: presença puxada do Zoom, aulas na agenda do aluno, envios do aluno (como o do mentorado), login e painel
  do RH, números que faltavam no Painel e lembretes aos mentores. Nada disso muda o que já existia; sem o script 49 as telas avisam.
  PRESENÇA: tabela `presencas` (módulo + `turma_aluno_id`, presente, minutos, origem manual|zoom|arquivo). Cartão "Presença dos alunos"
  no módulo (`telas/presenca-modulo.js`; admin e mentor do módulo marcam, os outros mentores da turma leem): "Puxar do Zoom"
  (`/api/presenca-zoom` → `participantesDaReuniao` em lib/zoom.mjs: número da reunião do link do módulo, `/past_meetings/{n}/instances`
  → a vez mais perto da data do módulo (±12 h) → `/report/meetings/{uuid}/participants`; precisa dos escopos
  `meeting:read:list_past_instances:admin` e `report:read:list_meeting_participants:admin` no app do Zoom, além do script 46 e das
  contas ligadas), "Importar lista de presença (arquivo)" (relatório do Zoom, Teams ou Meet, .csv/.xlsx) e Presente/Faltou à mão.
  Regras puras em `public/assets/presenca-regras.js` (juntar entradas da mesma pessoa, ler planilha, ligar participante a aluno por
  e-mail → nome igual → primeiro+último → inicial do sobrenome → apelido curto, sempre só se for um aluno só; presente = metade da
  duração; `FREQUENCIA_MINIMA` = 75%; testadas no Node). Janela "Conferir a presença" antes de gravar (não reconhecidos = escolher quem
  é). Gravar atualiza `modulos.participantes_presentes`. "Alunos da trilha" ganhou a coluna Presença e a frequência média.
  ENVIOS DOS ALUNOS: a mesma tabela `entregas` (mentorado_id virou opcional; `turma_aluno_id`, `modulo_id`, `arquivo_id`) e a mesma
  pasta privada (`<turma_aluno_id>/<envio>/…`); `entregas.js` (`abrirEnvio` com `alunoId`). Aluno: "Enviar a tarefa feita" em cada
  tarefa do módulo e "Seus envios" (+ documento). Equipe: cartão "Envios dos alunos" no módulo e na turma (`telas/envios-alunos.js`),
  bloco "Envios novos dos alunos" no Painel e em Minhas turmas. RESPOSTA DO MENTOR (vale também para o mentorado): `retorno`,
  `retorno_em`, `retorno_por`; botão "Responder" na lista da equipe; quem enviou lê na área dele e recebe e-mail na 1ª resposta
  se autorizou e-mails (`/api/entrega` acao 'retorno'). E-mail aos mentores do aluno: os do módulo (sem módulo, os da turma).
  AGENDA DO ALUNO: "Pôr no Google Agenda" em cada aula (link pronto do Google) e "As aulas na sua agenda": link secreto por pessoa
  (`/api/trilha-calendario`, POST devolve; GET `<perfil>.<hmac>.ics`) que o Google (`render?cid=webcal…`), o iPhone e o Outlook
  assinam e atualizam sozinhos. minhas_trilhas() passou a devolver `aluno_id` e `presente` por módulo ("Você esteve"/"Falta registrada").
  RH DA EMPRESA: papel `rh`; tabela `empresa_rh` (empresa, nome, e-mail, cargo, WhatsApp, `perfil_id` pelo e-mail, ativo, convidado_em).
  Administração: Painel → Empresas e programas → "Acesso do RH" (`telas/rh-acesso.js`: cadastrar, convite por e-mail ou WhatsApp,
  tirar/devolver acesso, "Ver como o RH vê" = `#/rh/<empresa>`); `/api/convidar` aceita `papel: 'rh'` + `empresa_rh_id` (RH que já
  entra só ganha a empresa). RH: menu "Painel da empresa" + "Meus dados", termo `TERMO_RH`, cores do cliente no menu e na tela.
  `telas/painel-rh.js` lê SÓ a rpc `painel_rh(empresa)` (security definer): trilhas (alunos com presença e situação, encontros com
  presentes e avaliações, nota/NPS só com 3+ respostas, certificados) e mentorias individuais (sessões feitas, faltas, tarefas);
  nunca percepções, anotações, envios ou respostas. "Baixar em Excel". O TERMO_ALUNO agora diz que o RH vê presença e conclusão.
  PAINEL: bloco de números das trilhas em "Mentoria em grupo" (rpc `numeros_trilhas(empresa)`, só admin, segue o filtro de empresa):
  alunos e quantos entraram, frequência, conclusão (75%), encontros com chamada, nota, NPS, "vão usar boa parte ou quase tudo no trabalho" (antes do script 82, "aprenderam bastante"), certificados,
  envios e gravações.
  LEMBRETES AOS MENTORES (`netlify/functions/mentor-lembretes.mjs`, todo dia 8h): por módulo e mentor, só se falta algo: 3 dias
  antes = slides do mentor; 2 dias antes = ferramentas (arquivos "tarefa" + "Materiais necessários" de ferramenta) e slides com o QR
  (quem envia os slides confirma o QR); 1 dia depois = percepções ("avaliar a turma"), presença dos alunos e fotos. Uma vez por tipo
  (`avisos_mentor`); lembretes do mesmo dia vão juntos. Desligar: `configuracoes.lembretes_mentor = {"ligado": false}`.
  Teste local: launch.json "lms-teste" (porta 8840), servidor em `%TEMP%\lmst` (cópia do kit da área do aluno + presença, envios,
  RH: `?quem=u-claudia`, `?quem=u-aluno`, `?quem=u-rh&marca=verde`); testes de Node (regras, lembretes, agenda, Zoom) em `%TEMP%\lmsed\t`.
- AVALIAÇÃO DAS TURMAS (2026-10-11, script 31; substitui o Google Forms e o QR colado à mão do script 30, cuja tabela `qr_avaliacao`
  ficou sem uso). Proposta aprovada: https://claude.ai/artifact/7bBE6Xw7sfgMtnF5tt6JH4. Decisões dela: TUDO ANÔNIMO (não se grava
  nome, login, IP nem aparelho; nem a Mentorei sabe quem respondeu); NENHUMA NOTA PARA O ALUNO NEM NPS PARA O MENTOR (decisão dela,
  06/11/2026: antes o aluno via no fim a média de recomendação 0–10 e o total pela rpc `avaliacao_contador`, que ficou sem uso; agora o
  fim é só o agradecimento e /api/avaliar devolve só {ok}; o NPS (−100 a +100) só a administração vê: cartão do módulo, Gestão ›
  Avaliações, Painel; sai do e-mail ao mentor; o painel do RH continua com NPS); comentários vão DIRETO ao mentor (ela não quer
  ler antes). Ela vai mandar a planilha das respostas antigas do Forms: importar em `avaliacoes` com origem 'google_forms', `formacao`
  = nome que o aluno escreveu, escalas antigas em `extras` (o NPS antigo ia de 1 a 10, sem o 0).
  Página pública `public/avaliar.html?m=<módulo>` (sem login; 6 telas: nota geral 0–10, régua 0–10 para aula, cada mentor, conteúdo e
  ferramentas (eram carinhas 1–5 até 03/11/2026), vai usar no trabalho + tempo, NPS 0–10, comentário com pergunta que muda pela nota + atalhos, temas). Grava pela função `/api/avaliar`
  (`netlify/functions/avaliar.mjs`): aceita de 24 h antes do início até as 23h59 do 10º dia depois da data do treinamento (decisão dela, 12/10; `janelaAvaliacao`); QR de um módulo de dia anterior cai no
  módulo da mesma turma que acontece hoje. Textos e contas compartilhados em `public/assets/avaliacao-regras.js`.
  QR code: desenhado no navegador a partir do link do módulo (`public/assets/vendor/qrcode.js`, qrcode-generator MIT), nada guardado;
  cartão "Avaliação da turma" no módulo (`telas/avaliacao-modulo.js`): Baixar (PNG 1200×1500 com título e nome do módulo), Copiar o
  link e o resultado do encontro (mentor vê só a PRÓPRIA nota de mentor pela regra de `avaliacao_mentores`; administração vê cada um).
  Gestão › Avaliações (`telas/avaliacoes.js`, `#/avaliacoes/<aba>`, só administração): visão geral, por módulo, por mentor,
  comentários, temas pedidos; filtros período/empresa/turma/mentor; Excel. `avaliacoes-email` (agendada, de hora em hora): 24 h depois
  do fim do módulo, cada mentor (termo aceito, e-mail real) recebe o resumo com a nota dele; marca `modulos.avaliacao_aviso_em`.
  HISTÓRICO DO GOOGLE FORMS (2026-10-12, aprovado por ela): 4.197 respostas (03/2023 a 06/10/2026) importadas com origem 'google_forms'
  por SQL gerado FORA do git (tem comentários): scratchpad da sessão cd1d8727, `historico/gerar2.py` (planilha baixada como CSV pelo link
  compartilhado). Rodado em 12/10: 4.197 importadas, 206 ligadas a módulo, contador 9,8. ATENÇÃO: o SQL Editor do Supabase roda cada
  comando separado e segue depois de erro: SQL para ela colar deve ter comandos independentes e que possam rodar de novo (sem temp table). A recomendação antiga era de 1 a 5 (apesar do texto "0 a 10"): gravada ×2 em `nps`; relevância→conteudo e
  materiais→ferramentas convertidas de 1–10 para 1–5 (ceil/2); didática vira nota do mentor (avaliacao_mentores) quando há módulo; tudo o
  original em `extras.escala_antiga`; `extras.chave` (md5) evita duplicar se importar de novo. 25 nomes de ALUNOS tirados de `formacao`.
  Ligação a módulo só desde 01/08/2026 (módulos anteriores não existem na plataforma), feita no próprio SQL: módulos até 3 dias antes da
  resposta, pontos por palavras do título/turma/empresa + apelidos ("desenvolvimento de líderes" = Sicredi Expansão; "trilha"/"lideranças"
  = Cresol Conexão); sem certeza fica sem módulo. Histórico não dispara e-mail (marca avaliacao_aviso_em). No relatório, respostas sem
  módulo aparecem agrupadas por mês ("Histórico de <mês>") e a didática conta na nota de mentor da visão geral (`notasDe`).
  TUDO DE 0 A 10 (2026-11-03, script 64, pedido dela: "dois jeitos, quero tudo de 0 a 10"): aula, mentor, conteúdo, ferramentas
  (turmas) e a nota da sessão que o mentorado dá (Minha mentoria, antes estrelas 1–5) passam a 0–10. O 64 dobra as respostas antigas
  (4 → 8); no histórico do Google Forms volta a nota original 1–10 (relevância, materiais, didática; só se ceil(original/2) bate),
  troca as regras do banco e grava `configuracoes.avaliacoes_escala = {escala: 10}`. Antes do 64: avaliar.mjs e minha-area.js gravam
  a metade se o banco recusar (23514), Gestão › Avaliações avisa e o e-mail ao mentor (avaliacoes-email) espera. "Satisfeito" =
  `SATISFEITO` (8) em avaliacao-regras.js. A "evolução nos pontos a desenvolver" (1 a 5, do mentor) não é avaliação: não mudou.
  VAI USAR NO TRABALHO (2026-11-16, script 82 rodado pelo conector no mesmo dia; pedido dela: "muito e bastante são bem parecidos";
  267 das 294 respostas caíram nos dois). No passo 3 do avaliar.html, "Quanto você aprendeu de novo hoje?" (Quase nada, Um pouco,
  Bastante, Muito; coluna `aprendeu`) virou "Quanto do encontro de hoje você vai usar no trabalho?" (`PERGUNTA_APLICAR`; Nada, Uma ou
  outra coisa, Boa parte, Quase tudo = `APLICAR`; coluna nova `aplicar` com check). Ela escolheu esta entre 4 opções (as outras:
  "quanto era novo" por metade, "já sabia × novidade", 3 botões) porque mede o que o RH quer ver. `aprendeu` ficou como HISTÓRICO
  (nada convertido): o módulo, Gestão › Avaliações, o Excel e o e-mail ao mentor mostram as duas, a antiga marcada "pergunta antiga";
  o Painel (numeros_trilhas: aplicar_n, aplicar_boa_parte) mostra a nova e só cai na antiga enquanto não houver resposta nova.
  painel_rh NÃO mudou (o RH não vê essa pergunta; mostrar a ele é decisão dela). avaliar.mjs grava sem `aplicar` se a coluna faltar.
  FICHAS DE PAPEL (2026-10-28, script 50): quando a turma não consegue usar o QR, a equipe tabula as fichas numa planilha e elas entram
  com origem 'papel' ligadas ao módulo (1º lote: Cresol Amazônia, Formação Ativa Idade, 26/10, Viviane, 11 fichas, `extras.lote`
  = 'papel-ativa-idade-2026-10-26'). Conversão (Muito satisfeito 5 … Insatisfeito 1, marcação dupla não conta, média arredondada):
  geral = nota geral; mentor = conhecimento/esclarecimento/linguagem/relacionamento; conteúdo = conteúdo/qualidade do assunto/assuntos
  práticos; aula = qualidade da apresentação/tempo de duração; ferramentas e NPS vazios; comentário = positivos + melhorar + sugestões;
  critérios originais em `extras.criterios_1a5`; nome de aluno escrito na ficha é tirado. Não reabre o e-mail ao mentor (aviso já marcado).
  Próximo lote: gerar o SQL do mesmo jeito (scratchpad desta sessão: %TEMP%\aval\scripts\gerar.py lê a planilha sem openpyxl).
  O módulo é achado pelo DIA da ficha (Cresol + "ativa idade"; mais de um no dia = o que tem a Viviane): a Cresol tem uma turma
  "Ativa Idade" por cidade, quase todo dia; janela de vários dias deu "não achei" (1ª tentativa dela, 28/10).
  MENTORES DO HISTÓRICO (2026-10-28, script 51, planilha `mentorei_avaliacoes_por_mentor.csv`: 2.317 respostas do Forms com o mentor,
  2.337 notas; "Ju Vivi" = Juliana + Viviane; confiança Alta/Provável): liga cada linha à resposta já importada pelo horário exato
  (Brasília ou UTC, o que achar mais) + didática, e grava `extras.planilha_mentores` {id, encontro, mentores: [{nome, didatica,
  confianca, perfil_id?}]}; quem tem cadastro (mesmo 1º nome entre mentores/tambem_mentor, só se único; "Lu" = mentora "Lu…" do
  André Decker) ganha `avaliacao_mentores` (ceil(didática/2)). Respostas mais novas que a última importada (16 a 20/10) entram como
  google_forms novas (`extras.id_planilha`, sem módulo). Menos de 90% ligadas = nada gravado. Tela: `prepararMentores()` em
  avaliacoes.js junta mentores do módulo, das notas e da planilha; sem cadastro = chave "h:<nome>" ("histórico, sem cadastro"),
  vale em Por mentor e no filtro de mentor. Gerador: %TEMP%\aval\scripts\gerar51.py. Teste local: launch.json "avaliacoes-teste"
  (porta 8851), kit em %TEMP%\avt (cópia do lmst com av-h1…h5).
- LINK DE CONVITE QUE NÃO EXPIRA (2026-10-12, reclamação: quem não entrava na hora mandava "link expirado"): o código do Supabase
  vence em horas, então o convite (e-mail e WhatsApp) leva `definir-senha.html?c=<código nosso>` assinado com HMAC da
  SUPABASE_SECRET_KEY (`netlify/lib/acesso.mjs`; trocar a chave invalida os links). Ao abrir, `/api/acesso` acao `abrir` confere,
  gera na hora um código de recuperação do Supabase e a página entra com ele. Tipo 'c' (convite) vale até a pessoa criar a senha;
  tipo 's' (Esqueci minha senha) vale 7 dias. Ao salvar a senha a página chama acao `senha_criada` (app_metadata.senha_criada_em,
  hora do servidor): links anteriores passam a mostrar "Você já criou a sua senha". Perfil desativado ou login apagado bloqueia.
  E-mail do convite sai pelo Brevo (`enviarLinkPorEmail`); sem Brevo, cai no e-mail do Supabase (que vence). "Esqueci minha senha"
  e a página de link vencido usam acao `pedir` (resposta sempre igual; no máximo 1 e-mail a cada 2 min por pessoa).
- CONVITES EM LOTE (2026-10-12, `telas/convites.js`, Gestão → Convites, só administração): mentorados + equipe numa lista com a
  situação (já entrou / ainda não entrou / não convidado / sem e-mail) e "Enviar convite por e-mail para N pessoas" (um /api/convidar
  por pessoa, resultado em cada linha). `#/convites/brasdiesel,lorena` filtra e já marca: pela empresa/programa só quem ainda não
  entrou; pelo nome da pessoa marca mesmo se já entrou; nunca marca sem e-mail, inativo ou nome com "modelo"/"teste".
- VÁRIAS TAREFAS POR SESSÃO (2026-10-12, script 33, tabela `tarefas`; helper `public/assets/tarefas.js` com `juntarTarefas()`,
  que põe `s.tarefas` em cada sessão e, sem a tabela, usa a tarefa única antiga `sessoes.tarefa*`): na sessão, "+ Adicionar tarefa"
  (texto + prazo por linha, ✕ tira; salva junto com o resto). Mentorado vê só as de sessão concluída e marca cada uma como feita;
  sessão concluída só a administração muda (trigger `protege_tarefa`). O script copia as tarefas antigas uma vez (tabela vazia).
  Ficha, Painel, Meus mentorados, lembretes, relatórios/Excel, resumo com IA e WhatsApp já leem a lista.
  Teste local: launch.json "tarefas-teste" (porta 8804) do site do Radar, scratchpad da sessão b18f9662 (?sem33 = sem o script).
- ARQUIVOS DO MENTOR PARA O MENTORADO (2026-11-05, script 66, pedido dela: mandar PowerPoint, não só PDF do arsenal):
  `public/assets/arquivos-mentorado.js`, tabela `arquivos_mentorado` (mentorado, sessao_id opcional, nome, caminho, tamanho, recado,
  enviado_por, baixado_em), arquivos na pasta privada `entregas` em `<mentorado>/do-mentor/` (limite da pasta subiu para 50 MB).
  Mandam os mentores do mentorado e a administração: na sessão (cartão "Ferramentas e arquivos enviados nesta sessão") e na ficha
  ("Arquivos enviados para…"); PowerPoint, PDF, Word, Excel, ODP/ODT/ODS, texto ou foto; recado opcional; depois, "Avisar pelo
  WhatsApp" se ele autorizou. Apaga quem mandou ou a administração. O mentorado baixa em Minha mentoria ("Arquivos que seu mentor
  mandou"); a 1ª vez marca `baixado_em` (rpc `marcar_arquivo_baixado`) e a equipe vê "Baixado em…". Sem o 66 o cartão avisa.
  NAS TURMAS (mesmo dia): os slides para os alunos aceitam PDF ou PowerPoint (antes só PDF); ao enviar os slides do mentor em
  PowerPoint, "Liberar também para os alunos" já vem marcado e vai o mesmo arquivo (Keynote/ODP/ZIP ainda pedem o PDF ou PowerPoint).
- TROCAR OU INCLUIR MENTOR NO MEIO DO PROCESSO (2026-10-20, a Cláudia ia atender a Dani e não via as sessões; antes não havia
  como mudar os mentores depois do cadastro). `telas/trocar-mentor.js`, só administração, sem script novo (admin_tudo). O que libera
  ficha, sessões, anotações e documentos é o vínculo `mentor_mentorado`; o que põe a sessão na agenda e no "hoje" de Meus mentorados
  é `sessoes.mentor_id`: a janela acerta os dois. Botões: "Trocar ou incluir mentor" no alto da ficha, "Trocar mentor" e ✎ por sessão
  no Plano de sessões, "Trocar mentor" na tela da sessão. Quem atende + quais sessões (só a de hoje/clicada, essa e as seguintes,
  escolher, nenhuma = só acesso) + quem já acompanha continua (padrão) ou sai (bloqueado se ficar com sessão em aberto). Concluída
  ou cancelada nunca muda de mentor. Depois: avisarGoogle() e WhatsApp pronto para quem entra (com link de senha se ainda não
  entrou), para o mentorado e para quem atendia antes. (Desde 17/11 o ✎ por sessão do Plano abre as caixinhas abaixo; "Trocar
  mentor" continua no alto do Plano, da ficha e na tela da sessão.) Quem sai do mentorado também sai de `outros_mentores` das
  sessões em aberto.
- DOIS OU MAIS MENTORES NA MESMA SESSÃO INDIVIDUAL (2026-11-17, script 83 rodado pelo conector no mesmo dia; pedido da Juliana:
  "às vezes atendemos dois mentores na mesma sessão com o mentorado; faça como nas turmas, que dá para flegar os mentores").
  `sessoes.mentor_id` continua o PRINCIPAL; quem atende junto fica em `sessoes.outros_mentores uuid[]` (padrão '{}'). Gatilho
  `sessoes_outros_mentores` (antes de inserir/mudar): tira repetido, vazio e o principal da lista; só a administração muda a lista
  (login que não é admin = erro "Só a administração escolhe os mentores da sessão."; servidor sem login pode); e LIGA cada um ao
  mentorado em `mentor_mentorado` (é o vínculo que libera a sessão pela RLS). Regras em agenda-regras.js: `mentoresDaSessao(s)`
  (principal + outros, sem repetir) e `juntarNomes` ("Cláudia e Isaac"). TELAS: `telas/mentores-sessao.js` (equipeDaSessao,
  escolhaDasCaixas, htmlMentoresSessao, ligarMentoresSessao, abrirMentoresSessao): caixinhas como "Mentor(es) do módulo"; cada
  clique grava na hora; o principal continua se seguir marcado, senão vira o primeiro marcado; desmarcar o último não deixa; confere
  choques na agenda de todos (verificarChoques); para quem entrou: "Pronto!" + "Avisar <nome> pelo WhatsApp" (link de senha se ainda
  não entrou; nada sai sozinho; quem se marca não recebe aviso). Onde: cartão "Quem atende esta sessão" na tela da sessão (só
  administração; sessão concluída também, para registrar quem atendeu) e ✎ de cada sessão no Plano de sessões da ficha (janela).
  A SESSÃO EM DUPLA ENTRA para cada mentor marcado em: agenda (montarEventos: `mentores` = todos; Minha agenda do mentor lê
  `mentor_id.eq.X,outros_mentores.cs.{X}`; planilha = uma linha por pessoa), choques, convite automático do Google (google-sync) e o
  "Criar convite novo" de /api/agenda, "hoje" de Meus mentorados, Painel (mentores em atividade), Gestão → Mentores (sessões feitas
  e próxima), pendências, remarcar e remarcar várias (choques de todos; cada mentor recebe as sessões dele), área do mentorado ("com
  Cláudia e Isaac"), Relatórios (Excel), relatório da jornada e o da empresa (`mentoresDe` em lib/jornada.mjs: cada mentor conta a
  sessão; `sessoes[].mentores`), resumo com IA ("Mentores (atenderam juntos)"), FINANCEIRO: pagamento do mês dos parceiros
  (`atende()` em financeiro-mentores.js), previsão, margem (hora de cada mentor) e o extrato do mentor (rpc `meu_extrato_mentor`
  do 83, com `em_dupla`). Ou seja: cada mentor marcado recebe pela sessão como se tivesse atendido sozinho.
  Testes (fora do git): /home/claude/teste-dupla (regras.mjs; t.py e t2.py no Chrome sem janela com Supabase de mentira em
  web/assets/supabase-falso.js, banco em window.__DB).
- SUSPENDER PROGRAMA (2026-10-27, mentorado desligado da empresa; script 45, `telas/suspender.js`): botão vermelho "Suspender
  programa" no alto da ficha, só administração. Janela com o que vai acontecer, motivo obrigatório e caixa "Confirmo" (o botão só
  liga com os dois). Tudo de uma vez no banco (rpc `suspender_programa`): cancela as sessões em aberto agendadas/remarcadas de hoje
  em diante ou sem data (as que já passaram ficam como estão), apaga os vínculos `mentor_mentorado` (mentores livres; a ficha sai da
  lista deles) e marca `status='suspenso'` com `suspenso_em`, `suspenso_por`, `suspensao_motivo` e `suspensao` (jsonb: situação
  anterior, mentores, sessões canceladas com a situação de antes), e grava `historico` acao='suspender_programa'. Nada é apagado.
  Ficha suspensa: faixa vermelha com data, quem e motivo; somem suspender, trocar mentor, sessão extra, remarcar e "Abrir sessão N".
  Agenda e Google Agenda tratam 'suspenso' como 'desligado'. Lista de mentorados: filtro "Suspensos".
  REATIVAR (mesmo dia): botão "Reativar programa" na faixa vermelha (admin), caixa "Confirmo" obrigatória, motivo opcional; rpc
  `reativar_programa` (no mesmo script 45): volta `status_antes`, reinsere os mentores guardados e devolve as sessões que a suspensão
  cancelou à situação anterior (as que ficaram no passado: a janela manda usar "Remarcar várias de uma vez"). `suspensao` ganha
  reativado_em/por/por_nome/reativacao_motivo e a ficha mostra a faixa "Programa reativado em…"; historico acao='reativar_programa'.
- EDITAR SESSÃO CONCLUÍDA (2026-10-14, pedido dos mentores: voltam no fim do dia para completar): no mesmo dia a Juliana pediu
  SEM PRAZO (o script 36 dava 7 dias; o 37 substitui). `trava_sessao_concluida` e `protege_tarefa`: o mentor do mentorado completa e
  corrige qualquer sessão concluída (não muda `concluida_em`/`concluida_por`). Sem o script 37 o salvamento do mentor mostra
  "falta rodar o script 37". O WhatsApp do resumo monta a mensagem no clique (texto atual).
  A tela da sessão também mostra "Ferramentas que <nome> respondeu" (tabela `testes`, as mesmas da ficha; "novo" = depois da última
  sessão concluída).
- ENVIOS DO MENTORADO (2026-10-14, script 37, tabela `entregas` + pasta privada `entregas` em `<mentorado>/<envio>/<n>-<arquivo>`,
  helper `public/assets/entregas.js`): pedido dela: o mentorado anexa documentos e manda tarefas e ferramentas preenchidas aos mentores.
  Em Minha mentoria: "Enviar a tarefa" em cada tarefa (com "Marcar a tarefa como feita" já marcado), "Enviar preenchida" nas ferramentas
  em PDF (as online não têm: o resultado já chega pela tabela `testes`) e "+ Enviar um documento"; lista do que mandou com "Visto pelo
  mentor"/"Ainda não visto" e ✕ para apagar. Arquivos: PDF, Word, Excel, PowerPoint, LibreOffice, texto, fotos (até 25 MB cada) ou só
  recado. Equipe: cartão "Documentos enviados por <nome>" na ficha e na tela da sessão; o primeiro MENTOR DO MENTORADO que baixa um
  arquivo marca `visto_em` (administração só olhando não marca); bloco "Documentos novos dos mentorados" nas pendências (Meus mentorados
  e Painel). E-mail aos mentores por `/api/entrega` (uma vez por envio, `avisado_em`; só quem aceitou o termo e tem e-mail real; sem
  anexo). Sem o script 37 os botões não aparecem. Teste local: o "tarefas-teste" (8804) serve, criando `window.__T.entregas = []`
  (e `mentor_mentorado`) e trocando de tela.
- PEDIDOS DA CINTIA (2026-10-20, sem script novo):
  AGENDA DA COORDENAÇÃO: administração que não é mentora (`papel='admin'` e `tambem_mentor` falso/nulo = a Cintia) entra em
  `d.mentores` com `coordenacao: true` (só na leitura da administração, `carregarAgenda`). Aparece no quadro, na semana, na planilha,
  em "+ Bloqueio" (já vem ela mesma) e em Agendas pessoais da equipe; botão "Minha agenda" no alto da Agenda abre o mês dela com
  bloqueios, dias de trabalho e o cartão da agenda pessoal (Outlook/Gmail). Decisão da Juliana: a equipe vê só "ocupada" — para
  quem não é ela, `agenda_pessoal` vira "Ocupada" (sem local/link/organizador) e o bloqueio perde motivo/categoria (`oculto: true`,
  abre só uma janela informativa, sem mudar). Fica FORA de: encaixe, pré-bloqueios, conferência de módulos, Números, resumo semanal
  e WhatsApp, verde de "dia livre" da equipe toda, e convites do Google (google-sync pula bloqueio de quem não é mentor).
  MÓDULOS: na turma, "Excluir módulos" (vários de uma vez; no módulo, "Excluir este módulo"): apaga arquivos da pasta `turmas`
  (foto + miniatura), apaga os módulos (o banco apaga mentores/arquivos; avaliações ficam sem módulo) e renumera os que ficam
  em ordem crescente (único turma_id+numero). "Link da sala para vários": um link para os módulos marcados (presenciais fora);
  Zoom/Meet/Teams no link muda o "onde acontece".
  DATAS A DEFINIR (2026-11-03, Sicoob Jovem: o cronograma de 4 turmas caiu e não havia como tirar os convites sem inventar data
  ou excluir o módulo): na turma, "Datas a definir" (marca os módulos; já vêm marcados os que não têm percepções) e, no módulo,
  "Deixar a data a definir" ao lado da data. `/api/google-sync` acao `a_definir` (`deixarDatasADefinir` em lib/google-sync.mjs):
  data_hora = null (o módulo fica com tudo), data antiga em `historico` (acao 'data_a_definir') e convites do módulo e dos
  deslocamentos apagados da Google Agenda: futuros com aviso aos convidados; os de datas que já passaram (a sincronização normal
  não mexe no passado; a linha de google_eventos já sumiu, então vai pelo id fixo `idDe`) sem e-mail. Sem script novo.
  DATA QUE NÃO EXISTE (03/11): antes do botão, a Cintia pôs 01/01/0001 nos módulos 1 a 3 do "QS Jovem · Turma 1" e o Financeiro
  inteiro caiu ("Invalid time value": somarDias no caixa de 90 dias). Agora `F.diaDe` trata ano < 2000 como sem data e `F.somarDias`
  não quebra; no módulo, data com ano fora de 2000–2100 não é gravada (aviso "Essa data não existe"; `dataExiste` em turmas.js).
  PROPOSTA SEM TURMA: Vendas → "✉ Enviar proposta (PDF)" (atalho `#/vendas/enviar-proposta`, também em Turmas): cliente da lista
  ou novo, contato, arquivo → oportunidade (reaproveita a aberta mais adiantada) + proposta `aprovada` com o arquivo em
  `propostas/<oportunidade>/<proposta>/` → `janelaEnviar` (exportada de proposta.js). Turma só depois da aprovação.
  Teste local: launch.json "cintia-teste" (porta 8808) do site do Radar, scratchpad da sessão 368789c4 (Cintia com bloqueio e
  agenda pessoal no base-falso.js; `?quem=u-ju` para ver como a Juliana).
- EXCLUIR TURMA COM MOTIVO (2026-12-18, script 100 rodado pelo conector no mesmo dia; pedido da Juliana: "a Cintia precisa poder
  excluir uma turma se precisar; ela deve registrar o porquê e isso fica no sistema, assim como as sócias"). Antes NÃO havia como
  excluir turma (só módulos). Botão vermelho "Excluir turma" no alto da página da turma, só administração (Cintia e sócias; RLS e a
  função conferem `eh_admin()`). `telas/excluir-turma.js` (mesmo jeito da suspensão do programa): janela com o que a turma tem
  (rpc `resumo_turma_para_excluir`: módulos feitos/futuros/sem data, mentores, alunos, presenças, envios, respostas de ferramentas,
  avaliações, certificados, vendas, plano financeiro com recebido/faturado/em aberto, despesas), atalhos de motivo ("O cliente
  cancelou o contrato", "Turma criada em dobro por engano", "Turma de teste"), MOTIVO OBRIGATÓRIO com 10+ letras e a caixa
  "Confirmo"; rpc `excluir_turma(p_turma, p_motivo)` (security definer, tudo ou nada): grava `turmas_excluidas` (turma_id, nome,
  empresa, motivo, excluida_em/por/por_nome, `resumo` e `retrato` = {turma, ligados: {"tabela.coluna": {ao_apagar
  apagado|desligado, linhas}}}, lido das FKs do próprio banco que apontam para turmas, modulos, turma_alunos e modulo_arquivos:
  tabela nova entra sozinha) + `historico` acao 'excluir_turma' e apaga a turma (o banco apaga módulos, mentores dos módulos,
  arquivos (linhas), materiais, presenças, alunos da trilha, envios dos alunos, ferramentas e respostas, valores combinados dos
  mentores; desliga avaliações, vendas, certificados, gravações, plano e despesas do Financeiro). FINANCEIRO: o plano NÃO é
  apagado; ganha o registro nas observações e, com parcela `aberto` ou `faturado`, o recado vai para `fin_planos.conferir`
  (Financeiro → Conferir) para a Vivi decidir; as linhas não mudam. Os ARQUIVOS da pasta (slides, fotos, envios) NÃO são apagados:
  com o retrato dá para DEVOLVER a turma à mão (reinserir pelo retrato, na ordem turmas → modulos/turma_alunos → filhos, e religar
  os "desligados"); a tela diz "peça à Juliana". Depois de excluir: limparCache + avisarGoogle (convites das aulas futuras saem).
  Lista em `#/turmas/excluidas` (link "Ver as turmas excluídas (N)" embaixo da lista de Turmas, só aparece com 1+): quando, turma,
  quem, motivo, o que tinha. `turmas_excluidas`: só leitura para admin; ninguém grava/muda/apaga pela tela. Testado no banco com
  turma de mentira dentro de um bloco que desfaz tudo (mentor recusado, motivo curto recusado, exclusão completa com retrato e
  recado no plano) e a tela no Chrome sem janela (/home/claude/teste-excluir, fora do git).

- FINANCEIRO (2026-10-30, pedido da Juliana; proposta https://claude.ai/artifact/SboYmvuWZKXA5d62B1ntXM, 4 etapas). Fonte de hoje:
  planilha da Cintia "Controle de NF e recebimentos.xlsx" (Drive, id 1Mgz63GMTw4FAmaIsn-EYXrBxjdLQ7Wxb: Faturamento 2021–2026, Contas =
  extrato Sicoob/Unicred, Despesas/Partners, uma aba por parceiro, Precificação/distribuição). Decisões dela (30/10): só sócias e Cintia
  veem (distribuição das sócias só as sócias); mentores NÃO veem quanto vão receber (a Cintia completa o cadastro financeiro de cada
  mentor, confere valor e horas por turma/mentoria e a plataforma calcula); fatura por módulo dado OU por parcela com data (cada turma
  ou programa diz qual); extrato do banco em arquivo; nota sai pela Contabilizei (CNPJ principal) ou pela prefeitura (outro CNPJ, quase
  sem uso); margem simulada com horas dos mentores e das sócias (hora da sócia = 3 × hora de referência dos mentores) e custo
  estimado de viagem (avião: véspera e dia seguinte, 2 noites, 3 dias de refeição e transporte; carro: km; quem paga vem da turma).
  ETAPA 1 (script 52, `telas/financeiro.js`, regras puras em `public/assets/financeiro-regras.js`, Negócio › Financeiro, só admin):
  `fin_planos` (um por turma ou programa, índice único; ou avulso; modo modulo|parcelas, valor_total, valor_modulo, emissor
  principal|outro, pagador_nome/cnpj quando paga o Sescoop etc., prazo_dias, descricao_nota), `fin_receber` (linha por módulo ou
  parcela: aberto → faturado (nota_numero, emitida, vencimento) → recebido (recebido_em, valor_recebido) | cancelado; linha em aberto
  ligada a módulo acompanha a data do módulo ao abrir a tela), `fin_despesas` (manual nesta etapa; cliente/turma/módulo, reembolsável,
  pago_em, conta, origem) e `fin_despesas_fixas` (entram sozinhas no mês, uma vez: índice único fixa_id+competencia), `fin_meses`
  (faturado da planilha 2021–09/2026 e metas 2026; antes de `configuracoes.financeiro.inicio` vale a planilha, dali em diante as
  linhas da plataforma pela data). "Montar plano" lê a proposta da oportunidade ligada à turma/programa (`sugestaoDoValor`: preço
  "por módulo" da proposta da IA, senão o total da proposta ou da oportunidade); linhas de meses anteriores nascem "Recebido" (ela
  muda). Abas: Visão geral (mês: faturado × meta × mesmo mês do ano anterior, recebido, a receber/atrasado, despesas, "Para fazer",
  barras do ano e total por ano desde 2021), Emitir nota (várias linhas na mesma nota; "Copiar texto" para o emissor), A receber (por
  nota; Recebido divide o que entrou na proporção; Voltar = nota cancelada), Turmas e mentorias (sem plano + planos), Despesas.
  CONFERIR (script 53, 30/10, pedido dela: "não quero depender da Cintia"): `fin_planos.conferir` e `fin_despesas.conferir` (texto =
  recado; vazio = conferido) e origem 'planilha'. Aba Financeiro → Conferir: planos a validar ("Abrir e conferir"; salvar limpa) e
  despesas com "É de…" (turma, mentoria individual, só o cliente, "Despesa pessoal de" sócia = categoria 'socia' + pessoa_id, ou
  Mentorei geral) + Confirmar. Regra dela: despesa que não é fixa vai para um programa; senão é despesa pessoal de uma sócia (com o
  nome). Sócias = Juliana, Viviane, Cláudia (pelo nome; `configuracoes.financeiro.socias` com ids, se um dia precisar).
  CARGA DA PLANILHA (30/10): gerada fora do git (dados financeiros) por scratchpad %TEMP%\fin53\scripts (ler.py → classificar.py →
  gerar.py → dados/carga.json, ids md5 'fin53:…', rodar de novo não duplica) e gravada pelo login dela no navegador: 10 despesas
  fixas (agência desligada: último pagamento em março) + 86 lançamentos delas de jan–set/2026, 101 despesas com recado (retiradas
  das sócias ficam de fora: distribuição), 27 planos (turmas e mentorias ativas + Adidas) com 133 linhas, valores da aba
  Faturamento 2026 (antes de outubro = recebido; outubro = nota emitida; depois = em aberto; exceções no próprio recado). Groove
  cadastrada em 30/10 (nota para ELS Informação, CNPJ 03.068.339/0001-18; mentoria individual de 3 profissionais, 7 × R$ 5.400) com plano
  avulso. Isidorus Flores fica em Holambra (nota para Johannes T. J. Kortstee, CNPJ 07.947.721/0001-52). "Holambra - HUB de inovação"
  (maio a agosto na planilha, sem valor e sem nota) é outro contrato: ela decidiu deixar de fora por enquanto (30/10).
  REEMBOLSOS DAS SÓCIAS (30/10): os "Relatório de despesas de viagem" da Cintia (PDF, um por sócia e mês; o PERÍODO às vezes está
  errado: vale a DATA DE ENVIO; gasto sem data = data de envio) substituem o reembolso agrupado da aba Contas pelo detalhe (soma igual,
  conferida): 11 relatórios → 66 gastos (pessoa_id = sócia, pago_em = dia do reembolso, observacoes com envio/reembolso), ligados ao
  cliente pelo texto (Crefaz = Maringá/Cascavel/Hortolândia, Isidorus = Holambra, Groove, Adidas, Maceió = Sicredi Expansão, Fernando =
  programa dele, Curitiba 18-19/08 = Central Sicredi); sem cliente = categoria socia com recado. Gerador: %TEMP%\fin53\scripts\reembolsos.py.
  Sem relatório ainda: Cláudia 05/02 (6.570,49) e 19/03 (1.489 e 1.560), Ju março (623,56), Pix Juliana (240), Vivi-Ju 30/09 (1.910,64).
  EXTRATOS: Sicoob 01-14/10/2026 lançado (fixas de outubro pagas, 11 saídas com recado, origem "extrato"; 3 × 8.900 do Sescoop em 06/10 =
  módulos de setembro da Sicredi Expansão recebidos; CCS 8.070 em 07/10 sem plano). Conta Sicoob 74.479-4 e Unicred 87378 são da
  FSK Capital Intelectual Ltda (CNPJ 30.589.703/0001-68), que também emite NFS-e pela prefeitura de Campinas. O da Unicred veio de 2025.
  ETAPA 2 (script 54, 30/10): DESPESA POR FOTO DO RECIBO: no "+ Despesa", "📷 Ler a foto do recibo" (foto ou PDF; foto reduzida a
  1600 px no navegador) → pasta privada `financeiro` (recibos/AAAA-MM/<uuid>) + linha em `fin_recibos` → `/api/despesa-recibo`
  (background, claude-opus-5-5 com imagem/PDF e json_schema: data, valor, estabelecimento, cnpj, cidade/uf, categoria, descricao,
  pessoa, observacoes) → a tela espera e preenche; `sugerirModulo` (telas/financeiro-recibo.js) acha pela agenda o módulo de ±1 dia
  na cidade do recibo (senão o presencial mais perto; empate = não escolhe). Comprovante em `fin_despesas.comprovante` (📎 na lista,
  link de 10 min), origem "foto". MENTORES (aba Financeiro → Mentores, `telas/financeiro-mentores.js`; parceiros = papel mentor ativo;
  sócias são admin e ficam de fora): `fin_mentores` (forma hora|atendimento|modulo|mensal|percentual, valor, cidade_saida, nome para
  pagamento, documento, PIX, emite_nota), `fin_mentor_valores` (valor combinado por turma/programa + conferido), `fin_pagamentos`
  (mês: linhas calculadas por `calcularPagamento` em financeiro-regras.js com as aulas = modulo_mentores + módulos do mês já
  passados, duracao_min, e sessões realizadas, duracao_min ou do programa ou 60; ajuste por linha com motivo; aberto → aprovado →
  pago: cria uma despesa "parceiros" por turma/programa e guarda os ids em `despesas`; "Desfazer o pagamento" apaga). Extrato do
  mês para o mentor (copiar/WhatsApp). Visão geral: "N mentores parceiros sem cadastro financeiro". O mentor não vê nada.
  IMPOSTO (30/10, pedido dela): alíquota REAL = impostos pagos (categoria impostos) nos 3 últimos meses fechados ÷ faturado do mês
  anterior a cada pagamento (`aliquotaReal` em financeiro-regras.js; deu 13,96% em 30/10); sem histórico vale Ajustes (imposto_pct).
  Despesa que o CLIENTE REEMBOLSA: aviso no formulário com o imposto da nota e o valor para empatar (`comImpostoIncluido`), selo na
  lista e bloco "Despesas que o cliente reembolsa" em Emitir nota → "Cobrar na nota" (com imposto incluído, só o gasto ou outro
  valor) cria a linha em fin_receber (no plano da turma/programa, senão avulsa) e liga `fin_despesas.reembolso_receber_id` (script
  55); "Para fazer" mostra os reembolsos sem cobrança. NA ETAPA 4, A DISTRIBUIÇÃO DAS SÓCIAS TEM DE DESCONTAR OS IMPOSTOS (Simples
  e INSS pagos de verdade), como fazia a aba Precificação/distribuição da planilha.
  VISÃO DA DIREÇÃO (30/10, pedido dela "como CEO"; `telas/financeiro-painel.js`, embaixo da Visão geral, sem script novo): próximos
  3 meses (faturamento = linhas dos planos com data; custos = fixas + mentores parceiros pelas aulas e sessões MARCADAS
  (`previsaoMentores` em financeiro-mentores.js, `itensDoMes(..., previsto)`) + outros variáveis pela média dos 3 últimos meses +
  imposto pela alíquota real; sobra prevista; aviso de turmas sem plano e parcelas sem data), melhores clientes por faturamento e
  por margem (`rankingClientes`: faturado − custos ligados ao cliente − imposto; período este ano/12 meses/ano com o previsto; sem
  horas das sócias até a etapa 4), mentores parceiros (quem mais recebeu no ano = despesas "parceiros", sem cadastro pelo nome da
  descrição, `nomeDoParceiro`; a receber no mês seguinte = aulas e sessões do mês atual, e "falta pagar" do anterior), indicadores
  (margem do ano, custo fixo, ponto de equilíbrio, meses cobertos pela reserva, prazo médio de recebimento, notas esperando/atrasado,
  concentração nos 3 maiores, faturado por cliente), FUNDO DE RESERVA (capital de giro) em `configuracoes.financeiro.reserva`
  {lancamentos: [{id, data, tipo saldo|aporte|resgate|rendimento, valor, obs, em}], onde, taxa_ano}; "saldo" do extrato recomeça a
  conta; até o 1º saldo vale o valor aproximado de R$ 62.000 que ela informou em 30/10 (`F.RESERVA_INICIAL`, provisório) e o
  DINHEIRO NAS CONTAS (saldo do último extrato de cada conta; "desatualizado" com mais de 15 dias). A calculadora de investimentos
  foi feita e TIRADA no mesmo dia (ela: "desnecessária agora"). Regras testadas no Node (%TEMP%\fint\t\painel.mjs).
  ETAPA 3, EXTRATOS (script 56, 30/10; aba Financeiro → Extratos, `telas/financeiro-extratos.js`, regras puras em
  `public/assets/financeiro-extrato.js`): importar o PDF do internet banking do Sicoob ("HISTÓRICO DE MOVIMENTAÇÃO": dd/mm + valor
  com C/D, detalhes nas linhas de baixo: REM./FAV., CNPJ, CPF mascarado "***.853.929-**", DOC.) ou da Unicred ("EXTRATO DE CONTA
  CORRENTE PARA SIMPLES CONFERÊNCIA": dd/mm/aaaa, ID.DOC, histórico com o nome entre parênteses, valor e saldo; linhas que quebram são
  juntadas) ou OFX. O navegador lê o PDF com pdf.js em linhas (`linhasDoPdf`: pedaços pela altura; colunas distantes = tab) e confere
  saldo inicial + movimentos = saldo final ("Os números batem com o saldo do banco"; testado com os dois extratos dela). Tabelas
  `fin_extratos` (arquivo em financeiro/extratos/<conta>/), `fin_movimentos` (valor + entra / − sai; `chave` única = conta|dia|valor|
  texto|ordem, ou o FITID do OFX: importar de novo não repete; PDF e OFX do mesmo período repetiriam) e `fin_regras_extrato`.
  Conferir cada movimento: entrada = recebimento de nota (`sugerirEntrada`: notas emitidas agrupadas pelo número, mesmo valor; valor
  menor até 15% só se o nome de quem paga bate, p.ex. "SERVICO NACIONAL DE APRENDIZAGEM" = Sescoop; divide o que entrou entre as
  linhas), outra entrada, resgate da reserva, transferência; saída = despesa já lançada (mesmo valor, até 7 dias), despesa nova (tipo +
  "É de…"), RETIRADA DE SÓCIA (fica no movimento com pessoa_id, NÃO vira despesa: é para a distribuição da etapa 4), aplicação no
  fundo de reserva (vira lançamento em configuracoes.financeiro.reserva, id "mov:<id>"), transferência ou "não entra nas contas".
  SOZINHO (na importação e depois de cada regra nova): regras aprendidas ("Lembrar: quando o extrato tiver <texto>", sugerido por
  `chaveSugerida`: FAV./REM., nome entre parênteses, CNPJ ou o pedaço do CPF), despesa lançada única com o mesmo valor, tarifas
  (pacote, tarifa de cobrança, integralização de capital = "Tarifas do banco") e recebimento já marcado no mesmo dia e valor.
  Pagamento para sócia pelo nome (Unicred) é só sugestão. "Desfazer" volta tudo (`desfazer` jsonb: linhas a receber, pago_em da
  despesa, despesa criada, lançamento da reserva). Visão geral: "N movimentos do extrato para conferir" e contador na aba.
  Teste local: kit %TEMP%\fint (PDFs de teste em ext/, fora do git), testes de Node em %TEMP%\fin56\t.mjs.
  O fundo de reserva NÃO é o saldo da conta (ela confirmou em 30/10: os 62 mil parecidos foram coincidência).
  ETAPA 4 (script 57, 30/10): MARGEM (aba Financeiro → Margem, `telas/financeiro-margem.js`, `calcularMargens` também usado nos avisos):
  por plano com turma/programa: receita (linhas) − lançado (despesas da turma/programa, menos impostos e pessoal) − mentores parceiros de
  meses ainda NÃO pagos (pelo cadastro e valor combinado; pago já virou despesa) − viagens estimadas (só módulos presenciais de hoje em
  diante, por pessoa com deslocamento, sem despesa de viagem lançada no módulo; mesma cidade = não viaja; o que a empresa paga pela
  turma/viagem não entra; avião = passagem + 2 noites + 3 dias, carro = km × R$/km + 1 noite + 2 dias, `F.custoViagem`; modo por pessoa
  e módulo salvo em `fin_planos.estimativa.viagens["<modulo>:<pessoa>"]`) − imposto (alíquota real) = margem; "com as horas das sócias"
  desconta TODAS as aulas e sessões delas × hora da sócia (3 × hora de referência = Ajustes, senão média dos cadastros "por hora",
  senão 230). "Simular um programa" (módulos, horas, preço, quem dá, presenciais, avião/carro, outros custos) + preço mínimo para a
  margem desejada (`F.precoPara`). FECHAMENTO (aba só para SÓCIAS = admin + tambem_mentor, `telas/financeiro-fechamento.js`; RLS
  `eh_socia()` em `fin_fechamentos`): como a aba da planilha (conferido com abril/2024 ao centavo): faturamento − despesas − Simples −
  INSS (impostos pagos no mês; INSS pelo nome) − pró-labore (desde 09/11: R$ 10.000 por sócia, volta inteiro para cada uma) = líquido;
  caixa 10%; o resto pela participação (Ju 40, Vivi 40, Cláudia 20, pelo
  primeiro nome) menos a despesa pessoal de cada uma (`F.fechamento`); "Fechar o mês" guarda o retrato em fin_fechamentos.numeros,
  "Reabrir" apaga; tabela do ano: devido × retirado (retiradas = movimentos do extrato conferidos como "Retirada de sócia") × falta
  retirar. CAIXA 90 DIAS e ATENÇÃO na Visão da direção (`caixaEAvisos` em financeiro-painel.js; `F.caixaPorSemana`): começa no saldo do
  último extrato de cada conta (sem reserva); entra nota emitida no vencimento e módulo/parcela sem nota na data + prazo do plano; sai
  despesa lançada não paga, fixas dos meses seguintes, mentores parceiros (dia 10 do mês seguinte), imposto (dia 20 do mês seguinte,
  pela alíquota, se ainda não lançado), média dos outros custos (dia 15) e média das retiradas das sócias dos 3 últimos meses (dia 10,
  dá para tirar). Avisos: caixa negativo ou abaixo de um mês de fixo, nota vencida há mais de 15 dias, margem abaixo da desejada,
  extrato desatualizado/nenhum, mês anterior sem fechamento (só sócias, depois do dia 10). Ajustes ganhou "Margem e viagem estimada"
  e (só sócias) "Distribuição das sócias" em `configuracoes.financeiro.custos` (`F.PADRAO_CUSTOS`). Testes: %TEMP%\fin56\etapa4.mjs.
  As 4 etapas do Financeiro estão feitas.
  BASE DO ISAAC (30/10, pedido dela): os 11 mentores parceiros ativos ganharam cadastro em `fin_mentores` (gravado pelo login dela no
  navegador): forma hora, R$ 187 (o valor por atendimento do Isaac na planilha), com recado "Valor provisório… conferir"; cadastro novo na
  tela já vem com `F.BASE_ISAAC`. A Lorena tinha R$ 230/h na planilha: ficou 187 pela decisão dela (avisado). Serviços de antes do mês
  anterior ao início do Financeiro (`config.inicio` − 1) contam como pagos pela planilha (previsão e margem).
  NOTAS FISCAIS DOS MENTORES E AGENDA DE PAGAMENTOS (script 58, 30/10): decisão dela: pagar 3 vezes ao mês, dias 5, 15 e 25, salvo
  fora da curva. Regras em financeiro-regras.js: `proximoPagamento` (fim de semana/feriado = dia útil seguinte, feriados de
  agenda-regras `feriadoDe`), `pagamentoDaNota` (1º dia de pagamento ≥ envio + 3 dias e ≥ fim do mês dos serviços), `pagamentoDaConta`
  (último dia de pagamento até o vencimento; fim de semana = dia útil antes), `proximosPagamentos`. MENTOR (papel mentor; menu
  "Notas fiscais", rota `#/notas`, `telas/notas-mentor.js`): dados para pagamento (`mentor_pagamento_dados`: PF/PJ, nome, CPF/CNPJ,
  PIX, banco opcional; RLS dele) e envio da nota do mês (mês, valor, número, emissão, PDF/foto até 10 MB em financeiro/notas-mentores/
  <id>/<mês>/, `fin_notas_mentor`); só envia com os dados completos; mostra a data prevista na hora; lista as notas com situação
  (recebida/conferida/paga/devolvida + motivo) e apaga a recebida/devolvida. NÃO mostra o valor calculado (decisão dela: os números dos
  mentores ainda não aparecem para eles). `/api/nota-mentor` manda e-mail à coordenação (COORDENACAO = contato@, a Cintia; uma vez,
  `avisado_em`). ADMINISTRAÇÃO: aba Financeiro → "Agenda de pagamentos" (`telas/financeiro-pagamentos.js`): um bloco por dia (os
  próximos 6 dias de pagamento + qualquer dia fora deles), atrasados no alto, notas dos mentores (com o calculado pela plataforma,
  "confere"/diferença, dados de pagamento, Ver a nota, Conferida, Pagar → Mentores → Pagamento do mês, Mudar a data = `pagar_em`,
  Devolver com motivo), contas fixas (no dia certo; "Marcar como paga" cria/atualiza a despesa do mês) e outras despesas sem pago_em;
  contador na aba e "Para fazer". Pagamento do mês do mentor mostra a nota enviada; "Marcar como pago" marca as notas do mês como pagas
  (sem nada calculado, a despesa sai do valor da nota); "Desfazer" volta as notas para conferida. Cadastro financeiro do mentor mostra
  o que ele informou e completa nome/documento/PIX vazios. Caixa 90 dias: fixas e contas no dia de pagamento antes do vencimento;
  mentores no 1º dia de pagamento depois do fim do mês. CONTRATO: cláusula 3.2 trocada para os dias 5, 15 e 25 SEM mudar a VERSAO
  (em 30/10 ninguém tinha aberto nem assinado: contratos_mentor vazia). Testes: %TEMP%\fin56\dias.mjs; kit `?nota=1` = nota da Lorena.
  EXTRATO IMPORTADO (31/10): Sicoob 01-14/10 (21 movimentos, lidos com o mesmo leitor do site no kit e gravados pelo login dela; a
  `chave` é a mesma que o PDF daria, importar o PDF de novo não repete; sem arquivo guardado): 14 despesas lançadas conferidas, 3 × 8.900
  do Sescoop ligados aos módulos 3, 4 e 5 da Sicredi Expansão, e os 3 Pix de 09/10 = RETIRADAS (ela: Cláudia tem o menor percentual →
  17.664,49 do CPF ***.769.509-** é dela, com regra "lembrar"; os dois de 25.328,99: ***.578.928-** = JULIANA (ela confirmou em
  31/10) e ***.853.929-** = Viviane, cada um com regra "lembrar" de retirada). A entrada da CCS de R$ 8.070 em 07/10 foi
  resolvida em 09/11 (abaixo).
  PLANILHA ATUALIZADA (09/11, ela mandou de novo "Controle de NF e recebimentos.xlsx", agora com outubro inteiro e novembro).
  Gravado pelo login dela no navegador do Claude (cópia do que mudou em localStorage "claude.fin.antes.2026-11-09" daquele navegador,
  para desfazer): (1) RECEBIMENTOS: 54 linhas a receber ganharam a data do depósito (aba Contas = banco; a coluna "Data depósito" da
  aba Faturamento tem erros, p.ex. Isidorus 1/11 = 16/04 no banco e 16/07 na outra), nota emitida (data do envio) e os números de nota
  certos (593 Cresol Integração, 594 Adidas 5/8, 596 Isidorus 7/11, 603 Nossa Terra, 610 Cresol Conexão set.); outubro recebido pelo
  banco até 30/10 e pelo "Data depósito" de 03 a 06/11 (Sescoop/PR pagou tudo da Cresol em 06/11). Valores corrigidos pela planilha:
  Potencializa Elas Cascavel e Cafelândia 1º encontro R$ 4.600 (eram 5.600; total 23.000), Workshop professores Cresol Amazônia
  R$ 4.950 (era 5.600), Cresol Integração módulo 4 (04/11, palestra "Comunicação que expande possibilidades") R$ 10.273 com nota para
  a OCEPAR. Cresol Conexão módulo 7 recebido em 20/10 pelo banco (a aba Faturamento diz 04/11). Brasdiesel paga na CONTA DO CNPJ NOVO
  (não está no Sicoob nem na Unicred). Ativa Idade (Maripá, Triunfo, Amazônia): cobrança em 2 parcelas de R$ 25.200 do Cresol
  Instituto, não por palestra; as 5 linhas de outubro ficaram "nota emitida" em 26/10 com recado. (2) CCS: linha avulsa (NF 599,
  17/09, Sicoob Confederação, encontro de 01/09) + o movimento de 07/10 conferido como recebimento. (3) RECADOS dos planos: limpos
  onde o banco ou a planilha confirmam (18 planos); ficaram 10 (Cooprem último módulo, Grandes Lagos R$ 11.200 na planilha × R$ 16.800
  da venda, Cresol Conexão 1º módulo e R$ 20.344 × 20.234, Ativa Idade, Unicred sem valor, Isidorus Formação/Líderes, Credseguro).
  (4) DESPESAS de outubro: fixas pagas (Simples 16.254,01 + 534,93 em 20/10; Cintia R$ 3.000 e ChatGPT 107,09 em 30/10; Contabilizei
  200,06 em 30/10; site 407,11 em 14/10; integralização Unicred 07/10); valor da fixa da Cintia agora R$ 3.000 (setembro teve a
  diferença de 500) e da Contabilizei R$ 200,06; 9 despesas novas de 14 a 28/10 (Receita Federal 50, viagem Jataí/GO da Cooprem,
  hospedagem Cacoal, Juliano evento Adidas); os Pix "para conferir" do extrato explicados pela aba Contas (Caxias do Sul = encontro
  presencial da Brasdiesel 02/10; táxi Toledo = Cresol Integração; Azul 2.878,01 = Vivi para Cacoal/Cresol Amazônia; Azul 1.382,47 =
  passagens da Ju para a Cresol Integração, que já reembolsou; Azul 718,74 = Ju para Cascavel, ligada a Maripá com recado; Pix 500
  de 07/10 = diferença do salário da Cintia; CPF ***.630.956-** = Meyre do LinkedIn, também o de 08/01; 200,06 de 01/10 = Contabilizei).
  REEMBOLSO DA COOPREM: linha a receber de R$ 5.188 (09/11, planilha de novembro) ligada às 7 despesas "pedir reembolso" (3 passagens
  de 29/09 + carro, combustível, hotel e churrascaria em Jataí = R$ 4.359,46; 5.188 ≈ × 1,19). (5) fin_meses outubro/2026 =
  R$ 182.960,36 (estava vazio: o gráfico mostrava "—"). (6) Fundo de reserva pela aba Contas (ver Pendências).
  Os 15 a 31/10 do extrato NÃO viraram movimentos (só despesas e recebimentos): quando ela importar o PDF, a conferência automática
  liga pelo valor e dia. Retiradas de 30/10 (8.000 de cada sócia, "retirada parcial" de outubro na aba Precificação) entram com o PDF.
  CONTAS E EXTRATOS NOVOS (09/11, à tarde): são TRÊS contas correntes: Sicoob 74.479-4 (FSK, a principal, conta "Sicoob"), Sicoob
  139.403-7 (MENTOREI TREINAMENTO EM DESENVOLVIMENTO PROFISSIONAL, o CNPJ novo, onde a Brasdiesel paga; conta "Sicoob Mentorei",
  `CONTAS_SICOOB`/`nomeContaSicoob` em financeiro-extrato.js) e Unicred 87378 (no app aparece "MENTOREI CAPITAL INTELECTUAL"). Leitor
  novo `lerUnicredApp` para o PDF do APLICATIVO da Unicred ("Extrato · Período de … a … · Coop: 566 - AG: 1714 - Conta: 87378";
  histórico comprido quebra em 3 linhas com a data no meio); REGEX_TARIFA ganhou "PJ CONTA PJ" (tarifa mensal da Unicred, ~R$ 57) e
  "INTEGRALIZACAO PARCIAL DE CAPITAL". Testado no Node com o pdf.js 4 e os PDFs dela (scratch /home/claude/fin/node, fora do git):
  os dois batem com o saldo do banco. Gravados pelo login dela no navegador do Claude com as chaves de `comChaves` (importar o PDF de
  novo não repete) e conferidos com as mesmas regras da tela (sugerirEntrada/sugerirSaida): os 18 conferidos (Brasdiesel 15.000 =
  parcela 1/8; integralizações da Unicred ligadas às fixas; tarifas e 8 integralizações atrasadas da conta capital da Mentorei
  viraram despesas "bancarias"); sem arquivo guardado. Despesas fixas novas: "Tarifa da conta PJ · Unicred" R$ 57 dia 15 e
  "Tarifa do pacote de serviços · Sicoob Mentorei" R$ 28,50 dia 20. Fundo de
  reserva = carteira de renda fixa no Sicoob 74.479-4: R$ 47.816,33 bruto em 04/11/2026 (rendeu R$ 5.773,04 no ano, 99,13% do CDI;
  print do app). CONTA CAPITAL (cotas na cooperativa, não é dinheiro disponível, fora das contas): FSK R$ 3.681,88 e Mentorei R$ 530
  em 30/10/2026; a Unicred também debita integralização de R$ 40 por mês.
  PRÓ-LABORE (09/11): a aba Precificação/distribuição tira R$ 30.000 de pró-labore (R$ 10.000 por sócia, desde 07/2025) antes do
  líquido e soma de volta no "Total a receber por sócia"; a plataforma não fazia isso. `PADRAO_CUSTOS.pro_labore` (por primeiro nome,
  muda em Ajustes → Distribuição das sócias), `F.fechamento` devolve `pro_labore` e cada parte com `pro_labore`; conferido com
  09/2026 ao centavo (25.328,99 / 25.328,99 / 17.664,49 = as retiradas de 09/10) e, com pró-labore zero, com abril/2024.
  ARQUIVO PARA A CONTABILIDADE (script 59, 31/10, pedido dela: "fácil e simples, flegar os clientes e gerar o arquivo"): Financeiro →
  Emitir nota: caixinhas (+ "marcar todas") e "📄 Gerar arquivo para a contabilidade" (`telas/financeiro-contabilidade.js`): uma nota
  por turma/mentoria do mesmo tomador (opção "juntar"), tomador = pagador do plano, senão o cliente (CNPJ só números); planilha .xlsx
  (SheetJS) com as MESMAS colunas da planilha de notas fiscais dela (`Notas_Fiscais_Mentorei_2019_2026_Atualizada.xlsx`, aba "Notas
  fiscais"; `F.COLUNAS_CONTABILIDADE`: Número NF e Código verificação em branco, + Cidade, Vencimento, Emitir por, Observação no fim),
  descrição = `textoDaNota`, retenções = % de costume do tomador (`F.notaContabilidade`), data de emissão escolhida na janela.
  Tomadores em `fin_tomadores` (documento pk, endereço, código do município IBGE, cidade, UF, CEP, telefone, e-mail, retencoes jsonb);
  "Completar"/"Ver ou mudar" na própria janela (sem CNPJ: pede o CNPJ e grava em empresas.cnpj). Depois de baixar: `fin_receber.
  contabilidade_em` (selo "pedida à contabilidade" em Emitir nota). Carga inicial: 78 tomadores da aba "Cadastro clientes" (cidade pelo
  código do IBGE da planilha "Notas fiscais para importar…", retenções da última nota de cada CNPJ) gerada por %TEMP%\fin56\tomadores.py
  → tomadores.json, GRAVADA em 31/10 pelo login dela (78; CEP com o zero da frente, e-mail que estava no telefone, número solto no lugar do
  e-mail apagado; 47 ficaram sem e-mail). Quem paga sem CNPJ na plataforma é achado PELO NOME ("Sescoop/PR" = Sescoop da UF; senão todas as
  palavras do nome na razão social; só se for um; selo "achado pelo nome: conferir"); com pagador_nome no plano, o CNPJ da empresa não
  vale e o CNPJ digitado em Completar vai para fin_planos.pagador_cnpj (sem pagador: empresas.cnpj).
  EXTRATO DO MENTOR (script 60, 31/10, pedido dela: "como o mentor vai emitir a nota, mostrar o resumo das turmas e mentorias, o
  valor da hora e um campo para informação sobre pagamento"). MUDA A DECISÃO DE 30/10: o mentor PASSA A VER o extrato do mês dele.
  `#/notas` (`telas/notas-mentor.js`, papel mentor) ganhou no alto "Seu extrato de <mês>" (‹ ›, padrão = mês passado até o dia 20):
  rpc `meu_extrato_mentor(mês)` (security definer; devolve só o dele: cadastro forma/valor, valores combinados, pagamento salvo,
  módulos do mês, sessões realizadas, horas lançadas e o faturado da turma só para quem recebe por %) → `F.extratoDoMentor` (as mesmas
  contas de `calcularPagamento`; só aulas até hoje; com o pagamento salvo pela coordenação valem as linhas dela, com o ajuste e o
  motivo) com o detalhe de cada aula/sessão, valor da hora, total, situação (Prévia / Em conferência / Conferido / Pago), "Usar este
  valor na nota" (preenche mês e valor) e "Copiar a descrição para a nota" (`F.textoParaNota`). RECADO SOBRE PAGAMENTO
  (`fin_mentor_recados`, tipo recado; mudar os dados para pagamento cria um tipo 'dados' com os dados novos): e-mail à coordenação
  (`/api/nota-mentor` com `{ recado }`, uma vez, `avisado_em`), bloco "Recados dos mentores" no alto da Agenda de pagamentos (Visto,
  Responder: o mentor vê a resposta), contador na aba, "Para fazer" do Financeiro e bloco "Financeiro: mentores" nas pendências do
  Painel (recados não vistos + notas fiscais recebidas; `pendencias.js`, só sem mentoradoIds). HORAS E TRABALHOS LANÇADOS PELA
  COORDENAÇÃO (`fin_mentor_extras`: mês, dia, descrição que o mentor vê, horas × valor da hora (vem o do cadastro) OU valor fechado,
  turma/programa opcional para a margem): Mentores → Pagamento do mês, "+ Lançar horas ou trabalho para um mentor" e "+ Horas ou
  trabalho" em cada cartão; cada um vira uma linha `x:<id>` (`F.linhasExtras`) no cálculo e, se o pagamento do mês já estava salvo e
  não pago, entra nele; ✕ tira (não depois de pago); ao pagar, a despesa vai para a turma/programa escolhido. Sessão sem duração
  anotada = 60 min nos dois lados (a base do Isaac era por atendimento). Testes: %TEMP%\fin56\extrato60.mjs; kit `?extra=1`
  (lançamento e recado da Lorena), `?sem60`, `?quem=u-lorena` (contrato: "Ler depois").
  ESTÁ CERTO E PARA QUEM EMITIR (script 61, 31/10, pedido dela para o tutorial: "ele vai dar o ok"): no extrato, "✓ Está certo"
  grava `fin_mentor_conferencias` (perfil + mês, total que ele viu; mês corrente só do dia 25 em diante); se o total mudar depois,
  o extrato pede para conferir de novo; "Achei algo errado" leva ao recado. Quadro "Para quem emitir a nota" (CONTRATANTE de
  contrato-mentor.js: razão social, CNPJ, cidade; "Copiar razão social e CNPJ"). A Cintia vê no cartão do mentor em Mentores →
  Pagamento do mês ("conferiu… está certo" ou "o valor mudou depois"). Sem o 61, o botão some.
  Teste local: launch.json
  "financeiro-teste" (porta 8860) do worktree, kit em %TEMP%\fint (cópia do avt com fin_* no base-falso.js; `?sem52`).
- TUTORIAIS EM VÍDEO (2026-10-31, script 63, pedido da Juliana). Vídeos feitos FORA do site com prints reais da plataforma (dados de
  mentira), narração da voz Marisol (Higgsfield, ElevenLabs) e LEGENDA gravada na imagem; ritmo do aluno 1,15×. Roteiros (Claude Docs):
  mentor https://claude.ai/artifact/8WePvzTAPW7jhWBrHzFw9z (5 vídeos), aluno https://claude.ai/artifact/7GdqQRpnR5x6Xd6pjPhkMe (4).
  Decisão dela: o tutorial NÃO fala que o link do convite não vence (tirado). Produção (robô de prints, montagem sem FFmpeg pelo
  MediaRecorder do Edge + `desfragmentar.mjs`) em `%TEMP%\tut` (memória "tutorial-mentor").
  NA PLATAFORMA: tabelas `tutoriais` (série mentor/aluno/mentorado/rh/admin + número único, título, frase, duração, `video` = caminho na
  pasta PÚBLICA `tutoriais`, até 50 MB, só MP4; `ativo`) e `tutoriais_vistos` (assistido = 80% do vídeo). Regras em
  `public/assets/tutoriais-regras.js` (SERIES, `seriesDe`, `serieDoPapel`, `linkPublico`, `serieDoArquivo`). Menu "Tutoriais" para todos
  (`telas/tutoriais.js`, `#/tutoriais`): cada um vê só a série dele (sócia mentora vê a do mentor; mentorado com trilha também a do aluno),
  só o que tem vídeo; administração vê todas, envia/troca o vídeo de cada cartão ou "Enviar vários vídeos de uma vez" (o nome do arquivo
  "Tutorial do mentor 3 - …" diz série e número), edita título/frase, esconde, "Copiar o link para quem ainda não entrou" e "Ver como o
  convidado vê". Faixa "Comece por aqui" na primeira tela (rota inicial) de quem não é administração e ainda tem vídeo por ver ("Agora
  não" = 7 dias). PÁGINA PÚBLICA `public/tutorial.html?s=<série>` (sem login; lê `/api/tutoriais?s=`, função `tutoriais.mjs`).
  CONVITE COM OS VÍDEOS (pedido dela): caixinha "Enviar junto os vídeos de boas-vindas" (já marcada; só aparece se a série de quem
  recebe tem vídeo: `temVideosDeBoasVindas`/`ligarBoasVindas` em equipe.js) em Gestão → Convites (lote), perfil da equipe, ficha do
  mentorado, tela Equipe e Alunos da trilha; cadastro de mentorado novo, aviso de trilha ao mentor e troca de mentor mandam sempre.
  `/api/convidar` aceita `tutorial: true`: o e-mail ganha o botão "Assistir aos vídeos de boas-vindas" (link público, não anexo: o vídeo
  passa de 20 MB) e a resposta traz `tutorial`, que a mensagem do WhatsApp põe no fim. Teste local: "tutorial-teste" (8870),
  `#/tutoriais`, `?sem63`, `?semvideo`.
- CERTIFICADOS (2026-10-27, script 47, `telas/certificados.js`, Gestão → "Emitir certificados", só administração = Cintia e sócias;
  `#/certificados[/nova|/<pasta>[/emitir|/emitidos|/editar]]`). Pacote dela em `docs/certificados/` (ESPECIFICACAO.md, protótipos,
  referência Python, exemplos; FORA do site: a Netlify só publica `public/`). REGRA: o desenho não muda; `public/certificados/modelo/`
  é CÓPIA IDÊNTICA de `docs/certificados/template` (conferir com sha1 se mexer) e só recebe dados por `CertificadoMentorei.render(dados)`
  ou postMessage (prévia em iframe 1123×794 escalado, `montarPrevia`). ÚNICA MUDANÇA NO DESENHO, pedida por ela (28/10): verso sem o traço
  (.fio) e slogan centralizado embaixo do logo; frente com "Educação Corporativa" (`.logo-sub`, mesma letra do slogan) embaixo do logo;
  os dois centrados na palavra MENTOREI (21 mm da esquerda do logo, sem o ®). Feita nas DUAS cópias (docs e public continuam idênticas);
  os PDFs de docs/certificados/exemplos são de antes disso. SEGUNDA MUDANÇA, aprovada por prévia (09/11): (1) "Certificado de
  conclusão" da FRENTE de 6,9 para 12,5 pt (`#frente .rotulo`; o "Conteúdo da trilha" do verso ficou como estava); (2) logo do
  cliente também na FRENTE, abaixo da cidade e data (`#cliente-frente`, `.logo-cliente-frente`, até 14 × 45 mm, mesmo `cliente_logo`
  do verso; sem logo some e a frente fica como antes; o miolo continua centralizado, então com logo o texto sobe ~1 cm; miolo
  apertado = logo diminui até 8 mm em `ajustar()`); (3) logo do verso de até 9 para até 12 mm de altura (largura 40 → 50 mm). Ela
  NÃO quis mexer no resto (viu a prévia com nome, curso e todos os textos maiores e preferiu não: o nome com mais de ~25 caracteres
  já ocupa a largura toda do miolo e não cresceria). Nome com mais de ~43 caracteres continua podendo ir para 2 linhas (caber 38/22/2).
  Patch e testes: /home/claude/scripts (patch_v3.py, render.py), fora do git. Regras e textos (datas por extenso, período, horas, maiúsculas,
  retrato, QR SVG #0E3B44 margem 1, CSV com BOM e ";", nomes dos arquivos) em `public/assets/certificados-regras.js` (telas e servidor).
  Tabelas: `cert_pastas` (uma por cliente e programa; logo do cliente na pasta pública fotos/logos, o mesmo das propostas/área do aluno),
  `cert_assinaturas` (lista reaproveitável; lado mentorei/cliente; exclusão só marcada), `cert_certificados` (código único
  MTR-AA-XXXX-XXXX sorteado no banco por `cert_novo_codigo()` com gen_random_uuid, nunca sequencial; `dados_snapshot` = retrato que a
  verificação lê; `sem_assinatura`; `pdf_caminho`), `cert_lotes`; rpc `cert_emitir(pasta, nomes[], retrato, sem_assinatura)`;
  pasta privada `certificados` (assinaturas, PDFs, propostas). Sem CPF. Decisões dela (27/10): QR = https://certificados.mentorei.com.br/CODIGO;
  escolhe quem assina pela Mentorei E pelo cliente (2ª assinatura); pode gerar SEM assinatura (aviso "sem assinatura") e depois gerar de
  novo a versão final com os mesmos códigos; PDFs prontos guardados 7 dias (eram 45 até 19/12/2026; depois gera de novo igual, a qualquer momento, um aluno ou todos).
  ASSINATURAS (etapa 2, `telas/certificados-assinaturas.js` + `public/assets/assinatura.js`): o fundo sai NO NAVEGADOR com o mesmo
  cálculo de `referencia/assinatura.py` (mediana 31×31 em 1/4 do tamanho por histograma, piso = percentil 60, (fundo-brilho-28)/70,
  partes < max(30, 0,04% da área) saem, contorno de 3 px, margem 3%+4, PNG de até 1600 px); conferido com a referência em Node
  (scratchpad 76384cb3 ass/: mesmo recorte, diferença máxima 0,0017; foto com sombra forte num canto deixa a mesma mancha nas duas).
  HEIC pelo heic2any (CDN). Guarda original + clara + escura em `certificados/assinaturas/<id>/`; links temporários de 1 h, nunca
  públicos; "Usar" só com nome e aceite. "Não salvar na lista" = grava já com excluido_em (vale só naquela pasta).
  LOGO DO CLIENTE (28/10, reclamação dela: logo com fundo branco "bem feio"): `public/assets/logo-certificado.js` (`tratarPixels` pura):
  a cor que domina a borda vira transparente no logo todo (some também o miolo das letras; borda suave e cor descontada do fundo, sem halo),
  recorte; para cada padrão (fundo #F2EADF / #0E3B44) mede o contraste: < 55% dos pixels com contraste 2,2 OU ≥ 12% com contraste < 1,8
  (o nome que some) → sugere "Uma cor só" (silhueta na tinta do certificado, #0E3B44 no claro e #F2EADF no escuro, com o quase branco de
  dentro vazado). Guarda 3 PNG em fotos/logos/<empresa>/<ts>-cores|claro-uma-cor|escuro-uma-cor.png; `cliente_logo` = {caminho, versoes,
  clara, escura ('cores'|'uma_cor'), fundo_removido}; a pasta escolhe por padrão (botões "Cores do logo"/"Uma cor só" com amostra nos dois
  fundos). `caminhoLogo(l, variacao)` em certificados-regras.js (retrato e prévias). Logo antigo sem `versoes` é tratado sozinho ao abrir o
  editor (vale ao salvar). Certificados já emitidos mantêm o retrato antigo: "Gerar de novo todos".
  POR CAMADAS (28/10, 2º teste dela: logo da Isidorus ainda com a placa branca, que tinha margem transparente e/ou contorno em volta):
  a borda olhada é a do retângulo que ainda tem desenho; borda transparente → aperta; 1ª camada sai qualquer cor uniforme; depois (ou
  depois de margem transparente) só sai placa CLARA, ou um contorno fino (até 6 px) que tenha placa clara logo dentro; caixa colorida
  de propósito fica. `TRATAMENTO_LOGO` = 2 em `cliente_logo.trat`: logo com versão menor é tratado de novo ao abrir a pasta, a partir de
  `cliente_logo.original` (o arquivo como veio, guardado em fotos/logos/…-original.<ext> quando é PNG/JPG/WEBP até 2 MB). Testes dos 6
  casos em Node: scratchpad 76384cb3 logos-teste.mjs.
  EMISSÃO (etapa 3, `telas/certificados-emitir.js`): lista de nomes por .xlsx/.xls/.ods (SheetJS; cabeçalho "Nome"/"Nome completo" nas 5
  primeiras linhas), .csv (";" ou ","; cabeçalho só na 1ª linha), .txt ou colado; avisos Repetido / Já tem certificado nesta pasta / Nome
  muito longo (> 70) sem bloquear; "Ajustar maiúsculas"; "Ver o primeiro antes"; pasta sem assinatura pede confirmação. Gerar = rpc
  cert_emitir (códigos no banco) → `/api/certificados` (admin) → `certificados-fundo` (background; chave HMAC por lote; para aos 12 min e
  chama a si mesmo) → `netlify/lib/certificados.mjs`: @sparticuz/chromium 153 + puppeteer-core 25.13 (external_node_modules no netlify.toml),
  abre `${SITE}/certificados/modelo/certificado.html` uma vez, render → pdf (viewport 1280×720 como a referência), QR com qrcode-generator
  1.4.4 (a mesma do vendor), assinaturas/logo em data URI, PDF em `certificados/pdf/<pasta>/<código>.pdf`; "feito neste lote" = pdf_em >
  lote.criado_em. Tela acompanha `cert_lotes` (barra, "Tentar de novo"). ZIP MONTADO NO NAVEGADOR (JSZip + pdf-lib do CDN): "001 Nome.pdf"
  numerados pela ordem do ZIP, todos-para-imprimir.pdf (até 150) e codigos.csv; PDF que falta (7 dias ou mudou) é gerado de novo antes.
  Emitidos: busca por nome ou código, Ver (retrato + QR real), Baixar PDF, Copiar link, Corrigir o nome (mesmo código; regera),
  Cancelar (motivo; opção LGPD apaga o nome e o PDF, sem volta) / Reativar, "Gerar de novo todos" (válidos ganham o retrato atual da pasta
  e a assinatura, mesmos códigos). Tudo no `historico` do certificado. `certificados-limpeza` (todo dia 4h) apaga PDFs com mais de 7 dias (`DIAS_GUARDADOS`).
  ESPAÇO (19/12/2026): o Supabase é o plano GRÁTIS (1 GB de arquivos) e passou do limite (1.050 MB). Com o sim da Juliana, os 308 PDFs
  (383 MB; 280 ligados a certificados + 28 sem ligação) foram apagados por uma Edge Function de uso único (`limpar-pdfs-certificados`,
  hoje um stub 410; o Postgres não deixa apagar storage.objects por SQL) e `pdf_caminho` ficou vazio; a guarda caiu de 45 para 7 dias.
  Os certificados continuam válidos e o ZIP/Baixar PDF gera de novo. Quando encher de novo: plano Pro (US$ 25/mês, 100 GB).
  Conferido: PDFs locais (Chrome + modelo sem os local() da Manrope, porque o Windows dela tem Manrope) iguais aos de docs/certificados/exemplos
  (mesmas fontes Inter/Poppins, 842×595, 2 páginas; muda só a máscara do QR); scratchpad 76384cb3 proj/gerar-teste.mjs e comparar.py.
  VERIFICAÇÃO PÚBLICA (etapa 4): `public/verificar.html` (visual do protótipo docs/certificados/telas/verificacao.html, montado por
  scratchpad 76384cb3 verificar.py: só troca a busca, os caminhos das imagens para /certificados/modelo/assets/ e tira a barra de
  demonstração e o traço do rodapé) + `netlify/functions/certificados-verificar.mjs` (GET `/api/certificados/verificar/:codigo`, sem login,
  `rateLimit` 30 por minuto por IP na própria função (429), formato conferido antes de ir ao banco, só código exato, devolve só status,
  nome, tipo, curso, carga, período, emissão, cliente, nº de módulos e cancelado_em; `X-Robots-Tag: noindex`). netlify.toml:
  certificados.mentorei.com.br/ (forçado) e /* (só o que não existe) → verificar.html; /verificar/* idem na plataforma. O domínio
  certificados.mentorei.com.br precisa ser ALIAS do site na Netlify (Domain management → Add domain alias) + CNAME "certificados" →
  mentormentorei.netlify.app na Hostinger; HTTPS sai sozinho.
  IA LENDO A PROPOSTA (etapa 5): no passo 2 da nova pasta, "Enviar a proposta ou a trilha" (.pptx/.pdf/.docx; .ppt/.doc antigos pedem
  para salvar de novo): o navegador lê o texto (`lerTextoPptx`/`lerTextoPdf` de importar-proposta.js; `lerTextoDocx` em certificados.js),
  guarda o original em `certificados/propostas/<uuid>/<arquivo>` (vai em `cert_pastas.origem.arquivo_caminho`), cria `importacoes_proposta`
  ("Certificados · <arquivo>") e chama `/api/certificados-extrair` (background, claude-opus-5-5 com json_schema; prompt e esquema do pacote
  copiados em `netlify/lib/certificados-extracao.mjs`, com o "enum com null" do tipo trocado por descrição; o servidor confere tipo, datas,
  números) → `resultado.tipo = 'certificado'` (fora das listas de propostas) → a tela espera (3 s, até 3 min) e preenche o passo 3; as
  `observacoes` da IA aparecem em lista no aviso do alto. Cliente: liga à empresa cadastrada de nome igual ou contido (aí oferece o logo).
  Sem script novo. A leitura pela IA de verdade só roda na Netlify (a chave fica lá).
  ASSINATURA QUE NÃO ENTRAVA (30/10, reclamação dela: pôs as assinaturas das sócias e os certificados seguintes saíram sem): o PDF
  regerado ficava no MESMO nome (`pdf/<pasta>/<código>.pdf`) e o Supabase podia entregar a cópia antiga do cache por até 1 h; e
  imagem que não abria saía em branco, calada. Agora: nome novo a cada geração (`<código>-<tempo>.pdf`; o servidor apaga o anterior,
  e a tela apaga ao corrigir nome ou "Gerar de novo todos"); assinatura ou logo pedido no retrato que não abre PARA o lote com o
  motivo (resolvedorDeImagens estrito). Assinatura só entra se ESCOLHIDA na pasta (a lista "Assinaturas salvas" não aplica sozinha):
  aviso "Esta pasta está sem a imagem da assinatura" + "Escolher as assinaturas" no alto da aba Emitir e etiqueta clicável no topo.
  ESCOLHER A SALVA (30/10, ela clicava em "Enviar assinatura" e a janela pedia a imagem de novo; a lista salva era um select
  que parecia campo): no formulário da pasta as salvas aparecem como cartões com a imagem e "Usar esta" (`cartoesSalvas` em
  certificados-assinaturas.js; a em uso fica "✓ Nesta pasta"); `janelaEnviar` recebe `salvas` e mostra-as no alto ("Já está salva
  na plataforma? Escolha aqui") antes de "ou envie uma assinatura nova". Link de imagem que falha não esvazia mais a lista.
  Etapas: (1) banco, pastas e prévia [feita: turma cadastrada ou do zero]; (2) assinaturas [feita]; (3) nomes, PDFs e ZIP [feita]; (4) verificação pública [feita]; (5) IA lendo a
  proposta [feita]. O QR da plataforma (qrcode-generator) escolhe outra máscara que o `referencia/qr.py`: desenho
  diferente, mesmo conteúdo (conferido com jsQR). Teste local: launch.json "certificados-teste" (porta 8811), scratchpad da sessão
  76384cb3 (teste/ com cert_pastas no base-falso.js; `?sem47`).
  VERSO SOB MEDIDA (02/12/2026, script 87 rodado pelo conector no mesmo dia; pedido da Juliana para a Cintia, que tinha um programa
  fora do roteiro e queria autonomia no verso): (1) cada módulo da pasta ganhou a caixinha "aparece no verso" (`mostrar` dentro do
  jsonb `cert_pastas.modulos`; sem a marca = aparece, como as pastas antigas) + "Marcar todos"/"Desmarcar todos"; o editor numera só
  os marcados (os outros "–", tracejados) e a soma das horas olha só os marcados; `R.modulosNoVerso`; o retrato leva só os marcados
  (a verificação pública conta só eles). (2) "Texto livre do verso" (`cert_pastas.verso_texto`, `R.textoVerso` limpa e guarda as
  quebras de linha): no modelo, bloco `#texto-livre` dentro da `.coluna`, ABAIXO da lista de módulos; sem módulo marcado, ocupa o
  lugar deles com o mesmo fio no alto (`.sozinho`). Linha em branco = parágrafo novo; linha com "-" ou "•" = item de lista;
  **negrito**. Com texto, o `--k` pode descer até 0,5 (sem texto continua 0,62). TERCEIRA MUDANÇA NO DESENHO, feita nas duas cópias
  (docs e public idênticas, sha1 conferido): sem texto livre o certificado sai IGUAL ao de antes (prints comparados pixel a pixel,
  claro e escuro, frente e verso). Aviso no editor acima de 900 letras (`TEXTO_VERSO_LONGO`). Mexer na caixinha ou no texto mostra o
  verso na prévia. Etiquetas da pasta: "N de M módulos no verso" e "Texto livre no verso". Os já emitidos só mudam com "Gerar de
  novo todos". Testes (fora do git): /home/claude/teste-verso (t.py editor no Chrome sem janela com supabase-js falso; t2.py modelo
  antigo × novo).
- FINANCEIRO POR CNPJ E PLANILHA DA CINTIA (2026-11-11, script 69, rodado pelo conector no mesmo dia). Pedido da Juliana: "sempre
  separar os faturamentos por CNPJ", "explicações das pendências muito confusas" e "um campo para a Cintia importar a planilha que ela
  ainda usa para as notas, até parar de usar". CNPJs em `configuracoes.financeiro.cnpjs` (Ajustes → "Os CNPJs da Mentorei"; padrão
  `F.PADRAO_CNPJS`: principal = FSK Capital Intelectual Ltda. 30.589.703/0001-68, nota pela Contabilizei; outro = Mentorei Treinamento
  em Desenvolvimento Profissional 61.077.391/0001-37, conta Sicoob 139.403-7). Cada linha é do CNPJ do plano (`fin_planos.emissor`) ou,
  na avulsa, de `fin_receber.emissor` (`F.cnpjDaLinha`, `d.cnpjDe`). Brasdiesel passou para 'outro' (paga na conta do CNPJ novo).
  Separado por CNPJ: Visão geral (cartão "Separado por CNPJ"), Emitir nota (uma tabela por CNPJ; "Nota emitida para as marcadas" não
  mistura CNPJ), A receber, Turmas e mentorias (coluna) e o arquivo da contabilidade (uma planilha por CNPJ; "Emitir por" = razão,
  CNPJ e onde emite). CONFERIR: cada item é uma pergunta curta; planos têm "Está certo" (limpa e guarda a pergunta em observacoes) e
  "Corrigir"; os recados antigos foram reescritos no banco. IMPORTAR A PLANILHA (botão no alto do Financeiro,
  `telas/financeiro-planilha.js`, regras puras em `public/assets/financeiro-planilha.js`, testadas no Node com a planilha real em
  /home/claude/teste-planilha, fora do git): lê a aba "Faturamento AAAA" (blocos "Data | Cliente | Valor | … | Emissão NF | Data
  depósito"; o dd/mm escrito no texto do cliente vale mais que a coluna Data; "9/11" de um algarismo é parcela; ano errado do depósito
  é corrigido), casa cada linha com fin_receber (valor + dia ≤ 40 dias + nome; parcela/turma/módulo somam ou tiram) e mostra por CNPJ:
  o que atualiza (só avança: nota emitida, número, recebido), o que não está na plataforma (escolher plano, cliente avulso ou "Corrigir
  a linha parecida" com valor até 25% diferente) e o total dos meses antes do início (quadro "MÊS RECEITA" da aba, senão a soma).
  Grava em `fin_importacoes` com o "antes"; "Desfazer essa importação" volta tudo. Teste das telas: /home/claude/teste-ui (Chrome sem
  janela, Supabase de mentira).
  PENDÊNCIAS NO CONFERIR (11/11, pedido dela: "toda e qualquer pendência na lista de conferir para a Cintia, com pequenas notas
  felizes, para incentivar"): a aba Conferir abre com "Oi, <nome>! Tem N coisinhas esperando você" e um cartão por pendência
  (`telas/financeiro-pendencias.js`: `pendencias(d, ajuda)` calcula, `desenhar` mostra): notas para emitir não pedidas, pedidas sem
  nota, quem recebe a nota sem CNPJ ("Pôr o CNPJ" = janelaTomador exportada de financeiro-contabilidade.js; o mesmo pagador em várias
  turmas vira uma linha e o CNPJ vai para todas), tomador incompleto, atrasados, notas sem número desde inicio−3 meses ("Pôr os
  números", uma janela só), linhas com valor zero, sem plano, módulos novos, reembolsos, movimentos do extrato, conta com extrato de
  mais de 15 dias, notas e recados de mentores, mentores sem cadastro ou com valor provisório, contas fixas vencidas sem pago_em ("Já
  paguei") e CNPJ sem "onde a nota é emitida". Cada cartão tem a NOTA FELIZ (`.fn-feliz`) em primeira pessoa: o que a plataforma faz
  sozinha depois que ela resolve. As perguntas dos planos e as despesas sem dono continuam embaixo, também com nota feliz. O número na
  aba conta os cartões; a Visão geral → Para fazer leva para lá. Pendência nova no Financeiro = cartão novo ali, com nota feliz.
- PLANEJAMENTO ESTRATÉGICO 2027 (2026-11-11, script 72, pedido da Juliana: "algumas pessoas não têm conta no Claude; quero que cada
  um tenha o seu login e que cada comentário fique guardado no nome da pessoa"). O site do planejamento nasceu como artifact do Claude
  (https://claude.ai/artifact/FBD8j4batE4wM3Nkuthy8q, que fica parado) e agora é `public/planejamento.html` (página própria, com o
  menu dela; item "Planejamento 2027" em Gestão para a administração e para quem foi incluído). `assets/planejamento/conexao.js`
  confere login (sem login → `/?volta=/planejamento.html`; index.html volta para o caminho de `volta`, só do próprio site) e acesso
  (rpc `planejamento_nivel()`: administração ativa = 'editora'; `planejamento_membros` = 'colaboradora' (lê e comenta) ou 'leitora';
  null = "Você ainda não participa"), lê o CONTEÚDO DO PLANO do banco (`planejamento_docs` colecao 'conteudo' id 'base': VERT, ETAPAS,
  CONT, CONC, DEC, PRIORIDADE, FONTES, AREAS, VENDAS, MKT, OPER, PESSOAS, OUTROS...; NÃO fica em arquivo público do site) e põe no escopo
  global, e liga a lógica do artifact (`assets/planejamento/app.js`, que usa claude.use('db'|'user')) ao Supabase: coleção/documento =
  linha (colecao, id, dados jsonb, por, em) de `planejamento_docs`, leitura de novo a cada 30 s e ao voltar para a aba, comentário
  sempre insert (autor = login, `autorNome` guardado junto). Coleções: decisoes, comentarios, acoes, metas, casas, premissas,
  fin e finpremissas (valores em reais: RLS só deixa a administração ler), conteudo. RLS: editora tudo; colaboradora só cria e apaga
  os próprios comentários (`por` e `dados.autor` = auth.uid()). Nomes pela rpc `planejamento_pessoas()` (mentor não lê perfis).
  "Quem participa" (`#participantes`, só administração): mentores ativos com "Sem acesso / Lê e comenta / Só lê"; quem não está na
  plataforma é cadastrado e convidado pelo caminho de sempre (Equipe/Convites), nunca por aqui. MUDAR O CONTEÚDO DO PLANO = update
  em `planejamento_docs` (colecao 'conteudo', id 'base', jsonb inteiro) pelo conector, sem push (o jsonb tem ~80 mil caracteres:
  mandar em partes de ~20 mil para colecao 'tmpconteudo', conferir o md5 de cada parte, juntar com string_agg e apagar as partes).
  JORNADA (11/11, mesmo dia, pedido dela: "uma mini jornada para percorrer, clicando nas escolhas; relatório pessoal e, quando todos
  terminarem, o geral com convergência e divergência; explicação e tempo antes de cada parte; parar e voltar de onde parou; obrigada
  personalizado"): `assets/planejamento/jornada.js` (criarJornada, ligada no app.js: rotas, menu "Jornada 2027", faixa no Início,
  resumo no cartão da decisão para a administração). Um documento por pessoa em `planejamento_docs` colecao 'jornada', id = login
  ({nome, papel, nivel, iniciadaEm, atualizadaEm, concluidaEm, posicao {parte, item}, respostas {chave: {escolha, texto, meta, em}}});
  salva a cada clique (texto: 0,9 s depois) e tenta de novo sozinha sem rede. RLS (no 72): colaboradora cria/muda só a dela e só
  lê a dela; leitora não responde (vê "seu acesso é só de leitura"); a administração lê todas. Partes (PARTES em jornada.js): energia
  (prioridade das vertentes), direção, decisões já tomadas (D01 a D12: concordo/ressalva), 5 grupos das decisões pendentes (a de
  "Pessoas, gestão e finanças" só para a administração), metas (entra no painel? + meta sugerida), o que mais pensar, para fechar
  (3 perguntas abertas). Antes de cada parte: o que escolher, por que importa, tempo (segundos por tipo em SEG). Rotas: `#jornada`
  (vazio = jornada para quem participa; obrigada personalizado por papel: sócia, coordenação, mentor), `#jornada/<parte>` (introdução),
  `#jornada/<parte>/<n>` (um por tela) ou `/lista` (todas na mesma página), `#jornada/fim` (concluir), `#meu-relatorio` (imprimir em
  PDF), `#relatorio-geral[/<item>]` (só administração: quem participa, convergência = 75% ou mais na mesma opção com 2+ respostas,
  divergência = nenhuma opção acima de 50%, ranking das vertentes e dos temas, detalhe com nomes e comentários). "Quem participa"
  agora diz "Participa: faz a jornada e comenta". Decisões dela (11/11, ao publicar): por enquanto SÓ as sócias e a Cintia (a
  administração) entram; mentor só quando ela liberar à mão em "Quem participa" (planejamento_membros começou vazia). O obrigada e
  cada introdução dizem que não existe certo nem errado (é para enxergar o que cada um pensa e achar as convergências; cada um escolhe
  o que achar melhor). TODA escolha pode ser justificada: o campo "Quer justificar a sua escolha?" abre sozinho depois de escolher
  (`textoHtml`, `respostas[chave].texto`) e aparece no Meu relatório ("Sua justificativa") e no geral ("Justificativas e observações",
  com o nome). O conteúdo do plano e as 3 finpremissas foram gravados no banco em 11/11 (conferido: 43 decisões, 6 vertentes).
  Teste local: /home/claude/teste-plan (t2.py e t4.py testam a jornada; `&semente=1` põe
  jornadas de Cintia, Viviane e Cláudio no banco falso). Teste local: /home/claude/teste-plan
  (cópia de public/ com import map para `teste/base-falso.js`, `?quem=admin|colab|leitora|nada|semlogin`), fora do git.
  POSICIONAMENTO 2027 (15/12/2026, pedido da Juliana: "adicione tudo que estamos definindo sobre o posicionamento da Mentorei
  para 2027 no planejamento; coloque o canvas lá dentro para as sócias adicionarem o que quiserem e completarem com as suas
  versões de missão, visão, valores, proposta de valor etc.; cada uma traz a sua sugestão"). Sem script novo (só coleções novas em
  `planejamento_docs`, mesma RLS do 72). `assets/planejamento/posicionamento.js` (criarPosicionamento, ligado no app.js como a
  jornada: menu "Posicionamento 2027", rotas, faixa no Início, movimentos, rótulo dos comentários "p-…"). Três páginas:
  `#posicionamento` = "Comece por aqui": lê `posicionamento/base` {atualizado, intro, definido [{id, titulo, itens}], aberto [],
  pontos [{id, titulo, texto}], perguntas [{id, texto, resposta?, pista?}], partida {campo: texto}}, mantido pelo CLAUDE pelo
  conector (update do jsonb inteiro, como o conteúdo do plano); `**negrito**` vira negrito. `#canvas` = Business Model Canvas
  com os 9 blocos no desenho clássico; cada post-it é um documento da coleção `canvas` {bloco, texto, tipo hoje|2027|conferir,
  ordem, autor, autorNome, em} (os 89 do canvas de 15/12, copiados do quadro https://claude.ai/artifact/9ecZyQHTqiWCUqjcEz3xon,
  têm id "s…" e autor vazio; os das sócias têm id "k…" e o nome delas). Editora inclui (+ Adicionar, escolhe o tipo), clica para
  mudar ou tirar (com Desfazer); "para conferir" (custos que costumam ficar de fora) ficam num grupo que abre e fecha no bloco de
  custos, com "Existe" (vira hoje) e "Não temos" (sai). Filtros por tipo; comentários por bloco. `#identidade[/<campo>]` = Missão,
  visão e valores: campos proposta, slogan, missao, visao, valores, negocio, apostas, numeros (3 números); cada pessoa escreve a própria versão
  (coleção `identidade`, id = login {nome, campos, atualizadaEm}; salva sozinha como a jornada), vê as das outras com nome e data,
  quadro "Quem já escreveu" (as sócias = admin + tambem_mentor, lidas de perfis) e a "Versão que vamos usar" (`identidade/final`
  {campos, em, nomes por campo}; "Usar esta como a versão final" ou escrever à mão). Colaboradora e leitora só leem e comentam
  (as versões das sócias ficam visíveis para quem tiver acesso ao planejamento). Dinamiquei = o antigo Mentorei Ao Vivo (frase
  dela para o cliente: "Envolva as pessoas e descubra o que elas pensam e compreenderam."). Teste local (fora do git):
  /home/claude/teste-posic (web/ com assets/base.js de mentira e teste/semente.json; `?quem=ju|vivi|clau|cintia|colab`,
  `&zerar=1`, `&versoes=1`; tela.py, teste2.py, t4.py); gerador da semente em /home/claude/posic/semente.py.
  COMPARAR E FECHAR (22/12/2026, pedido da Juliana: painel com o que convergem e divergem, "flegar nossas escolhas, escolher outras e
  definir uma versão final"; sem script novo). `assets/planejamento/comparar.js` (criarComparar, ligado pelo posicionamento.js), menu
  "Comparar e fechar", rotas `#comparar` (painel) e `#comparar/<campo>`. Coleções novas em `planejamento_docs`: `posicionamento/leitura`
  (a leitura do Claude: em, bases {login: atualizadaEm da versão lida}, campos {campo: nivel converge|parte|diverge, resumo, temas
  [{t, quem [logins]}], diverge, decidir}; gravada SÓ pelo conector, nunca no código, porque o repositório é público; se uma sócia muda
  a versão depois, a tela avisa e a leitura precisa ser refeita), `escolhas/<login>` (marcas e de acordo de cada sócia) e `opcoes/<id>`
  (opção nova ou frase ajustada). Só as 3 sócias marcam (admin + tambem_mentor); a Cintia vê e comenta. A marca leva o texto junto: texto
  mudou, a marca cai. A versão final continua em `identidade/final`; cada sócia dá o "Estou de acordo" (vale para aquele texto) e
  o campo fecha com o de acordo de todas. Ao salvar, a final é lida de novo do banco (duas sócias salvando campos diferentes).
  Teste (fora do git): /home/claude/teste-comp (prep.py, t.py).
  NADA É DECISÃO (15/12, mesmo dia, reclamação dela: "você inseriu o slogan novo e a vertente nova como se tivesse sido decidido;
  essa é a parte que eu vou inserir como a minha opinião"): a página comum ("Comece por aqui", título "A visão de cada sócia") só
  tem o que a consultoria pediu, como vamos fazer, pontos de atenção neutros e perguntas de dados; tudo o que a Juliana pensou com o
  Claude (aceleradora de gerentes, slogan "O tempo ensina. A gente antecipa.", ser a mais inovadora, collabs, chancela, convidado
  do mês, Dinamiquei como vitrine, nichos) está NA VERSÃO DELA (`identidade/<uid dela>`) e nos post-its "Ideia para 2027" com
  `autor` = ela. Ao pôr no planejamento o que uma sócia pensou, sempre na versão dela ou com o nome dela, nunca como "definido".

- CONTATOS DO SITE (2026-11-11, script 70 rodado pelo conector no mesmo dia; pedido da Juliana): o formulário "20 minutos. Seu desafio
  no centro." do site institucional (repo judforesti-ctrl/site-mentorei, hoje em mentoreitreinamentos.netlify.app, depois mentorei.com.br)
  manda para `/api/contato-site` (`netlify/functions/contato-site.mjs`, CORS só para os endereços do site, limite 10/min por IP, campo
  invisível `bot`). Empresa de nome igual (sem maiúsculas) ou nova com origem Site; contato pelo e-mail; oportunidade aberta da empresa
  é reaproveitada (a de "A prospectar" passa para a etapa nova) ou nasce uma "Site · <temas>" na ETAPA NOVA `novo` = "Contato novo"
  (antes de Primeiro contato feito; `ETAPAS`/`ANTES_DA_PROPOSTA` em vendas.js, check, `nome_etapa` e `marcar_interacao` no 70: ligação,
  e-mail ou WhatsApp registrados passam sozinhos para Primeiro contato), próximo contato = agora, anotação com temas e desafio (mesmo
  e-mail em 15 min não repete). Aviso por E-MAIL (Brevo) para `configuracoes.contatos_site.avisar` (ids: Cintia e Viviane; sem lista =
  contato@). WhatsApp automático: decisão dela, só quando contratarem um serviço de API (ex.: Z-API); até lá, nada de WhatsApp sozinho.
  O site também grava o envio no Netlify Forms (formulário "conversa" do projeto mentoreitreinamentos) como reserva.

- MENTOREI AO VIVO LIGADO À PLATAFORMA (2026-11-15, script 73 rodado pelo conector no mesmo dia; pedido da Juliana). O Ao Vivo
  (https://mentorei-aovivo.netlify.app, site Netlify "mentorei-aovivo", id f23b6a91-ef9f-42eb-9124-f2b4a6aec101, deploy MANUAL) é a
  ferramenta das aulas: slides no telão e no celular, nuvem, quiz, votação, escala, sorteio, ranking. Usa o MESMO Supabase (tabelas
  aovivo_*, RLS sem políticas, tudo por rpc security definer com a chave da aula). CÓDIGO-FONTE em `aovivo/` deste repositório
  (html, css, js, sql; os js/vendor pdf.js 4.10.38 e jszip 3.10.2 ficam só no site no ar). A plataforma NÃO publica essa pasta: para
  pôr o Ao Vivo no ar, montar o zip (arquivos de `aovivo/` + js/vendor do site no ar) no navegador do Claude e mandar pelo deploy do
  conector da Netlify. CUIDADO no SQL do Ao Vivo: migração com "delete from" é cancelada pelo conector (usar arquivar).
  Novidades de 15/11: (1) EXERCÍCIO EM GRUPO (tipo 'grupo'): título, passo a passo (até 8), o que o grupo leva de volta, tempo de
  3 min a 1 h (+1 min na hora), grupos (cada um marca o número da sala/grupo, o Ao Vivo sorteia por tamanho, as equipes da aula ou
  sem grupos; sorteio guardado em aovivo_atividades.estado), resposta do grupo pelo celular (a última de cada grupo vale) e PDF
  opcional (aovivo_bilhete_pdf). Telão: instruções + cronômetro grande (no fim "Tempo! Voltem para a sala principal") e, ao clicar
  "Ver as respostas dos grupos", os cartões das respostas. Celular: instruções, cronômetro, vibra no fim, escolhe o grupo, manda a
  resposta. Não fecha sozinho quando o tempo acaba. Substitui o PDF de instruções mandado no chat. (2) FERRAMENTA (tipo 'ferramenta'):
  as ferramentas on-line da plataforma (lista em aovivo/js/comum.js FERRAMENTAS, a mesma de ferramentas-online.js) ou outro link;
  celular "Abrir a ferramenta" e "Terminei", telão com o QR code dela e quantos abriram/terminaram. (3) AVALIAÇÃO NO FIM: ao encerrar,
  o celular vibra com "Avaliar a aula" e o telão mostra o QR; link = avaliar.html?m=<módulo> (aula do módulo) ou o colado no editor
  (aovivo_ajustes; '-' = sem avaliação). (4) MÓDULO DA TURMA: botão "▶ Abrir aula ao vivo" no alto do módulo e cartão "Aula ao vivo"
  (`telas/aovivo-modulo.js`, só administração e mentor do módulo): rpc aovivo_do_modulo cria/reabre a aula do módulo (uma por módulo,
  aovivo_sessoes.modulo_id) e abre o painel com links de 3 h dos slides do módulo (PowerPoint mais novo do mentor, senão o oficial, e um
  PDF da mesma família); na 1ª vez o Ao Vivo importa sozinho (só PowerPoint: pede o PDF e guarda as anotações). (5) ALUNO
  IDENTIFICADO: na área do aluno (`minha-trilha.js`), no dia do encontro ou com a aula começada, "▶ Entrar na aula ao vivo"
  (aovivo_aulas_abertas → aovivo_convite_aluno → `?c=<código>&k=<convite>` → aovivo_entrar_convite: nome do cadastro, sem digitar).
  (6) PRESENÇA: ao encerrar, aovivo_gravar_presenca grava em presencas (origem 'aovivo', só PRESENTES, nunca por cima de chamada já
  feita) quem foi ligado a turma_alunos (convite ou nome e sobrenome iguais a um aluno só); presente = tempo (entrada até a última vez
  visto) ≥ metade do módulo ou respondeu metade das atividades. No cartão "Presença dos alunos", "Puxar do Ao Vivo"
  (aovivo_presenca_modulo) usa a mesma janela de conferir do Zoom. (7) IA: no editor, "✨ Sugerir atividades com a IA": o Ao Vivo manda
  o texto e as anotações de cada slide (guardados em config.texto na importação) para `/api/aovivo-sugerir` (a Netlify do Ao Vivo
  repassa para cá; função de fundo `netlify/functions/aovivo-sugerir.mjs`, claude-opus-5-5 com json_schema; confere a chave da aula,
  lê a temática do módulo e grava em aovivo_sugestoes); a tela acompanha (aovivo_ver_sugestao) e o mentor marca o que entra. Regras do
  prompt: as 4 funções numa aula de 3 h, 1 ou 2 exercícios em grupo (usa o slide de instruções se existir, senão escreve), nada de
  resposta longa no chat, sem travessão. Gravação do Zoom: fica para depois (decisão dela).
  (8) POWERPOINT VIRA SLIDES SOZINHO (15/11, script 74; pedido dela: "não quero deixar nada para depender do mentor"): no editor
  do Ao Vivo e no "Abrir aula ao vivo" do módulo, o mentor manda o .pptx/.ppt/.ppsx/.odp como está (sem salvar como PDF). O Ao Vivo
  envia o original (aovivo_bilhete_arquivo, pasta aovivo-slides, até 50 MB), pede a conversão (aovivo_pedir_conversao → tabela
  aovivo_conversoes, RLS sem políticas) e chama `/api/converter-slides` (repassado para cá; `netlify/functions/converter-slides.mjs`,
  background): manda para o Google Drive da conta Google conectada no Painel (contato@, escopo drive.file basta: só mexe no que
  ela cria) virando Apresentações Google, baixa em PDF (export, ou exportLinks acima de 10 MB), apaga o temporário do Drive e
  guarda `slides.pdf` ao lado do original; a tela acompanha (aovivo_ver_conversao) e segue como se fosse PDF, com as notas do
  .pptx. Slide escondido no PowerPoint que o Google ponha no PDF sai (lerPptx devolve `ocultos`/`total`). Keynote não converte:
  a tela explica como exportar. Se a conta Google desconectar, a mensagem pede para conectar de novo (Painel) ou mandar PDF.
  GOOGLE DRIVE API: estava DESLIGADA no projeto do Google Cloud "Plataforma Mentorei" (id plataforma-mentorei, nº 435624498980,
  o do GOOGLE_CLIENT_ID); era também por isso que as cópias de segurança para o Drive davam 403 desde outubro. Ligada pelo Claude
  em 15/11 (console com a contato@; o Google Cloud exige verificação em duas etapas desde 22/10/2026, que a Juliana ativou na
  contato@ no mesmo dia). Testado com o .pptx oficial da Unicred: 12 slides, fontes, cores e fotos certas, em 4 s. O motivo técnico
  de cada recusa do Google fica em `aovivo_conversoes.detalhe` (só o servidor lê).
  (9) DEPOIS DO 1º TESTE DELA (15/11, noite, script 75 rodado pelo conector): SETAS no telão (aparecem quando o mouse chega
  perto da borda; clicar manda a tecla para o painel pelo BroadcastChannel; o painel responde 'pong' ao ping do telão para ele
  saber que o painel está aberto). MATERIAL EM PDF no slide ou no exercício em grupo (`config.materiais` [{pdf, nome, grupo}],
  até 12, conferidos por `aovivo_materiais`; no exercício, "Só Grupo N" ou todos; nome do arquivo com "grupo 2" já vai para o
  Grupo 2; o "PDF com as instruções" antigo vira o 1º material ao abrir o editor): o aluno abre num leitor dentro do Ao Vivo
  (pdf.js em canvas, A−/A+, até 40 páginas), sem baixar; o leitor fecha sozinho quando começa outra atividade que não é o grupo.
  SALA DA AULA: `aovivo_sessoes.sala_link` (rpc `aovivo_sala`; vazio = `modulos.link`; '-' = sem sala), campo no editor e botão
  azul "🎥 Entrar na sala do Teams/Zoom/Meet" no editor e no painel (pisca até ela abrir; dois pop-ups no mesmo clique o
  navegador bloqueia, por isso são dois botões). IA: botão "✨ Deixar do jeito Mentorei!" (pedido dela); cada sugestão tem
  "✎ Ajustar" (pergunta, posição, alternativas, tempo, passos) e "Quer que a IA ajuste?" manda `anterior` + `ajuste` para
  `/api/aovivo-sugerir` (refaz a lista inteira mantendo o resto); aviso "Sua mentoria em grupo está em risco de ser bem chata e sem participação! Que tal gerar mais engajamento?" (texto dela, 16/11)
  quando faltam nuvem, quiz, votação ou escala (na janela da IA, pelo que está marcado, e no alto do roteiro). A IA nunca
  manda procurar material no chat. SLIDES NO CELULAR: o aviso do tempo real (`aovivo_avisar`) já leva a `atividade` do slide
  (o celular troca na hora, sem esperar a consulta; resposta mais velha que a versão atual é ignorada); cada slide traz
  `proximas` (3 seguintes + o anterior, `aovivo_proximas`) que o celular carrega antes; a tela só troca quando a imagem nova
  chegou (segura até 1,5 s, sem tela em branco). As imagens já eram pequenas (média 75 KB, cache de 1 ano) e o
  `aovivo_estado` leva 0,3 ms no banco: o atraso era a corrente aviso → espera → consulta → baixar a imagem.
  Teste: /home/claude/aovivo/teste/novidades.py.
  (10) MATERIAIS POR E-MAIL (15/11, script 76 rodado pelo conector; pedido dela: "e quando o aluno não está na plataforma?").
  Só para quem NÃO entrou pela plataforma (`turma_aluno_id` vazio): caixa "📩 Materiais da aula" na espera e no fim, e botão
  "📩 Materiais por e-mail" no rodapé do celular (vira "E-mail ✓"). Janela com o e-mail e a caixa DESMARCADA "Quero receber também
  conteúdos e ferramentas práticas da Mentorei" (LGPD) → rpc `aovivo_pedir_email` (colunas email, quer_conteudos, email_pedido_em,
  email_enviado_em, email_trocas em aovivo_participantes; depois de enviado troca o e-mail no máximo 2 vezes; `aovivo_estado` devolve
  eu.email/email_enviado/quer_conteudos). Ao "Encerrar e mostrar o resultado" o painel chama `/api/aovivo-email` com a chave (o Ao
  Vivo repassa para cá; `netlify/functions/aovivo-email.mjs`, background); quem pede com a aula já encerrada chama com o próprio
  token, e o celular pede de novo 20 s depois se ainda não foi. Cada um recebe UMA vez (o PATCH "email_enviado_em is null" separa
  antes de mandar; Brevo falhou = volta para a fila). O e-mail (Brevo, conta principal, `modeloEmail` com o bloco novo `links`):
  materiais em PDF da aula sem repetir (só os guardados em aovivo-slides; os de um grupo com "(do Grupo N)"), o que ele fez (palavras
  da nuvem, acerto ou a resposta certa do quiz, voto, nota da escala, a resposta do grupo dele), pontos e lugar, links das
  ferramentas da aula. SEM slides (decisão dela). O contato vai para Vendas › Pessoa física (ferramenta "Ao Vivo · <título>",
  com quer_conteudos) e, se marcou a caixa e não está em `descadastros`, entra no funil "Alunos das aulas ao vivo" (id
  135e8c31-3ab0-4c70-9637-cc5d14de0712, público clientes, criado PARADO em 15/11 com 3 e-mails escritos pelo Claude: 2, 4 e 7 dias;
  ela revisa em Vendas › Funis de e-mail e liga). Testes (fora do git): /home/claude/aovivo/teste/materiais_email.py (telas) e
  /home/claude/teste-email/t.mjs (função com Supabase e Brevo de mentira).
  (11) QUEM ABRE O AO VIVO (15/11, noite, script 77 rodado pelo conector; decisão dela): o site do Ao Vivo NÃO cria aula
  sozinho (aovivo_criar_sessao e aovivo_duplicar sem permissão para anon/authenticated; o início do apresentar.html só explica o
  caminho). MENTOR entra só pelo módulo dele (aovivo_do_modulo, que grava `criado_por`). SÓCIAS E CINTIA (administração): menu
  Gestão › "Aulas ao vivo" (`#/aulas-ao-vivo`, `telas/aulas-ao-vivo.js`, ícone 'radio'): todas as aulas (rpc aovivo_gestao_lista,
  só eh_admin) com procura por nome/cliente/turma/mentor/código, filtros Mentor, Cliente e Situação (já aconteceram, começaram e
  não foram encerradas, ainda não começaram; filtros em localStorage "mentorei.aulasAoVivo"), números (aulas, aconteceram, pessoas,
  aulas de turma sem percepções) e selo "Sem percepções"/"Percepções ✓" por aula de módulo; "▶ Abrir" (painel numa aba nova; aula
  de módulo ainda sem slides leva os slides do módulo, `linkDoPainel` em aovivo-modulo.js), "Ver o módulo" e "Mais…": ligar a um
  módulo / trocar / desligar (aovivo_gestao_ligar: o módulo tem uma aula só, a que era dele fica avulsa), "Fazer uma cópia"
  (aovivo_gestao_copiar, avulsa com placar zerado) e "Esconder da lista" (`aovivo_sessoes.escondida_em`; nada é apagado).
  "+ Nova aula avulsa" (aovivo_gestao_nova: nome + cliente opcional em `aovivo_sessoes.empresa_id`). No painel do Ao Vivo,
  "← Plataforma" volta para o módulo (avulsa: para a lista) e, ao encerrar a aula de um módulo, aparece o LEMBRETE DAS PERCEPÇÕES
  ("Escrever as percepções agora" abre `app.html#/modulo/<id>/percepcoes`, que rola até o cartão e põe o cursor na caixa; com
  percepções já feitas, "Quer completar as percepções?"). aovivo_painel devolve modulo_id e percepcoes_em. Testes (fora do git):
  /home/claude/teste-aav/t.py (tela da Gestão com Supabase de mentira) e /home/claude/aovivo/teste/gestao_aovivo.py.
  (12) QR CODE NO ROTEIRO E CAPA NO TELÃO (16/11/2026, script 78 rodado pelo conector; pedido dela: "não quero que o primeiro
  slide seja sempre o do celular; o mentor explica e aí projeta o código" e "a capa do telão pode ser sempre a capa dos slides").
  Item novo do roteiro tipo 'entrada' = "📱 QR code para entrar" (frase opcional no telão, um por aula, sem duplicar). Aula com
  slides e ainda não começada ganha o item sozinha logo depois do 1º slide (`garantirQR`, ao abrir o editor e ao importar; o mentor
  arrasta; se ele TIRAR o item, não volta sozinho: localStorage "aovivo_semqr_<aula>"; aviso "Falta o QR code" com "Pôr depois da
  capa"). Antes de começar (lobby, sem atividade, comecou_em vazio, sem extra.qr), com o QR code depois de algum slide, o telão mostra
  a CAPA (1º slide; aovivo_publico devolve `capa` e `entrada_ordem`, e `estadoParaTelao` passa os dois). Chegar no item = fase lobby
  com a atividade 'entrada' (telão com QR, código e nomes; celular na espera). A faixinha do código nos slides só aparece DEPOIS do
  QR code. O botão "QR code" e a tecla Q gravam extra {qr: true} e mostram o QR mesmo antes de começar. A IA não põe atividade antes
  do QR code (regra 12 do prompt e `colocarSugestoes`). Aula ENCERRADA (ensaio) abre no editor com "Zerar para a próxima aula"
  (aovivo_reiniciar com p_remover_participantes: tira pessoas, respostas e pontos; comecou_em volta a vazio). Testes (fora do git):
  /home/claude/aovivo/teste/qr_roteiro.py e qr_zerar.py.
  MUDOU NA TARDE DE 16/11 (depois da aula dela, item 13): o QR code VOLTOU a ser a 1ª tela, agora como BOAS-VINDAS; a capa
  antes de começar e o item automático saíram (`tirarQRAutomatico` tira o item que a plataforma tinha posto logo depois do 1º
  slide, sem frase, em aula não começada). O item 'entrada' ficou como "📱 QR code de novo" (opcional, no fim da lista).
  (13) DEPOIS DA 1ª AULA DE VERDADE (16/11/2026, tarde, script 79 rodado pelo conector; Sicredi Expansão, 33 pessoas).
  BOAS-VINDAS NO TELÃO (antes de começar = lobby sem comecou_em): QR code grande, "ou acesse… e digite o código", empresa ·
  turma, "Seja bem-vindo(a)!", nome da aula, "A aula começa às 14h" (`quandoComeca` em comum.js; outro dia = "no dia 18/11,
  às 14h"; vem de modulos.data_hora pelo aovivo_publico), recado dos materiais pelo celular, nomes de quem entrou e a CONTAGEM
  no canto (`contagem()` no tique do telão; "Está na hora! Já vamos começar"). Enter/"Começar a aula: ir para a capa" vai para o
  1º slide. O celular mostra "A aula começa às…". MÚSICA DA ESPERA (`aovivo/js/musica.js`, `window.MusicaEspera`): composta no
  navegador (sem arquivo nem direito autoral: Fmaj9-Em7-Dm9-Cmaj9 a 80 bpm, piano elétrico, baixo, bateria leve e melodia,
  16 compassos ≈ 48 s em laço, montada uma vez com OfflineAudioContext a 24 kHz); toca NO PAINEL (o clique em "Projetar os
  slides" libera o som), começa sozinha nas boas-vindas e para sozinha ao começar; botão "🎵 Música" (tecla M) liga e desliga a
  qualquer hora. No Zoom ela marca "Compartilhar som" (Teams: "Incluir som"). TEMPO: só o QUIZ fecha sozinho quando o tempo
  acaba; nuvem, votação e escala continuam aceitando resposta (celular: "O tempo acabou, mas ainda dá para responder") e o painel
  mostra "Seguir para o próximo slide ›" (`pSeguir`) + "+1 min" (+15 s só no quiz). Quem estava no meio TERMINA DEPOIS que a aula
  seguiu: ferramenta aberta sem "Terminei" vira aviso no celular com "Terminei ✓" (aovivo_estado → eu.pendentes) e a resposta do
  grupo que estava sendo escrita vira "Enviar a resposta do grupo" (aovivo_responder aceita grupo/ferramenta atrasados). TEMPO
  DIGITADO: no editor, campo "minutos" (aceita 1,5; quiz em segundos; 0 = sem limite) e o mesmo campo ⏱ na linha de cada
  atividade do roteiro (`tempoInfo`/`tempoDoCampo`); nuvem/votação/escala até 60 min. PDF DO EXERCÍCIO EM GRUPO: logo depois de
  "O que cada grupo leva de volta", área "Arraste o PDF aqui / Escolher o PDF" (`enviarArquivosMaterial`). Painel: "Encerrar aula"
  vira "✓ Aula encerrada" (cinza, desligado) e o relógio para; botão do editor "▶ Projetar os slides". Teste (fora do git):
  /home/claude/aovivo/teste/novidades16.py; música: /home/claude/aovivo/teste/musica/t.py.
  (14) ATIVIDADES NOVAS E A MEDIDA CERTA (16/11/2026, noite, script 80 rodado pelo conector; pedido dela: "pode fazer todos esses
  que você sugeriu" + uma explicação curtinha em cada botão + a IA não sugerir uma interação por slide). Tipos novos em
  aovivo_atividades: `reacao` (Reações ao vivo: 6 emojis `REACOES`, toques à vontade até 80 por pessoa, voam no telão pela diferença
  da contagem), `checkin` (5 carinhas `HUMORES`), `checkout` ("o que você leva desta aula", uma frase; aceita depois que a aula
  seguiu; vai no e-mail dos materiais), `perguntas` (mural de perguntas sem nome, até N por pessoa, curtir/descurtir; no painel
  "✓ Respondida" e "Esconder" = rpc `aovivo_marcar_texto`, guardado em aovivo_atividades.estado {respondidas, ocultas}), `mural`
  (mural de ideias: etapa escrever → "Abrir a votação ▶" = rpc `aovivo_mural_etapa`, que reinicia o relógio; votos até N, não vale
  a própria, tocar de novo tira; resultado com 🥇🥈🥉) e `relampago` (rodada relâmpago: 2 a 10 perguntas em config.perguntas, N
  segundos cada + 4 s mostrando a certa e o placar; o tempo é contado pelo relógio dos dois lados, `faseRelampago` em comum.js =
  mesma conta do servidor; o celular NÃO recebe a resposta certa (aovivo_iniciar tira `correta`); pontos escondidos até revelar;
  no fim o placar aparece sozinho). Curtida desfeita vira valor {desfeito: …} (o conector cancela migração com "delete from").
  ESCALA ANTES E DEPOIS: botão "📈 Repetir no fim e comparar" (config.par igual + papel antes/depois; aovivo_resultado devolve
  `antes` com a média do começo; telão mostra "No começo da aula: 3,5 ▲ +4,5"). INTERVALO: botão "☕ Intervalo" no painel (tecla I),
  rpc `aovivo_intervalo` (fase 'intervalo', extra {fim}); telão e celular com "Voltamos às 15h40" e contagem; a música toca
  sozinha; "Voltar para a aula ▶" volta ao slide (ou ao item seguinte, se parou numa atividade). MEDALHAS: `aovivo_medalhas`
  (só o servidor; pódio, mais rápido, 3 acertos seguidos, voz do grupo, ideia campeã, boa pergunta, mão na massa, participação
  total/ativa) no aovivo_estado da aula encerrada e no e-mail; no celular, "📸 Criar o meu cartão para compartilhar" desenha um
  PNG 1080×1350 (canvas, logo branco) com Compartilhar (navigator.share), Baixar e "Copiar um texto para o post". Zerar a aula
  limpa o estado do mural/perguntas/check-out. EDITOR: botões gerados de `TIPOS` (comum.js, campo `desc` = a explicação curtinha;
  ordem `ORDEM_ATIVIDADES`); o item selecionado mostra a mesma explicação no alto; "Inserir logo depois" tem a explicação no
  title. IA NA MEDIDA CERTA: `faixa(n)` = de max(2, ⌊n/5⌋) a max(3, ⌈n/4⌉) interações no total (20 slides → 4 a 5), contando as que já
  estão no roteiro, e pelo menos 3 slides entre uma e outra; o prompt diz isso e `escolherNaMedida` (aovivo-sugerir.mjs) confere
  depois da IA (prioridade: exercício em grupo, uma de cada uma das quatro funções, depois o resto; empurra 1 ou 2 slides se colar
  em outra). Testes (fora do git): /home/claude/aovivo/teste/novas17.py (telas) e /home/claude/teste-email/t2.mjs (e-mail).
  (15) TUTORIAL GUIADO (16/11/2026, noite, sem script; pedido dela com print do HeyGen: "a pessoa pode usar o tutorial toda vez que
  entrar ou dizer posso fazer sozinha"). `aovivo/js/tour.js` (`window.Tutorial`: abrir(nome, passos, opcoes) / automatico(...)):
  fundo escurecido com o "furo" iluminando a parte da tela, balão branco com "N DE M", 🔊 (lê o passo pela voz do navegador em
  pt-BR; desligada no começo, a escolha fica guardada), ✕ (fecha; abre de novo na próxima entrada), bolinhas, Voltar/Próximo, link
  "Já sei, posso fazer sozinho(a)" (desliga o automático e avisa que fica no botão ❓) e, no último passo, a caixinha "Mostrar este
  tutorial sempre que eu entrar". Passos em `PASSOS` de apresentar.js: editor (10: boas-vindas, nome, slides, roteiro, atividades,
  IA, item escolhido, sala, Projetar, botão ❓) e painel (8: telão, janela do telão + "Compartilhar som", conduzir, ferramentas,
  coluna da direita, roteiro, encerrar, botão ❓). O do editor abre sozinho ao entrar; o do painel só antes de a aula começar
  (`comecou_em` vazio). Botões "❓ Tutorial" (#btnTutorial no editor, #pTutorial no painel). Com o balão aberto as setas e o Enter
  mexem no tutorial, não na aula. Passo cujo alvo não está na tela fica fora da conta. Escolha guardada NESTE NAVEGADOR (o Ao Vivo
  não tem login): localStorage "aovivo_tutorial_v1" = {editor:'sozinho', painel:'sozinho', narracao}. Para os testes de tela que não
  são do tutorial, pôr esse valor antes de abrir. Os textos evitam o nome "Ao Vivo" (o módulo vai mudar de nome).
  Teste (fora do git): /home/claude/aovivo/teste/tutorial18.py.
  (16) FERRAMENTA DENTRO DA AULA E "FAZER DEPOIS" (16/11/2026, noite, script 81 rodado pelo conector; pedido dela: "a ferramenta
  está abrindo em outra guia pro aluno e isso não pode acontecer; precisa seguir uma jornada no mesmo ambiente" e "uma opção de
  preencher depois"). No celular (aluno.js), "Abrir a ferramenta" abre a ferramenta da plataforma numa CAMADA por cima da aula
  (`.ferr-camada` com iframe de `<url>?aovivo=1`; `abrirFerramenta`), na mesma aba: barra "‹ Voltar para a aula e terminar depois"
  (texto dela; esconde, marca 'depois' e guarda a ferramenta do jeito que estava: o iframe fica vivo e "Continuar a ferramenta" volta
  ao mesmo ponto; no celular estreito o nome da ferramenta some da barra) e rodapé só com "Terminei ✓"; o botão voltar do celular fecha a camada (pushState/popstate). Quando a aula segue (`chaveDaAula`: fase + atividade;
  troca de slide não conta) aparece o aviso "Começou uma atividade nova na aula!"/"A aula seguiu" e, em 10 s, o celular volta
  sozinho para a aula ("Continuar aqui" fica; no intervalo não volta sozinho). "Fazer depois" = resposta 'depois' (0 ponto) em
  aovivo_responder; aovivo_estado.pendentes traz as abertas ou guardadas (com `depois`), que viram o cartão no alto da tela
  ("Para fazer depois" / "Continuar a ferramenta" / "Terminei ✓") até o fim da aula; aovivo_resultado devolve `depois` (o painel
  mostra "N guardaram para fazer depois") e "abriram" conta só quem abriu. E-mail dos materiais: bloco "Para fazer com calma" com
  as ferramentas não terminadas, antes das outras. PLATAFORMA: `public/ferramentas/*/index.html` ganharam no <head> o
  `window.NA_AULA_AO_VIVO` (?aovivo=1): a ferramenta se comporta como a versão aberta ao público (pede o contato, não manda
  resultado para a plataforma) e só links de fora (WhatsApp, agenda) abrem em outra aba; `naPlataforma`/`EMBUTIDO` passaram a ser
  "num quadro E não na aula ao vivo". netlify.toml: `/ferramentas/*` com `Content-Security-Policy: frame-ancestors 'self'
  https://mentorei-aovivo.netlify.app` (manda mais que o X-Frame-Options SAMEORIGIN do "/*"; SE O AO VIVO MUDAR DE ENDEREÇO,
  ACRESCENTAR O NOVO AQUI). O Radar da Liderança (outro site, com pagamento, `frame-ancestors 'none'`) e links de fora ainda
  abrem em outra aba (a tela avisa). Teste (fora do git): /home/claude/aovivo/teste/ferr19.py (ferramentas servidas de public/).
  Testes (fora do git): /home/claude/aovivo/teste/grupo.py, apresentacao.py e conv.py (Chrome sem janela, servidor de mentira);
  /home/claude/teste-conv/t.mjs (função com Google e Supabase de mentira).
- PAINEL › EMPRESAS E PROGRAMAS SÓ COM AS ATIVAS (2026-11-30, pedido da Juliana: "no painel não faz o menor sentido ter todas as
  empresas", eram 553 com a prospecção). Sem script novo. Regras puras em `public/assets/empresas-ativas.js` (`situacaoPrograma`,
  `situacaoTurma`, `empresasDoPainel`), usadas por `telas/admin.js` (`desenharEmpresas`). VALE A DATA, não só a situação escrita
  (que fica desatualizada: turmas "Planejada" com aula dada, "Em andamento" que já acabou): mentoria individual ativa = programa não
  concluído/pausado com mentorado ativo e sessão em aberto de hoje em diante (ou sem data); turma ativa = não concluída/pausada com
  encontro de hoje em diante (ou sem data). Recém-criado e ainda vazio conta. Sem filtro, cada cartão mostra só o que está ativo, com a
  tabela das mentorias individuais (como antes) e a das turmas (encontros feitos, próximo, período, situação pela agenda). Com empresa ou
  programa escolhido no alto, mostra tudo da empresa, inclusive o que terminou (é o caminho para o "Acesso do RH" de quem não está
  ativo). O filtro do alto lista só empresas que já tiveram programa ou turma. O número "empresas ativas" virou "empresas com programa
  ou turma acontecendo · N de M" (M = já tiveram algo). Embaixo, `<details>` "parecem ter terminado, mas a situação ainda não diz
  Concluída" com link para cada um. "+ Nova empresa" abre a ficha em Vendas (`#/vendas/empresa/<id>`); "Ver todas as empresas" =
  Vendas › Clientes. Teste (fora do git): /home/claude/teste-painel (t.mjs regras com dados.json real; t.py tela no Chrome sem janela
  com supabase-falso.js). Em 30/11: 10 ativas de 21; 12 "parecem ter terminado".

- GRUPO RH E ROI DOS TREINAMENTOS (2026-12-08, script 89 rodado pelo conector no mesmo dia, com as 2 simulações gravadas e
  conferidas no site; pedido da Juliana: "vender a plataforma também para a área de RH como
  uma plataforma de gestão da educação, com o ROI de todos os treinamentos, preenchendo as informações antes de cada treinamento" e
  "assim como temos Mentoria, Gestão e Negócio, quero outro para o RH, com tudo que o RH precisa"). Desenho de base: quadro "Painel do
  RH e Acordo de Resultados" (10/11, https://claude.ai/artifact/Hzx4AjW6q4sYY9pvFzUb7o). MENU: grupo novo "RH" (`GRUPO_RH` em app.js;
  ícones building-2, target, clipboard-list, key-round em menu.js): Painel da empresa (#/rh; a administração sem empresa escolhe numa
  lista), ROI dos treinamentos (#/roi), Pesquisas de resultado (#/roi/pesquisas) e, só administração, Acessos do RH (#/rh-acessos,
  `telas/rh-acessos.js`: empresas com o RH cadastrado e a situação do convite; "Gerenciar" = janelaRh). Para o papel rh o grupo vem
  primeiro (o "Painel da empresa" saiu de "Minha área"); para a administração, depois de Negócio.
  BANCO (script 89): `roi_acordos` (empresa; turma_id OU programa_id da Mentorei OU `fornecedor` = treinamento de outro fornecedor ou
  interno; participantes, inicio, fim, status rascunho/combinado/medindo/concluido, `simulacao`, `exibir_como`, `config` jsonb com
  objetivos, indicadores e recortes (ids de texto criados na tela), método, regras, momentos, investimento e `manual` {presenca, nota,
  intencao} para treinamento de fora); `roi_medicoes` (acordo + recorte_id + momento antes/fim/30d/60d/90d/6m/12m, único; gatilho grava
  quem lançou e guarda o valor anterior em `historico`); `roi_pesquisas` (público participante/gestor/equipe/pares/mentor, momento
  inicio/fim/…, `retro` = pergunta antes e agora na mesma resposta, `token` do link) e `roi_respostas` (ANÔNIMAS: só respostas jsonb;
  só a administração lê a tabela). RLS: administração tudo; RH da empresa (`eh_rh_da_empresa`, empresa_rh ativo) lê/cria/muda os
  acordos da empresa dele e apaga só rascunho; SIMULAÇÕES NUNCA aparecem para o RH (`pode_ver_roi`). Funções: roi_minhas_empresas,
  roi_treinamentos_da_empresa, roi_dados_treinamento (presença por encontro, nota/NPS/"vai usar no trabalho" só com 3+ avaliações;
  mentoria: sessões e nota), roi_pesquisas_resumo (respostas só com 3+, embaralhadas, sem data), roi_pesquisa_abrir e
  roi_pesquisa_responder (anon; devolvem só o necessário para responder e limpam cada resposta). Dinheiro do acordo (investimento) fica
  só em roi_acordos, que mentor/aluno/mentorado não leem.
  CONTAS: `public/assets/roi-regras.js` (puro; testado no Node: o exemplo do quadro dá benefício R$ 192.960, investimento R$ 124.080,
  ROI 55%, ponto de equilíbrio 7 / 10,4 / 1.551). Ganho de cada número = melhora dos recortes "participantes" (soma ou média) do
  "antes" ao último momento lançado (até 12 meses), isolada pelo método do acordo: comparação (melhora − melhora do grupo de
  comparação), tendência (− o que mudaria sozinho), estimativa (× atribuição × certeza; a do Acordo vale sempre, a MÉDIA DAS PESQUISAS
  só entra quando não há grupo de comparação) ou combinado = o MENOR dos disponíveis; sem nenhum, antes e depois puro com aviso;
  negativo conta zero. Horas = horas/semana das pesquisas de participantes (quem não respondeu conta zero) × participantes × semanas
  (limitadas às semanas que já passaram desde o início) × certeza × valor da hora. Investimento = treinamento + participantes × horas
  × valor da hora + estrutura + outros. ROI mostrado arredondado para baixo. Percepções (1 a 5) = ganho intangível, nunca em reais.
  Participação da trilha = média da presença de cada encontro, cada um limitado a 100% (o encontro aberto da Cooprem teve 55
  presentes para 32 participantes e inflava a média).
  TELAS: `telas/roi.js` (lista, novo acordo, todas as pesquisas), `roi-acordo.js` (Acordo em 3 passos com salvamento automático;
  "número de hoje" grava em roi_medicoes "antes"; calculadora do custo de 1 desligamento; ponto de equilíbrio ao vivo), `roi-painel.js`
  (abas Resumo com os 5 andares, Resultados e ROI com a memória de cálculo, Evolução e aplicação, Acordo), `roi-numeros.js` (lançar por
  momento, crescimento e situação contra a meta, modelo em Excel e importação), `roi-pesquisas.js` (link, QR, WhatsApp, fechar),
  `roi-dados.js` (leitura/gravação; lerNumero aceita "18.000", "12,5", "R$"). Página pública `public/pesquisa.html?t=<token>` (celular,
  anônima, mesmo visual do avaliar.html). Relatório de 1 página para a diretoria `public/relatorio-roi.html?id=` +
  `assets/relatorio-roi.js` (conferido: cabe em 1 A4). O painel do RH ganhou o cartão "ROI dos treinamentos" e o botão no alto.
  TERMO_RH e o e-mail/WhatsApp do convite do RH agora falam do ROI (nenhum RH tinha aceitado o termo em 08/12).
  O RH VÊ "VAI USAR NO TRABALHO" (agregado, 3+) no andar "Intenção de usar" do ROI: decisão tomada pelo Claude em 08/12 ao montar o
  ROI (o painel_rh continua sem); a Juliana pode pedir para tirar.
  SIMULAÇÕES (só administração; gerador fora do git: /home/claude/teste-roi/simulacao.mjs, que também faz o SQL): (a) "Cooperativa em
  Movimento · piloto do ROI" ligada à turma real da Sicoob Cooprem (17/10 a 05/12/2026), números de exemplo de antes e fim, pesquisas
  retro de participantes (25) e gestores (9): ROI −10%, 91% recuperado no fim da trilha; (b) "Trilha de Líderes (exemplo completo)"
  apresentada como "Cooperativa Exemplo" (exibir_como), ciclo até 90 dias com os números do quadro: ROI 55%. Plano: a diretoria da
  Cooprem topar o piloto com a trilha que já aconteceu (números retroativos de antes + os de hoje).
  Testes (fora do git): /home/claude/teste-roi (regras.mjs; telas.mjs no Chrome sem janela com web/supabase-falso.js, banco em
  window.__DB; medir.mjs mede o relatório em modo impressão).

- PEDIDOS DA VIVIANE E DA CINTIA (2026-12-16, script 92; pedidos pelo WhatsApp repassados pela Juliana: "tudo que minhas sócias e a
  Cintia estão pedindo na plataforma, faça tudo"; ela mandou junto a planilha "Controle de NF e recebimentos" atualizada).
  (1) NÚMERO QUE NÃO CABE NO CARTÃO (Viviane, print da Visão geral do Financeiro com "R$ 225.103,13" cortado): `public/assets/
  numeros-cabem.js` (ligado uma vez em app.js) mede cada `.numero > b` e, se o texto não cabe na largura do cartão, diminui a letra
  só o necessário (até 15 px); refaz quando a tela muda (MutationObserver) e na mudança de largura. CSS `.numero > b { min-width: 0 }`.
  Vale para todos os cartões de número da plataforma.
  (2) REUNIÃO QUE SE REPETE (Cintia): `agenda_reunioes.recorrencia` jsonb {freq: semanal|quinzenal|mensal_semana|mensal_dia|
  dias_uteis, ate, vezes}; vazio = uma vez; `dia` = a primeira vez. Regras puras em agenda-regras.js (`REPETICOES`, `vezesDaReuniao`,
  `rruleDaReuniao`, `descreverRepeticao`, `proximaVez`, `semanaDoMes`; testadas no Node). montarEventos põe um item por vez
  (id `reuniao-<id>-<dia>`, título com 🔁), então a semana, o quadro, a planilha, Minha agenda, choques, resumo e .ics já veem.
  Formulário "Agendar reunião": Repetir (as opções dizem o dia: "Toda terça", "Todo mês, na segunda terça") + Até quando (até o dia,
  padrão 3 meses e acompanha o 1º dia enquanto ninguém mexe; número de vezes; sem fim) + resumo com as primeiras datas; choques
  conferidos nas 8 primeiras vezes. `/api/reuniao`: o convite do Google leva `recurrence: [RRULE]` (UNTIL no fim do dia de Brasília);
  passar a repetir ou deixar de repetir apaga o convite antigo e cria outro (o Google não troca bem a série); acao 'parar' = para de
  repetir daqui para a frente (ate = ontem; botão "Parar de repetir daqui para a frente" na reunião); "Cancelar todas as vezes"
  apaga a série. Sem o script 92 a reunião é marcada só para o dia, com aviso. Lista "Reuniões marcadas" ordena pela próxima vez.
  (3) E-MAILS DE FORA GUARDADOS (Cintia: "ir salvando os e-mails de fornecedores que convidamos"): tabela `convidados_salvos`
  (email pk minúsculo, nome, organizacao, vezes, ultimo_em; equipe lê, administração muda; carga inicial com os convidados das
  reuniões e os externos do checklist, sem e-mails da equipe). `/api/reuniao` grava depois de criar/mudar (`guardarConvidados`) e a
  acao 'equipe' devolve `salvos`. No formulário, "Usados antes/Já usados:" com até 6 sugestões filtradas pelo que se digita (e-mail,
  nome ou empresa); Enter com parte do nome usa a primeira. Sem o script, as sugestões vêm das reuniões já lidas (`emailsDasReunioes`).
  Botão "E-mails já usados" (administração) no cartão Reuniões marcadas: dar nome e empresa, tirar da lista.
  (4) RELATÓRIOS DO FINANCEIRO (Viviane, 9 relatórios): aba nova Financeiro → Relatórios (`telas/financeiro-relatorios.js`, contas em
  `public/assets/relatorios-financeiros.js`, testadas no Node). Período (este ano até hoje, 12 meses, ano passado, desde 2019, datas)
  e CNPJ (os dois, FSK, Mentorei) no alto, guardados em localStorage 'mentorei.relFin'. FATURAMENTO = `baseFaturamento`: notas
  fiscais importadas (só FSK, até a última, 02/10/2026) + linhas do Financeiro pela data (os dois CNPJs); a linha com o número de uma
  nota importada fica no lugar da nota (a linha diz a cooperativa; a nota antiga às vezes diz o Sescoop que pagou); linha sem número
  até a última nota importada fica de fora; só até hoje. Relatórios: 10 maiores (% e % acumulado, valor por CNPJ); top 10 por
  encontros realizados (módulos com data + sessões 'realizada'; horas: módulo sem duração presencial 8 h/online 3 h; sessão sem
  duração = do programa ou 60); top 10 por horas contratadas (turma/programa com atividade no período entra com o contrato inteiro:
  todos os módulos; mentoria = max(sessões cadastradas não canceladas, sessões por mentorado × mentorados)); ticket médio (por nota/
  parcela e por cliente); por sistema (Sicoob, Cresol, Sicredi, Unicred, outras cooperativas, Sescoop à parte, empresas, pessoa física;
  `sistemaDe` usa o cadastro e o nome); por segmento (`empresas.segmento`; sem ele, crédito pelo sistema; aviso com link para o
  cadastro); por estado (cadastro, senão a UF da última nota); novos (1ª compra da história no período), recorrentes, inativos no
  período e "sem compra há mais de 90 dias"; concentração nos 5 e 10 maiores (barra empilhada, alerta ≥ 80% nos 10). Excel com uma
  aba por relatório.
  (5) PREVISÃO DE FATURAMENTO (Viviane: "como temos no Excel hoje"): aba Financeiro → Previsão (`telas/financeiro-previsao.js`,
  `R.previsao`). 6/12/18 meses a partir do mês atual: contratado (linhas dos planos, separado por CNPJ; no mês atual, quanto já
  aconteceu), vendido sem plano (oportunidade fechada nos últimos 12 meses sem plano: com turma, o valor dividido pelos módulos e só
  os de hoje em diante; sem turma, parcelas mensais a partir do mês seguinte ao fechamento, quantas a proposta diz em
  conteudo.pagamento/condicoes, `parcelasDoTexto`; mostra também o valor de módulos que já passaram sem faturar), em negociação
  (proposta/negociação × chance, padrão 50/70%, só para olhar), meta do mês (fin_meses) e "Entra no caixa" (vencimento da nota;
  sem nota, data + prazo do plano; vencido e não recebido cai no mês atual). Barras empilhadas, tabela, clique no mês = cada
  lançamento, "Montar plano" (`d.editorPlano`, exposto pelo render de financeiro.js) e "+ Previsão avulsa" (plano avulso para venda
  que ainda não está na plataforma). Excel (por mês + cada lançamento).
  (6) CADASTRO DOS CLIENTES (Viviane: formulário para a equipe ou o cliente preencher + "listar todos os clientes e atualizar os
  cadastros"): menu Negócio → "Cadastro dos clientes" (`#/clientes`, `telas/clientes.js`, campos em `public/assets/
  cadastro-cliente-regras.js`). Lista: quem já comprou (nota, linha ou plano do Financeiro, turma, programa, venda fechada; caixa
  para ver também quem nunca comprou), % do cadastro (campos essenciais: razão social, CNPJ, cidade, UF, tipo, segmento, sistema se
  cooperativa, RH nome/e-mail, financeiro nome, e-mail da nota), o que falta, situação, resposta do cliente; filtros (incompletos,
  completos, cliente respondeu, link sem resposta, com alerta: CNPJ igual ao da Mentorei); Excel com todos os campos. Formulário
  (`#/clientes/<id>`; botão "📋 Cadastro completo" na ficha da empresa em Vendas): empresa, endereço, perfil (tipo, sistema, central,
  segmento, colaboradores, unidades, cooperados), pessoas de contato (RH/T&D, financeiro, quem decide), nota e pagamento (quem paga,
  pagador, e-mail da nota, prazo, retenções, exigências), observações. Salvar: colunas de `empresas` (+ `endereco` montado), o resto em
  `empresa_cadastro.dados`, os contatos em `contatos` (mesmo e-mail/nome = completa o vazio; novo com observação "Cadastro do
  cliente: …") e completa o VAZIO de `fin_tomadores` (nunca troca o que a Cintia pôs; não quando quem paga é outro). "Preencher pelo
  CNPJ" (BrasilAPI, Receita) e "Buscar pelo CEP" só completam o vazio (campo verde). LINK DO CLIENTE: `empresa_cadastro.token` →
  `public/cadastro.html?t=` (sem login, celular): rpc `cadastro_cliente_abrir` (o que já se sabe) e `cadastro_cliente_responder` (só
  as chaves de `cadastro_cliente_chaves()`, texto curto) gravam em `cliente_dados` + `cliente_respondeu_em`; NADA muda no cadastro até a
  equipe abrir, ver os campos em amarelo ("antes era…", "usar o anterior") e salvar (conferido_em). Copiar link / WhatsApp / e-mail
  abrem a mensagem pronta (`mensagemDoLink`) e marcam link_enviado_em; nada sai sozinho. Só administração (RLS), porque tem dado
  comercial. Sem o script 92: lista e dados básicos funcionam, com aviso.
  SCRIPT 92 RODADO pelo conector em 16/12 (2ª tentativa, com a aprovação dela no cartão do Supabase): 13 e-mails de fora já
  guardados em convidados_salvos; segmento de mercado preenchido em 85 clientes que já compraram (regras por nome/razão/sistema,
  só o vazio, `historico` acao 'cadastro_completado').
  Testes (fora do git): /home/claude/teste-vivi (regras.mjs no Node; t.py no Chrome sem janela com web/supabase-falso.js e
  web/seed.js; srv/t.mjs testa /api/reuniao com Supabase e Google de mentira).
  ACERTOS DE DADOS DO MESMO DIA (pedido da Ju, tudo logado em `historico` com o perfil dela): Unicentro "Programa Lidera
  Operacional" (R$ 36.000, previsto para janeiro) já estava perdida (planilha): ganhou o motivo 'outro' "Não fechou". "Cresol Baser"
  = "Central Cresol Baser" (01.401.771/0001-53): a turma e a venda do Programa Alicerce (R$ 26.000) passaram para a Central e a
  venda VOLTOU para Proposta enviada (ela: "ainda não fechou, está aberta"; proposta enviada em 15/12, retorno 21/12); o cadastro
  "Cresol Baser" (6dbac542…) ficou VAZIO (apagar só com o sim dela). CNPJs pela Receita (cnpja.com): Brasdiesel 88.616.511/0001-83
  (estava com o CNPJ da própria Mentorei, 61.077.391), Cresol Progresso 02.448.310/0001-07 (Cascavel), Sicredi Expansão
  41.180.092/0001-16 (Maceió, Central Sicredi Nordeste). QS Jovem: 07.345.292/0001-43 é do Sescoop/BA → virou pagador dos 4 planos
  e saiu do cliente; o tomador ganhou a razão social certa. CCS (Centro Cooperativo Sicoob) não tem CNPJ próprio: o plano paga
  pelo Sicoob Confederação (04.891.850/0001-88, como a NF 599). Cresol Grandes Lagos: o CNPJ passou do cadastro repetido para o da
  turma. Mais Delivery fica sem CNPJ (permuta da Marcia). "Preencher pelo CNPJ" do cadastro tenta a BrasilAPI e, se ela recusar
  (recusa várias seguidas), a consulta aberta do CNPJá (open.cnpja.com).
- DESEMPENHO DO FINANCEIRO (2026-12-16, sem script; 2º pedido da Viviane no mesmo dia: "visão do histórico mensal e anual de
  faturamento, faturamento é NF emitida, desde a fundação do CNPJ" + "performance financeira e previsibilidade": evolução mensal e
  anual, comparativo entre anos, meta × realizado, crescimento, receita contratada a realizar, realizada a faturar, faturada a receber,
  recebida, inadimplência, projeção de fechamento do ano, DRE gerencial mensal e acumulada, fluxo de caixa realizado e projetado).
  Aba Financeiro → Desempenho (`telas/financeiro-desempenho.js`, contas em `public/assets/desempenho-regras.js`, testadas no Node
  com os dados reais). Ano e CNPJ no alto (localStorage 'mentorei.desempenho'); Excel com uma aba por parte.
  FATURAMENTO = NOTA EMITIDA pela data da nota (`faturamentoNF`): até a última nota importada (02/10/2026; as notas da Contabilizei
  vão desde 13/02/2019, a primeira do CNPJ FSK), as notas importadas; depois, as linhas com "Nota emitida" (nota_emitida_em; sem a
  data, a linha faturada/recebida com número vale pela data da linha); o CNPJ novo vale sempre pela plataforma; plano sem nota
  (permuta) e cancelada não contam. A nota importada fica com o cliente da linha do Financeiro de mesmo número (cooperativa atendida
  em vez do Sescoop que pagou). ATENÇÃO: a numeração das notas RECOMEÇOU em nov/2026 (4, 8, 9…): o mesmo número existe em notas de
  2019; `notaDaLinha` só liga número igual a até 90 dias (corrigido também no `baseFaturamento` dos Relatórios, que apagava as notas
  antigas de mesmo número). Totais em 16/12: 2019 62,2 mil · 2020 178 mil · 2021 396 mil · 2022 706 mil · 2023 707 mil · 2024
  1,315 mi · 2025 1,541 mi · 2026 até 16/12 1,714 mi (+11,2% sobre o mesmo período).
  PARTES: resumo (8 cartões), o ano mês a mês (gráfico realizado × ano anterior × meta, tabela com crescimentos, % da meta,
  acumulados e recebido) + projeção de fechamento (pelo contratado = faturado + aconteceu sem nota + contratado até 31/12; pelo
  ritmo = faturado ÷ dias × dias do ano), histórico anual (com a coluna da planilha de controle, que soma pela data do serviço) e a
  matriz ano × mês em R$ mil, clientes ano a ano (a tabela "Cliente × 2023 · 2024 · 2025 · 2026" que a Vivi mandou; busca, 25 ou
  todos, selo "novo"), receita (contratado a realizar, realizado a faturar, faturado a receber, vencido por faixa de atraso,
  inadimplência = vencido ÷ a receber e ÷ faturado de 12 meses), DRE gerencial e fluxo de caixa.
  DRE (`dre`): receita = notas do mês; impostos no mês do faturamento a que se referem (pago no mês m = do mês m−1; imposto ainda
  não pago fica de fora e entra a estimativa pela alíquota real; opção "no mês em que foram pagos"); mentores no mês dos serviços
  (a descrição do pagamento diz o mês; sem ela, o mês anterior ao pagamento; mês sem pagamento ainda = previsão de
  previsaoMentores); custos diretos (viagem, impressão, material e o que é de turma, mentoria, módulo ou cliente); despesas da
  empresa (o resto). Só as SÓCIAS veem pró-labore (Ajustes, R$ 30 mil/mês), o resultado depois dele, as despesas pessoais e as
  retiradas (como o Fechamento); a Cintia vê até o resultado operacional. Antes de jan/2026 não há despesas na plataforma (só receita).
  CAIXA: realizado = recebido (recebido_em) + outras entradas do extrato − contas pagas (pago_em) − retiradas − reserva, só a partir
  de configuracoes.financeiro.inicio (antes, os meses ficam num <details> "incompletos"); projetado 6 meses = começa no saldo do
  último extrato de cada conta, entra a receber (vencimento) e o contratado (data + prazo do plano), sai lançado e não pago, fixas
  dos meses seguintes, mentores (dia 5 do mês seguinte), imposto estimado (dia 20, se não lançado), média de outros custos e, se
  marcado, média das retiradas.
  REPETIDOS: `planosRepetidos` (relatorios-financeiros.js) acha plano de faturamento lançado duas vezes (mesmo cliente, por
  parcelas, mesmo total e mesmas parcelas, e não são de turmas ou programas diferentes); Desempenho, Relatórios e Previsão contam só
  o mais antigo e avisam. Em 16/12: "Mentorias Brasdiesel" (Cintia, 08/12, ligado à turma) repete "Brasdiesel · Trilha de Liderança
  2026" (Ju, 30/10, ligado ao programa e às entradas do banco). RESOLVIDO no mesmo dia (Ju: "usa o da Cintia e apaga o meu"): o
  plano da Cintia ficou (agora com turma E programa, para a mentoria não aparecer "sem plano"), ganhou as datas de nota e de
  recebimento que só o antigo tinha, as 2 entradas do banco passaram a apontar para as parcelas dela e o plano antigo foi apagado
  (cópia completa em `historico` acao 'plano_repetido_apagado'). O cadastro vazio "Cresol Baser" também foi apagado (com o sim dela;
  `historico` acao 'cadastro_vazio_apagado').
  `despesasEmDobro` acha despesa repetida (mesmo tipo e valor, até 10 dias, uma do extrato e a outra fixa/à mão, mesma conta): aviso
  na DRE e cartão novo no Conferir com "Juntar as duas" (`juntarDespesas` em financeiro-pendencias.js: fica a que não veio do
  extrato, marcada como paga pelo banco; o movimento passa a apontar para ela como "despesa já lançada"; a repetida é apagada, com
  confirmação). Em 16/12 eram 3 (Simples de novembro R$ 22.308,75, fatura do cartão R$ 1.711,26, Contabilizei R$ 199,92), que também
  inflavam a alíquota real (decisão da Ju: ficam em Conferir para a Cintia juntar). Conferir ganhou também o cartão do plano
  repetido, e o cartão "notas pedidas à contabilidade" passou a listar cada linha com há quantos dias foi pedida (mais de 5 dias em
  vermelho, "vale cobrar a Contabilizei"; em 16/12, 5 módulos da Unicred pedidos em 07/12).
  Testes (fora do git): /home/claude/teste-desemp (dados.json = export real; t.mjs regras; t.py tela no Chrome sem janela com
  seed-real.js e SheetJS do npm; t2.py as outras abas).
- PEDIDOS DA VIVIANE NO FINANCEIRO, 2ª LEVA (2026-12-17/18, scripts 98 e 99 rodados pelo conector; 4 prints do WhatsApp dela
  repassados pela Juliana: "faça tudo que a Vivi está pedindo no módulo financeiro"). (1) "NA EMISSÃO DA NF PRECISAMOS JÁ ALOCAR PARA
  QUAL PROGRAMA A NF SE REFERE" (ex.: NF do Instituto Cresol que paga o Ativa Idade de 3 cooperativas; o relatório tem que mostrar a
  cooperativa atendida, não quem pagou). Script 98: `fin_planos.programa_nome`, `fin_receber.programa_nome` (programa da linha quando
  é diferente do plano), tabela `nota_alocacoes` (só admin: nota importada → cliente atendido + programa + valor; uma nota pode ser
  dividida; origem 'descricao' (lida pela descrição) ou 'manual'; `conferir` = dúvida) e `notas_fiscais.cancelada_em/_motivo`.
  Regras puras em `public/assets/programas-regras.js` (lista PROGRAMAS por expressões, `programaDaLinha`: linha > plano > sugestão pelo
  nome da turma/programa; `repartir`, `conferirAlocacao`). CARGA (17/12): as 537 notas importadas lidas uma a uma pela descrição
  (planilha Notas_Fiscais_Mentorei_2019_2026 da pasta Downloads dela, que também completou 57 descrições) → 520 alocações (12 com
  pergunta, 59 com cliente diferente de quem pagou; as 17 notas que já têm linha no Financeiro ficam pelas linhas); os 32 planos
  ganharam programa. Contas: `faturamentoNF` (desempenho-regras.js) e `baseFaturamento` (relatorios-financeiros.js) usam a alocação;
  sem alocação, uma nota com várias linhas é dividida na proporção das linhas (antes ia inteira para o cliente da 1ª linha); nota
  cancelada não conta. Totais por ano iguais aos de antes (conferido). TELAS: Emitir nota → "Nota emitida para as marcadas" e "Copiar o
  texto" aceitam linhas de clientes diferentes quando QUEM RECEBE A NOTA é o mesmo (`d.tomadorDe`: pagador do plano ou o cliente); a
  janela mostra "Como esta nota entra no relatório": cliente atendido e PROGRAMA (obrigatório) de cada linha (vai para o plano se o
  plano não tinha; senão fica na linha). Plano (Montar/editar) com "Programa *"; janela da linha com Programa. Aba nova Financeiro →
  NOTAS FISCAIS (`telas/financeiro-notas.js`, `#/financeiro/notas[/conferir|outro|semprograma|canceladas]`): todas as notas desde
  2019 (importadas + as marcadas no Financeiro), quem recebeu, cliente atendido e programa de cada parte, filtros (ano, CNPJ, busca,
  "Quem pagou não é o cliente", "Para conferir", "Sem programa", "Canceladas"); "Alocar" (importada: dividir entre clientes e
  programas, soma tem que bater, "nota cancelada" com motivo; da plataforma: programa de cada linha) e "Está certo". Linha de plano
  sem nota fiscal (permuta) não aparece. Desempenho ganhou "Programas ano a ano" e Relatórios o "10. Faturamento por programa".
  (2) TABELA DO MÊS A MÊS (Desempenho): sem a coluna Recebido ("pode trazer interpretações distorcidas"), títulos como os dela
  (Mês | 2026 | 2025 | Cresc. sobre 2025 | Cresc. sobre o mês anterior | Meta | % da meta | Acumulado 2026 | Acumulado 2025) e cabe sem
  rolar para o lado (`.ds-compacta` em app.css; conferido de 900 a 1366 px). Excel igual. (3) RAZÃO SOCIAL E NOME FANTASIA: o nome
  fantasia É `empresas.nome` (listas e relatórios) e a razão social `empresas.razao_social` (a da nota). Cadastro dos clientes:
  "Razão social (exatamente como sai na nota fiscal)" e "Nome fantasia" essenciais, o nome fantasia grava em empresas.nome
  (`valoresAtuais`/`separar` em cadastro-cliente-regras.js; script 99: o link do cliente mostra o nome fantasia). Ficha da empresa em
  Vendas: "Nome fantasia" + "Razão social" editáveis. Desempenho (clientes ano a ano) e Relatórios mostram a razão social embaixo do
  nome (sem razão = aviso com "completar"). ATENÇÃO: `empresas.nome` é ÚNICO (empresas_nome_key). Sicoob Empresarial = "Cooperativa
  de Crédito de Livre Admissão de Rio Verde e Região" (63c13937…, CNPJ 09.033.698/0001-16): virou o nome fantasia dela; o cadastro
  repetido "Sicoob Empresarial" (51591917…, da planilha de propostas) teve contatos, conversas e alocações passados para ela e ficou
  VAZIO com o nome "Sicoob Empresarial (cadastro repetido: o certo é o de Rio Verde)" (apagar só com o sim dela; `historico` acao
  'cadastro_juntado'). Sem razão social ainda: CCS, Mais Delivery, "Sicoob · Programa QS Jovem", "Cliente sem nome (nota 151)".
  (4) DRE POR COMPETÊNCIA ("fevereiro o faturamento foi zero, o imposto tem que ser zero"): `fin_despesas.competencia_imposto`
  ('AAAA-MM' | 'parcelamento' | 'outro'); `classificarGuias`: guia paga no mês m é do faturamento de m−1; mês anterior sem nota ou
  segunda guia do mesmo mês = "para conferir"; a guia fixa de R$ 534,93 (±1%, `PARCELAMENTO_PADRAO`) = parcelamento. DRE: jeitos
  'guia' (padrão: a guia paga daquele faturamento), 'aliquota' (faturado × alíquota efetiva das guias de 12 meses) e 'caixa'; linhas
  novas "(−) Parcelamento de impostos antigos e taxas" e "(−) Guias de imposto para conferir" antes do resultado operacional. O jeito
  vem de `configuracoes.financeiro.dre.imposto` (a escolha na tela só vale até sair). PERGUNTAS PARA A VIVI (`telas/financeiro-vivi.js`,
  no alto de Financeiro → Conferir, contam no número da aba; para a Vivi (nome começa com "Vivi") faixa no alto do Financeiro;
  decisão da Juliana: "pergunta pra Vivi na lista de conferências"): jeito do imposto no DRE → dre.imposto; a guia de 534,93 é
  parcelamento? → dre.parcelamento {ligado, resposta, resposta_em}; cada guia para conferir (611,13 de 18/03; 10.227,12 de 14/05; 50 de
  14/10; 1.553,17 de 25/11) → competencia_imposto; as 12 notas com dúvida (link) e os clientes que faturaram sem razão social. Quem
  responde fica em `configuracoes` 'perguntas_vivi' {respostas, historico}; qualquer administração pode responder. Também: o Financeiro
  passou a ler as empresas em páginas (eram 1.151; o Supabase devolve no máximo 1.000) e as leituras em páginas ordenam por id.
  Testes (fora do git): /home/claude/teste-ui (db.json = cópia do banco de 18/12; web/ com base.js e supabase-falso.js de mentira;
  t.py telas, t3.py alocar/cancelar/perguntas, t4.py cadastro/ficha/relatórios, t6.py nota para 2 clientes; comparar.mjs velho × novo)
  e /home/claude/teste-vivi2 (alocar.mjs, t.mjs).
- PEDIDOS DA VIVIANE NO FINANCEIRO, 3ª LEVA (2026-12-18, sem script novo; 6 prints dela + a lista de custos fixos que a Juliana
  colou: "todas as dúvidas e pendências que você tem, coloque na lista da Vivi" e "ajustar a fórmula do ticket médio").
  (1) DRE COM A DISTRIBUIÇÃO (pedido dela: margem = resultado líquido ÷ faturamento, depois 10% de caixa e o resto pela participação):
  `D.dre` ganhou `pctFixo`, `distribuicao` e `proLaboreDesde`; linha própria do INSS (`ehINSS`; classificarGuias marca tipo 'inss');
  jeito novo do imposto 'fixo' = X% do faturado (padrão 15%, como a planilha de distribuição de outubro; o número vem de
  dre.imposto_pct). Para as SÓCIAS a tabela vai até "= Líquido Mentorei", "Margem (líquido ÷ faturamento)" e o bloco Distribuição
  (caixa 10%, total a distribuir, parte de cada sócia, total a receber com o pró-labore, retiradas já feitas, falta receber), igual
  à "Distribuição 10/2026" que a Vivi mandou. Retirada conta no mês de (data − 20 dias) (`competenciaRetirada`: a de 09/10 é de
  setembro). Pró-labore só a partir de `PADRAO_CUSTOS.pro_labore_desde` = '2025-07'. A Cintia vê até o resultado operacional.
  (2) FLUXO DE CAIXA POR CLIENTE E CONTRATO (pedido dela: meses na horizontal, filtros 6 meses/12 meses/5 anos, os contratos na
  vertical, só o contratado e vendido, sem "a receber"): `D.fluxoContratos` + `fluxoDados`/`desenharCaixa` em financeiro-desempenho.js.
  Períodos: próximos 6, próximos 12, 5 anos (por ano, este ano + 4) e últimos 12 meses (o que entrou e saiu). Cada cliente abre e
  mostra os contratos (`est.fluxoAbertos`); entradas = linhas dos planos no mês em que o dinheiro entra (nota emitida: vencimento; sem
  nota: data + prazo do plano; o que passou cai no mês atual) + vendido sem plano (R.previsao); "Possíveis receitas (propostas × chance)"
  à parte, sem entrar no saldo (caixinha; padrão em configuracoes.financeiro.fluxo.possiveis, pergunta da Vivi); saídas: fixas (sem o
  DAS variável, `F.ehImpostoVariavel`), lançadas e não pagas, mentores, impostos estimados, média dos outros custos e as retiradas
  (caixinha). Números sem "R$" e sem centavos (o título diz "em reais") e o nome do cliente quebra linha para os 12 meses caberem.
  A RECEBER SÓ EM UM LUGAR (decisão da Vivi: "nossa inadimplência é zero"): saíram a seção "Receita e inadimplência" e os cartões de a
  receber do Desempenho, o cartão "a receber" da Visão geral (agora "contratado a realizar"), a coluna A receber do bloco por CNPJ e o
  cartão de notas esperando pagamento da Visão da direção. Nota emitida esperando pagamento fica só na aba A receber.
  (3) TICKET MÉDIO (Juliana: "valor faturado ÷ quantidade de vendas"): `R.vendasDe` (venda = contrato = plano de faturamento da turma ou
  mentoria, pelo valor inteiro, no período em que começa; nas notas antigas sem plano, o mesmo cliente + programa com notas a menos de
  180 dias uma da outra; reembolso não é venda) e `R.ticketMedio`: por venda, por empresa cliente (faturado ÷ empresas), por pessoa
  física (CPF ou segmento "Pessoa física"), por hora entregue, por tipo de serviço (`tipoDeServico`), por sistema, por cliente e o valor
  médio por nota. Aba "Ticket médio" no Excel. Em 18/12, 2026: 46 vendas, R$ 36 mil por venda, R$ 68 mil por empresa.
  (4) RELATÓRIOS: as barras (estado, sistema, segmento) são botões: clicar abre a lista das empresas daquele grupo (o "(13)" do PR).
  Concentração diz "do faturamento nos 5 maiores clientes" e lista os 5 e do 6º ao 10º.
  (5) MARGEM (pedido dela: receita = total da proposta, explicar "lançado", imposto pelo histórico das notas, horas do programa):
  receita = venda fechada ligada só a este plano > valor_total do plano > soma das parcelas (pergunta da Vivi grava
  config.margem.receita 'parcelas' para usar sempre as parcelas); colunas "Receita (total da proposta)", "Custos já lançados", "Custos
  previstos", "Imposto" = REAL nas notas já emitidas (guia do mês ÷ faturado do mês, `taxasDasNotas`) + SIMULADO no resto (alíquota
  efetiva das guias ou o % fixo do DRE): quando a nota oficial sobe, o simulado vira real sozinho. "Horas do programa" com receita e
  custo por hora; cartão "Como ler".
  (6) CUSTOS FIXOS DA LISTA DA JUJU/VIVI (≈ R$ 6.100/mês, gravado no banco em 18/12, os antigos guardados em historico acao
  'custos_fixos_atualizados'): Cintia 3.000; fatura do cartão PJ (RD Station 868 + Google Workspace 327 + outros) 1.290,49; Meire
  (LinkedIn) 500 (nova); Simples parcela fixa 534,93 (nova, "parcelamento?"); site 399/407; Contabilizei ~200; ChatGPT ~107; tarifas
  Sicoob 28,50 e Unicred 56,50 (era 57). `F.ehCustoFixo` (custo fixo = R$ 6.143,26) tira o DAS variável e a categoria nova
  INVESTIMENTO (integralização de capital, 81 despesas e as fixas; fica fora do DRE e do custo fixo, mas sai do caixa). Categoria nova
  'viagem' (conta como custo direto). Agência LMA e Leadersheap pararam em março/2026 (não estão nas fixas).
  (7) HISTÓRICO 2024–2025: os meses que "faltavam" na planilha eram erro de ano dentro dos blocos da aba Contas (ex.: lançamentos do
  bloco 2024-12 com data 2025-12). Importadas 546 despesas de 2024-01 a 2025-12 da aba Contas (origem 'planilha', conta 'Sicoob', id
  md5('hist2425:'||linha), observação com a linha; retiradas, aplicações e transferências de fora; DARE com competencia_imposto
  'outro'). Agora o DRE de 2024 e 2025 tem despesas (INSS do pró-labore R$ 500,94/mês até nov/2025). Gerador fora do git:
  /home/claude/historico (contas.json, importar.json, insert3.sql).
  (8) PERGUNTAS NOVAS NA LISTA DA VIVI (financeiro-vivi.js): INSS do pró-labore em 2026, Zoom anual, RD Station vai ser cancelado,
  Contabilizei R$ 809,55 em novembro, a regra das retiradas (data − 20 dias), possíveis receitas sempre no fluxo, receita da margem
  (proposta ou parcelas), apagar o cadastro repetido do Sicoob Empresarial (a resposta 'apagar' apaga, com historico) e a opção 'fixo'
  (15%) no jeito do imposto do DRE (número no texto vira imposto_pct).
  Testes (fora do git): /home/claude/teste-ui (dre.mjs, ticket.mjs no Node com db.json de 18/12; t.py e t7.py no Chrome sem janela:
  fluxo nos 4 períodos, abrir cliente, possíveis, estado clicável, respostas da Vivi).
- UMA CONTA SÓ DO FATURAMENTO (2026-12-19, sem script; reclamação da Juliana com print da Visão da direção: "a Unicred já faturou
  mais de 140 mil este ano, por que o painel está errado?" e "o Sicoob Centro Norte Brasileiro nem está na lista"). CAUSA: cada tela
  somava de um jeito: "Melhores clientes", concentração, ticket e margem do ano (Visão da direção), o faturado do mês, as barras do
  ano, o total por ano e o bloco por CNPJ (Visão geral), a alíquota real e o Fechamento usavam SÓ as linhas dos planos pela data do
  módulo (a Unicred tinha R$ 102 mil das turmas de nov/dez e ficavam de fora as 9 notas de R$ 23.400 de mar/abr; o Centro BR, 20
  notas e R$ 196.872 até 15/07, não tem plano e sumia); os Relatórios contavam também módulos dados ainda sem nota; só o Desempenho
  usava a nota emitida. AGORA: `faturamentoNF` + `dataDaNota` moram em relatorios-financeiros.js (desempenho-regras.js reexporta;
  `baseFaturamento` virou a mesma conta) e os itens levam também nf, plano e uf. financeiro.js carregar() lê notas_fiscais e
  nota_alocacoes (em páginas) e monta `d.fat` (itens), `d.fatPorMes` (`R.faturadoPorMes`), `d.repetidos` e `d.ctxMes`;
  `F.faturadoNoMes(mes, { porMes })` usa as notas (sem as notas, o jeito antigo); `F.rankingClientes({ itens })`. Na Visão da
  direção, "2026 inteiro" = notas + as linhas ainda sem nota do ano; o imposto previsto no caixa de 90 dias = notas do mês + o que
  falta faturar dele. O Fechamento passa a usar a nota emitida (outubro: R$ 184.185,36 em vez dos R$ 182.960,36 da planilha; nenhum
  mês estava fechado em fin_fechamentos). Conferido com os dados de 18/12 (iguais aos do banco em 19/12): 2026 = R$ 1.766.366,97 em
  todas as abas (Relatórios antes 1.794.651,97); Unicred R$ 312.765, Centro BR R$ 196.872, Crefaz R$ 173.920. Regra para tela nova:
  faturamento SEMPRE de `d.fat`/`faturamentoNF`, nunca somando fin_receber. Teste (fora do git): /home/claude/teste-ui/comparar2.mjs
  (antigo × novo por tela) e t8.py.
- HISTÓRICO COMPLETO DO CLIENTE E RANKING DE TODOS (2026-12-19, sem script; pedido da Juliana: "quero poder ver o ranking de todos
  os clientes se eu quiser, não só os 10" e "entrar no cliente e ver todo o histórico dele, com contatos feitos, notas emitidas etc.").
  RANKING: o "Ver todos os N clientes" dos Melhores clientes já tinha vindo da outra conversa do mesmo dia (MELHORES CLIENTES POR
  SEGMENTO… acima); esta acrescentou o período "Desde a primeira nota (2019), só faturamento" (sem o botão Margem: as despesas do
  Financeiro só vêm de 2 anos para trás) e o NOME DE CADA CLIENTE virou link para o histórico. Relatórios › 1. ganhou "Ver todos os N
  clientes" (só nesta visita, `verTodosMaiores`). Os nomes dos Relatórios e do Desempenho também abrem o histórico.
  HISTÓRICO DO CLIENTE (`#/vendas/empresa/<id>/historico`, `telas/cliente-historico.js`, contas puras em
  `public/assets/historico-cliente.js`, só administração; botão "📜 Histórico completo" no alto da ficha do cliente e link no cartão
  Notas fiscais da ficha): usa o `carregar()` do Financeiro, então o faturamento é a MESMA conta (d.fat / faturamentoNF) do ranking.
  No alto: faturado no total (desde o mês da 1ª nota, quantas notas), no ano e no ano anterior, posição no ranking do ano
  (`posicaoNoRanking`), última nota e "contratado e ainda sem nota" (linhas em aberto dos planos, sem os repetidos). Cartões
  "Faturamento ano a ano" e "Vem por aí" (próximo contato combinado, em vermelho se atrasado; próximo encontro; próxima sessão;
  próxima cobrança). Abas: LINHA DO TEMPO (`linhaDoTempo`: notas fiscais, pagamentos recebidos (linhas recebidas, por dia e nota),
  conversas (interações da empresa e das oportunidades, sem sistema/etapa), propostas enviadas ou preparadas, vendas (oportunidade
  aberta que não é de lista, fechada, não fechou com o motivo), encontros das turmas já dados, sessões de mentoria realizadas juntas por
  dia com os nomes, contatos cadastrados; botões por tipo com a contagem, ano, procura (também pelo valor), 50 por vez, por mês),
  NOTAS FISCAIS (a parte de cada nota que é deste cliente, `notasDoCliente`; emitida pela, programa, quem recebeu a nota, situação; e
  "Notas que X recebeu pagando por outros clientes" = nota importada com tomador = X ou linha de plano com pagador = CNPJ/nome de X,
  `notasPorOutros`/`linhasPagasPor`: contam para o cliente atendido), CONTRATOS E COBRANÇAS (`resumoDoPlano`: combinado = soma das
  linhas, "no contrato" quando o valor_total é diferente; com nota, recebido, falta faturar, próxima; as linhas abrem), PROPOSTAS E
  VENDAS, TURMAS E MENTORIAS (encontros feitos de quantos, próximo, nota média dos alunos com 3+ respostas; mentorados e sessões
  feitas) e CONTATOS. "Baixar em Excel": linha do tempo, notas, pagou por outros, contratos e ano a ano. Testes (fora do git):
  /home/claude/teste-ui (hist.mjs regras com db.json; t9.py e t10.py no Chrome sem janela, SheetJS do npm em /tmp/sheetjs).
- RETROSPECTIVA 2026 DENTRO DA PLATAFORMA (2026-12-16, script 93; pedido da Juliana: "todos os mentores, na próxima vez que
  entrarem na plataforma, já recebam suas retrospectivas; a Cintia também, e as sócias também"). As retrospectivas são páginas
  stories feitas FORA do repositório (projeto da conversa "Retrospectiva 2026"; site próprio retrospectiva-mentorei.netlify.app,
  time judforesti, uma pasta `<nome>-<código>` por pessoa, sem indexação). Tabela `retrospectivas` (perfil_id + ano, url, ativo,
  visto_em, vezes, ultima_vez_em; a pessoa lê só a dela, administração tudo) e rpc `retrospectiva_vista(ano)` (security definer).
  Os ENDEREÇOS NÃO VÃO PARA O GIT (repositório público; o código da pasta é o que protege a página): gravados pelo conector
  (13: Carla, Cintia, Cláudia, Viviane, Juliana, Isaac, Vanessa, Juliano, Monica, Paula, Yngrid, Lorena, Luciane; quem não tem
  linha não vê nada). `telas/retrospectiva.js`, chamada pelo app.js depois de cada tela (fora do primeiro acesso e do "ver como"):
  sem visto_em abre SOZINHA uma vez em tela cheia (iframe com `?plataforma=1`) e marca vista; botão fixo "✨ Retrospectiva 2026"
  no canto de baixo à direita (até 01/03/2027) reabre (conta `vezes`). Fechar: o "✕" da própria página (só aparece com
  `?plataforma=1`; avisa por postMessage `{tipo:'retrospectiva-minimizar'}`, a plataforma só aceita da origem do site), Esc, o
  Voltar do celular (a abertura põe um passo no histórico) e, no computador, o "Minimizar ✕" da plataforma no canto (no celular
  some: a página ocupa a tela). Na primeira vez, ao fechar, balão "Quando quiser rever… é só tocar aqui" em cima do botão por 6 s.
  O site da retrospectiva não manda X-Frame-Options (abre no iframe). Para mostrar de novo a alguém: `visto_em = null`.
  Teste (fora do git): /home/claude/teste-retro (plataforma/ com base.js de mentira na porta 8901, site/ na 8902, t.py).

- ROTAS DE VISITA (2026-12-16, script 94 (no banco: migração 93_rotas_de_visita) rodado pelo conector no mesmo dia; pedido da Juliana: "vou começar a prospecção, inclusive
  presencial, de toda a base de cooperativas que ainda não trabalham com a gente: descer no aeroporto de tal cidade, as cooperativas num
  raio e uma rota de 1, 2, 3 dias"; e depois: "sugira as visitas por proximidade, cada visita dura em média 1 hora e meia, facilite
  nossa vida"). Vendas → aba "Rotas de visita" (`#/vendas/rotas[/<rota>]`, `telas/rotas.js`; regras puras em `public/assets/rotas-regras.js`,
  testadas no Node com os dados reais; dados abertos em `public/assets/dados/aeroportos.js` (129 aeroportos com voo regular, OurAirports)
  e `municipios.js` (5.570 cidades com o centro, IBGE via kelvins/municipios-brasileiros)). BANCO (94): `empresas_local` (lat/lng da sede,
  precisao cep|cidade, cep, ibge, situacao_receita; só admin) e `rotas_visita` (nome, ida, partida, termino, opcoes {opcoes, filtros,
  termino, fixas, tirar}, plano (dias e itens enxutos: só id, nome, cidade e ponto), paradas {<empresa>: {status a_marcar|aguardando|
  marcada|recusou|visitada, quando, obs, por, em}}, quem_vai; só admin). ENDEREÇOS: em 16/12 o Claude buscou pelo navegador dela os 514
  CNPJs (minhareceita.org; reserva open.cnpja.com) e o ponto pelo CEP (cep.awesomeapi.com.br, que devolve lat/lng): 513 em empresas_local,
  e endereco/cep/cidade/uf completados SÓ onde estavam vazios (de 81 para 514 empresas com endereço); 11 CNPJs estão BAIXADOS na
  Receita (cooperativas incorporadas) e ficam fora das rotas. Empresa nova sem local: botão "Buscar o endereço de N pelo CNPJ" na aba
  (mesmo caminho, pelo navegador). QUEM ENTRA (`candidatosDe`): Nunca compraram + Clientes inativos (Clientes ativos opcional), só
  cooperativas (opcional), por sistema; fora: "Cliente sem nome", lista 'Cadastro repetido', tirada da lista (perdida sem_perfil sem outra
  aberta) e fechada na Receita; ponto = empresas_local, senão o centro da cidade (nome da cidade com acento pelo IBGE). Nota = a do Meu
  dia (+2 estado com clientes, porte Grande +2/Central +1, e-mail e telefone +0,5) + 2 se já comprou + 1 se a conversa já anda.
  "Onde vale a pena pousar": os 8 aeroportos com mais cooperativas no raio (linha reta), "Planejar daqui". A VIAGEM: aeroporto ou cidade
  (de carro), onde termina (mesmo lugar, outro aeroporto, não precisa voltar), raio, dia da ida (avisa sábado, domingo e feriado), dias
  (1 a 7), saída no 1º dia, hora de estar de volta no último, saída nos outros dias, fim da última visita, duração da visita (PADRÃO 1 h 30,
  decisão dela), visitas por dia (4), almoço (1 h, entre 11h30 e 14h, onde estiver ou no caminho), dormir (na cidade da última visita ou
  sempre na cidade de partida, com "dirigir no máximo até") e "Escolher primeiro" (PADRÃO "As mais perto umas das outras", decisão dela;
  ou com peso para a nota). Opções e filtros em localStorage "mentorei.rotas". PLANEJADOR (`planejar`/`simular`): inserção gulosa
  (valor da visita ÷ (minutos de carro a mais + duração da visita), só onde cabe nos horários) + 2-opt e mudar uma visita de lugar para
  rodar menos estrada; visita começa no quarto de hora seguinte; devolve dias, itens (viagem, visita, almoço), pernoite, km e horas de
  carro, "ficaram de fora" e "não couberam" (as incluídas à mão). TEMPOS: tabela das ruas do OSRM público (router.project-osrm.org,
  uma consulta por rota, até 90 pontos, +10% e +5 min por trecho), senão estimativa (linha reta × 1,3, 45 a 75 km/h) ajustada pela
  tabela; o desenho do caminho de cada dia também vem do OSRM (tracejado reto se não vier). MAPA: Leaflet 1.9.4 do cdnjs com o mapa
  "voyager" da CARTO (dentro de `.rt-mapa-caixa`, z-index 0, para as janelas ficarem por cima). Cada visita: Google Maps e Waze (pelo
  endereço), telefone, "Marcar a visita" (janela com mensagem pronta `mensagemVisita` com a hora falada 9h45, Ligar, WhatsApp para o
  telefone da cooperativa e para contatos com WhatsApp, Copiar; "Como ficou?": marcada = interação 'reuniao' (funil → Reunião marcada)
  + próximo contato da oportunidade no dia e hora da visita (entra no Meu dia e na agenda); esperando ou não deu = anotação; sem
  oportunidade aberta cria "Prospecção presencial" em A prospectar), "Como foi a visita" (janelaRegistrar com 'apresentacao' → status
  visitada) e "Tirar" (refaz). Marcar salva a rota sozinha. "Incluir" (lista de fora ou no mapa) refaz com ela. Rotas salvas no alto
  (situação de cada uma; ✕ apaga só a rota). Excel (Rota, Dias, Ficaram de fora) e Imprimir (página A4 simples). Testes (fora do git):
  /home/claude/teste-rotas (t1/t2/t3/t4.mjs regras; t.py e t5.py telas no Chrome sem janela com supabase-falso, seed.js dos dados reais,
  Leaflet e SheetJS do npm e OSRM de mentira; OSRM=0 testa a estimativa).
  PROCURAR E ESCOLHIDAS (mesmo dia, 2º pedido dela: "pesquisar por cooperativa, cidade e estado; ao escolher, todas as outras por
  proximidade; ver no mapa as escolhidas na rota final; ao escolher uma cidade ou empresa, já saber o aeroporto mais próximo"). Cartão
  "Procurar uma cooperativa, cidade ou estado" (`R.procurar`: estados, cidades (as que têm empresa da lista primeiro) e empresas pelo
  nome, razão social ou cidade, entre TODAS com ponto no mapa, mesmo fora do filtro). Escolher abre o painel `#rt-perto`: cidade ou
  empresa = aeroportos mais perto (`R.aeroportosPerto`: os 3 mais perto + o grande mais perto; porte g/m/p no aeroportos.js; tempo de
  carro pelo OSRM) e as empresas de quem entra até o raio, da mais perto para a mais longe (`R.emVolta`, 20 + "Ver todas"); estado =
  aeroportos do estado com mais empresas e as empresas do estado por cidade. Caixinha em cada uma = ESCOLHIDA (`est.fixas`, a empresa
  procurada já entra marcada; "Marcar as 5 mais perto", "Desmarcar todas", ⭐ no mapa, clicar no ponto do mapa escolhe). "Montar a rota
  com as escolhidas": partida = aeroporto perto do lugar procurado (ou do centro delas; pequeno só se valer 50 km a mais) e "Só as
  escolhidas" (sem completar com outras; `est.soEscolhidas`). Escolhidas sempre entram (fixas); na rota têm selo "⭐ escolhida" e anel
  dourado no pino; a que não coube fica com ⭐ de borda vermelha. Sem rota, o mapa fica dentro do painel da busca. Busca, escolhidas e
  "só as escolhidas" ficam em localStorage (rota nova) e em `rotas_visita.opcoes` (rota salva). "Onde vale a pena pousar" virou lista
  (o botão "Planejar daqui" ficava cortado). Cidade de partida mostra o aeroporto mais perto. Teste: t6.py.

- BASE DO AGRO NA PROSPECÇÃO E BOTÃO "BUSCAR RH" (2026-12-16, sem script novo; pedido da Juliana: "um banco de dados bem completo
  das médias e grandes cooperativas do agro" para prospectar o trabalho especializado em cooperativas do agro, e "o botão Buscar RH
  para todas as empresas que vamos prospectar"). BASE: montada pelo Claude fora do git (pasta /home/claude/agro da sessão, planilha
  "Base cooperativas do agro" no Claude Sheets https://claude.ai/artifact/FNN3oVFBpRkZeMp7CGaqab e doc do projeto
  claude/base-cooperativas-agro.md): Receita Federal (matrizes ativas de natureza 2143 com CNAE de agro, pelo minhareceita.org),
  porte pelas filiais, capital e faturamento público (Forbes Agro100 2026 etc.), contatos garimpados nos sites das cooperativas.
  Tabelas de rascunho no banco (RLS sem políticas, a tela não lê): agro_receita_coops, agro_receita_filiais, agro_receita_progresso,
  agro_contatos e agro_importacao (a passagem da carga). IMPORTADAS 260 (74 Grande, 186 Média) em `empresas` com sistema 'Agro'
  (aparece como grupo "Agro" na Prospecção, ao lado dos sistemas de crédito), tipo cooperativa, segmento 'Cooperativa agropecuária',
  porte 'Grande'/'Média', origem 'Lista de prospecção', CNPJ formatado, razão social, cidade com acento (IBGE), endereço e CEP da
  Receita, telefone (Receita; sem ele, o do site), e-mail geral do site, site (só o que tem a cara da cooperativa; 3 sites duvidosos
  ficaram só nas observações), e nas observações: segmento do agro, faturamento, unidades, fundação, capital, presidente, outros
  e-mails/telefones, LinkedIn, Instagram, Facebook e a razão social. Contatos criados: "Setor de RH" (e-mail do RH achado no site, 7)
  e "Atendimento (WhatsApp do site)" (49, canal geral para pedir o contato do RH). 259 em "A prospectar" sem responsável (aparecem
  para todos no Meu dia; trocar em "Responsáveis por sistema"); a LAR ficou FORA de A prospectar (proposta Lar Next 2027 em
  andamento). empresas_local de todas (ponto pelo CEP, awesomeapi, pelo login dela no navegador). Nome curto ou genérico trocado
  à mão (Lar → Lar Cooperativa Agroindustrial, São Joao → Coasul, Nova → Nova Produtiva, Usina, Cooper, Coop Grande, Santa Clara).
  Pontuação do Meu dia e das Rotas: porte 'Grande' conta +2 como 'Grande (Plena)'. A carga foi por uma Edge Function de uso único
  (carga-agro-plataforma, hoje um stub 410) porque o conector não manda arquivo grande em execute_sql.
  BUSCAR RH: `public/assets/buscar-rh.js` (`nomeParaBusca`, `linkBuscarRh`, `linkEmpresaLinkedin`, `botaoBuscarRh`): link para a
  busca de PESSOAS do LinkedIn com o nome da empresa entre aspas + (RH OR "recursos humanos" OR "gestão de pessoas" OR
  "desenvolvimento humano" OR "treinamento e desenvolvimento"); nome com 4 letras ou menos (Lar, Camp) usa a razão social sem LTDA;
  tira o "(Cidade/UF)" e o "· CNPJ" que a importação põe em nomes repetidos. Nada é guardado. Botões: Prospecção ("🔎 RH" na linha),
  Meu dia, ficha da empresa (alto da página + "LinkedIn da empresa" no cartão Contatos), oportunidade (cartão Dados da empresa) e
  Rotas de visita (cada visita). Quem a pessoa achar entra pelo "+ Contato" ou pelo "📞 Liguei". Sem raspagem automática do LinkedIn
  (proibida pelos termos do LinkedIn).
  ACHAR NO LINKEDIN (24/12/2026, sem script; ela não percebia que "🔎 RH" abria o LinkedIn): o botão se chama "🔎 Achar no LinkedIn" em
  todas as telas e abre a janela `janelaAcharPessoa` (buscar-rh.js; clique ouvido no documento por `data-achar-pessoa`): quem procurar
  (`QUEM_PROCURAR`: RH e treinamento, Diretoria e presidência, Comercial e expansão, Todos; `linkPessoas(e, quem)`, outra aba) e, embaixo,
  "+ Guardar contato" (nome, cargo, link do perfil, quem decide) em `contatos`. O link limpo fica em observacoes ("LinkedIn: …") e a lista
  de contatos mostra "LinkedIn" (`perfilDoContato`). Não repete nome nem perfil na mesma empresa. `usarContatos` (carregar() de vendas.js)
  põe o contato novo na memória da tela. Teste (fora do git): /home/claude/teste-linkedin/t.py.
  PENDENTE (fora da plataforma): 108 médias nunca foram procuradas no Google (o Google bloqueou); site da Aurora; última parte da
  varredura de CNAE secundário da Receita; 364 cooperativas "a conferir" na planilha (não importadas).

- BASE DAS FRANQUEADORAS NA PROSPECÇÃO (2026-12-17, sem script novo; pedido da Juliana: "uma lista de franqueadoras para
  prospectar, empresas que precisam de gerentes prontos e crescem por unidade"; ela revisou a planilha "Base franqueadoras para
  prospecção" no Claude Sheets https://claude.ai/artifact/ADFd4rprbrmfP28wUmD6rZ e pediu: "quero as grandes, médias e pequenas; as
  da Receita que não têm todas as informações vamos deixar de lado por agora"). IMPORTADAS 332 marcas em `empresas` com sistema
  'Franquias' (grupo "Franquias" na Prospecção), tipo 'empresa', segmento 'Rede de franquias' (opção nova em SEGMENTOS de
  cadastro-cliente-regras.js), porte 'Grande' (200 unidades ou mais, ou Selo ABF Mega; 83), 'Média' (50 a 199, ou Selo Máster; 70)
  ou 'Pequena' (179), origem 'Lista de prospecção', nome da marca (não a razão social), CNPJ/razão/endereço/CEP/cidade quando achado
  (169), telefone e e-mail geral do site, site; nas observações: segmento ABF, unidades, selo, ranking, outros telefones e e-mails,
  LinkedIn, Instagram, Facebook, sócios administradores, capital, "CNPJ achado pelo nome na Receita: conferir" ou "CNPJ a conferir".
  Contatos (141): "Setor de RH" (e-mail de RH do site), "Expansão da rede" (e-mail de expansão) e "Atendimento (WhatsApp do site)".
  Todas em "A prospectar" sem responsável, com interação 'sistema' "Entrou na Prospecção · Base de franqueadoras…". empresas_local
  pelo CEP (awesomeapi, pelo navegador dela). Meu dia: a parte 3 virou "Prospecção" (cooperativas e redes de franquia); porte 'Grande'
  conta +2 também para as franquias. Rotas de visita: os chips de sistema mostram todos os sistemas (Franquias incluso) e escolher um
  sistema mostra as empresas dele mesmo com "Só cooperativas" marcado. Fontes: ranking ABF 2025 (Top 50 e Top 20 microfranquias),
  Selo de Excelência ABF 2026, Receita (Minha Receita) e sites das marcas. Rascunho no banco: franq_marcas, franq_receita (10.007
  com CNAE 7740-3/00; 4.141 com "franchising/franquia" na razão social, NÃO importadas por decisão dela), franq_receita_filiais,
  franq_cand, franq_importacao (chave da marca → empresa_id), função franq_chave; Edge Functions temporárias franq-receita,
  franq-garimpo, franq-carga e carga-franq-plataforma (desligar com 410). Doc do projeto: claude/base-franqueadoras.md.

- MENTORES EM ABAS E MINERADOR DE MENTORES (2026-12-17, script 95; pedido da Juliana com print da aba Mentores: "dentro da aba
  mentores vamos incluir esse minerador de mentor; os perfis dos mentores cadastrados, diminuir e expandir, porque a página está
  muito longa; minerar mentor por cidade, especialidade, universidade, estado e gênero"). Gestão → Mentores ganhou as abas
  "Mentores cadastrados" (`#/mentores`) e "Minerador de mentores" (`#/mentores/minerador`, `telas/minerador-mentores.js`;
  `abasMentores`/`ligarAbas` exportadas de mentores.js). CADASTRADOS: cada perfil é um `<details class="mt-perfil">` que começa
  FECHADO (nome, cargo, selos e uma linha-resumo: mentorados, turmas, próxima sessão/aula); clicar abre contato, trilhas e grupo;
  "Abrir todos"/"Fechar todos"; os abertos ficam em memória (`ABERTOS`) ao voltar; a busca procura também em cargo, especialidades,
  formação e setores da trajetória (é como achar a universidade de quem já é mentor). MINERADOR: tabela `mentores_candidatos`
  (só administração pela RLS; tem valor/hora proposto): nome, área (= "especialidade" do filtro), especialidade (texto), organização,
  cidade, uf, universidade, genero (feminino/masculino/outro ou vazio) + genero_fonte, sinal_excelencia, canal, fonte_link,
  linkedin, lattes, email, telefone, site, fonte_contato, nota_excelencia (0–14), nota_fama (0–10), status (a_verificar, a_contatar,
  contatado, interessado, aula_piloto, aprovado, cadastrado, recusou, nao_contatar), contato_em, responsavel_id, valor_hora,
  nota_piloto (1–5), indicado_por, observacoes, `chave` única (nome sem acento|organização; importar de novo não repete). Filtros
  (localStorage "mentorei.minerador"): procurar, especialidade (área), estado, cidade (acompanha o estado), universidade (qualquer /
  uma / sem), gênero (inclui "não informado"), situação, "só perfil ideal" (excelência ≥ 8 e fama ≤ 3); chips "Por estado".
  Cada candidato abre e fecha igual aos perfis; situação muda na hora (Contatado preenche contato_em); Editar, Apagar (confirm),
  "+ Novo candidato", "Importar planilha" (`lerLinhas`: acha as colunas pelo título, inclusive "Cidade/UF" junta; aba "Candidatos")
  e "Baixar (Excel)" do filtrado, com as colunas da planilha da mineração. REGRAS (playbook da mineração, memória do projeto):
  só dado profissional público; GÊNERO só autodeclarado ou público (na carga: feminino só para quem ganhou prêmio exclusivo para
  mulheres, com genero_fonte; o resto vazio); quem pede para sair = nao_contatar. Carga inicial no fim do script 95: os 41 nomes
  da planilha `mineracao-mentores/planilha-candidatos-mentores.xlsx` (arquivos do projeto do Claude), universidade só quando a
  instituição onde atua é universidade/instituto federal. Teste (fora do git): /tmp/web (teste.html com base.js falso, banco em
  window.__DB, SheetJS local pelo import map) + /tmp/t/t.mjs (puppeteer-core com o Chrome).
  BUSCAR NA WEB (17/12, script 96; pedido dela: "precisamos do botão buscar, seguindo todas as regras de pesquisa"): botão
  "🔎 Buscar na web" no minerador → janela (especialidade obrigatória, estado, cidade, universidade, gênero, quantos 5/10/15,
  pedido livre) → linha em `mentores_buscas` (pedido, status processando|pronto|erro, resultado {novos, repetidos, nomes, resumo,
  custo {usd, pesquisas, aberturas}}; só administração) → `/api/minerar-mentores` (background, `netlify/functions/minerar-mentores.mjs`,
  claude-opus-5-5 com web_search/web_fetch 20260318 e a ferramenta própria `entregar_candidatos`; até 13 min; a chave é a
  ANTHROPIC_API_KEY de sempre). O prompt segue o playbook: fontes de excelência (prêmios, eventos técnicos, universidades, Lattes,
  fundações), filtros anti-influenciador, notas de excelência (0–14) e fama (0–10), só dado profissional público com o link da fonte,
  LinkedIn só /in/ público, gênero só autodeclarado/público. O servidor confere: nome com 2+ palavras, fonte obrigatória, sem repetir
  (chave ou nome sem acento), e grava com status a_verificar e `mentores_candidatos.busca_id`. Tela: cartão "Buscas na web" (últimas 5,
  custo real, "Ver os achados desta busca"), selo "🔎 Achado na web", acompanha a cada 8 s. Custo estimado: US$ 1 a 3 por busca.
  Teste (fora do git): /tmp/fm (Anthropic e Supabase de mentira).

- APROVAÇÕES INTERNAS (2026-12-17, script 97 rodado pelo conector no mesmo dia; pedido da Juliana: "com as diretorias divididas, cada uma desenvolve os seus projetos e
  volta para as outras aprovarem; uma aba para subir as aprovações, ticar para quem vai, e a plataforma manda WhatsApp avisando; a pessoa
  aprova, discorda, põe ressalvas ou aceita a reunião"). Desenho no Whiteboard https://claude.ai/artifact/AXmyfjDknFBLDhQHiuJAYy.
  DECISÕES DELA (17/12): três tipos de pedido: VOTAÇÃO (Concordo / Concordo com ressalvas / Discordo / Precisa de reunião; vale a
  UNANIMIDADE de quem foi marcado; ressalva conta como sim; ressalva e discordo exigem texto), PARA CIÊNCIA (a diretora já decidiu,
  ninguém vota, cada um marca "vi"; "toda diretora pode liberar tudo", sem limite de valor) e REUNIÃO (entra na pauta da reunião fixa
  das sócias, que já existe e fica pausada nas festas). Cintia e mentores são marcados ou não em cada pedido e, quando marcados, votam.
  Prazo vencido com alguém sem responder: SÓ essa pessoa recebe a mensagem de "travado esperando a sua resposta" (uma vez; quem pediu
  pode "Cobrar quem falta", no máximo 1 vez a cada 12 h por pessoa). WhatsApp por NÚMERO NOVO só da plataforma (chip novo).
  BANCO (97): `aprovacoes` (titulo, tipo, area, vertente do planejamento 2027, descricao, custo, se_nao, anexos jsonb [{tipo arquivo|link,
  nome, caminho|url}], prazo, situacao aberta|em_reuniao|aprovada|nao_aprovada|retirada|informada, versao, historico jsonb das versões com
  as respostas, reuniao_* (quem pediu reunião, motivo, reuniao_id/reuniao_quando da reunião marcada), decisao/decidido_* (vazio =
  decidido pelas respostas), resultado_avisado_em, atividade_id (tarefa no checklist), criado_por/_nome) e `aprovacao_pessoas` (pk
  pedido+perfil, nome guardado, resposta, comentario, respondido_em, avisado_em/avisado_por, lembrete_em, travado_em, cobrado_em,
  dono_avisado_em). QUEM VÊ (RLS): quem pediu, quem foi marcado e as SÓCIAS (`eh_socia()`); a Cintia só o que a inclui; mentor só o
  dele. Cria: administração. Dono (muda, inclui/tira pessoas, decide) = quem pediu (admin) ou sócia (`aprovacao_dono`). GUARDAS
  (gatilhos): situação, tipo, versão, histórico, decisão e respostas SÓ mudam pelas funções `responder_aprovacao(id, resposta,
  comentario)`, `reenviar_aprovacao(id, mudancas, prazo)` (nova versão: respostas da atual vão para o histórico e zeram; tipo
  reunião volta como votação) e `decidir_aprovacao(id, situacao aprovada|nao_aprovada|retirada|em_reuniao, texto)` (ligam a variável
  `mentorei.aprovacao_regra` só durante a função) ou pelo servidor (`auth.role() = 'service_role'`); `aprovacao_recalcular` (unanimidade:
  todas responderam sem discordo = aprovada; com discordo = nao_aprovada; senão aberta; decisão à mão não é refeita) roda depois de
  responder e de incluir/tirar pessoa. Só pessoa ativa da equipe pode ser marcada. Pasta privada `aprovacoes` (`<pedido>/<arquivo>`,
  20 MB). `configuracoes.aprovacoes.proxima_reuniao` (data da reunião fixa; vazio = pausada). Testado num Postgres de verdade (PGlite,
  com auth/storage de mentira): /home/claude/teste-aprov/sql.mjs, fora do git.
  TELA (`telas/aprovacoes.js`, regras puras em `public/assets/aprovacoes-regras.js`, menu Gestão › "Aprovações" para a administração e
  para mentor que já foi marcado em algum pedido; número vermelho no item = pedidos esperando a pessoa, `menu.contador` + evento
  `mentorei:aprovacoes`, a cada 5 min): abas Esperando você / Em andamento / Pauta da reunião (data da próxima reunião editável) /
  Livro de decisões (busca, situação, área, ano); `#/aprovacoes/nova` (tipo em 3 cartões, título, o que é e por quê, quanto custa, se
  não aprovar, área (AREAS = as diretorias), vertente do planejamento 2027, anexos (arquivo ou link), quem recebe em 3 grupos (Sócias,
  Coordenação, Mentores; as outras sócias já vêm marcadas; `socia` vem de /api/reuniao equipe), prazo (padrão 2 dias úteis às 18h,
  `prazoPadrao`, pula feriados)); `#/aprovacoes/<id>` (pedido, respostas com quando cada um foi avisado, "Qual é a sua resposta?",
  e para o dono: Incluir pessoa, Ajustar e reenviar (`#/aprovacoes/<id>/editar`, pede "o que mudou"), Levar para a reunião, Registrar a
  decisão (aprovado / não aprovado / voltar para votação), Marcar reunião agora (`abrirFormReuniao` ganhou `participantes` e `pauta`;
  guarda reuniao_id/quando), Criar tarefa no checklist (atividade no grupo "Aprovações", e-mail pelo /api/atividade), Retirar,
  Apagar (só retirado ou versão 1 sem respostas), versões anteriores). Cartão "Por onde chegam os seus avisos": caixinha "Quero
  receber os avisos de aprovação no meu WhatsApp" grava `perfis.autorizacoes.avisos_whatsapp` (+ `_em`): é a AUTORIZAÇÃO que a Meta
  exige; sem ela o aviso vai por e-mail. Testes (fora do git): /home/claude/teste-aprov (regras.mjs, servidor.mjs com Supabase/Brevo/
  Meta de mentira, funcao.mjs, tela.py no Chrome sem janela com web/teste/supabase-falso.js).
  AVISOS (`netlify/lib/aprovacoes.mjs`, `/api/aprovacao` acoes avisar|cobrar|situacao|testar, `aprovacoes-lembrete` de hora em hora no
  minuto 17): cada aviso sai por UM caminho: WhatsApp (ligado + pessoa autorizou + tem número) senão e-mail (termo aceito + e-mail real);
  marca o que mandou e nunca repete. Depois de cada ação a tela chama `avisar`: pedido novo/nova versão para quem não foi avisado
  (quem pediu não recebe), "pediu reunião" para todos menos quem pediu reunião, resultado para todos menos quem fez a ação, e o
  "Discordo" para quem pediu na hora. De hora em hora: o que ficou sem aviso há mais de 10 min (até 3 dias) e, das 8h às 20h de
  Brasília, lembrete 1 dia antes do prazo (não se avisou há menos de 12 h) e "travado" quando o prazo passa, só para quem falta.
  O botão do WhatsApp abre `public/aprovacao.html?p=<id>` → `app.html#/aprovacoes/<id>`; sem login, o app.js manda para
  `/?volta=/app.html#/...` (vale para qualquer link direto de tela) e volta depois de entrar.
  WHATSAPP OFICIAL (`netlify/lib/whatsapp.mjs`): DESLIGADO até existirem na Netlify `WHATSAPP_TOKEN` (token permanente de um usuário do
  sistema da conta de empresa da Meta, com whatsapp_business_messaging) e `WHATSAPP_NUMERO_ID` (ID do número no WhatsApp Manager);
  `WHATSAPP_API_VERSAO` opcional (padrão v26.0). Só modelos aprovados, categoria Utilidade, idioma pt_BR, com botão de link dinâmico
  "https://plataforma.mentorei.com.br/aprovacao.html?p={{1}}": aprovacao_nova (nome, pedido, quem pediu, prazo), aprovacao_ciencia
  (nome, quem pediu, pedido), aprovacao_lembrete (nome, pedido, prazo), aprovacao_travada (nome, pedido) e aprovacao_novidade (nome,
  pedido, novidade); textos exatos em `MODELOS_WHATSAPP` (lib/aprovacoes.mjs). Custo (tabela da Meta de out/2026): utilidade no Brasil
  a partir de R$ 0,035 por mensagem entregue. O número novo (chip pré-pago) NÃO pode ter WhatsApp instalado; recebe o código por SMS
  ou ligação uma vez; depois guardar o chip e recarregar de vez em quando. Precisa de conta de empresa da Meta verificada (um dos 2
  CNPJs), nome de exibição "Mentorei" e cartão para pagar. Testar: Aprovações → "Mandar uma mensagem de teste para mim" (só admin).

- COMERCIAL: PAINEL DO CONSULTOR E CONVERSAS (2026-12-18, script 101 rodado pelo conector no mesmo dia; pedido da Juliana depois de
  conhecer o Startalk: "quero essas mesmas funcionalidades na nossa plataforma" e "um painel do consultor de venda, sem poluir o módulo de
  Vendas, mas conectado com todo o resto"). Prévia aprovada: https://claude.ai/artifact/NQ5VdQWz1asR5Dbza4NoWS. DECISÕES DELA: grupo
  NOVO no menu "Comercial" (depois de Negócio, só administração); o Meu dia fica nos dois lugares (resumo no Painel e a aba Vendas ›
  Meu dia continua); conversa nova vai para o DONO DO CLIENTE (sem dono: qualquer um pega); fazer Painel e Conversas juntos (as Conversas
  só recebem mensagens depois do chip novo e da conta da Meta).
  PAINEL DO CONSULTOR (`#/comercial`, `telas/comercial.js`): "Lista de" (a pessoa, padrão quem entrou, ou a equipe); 4 números
  (conversas esperando resposta e há quanto tempo a mais antiga; retornos vencidos ou de hoje; em aberto no funil; % da meta do mês de
  vendas_metas_pessoa com a comissão); Responder agora (até 6 conversas esperando, selo do canal, "sem cliente ligado", "sem dono");
  Sua lista do dia (as mesmas contas do Meu dia: retornos, inativos e prospecção x de meta → `#/vendas/hoje`); Hoje na agenda
  (reuniões do dia por `vezesDaReuniao` + próximo contato de hoje); Seu funil por etapa com valores; Quentes agora (etapa "Contato novo"
  ou "Engajou no funil" dos últimos 21 dias sem conversa de gente); Atalhos (reunião, proposta PDF, Prospecção, Rotas, Canais);
  "+ Nova oportunidade" (`formOportunidade`, exportada de vendas.js).
  CONVERSAS (`#/conversas[/<id>]`, `telas/conversas.js`, regras puras em `public/assets/conversas-regras.js`, testadas no Node): uma
  caixa só para WhatsApp (API oficial), Instagram Direct e Messenger. Lista com busca e chips Minhas / Sem dono / Esperando resposta /
  Todas / Concluídas; número no item do menu = esperando resposta minhas ou sem dono (a cada 60 s e no evento 'mentorei:conversas').
  Conversa: "Quem atende" (grava e deixa mensagem de sistema), Concluir/Reabrir, faixa da janela de 24 horas, faixa "Veio por um
  anúncio", mensagens com foto, áudio (velocidade e TRANSCRIÇÃO), vídeo, documento, ✓/✓✓/lida/erro; escrever (Enter manda), "Modelos
  prontos" (modelos_mensagem do WhatsApp com {contato} {empresa} {responsavel}), "Anexar arquivo" (limites da Meta; pasta privada
  `conversas/<conversa>/saida/`), "Nota interna" (só a equipe vê) e, fora das 24 horas, "Mandar um modelo aprovado" (modelos aprovados
  na Meta, lidos por WHATSAPP_CONTA_ID). Ficha à direita: contato, empresa (situação), oportunidade com a etapa, "Criar oportunidade",
  "Ligar a um cliente"/"Trocar o cliente" (procura a empresa ou cria uma nova, cria o contato com o WhatsApp, dono por `escolherDono`,
  oportunidade em "Contato novo" se não houver aberta), "Marcar reunião com Meet" (deixa a mensagem com o link pronta), "Gerar proposta
  com a IA" e o histórico. Atualiza a cada 7 s. LIGAÇÃO AO CADASTRO: número igual (DDD + 8 últimos dígitos) a `contatos.whatsapp`
  (prefere contato ativo com empresa); oportunidade = a aberta mais adiantada; DONO = responsável dela → de outra aberta → da última
  com responsável → responsável do sistema na Prospecção (configuracoes.prospeccao.responsaveis) → sem dono. Quem responde uma conversa
  sem dono vira o dono. Cada dia de conversa vira UMA interação no histórico (tipo 'whatsapp' ou 'mensagem' = Instagram/Messenger, novo
  no 101; anda o funil para Primeiro contato como ligação e e-mail) na oportunidade ou na empresa.
  BANCO (101): `canais_mensagem` (tipo whatsapp|instagram|messenger, externo_id = phone_number_id / id do Instagram / id da página),
  `conversas` (canal + externo único; contato, empresa, oportunidade, responsavel, situacao aberta|concluida, esperando, nao_lidas,
  ultima_*, cliente_em = começo da janela de 24 h, origem jsonb do anúncio, registrado_em = dia do último registro no histórico) e
  `mensagens` (entrada|saida|nota|sistema, tipo, texto, midia jsonb {caminho, mime, media_id/url, falhou}, transcricao, externo_id único,
  status, erro, por). Só administração (RLS). Pasta privada `conversas` (50 MB).
  SERVIDOR: `/api/meta-webhook` (`netlify/functions/meta-webhook.mjs`, GET = verificação da Meta com o token
  HMAC(SUPABASE_SECRET_KEY,'meta-webhook') de 32 letras; POST confere a assinatura X-Hub-Signature-256 com META_APP_SECRET e, SEM o
  segredo, responde 200 sem guardar nada e anota em configuracoes.conversas_estado); número do WhatsApp que manda a 1ª mensagem vira
  canal sozinho; o Instagram vira canal pelas páginas guardadas. `conversas-fundo` (background) baixa as mídias para a pasta (até 200
  por vez), transcreve áudio (OPENAI_API_KEY, gpt-4o-mini-transcribe; sem a chave, sem transcrição) e completa nomes do Instagram/
  Messenger. `/api/conversa` (só admin; `netlify/lib/conversas.mjs`): situacao, enviar (confere a janela; arquivo só da pasta da própria
  conversa), modelo, modelos, lida (zera e manda o "lido" ao WhatsApp), paginas e ligar_pagina (guarda o token de cada página em
  `integracoes` 'meta_paginas' e assina messages, message_echoes, messaging_referrals, messaging_postbacks), numero, assinar
  (subscribed_apps da conta do WhatsApp) e processar (baixa de novo as mídias que falharam nos últimos 7 dias). Tela Canais e como ligar
  (`#/conversas/canais`): situação das chaves, URL e token para colar na Meta, canais (renomear, desligar) e passo a passo.
  VARIÁVEIS NA NETLIFY: WHATSAPP_TOKEN (o mesmo token permanente das Aprovações; precisa também de whatsapp_business_management,
  pages_messaging, instagram_manage_messages e pages_manage_metadata), META_APP_SECRET, WHATSAPP_CONTA_ID (ID da conta do WhatsApp
  Business, para modelos e avisos), META_TOKEN (opcional, se o token das páginas for outro) e OPENAI_API_KEY (opcional, transcrição).
  Custos (Meta, 2026): resposta dentro de 24 h tem 1.000 grátis por mês em cada número, depois ~R$ 0,035; modelo de marketing ~R$ 0,32;
  conversa de anúncio "clique para o WhatsApp" grátis por 7 dias. GRUPOS de WhatsApp: a API só cria grupos pequenos (até 8 pessoas) e não
  lê os grupos que já existem: ficou de fora. Testes (fora do git): /home/claude/teste-conversas (regras.mjs; servidor.mjs com Supabase,
  Meta e pasta de mentira; tela.py no Chrome sem janela com web/teste/supabase-falso.js e seed.js).
  VENDAS DENTRO DE COMERCIAL (18/12, pedido dela: "já que temos uma aba Comercial, vamos colocar Vendas embaixo dela"): o menu ficou
  Comercial = Painel do consultor, Conversas, Vendas (as telas e rotas de Vendas não mudaram) e Negócio = Relatórios, Cadastro dos
  clientes, Financeiro, Equipe. Comercial vem antes de Negócio. O caminho "Grupo › Página" sai sozinho do GRUPOS de app.js.
  NEGÓCIO VIROU OPERAÇÕES (18/12, pedido dela, com print dos itens): o grupo `negocio` passou a se chamar "Operações" (id
  `operacoes`) e recebeu de Gestão: Convites, Contrato dos mentores, Checklist, Aprovações, Emitir certificados e Importar
  planilha (depois de Relatórios, Cadastro dos clientes, Financeiro, Equipe; permissões iguais, então o mentor vê Operações com
  Checklist e, se marcado num pedido, Aprovações). "Meu perfil" saiu do fim de Gestão e é o PRIMEIRO item de Mentoria. Gestão
  ficou: Painel, Mentores, Planejamento 2027, Aulas ao vivo, Avaliações. Menu agora: Mentoria, Gestão, Comercial, Operações, RH.
  PAINÉIS ARRUMADOS POR CADA PESSOA (18/12, script 102 rodado pelo conector no mesmo dia; pedido dela: "o painel tem que ser
  customizável; cada pessoa escolhe as coisas que coloca no seu painel, tanto no painel de vendas quanto no das sócias"). Botão
  "✎ Arrumar meu painel" no Painel do consultor (`#/comercial`) e em Gestão › Painel (`#/painel`, telas/admin.js): janela com cada
  número e bloco (caixinha para mostrar, setas ↑ ↓ para a ordem e, no consultor, "→ Coluna estreita"/"← Coluna larga"), "Voltar ao
  jeito padrão" (o padrão é o painel de antes) e "Salvar o meu painel" (não deixa salvar tudo desmarcado). Peças em
  `public/assets/paineis.js` (montarArranjo, visiveis, mostra, mover, trocarLista, marcar: puras, testadas no Node; lerArranjo,
  salvarArranjo, janelaArrumar). CATÁLOGO = { listas, blocos } (`CATALOGO_CONSULTOR` em comercial.js: listas numeros, larga, estreita;
  `CATALOGO_SOCIAS` em admin.js: listas numeros, blocos); ARRANJO = { listas: { <lista>: [{ id, ver }] } } em `paineis_pessoa`
  (perfil_id + painel 'consultor'|'socias', arranjo jsonb; RLS: cada um só o seu) e, sem a tabela, em localStorage
  "mentorei.painel.<painel>.<perfil>". Bloco novo no catálogo entra sozinho no fim da lista dele com o `ver` padrão (por isso bloco
  NOVO e opcional nasce com `ver: false`); id que saiu do catálogo é ignorado. Consultor: números conversas, retornos, em aberto, meta
  (padrão) + fechado no mês, propostas esperando resposta, quentes (desligados); blocos Responder agora, Sua lista do dia, Hoje na
  agenda, Funil, Quentes, Atalhos (padrão) + Retornos para fazer (lista com nomes), Propostas esperando resposta (as mais paradas
  primeiro, dias sem conversa pela ultima_interacao_em) e Fechados no mês (desligados). Números em uma linha até 5 e duas linhas
  equilibradas acima disso (`linhasDeNumeros`, CSS `--n`). Sócias: os 8 números (linhas de até 4, equilibradas: `linhasDeQuatro`) e os
  blocos Avisos da agenda, Vendas, Google Agenda, Cópias de segurança, Para hoje e pendências, Checklist da equipe, Mentoria em grupo,
  Mentores, Empresas e programas; bloco escondido nem carrega; o filtro de empresa e programa só aparece com números, Mentoria em grupo
  ou Empresas na tela; o painel é desenhado numa caixa nova a cada vez (os cliques não se repetem). O arranjo é de quem ENTROU, não
  da pessoa escolhida em "Lista de". Testes (fora do git): /home/claude/teste-paineis (regras.mjs; t.py no Chrome sem janela).
  PASSAR CLIENTE PARA OUTRA PESSOA DO TIME (18/12/2026, script 103 rodado pelo conector no mesmo dia e testado no banco num bloco
  desfeito no fim; pedido dela: "quero poder assinalar um contato comercial meu para outra pessoa do time; aí entra direto na agenda
  da outra pessoa também e só sai da minha quando a outra pessoa aceita o cliente na carteira; quero isso para todos do time").
  BANCO: tabela `repasses` (lote = o mesmo pedido, oportunidade_id, empresa_id, de_id = responsável na hora, para_id, pedido_por,
  recado, situacao pendente|aceito|recusado|cancelado, resposta, respondido_em/por, avisado_em = e-mail, visto_em = quem pediu viu a
  resposta; um pendente por oportunidade; RLS: admin só LÊ) e `oportunidades.repasse_para` (quem vai receber, enquanto pendente).
  Tudo muda só pelas funções (security definer, conferem eh_admin): `pedir_repasse(oportunidades[], para, recado, cliente_inteiro)`
  (para = perfil ativo da administração, `pode_receber_clientes`; nunca para si mesma; cliente inteiro = as outras abertas do mesmo
  cliente com o mesmo responsável vão junto; já com a pessoa ou já pendente fica de fora), `responder_repasse(ids, aceitar,
  resposta)` (SÓ quem recebe: aceitou = responsável vira ela, proximo_contato_por vira ela se era de quem passou ou vazio, as
  conversas abertas do WhatsApp/Instagram do cliente que eram de quem passou vão junto; não aceitou = continua com quem estava),
  `cancelar_repasse(ids)` (quem pediu ou quem tinha) e `repasse_visto(ids)`. Cada passo vira interação "sistema" no histórico.
  ENQUANTO PENDENTE aparece para as DUAS pessoas: Meu dia (montarDia: minha/daLista aceitam repasse_para), Painel do consultor
  ("Hoje na agenda"), agenda da plataforma (montarEventos: o contato de venda vai para proximo_contato_por + repasse_para; nada vai
  para o Google), filtro de responsável do Pipeline e da Prospecção. TELAS (`public/assets/repasses.js`): `janelaPassar` (para quem,
  com quantos clientes em conversa cada uma tem, recado, "passar o cliente inteiro", "avisar por e-mail"), botão "🔁 Passar para
  outra pessoa" na oportunidade (o alto mostra "na carteira de X"), "🔁 Passar" em cada item do Meu dia e caixinhas na Prospecção;
  `blocoRepasses` no Meu dia (passados para você com "✓ Aceitar na minha carteira"/"Aceitar todos"/"Não aceitar" com motivo,
  respostas com "Entendi", "Esperando aceitar" com "Desistir") e, só os passados para você, no alto do Painel do consultor (fora do
  "Arrumar meu painel": aparece sempre que houver); faixa na oportunidade; selos "🔁 passado para você"/"🔁 esperando X aceitar"
  nas listas e no cartão do Pipeline; número no item Vendas do menu (pendentes para quem entrou; evento 'mentorei:repasses').
  E-MAIL: `/api/repasse` acao 'avisar' {lote} (só quem pediu; um e-mail por pedido para quem recebe, com os clientes, o recado e o
  botão para o Meu dia; marca avisado_em). Quem pode receber hoje: as 4 da administração; o consultor de vendas entra quando tiver
  login (mudar `pode_receber_clientes` e `podeReceber` em repasses.js se ele tiver papel próprio).
  Testes (fora do git): /home/claude/teste-prosp (regras.mjs e agenda.mjs no Node com dados.json do banco; fn.mjs a função com
  Supabase e Brevo de mentira; t.py, t2.py, t3.py e t4.py telas no Chrome sem janela com web/teste/supabase-falso.js, que imita
  as funções do script 103 em JavaScript; sync.sh copia public/ trocando o base.js).

- ESTUDO DE NOVOS INVESTIMENTOS (2026-12-18, script 104; pedido da Juliana: "dentro da gestão, uma aba de estudo de novos
  investimentos conectada com todas as informações do financeiro, para simular o impacto de um curso, uma formação ou uma contratação
  nova nos nossos custos ao longo dos meses ou anos; da maneira mais inteligente, verificando exatamente todos os números, e de muito
  fácil usabilidade"). Gestão › "Estudo de investimentos" (`#/investimentos`, só administração; ícone calculator no menu.js).
  `telas/investimentos.js` + contas puras em `public/assets/investimentos-regras.js` (testadas no Node com os dados reais de 18/12:
  /home/claude/teste-invest, fora do git: regras.mjs, inv.mjs; telas no Chrome sem janela com web/assets/teste/supabase-falso.js e
  db.json, t.py/t3.py/t4.py; sync.sh copia public/ trocando o createClient do base.js). Tabela `investimentos_estudos` (titulo, tipo,
  situacao estudo|aprovacao|aprovado|descartado, area, dados jsonb {porque, horizonte 12|24|36|60, inicio 'AAAA-MM', horas, base
  (só o que a pessoa mudou), itens}, aprovacao_id, criado/atualizado por (gatilho de carimbo); RLS eh_admin()). Sem o 104 a tela avisa.
  BASE (tudo do Financeiro; `financeiro.js` passou a exportar `carregar`): faturamento = notas emitidas (`D.faturamentoNF`, como o
  Desempenho); "ritmo de hoje" = faturado nos últimos 12 meses até hoje × o PESO de cada mês (média da parte do ano que cai em cada mês
  nos 3 últimos anos completos; em dezembro o ano atual já conta) e nunca menos que o contratado do mês (`R.previsao`: planos + vendas
  fechadas sem plano); "crescendo X% ao ano" (o 1º ano já cresce); "só o contratado". Imposto da base = alíquota efetiva das guias de 12
  meses (`D.aliquotaEfetiva`; se a DRE estiver no jeito 'fixo', o % dela). Custo de entrega % = (mentores parceiros + custos diretos) ÷
  faturado da DRE dos 12 meses fechados (`D.dre` com os mesmos parâmetros do Desempenho). Despesas da empresa = média dos 6 meses
  fechados da DRE (empresa + parcelamento + INSS), nunca menos que as contas fixas (`F.ehCustoFixo`). Ticket médio = o de Relatórios
  (`R.ticketMedio` por venda, 12 meses). Reserva = `F.saldoReserva` (fundo de reserva; a conta corrente NÃO entra: já tem destino).
  Imposto sobre VENDA NOVA = alíquota NOMINAL da faixa do Simples Anexo III (CNAE 8599-6/04, sem fator R) pelo faturamento de 12 meses
  da FSK (`I.ANEXO_III`, `faixaDoSimples`): cada real a mais paga a nominal (16% na faixa 4), não a média (~13,5%); mostra quanto falta
  para a faixa seguinte (21%). Cada estudo pode mudar qualquer número da base ("Mudar algum número da base", `dados.base`).
  ITENS (`valorDoItem`): custo = clt (salário + 13º 1/12 + férias 1/12×4/3 + FGTS 8% sobre os três + reserva da multa 40% do FGTS
  opcional + VR + VT acima de 6% do salário + saúde + outros; SEM INSS patronal: no Anexo III a CPP está no DAS; `custoClt`, conferido:
  4.500 + VR 600 + VT 300 = R$ 6.607), pj, mensal (com gasto de entrada à parte), anual (anos), unico (parcelas, centavos na última);
  retorno = receita (por mês, rampa até o valor cheio, comissão %, paga o imposto da venda nova e o custo de entrega, ambos mudáveis no
  item), venda (uma vez ou parcelada) e economia (entra inteira). Reajuste % ao ano no aniversário do início (padrão 5,3% em CLT e PJ =
  IPCA esperado para 2027 no Focus de 07/12/2026). Modelos: CLT, PJ, curso ou formação, ferramenta, marketing, novo produto, compra,
  em branco e "uma função do Planejamento 2027" (PESSOAS do conteúdo + salários de finpremissas/pessoas, `itemDaFuncao`).
  SIMULAÇÃO (`simular`, por competência): sobra = faturamento − imposto − entrega − despesas da empresa (= resultado operacional);
  efeito = retorno líquido − custo. Só para as SÓCIAS (como a DRE: a Cintia vê até a sobra): − pró-labore = líquido; mês positivo:
  10% vai para a reserva e 90% para a distribuição (participação de Ajustes); mês negativo: a reserva cobre. Colchão = 3 meses (mudável)
  das contas fixas de hoje + as recorrentes do investimento. VEREDITO: sócias pela reserva (acaba = vermelho "Não cabe como está";
  abaixo do colchão em meses novos = amarelo "Cabe, mas aperta"; senão "Cabe com folga"); Cintia pela sobra. `melhorInicio` testa
  começar 1 a 6 meses depois e sugere com botão (jan e fev são fracos). Resumo: custo por mês (1º ano) e de uma vez, 1º ano, período,
  payback e o pior momento, venda nova para empatar por mês e no período + quantas vendas pelo ticket, sobra média sem × com, ponto de
  equilíbrio, horas das sócias liberadas × hora da sócia (não entra no caixa), e (sócias) a diferença média por mês de cada uma e o
  menor valor da reserva. Gráficos: reserva (sócias) ou sobra (Cintia) sem × com + colchão tracejado, e o acumulado do investimento
  (azul #2a78d6 × laranja #eb6834, validados; dica com a linha que segue o mouse ou as setas). Mês a mês por ano, "De onde vem cada
  número" (memória de cálculo com a DRE dos 12 meses) e Excel (mês a mês, resumo, itens). Lista: filtro, "Ver juntos" (vários estudos
  somados, `#/investimentos/juntos/<id>,<id>`, com a base sem as mudanças de cada um). "Levar para aprovação": salva o rascunho em
  sessionStorage 'mentorei.aprovacaoRascunho' {titulo, descricao, custo, area, anexos [link do estudo], origem {tipo:'investimento', id}}
  e abre `#/aprovacoes/nova` já preenchido (aprovacoes.js); ao criar, o estudo ganha aprovacao_id e situação "Na aprovação"; pedido
  aprovado → o estudo vira "Aprovado" ao abrir a lista. O texto do pedido NÃO leva pró-labore nem a parte de cada sócia (o pedido pode
  ir para a Cintia ou um mentor). Duplicar (para comparar versões) e apagar.
  TELA SIMPLES (mesmo dia, pedido dela ao ver a 1ª versão: "o mais simples possível, mesmo que você tenha que deixar ocultada grande
  parte dos cálculos, mas completo para trazer segurança na resposta"). NA FRENTE: lista = 6 modelos (CLT, PJ, curso, ferramenta,
  marketing, outro) + função do Planejamento, e a tabela Estudo | Quanto custa | Como fica ("Falta o valor" sem nenhum valor);
  descartados escondidos ("Mostrar os descartados"), "Somar dois ou mais estudos" (janela com caixinhas) e "De onde vêm os números"
  (janela com os números de hoje + a memória). Estudo = cartão "Quanto custa" com o ESSENCIAL de cada custo (CLT: salário, BENEFÍCIOS
  num campo só (`it.beneficios`; os estudos antigos com vr/vt/saude/outros continuam valendo e aparecem em "Mais opções"), começa em;
  PJ/mensal/anual: valor e começa em; único: valor, vezes, mês) e "Mais opções" fechado (entrada, prazo, reajuste, multa do FGTS, a conta
  de um mês da CLT, comissão, rampa, imposto e entrega da venda); embaixo de cada custo, uma linha ("Custo real para a Mentorei: R$ 6.607
  por mês (1,5 vez o salário…)"). Fechados: "O que ele traz de volta" (abre sozinho se tiver retorno), "Por que fazer", "Ajustar a
  previsão" (jeito do faturamento + trocar números da base). O que estava aberto continua aberto ao redesenhar (`data-abre`). Situação,
  área, cópia, Excel e apagar no menu "Mais" do alto. RESPOSTA ao lado: veredito + texto, dica de começar depois com botão, 3 números
  (por mês, de uma vez, no 1º ano), uma frase do "se paga" (ou quanto precisa vender por mês e quantas vendas pelo ticket), a parte de
  cada sócia numa linha (ou "não muda: o custo sai do fundo de reserva") e "✓ Simulação de [1/2/3/5 anos] a partir de …, com os números
  reais do Financeiro · Ver a conta completa". "Ver a conta completa" (fechado, desenhado só ao abrir): números completos, gráficos, mês a
  mês e de onde vem cada número. JANELA DA SIMULAÇÃO (mudou neste dia): começa SEMPRE no mês que vem e vai até o fim do período contado do
  1º custo ou retorno (`simularEstudo`: `desde` = `I.inicioDosItens`); o resumo (1º ano, médias, payback, partes, meses no vermelho,
  menor reserva) conta só a partir de `desde` (`simular({ desde })`), mas o fundo de reserva chega ao começo do investimento com os meses
  de antes (começar em março já desconta janeiro e fevereiro fracos). `melhorInicio({ montar })` confere a sugestão com a janela que vai
  aparecer depois do clique (testado: a sugestão bate com o resultado). Textos do veredito falam "fundo de reserva" e "colchão de
  segurança (3 meses de contas fixas)". Testes (fora do git): regras.mjs, inv3.mjs, t.py ju|cintia, t2.py, t3.py, t4.py, t5.py.

- MELHORES CLIENTES POR SEGMENTO, ESTADO, SISTEMA E CARTEIRA (2026-12-19, script 106 rodado pelo conector no mesmo dia). Pedido da
  Juliana depois de conferir a planilha "Controle de NF e recebimentos" (aba Faturamento 2026): o ranking "Melhores clientes" da Visão
  geral mostrava a Unicred com R$ 102 mil (só nov e dez) e deixava de fora o Sicoob Centro BR, porque `F.rankingClientes` lia SÓ as
  linhas de Turmas e mentorias (fin_receber), que existem só para o que estava em andamento na carga de 30/10. Ela: "quero ver meus
  melhores clientes por margem, por segmento, por estado, por carteira" e "não quero cometer os mesmos erros da planilha na
  plataforma" (a planilha tinha 2 valores digitados como TEXTO, maio R$ 17.424 e novembro R$ 10.273, que a soma ignorava e que
  ficaram fora da distribuição das sócias: o extrato confirmou que nenhum mês depois compensou).
  DECISÃO: a plataforma NÃO copia a planilha; bate com as NOTAS FISCAIS e o EXTRATO, e a planilha só serve de conferência (o que não
  bate vira pendência na Conferir da Cintia). A base única (`d.fat`, `d.ctxMes`) é a de "UMA CONTA SÓ DO FATURAMENTO" acima, feita
  na mesma manhã por outra conversa; esta só acrescentou os filtros, a carteira e os dados abaixo.
  MELHORES CLIENTES (`public/assets/ranking-clientes.js`, testado no Node com os dados reais em /home/claude/teste-ranking, fora do
  git): `porCliente` (faturado = `d.fat.itens` no período até hoje; previsto = linhas em aberto sem nota no período, só em "ano
  inteiro com o previsto"; custos = despesas ligadas ao cliente sem impostos nem pessoais; margem = total − custos − imposto),
  `grupoDo`/`agrupar` (segmento, estado = uf, sistema, carteira; vazios = "Sem segmento/estado/sistema/carteira"), `filtrar`,
  `opcoesDoFiltro`, `ordenar`. Tela (financeiro-painel.js): Faturamento/Margem, Período (este ano, 12 meses, ano inteiro com o
  previsto, ano passado), "Ver por" (cliente, segmento, estado, sistema, carteira), caixas Segmento/Estado/Sistema/Carteira (só com 2+
  opções), faixa "Filtro ligado" com o total e Limpar, clicar num grupo abre os clientes dele, "Ver todos os N clientes", escolhas em
  localStorage "mentorei.melhoresClientes". Concentração nos 3 maiores e faturado por cliente usam a mesma base. Em 19/12 (este ano):
  Unicred 312.765, Centro BR 196.872, Crefaz 173.920, Sicredi Expansão 125.000, QS Jovem 118.400, Isidorus 114.394, Cooprem 109.408,
  Sicoob Confederação (CCS) 108.570; total 1,766 mi (faltam as notas de out a dez, ainda não importadas).
  CARTEIRA (script 106): `empresas.carteira_id` (perfil da administração; vazio = sem carteira). Escolher: Melhores clientes → "👥
  Escolher a carteira dos clientes" (`janelaCarteiras`: quem já faturou desde 2019, do maior dos 12 meses; "Só os sem carteira",
  "Pôr os sem carteira em…", salva só os mudados) ou a ficha da empresa em Vendas ("Segmento" e "Carteira de", só admin nas opções).
  `responder_repasse` (103) agora também passa a carteira para quem ACEITOU o cliente (se estava vazia ou era de quem passou/pediu).
  Em 19/12 todos os clientes estavam sem carteira (ela vai escolher).
  DADOS ACERTADOS em 19/12 (com o "pode criar" dela): CCS juntada na Sicoob Confederação (mesmo cliente; as notas saem para o CNPJ
  04.891.850/0001-88): turma, plano, linha, 9 despesas, 13 alocações, oportunidade, 4 conversas e 12 avaliações passaram para
  "Sicoob Confederação (CCS)" (41f8bacc…); o cadastro vazio virou "CCS (cadastro repetido: o certo é Sicoob Confederação (CCS))"
  (apagar só com o sim dela; `historico` acao 'cadastro_juntado' com o que foi movido). "Sicoob · Programa QS Jovem" ganhou UF BA e
  sistema Sicoob (estavam vazios). FINANCEIRO → CONFERIR DA CINTIA (pedido dela: "coloque as pendências na lista da Cintia"; antes
  iam para a Vivi): 8 perguntas em fin_planos.conferir (Cresol Conexão módulos 11 e 12 de R$ 24.000 cancelados aqui e cobrados na
  planilha + agosto com 2 módulos e 1 nota; Vale Europeu 8.400 × 8.450; Marcia permuta × pagamento sem nota e parcela 4/8 marcada como
  recebida; Brasdiesel em qual conta paga; duas notas de 6.140 em julho, NF 553 e 556; Crefaz reembolso 525,86 e total do plano;
  NF 597 que a planilha cita; Grandes Lagos com total R$ 11,20), 43 despesas com recado (13 JÁ LIGADAS ao cliente pela aba Contas,
  R$ 11.495,53, recado "Já deixei na …: confira e clique em Confirmar"; 30 perguntas de cliente, divisão, PIX repetido da Yngrid em
  25/11, PIX errado de 500 devolvido) e a NF 554 (Gestão Universidade 5 ou 10 parcelas) em nota_alocacoes.conferir.
  PRODUTORES RURAIS (pedido dela: "crie uma categoria nova de produtor rural Holambra"): 5º grupo da Prospecção `produtores` (🌷;
  `grupoDe`: segmento com "produtor rural" ou sistema começando com "produtores"; .pp-grupos com 5 colunas, 3 abaixo de 1240 px).
  Importados da aba "Leads Holambra" (gerado fora do git em /home/claude/holambra): 111 cadastros novos (tipo empresa, segmento
  "Produtor rural", sistema "Produtores rurais Holambra", Holambra/SP, origem Lista de prospecção; repetidos da planilha juntados,
  telefones extras e "Repassado para Adriana" nas observações, celular sem o 9 corrigido), Symphony (já existia) completada, 98
  contatos com celular ("Contato de <nome>", confirmar nome e cargo, ou o nome da planilha) e o cadastro "Grupo de WhatsApp ·
  produtores de Holambra" com os 14 telefones das linhas "Grupo Whats"; cada um com oportunidade em A prospectar. Os produtores que
  já são clientes (Kortstee, Van Oene, Swart, Deborah Acosta, Isidorus) continuam com segmento Agronegócio (não mexido).

- PROPOSTAS DE 2025 DA PLANILHA (2026-12-19, script 107 e carga rodados pelo conector no mesmo dia; pedido da Juliana: "traga as propostas todas; as de clientes que já estão
  na plataforma, coloque nos históricos, inclusive dos inativos; as de empresas que não estão, crie um cadastro e gere uma lista para
  a gente flegar fechou, não fechou e o motivo, assim vamos poder gerar um relatório de conversão bem melhor"). Fonte: aba "Pipeline de
  propostas 2025" da planilha "Controle de NF e recebimentos" (jan a nov/2025; não se cruza com as 26 perdidas da planilha de 2026,
  todas com data de 2026). Tabela `propostas_planilha` (origem + linha únicas; cliente_texto, contato, publico, servico, valor,
  status_planilha, enviada_em + data_aproximada (linhas sem data: 01/10/2025, ou a data do status); sugestao_id + sugestao_motivo;
  empresa_id (vazio = cliente a conferir); interacao_id = a proposta no histórico do cliente (interação tipo 'proposta' só com
  empresa_id, à meia-noite UTC, texto `textoDaProposta` terminando em "(planilha de propostas 2025)"; aparece também no Histórico
  completo do cliente); repetida_de = parece o mesmo arquivo de outra linha (a parte da aba que é lista de arquivos, linhas 136 a 161;
  essas NÃO entram no histórico até alguém dizer "É outra proposta"); resultado fechou|nao_fechou|em_conversa|ja_esta|repetida,
  decidido_em, motivo_perda/motivo_texto, oportunidade_id + criou_oportunidade; só admin). CARGA (fora do git, tem contatos:
  /home/claude/propostas25, gerar.py → carga.json, sql.py → carga.sql; a carga rodada foi /home/claude/pgl/carga5.sql, testada no PGlite,
  com o texto em 7 partes conferidas por md5 numa tabela de passagem; ATENÇÃO: textos da planilha vêm com acento em forma decomposta (NFD):
  normalizar para NFC antes de conferir md5; 156 propostas, 125 ligadas com certeza, 19 a conferir, 12 de
  cadastros novos, 14 parecem repetidas): ligação conferida pelo nome e pelos CONTATOS (Denise/Josi = Sicoob Centro BR, que se chamava
  Unicentro Norte Brasileiro; Ana/Alvin = Cresol Integração, sede em Toledo; Aline/Rafaela = Cresol Instituto; Laisa = Cresol
  Fronteiras, sede em Realeza; Hevellyn = Sicredi Região Centro; Elidiane, DDD 65 = o cadastro "Sicoob União", que é o Sicoob União
  MT/MS; "Sicoob Coopere - Bahia"; Venflor = o cadastro de Holambra "Michael van der Ven", renomeado para Venflor, contato Lidia).
  Cadastros novos (origem 'Planilha de propostas 2025', com o contato): Agronegócio Holambra, Di Cosi Plantas, Ekantika, Fernanda
  Muller e João Pizzini (pessoa física), Santos e Porto, Sebrae/PR (Toledo), UCBVET, Aline (coaching executivo, RJ). A conferir (com o
  palpite e o porquê): Sicoob Credivale (MG ou SC; contato DDD 18), Sicoob Centro Oeste MG, Sicoob Unicentro BR (Centro BR ou
  UniCentro Br), Sicredi Integração, Cresol Londrina (Norte Paranaense?), Cresol Passo Fundo (Central Sicoper?), Marista Brasil/Rede
  Marista, Unicred Campinas (não existe no cadastro), "Sicoob" (Isabel, MS), Sicoob Central RJ (Central Sicoob Unimais Rio?).
  TELA: Comercial › Vendas › Relatórios › "Propostas de 2025" (`#/vendas/relatorios/propostas-2025`, `telas/propostas-planilha.js`,
  regras puras em `public/assets/propostas-planilha-regras.js`): números (esperando, fecharam com o valor, não fecharam, conversão),
  filtros Falta marcar / Cliente a conferir / Parecem repetidas / Já marcadas / Todas + busca; um cartão por cliente da planilha com
  "No cadastro: X · Não é este cliente" (trocar) ou o aviso do palpite + "É de qual cliente?" (todas as empresas, com pesquisa) ou
  "＋ Cadastrar como empresa nova" (cria empresa + contato do texto da planilha, `contatoDe`) → "Confirmar o cliente" grava as
  interações no histórico. Em cada proposta: ✓ Fechou (quando + valor) → oportunidade 'fechado' com fechado_em; ✕ Não fechou (motivo
  obrigatório, `camposMotivo`) → 'perdido' com perdido_em; … Ainda em conversa → 'proposta' (volta ao Pipeline, sem próximo passo);
  Já está na plataforma → liga à oportunidade escolhida. As oportunidades nascem com criado_em = data da proposta, origem 'Planilha de
  propostas 2025', servico por `servicoDe`, e a interação da proposta passa a apontar para elas (entra no relatório de conversão como
  "proposta enviada"). Parecem repetidas: "É a mesma: tirar da lista" (resultado 'repetida') ou "É outra proposta" (vai para o
  histórico). "Desfazer" em tudo (o que foi marcado agora continua à vista em "Falta marcar"); apagar a venda criada só se ninguém
  registrou conversa, proposta ou plano nela depois (o banco apaga em cascata). O relatório de Conversão mostra no alto "N propostas
  de 2025 esperando…" com "Marcar agora" (`avisoPendentes`). Teste (fora do git): /home/claude/teste-tela (t2.py no Chrome sem janela
  com web/assets/teste-falso.js e web/db.js montado da carga).

- LANÇAMENTOS (2026-12-19, script 108 rodado pelo conector no mesmo dia + 108b com os índices inteiros; pedido da Juliana: "uma
  maneira de fazer a gestão do lançamento completo dentro da plataforma; dentro da aba Gestão cabe Lançamentos; a primeira coisa é um
  painel" com o site e os números dele, as artes das redes (patrocinadas ou não) com os números, reels, vídeos, artes e materiais de
  marketing, e o comercial com o funil e a conversão de vários jeitos; em cada parte clicar, abrir a pasta e "inserir novo"). No mesmo
  dia ela aceitou o que o Claude sugeriu a mais (placar da meta, lista de cada sócia, linha do tempo com tarefas e alertas, entrevistas,
  matrícula e pagamento, objeções ouvidas, dinheiro do lançamento, decisões pendentes, fechamento) e decidiu: vídeos e reels no Google
  Drive "por enquanto", com um clique o painel entra direto na pasta certa. Gestão › "Lançamentos" (`#/lancamentos`, ícone rocket,
  só administração). Telas: `telas/lancamentos.js` (lista, painel, dados do lançamento, dinheiro, decisões, tarefas, linha do tempo,
  fechamento), `telas/lancamento-comercial.js` (funil e conversão por sócia/origem/anúncio, pessoas com "Colar uma lista", ficha da
  pessoa, entrevistas, objeções com "resposta que funciona" em lancamentos.config.respostas), `telas/lancamento-midia.js` (site com o
  celular em iframe e os números do contador, redes com posts e anúncios + Antessala, pastas do Drive), `telas/lancamento-dados.js`
  (carregar, api, cabecalho, formatos). Contas puras em `public/assets/lancamento-regras.js` (funil por ALCANCE: maior etapa entre a atual
  e as anotadas em `etapas`; quem saiu conta até onde foi; ritmo supõe 50% de entrevistada → matrícula até haver 5 decididas; alertas).
  BANCO (108): `lancamentos` (slug do contador, meta, preço, opcional à parte = imersão, início, site, empresa_id = cadastro de Vendas onde
  o site põe os candidatos, grupo_checklist, prefixo_anuncios, verba, marcos jsonb, drive jsonb, config jsonb {hashtag, meta, respostas},
  licoes), `lancamento_pessoas` (etapas a_convidar → convidada → interessada → entrevista_marcada → entrevistada → aprovada → matriculada;
  saídas agora_nao e nao_aprovada; gatilho anota `etapas`; matrícula conta no placar e pagamento por `pago_em`), `lancamento_pecas`
  (arquivo do Drive por drive_id + situação, código, quem cuida), `lancamento_posts` (rede, patrocinado, numeros jsonb, externo_id
  "ad:…"/"ig:…", rede 'antessala' = calendário do grupo), `lancamento_decisoes` (aprovacao_id quando vai para votação: aprovacoes.js
  grava pelo rascunho origem 'lancamento_decisao'), `lancamento_visitas` (soma por dia/evento/página/origem/campanha/conteúdo),
  `fin_despesas.lancamento_id` (gastos lançados pelo painel, origem 'manual'). RLS: só eh_admin(). GATILHOS: venda nova no cadastro
  do lançamento (a função lead-formacao-mentores do site) entra sozinha como pessoa 'site'/'interessada'; pessoa com oportunidade_id que
  vira matriculada FECHA a venda (valor ou preço) e agora_nao/nao_aprovada PERDE a venda com o motivo (momento/sem_perfil); nunca
  impedem de gravar. CONTADOR DO SITE: rpc pública `contar_visita_lancamento(slug, evento visita|clique, pagina, origem, campanha,
  conteudo)` (anon pode executar; limpa o texto; no máximo 3.000 combinações por dia); o site sejamentor chama no fim do `rastreio.js`
  (ramo `contador-lancamento` até a aprovação), sem cookie e com ou sem o "Aceitar". Primeiro lançamento gravado: "Formação de Mentores ·
  turma de janeiro de 2027" (slug formacao-mentores-2027, meta 20, R$ 15.000 + imersão R$ 6.900, começa 26/01/2027, prefixo FM, 10 marcos
  do calendário de 19/12 e 10 decisões pendentes do briefing).
  DRIVE: `/api/lancamento` (`netlify/functions/lancamento.mjs` + `netlify/lib/lancamento.mjs`, só admin): 'pastas' cria no Drive da conta
  Google conectada (contato@) "Lançamento · <nome>" com Reels, Vídeos, Artes e Materiais de marketing e dá acesso de editor à
  administração ativa SEM e-mail do Google (e-mail sem conta Google = erro guardado e botão "Mandar o convite do Google por e-mail",
  com confirmação); o painel chama sozinho na 1ª vez. 'listar' (arquivos da pasta: miniatura, duração, quem subiu), 'subir' (até 4 MB,
  base64; artes e materiais; vídeo vai direto no Drive), 'acesso', 'situacao'. A conta conectada tinha só `drive.file` em 19/12: a
  plataforma vê o que ela criou/subiu; para ver o que as sócias sobem direto no Drive, reconectar o Google no Painel (o escopo pedido
  já é `drive`). O BANCO DO SUPABASE ESTÁ NO PLANO GRÁTIS e o Storage passava de 1 GB em 19/12 (1.050 MB: turmas 396, certificados 386,
  aovivo-slides 198): por isso nada do lançamento vai para o Storage.
  META: 'meta' lê anúncios (insights por anúncio das campanhas com o prefixo; cadastros = maior entre as ações de lead/cadastro) e posts do
  Instagram (cadastrados pelo link ou com a hashtag) quando existirem META_TOKEN (ou WHATSAPP_TOKEN) com ads_read e
  instagram_manage_insights, META_ADS_CONTA e META_IG_ID (META_API_VERSAO opcional, padrão v26.0). Até lá os números entram à mão.
  Anúncio liga à peça pelo código no nome (ex.: "FM-R03 · Os erros"). Prévia aprovada por ela em 19/12 ("ok coloca no ar"):
  https://claude.ai/artifact/VH9xTNj15N5QQdiSPQrZgK.
  LANÇAMENTO DE EXEMPLO (19/12, mesmo dia, pedido dela: "dá pra deixar um modelo de exemplo também, pra eu poder mostrar pras minhas
  sócias como vai funcionar?"). Sem script novo. "Exemplo · Formação de Mentores" = um lançamento de verdade no banco com
  `config.exemplo` (selo "Exemplo", por último na lista); pessoas, números, peças, posts, decisões e visitas inventados, com as datas
  contadas a partir do dia em que foi criado (a turma começa 12 dias depois; entrevistas e matrículas "agora"). Os dados saem de UM
  lugar só: `public/assets/lancamento-exemplo-dados.js` (`montarExemplo({ equipe, hoje })`, puro, também roda no Node, e
  `arquivosExemplo(pasta, hoje)` com as miniaturas desenhadas). `telas/lancamento-exemplo.js`: faixa "Lançamento de exemplo…" em todas as
  páginas (`faixaExemplo`, dentro de `cabecalho` e no painel) com "Começar o exemplo de novo" (apaga os exemplos e cria outro com as
  datas de hoje) e "Tirar o exemplo da lista"; sem exemplo, a lista mostra "Criar um lançamento de exemplo". NADA DO EXEMPLO SAI DO
  LANÇAMENTO: `api()` (lancamento-dados.js) nunca chama o servidor para um exemplo aberto (`respostaExemplo`: pastas do Drive de
  mentira, Meta, subir e dar acesso só explicam, com `exemplo: true` = aviso comum, não erro); gastos e tarefas ficam em
  `config.exemplo.despesas`/`tarefas` (não vão para fin_despesas nem para o Checklist; tela própria `tarefasExemplo` com caixinha de
  feita); "Levar para votação" só explica; sem `empresa_id` (o campo some em Dados do lançamento) e sem WhatsApp nem e-mail nas pessoas.
  Teste (fora do git): /home/claude/teste-exemplo (montar.sh + t.py no Chrome sem janela: nenhuma chamada ao /api, fin_despesas e
  atividades intocados; gerar.mjs gera o SQL do exemplo pelo mesmo montador).
  Testes (fora do git): /home/claude/teste-lanc (sql.mjs no PGlite, regras.mjs, servidor.mjs com Google/Meta/Supabase de mentira) e a
  prévia /home/claude/previa-lanc (montar.sh copia public/ com supabase-falso.js e dados de exemplo; tela.py tira as fotos no Chrome).

- DINAMIQUEI GRÁTIS PARA QUEM ENSINA ADULTOS (2026-12-19, script 109 rodado pelo conector no mesmo dia, com a aprovação dela; pedido
  da Juliana: "disponibilizar o Dinamiquei de graça para professores, consultores, mentores e treinadores como um presente da Mentorei",
  captar os contatos para o funil e convidar depois para a Formação). DECISÕES DELA (19/12): plano grátis = 2 AULAS AO VIVO POR MÊS COM
  ATÉ 30 PESSOAS; conta com E-MAIL E SENHA; a IA "Deixar do jeito Mentorei" fica trancada como vitrine do plano completo; o instalador
  do PowerPoint fica dentro da área, depois do cadastro (o controle de uso é todo no servidor, vale igual no PowerPoint); Supabase
  continua no plano grátis até perto do limite ("você me avisa": função diária abaixo). O que entra no plano completo além da IA (aulas
  sem limite, turmas maiores, materiais por e-mail) foi sugestão do Claude, mostrada como "Em breve" na página: confirmar com ela.
  CONTA (não é o login da plataforma: quem é de fora nunca recebe um login que enxergue algo da Mentorei): tabelas
  `dinamiquei_educadores` (nome, e-mail único sem maiúsculas, WhatsApp, atuacao, area, onde, turma, quer_conteudos, senha_hash scrypt,
  plano gratis|completo, limite_aulas 2, limite_pessoas 30, limite_salvas 10, tentativas/bloqueado_ate (8 erros = 15 min),
  interesse_em/vezes/onde/avisado_em, origem, utm), `dinamiquei_tokens` (sha256 do token; tipo sessao 60 dias, renovada no uso, ou senha
  2 h, uma vez) e `dinamiquei_usos` (uma linha por aula por dia que contou). Todas com RLS e SEM política: só o servidor (chave secreta).
  `/api/dinamiquei` (`netlify/functions/dinamiquei.mjs` + `netlify/lib/dinamiquei.mjs`; o site do Ao Vivo repassa): cadastrar (cria a aula
  de exemplo com nuvem/quiz/votação/escala, grava em Vendas › Pessoa física como "Dinamiquei grátis" com p_conteudos true ou null para não
  apagar um sim antigo, põe no funil se pediu conteúdos, e-mail de boas-vindas), entrar, sair, eu, nova_aula, duplicar, apagar (apaga a
  linha pela REST e a pasta aovivo-slides/<aula>/ se nenhuma cópia usa as imagens), esqueci (link `minhas-aulas.html#senha=`, 1 e-mail a
  cada 2 min, mesma resposta com ou sem conta), nova_senha (derruba as outras entradas) e interesse ("quero o plano completo": avisa por
  e-mail quem está em `configuracoes.dinamiquei.avisar`, hoje a Juliana, uma vez por pessoa). Testes (fora do git):
  /home/claude/gratis/teste/funcao.mjs (Supabase e Brevo de mentira, 28 conferências).
  LIMITES NO BANCO (gatilhos, valem no navegador e no PowerPoint): `aovivo_sessoes.educador_id` (cascade). Uma aula CONTA quando está
  acontecendo (depois do 1º slide ou atividade, fora do QR/lobby) com 3 PESSOAS OU MAIS vistas nos últimos 30 min
  (`dinamiquei_presentes`); ensaio com até 2 não conta; cada dia conta uma vez por aula; meses de Brasília. `dinamiquei_aula` (antes de
  mudar aovivo_sessoes) conta ou recusa seguir ("Você já usou as 2 aulas ao vivo grátis deste mês..."); `dinamiquei_entrada` (antes de
  entrar participante) recusa a 31ª pessoa ("A aula está cheia...") e, com as aulas do mês esgotadas, deixa só o ensaio (2 pessoas);
  `dinamiquei_entrou` conta a aula na hora em que a 3ª pessoa entra numa aula já começada. Plano completo = sem limites e com a IA.
  `aovivo_publico` devolve `plano` e `limite_pessoas`; `aovivo_painel` devolve `creditos` (`dinamiquei_creditos`: usadas, limite, mes,
  renova_em, contou_hoje, esgotado) e `presentes`. `aovivo_pedir_sugestao` recusa a IA no grátis (aovivo-sugerir.mjs confere de novo);
  `aovivo_pedir_email` e aovivo-email.mjs não mandam e-mail em aula de educador (a turma de outra pessoa nunca entra nos e-mails da
  Mentorei). `aovivo_gestao_lista` mostra só as aulas da Mentorei. Testado no banco num bloco desfeito no fim (exemplo com 4 atividades,
  2 pessoas não conta, 3ª conta, 2ª aula conta, 3ª aula recusa a 3ª pessoa, IA trancada, 5ª pessoa com limite 4 recusada).
  SITE DO AO VIVO (aovivo/): PÁGINA DO PRESENTE `/presente/` (atalho `/gratis`; presente.css, presente.js; imagem de compartilhar
  presente/compartilhar.png): abertura "Nenhuma aula precisa ser um monólogo.", demonstração com o telão DE VERDADE (telao-render.js com
  dados de exemplo; o QR da demo leva ao cadastro; carrega só quando aparece na tela), manifesto "O que a Mentorei quer deixar para a
  educação de adultos no Brasil" (assinado Equipe Mentorei; usa ideias da versão da Juliana no Posicionamento, como "sobrar mais gente
  na aula"), atividades, 3 passos, grátis × completo (em breve), cadastro (`js/cadastro.js`: nome, WhatsApp, e-mail, senha, atua como,
  tema, on-line/presencial, tamanho da turma, caixa DESMARCADA de conteúdos, termos obrigatórios), perguntas e rodapé. Termos e
  privacidade em `presente/termos.html` (escritos pelo Claude, sem revisão jurídica). VÍDEO: em presente.js, `VIDEO = ''`; com o
  endereço do .mp4 ele toma o lugar da demonstração (o vídeo dos mentores v8 fala de "mentorias em grupo na Mentorei": precisa adaptar).
  MINHAS AULAS `/minhas-aulas.html` (`js/minhas-aulas.js`, `js/conta.js` = window.Dinamiquei: token em localStorage
  'dinamiquei_token'): entrar / criar conta / esqueci a senha / senha nova, cartão do plano (barra das aulas do mês, renova em 1º),
  "Quero o plano completo", aulas (Abrir = apresentar.html#s=&k=, Link para o PowerPoint, Fazer uma cópia, Apagar), "+ Nova aula", como
  funciona, download `powerpoint/Dinamiquei-para-PowerPoint.zip` (manual genérico de 10 páginas feito do manual dos mentores, gerado em
  /home/claude/pp: manual-publico.html + scripts/prints_publico.py; instalador e desinstalador do site do suplemento) e aulas que
  contaram. EDITOR/PAINEL (apresentar.js) em aula de educador: faixa "Plano grátis · 1 de 2 aulas..." (editor e painel), botão "🔒
  Deixar do jeito Mentorei" com a vitrine do plano completo e "Quero conhecer o plano completo", recusa do limite vira a mesma janela,
  "← Minhas aulas", chip "12 de 30 na sala", sem e-mail de materiais. CELULAR (aluno.js): sem "Materiais por e-mail"; no fim da aula
  grátis, convite discreto "Você também ensina?" para /presente/. Testes de tela (fora do git): /home/claude/gratis/teste/t.py.
  PLATAFORMA: Gestão › Aulas ao vivo ganhou as abas "Aulas da Mentorei" e "Dinamiquei grátis" (`telas/dinamiquei-gratis.js`, rpc
  `dinamiquei_gestao`, só admin): números, uso do banco (arquivos, banco, pico de celulares), lista dos educadores com WhatsApp/e-mail e
  "Plano…" (`dinamiquei_mudar_plano`: grátis/completo, limites, desligar; fica no historico). FUNIL "Educadores · Dinamiquei grátis"
  (5d1f0c3e-9a2b-4c7d-8e61-d1a9e0b2c419, clientes, ter a qui 9h a 12h) criado PARADO com 5 e-mails (dicas, adulto aprende quando fala,
  exercício em grupo, convite para a Formação de Mentores, plano completo); ela revisa e liga em Vendas › Funis de e-mail.
  AVISO DO BANCO: `uso-banco-agendada` (todo dia 7h) chama `uso_do_banco()` (arquivos por pasta, tamanho do banco, pico de celulares nas
  24 h por entrada/visto_em, educadores) e manda e-mail à Juliana em arquivos ≥ 80% e ≥ 95% de 1 GB, banco ≥ 70% e ≥ 90% de 500 MB,
  pico ≥ 150 de 200 (cada nível uma vez a cada 14 dias; estado em `configuracoes.uso_banco`), com o passo a passo do plano Pro
  (US$ 25 por mês). Em 19/12: arquivos 666 MB (65%), banco 73 MB, nenhum educador ainda.
  AVISO DO LIMITE ANTES DA AULA (19/12, script 110 rodado pelo conector no mesmo dia; pedido dela: "precisamos dar o aviso de limite
  antes dele entrar na aula"). `dinamiquei_lotacao(sessao)` = a MESMA regra do gatilho de entrada ({motivo cheia|sem_aulas, mensagem}
  ou null; conferida no PGlite contra o gatilho: /home/claude/pgl/lot.mjs, fora do git) e `aovivo_info` devolve `lotada` e `aviso`.
  CELULAR: o aviso aparece assim que o código chega (QR ou 6 números), antes do nome, e "Entrar na aula" não tenta entrar.
  EDUCADOR (`Dinamiquei.avisoLimite(c, contouHoje)` e `hojeBR()` em conta.js: 'esgotado' ou 'ultima'; nada se a aula já contou hoje):
  Minhas aulas ("Abrir" e "Link para o PowerPoint" com as aulas esgotadas abrem a janela antes; cartão "Falta 1 aula"), editor
  ("▶ Projetar os slides" mostra a janela antes de abrir o telão: esgotado sempre, última aula uma vez por dia por aula em
  sessionStorage; faixa "esta é a sua última aula grátis"). POWERPOINT (site dinamiquei-powerpoint, index.html; cópia de trabalho em
  /home/claude/pp-site): o cartão de cada slide do Dinamiquei (modo edição) mostra o aviso amarelo, a tela de escolher mostra o plano,
  na apresentação o slide da Tela de entrada avisa "só 2 pessoas conseguem entrar" e a recusa do limite vira mensagem fixa (sem as 6
  tentativas). Créditos lidos por `aovivo_painel` e guardados 2 min por aula (localStorage dk-cred-<aula>). Testes (fora do git):
  /home/claude/gratis/teste/t3.py (23 conferências, prints em prints3).

## Regras do negócio
- QUEM VÊ O QUÊ (decisão dela, 31/10/2026): Financeiro, Vendas/comercial, cópias de segurança, Painel, Relatórios e tudo o que é
  da Mentorei só a administração (sócias + Cintia; a distribuição só as sócias). O mentor vê só o que é dele: os mentorados, as
  turmas e os módulos que dá, a agenda dele e o extrato/notas dele. Conferido em 31/10 (RLS de todas as tabelas, menu, funções):
  a única brecha seria o faturamento na linha da empresa, que o script 32 criaria (nunca rodado; reescrito sem isso). Tabela nova = RLS que siga isso; coluna de dinheiro ou dado
  comercial NUNCA em tabela que mentor/mentorado/aluno/RH lê (empresas, turmas, programas, modulos, perfis): RLS é por linha, não
  por coluna. Não existe "mentor com acesso ao comercial": se ela pedir, criar permissão própria (nunca tornar o mentor admin).
- VER COMO O MENTOR VÊ (31/10/2026, pedido dela: a Cintia não é mentora e precisa enxergar a parte dos mentores). Botão
  "👁 Ver como <nome> vê" em Gestão → Mentores (só mentor parceiro ativo que JÁ ENTROU; quem nunca entrou não, porque abrir a
  sessão marca last_sign_in_at, que acesso.mjs usa para mandar convite × "esqueci a senha"). `/api/ver-como` (só admin): link
  mágico gerado e conferido no servidor (nenhum e-mail sai) → sessão DO MENTOR (RLS de verdade) + linha em `historico`
  (acao 'ver_como'). base.js: `verComo` (sessionStorage 'mentorei.verComo'; a sessão fica em sessionStorage 'mentorei-ver-como',
  à parte do login da administração, só naquela aba) e `prepararVerComo` barra insert/update/upsert/delete, rpc fora de
  RPC_LEITURA, upload/remove do storage (sb.storage é recriado a cada uso: fica fixo com defineProperty), updateUser e POST em
  /api/ (menos acao 'status'), com o aviso NADA_GRAVADO. app.js: faixa "Você está vendo… Voltar para a minha visão" no alto de
  toda tela, sem registrarAcesso, sem forçar primeiro acesso nem contrato; Sair/Voltar = `sairDoVerComo` (signOut scope LOCAL:
  só esta sessão; o global derrubaria o mentor dos aparelhos dele). Rpc nova de leitura usada por mentor: pôr em RPC_LEITURA.
- Não enviar convite a mentor ou mentorado sem a Juliana pedir.
- Informações delicadas: campo trancado da sessão, só mentores do mentorado e administração; nunca em relatório, Excel ou IA.
- Sessão concluída: os mentores do mentorado completam e corrigem sem prazo (script 37); só a administração muda a conclusão
  (mudanças depois de concluída ficam no histórico).
- Excel do RH: só números (presença, faltas, tarefas, avaliação). Nada do conteúdo das conversas.
- Arsenal: 68 ferramentas (pacote de lotes em `Downloads\Arsenal_Mentorei_Lotes_1-11`, modelo em `Downloads\Arsenal_Mentorei_Trabalho`).
  8 ferramentas com questionário "PROPOSTA" aguardam validação dela (doc de revisão no Claude). Ferramentas online automatizadas
  da Juliana ficam em `public/ferramentas/<nome>/` e são ligadas em `public/assets/ferramentas-online.js` (resultado vai para `testes`).
  Roda da Vida (2026-10-12): MNT-AUT-10, ficha nova no script 35 (não existia); as reflexões só vão para a plataforma se o
  mentorado marcar a caixa (o mapa é pessoal); notas e próximo cuidado vão sempre.
  Versão 2 (2026-10-13, pedido de um mentor): 40 afirmativas (5 por área, escritas pelo Claude a pedido da Juliana) com régua de
  arrastar de 1 a 5 (só inteiros, começa sem resposta, encaixa no número); média por área com 1 casa decimal forma a roda; ranking.
  Roda do Profissional do Futuro (2026-10-15, TraçãoCoop · Sicoob Cooprem): MNT-AUT-11, ficha no script 39. É a primeira ferramenta
  PÚBLICA (`publica` em ferramentas-online.js): qualquer pessoa abre por QR code (https://plataforma.mentorei.com.br/ferramentas/roda-profissional-futuro/),
  sem login. Só nome, e-mail, WhatsApp e cargo saem do celular (promessa da tela): `/api/contato-ferramenta` → rpc
  `registrar_pessoa_fisica` (mesmo e-mail = mesma linha, soma `vezes`) → tabela `pessoas_fisicas` → aba Vendas › Pessoa física
  (`telas/pessoa-fisica.js`: QR para baixar, lista, busca, anotação, apagar, Excel). A página tenta de novo a cada etapa até o
  servidor confirmar (`envioContato = 'ok'`). Substituiu o FormSubmit do pacote original. Dentro da plataforma (quadro) não manda
  contato; o resultado vai para `testes`. Fonte do pacote: Documents/JULIANA PROFISSIONAL/Sicoob cooprem/roda-profissional-futuro-claude-code.zip
  (o CLAUDE.md do pacote pede: não mudar textos, perguntas, cores ou layout). Para outra ferramenta pública: código em FERRAMENTAS
  de contato-ferramenta.mjs + `publica` no mapa.
  TODAS as ferramentas mandam o contato para Pessoa física quando abertas fora da plataforma (2026-10-21, pedido dela: "todos que
  preencherem"): as sem QR (Gatilho, Escada, Diplomacia, SWOT, Roda da Vida) também abrem pelo link direto /ferramentas/<slug>/.
  As 4 do molde antigo usam o mesmo `enviarContato()` da Assertivo (depois da tela de dados; Netlify Forms continua igual).
  Roda da Vida: fora da plataforma a capa pede nome, e-mail, WhatsApp e autorização (`.so-publico`; dentro do quadro some, nome
  segue opcional); "Começar" e "Ver minha roda" só seguem com o contato; respostas continuam só no aparelho. Ferramenta nova
  = sempre ligar o contato fora da plataforma + código em FERRAMENTAS.
  No mesmo dia ela pediu QR code e link de TODAS em Pessoa física: as 10 do mapa ONLINE têm `publica` (grade de QR em
  telas/pessoa-fisica.js). Radar da Liderança (MNT-JOR-06, outro site/repo) entra com `linkPublico` …/radar/ e código
  'radar-da-lideranca': a função radar-enviar do Radar manda o contato do servidor (receber = aceitou marketing; no corporativo só
  quem aceitou, a mesma regra do RD).
  Você é Assertivo? (MNT-COM-07) também é PÚBLICA desde 2026-10-16: o QR que a Juliana já imprimiu aponta para
  app.html#/ferramenta/MNT-COM-07; o app.js manda quem NÃO tem login para a versão aberta (`publica` no mapa) e quem tem login segue
  na plataforma. A página manda o contato (S.contatoOk) para Pessoa física e continua mandando o resultado como antes (Netlify Forms).
  QUAL É O SEU CANAL? (MNT-COM-12, 2026-10-21, ficha no script 41; pedido dela: teste não monótono de 3 a 4 min com laudo) —
  visual, auditivo ou cinestésico (com C: ela pediu a correção em 21/10/2026, script 43; "sinestésico" só nas palavras-chave da ficha, para a busca). Feita do zero pelo Claude (não veio em
  zip): `public/ferramentas/qual-e-o-seu-canal/` + textos e contas em `public/assets/canal-regras.js` (perguntas, laudo, também usado
  pelo servidor). 15 perguntas em 3 formatos misturados (primeira impressão com figuras, o que você faria, qual frase é a sua cara),
  1 ponto por canal, ordem das opções sorteada por pergunta e guardada; recados no caminho (MARCOS). Laudo: canal (ou dois empatados =
  combinado; três = equilibrado), % de cada um (arredondadas; empatados mostram o mesmo número), leitura, como aprende, como falar com a
  pessoa, fortes, atenção, palavras, "como falar com cada canal" (para líderes e donos de negócio) e 3 atitudes (a 3ª exercita o canal
  menos usado). PÚBLICA: decisões dela — guarda SÓ o contato (as respostas não saem do celular) e o laudo vai por tela, PDF (impressão do
  navegador) e e-mail: `/api/canal-laudo` recebe só a contagem ("8-4-3"), confere que o e-mail está em `pessoas_fisicas` com esta
  ferramenta nas últimas 6 h, monta o e-mail (Brevo, conta principal) e não grava nada; o botão do e-mail abre
  `…/qual-e-o-seu-canal/?r=8-4-3` (laudo sem nome). Na plataforma não pede cadastro nem manda e-mail; resultado vai para `testes`.
  RODA DO COMUNICADOR INFLUENTE versão 3 (MNT-COM-06, 2026-10-21, script 42; conteúdo escrito pelo Claude e aprovado por ela;
  "estava chata e sem direcionamento"): 8 habilidades × 3 frases (HABILIDADES[].perguntas; ~1/3 com situações pessoais, viés
  profissional), nota 1 a 10 por frase, média com 1 casa = ponto na roda. Telas: abertura → dados (só nome, WhatsApp, e-mail; caixa
  DESMARCADA "Quero receber ferramentas práticas e conteúdos") → "Como responder" (régua, por que ser sincero, 3 dicas) → frases → resultado.
  PÚBLICA: a promessa da tela é que respostas e resultado NÃO são guardados: fora da plataforma só o contato sai (`/api/contato-ferramenta`
  com `receber`), nada de Netlify Forms; só "Baixar em PDF". Na plataforma, resultado para `testes` (com `respostas_por_frase`).
  `receber` → rpc `registrar_pessoa_fisica(..., p_conteudos)` → `pessoas_fisicas.quer_conteudos` (o script 42 só foi rodado em 15/11/2026, pelo Claude: até ali a resposta "quer conteúdos" se perdia);
  em Pessoa física aparece "📩 Quer receber conteúdos", filtro e coluna no Excel; quem disse NÃO não entra no funil.
  PLANO DE AÇÃO: MEU PRÓXIMO PASSO (MNT-LID-10, 2026-11-03, ficha no script 65; pedido dela: a folha impressa "PLANO DE ACAO - MEU
  PROXIMO PASSO.pdf" automatizada e aberta ao público). `public/ferramentas/meu-proximo-passo/`, mesmo visual e mesmo esqueleto da
  "Qual é o seu canal?". As 6 perguntas da folha, com o mesmo texto (comportamento, situação, ação, com quem, quando = data opcional +
  ocasião, sinal de valor), uma por tela, resposta escrita; atalhos que entram no texto (Protagonismo…, Equipe…, Retorno ao cooperado…).
  Fim: o plano com a ação em destaque e a data, "Para fazer acontecer" (3 dicas), Baixar em PDF (uma página A4), Pôr na minha agenda
  (link do Google, só com data), Mandar pelo WhatsApp (wa.me sem número) e Copiar. PÚBLICA como a Roda do Comunicador: nome, e-mail,
  WhatsApp, cargo, empresa opcional e "Quero receber…" DESMARCADA; só o contato sai (`/api/contato-ferramenta`, código
  'meu-proximo-passo'); o plano fica no celular. Na plataforma, o plano vai para `testes` (campos comportamento, situacao, acao,
  com_quem, quando, sinal). QR code em Vendas › Pessoa física (e PNG entregue em Downloads).
  QUAL É O SEU PERFIL DE LÍDER? (MNT-LID-11, 20/12/2026, script 111 rodado pelo conector no mesmo dia; pedido dela: "teste de perfil como o MBTI ou o 16
  personalidades, com laudo melhor, viés de liderança e pontos de atenção para líderes", mais a opção de mandar cópia para a Mentorei
  ou para o RH "flegando algo na hora do resultado"). Modelo PRÓPRIO (frases e textos da Mentorei, nada copiado do MBTI, marca
  registrada, nem do 16Personalities), com base no Big Five: 5 eixos (Presença E/R, Visão V/C, Critério L/P, Condução N/F, Pressão
  S/A = termômetro), 12 frases cada (6 por lado), régua de 7 pontos, % contínua por eixo (até 5 pontos do meio = "no meio").
  4 LETRAS E NOMES NOVOS (20/12/2026, script 112 rodado pelo conector em 21/12; pedido dela: as letras e a % de cada lado no alto
  do laudo, porque na aula ela divide a turma por E/I, S/N, T/F e J/P, e nomes parecidos com os do 16Personalities para as pessoas
  acharem o tipo delas na internet). Os 4 primeiros eixos viram as letras de sempre (E/I, N/S, T/F, J/P; `letra`, `termo`, `dica`
  em EIXOS; a chave interna EVLN continua, `tipo` = ENTJ; `tipoDe`, `chaveDoTipo`, `ORDEM_TIPOS`). As LETRAS são livres; os
  APELIDOS do 16Personalities são deles: os nomes são da Mentorei, escolhidos por ela (parecidos no sentido, palavras diferentes):
  NT Estrategistas (INTJ Planejador(a), INTP Cientista, ENTJ Dirigente, ENTP Inventor(a)), NF Idealistas (INFJ Conselheiro(a), INFP
  Idealista, ENFJ Mobilizador(a), ENFP Entusiasta), SJ Guardiões (ISTJ Inspetor(a), ISFJ Cuidador(a), ESTJ Supervisor(a), ESFJ
  Agregador(a)), SP Artesãos (ISTP Especialista, ISFP Artista, ESTP Empreendedor(a), ESFP Comunicador(a)); cores dos grupos NT
  #7CC6F2, NF #FF9E8A, SJ #F2B85B, SP #C8F04A (`FAMILIAS`, `ORDEM_FAMILIAS`, `familiaKDe`). ILUSTRAÇÕES: 32 feitas por ela em outra
  IA a partir do doc "Direcionamento de arte dos 16 perfis de líder" (https://claude.ai/artifact/Bg13erdRtNd9ceobdByznW), uma mulher
  e um homem por tipo, em `public/ferramentas/perfil-de-lider/img/<TIPO>-<mulher|homem>.jpg` (600 px) e `img/p/` (240 px), feitas
  do PNG 1254 px dela com PIL (originais em /home/claude/imgs-perfil/zip, fora do git; `imagem(tipo, versao, mini)`). GÊNERO
  (opcional): pergunta "Como você prefere que o laudo fale com você?" (Ela, Ele, Do jeito neutro) nos dados e botões Ela/Ele/Neutro no
  laudo; muda só o nome (f/m de PERFIS) e a ilustração; neutro = nome com "(a)" e a versão `VERSAO_PADRAO` 'mulher'; `?g=f|m` no link
  do e-mail; `perfis_lider.genero` (f|m|n) e `perfis_lider_rh` devolve o gênero. Na PRESSÃO, o lado Sereno fala só de não ficar
  remoendo (ela leu "recebe críticas com tranquilidade" e não se reconheceu: usa a crítica para se mover, mas a reação na hora é
  quente); refazer o eixo em 2 medidas (remoer × reação na hora) espera ela validar as frases. Tudo (frases, textos, contas, laudo) em `public/assets/perfil-lider-regras.js`, usado pela
  página, pela função, pela tela da equipe e pelo painel do RH. TEXTOS: linguagem neutra de gênero (verbos no lugar de adjetivos sobre
  a pessoa) e sem travessão; a página "Como trabalhar comigo" é em 1ª pessoa (`falarEu`, `toque`). Decisões tomadas pelo Claude que
  ela ainda pode mudar: nome da ferramenta, frases para quem lidera (quem não lidera lê como projeto/grupo).
  PÁGINA `public/ferramentas/perfil-de-lider/` (esqueleto e visual da "Qual é o seu canal?"): abertura (mosaico com as 16
  ilustrações), dados (público; "Quero receber…" DESMARCADA; gênero opcional), "Como responder", 60 frases, laudo (ilustração, letras
  grandes, nome, grupo, cartão "As suas 4 letras" com a % dos dois lados + termômetro da pressão, comunicação, feedback, liderança,
  conflito e pressão, forças, pontos de atenção para líderes = força que exagera + "Para treinar", plano de 30 dias, próxima
  ferramenta indicada, quem complementa, "Como trabalhar comigo" em página própria no PDF; PDF = 4 páginas A4). Na plataforma o
  resultado vai para `testes`/`testes_alunos` (pacote com `codigo`, oculto na ficha). PÚBLICA: contato → `/api/contato-ferramenta`
  (código 'perfil-de-lider'); laudo por e-mail e cópias → `/api/perfil-lider` (GET ?t= = nome da turma; POST acao 'laudo' | 'copia';
  só para quem deixou o contato nas últimas 6 h; recebe só o código "62-71-45-80-30", nunca as 60 respostas). CÓPIA: caixinhas
  DESMARCADAS no fim ("Enviar uma cópia para a Mentorei" e, só com o link da turma `?t=<turma>`, "para o RH da <empresa>");
  desmarcar e mandar de novo apaga. Tabela `perfis_lider` (uma por e-mail + turma; RLS: admin lê só copia_mentorei, apaga qualquer;
  grava só o servidor); RH lê pela rpc `perfis_lider_rh(empresa)` (copia_rh, empresa da turma) → bloco "Perfis de liderança" no
  painel do RH (ilustração, letras e nome, as letras com %, e "Como trabalhar com a pessoa"). EQUIPE: Gestão › Perfis de liderança
  (`#/perfis-lider[/<turma>]`, `telas/perfis-lider.js`, só admin): link e QR (PNG) por turma, filtro, mapa (4 grupos, 16 perfis com
  as ilustrações, média de cada letra), "Dividir a turma pelas letras" (para a dinâmica: quem é E e quem é I, do mais marcado para o
  menos, e assim nas 4 letras; "no meio" escolhe o lado), "Montar grupos misturados", lista das cópias + alunos das trilhas +
  mentorados, "Ver o laudo" (?r= e ?g=), ✕ apaga a cópia, Excel (Letras, Perfil, Grupo, cada letra). E-mail do laudo (`modeloEmail`
  ganhou o bloco { imagem }): assunto "Seu perfil de líder: ENTJ · Dirigente", ilustração e as 4 letras.
  ATENÇÃO NOS TESTES: em /home/claude/teste-perfil/web, `assets` e `ferramentas` são LINKS para as pastas de verdade em public/:
  nunca apagar nada por ali (em 20/12 um rm por ali apagou a pasta da ferramenta; refeita a partir do git e dos PNGs).
  Testes (fora do git): /home/claude/teste-perfil (t.mjs regras; servidor.mjs função com Supabase/Brevo de mentira; tela.py página no
  Chrome sem janela, celular e computador, PDF; web/ + telas.py tela da equipe e painel do RH com base.js de mentira).
- PESSOA FÍSICA → FUNIL (2026-10-21, pedido dela: mandar outras informações para quem preencheu as ferramentas): caixinhas na lista
  (a do cabeçalho marca todas da busca) + "Colocar N no funil" (`colocarNoFunil` em telas/pessoa-fisica.js): escolhe o funil, mostra
  quantos entram, já estão, pediram para sair (`descadastros`) ou têm e-mail errado; grava `funil_membros` com origem
  "Pessoa física · <ferramentas>". Sem script novo (precisa do 34).
  Teste local: launch.json "canal-teste" (porta 8810) do site do Radar, scratchpad da sessão 24669ad7 (`teste-canal/`, funis falsos;
  `?sem34`).
- Linguagem da Mentorei: sem jargão de coaching em inglês ("accountability", "follow-up", "macaco nas costas").

## Testar antes de publicar
CRÉDITOS DA NETLIFY (2026-10-13): a conta é por créditos e CADA publicação (push no `main`) gasta 15 créditos; no plano grátis
(300/mês, sem compra extra) os créditos acabaram em 12/10 e as publicações ficaram "Skipped due to account credit usage exceeded"
(o site seguiu no ar com a reserva "créditos operacionais"; se ela acaba, TODOS os sites da conta saem do ar até o próximo ciclo).
Em 13/10 ela assinou o plano Pro (US$ 20/mês, 3.000 créditos; a mesma conta tem o Radar e o Calendário). Publicação pulada
("Skipped") NÃO é refeita sozinha depois: é preciso um push novo ou "Trigger deploy" na Netlify.
Por isso: juntar as mudanças e fazer UM push por pedido (nada de vários commits publicados em sequência, nem commit vazio para
"republicar"). Depois de um push, conferir se entrou no ar (ex.: WebFetch de um arquivo de `public/` com `?v=<commit>`).
Não há servidor de desenvolvimento: para testar uma tela, servir `public/` localmente e trocar `/assets/base.js` por um
arquivo de dados falsos (import map), conferir no navegador e apagar os arquivos de teste antes do commit.
Não há Node instalado, mas o Photoshop traz um (`C:\Program Files\Adobe\Adobe Photoshop 2026\node.exe`, v22): serve para
`node --check` e para rodar módulos puros como o motor das propostas. Funções com Supabase/Claude continuam sendo testadas no navegador.
Não trabalhar em duas conversas ao mesmo tempo nesta pasta (uma desfaz a outra): antes de editar, `git pull` e ler o arquivo atual.

- PEDIDOS DA CINTIA NO FINANCEIRO + REEMBOLSOS (2026-11-11, script 71 (o 70 é o dos contatos do site), rodado pelo conector no mesmo dia). Feedback dela pelo
  WhatsApp, repassado pela Juliana. (1) CATEGORIAS NOVAS: "+ Nova" ao lado de Tipo (despesa e extrato), guardadas em
  `configuracoes.financeiro.categorias` [{k: 'x_…', nome}] e aplicadas por `F.usarCategoriasExtras` (mexe no próprio F.CATEGORIAS)
  ao carregar; o campo da despesa virou "Para que foi essa despesa?". (2) DIVIDIR ENTRE VÁRIOS PROGRAMAS (`divisao()` em
  `telas/financeiro-extras.js`, no "+ Despesa" e no "Despesa nova" do extrato): uma despesa por parte com o mesmo
  `fin_despesas.grupo`; no extrato o grupo conta pelo total (`despesasDoExtrato`), "Desfazer" apaga o grupo (`apagar_grupo`) ou volta
  as partes (`desfazer.despesas`). (3) PDF DA NOTA: `fin_receber.nota_arquivo` (pasta financeiro/notas/<cnpj>/…), campo na janela
  "Nota emitida" e "Anexar PDF"/"📎 Nota" em A receber. (4) EMITIR NOTA: "Editar" em cada linha (texto, valor, data se não for de
  módulo; "Excluir esta linha" se em aberto; "Abrir o plano inteiro" para trocar para parcelas, caso Cresol Instituto), "Copiar o texto
  das marcadas" (uma nota para vários módulos/turmas, caso Sicoob Jovem: a nota vale para as linhas marcadas pelo "Nota emitida para
  as marcadas", cada turma fica com a sua linha) e "Juntar numa linha só" (mesmo plano; plano por módulo passa a parcelas para os
  módulos juntados não voltarem como "sem linha"). (5) REEMBOLSOS (`telas/financeiro-reembolsos.js`, regras puras em
  `public/assets/financeiro-reembolso.js`, testadas no Node): Despesas → "📥 Importar planilha de reembolso" (Excel, CSV ou PDF; acha
  a linha de títulos por sinônimos, o nome de quem gastou e a data de envio acima da tabela; para no TOTAL); cada gasto vira despesa
  (`origem 'reembolso'`, `reembolso_id`, `pessoa_id` = quem gastou, sem pago_em) com tipo adivinhado e "É de" achado pelo texto
  (cliente/turma) e pela AGENDA de quem gastou (módulo de 2 dias antes a 2 depois em que a pessoa é mentora; depois a cidade);
  sem cliente vai para Conferir. Tabela `fin_reembolsos` (total, enviado_em, situacao a_pagar|pago, movimento_id). O PIX: na
  conferência do extrato `sugestaoReembolso` vem ANTES das regras (o CPF da sócia tem regra de retirada) e é automático quando o
  valor bate com um reembolso a pagar (ou a soma dos da mesma pessoa), de 15 dias antes do envio a 75 depois; acao 'reembolso',
  `fin_movimentos.reembolso_id`, desfazer {reembolsos}. Na importação, se o PIX já está no extrato (pendente ou conferido como
  retirada), liga na hora. Agenda de pagamentos mostra uma linha por reembolso a pagar (os gastos soltos saem de lá).
  Decisão dela: a Cintia NÃO assinala o PIX de reembolso; a plataforma reconhece. Testes (fora do git): /home/claude/teste-reemb
  (t.mjs regras; t1/t2/t3.py telas no Chrome sem janela com Supabase de mentira em web/base-falso.js).
- CAMPOS DE ESCOLHA COM PESQUISA (2026-11-11, pedido da Juliana: "quero pesquisar e flegar a empresa em todos os campos"):
  `public/assets/busca-select.js`, ligado uma vez em app.js (`ligarBuscaNosSelects`). Todo `<select>` de empresa/cliente (id terminado
  em -emp, -empresa, -cliente ou aria-label com Empresa/Cliente) e todo select com 12 opções ou mais (menos listas de texto curto:
  hora, UF) vira um botão que abre a lista com "Digite para procurar" (sem acento, várias palavras) e a escolhida marcada (✓);
  setas, Enter e Esc funcionam. O select de verdade continua na página, invisível (`.bs-escondido`): as telas leem `.value` e ouvem
  `change` como antes, e `sel.value = x` por código atualiza o botão. Deixar de fora: `data-busca="nao"`; forçar: `data-busca="sim"`.
  Tela nova com select de empresa não precisa fazer nada. Testado no Chrome sem janela com página de teste (não com login real).
- ANALÍTICO E RECIBO DOS MENTORES (2026-12-01, script 86 rodado pelo conector no mesmo dia; pedidos da Cintia pelo WhatsApp, com print
  do cartão da Carla Hachmann). Financeiro → Mentores → Pagamento do mês. `telas/financeiro-documentos.js`; regras puras novas em
  financeiro-regras.js (`valorPorExtenso`, `numeroPorExtenso`, `mascaraDocumento`, `tipoDocumento`, `proximoNumeroRecibo`,
  `dataPorExtenso`, `duracaoTexto`, `valorDoAtendimento`, `comoPagaTexto`; testadas no Node: /home/claude/teste-recibo/regras.mjs).
  Os dois documentos abrem numa ABA NOVA (window.open no clique + document.write) no desenho A4 de relatorio-a4.css, com "Baixar o
  PDF" = imprimir → Salvar como PDF (o título da aba vira o nome do arquivo).
  (1) ANALÍTICO ("um PDF com todos os atendimentos e valores de tudo, para mandar para a Vivi na hora de pagar"): "📄 Analítico do mês
  (PDF)" no alto (todos os mentores: números, resumo por mentor e o detalhe de cada um) e "📄 Analítico" em cada cartão (só aquele
  mentor). Por mentor: situação, como recebe, nota fiscal ou recibo, dados para pagamento (cadastro, senão o que o mentor informou),
  conferência do mentor; tabela com cada turma/mentoria (linha salva no pagamento, senão a calculada) e, embaixo, cada aula e sessão
  (`itensDoMes` agora leva `detalhe`: módulo nº/título/formato; sessão nº, mentorado e com quem foi em dupla) com data, duração e valor
  (`valorDoAtendimento`; centavos de arredondamento vão para a última aula; diferença real vira linha "Ajuste: motivo"); linha salva
  sem aula achada mostra as datas guardadas; lançamentos da coordenação num grupo só no fim.
  (2) RECIBO ("alguns mentores não emitem nota, alguns não têm CNPJ; depois de marcar como pago, emitir recibo com os dados da pessoa
  para ela assinar"): só com o pagamento PAGO. Cartão sem nota fiscal no mês e sem "Emite nota fiscal" no cadastro mostra "🧾 Pago sem
  nota fiscal… Emitir recibo"; com nota (ou emite_nota) fica um botão "🧾 Recibo" discreto. Janela: número do ano (2026/001,
  `proximoNumeroRecibo` sobre todos os recibos; não muda ao gerar de novo), nome completo e CPF/CNPJ (11 ou 14 números; gravados em
  fin_mentores.nome_pagamento/documento para os próximos), quem pagou (os CNPJs de Ajustes; padrão pela conta das despesas do
  pagamento: "Sicoob Mentorei" = o CNPJ novo, senão a FSK), referente a, como foi pago (PIX com a chave do cadastro), cidade (em branco
  = linha para escrever à mão), data (padrão = pago_em) e "mostrar o valor de cada turma". Recibo: valor, "Eu, NOME, CPF nº…, declaro
  que recebi de <pagador>, CNPJ…, a importância de R$ … (por extenso)…", detalhe, pagamento, quitação, local e data por extenso, linha de
  assinatura. Guardado em `fin_pagamentos.recibo` (jsonb, script 86; o mentor não lê: meu_extrato_mentor não devolve). Depois:
  "📎 Anexar o recibo assinado" (PDF ou foto até 10 MB, pasta privada financeiro/recibos-mentores/<mês>/, `recibo.assinado`), "Ver o
  recibo assinado" (link de 10 min), "Ver ou corrigir o recibo" e "Trocar o arquivo assinado"; selos "recibo 2026/001 (assinado)".
  CONFERIR ganhou 2 cartões (financeiro-pendencias.js, pagos desde o mês antes do início): "recibos de mentores para emitir" (pago, sem
  nota fiscal do mês na plataforma e sem emite_nota) e "recibos esperando voltar assinado". Em 01/12 os 11 pagamentos pagos estão sem
  nota e nenhum cadastro tem emite_nota: quem emite nota sai da lista marcando "Emite nota fiscal" no cadastro financeiro.
  Também: a linha lançada pela coordenação com valor fechado aparece como "valor fechado" (antes "1 atendimento"); "Marcar como pago"
  ganhou a conta "Sicoob Mentorei"; o Financeiro passou a ler `perfis.whatsapp` (o "Abrir no WhatsApp" do extrato do mentor nunca
  aparecia). Testes (fora do git): /home/claude/teste-recibo (t.py no Chrome sem janela com web/teste/supabase-falso.js).
- FEEDBACK DA CINTIA NO CONFERIR (2026-12-07, script 88 rodado pelo conector no mesmo dia; prints dela pelo WhatsApp, repassados
  pela Juliana). (1) MENTORES "VALOR PROVISÓRIO" QUE NÃO SAÍA: ela salvou o cadastro dos 11 em 01/12, mas o cartão olhava só o recado
  "Valor provisório… Conferir o combinado com o mentor." das observações (carga de 30/10). Agora `F.situacaoValorMentor(c, valores)`
  (financeiro-regras.js): sem_cadastro | provisorio (recado E conferido_em vazio) | sem_valor (valor nulo e nenhum valor por turma; a
  Yngrid só tem valor por turma = ok) | ok. Cartão "N mentores parceiros com o valor para confirmar" com "Está certo" (grava
  conferido_em e tira o recado, `F.semRecadoProvisorio`) e "Abrir o cadastro"/"Completar o cadastro" (`abrirCadastroMentor`, exportada
  de financeiro-mentores.js). A janela do cadastro mostra as observações sem o recado (some do banco no próximo salvar) e o aviso
  "ainda é o provisório"; a tabela do cadastro tem o selo "provisório: confirmar". Os recados antigos NÃO foram apagados no banco.
  (2) "NÃO TEM FATURAMENTO" (turmas importadas sem cobrança): script 88 = `fin_planos.modo` aceita 'sem' + `sem_motivo`. Botão em cada
  linha do cartão "sem plano" do Conferir (com "Montar plano") e na aba Turmas e mentorias (`janelaSemFaturamento` em financeiro.js:
  outro contrato, já cobrada fora, cortesia ou outro + detalhe). O plano 'sem' não tem linhas, fica no cartão "Sem faturamento (N)" da
  aba com "Desfazer" (apaga o plano) e fica fora da Margem e da importação da planilha. Os cartões do Conferir agora aceitam vários
  botões por linha (`botoes: [{ botao, acao|href, pri }]`, `.fn-pend-botoes`). (3) MENTOR PAGO SEM NOTA: o cartão pago sem nota
  fiscal na plataforma mostra "📎 Anexar a nota fiscal" (`janelaAnexarNota` em financeiro-documentos.js: cria a nota em
  fin_notas_mentor com observacao 'Anexada pela coordenação', paga se o mês já foi pago (pago_em e pagamento_previsto = pago_em),
  senão conferida com a data da regra; arquivo em financeiro/notas-mentores/<mentor>/<mês>/; caixa "emite nota fiscal" marca o cadastro;
  avisado_em já preenchido = nenhum e-mail), "🧾 Emitir recibo" e "Não precisa de recibo" (`fin_pagamentos.recibo.dispensado` {em, por,
  motivo}; "Voltar a pedir recibo" tira; gerar recibo depois apaga o dispensado). Antes de pagar, "📎 Anexar a nota fiscal" fica na
  linha de botões do cartão. A nota tem "Ver a nota". Conferir: "N mentores pagos sem nota fiscal e sem recibo" com "Resolver" (leva
  ao mês) e "Não precisa de recibo". Analítico: "Sem recibo". (4) CONTA FIXA COM OUTRO VALOR ("imposto nunca é o mesmo valor, cartão
  também não"): "Já paguei" (Conferir) e "Marcar como paga" (Agenda de pagamentos) abrem `janelaContaPaga` (exportada de
  financeiro-pagamentos.js): valor pago (vem o previsto), dia (vem o vencimento, se já passou), conta e "Prever este valor também nos
  próximos meses" (muda fin_despesas_fixas.valor e os meses seguintes não pagos que estavam com o valor antigo). EXTRATO:
  `X.fixasParecidas` (financeiro-extrato.js) liga a saída do banco à conta fixa do mês não paga com OUTRO valor, até 12 dias do
  vencimento e na mesma conta: automática quando o texto do banco diz o que é (imposto + conta de impostos; cartão/fatura nos dois;
  tarifa + conta de tarifas, integralização com integralização) e há uma só; sugestão quando o valor está até 20% do previsto. Ao
  conferir, a despesa fica com o valor do banco (`aplicar`, `desfazer.despesa.valor` volta o previsto); a janela manual lista essas
  contas em "Despesa que já está lançada". Testes (fora do git): /home/claude/teste-fin (regras.mjs no Node; t.py e t2.py no Chrome
  sem janela com web/assets/supabase-falso.js e web/teste.html, banco em window.__DB).
- CONFERIR VÁRIOS MOVIMENTOS DO EXTRATO DE UMA VEZ (2026-12-08, sem script novo; reclamação da Cintia repassada pela Juliana: importou
  um extrato com mais de 70 movimentos e CADA "Confirmar" recarregava o Financeiro inteiro, ~20 consultas e a tela voltando ao topo).
  Financeiro → Extratos (`telas/financeiro-extratos.js`): caixinha em cada linha com sugestão + "marcar todas" no cabeçalho e a barra
  presa embaixo (`.ex-barra` em app.css) com "N marcadas · entra/sai R$" e "✓ Confirmar as N marcadas": confere uma por uma na ordem
  dos dias, refazendo a sugestão antes de cada uma (`assinatura`/`alvoDe`: se a nota/despesa sugerida já ficou com outro movimento,
  só confere se a nova sugestão for do mesmo tipo e automática; senão a linha fica com o selo "olhe de novo"; erro de gravação também
  fica com "olhe de novo" e o resto continua) e RECARREGA UMA VEZ no fim, com o resumo no alto ("Pronto: N conferidos…"). Linhas com
  a mesma nota/despesa sugerida para dois movimentos avisam. "Confirmar" avulso, a janela "Outra coisa"/"Conferir" e "Desfazer" NÃO
  recarregam mais: mudam a memória da tela e redesenham só a lista (`desenharLista`; o que foi mexido continua na lista com "(agora)"
  até sair da aba; o número da aba Extratos acompanha). `desfazer` agora volta também a memória (linhas a receber, despesas,
  reembolsos) e `refazerLigacoes` remonta notas/despesas já ligadas (inclui as partes de despesa nova dividida, que antes podiam
  voltar como sugestão). Marcadas e "olhe de novo" ficam em `MARCADOS`/`OLHAR` no módulo (sobrevivem ao redesenho). `conferirSozinho`
  devolve os ids. Teste (fora do git): /home/claude/teste-extrato (t.py no Chrome sem janela, 70 movimentos com 2 conflitos e 1 falha
  de gravação de propósito; web/assets/supabase-falso.js conta os pedidos ao banco).
- PLANO SEM NOTA FISCAL (2026-12-14, script 90 rodado pelo conector no mesmo dia; pedido da Juliana: "a Cintia precisa tirar a
  mentoria da Marcia das pendências de emissão de nota fiscal; foi uma permuta e não teve emissão de nota"). Diferente do modo 'sem'
  do script 88 (sem faturamento nenhum): `fin_planos.sem_nota` (texto = motivo, ex. "Permuta"; vazio = emite nota) mantém as linhas
  (valor, recebimento, margem, caixa, extrato), mas nenhuma pede nota. carregar() copia o motivo para cada linha (`l.sem_nota`, só na
  memória: nenhuma gravação de fin_receber manda esse campo) e `F.estado` devolve, para linha em aberto de plano sem nota, 'futuro' antes
  da data e 'sem_nota' ("Sem nota · aguardando") depois: nunca 'a_emitir'/'proximo', então sai de Emitir nota, "notas para emitir",
  "cliente sem CNPJ" e dados do tomador; o Conferir também não pede "nota emitida sem o número" dessas linhas. Em A receber a linha
  'sem_nota' aparece com o selo "Sem nota" e o motivo, a data da parcela e só o botão "Recebido" (sem Anexar PDF nem Voltar); conta no
  "a receber" da Visão geral (o rótulo perdeu o "(nota emitida)"). Plano: caixinha "Não sai nota fiscal (permuta, por exemplo)" +
  motivo em "Nota fiscal e pagamento" (a coluna só vai no salvar se existir ou se marcada); lista de planos com o selo "sem nota
  fiscal · <motivo>". DADOS (14/12): plano "Mentoria individual Marcia" (Mais Delivery, d3c2b697…) com sem_nota 'Permuta'. Os
  números 1, 2 e 3 das parcelas 1/8, 2/8 e 4/8 (recebidas; postos pela Cintia em 07/12) FICAM: decisão da Juliana ("não quero apagar
  os números da Marcia, só deixar de constar a pendência da nota fiscal; o restante precisa ficar como está para o nosso controle").
  Não mexer nessas linhas. Atenção: o PIX de R$ 1.575 da VILLA SUSHI EMPREENDIMENTOS de 25/11 está conciliado com a parcela 4/8
  (jan/2027), enquanto a 3/8 (dez) segue em aberto (avisado a ela; nada mudado). Teste da regra (fora do git): /home/claude/teste-semnota/regras.mjs.
- FUNIL DOS SEGUIDORES E FERRAMENTA SEM REPETIR (2026-12-16, script 91 rodado pelo conector no mesmo dia, com a aprovação dela;
  pedido da Juliana: pôr todas as ferramentas automatizadas no link da bio, garantir antes que quem preenche chega aos funis, e "um
  envio de ferramenta nova por semana, sem mandar repetida"). REVISÃO FEITA ANTES: as 10 ferramentas do mapa ONLINE mandavam o contato
  para Pessoa física, mas NINGUÉM ia para funil (225 pessoas, só 8 em funil, pelo Ao Vivo); 7 delas exigem a autorização "… me enviar
  conteúdos" para seguir, mas não mandavam `receber` (quer_conteudos ficava vazio); a Roda do Profissional do Futuro não pedia
  autorização. As versões antigas fora da plataforma (assertividade-mentorei, autoavaliacaomentorei, rodadalideranca, conteasuahistoria,
  autopercepcaomentorei, radarmentorei no Netlify) NÃO chegam à plataforma (Netlify Forms; duas sem formulário registrado); Autoavaliação
  do Líder do Futuro e Sua História em W só existem lá. Links públicos para a bio = https://plataforma.mentorei.com.br/ferramentas/<slug>/.
  BANCO (91): funil "Seguidores · Ferramentas gratuitas" (id ffb81394-e4e7-5478-a2eb-aa634dbdea58, clientes, ter a qui, 9h a 12h)
  criado PARADO com 11 e-mails escritos pelo Claude (boas-vindas 1 dia depois de entrar; Qual é o seu canal 3 dias depois; depois uma
  ferramenta a cada 7 dias: Comunicador, Assertivo, Roda da Vida, Gatilho, Diplomacia, Profissional do Futuro, Escada, SWOT, Meu Próximo
  Passo). `ferramentas_abertas()` (as 10) e `ferramentas_autorizacao_obrigatoria()` (as 7). registrar_pessoa_fisica de 5 argumentos:
  nas 7, quer_conteudos = sim, mas um NÃO dado antes continua NÃO (coalesce do que já estava). Gatilho `pessoas_fisicas_funil_ferramentas`
  (after insert/update de quer_conteudos ou ferramentas): quer conteúdos + fez uma das 10 + não está em descadastros + funil não
  arquivado → funil_membros (origem "Ferramenta · <a última das 10>"; funil+e-mail único). Carga: 72 viraram "quer conteúdos" e 109
  entraram no funil; ficaram fora 23 que disseram NÃO na Roda do Comunicador e as 58 que fizeram só o Profissional do Futuro.
  Testado com registros de mentira dentro de um bloco desfeito no fim. Detalhe: o 6 argumentos (Ao Vivo, Comunicador, Meu Próximo
  Passo) continua "a última resposta vale": quem desmarca depois fica com NÃO em Pessoa física, mas não sai do funil (sai pelo link).
  ENVIO: `proximoDaSequencia` e `ferramentaDoEmail` em funis-regras.js (mapa único slug → nome em `public/assets/ferramentas-publicas.js`,
  também usado por contato-ferramenta.mjs): o e-mail que leva a UMA ferramenta (botão, ou o único link de ferramenta no texto) é
  pulado para quem já tem essa ferramenta em pessoas_fisicas.ferramentas (vale para TODOS os funis, inclusive o do Ao Vivo); lib/funis.mjs
  lê a lista das pessoas devidas (e-mail em minúsculas) só se o funil tem e-mail de ferramenta. Tela dos funis: "· pula quem já fez …"
  na lista de e-mails e a explicação embaixo do link do botão. Roda do Profissional do Futuro ganhou a caixinha DESMARCADA "Quero receber
  ferramentas práticas e conteúdos…" (fora da plataforma) e manda `receber`. Testes (fora do git): /home/claude/teste-funil (regras.mjs;
  envio.mjs roda rodarFunis com Supabase e Brevo de mentira, 3 pessoas, 14 rodadas, nada repetido).
- AUTOMATIZADAS NO ARSENAL E BOTÃO LIGAR (2026-12-16, sem script novo; pedido da Juliana: "as ferramentas automatizadas junto do
  arsenal, para o mentor e o mentorado" e "todas as mensagens prontas para eu validar e apenas um botão LIGAR; eu clico e ele envia o
  primeiro disparo"). ARSENAL (`telas/arsenal.js`): aviso "N ferramentas são automatizadas" + "Ver só as automatizadas", selo ⚡ em
  cada uma, "Copiar link" (`linkParaCompartilhar`: a versão aberta, sem login) e "Enviar" em todas menos a paga (`enviavel`).
  ONLINE (ferramentas-online.js) ganhou MNT-LID-07 (Roda do Líder do Futuro, rodadalideranca.netlify.app) e MNT-MAR-05 (Sua História
  em W, conteasuahistoria.netlify.app) como externas `antiga: true` (sem `publica`: o contato não chega à plataforma; refazer as duas
  dentro da plataforma é o próximo passo) e o Radar ficou `paga: true`. MENTORADO (`telas/biblioteca.js`, menu Ferramentas): seção
  "⚡ Para fazer online" (internas: "Fazer agora"/"Fazer de novo" + "Feita em…" pelos `testes` dele; antigas: "Abrir (outra aba)";
  o Radar não aparece) antes dos PDFs; a ferramenta volta para a página Ferramentas (sessionStorage 'mentorei.voltarFerramenta').
  Na área do mentorado, ferramenta externa recebida tem "Enviar preenchida". E-MAILS: um link SOZINHO num parágrafo,
  [texto](endereço), vira BOTÃO ali mesmo (`blocosDoCorpo` → { botao }), antes da assinatura; formações ganharam preheader; o 3º
  e-mail dos clientes inativos cita o cálculo do ROI. LIGAR: cartão "Validar e LIGAR" no alto de Vendas › Funis de e-mail →
  `#/vendas/funis/ligar` (`telas/funis-ligar.js`): cada funil com os e-mails em prévia (com o nome dela), "Editar", "📩 Teste deste
  funil" e "Mandar todos os e-mails para mim como teste" (acao 'teste'; funil frio sem a conta de marketing testa pela principal),
  caixinha por funil (já vêm marcados os parados e prontos; frio sem BREVO_API_KEY_MARKETING fica "Espera…"), rodapé preso com
  quantas pessoas, quantas cabem hoje (acao 'hoje' + limites) e o botão LIGAR → confirmação → `/api/funis` acao 'ligar': liga os
  funis, põe quem está neles para agora e chama funis-fundo com `{ forcar: [ids] }` → `rodarFunis({ forcar })`: nesses funis o 1º
  e-mail sai JÁ (fora do horário e sem esperar os dias do 1º e-mail); limite por dia, descadastros e "nunca repete" continuam; o
  resto da sequência segue o ritmo do funil; `funis_estado.ligar` guarda quais funis; a tela lê o resultado (até 4 min).
  Situação em 16/12: os 8 funis PARADOS esperando o clique dela; conta de marketing do Brevo ainda sem chave (os 5 frios esperam).
  Testes (fora do git): /home/claude/teste-funil (forcar.mjs, botao.mjs, envio.mjs, regras.mjs) e /home/claude/teste-ui (t.py no
  Chrome sem janela com web/assets/supabase-falso.js e web/teste.html).

## Pendências conhecidas
- PROPOSTAS DE 2025 (19/12/2026): script 107 e carga RODADOS em 19/12 (156 propostas, 137 com cliente, 127 no histórico, 14 parecem
  repetidas, 19 a conferir; Venflor renomeada). Falta: apagar a tabela de passagem `tmp_carga_propostas` (RLS sem políticas; o
  cartão do Supabase para o drop ficou sem resposta) e a Cintia/sócias marcarem o resultado em Vendas › Relatórios › Propostas de 2025.
- PAINÉIS (18/12/2026): script 102 rodado. Próximo passo possível: blocos de outras áreas no painel das sócias (ex.: Financeiro do mês,
  Conversas esperando) e o login do consultor de vendas (papel próprio com Comercial, sem Financeiro), quando ela contratar.
- CONVERSAS (18/12/2026): script 101 rodado. Para receber mensagens falta: chip novo sem WhatsApp instalado, conta de empresa da Meta
  verificada, app da Meta com WhatsApp e Messenger, WHATSAPP_TOKEN + META_APP_SECRET + WHATSAPP_CONTA_ID na Netlify, webhook colado
  no app e "Ligar os avisos" + "Procurar páginas" em Comercial › Conversas › Canais (passo a passo na tela). Instagram precisa ser
  conta profissional ligada à página do Facebook.
- PERGUNTAS PARA A VIVI (18/12/2026, 16 itens): ela responde em Financeiro → Conferir (jeito do imposto no DRE, guia de R$ 534,93,
  4 guias sem mês, INSS 2026, Zoom, RD Station, Contabilizei, retiradas, possíveis no fluxo, receita da margem, cadastro repetido do
  Sicoob Empresarial (a resposta dela apaga), 12 notas com dúvida, clientes sem razão social).
- APROVAÇÕES (17/12/2026): script 97 rodado pelo conector no mesmo dia, com a aprovação dela (conferido: 2 tabelas com RLS, 6 funções,
  3 gatilhos, pasta privada de 20 MB, configuracoes.aprovacoes). WhatsApp oficial desligado até o chip novo, a conta da Meta e os 5
  modelos aprovados (até lá os avisos vão por e-mail).
- CONFERIDO EM 09/11 (select de verdade pelo login dela): existem as tabelas dos scripts 32, 37, 44, 46, 48, 49, 54 a 61, 63, 66, 67
  e 68, e `configuracoes.avaliacoes_escala` = 10 (script 64). Os avisos "falta rodar o script N" desses não valem mais.
- RELATÓRIO PARA A EMPRESA (2026-11-06): script 68 rodado (tabela conferida em 09/11).
- RELATÓRIO DA JORNADA (2026-11-06): script 67 rodado (tabela conferida em 09/11).
- ARQUIVOS PARA O MENTORADO (2026-11-05): script 66 rodado (tabela conferida em 09/11).
- MEU PRÓXIMO PASSO (2026-11-03): script 65 rodado (ficha MNT-LID-10 conferida no banco em 11/11).
- AVALIAÇÕES DE 0 A 10 (2026-11-03): script 64 rodado (configuracoes.avaliacoes_escala conferida em 09/11).
- TUTORIAIS (2026-10-31): script 63 rodado (tabela com os 9 cartões em 09/11), mas NENHUM VÍDEO ENVIADO ainda: falta enviar os 9 vídeos em Tutoriais → "Enviar vários vídeos de uma vez" (arquivos
  na pasta `tutorial-videos/` do worktree mentor-platform-tutorial-46c2fc, fora do git). Até lá a página avisa e a caixinha do convite
  não aparece. Próximas séries: mentorado, RH, administração. Assinatura do contrato: recomendado manter na plataforma + código por
  e-mail + PDF por e-mail (não feito).
- NOTAS FISCAIS DOS CLIENTES: importadas em 27/11/2026 pelo Claude (537 notas, só o essencial; ver "MEU DIA DO VENDEDOR"). Opcional:
  importar a mesma planilha pelo botão "Importar notas fiscais" para completar descrições e impostos de todas as notas.
  ACERTOS FEITOS em 27/11 (ela aprovou): notas do franqueado "ADS P08" passaram para "Adidas / Hope" (com CNPJ 28.782.591/0001-15,
  razão e endereço) e o cadastro vazio foi apagado; A prospectar de "Cresol Grandes Lagos PR/SP" → lista 'Cadastro repetido'; 20
  clientes antigos com nome mais fácil (Ocepar, Funpar, Funcamp, Sebrae/SC, Sicoob Unirondônia, StartSe, Cresol Instituto...).
  CADASTROS REPETIDOS: ela respondeu em 27/11 (ver "HISTÓRICO DE CONVERSAS DA EMPRESA"). Lista que tinha sido mostrada: "Sicoob Centro Norte" (sem CNPJ, contatos Eduardo e Denise,
  criado em 27/11) = provavelmente "Cooperativa de Crédito de Livre Admissão do Centro Norte Brasileiro"; "Sicoob Prudente" (André);
  "Sicoob União" e "Sicredi Tradição" (vazios); "Sicredi (cooperativa não informada)" (Beth, Simony); "Cresol/Sicoob (cooperativa
  não informada)" e "Cliente não informado" (propostas perdidas importadas pela Cintia); "Mais Delivery" × "Box Delivery";
  produtores de Holambra com CNPJ próprio ("Gradus ... Kortstee e Outros", "Jean Filipe Kortstee Ferreira") × Isidorus Flores.
  Quem vê o quê: ela conferir quem é administração com
  `select nome, email, papel, tambem_mentor from perfis where papel = 'admin' and ativo order by nome;` (devem ser só Cintia,
  Juliana, Viviane e Cláudia).
- FINANCEIRO (2026-10-30): scripts 52 e 53 rodados; ela conferir na aba Conferir os planos e despesas que vieram da planilha;
  conferir em "Ajustes" o mês de início (padrão 11/2026) e o nome do outro CNPJ; todas as etapas e scripts do Financeiro (52 a 61)
  rodados (atenção: select com head:true não acusa tabela que falta, conferir com select de verdade); falta completar o cadastro
  financeiro dos mentores (valores provisórios de R$ 187/h); HUB de inovação de Holambra fica de fora por enquanto.
  Depois da carga de 09/11 (ver "PLANILHA ATUALIZADA" no Financeiro), a aba Conferir ficou com 10 planos e 49 despesas.
  LEMBRAR A JULIANA (pedido dela, 30/10): mandar os relatórios de reembolso que faltam (Cláudia 05/02 R$ 6.570,49 e 19/03 R$ 1.489
  e R$ 1.560; Juliana março R$ 623,56; "Pix Juliana" R$ 240; "Vivi - Ju" 30/09 R$ 1.910,64) e o extrato da conta corrente
  PRINCIPAL do Sicoob 74.479-4 de 14/10 em diante (em 09/11 vieram a Unicred 13/07 a 09/11 e a Sicoob Mentorei de outubro, já
  importadas; da principal só há 01-14/10). Da Sicoob Mentorei falta novembro (a parcela 2/8 da Brasdiesel vence 16/11).
  Em 09/11 ela mandou de novo os MESMOS 11 relatórios já lançados em 30/10 (Cláudia maio duas vezes, arquivos iguais): os que faltam
  continuam faltando. Continuar lembrando até chegarem.
  FUNDO DE RESERVA: em 09/11 os 62 mil provisórios foram trocados pelos saldos da "Aplicação financeira" (RDC no Sicoob) da aba Contas
  da planilha (jan a set/2026; resgate de R$ 40.000 em 02-05/03) e, à tarde, pelo saldo do app do Sicoob: R$ 47.816,33 em 04/11/2026
  (renda fixa, 1 produto). Resolvido; atualizar quando ela mandar print ou extrato novo.
  CCS R$ 8.070 DE 07/10: RESOLVIDO em 09/11 (era a NF 599 de 17/09 para a Sicoob Confederação, encontro de 01/09 da turma CCS ·
  Gerentes de Relacionamento T1; linha avulsa a receber + movimento conferido como recebimento).
- ESCOPO DA CLÁUDIA (2026-10-28): o script 37 NUNCA tinha sido rodado (o 49 deu "relation public.entregas does not exist"): rodar o 37 e
  DEPOIS o 49 inteiro de novo (o 37 recria protege_entrega e pode_ver_entregas na versão antiga); para "Puxar do Zoom": rodar o 46, ligar as contas e acrescentar os 2 escopos
  de presença em cada app do Zoom; revisão jurídica do TERMO_RH e do novo trecho do TERMO_ALUNO. Nada testado com login real.
  09/11: 37 + 46 + 49 entregues num bloco só (nessa ordem: o minhas_trilhas do 49 lê gravacoes.senha do 46), com conferência no fim;
  naquele dia ela não lembrava a senha do Supabase no navegador do Claude (em 11/11 entrou: agora o Claude roda). O 49 liga os lembretes aos mentores (8h).
- FERRAMENTAS DA TRILHA (2026-10-28): script 48 rodado (tabela conferida em 09/11).
- CERTIFICADOS: concluído e aprovado por ela em 28/10 (as 5 etapas, certificados.mentorei.com.br com HTTPS e QR lido no celular → "Certificado válido"). Nada pendente.
- ALUNOS/GRAVAÇÕES (2026-10-27): script 44 RODADO por ela; falta rodar o 46 e ligar as 2 contas do Zoom; (opcional) reconectar o Google e colar a pasta das
  gravações em Turmas; conferir se o Workspace deixa "qualquer pessoa com o link"; revisão jurídica do TERMO_ALUNO. Nada testado com
  login real nem com a pasta real (sem acesso daqui).
- CONTRATO DE PRESTAÇÃO DE SERVIÇO DO MENTOR (feito em 30/10, script 55): MODELO PADRÃO escrito pelo Claude, sem revisão jurídica
  (ela vai refinar). Texto em `public/assets/contrato-mentor.js` (VERSAO; contratante FSK Capital Intelectual Ltda., CNPJ
  30.589.703/0001-68, Campinas/SP, A CONFIRMAR com ela; pagamento até dia 10, aviso de 30 dias, 12 meses sem atender clientes da
  Mentorei direto, 48 h de aviso: valores provisórios). Mudar o texto = mudar VERSAO (quem assinou assina de novo).
  LIBERADO em 30/10 ("pode liberar o contrato"): `LIBERADO = true` em contrato-mentor.js. A empresa contratante e os prazos
  provisórios continuam sem revisão jurídica.
  `telas/contrato.js`: mentor (papel mentor; sócias não) vê o contrato ao entrar (app.js, `contratoPendente`), assina com nome +
  CPF/CNPJ + "li e concordo" (tabela `contratos_mentor`, hora do banco, SHA-256 do texto preenchido; assinado não muda); "Ler depois"
  por 7 dias (sessionStorage na sessão + faixa no alto de toda tela); depois de 7 dias o contrato volta a cada entrada (não bloqueia).
  "Meu contrato" (mentor) e Gestão → "Contrato dos mentores" (situação de cada um, "Ver o assinado", o modelo). Financeiro →
  Mentores mostra a coluna Contrato.
  LIBERAR SEM ASSINAR (10/11/2026, pedido dela: o Juliano não conseguia usar a plataforma enquanto o contrato dele é ajustado).
  Gestão → Contrato dos mentores: "Liberar sem assinar" / "Tirar a liberação" em cada mentor. Sem script novo: grava
  `contratos_mentor.adiado_em = LIBERACAO` (2099-12-31; `liberadoSemAssinar()` em contrato-mentor.js), que o "Ler depois" do mentor
  nunca alcança. Liberado: app.js não abre o contrato nem mostra a faixa; "Meu contrato" diz que está sendo ajustado (sem formulário);
  selo "Liberado sem assinar" na Gestão e no Financeiro → Mentores. Tirar = adiado_em null + visto_em hoje (7 dias novos). Vale só
  para a VERSAO atual. Contrato ajustado só para um mentor ainda não existe (o texto é um só para todos).
- Cadastro simples (convidados das trilhas): mentor com e-mail provisório `…@pendente.mentorei.com.br`, que nunca recebe nada
  (`emailReal()` no servidor, `emailPendente()` nas telas). A administração coloca o e-mail real em Mentores → Editar dados
  (`/api/convidar` acao trocar_email) e só então manda o convite.
- Revisão das 8 ferramentas PROPOSTA; outras ferramentas online automatizadas a ligar; revisão jurídica do texto de privacidade.
- "mentorado modelo" de teste criado dentro do programa real da Brasdiesel: apagar depois dos testes.
- Funis de e-mail (2026-10-12): ela rodar o script 34; criar a conta de MARKETING do Brevo (e-mail diferente), verificar o remetente
  nela e pôr `BREVO_API_KEY_MARKETING` na Netlify (guiar clique por clique); usar junto com o RD por um mês antes de cancelar.
