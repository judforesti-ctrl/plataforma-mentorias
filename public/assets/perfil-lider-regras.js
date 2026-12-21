// "Qual é o seu perfil de líder?" (MNT-LID-11, 20/12/2026): frases, perfis, textos do laudo e contas. Arquivo puro (sem tela),
// usado pela página da ferramenta (public/ferramentas/perfil-de-lider/), pelo servidor (/api/perfil-lider: laudo por e-mail e
// cópias), pela tela da equipe (telas/perfis-lider.js) e pelo painel do RH.
// Frases e textos próprios da Mentorei, com base no Big Five (público): 5 eixos, 12 frases cada (6 para cada lado), régua de
// 7 pontos. Os 4 primeiros eixos são as 4 dicotomias do código de 4 letras (E/I, S/N, T/F, J/P, o mesmo do MBTI e do
// 16Personalities, decisão dela em 20/12/2026: a pessoa procura o tipo dela na internet e a turma se divide pelas letras); os
// nomes dos 16 perfis são da Mentorei (escolhidos por ela) e cada um tem ilustração mulher e homem. O 5º eixo (Pressão) é o
// termômetro. O 16Personalities chama de outros nomes: os deles NÃO entram aqui (são marca deles).
// Textos em linguagem neutra de gênero (verbos no lugar de adjetivos sobre a pessoa) e sem travessão (pedido dela).

// a = primeiro lado (o que soma), b = segundo lado. cor: tela escura; corImpressa: papel.
export const EIXOS = [
  { k: 'presenca', nome: 'Presença', pergunta: 'De onde vem a sua energia no trabalho?', a: { k: 'E', nome: 'Expansivo', letra: 'E', termo: 'Extroversão', dica: 'ganha energia com as pessoas' }, b: { k: 'R', nome: 'Reservado', letra: 'I', termo: 'Introversão', dica: 'ganha energia no silêncio' }, cor: '#C8F04A', corImpressa: '#6F8C0F' },
  { k: 'visao', nome: 'Visão', pergunta: 'Onde a sua atenção vai primeiro?', a: { k: 'V', nome: 'Visionário', letra: 'N', termo: 'Intuição', dica: 'olha o futuro e as possibilidades' }, b: { k: 'C', nome: 'Concreto', letra: 'S', termo: 'Sensação', dica: 'olha os fatos e o que é concreto' }, cor: '#7CC6F2', corImpressa: '#2479B0' },
  { k: 'criterio', nome: 'Critério', pergunta: 'O que pesa mais quando você decide?', a: { k: 'L', nome: 'Lógica', letra: 'T', termo: 'Pensamento', dica: 'decide pela lógica' }, b: { k: 'P', nome: 'Pessoas', letra: 'F', termo: 'Sentimento', dica: 'decide pensando nas pessoas' }, cor: '#F2B85B', corImpressa: '#B8730C' },
  { k: 'conducao', nome: 'Condução', pergunta: 'Como você conduz a entrega?', a: { k: 'N', nome: 'Planejador', letra: 'J', termo: 'Julgamento', dica: 'planeja e fecha combinados' }, b: { k: 'F', nome: 'Flexível', letra: 'P', termo: 'Percepção', dica: 'se adapta e decide no caminho' }, cor: '#FF9E8A', corImpressa: '#C2452D' },
  { k: 'pressao', nome: 'Pressão', pergunta: 'Como você reage quando a pressão aumenta?', a: { k: 'S', nome: 'Sereno' }, b: { k: 'A', nome: 'Alerta' }, cor: '#B9A6F5', corImpressa: '#6A4FC9' },
];
export const EIXO = Object.fromEntries(EIXOS.map((e) => [e.k, e]));

// 60 frases: e = eixo, l = lado para onde puxa quem concorda (a ou b). Ordem de aplicação: FRASES (misturadas abaixo).
const BANCO = {
  presenca: {
    a: ['Quando minha equipe está desanimada, meu primeiro impulso é reunir todo mundo para conversar.',
      'Penso melhor falando: muitas vezes descubro o que acho de um assunto enquanto discuto com o time.',
      'Depois de um dia cheio de reuniões e conversas, saio com mais energia do que entrei.',
      'Numa reunião em que ninguém fala, costumo ser a primeira pessoa a quebrar o gelo.',
      'Gosto de circular pela equipe e saber, de perto, como cada pessoa está.',
      'Quando chega gente nova no time, sou eu quem puxa conversa e apresenta todo mundo.'],
    b: ['Prefiro alinhar uma decisão importante numa conversa a dois do que numa reunião com o time todo.',
      'Antes de dar a minha opinião numa reunião, gosto de ouvir todo mundo e pensar com calma.',
      'Depois de um dia de muitas conversas, preciso de um tempo quieto para recarregar.',
      'Consigo pensar melhor nos problemas da equipe quando fico em silêncio, com as minhas anotações.',
      'Prefiro mandar uma mensagem bem pensada a resolver um assunto delicado no improviso, de viva voz.',
      'Nas confraternizações da equipe, prefiro conversas longas com poucas pessoas a circular por todas as rodas.'],
  },
  visao: {
    a: ['Numa reunião de metas, me pego pensando em como o time vai estar daqui a dois anos.',
      'Gosto de propor jeitos novos de fazer, mesmo quando o jeito atual está funcionando.',
      'Quando explico uma tarefa, começo pelo porquê e pelo sentido dela, antes dos detalhes.',
      'Uma ideia nova me empolga mais do que o plano para colocá-la em prática.',
      'Percebo tendências e possibilidades antes de elas aparecerem nos números.',
      'Me incomoda quando a equipe só apaga incêndio e ninguém para para pensar no futuro.'],
    b: ['Antes de levar uma ideia nova para a equipe, preciso saber exatamente como ela vai funcionar na prática.',
      'Confio mais no que já foi testado do que em promessas de algo novo.',
      'Quando explico uma tarefa, vou direto ao passo a passo, com exemplos concretos.',
      'Presto atenção aos detalhes que fazem a entrega dar certo no dia a dia.',
      'Prefiro melhorar o que já existe a começar algo do zero.',
      'Numa reunião, desconfio de ideias bonitas que ainda não têm números nem prazo.'],
  },
  criterio: {
    a: ['Quando preciso escolher quem assume um projeto, olho primeiro os resultados de cada um.',
      'Numa discussão, consigo separar o que a pessoa sente do que os fatos mostram.',
      'Prefiro uma conversa franca, mesmo que desconfortável, a deixar um problema sem nome.',
      'Uma decisão justa, para mim, é a que segue o mesmo critério para todo mundo.',
      'Quando alguém me traz um problema, minha primeira reação é buscar a causa e a solução.',
      'Consigo tomar uma decisão que desagrada o time se os fatos mostram que ela é a certa.'],
    b: ['Antes de dar um feedback difícil, penso primeiro em como a pessoa vai se sentir.',
      'Quando alguém da equipe me traz um problema, primeiro quero entender como a pessoa está.',
      'Numa decisão importante, pesa muito o efeito que ela vai ter no clima do time.',
      'Percebo rápido quando alguém da equipe não está bem, mesmo sem a pessoa dizer.',
      'Prefiro construir um acordo com o grupo, mesmo que demore mais, a decidir sem ouvir as pessoas.',
      'Uma decisão justa, para mim, leva em conta a história e o momento de cada pessoa.'],
  },
  conducao: {
    a: ['Gosto de deixar claro quem faz o quê e até quando, mesmo nas tarefas pequenas.',
      'Começo a semana com as prioridades da equipe definidas e anotadas.',
      'Me incomoda quando uma reunião termina sem decisão e sem próximo passo.',
      'Prefiro terminar uma entrega antes de começar outra.',
      'Acompanho os prazos da equipe de perto, com algum tipo de controle.',
      'Planejo com antecedência as entregas importantes, para não depender do último minuto.'],
    b: ['Delego uma tarefa mesmo antes de ter o passo a passo todo definido.',
      'Quando o plano muda no meio do caminho, me adapto rápido e sigo.',
      'Trabalho bem com várias frentes abertas ao mesmo tempo.',
      'Prefiro deixar uma decisão em aberto até ter mais informação.',
      'Muitas das minhas melhores entregas saíram perto do prazo, quando a pressão aparece.',
      'Uma agenda muito amarrada me tira a liberdade de aproveitar as oportunidades do dia.'],
  },
  pressao: {
    a: ['Depois de uma conversa tensa com alguém da equipe, consigo virar a página no mesmo dia.',
      'Num dia de crise, a equipe me procura porque consigo manter a calma.',
      'Recebo uma crítica dura, aproveito o que serve e sigo em frente.',
      'Quando algo dá errado, foco no próximo passo, sem ficar remoendo.',
      'Durmo bem mesmo em semanas de muita cobrança.',
      'Mudanças de última hora raramente tiram o meu equilíbrio.'],
    b: ['Quando a meta do mês está ameaçada, levo a preocupação para casa.',
      'Depois de uma reunião difícil, fico repassando o que eu disse e o que poderia ter dito.',
      'Uma crítica ao meu trabalho me acompanha por alguns dias.',
      'Costumo antecipar o que pode dar errado antes que aconteça.',
      'Quando várias coisas apertam ao mesmo tempo, sinto o corpo tenso e a cabeça acelerada.',
      'Antes de uma conversa importante com a equipe ou com a diretoria, fico com o coração acelerado.'],
  },
};

// Ordem fixa (igual para todo mundo): um eixo de cada vez, os lados alternando, para ninguém perceber o padrão.
export const FRASES = (() => {
  const lista = [];
  const ordemEixos = ['presenca', 'visao', 'criterio', 'conducao', 'pressao'];
  for (let i = 0; i < 6; i += 1) {
    ordemEixos.forEach((e, j) => lista.push({ e, l: (i + j) % 2 ? 'b' : 'a', t: BANCO[e][(i + j) % 2 ? 'b' : 'a'][i] }));
    ordemEixos.forEach((e, j) => lista.push({ e, l: (i + j) % 2 ? 'a' : 'b', t: BANCO[e][(i + j) % 2 ? 'a' : 'b'][i] }));
  }
  return lista;
})();
export const TOTAL = FRASES.length; // 60

// régua de 7 pontos: 1 = discordo totalmente ... 7 = concordo totalmente
export const REGUA = [
  { v: 1, rotulo: 'Discordo totalmente' }, { v: 2, rotulo: 'Discordo' }, { v: 3, rotulo: 'Discordo um pouco' },
  { v: 4, rotulo: 'Nem concordo nem discordo' },
  { v: 5, rotulo: 'Concordo um pouco' }, { v: 6, rotulo: 'Concordo' }, { v: 7, rotulo: 'Concordo totalmente' },
];
// recados no caminho (índice da frase → texto)
export const MARCOS = { 12: 'Bom ritmo! Já foi um quinto.', 24: 'Quase na metade. Continue respondendo rápido.', 30: 'Metade do caminho!', 45: 'Faltam só 15 frases.', 55: 'Reta final: mais 5.' };

// ---------------- contas ----------------
// Cada resposta vira -3 a +3 (4 = 0). Concordar com frase do lado a soma; do lado b, subtrai. Soma de -36 a +36 por eixo.
// Resultado de cada eixo = % para o lado a (0 a 100). 50 = no meio.
export function contar(respostas) {
  const soma = Object.fromEntries(EIXOS.map((e) => [e.k, 0]));
  FRASES.forEach((f, i) => {
    const r = Number(respostas[i]);
    if (!(r >= 1 && r <= 7)) return;
    soma[f.e] += f.l === 'a' ? r - 4 : 4 - r;
  });
  return EIXOS.map((e) => Math.max(0, Math.min(100, Math.round(50 + (soma[e.k] / 36) * 50))));
}

// código do resultado (vai no link do e-mail e na cópia): "62-71-45-80-30" = % para o lado a de cada eixo, na ordem de EIXOS
export const codigo = (pcts) => pcts.join('-');
export function lerCodigo(txt) {
  const m = String(txt || '').trim().match(/^(\d{1,3})-(\d{1,3})-(\d{1,3})-(\d{1,3})-(\d{1,3})$/);
  if (!m) return null;
  const v = m.slice(1).map(Number);
  return v.every((n) => n >= 0 && n <= 100) ? v : null;
}

// intensidade: até 5 pontos do meio = transita entre os dois lados; até 20 = moderado; mais = forte
export function leitura(pctA) {
  const d = Math.abs(pctA - 50);
  return { lado: pctA >= 50 ? 'a' : 'b', pct: pctA >= 50 ? pctA : 100 - pctA, nivel: d < 5 ? 'equilibrado' : d <= 20 ? 'moderado' : 'forte', distancia: d };
}

// ---------------- perfis ----------------
export const FAMILIAS = {
  NT: { nome: 'Estrategistas', letras: 'NT', cor: '#7CC6F2', corImpressa: '#2479B0', texto: 'Enxergam longe e decidem pela lógica. Levam o time para onde ainda não existe caminho, com critério.' },
  NF: { nome: 'Idealistas', letras: 'NF', cor: '#FF9E8A', corImpressa: '#C2452D', texto: 'Enxergam longe e decidem pensando nas pessoas. Mobilizam o time pelo propósito e pelo sentido do trabalho.' },
  SJ: { nome: 'Guardiões', letras: 'SJ', cor: '#F2B85B', corImpressa: '#B8730C', texto: 'Cuidam do que é concreto e gostam de combinados claros. Dão ao time base, método e constância.' },
  SP: { nome: 'Artesãos', letras: 'SP', cor: '#C8F04A', corImpressa: '#6F8C0F', texto: 'Agem no concreto e no agora. Resolvem na prática, se adaptam rápido e trazem energia para o time.' },
};
export const ORDEM_FAMILIAS = ['NT', 'NF', 'SJ', 'SP'];
// chave do perfil: Presença (E/R) + Visão (V/C) + Critério (L/P) + Condução (N/F). tipo = as 4 letras; nome = neutro (com "(a)");
// f / m = como o laudo chama quem escolheu "ela" ou "ele".
export const PERFIS = {
  EVLN: { tipo: 'ENTJ', nome: 'Dirigente', f: 'Dirigente', m: 'Dirigente', frase: 'Aponta a direção e faz o time andar junto.',
    texto: ['Você lidera apontando o rumo. Enxerga onde a equipe precisa chegar, decide com critério e organiza o caminho para que todo mundo saiba o que fazer. Em reunião, costuma ser a voz que puxa a decisão quando a conversa começa a dar voltas.',
      'O time sente segurança na sua clareza: com você, raramente fica dúvida sobre prioridade e prazo. O seu desafio é lembrar que direção clara não basta. As pessoas também precisam se sentir parte da escolha, e não só da execução.'] },
  EVLF: { tipo: 'ENTP', nome: 'Inventor(a)', f: 'Inventora', m: 'Inventor', frase: 'Acende ideias e provoca o time a pensar diferente.',
    texto: ['Você lidera provocando. Traz ideias novas, questiona o jeito de sempre e gosta de um bom debate para chegar à melhor solução. A sua energia contagia, principalmente quando o desafio é inédito e ninguém tem a resposta pronta.',
      'O time aprende muito com você e raramente fica parado no mesmo lugar. O seu desafio é transformar ideia em resultado que dura: escolher menos ideias, levar cada uma até o fim e dar à equipe tempo para executar antes da próxima novidade.'] },
  RVLN: { tipo: 'INTJ', nome: 'Planejador(a)', f: 'Planejadora', m: 'Planejador', frase: 'Desenha o caminho antes de todo mundo dar o primeiro passo.',
    texto: ['Você lidera pelo raciocínio. Pensa o futuro com calma, desenha o caminho em detalhes e decide com base em análise, não no calor da reunião. Quando apresenta um plano, ele costuma estar pronto e bem amarrado.',
      'O time confia na sua visão e na coerência das suas decisões. O seu desafio é abrir o mapa antes de ele ficar pronto: dividir o raciocínio no caminho, ouvir a equipe enquanto ainda dá para mudar e lembrar que nem todo mundo enxerga o que você já enxergou.'] },
  RVLF: { tipo: 'INTP', nome: 'Cientista', f: 'Cientista', m: 'Cientista', frase: 'Enxerga o que ninguém viu e faz as perguntas certas.',
    texto: ['Você lidera pela análise. Percebe falhas, padrões e possibilidades que passam despercebidos, e gosta de entender a fundo como as coisas funcionam antes de decidir. A sua curiosidade melhora qualquer processo em que você coloca a mão.',
      'O time valoriza a sua inteligência e a sua independência. O seu desafio é tirar a análise da cabeça e trazer para a conversa: explicar o porquê das suas conclusões, dar retorno com frequência e não esperar a solução perfeita para começar.'] },
  EVPN: { tipo: 'ENFJ', nome: 'Mobilizador(a)', f: 'Mobilizadora', m: 'Mobilizador', frase: 'Inspira o time com propósito e mostra o caminho.',
    texto: ['Você lidera inspirando. Fala do futuro de um jeito que as pessoas querem fazer parte, cuida do desenvolvimento de cada um e organiza a equipe para que o propósito vire entrega. Costuma ser a pessoa que o time procura para entender o sentido do que está fazendo.',
      'As pessoas crescem perto de você porque se sentem vistas e acreditam no que você propõe. O seu desafio é não carregar o time nas costas: ouvir também as más notícias, deixar espaço para cada um brilhar e cobrar com a mesma energia com que inspira.'] },
  EVPF: { tipo: 'ENFP', nome: 'Entusiasta', f: 'Entusiasta', m: 'Entusiasta', frase: 'Atrai pessoas, cria clima e põe o time em movimento.',
    texto: ['Você lidera pelo entusiasmo. Puxa conversa, aproxima as pessoas, enxerga o potencial de cada um e deixa o ambiente mais leve. Ideias novas e gente nova despertam o melhor de você.',
      'O time gosta de trabalhar ao seu lado e se sente à vontade para propor. O seu desafio é dar forma à energia: combinar prioridades, terminar o que começou e ter as conversas difíceis no tempo certo, sem deixar que o clima bom esconda os problemas.'] },
  RVPN: { tipo: 'INFJ', nome: 'Conselheiro(a)', f: 'Conselheira', m: 'Conselheiro', frase: 'Planta futuro nas pessoas, com calma e propósito.',
    texto: ['Você lidera pelo desenvolvimento das pessoas. Pensa longe, percebe o que cada um pode se tornar e prepara o terreno com paciência para que chegue lá. As suas conversas a dois costumam marcar quem trabalha com você.',
      'O time confia em você porque enxerga coerência entre o que você diz e o que você faz. O seu desafio é mostrar mais o que você enxerga: falar em voz alta da sua visão, defender as suas ideias nas reuniões e não esperar que as pessoas adivinhem o que você espera delas.'] },
  RVPF: { tipo: 'INFP', nome: 'Idealista', f: 'Idealista', m: 'Idealista', frase: 'Enxerga cada pessoa por vários ângulos e abre espaço para o novo.',
    texto: ['Você lidera pela escuta e pela criatividade. Percebe as diferentes formas de ver um mesmo problema, respeita o jeito de cada pessoa e encontra caminhos originais quando o padrão não funciona. Valores importam muito para você.',
      'O time se sente respeitado e livre para ser quem é. O seu desafio é transformar sensibilidade em direção: dizer com clareza o que espera, decidir quando o grupo não chega a um acordo e sustentar a decisão mesmo quando alguém fica desconfortável.'] },
  ECLN: { tipo: 'ESTJ', nome: 'Supervisor(a)', f: 'Supervisora', m: 'Supervisor', frase: 'Organiza, cobra e faz a entrega acontecer.',
    texto: ['Você lidera pela execução. Define metas claras, distribui as tarefas, acompanha de perto e não deixa a equipe perder o prazo. Quando algo precisa sair do papel, todo mundo sabe que pode contar com você.',
      'O time tem clareza do que é esperado e enxerga resultado. O seu desafio é lembrar que gente não é processo: dar espaço para outros jeitos de fazer, explicar o porquê das cobranças e reconhecer o esforço, não só a entrega.'] },
  ECLF: { tipo: 'ESTP', nome: 'Empreendedor(a)', f: 'Empreendedora', m: 'Empreendedor', frase: 'Destrava problemas na hora, com os pés no chão.',
    texto: ['Você lidera pela ação. Resolve o que aparece com rapidez e senso prático, se movimenta bem no imprevisto e não perde tempo com teoria quando a situação pede atitude. Numa crise, costuma ser a primeira pessoa a agir.',
      'O time se sente seguro porque sabe que você destrava o que trava. O seu desafio é não resolver tudo por conta própria: olhar além do próximo problema, planejar o que se repete e ensinar a equipe a destravar também, para não depender sempre de você.'] },
  RCLN: { tipo: 'ISTJ', nome: 'Inspetor(a)', f: 'Inspetora', m: 'Inspetor', frase: 'Dá base, método e confiança para o time.',
    texto: ['Você lidera pela constância. Organiza processos, cumpre o que promete, cuida da qualidade e dá à equipe um chão firme para trabalhar. O que passa por você sai bem feito e no prazo.',
      'O time confia na sua palavra e sabe o que esperar de você. O seu desafio é abrir espaço para o novo: ouvir ideias que fogem do procedimento, aceitar que nem tudo cabe num plano e falar mais sobre o que você pensa, porque a equipe nem sempre sabe o que se passa na sua cabeça.'] },
  RCLF: { tipo: 'ISTP', nome: 'Especialista', f: 'Especialista', m: 'Especialista', frase: 'Entende como tudo funciona e ajusta o que precisa.',
    texto: ['Você lidera pelo conhecimento prático. Entende a fundo como as coisas funcionam, observa antes de agir e encontra soluções simples e eficientes para problemas reais. Prefere mostrar com resultado a convencer com discurso.',
      'O time respeita a sua competência e a sua calma. O seu desafio é aparecer mais: compartilhar o que você sabe, dar retorno às pessoas com frequência e entrar nas conversas sobre o futuro da equipe, e não só nas que resolvem o problema de hoje.'] },
  ECPN: { tipo: 'ESFJ', nome: 'Agregador(a)', f: 'Agregadora', m: 'Agregador', frase: 'Conecta as pessoas e organiza o time para ninguém ficar para trás.',
    texto: ['Você lidera pela união. Conhece cada pessoa da equipe, cuida dos combinados, organiza os momentos do time e faz questão de que todo mundo esteja junto. Acolher quem chega e manter o ambiente em ordem são a sua marca.',
      'O time se sente parte de algo e amparado. O seu desafio é não confundir harmonia com ausência de conflito: ter as conversas difíceis a tempo, aceitar mudanças que mexem na rotina e não levar para o lado pessoal quando alguém discorda.'] },
  ECPF: { tipo: 'ESFP', nome: 'Comunicador(a)', f: 'Comunicadora', m: 'Comunicador', frase: 'Lidera pela proximidade e resolve no corredor.',
    texto: ['Você lidera pela proximidade. A sua equipe sabe que pode te procurar e, quando o clima pesa, é você quem junta as pessoas e destrava a conversa. Muitas vezes você resolve no corredor o que outro líder só resolveria numa reunião marcada.',
      'O time se sente à vontade e sabe que você está por perto. O seu desafio é dar contorno à leveza: transformar os combinados de corredor em combinados claros, cobrar quem precisa ser cobrado e planejar além da semana.'] },
  RCPN: { tipo: 'ISFJ', nome: 'Cuidador(a)', f: 'Cuidadora', m: 'Cuidador', frase: 'Sustenta o time com lealdade, cuidado e constância.',
    texto: ['Você lidera pela presença constante. Cuida das pessoas de forma discreta e prática, honra os compromissos e mantém a equipe estável mesmo quando tudo em volta muda. Quem trabalha com você sabe que pode contar com você.',
      'O time se sente seguro e respeitado. O seu desafio é cuidar de você também: dizer não quando precisa, pedir ajuda antes de se sobrecarregar, falar do que incomoda antes que vire peso e se abrir para mudanças que, no começo, parecem desnecessárias.'] },
  RCPF: { tipo: 'ISFP', nome: 'Artista', f: 'Artista', m: 'Artista', frase: 'Acolhe, ajuda na prática e deixa cada um ser quem é.',
    texto: ['Você lidera pelo acolhimento. Ajuda de forma concreta, respeita o ritmo de cada pessoa e cria um ambiente onde ninguém tem medo de errar. Prefere mostrar cuidado com atitudes a fazer grandes discursos.',
      'O time sente que tem em você um lugar seguro. O seu desafio é ocupar o seu lugar de liderança: dizer com clareza o que espera, dar o retorno difícil quando ele é necessário e defender as suas ideias com a mesma força com que defende as pessoas.'] },
};
export const familiaKDe = (chave) => (chave[1] === 'V' ? (chave[2] === 'L' ? 'NT' : 'NF') : (chave[3] === 'N' ? 'SJ' : 'SP'));
export const familiaDe = (chave) => FAMILIAS[familiaKDe(chave)];
// 4 letras do perfil: Presença E/I, Visão N/S, Critério T/F, Condução J/P
const LETRA = { E: 'E', R: 'I', V: 'N', C: 'S', L: 'T', P: 'F', N: 'J', F: 'P' };
export const tipoDe = (chave) => chave.split('').map((c) => LETRA[c]).join('');
export const chaveDoTipo = (tipo) => Object.keys(PERFIS).find((k) => PERFIS[k].tipo === String(tipo || '').toUpperCase()) || null;
// ordem de mostrar os 16: por grupo (NT, NF, SJ, SP)
export const ORDEM_TIPOS = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
// como o laudo fala com a pessoa: 'f' (ela), 'm' (ele) ou 'n' (neutro). Neutro mostra o nome com "(a)" e a ilustração padrão.
export const VERSAO_PADRAO = 'mulher';
export const lerGenero = (g) => (g === 'f' || g === 'm' ? g : 'n');
export const nomeDo = (P, g) => (g === 'f' ? P.f : g === 'm' ? P.m : P.nome);
export const versaoDo = (g) => (g === 'f' ? 'mulher' : g === 'm' ? 'homem' : VERSAO_PADRAO);
// ilustração: 600 px (laudo, PDF, e-mail) ou 240 px (miniatura). Caminho relativo ao site.
export const imagem = (tipo, versao = VERSAO_PADRAO, mini = false) => `/ferramentas/perfil-de-lider/img/${mini ? 'p/' : ''}${tipo}-${versao}.jpg`;

// ---------------- textos de cada lado ----------------
// comunica, falarComigo (2), liderando, liderado, forca, atencao {titulo, texto, treinar}, trabalhar, acao, ferramenta.
// Critério: feedback (como você dá) e conflito. Pressão: sobPressao e receber (como você recebe crítica).
export const LADOS = {
  E: {
    comunica: 'Você se comunica falando: pensa em voz alta, puxa conversa e gosta de resolver as coisas no diálogo, de preferência na hora.',
    falarComigo: ['Prefira uma conversa rápida a uma mensagem longa.', 'Traga o assunto para a mesa: você gosta de discutir, perguntar e chegar junto à conclusão.'],
    liderando: 'Está perto da equipe, circula, conversa e mantém a energia do grupo alta.',
    liderado: 'Uma liderança acessível, que conversa com frequência e abre espaço para você expor as suas ideias.',
    dica: 'Antes de concluir, peça a versão da pessoa e ouça até o fim.',
    forca: 'Mobilizar o grupo e quebrar o gelo nas reuniões.',
    falarEu: 'Prefiro uma conversa rápida a uma mensagem longa.',
    toque: 'falar mais do que ouvir numa reunião.',
    atencao: { titulo: 'Falar mais do que ouvir',
      texto: 'A sua facilidade de falar é uma força. Quando exagera, você ocupa o espaço da reunião, responde antes de a pessoa terminar e quem é mais quieto no time deixa de contribuir. Algumas boas ideias da equipe ficam guardadas porque não encontram brecha.',
      treinar: 'Nas próximas reuniões, fale por último. Antes de dar a sua opinião, pergunte a pelo menos duas pessoas o que elas pensam.' },
    trabalhar: 'Prefiro conversar a trocar muitas mensagens. Se for urgente, me chame.',
    acao: 'Em cada reunião desta semana, fale por último e conte quantas ideias novas aparecem antes da sua.',
    ferramenta: 'roda-do-comunicador',
  },
  R: {
    comunica: 'Você se comunica com cuidado: pensa antes de falar, prefere conversas a dois e escolhe bem as palavras, principalmente por escrito.',
    falarComigo: ['Avise o assunto antes da reunião: você contribui melhor quando tem tempo para pensar.', 'Para temas delicados, prefira uma conversa a dois a uma discussão com o grupo todo.'],
    liderando: 'Lidera com calma e profundidade, observa muito e fala quando tem algo relevante a dizer.',
    liderado: 'Uma liderança que respeita o seu tempo de reflexão e não confunde silêncio com falta de interesse.',
    dica: 'Prefira a conversa a dois, mas não deixe o retorno só por escrito: o tom de voz conta.',
    forca: 'Ouvir de verdade e falar só o que tem peso.',
    falarEu: 'Me avise o assunto antes da reunião: eu contribuo melhor quando tenho tempo para pensar.',
    toque: 'ficar em silêncio quando a minha opinião faz falta.',
    atencao: { titulo: 'Ficar pouco visível',
      texto: 'A sua discrição é uma força. Quando exagera, a equipe não sabe o que você pensa, entende o silêncio como desaprovação e as suas boas ideias ficam sem dono nas reuniões. Às vezes, outra pessoa diz o que você já tinha pensado.',
      treinar: 'Em toda reunião importante, faça pelo menos uma contribuição nos primeiros 15 minutos.' },
    trabalhar: 'Se o assunto é importante, me avise antes: eu contribuo melhor quando posso pensar.',
    acao: 'Escolha uma reunião desta semana e leve uma ideia pronta para apresentar logo no começo.',
    ferramenta: 'roda-do-comunicador',
  },
  V: {
    comunica: 'Você fala do porquê e do para onde: começa pelo sentido e pelo todo, e os detalhes vêm depois.',
    falarComigo: ['Comece pelo objetivo e pelo quadro geral; os detalhes vêm em seguida.', 'Traga ideias e possibilidades: você gosta de pensar junto sobre o que ainda não existe.'],
    liderando: 'Dá sentido ao trabalho, enxerga oportunidades e puxa a equipe para melhorar sempre.',
    liderado: 'Uma liderança que explica o propósito, aceita propostas novas e dá autonomia para experimentar.',
    forca: 'Enxergar possibilidades e dar sentido ao trabalho do time.',
    falarEu: 'Comece pelo objetivo e pelo quadro geral; os detalhes vêm depois.',
    toque: 'trouxer uma ideia nova antes de terminar a anterior.',
    atencao: { titulo: 'Ideia demais, chão de menos',
      texto: 'A sua visão é uma força. Quando exagera, a equipe recebe mais ideias do que consegue executar, as prioridades mudam antes de a última entrega terminar e quem está na operação sente que o futuro é sempre mais importante que o hoje.',
      treinar: 'Antes de lançar uma ideia nova para o time, responda: o que vamos parar de fazer para caber esta? Quem faz e até quando?' },
    trabalhar: 'Me conte o objetivo antes do passo a passo: eu trabalho melhor quando entendo o porquê.',
    acao: 'Escolha uma única ideia sua que já está no ar e transforme em plano, com responsável, prazo e primeiro passo.',
    ferramenta: 'meu-proximo-passo',
  },
  C: {
    comunica: 'Você fala com exemplos, fatos e passo a passo: prefere o que é claro e aplicável a conversas abstratas.',
    falarComigo: ['Seja específico: traga fatos, exemplos e o que precisa ser feito.', 'Ao propor algo novo, mostre como funciona na prática e qual é o primeiro passo.'],
    liderando: 'Traz a equipe para o chão, cuida da execução e garante que o combinado funcione no dia a dia.',
    liderado: 'Uma liderança que dá orientações claras, expectativas bem definidas e informações concretas.',
    forca: 'Transformar ideias em entrega e cuidar dos detalhes que fazem diferença.',
    falarEu: 'Seja específico: traga fatos, exemplos e o que precisa ser feito.',
    toque: 'disser "não dá" antes de ouvir uma ideia até o fim.',
    atencao: { titulo: 'Travar o novo',
      texto: 'O seu senso prático é uma força. Quando exagera, você descarta ideias antes de elas amadurecerem, pede números para o que ainda é uma possibilidade e a equipe deixa de propor porque já sabe a resposta: não dá.',
      treinar: 'Quando alguém trouxer uma ideia nova, faça duas perguntas antes de qualquer objeção: o que você imagina? E do que a gente precisaria para testar?' },
    trabalhar: 'Seja concreto comigo: o que precisa ser feito, para quando e com qual exemplo.',
    acao: 'Nesta semana, escolha uma ideia de alguém da equipe e combine um teste pequeno, com data, antes de decidir se vale ou não.',
    ferramenta: 'roda-profissional-futuro',
  },
  L: {
    comunica: 'Você vai direto ao ponto, com argumentos e fatos, e valoriza conversas francas e objetivas.',
    falarComigo: ['Vá direto ao ponto e traga argumentos: você respeita quem é objetivo.', 'Se discordar, traga fatos: um bom argumento muda a sua opinião.'],
    liderando: 'Decide com critério, trata todo mundo pela mesma régua e não foge das escolhas difíceis.',
    liderado: 'Uma liderança objetiva, que explica a lógica das decisões e trata todo mundo pelo mesmo critério.',
    feedback: 'Você dá feedback de forma clara e objetiva, com foco no fato e no que precisa mudar.',
    conflito: 'Num conflito, você vai aos fatos e busca resolver rápido. Lembre que a outra pessoa pode precisar ser ouvida antes de estar pronta para a solução.',
    forca: 'Decidir com critério, mesmo quando a decisão é difícil.',
    falarEu: 'Vá direto ao ponto e traga argumentos. Se discordar, traga fatos.',
    toque: 'acertar no conteúdo e pesar a mão no jeito.',
    atencao: { titulo: 'Acertar no conteúdo, errar no jeito',
      texto: 'A sua objetividade é uma força. Quando exagera, o feedback chega certo no conteúdo e duro no jeito, as pessoas sentem que só os números importam e a equipe passa a esconder problemas para não ser corrigida em público.',
      treinar: 'Antes de cada conversa difícil desta semana, escreva uma frase para abrir reconhecendo a pessoa e só depois vá aos fatos.' },
    trabalhar: 'Pode ser direto comigo. Prefiro a verdade com respeito a rodeios.',
    acao: 'Faça um reconhecimento específico por dia a alguém da equipe: o que a pessoa fez e que diferença fez.',
    ferramenta: 'roda-da-diplomacia',
  },
  P: {
    comunica: 'Você se comunica com acolhimento: presta atenção em como a pessoa está e escolhe o tom com cuidado.',
    falarComigo: ['Mostre que se importa com as pessoas envolvidas, não só com o resultado.', 'Em conversas difíceis, cuide do jeito: para você, o tom pesa tanto quanto o conteúdo.'],
    liderando: 'Cuida do clima, percebe quem não está bem e constrói decisões que o time abraça.',
    liderado: 'Uma liderança que reconhece o seu esforço, conhece você como pessoa e cuida do clima da equipe.',
    feedback: 'Você dá feedback com cuidado, escolhendo o momento e as palavras para preservar a relação.',
    conflito: 'Num conflito, você busca preservar a relação e acalmar os ânimos. Cuide para que o assunto não fique sem solução só para manter a paz.',
    forca: 'Perceber as pessoas, cuidar do clima e construir confiança.',
    falarEu: 'Cuide do jeito nas conversas difíceis: para mim, o tom pesa tanto quanto o conteúdo.',
    toque: 'adiar uma conversa difícil.',
    atencao: { titulo: 'Proteger demais',
      texto: 'O seu cuidado com as pessoas é uma das suas maiores forças. Quando exagera, ele vira adiamento: o feedback difícil fica para a semana que vem, e depois para a outra. A equipe percebe, e quem entrega bem começa a se perguntar por que o colega nunca é cobrado.',
      treinar: 'Marque o feedback na agenda, com data, como se fosse uma reunião com cliente.' },
    trabalhar: 'Quando algo não estiver bom, me fale com franqueza e com cuidado. Eu prefiro saber cedo.',
    acao: 'Escolha um feedback que você está adiando e marque a conversa na agenda para esta semana.',
    ferramenta: 'voce-e-assertivo',
  },
  N: {
    comunica: 'Você comunica com estrutura: pauta, combinados, responsáveis e prazos.',
    falarComigo: ['Combine com antecedência: mudanças de última hora tiram você do eixo.', 'Feche toda conversa com o que foi decidido, quem faz e até quando.'],
    liderando: 'Organiza o trabalho, define prioridades e acompanha os prazos de perto.',
    liderado: 'Uma liderança previsível, que combina prazos realistas e cumpre o que combina.',
    forca: 'Organizar o trabalho e cumprir prazos.',
    falarEu: 'Combine comigo com antecedência e feche cada conversa com quem faz o quê e até quando.',
    toque: 'controlar detalhes demais.',
    atencao: { titulo: 'Controlar demais',
      texto: 'A sua organização é uma força. Quando exagera, você acompanha cada detalhe, refaz o que a equipe entregou e o time passa a perguntar tudo antes de decidir. O plano fica bom, mas as pessoas não crescem.',
      treinar: 'Escolha uma tarefa que hoje passa por você e delegue dizendo o resultado esperado e o prazo, sem definir o passo a passo.' },
    trabalhar: 'Me avise com antecedência das mudanças. Com tempo, eu me organizo e entrego.',
    acao: 'Delegue nesta semana uma tarefa inteira, dizendo só o resultado esperado e o prazo, e combine um único ponto de acompanhamento.',
    ferramenta: 'escada-da-delegacao',
  },
  F: {
    comunica: 'Você comunica de um jeito dinâmico e aberto, ajustando a conversa conforme o assunto anda.',
    falarComigo: ['Traga o contexto e deixe espaço: você gosta de ajustar o caminho no meio.', 'Se o prazo é rígido, diga isso com clareza logo no começo.'],
    liderando: 'Se adapta rápido, aproveita as oportunidades e deixa a equipe à vontade para encontrar o próprio jeito.',
    liderado: 'Uma liderança que dá liberdade para escolher como fazer e não engessa a rotina.',
    forca: 'Ajustar o plano rápido quando o cenário muda.',
    falarEu: 'Traga o contexto e me deixe espaço para ajustar o caminho.',
    toque: 'deixar um combinado só na conversa.',
    atencao: { titulo: 'Combinar no improviso',
      texto: 'A sua flexibilidade ajuda o time a se adaptar rápido. O risco é que os combinados fiquem só na conversa, e para as pessoas mais planejadoras da equipe isso soa como bagunça. Entregas importantes acabam dependendo do último minuto.',
      treinar: 'Termine toda conversa de alinhamento com três respostas: o quê, quem e até quando.' },
    trabalhar: 'Me dê o resultado esperado e a liberdade para escolher o caminho.',
    acao: 'No fim de cada reunião desta semana, mande por escrito o quê, quem e até quando.',
    ferramenta: 'meu-proximo-passo',
  },
  S: {
    sobPressao: 'Sob pressão, você não trava nem fica remoendo: enxerga o próximo passo e segue em frente.',
    receber: 'Você não costuma ficar remoendo uma crítica: aproveita o que serve e transforma em ação. Isso não quer dizer que ela não mexa com você na hora.',
    forca: 'Manter o rumo quando o time mais precisa.',
    toque: 'não der a um risco o tamanho que ele tem.',
    atencao: { titulo: 'Calma que parece descaso',
      texto: 'A sua serenidade é uma força. Quando exagera, a equipe pode achar que você não percebeu o tamanho do problema, sinais de risco passam sem atenção e quem está com medo no time sente que a preocupação não foi ouvida.',
      treinar: 'Quando alguém trouxer uma preocupação, diga o risco em voz alta antes de tranquilizar: "entendo que isso pode atrasar a entrega; vamos ver o que fazer".' },
    trabalhar: 'Se eu sigo em frente rápido, não é descaso: se o assunto é grave, me diga e eu priorizo.',
    acao: 'Pergunte a duas pessoas da equipe: "tem algum risco que você enxerga e eu ainda não?"',
    ferramenta: 'swot-do-time',
  },
  A: {
    sobPressao: 'Sob pressão, você entra em estado de alerta: antecipa riscos, se dedica com intensidade e sente o peso da responsabilidade.',
    receber: 'Críticas mexem com você e ficam na cabeça por um tempo. Com espaço para digerir, você aproveita muito bem cada retorno.',
    forca: 'Antecipar riscos e trabalhar com intensidade.',
    toque: 'levar a tensão do dia para a equipe.',
    atencao: { titulo: 'Levar a tensão para o time',
      texto: 'O seu estado de alerta é uma força: você antecipa riscos que ninguém viu. Quando exagera, a tensão aparece no tom de voz e nas mensagens, a equipe sente a pressão em dobro e você gasta energia demais com o que ainda nem aconteceu.',
      treinar: 'Antes de reagir a um problema, espere 10 minutos e responda por escrito: o que aconteceu, o que depende de mim e qual é o próximo passo.' },
    trabalhar: 'Quando houver uma crítica, prefiro receber com calma e a dois, com tempo para pensar.',
    acao: 'Nesta semana, crie uma pausa de 10 minutos antes de responder qualquer mensagem tensa.',
    ferramenta: 'gatilho-reacao-escolha',
  },
};

// quem fica no meio de um eixo (até 5 pontos do centro)
export const EQUILIBRADO = {
  presenca: 'Você transita entre os dois lados: conversa bem em grupo e também valoriza o tempo quieto para pensar. Use isso para escolher, em cada situação, o que a equipe precisa de você.',
  visao: 'Você transita entre a visão de futuro e o pé no chão. Isso ajuda a traduzir ideias em plano e a dar sentido ao que é rotina.',
  criterio: 'Você transita entre a lógica e as pessoas: pesa os fatos e o efeito no time. O cuidado é não ficar em cima do muro nas decisões difíceis.',
  conducao: 'Você transita entre planejar e improvisar: organiza o que é importante e se adapta quando precisa.',
  pressao: 'Você transita entre a calma e o alerta: percebe os riscos sem perder o equilíbrio na maior parte do tempo.',
};

// ferramentas do arsenal indicadas (slug da página → nome); o link é /ferramentas/<slug>/
export const FERRAMENTAS_INDICADAS = {
  'roda-do-comunicador': { nome: 'Roda do Comunicador Influente', porque: 'para olhar com calma as suas habilidades de comunicação' },
  'meu-proximo-passo': { nome: 'Plano de Ação: Meu Próximo Passo', porque: 'para transformar uma intenção em ação com data' },
  'roda-profissional-futuro': { nome: 'Roda do Profissional do Futuro', porque: 'para olhar a sua abertura ao novo e à inovação' },
  'roda-da-diplomacia': { nome: 'Roda da Diplomacia', porque: 'para cuidar do jeito, além do conteúdo, nas suas relações' },
  'voce-e-assertivo': { nome: 'Você é Assertivo?', porque: 'para treinar o equilíbrio entre cuidar da relação e dizer o que precisa ser dito' },
  'escada-da-delegacao': { nome: 'Escada da Delegação', porque: 'para combinar com cada pessoa quanta autonomia ela tem' },
  'swot-do-time': { nome: 'SWOT do Time', porque: 'para enxergar, junto com a equipe, os riscos e as oportunidades' },
  'gatilho-reacao-escolha': { nome: 'Gatilho–Reação–Escolha', porque: 'para criar uma pausa entre o que acontece e a sua resposta' },
};

export const PARA_QUEM_NAO_LIDERA = 'Ainda não lidera uma equipe? Leia "equipe" como as pessoas com quem você trabalha e "liderar" como conduzir um projeto, uma reunião ou um grupo. O laudo fala do jeito de liderar que você já tem no dia a dia.';
export const AVISO = 'Este laudo é uma ferramenta de autoconhecimento e de conversa, criada pela Mentorei para o desenvolvimento de líderes. Não é um teste psicológico e não serve para selecionar, promover ou desligar ninguém. Ele mostra preferências, não limites: todo mundo usa os dois lados de cada eixo, conforme a situação.';

// ---------------- laudo ----------------
// recebe as 5 porcentagens (lado a de cada eixo) e devolve tudo o que a tela, o PDF, o e-mail e o RH mostram.
// opcoes.genero: 'f' (ela), 'm' (ele) ou vazio (neutro): muda só o nome do perfil e a ilustração.
export function laudo(pcts, opcoes = {}) {
  const genero = lerGenero(opcoes.genero);
  const eixos = EIXOS.map((e, i) => {
    const l = leitura(pcts[i]);
    const lado = e[l.lado], outro = e[l.lado === 'a' ? 'b' : 'a'];
    return { ...e, pctA: pcts[i], ...l, ladoK: lado.k, ladoNome: lado.nome, outroNome: outro.nome,
      letra: lado.letra || '', termo: lado.termo || '', dica: lado.dica || '', outraLetra: outro.letra || '', outroTermo: outro.termo || '' };
  });
  const por = Object.fromEntries(eixos.map((x) => [x.k, x]));
  const chave = ['presenca', 'visao', 'criterio', 'conducao'].map((k) => por[k].ladoK).join('');
  const perfil = PERFIS[chave];
  const famK = familiaKDe(chave);
  const familia = FAMILIAS[famK];
  const T = (k) => LADOS[por[k].ladoK];
  // eixos do mais marcado para o menos marcado (empate: a ordem de EIXOS)
  const ordem = [...eixos].sort((x, y) => y.distancia - x.distancia);
  const quatro = ordem.filter((x) => x.k !== 'pressao');
  const rotulo = (x) => (x.letra ? `${x.letra} · ${x.termo}` : `${x.nome} · ${x.ladoNome}`);

  // pontos de atenção: os 2 eixos mais marcados; o Alerta entra como 3º quando passa do meio e não está entre os 2
  const atencao = ordem.slice(0, 2).map((x) => ({ eixo: x.nome, lado: x.ladoNome, rotulo: rotulo(x), ...LADOS[x.ladoK].atencao, k: x.ladoK }));
  if (por.pressao.ladoK === 'A' && por.pressao.nivel !== 'equilibrado' && !atencao.some((a) => a.k === 'A')) {
    atencao.push({ eixo: por.pressao.nome, lado: por.pressao.ladoNome, rotulo: rotulo(por.pressao), ...LADOS.A.atencao, k: 'A' });
  }

  const falarComigo = [...quatro.map((x) => LADOS[x.ladoK].falarComigo[0]), LADOS[quatro[0].ladoK].falarComigo[1]];
  const indicada = atencao.map((a) => LADOS[a.k].ferramenta).find(Boolean);
  const chaveComp = [chave[0], chave[1] === 'V' ? 'C' : 'V', chave[2] === 'L' ? 'P' : 'L', chave[3]].join('');
  const complemento = PERFIS[chaveComp];
  const tipo = perfil.tipo;
  const versao = versaoDo(genero);

  return {
    chave, tipo, genero, versao, perfil, nome: nomeDo(perfil, genero), familia, familiaK: famK, eixos, ordem,
    img: imagem(tipo, versao), mini: imagem(tipo, versao, true),
    // as 4 letras com as porcentagens, na ordem E/I, N/S, T/F, J/P (para o alto do laudo e para dividir a turma)
    letras: eixos.slice(0, 4),
    termometro: por.pressao,
    frase: perfil.frase,
    resumo: `${perfil.frase} Grupo dos ${familia.nome}: ${familia.texto.charAt(0).toLowerCase()}${familia.texto.slice(1)}`,
    // quem fica no meio de um eixo não ganha o texto de um lado só (o EQUILIBRADO já fala disso), salvo se sobrar nenhum
    comunica: (() => { const ks = ['presenca', 'criterio', 'visao'].filter((k) => por[k].nivel !== 'equilibrado'); return (ks.length ? ks : ['presenca', 'criterio', 'visao']).map((k) => T(k).comunica); })(),
    falarComigo,
    liderando: quatro.map((x) => LADOS[x.ladoK].liderando),
    liderado: quatro.slice(0, 3).map((x) => LADOS[x.ladoK].liderado),
    feedbackDar: [T('criterio').feedback, T('presenca').dica],
    feedbackReceber: T('pressao').receber,
    pressao: [T('pressao').sobPressao, T('criterio').conflito],
    forcas: ordem.map((x) => LADOS[x.ladoK].forca),
    atencao,
    trabalhar: ordem.map((x) => LADOS[x.ladoK].trabalhar),
    // página "Como trabalhar comigo": em primeira pessoa, para a pessoa mostrar à equipe e à liderança
    comigo: {
      falar: quatro.slice(0, 3).map((x) => LADOS[x.ladoK].falarEu),
      combinados: ordem.slice(0, 4).map((x) => LADOS[x.ladoK].trabalhar),
      contar: ordem.slice(0, 3).map((x) => LADOS[x.ladoK].forca),
      toque: atencao.map((a) => LADOS[a.k].toque),
    },
    plano: [
      { quando: 'Semanas 1 e 2', texto: LADOS[atencao[0].k].acao },
      { quando: 'Semanas 2 e 3', texto: LADOS[atencao[1].k].acao },
      { quando: 'Semana 4', texto: 'Mostre a página "Como trabalhar comigo" para alguém da equipe ou para a sua liderança e pergunte: o que você acrescentaria? O que você já tinha percebido?' },
    ],
    equilibrados: eixos.filter((x) => x.nivel === 'equilibrado').map((x) => ({ eixo: x.letra ? `${x.a.letra} ou ${x.b.letra}` : x.nome, texto: EQUILIBRADO[x.k] })),
    indicada: indicada ? { slug: indicada, ...FERRAMENTAS_INDICADAS[indicada] } : null,
    complemento: { ...complemento, chave: chaveComp, img: imagem(complemento.tipo, versao, true) },
  };
}

// texto curto de cada eixo para listas, e-mail e Excel: "E 62% (Extroversão)" e "Pressão: 70% Sereno"
export const linhaEixo = (x) => (x.a.letra
  ? (x.nivel === 'equilibrado' ? `${x.a.letra} ${x.pctA}% e ${x.b.letra} ${100 - x.pctA}% (no meio: ${x.a.termo} e ${x.b.termo})` : `${x.letra} ${x.pct}% (${x.termo})`)
  : `${x.nome}: ${x.nivel === 'equilibrado' ? `no meio (${x.pctA}% ${x.a.nome}, ${100 - x.pctA}% ${x.b.nome})` : `${x.pct}% ${x.ladoNome}`}`);
