// Gestão › Lançamentos: o LANÇAMENTO DE EXEMPLO (pedido da Juliana, 19/12/2026: "dá pra deixar um modelo de exemplo também, pra eu
// poder mostrar pras minhas sócias como vai funcionar?"). Pessoas e números inventados, com as datas contadas a partir de hoje.
// O exemplo é um lançamento de verdade no banco (lancamentos.config.exemplo), então dá para clicar e mexer em tudo. O que mexeria
// fora do lançamento fica dentro dele: gastos e tarefas em config.exemplo (não vão para o Financeiro nem para o Checklist), as pastas
// do Drive são de mentira (miniaturas desenhadas aqui) e nada vai para Aprovações, Vendas ou a Meta.
// Puro (sem imports): usado pela tela ("Começar o exemplo de novo") e pelo Node, para criar o primeiro exemplo pelo banco.

const novoId = () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); }));

export const NOME_EXEMPLO = 'Exemplo · Formação de Mentores';

// dia (AAAA-MM-DD) n dias depois de hoje; e o instante às h horas de Brasília desse dia
const somar = (hoje, n) => { const d = new Date(`${hoje}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const instante = (hoje, n, h = 10) => `${somar(hoje, n)}T${String(h + 3).padStart(2, '0')}:00:00.000Z`;

// equipe = perfis da administração ativos ({id, nome, email, tambem_mentor}); hoje = AAAA-MM-DD de Brasília
export function montarExemplo({ equipe = [], hoje }) {
  const dia = (n) => somar(hoje, n);
  const iso = (n, h) => instante(hoje, n, h);
  const pelo = (nome) => (equipe.find((p) => String(p.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith(nome)) || {}).id || null;
  const socias = equipe.filter((p) => p.tambem_mentor);
  const s = (i) => (socias[i % Math.max(1, socias.length)] || {}).id || null;
  const CLAU = pelo('claudia') || s(0), JU = pelo('juliana') || s(1), VIVI = pelo('viv') || s(2);
  const CIN = pelo('cintia') || (equipe.find((p) => !p.tambem_mentor) || {}).id || null;
  const lancId = novoId();

  const lancamento = {
    id: lancId, slug: `exemplo-${lancId.slice(0, 8)}`, nome: NOME_EXEMPLO, produto: 'Formação de Mentores Mentorei (exemplo)', situacao: 'no_ar',
    meta_alunos: 20, preco: 15000, preco_extra: 6900, nome_extra: 'Imersão em São Paulo (opcional)', inicio_turma: dia(12),
    site_url: 'https://sejamentor.mentorei.com.br', empresa_id: null, grupo_checklist: null, prefixo_anuncios: 'FM', verba_anuncios: 3000,
    marcos: [
      { id: 'm1', titulo: 'Listas das sócias e convites', de: dia(-24), ate: dia(-18), tipo: 'acao' },
      { id: 'm2', titulo: 'Antessala no ar', de: dia(-20), ate: dia(11), tipo: 'aquecimento' },
      { id: 'm3', titulo: 'Gravações e agendas fechadas', de: dia(-17), ate: dia(-11), tipo: 'acao' },
      { id: 'm4', titulo: 'SDR marca as entrevistas', de: dia(-14), ate: dia(-3), tipo: 'acao' },
      { id: 'm5', titulo: 'Decidir se tem o Zoom das três sócias', de: dia(-4), ate: dia(-4), tipo: 'decisao' },
      { id: 'm6', titulo: 'Entrevistas de seleção', de: dia(-7), ate: dia(4), tipo: 'acao' },
      { id: 'm7', titulo: 'Zoom das três sócias, 20h', de: dia(2), ate: dia(2), tipo: 'evento' },
      { id: 'm8', titulo: 'Matrículas', de: dia(-5), ate: dia(11), tipo: 'acao' },
      { id: 'm9', titulo: 'Começa a turma', de: dia(12), ate: dia(12), tipo: 'chegada' }],
    drive: {
      exemplo: true, pasta: { id: 'ex-raiz' }, reels: { id: 'ex-reels' }, videos: { id: 'ex-videos' }, artes: { id: 'ex-artes' }, materiais: { id: 'ex-materiais' },
      dona: 'contato@mentorei.com.br',
      acesso: equipe.map((p) => ({ email: p.email || '', nome: p.nome, ok: true })).filter((a) => a.email),
    },
    config: {
      hashtag: '#sejamentor',
      exemplo: {
        criado_em: new Date().toISOString(),
        despesas: [
          { id: 'g1', data: dia(-4), descricao: 'Edição e legendas dos reels', valor: 600, categoria: 'marketing', pago_em: dia(-4) },
          { id: 'g2', data: dia(-8), descricao: 'HeyGen, plano do mês', valor: 158, categoria: 'ferramentas', pago_em: dia(-8) },
        ],
        tarefas: [
          { id: 't1', titulo: 'Fechar a lista de 15 a 20 nomes e mandar os convites', prazo: dia(-18), situacao: 'feita', feita_em: iso(-19), responsaveis: [CLAU, JU, VIVI].filter(Boolean), responsaveis_nomes: ['Cláudia', 'Juliana', 'Viviane'] },
          { id: 't2', titulo: 'Preparar o roteiro da entrevista de seleção', prazo: dia(-1), situacao: 'aberta', responsaveis: [JU].filter(Boolean), responsaveis_nomes: ['Juliana'] },
          { id: 't3', titulo: 'Preparar o contrato e o link de pagamento', prazo: dia(2), situacao: 'aberta', responsaveis: [CIN].filter(Boolean), responsaveis_nomes: ['Cintia'] },
          { id: 't4', titulo: 'Mensagem de boas-vindas para quem se matricular', prazo: dia(6), situacao: 'aberta', responsaveis: [CLAU].filter(Boolean), responsaveis_nomes: ['Cláudia'] },
          { id: 't5', titulo: 'Conferir o formulário do site e o aviso de novo candidato', prazo: dia(-12), situacao: 'feita', feita_em: iso(-12), responsaveis: [JU].filter(Boolean), responsaveis_nomes: ['Juliana'] },
        ],
      },
    },
    licoes: {},
  };

  // pessoas inventadas (sem WhatsApp nem e-mail: nenhum clique do exemplo manda mensagem para alguém de verdade)
  const pessoas = [];
  let n = 0;
  const P = (nome, socia, etapa, extra = {}) => {
    n++;
    const { etapas = {}, ...resto } = extra;
    pessoas.push({ id: novoId(), lancamento_id: lancId, nome, socia_id: socia, origem: socia ? 'lista' : 'site', etapa, whatsapp: null,
      objecoes: [], utm: {}, na_antessala: false, contrato_assinado: false, criado_em: iso(-12 + (n % 6)), ...resto, etapas: { [etapa]: iso(-2), ...etapas } });
  };
  P('Renata Albuquerque', CLAU, 'matriculada', { pago_em: dia(-1), pagamento: 'pix', imersao: true, contrato_assinado: true, profissao: 'Diretora de RH', criado_em: iso(-14), etapas: { convidada: iso(-14), interessada: iso(-12), entrevista_marcada: iso(-10), entrevistada: iso(-7), aprovada: iso(-7), matriculada: iso(-5) } });
  P('Marcos Teixeira', JU, 'matriculada', { pagamento: 'cartao', parcelas: 10, contrato_assinado: true, profissao: 'Gerente comercial', criado_em: iso(-13), etapas: { convidada: iso(-13), interessada: iso(-11), entrevista_marcada: iso(-8), entrevistada: iso(-4), aprovada: iso(-4), matriculada: iso(-3) } });
  P('Helena Prado', VIVI, 'aprovada', { profissao: 'Controller', etapas: { convidada: iso(-11), interessada: iso(-8), entrevista_marcada: iso(-6), entrevistada: iso(-2), aprovada: iso(-2) } });
  P('Sérgio Lacerda', CLAU, 'entrevista_marcada', { entrevista_em: iso(-1, 15), entrevistador_id: CLAU, etapas: { convidada: iso(-9), interessada: iso(-5), entrevista_marcada: iso(-3) } });
  P('Patrícia Moura', JU, 'entrevista_marcada', { entrevista_em: iso(2, 9), entrevistador_id: JU, na_antessala: true, etapas: { convidada: iso(-8), interessada: iso(-3), entrevista_marcada: iso(-1) } });
  P('Eduardo Bastos', VIVI, 'entrevista_marcada', { entrevista_em: iso(3, 14), entrevistador_id: VIVI, etapas: { convidada: iso(-8), interessada: iso(-2), entrevista_marcada: iso(-1) } });
  P('Luciana Faria', CLAU, 'interessada', { na_antessala: true, etapas: { convidada: iso(-7), interessada: iso(-3) } });
  P('Rodrigo Nunes', JU, 'interessada', { na_antessala: true, etapas: { convidada: iso(-6), interessada: iso(-1) } });
  P('Camila Rezende', JU, 'interessada', { objecoes: ['tempo'], objecao_texto: 'Fim de ano está corrido, mas quero entender as datas.', etapas: { convidada: iso(-5), interessada: iso(0) } });
  P('Fernanda Lins', null, 'interessada', { utm: { origem: 'instagram', campanha: 'fm-captacao', conteudo: 'FM-R01' }, profissao: 'Gerente de agência', criado_em: iso(-1), etapas: { interessada: iso(-1) } });
  P('Gustavo Pires', null, 'interessada', { utm: { origem: 'instagram', campanha: 'fm-captacao', conteudo: 'FM-R03' }, profissao: 'Coordenador de operações', criado_em: iso(0, 9), etapas: { interessada: iso(0, 9) } });
  P('Aline Duarte', null, 'interessada', { utm: { origem: 'google', campanha: 'fm-busca' }, criado_em: iso(-2), etapas: { interessada: iso(-2) } });
  P('Tatiana Gouveia', CLAU, 'convidada', { etapas: { convidada: iso(-4) } });
  P('Ricardo Sampaio', CLAU, 'convidada', { etapas: { convidada: iso(-3) } });
  P('Beatriz Fontes', JU, 'convidada', { etapas: { convidada: iso(-1) } });
  P('Otávio Ramos', JU, 'convidada', { etapas: { convidada: iso(-1) } });
  P('Marina Couto', VIVI, 'convidada', { etapas: { convidada: iso(0) } });
  P('Júlio Vasques', VIVI, 'convidada', { etapas: { convidada: iso(0) } });
  P('Cristina Mello', CLAU, 'agora_nao', { motivo: 'Vai trocar de emprego no mês que vem', voltar_em: dia(120), objecoes: ['momento'], etapas: { convidada: iso(-12), interessada: iso(-10), entrevista_marcada: iso(-8), entrevistada: iso(-6), agora_nao: iso(-6) } });
  P('André Quintela', JU, 'agora_nao', { motivo: 'Achou caro para agora', voltar_em: dia(60), objecoes: ['preco', 'empresa'], objecao_texto: 'Se a empresa pagar metade, eu entro.', etapas: { convidada: iso(-11), interessada: iso(-9), agora_nao: iso(-8) } });
  for (const [nome, socia] of [['Simone Carvalho', CLAU], ['Paulo Henrique Dias', CLAU], ['Larissa Antunes', JU], ['Felipe Moraes', JU], ['Vanessa Rocha', JU], ['Daniel Prates', JU], ['Mônica Ferraz', VIVI]]) P(nome, socia, 'a_convidar');

  const decisoes = [
    ['Quem vai ser o SDR?', 'O SDR entra depois da primeira mensagem da sócia e marca as entrevistas.', -1],
    ['Quem entrevista quem vem das redes, da Antessala e das indicações?', 'A lista de cada sócia é entrevistada pela própria sócia. A outra trilha ainda não tem dona.', 2],
    ['Qual é o desconto no PIX à vista?', 'Sugestão: 10%.', 3],
    ['O parcelamento em até 10x no cartão é sem juros?', null, 3],
    ['Data, local e noites de hotel da imersão em São Paulo', 'A imersão é opcional, R$ 6.900, entre o 3º e o 4º mês.', 8],
    ['Quem faltar a um encontro recebe a gravação?', null, 9],
  ].map(([pergunta, detalhe, prazo], i) => ({ id: novoId(), lancamento_id: lancId, pergunta, detalhe, prazo: dia(prazo), situacao: 'aberta', ordem: i + 1, dona_id: [JU, CLAU, VIVI][i % 3] }))
    .concat([{ id: novoId(), lancamento_id: lancId, pergunta: 'Qual é o horário dos encontros online?', detalhe: null, prazo: dia(-6), situacao: 'decidida', ordem: 7,
      decisao: 'Última terça do mês, das 8h às 11h.', decidido_em: iso(-6, 17), decidido_por: CLAU, dona_id: CLAU }]);

  const peca = (pasta, titulo, driveId, codigo, situacao, responsavel_id, criadoN = -5) => ({ id: novoId(), lancamento_id: lancId, pasta, titulo, drive_id: driveId, codigo, situacao, responsavel_id, criado_em: iso(criadoN) });
  const pecas = [
    peca('reels', 'Os erros', 'ex-r1', 'FM-R01', 'publicado', CLAU, -7),
    peca('reels', 'Os vinte anos', 'ex-r2', 'FM-R02', 'publicado', JU, -5),
    peca('reels', 'A Caixa', 'ex-r3', 'FM-R03', 'pronto', CLAU, -3),
    peca('reels', 'Convite das três sócias', null, 'FM-R04', 'gravar', VIVI, -1),
    peca('artes', 'Carrossel Os 3 erros', 'ex-a1', 'FM-A01', 'publicado', JU, -4),
    peca('materiais', 'Apresentação da Formação', 'ex-m1', null, 'pronto', JU, -6),
  ];
  const idPeca = (codigo) => (pecas.find((p) => p.codigo === codigo) || {}).id || null;

  const post = (o) => ({ id: novoId(), lancamento_id: lancId, patrocinado: false, numeros: {}, numeros_origem: 'manual', link: null, ...o });
  const posts = [
    post({ peca_id: idPeca('FM-R01'), rede: 'meta', patrocinado: true, titulo: 'FM-R01 · Os erros', publicado_em: dia(-5), numeros: { alcance: 18420, visualizacoes: 31200, cliques: 412, gasto: 486.3, cadastros: 2 } }),
    post({ peca_id: idPeca('FM-R03'), rede: 'meta', patrocinado: true, titulo: 'FM-R03 · A Caixa', publicado_em: dia(-2), numeros: { alcance: 7250, visualizacoes: 11900, cliques: 168, gasto: 212.9, cadastros: 1 } }),
    post({ peca_id: idPeca('FM-R01'), rede: 'instagram', titulo: 'Os erros (perfil da Mentorei)', publicado_em: dia(-6), numeros: { alcance: 4120, visualizacoes: 6800, curtidas: 212, comentarios: 31, compartilhamentos: 44, salvos: 58 } }),
    post({ peca_id: idPeca('FM-R02'), rede: 'instagram', titulo: 'Os vinte anos (parceria com a Cláudia)', publicado_em: dia(-3), numeros: { alcance: 21870, visualizacoes: 39500, curtidas: 1340, comentarios: 96, compartilhamentos: 310, salvos: 402 } }),
    post({ peca_id: idPeca('FM-A01'), rede: 'linkedin', titulo: 'Carrossel Os 3 erros', publicado_em: dia(-1), numeros: { alcance: 2310, curtidas: 88, comentarios: 14, compartilhamentos: 9 } }),
    post({ rede: 'antessala', titulo: 'Boas-vindas das três sócias (vídeo)', publicado_em: dia(-15), responsavel_id: CIN }),
    post({ rede: 'antessala', titulo: 'Cláudia: a primeira mentoria que deu errado', publicado_em: dia(1), responsavel_id: CIN }),
    post({ rede: 'antessala', titulo: 'Juliana: o mapa de uma página', publicado_em: dia(5), responsavel_id: CIN }),
  ];

  const visitas = [];
  const origens = [['instagram', 'fm-captacao', 'FM-R01', 0.42], ['l.instagram.com', '', '', 0.18], ['google', 'fm-busca', '', 0.14], ['direto', '', '', 0.12], ['whatsapp', '', '', 0.08], ['instagram', 'fm-captacao', 'FM-R03', 0.06]];
  for (let i = -20; i <= 0; i++) {
    const total = Math.round(40 + (i + 20) * 7 + (i % 3 === 0 ? 25 : 0));
    for (const [origem, campanha, conteudo, parte] of origens) visitas.push({ lancamento_id: lancId, dia: dia(i), evento: 'visita', pagina: '/', origem, campanha, conteudo, n: Math.max(1, Math.round(total * parte)) });
    visitas.push({ lancamento_id: lancId, dia: dia(i), evento: 'visita', pagina: '/ficha', origem: 'sejamentor.mentorei.com.br', campanha: '', conteudo: '', n: Math.max(1, Math.round(total * 0.09)) });
    visitas.push({ lancamento_id: lancId, dia: dia(i), evento: 'clique', pagina: 'Quero estruturar meu programa', origem: '', campanha: '', conteudo: '', n: Math.max(1, Math.round(total * 0.11)) });
    visitas.push({ lancamento_id: lancId, dia: dia(i), evento: 'clique', pagina: 'Falar no WhatsApp', origem: '', campanha: '', conteudo: '', n: Math.max(1, Math.round(total * 0.04)) });
  }
  return { lancamento, pessoas, pecas, posts, decisoes, visitas };
}

// Ao gravar várias linhas de uma vez, o banco recebe as mesmas colunas em todas: a coluna que falta numa linha vira vazia (não o
// padrão do banco). Por isso cada linha ganha todas as colunas do lote, com o padrão das que não aceitam vazio.
const PADROES = { na_antessala: false, contrato_assinado: false, objecoes: [], utm: {}, etapas: {}, patrocinado: false, numeros: {}, numeros_origem: 'manual' };
export function linhasIguais(linhas) {
  const cols = [...new Set(linhas.flatMap((r) => Object.keys(r)))];
  return linhas.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] !== undefined ? r[c] : (c in PADROES ? PADROES[c] : null)])));
}

// ---------- as pastas do Drive do exemplo (de mentira) ----------
const capa = (t, c1, c2) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><text x="24" y="190" font-family="Arial" font-weight="700" font-size="30" fill="#EFE4CF">${t}</text><text x="24" y="226" font-family="Arial" font-size="16" fill="#C8AE7C">exemplo</text></svg>`)}`;
export function arquivosExemplo(pasta, hoje) {
  const iso = (n, h) => instante(hoje, n, h);
  const tudo = {
    reels: [
      { id: 'ex-r3', nome: 'A Caixa (Cláudia) final.mp4', mime: 'video/mp4', tamanho: 68400000, criado: iso(-3), quem: 'Cláudia', miniatura: capa('A Caixa', '#091216', '#1C3139'), duracao: 30 },
      { id: 'ex-r2', nome: 'Os vinte anos legendado.mp4', mime: 'video/mp4', tamanho: 54200000, criado: iso(-5), quem: 'Juliana', miniatura: capa('Os vinte anos', '#1C3139', '#6B5330'), duracao: 42 },
      { id: 'ex-r1', nome: 'Os erros legendado.mp4', mime: 'video/mp4', tamanho: 61800000, criado: iso(-7), quem: 'Juliana', miniatura: capa('Os erros', '#6B5330', '#091216'), duracao: 38 },
      { id: 'ex-r5', nome: 'Stories selfie Vivi.mov', mime: 'video/quicktime', tamanho: 22100000, criado: iso(0), quem: 'Viviane', miniatura: capa('Stories Vivi', '#9C7D4C', '#1C3139'), duracao: 18 },
    ],
    videos: [
      { id: 'ex-v1', nome: 'Vídeo da página (versão final).mp4', mime: 'video/mp4', tamanho: 212000000, criado: iso(-9), quem: 'Juliana', miniatura: capa('Vídeo da página', '#091216', '#9C7D4C'), duracao: 274 },
      { id: 'ex-v2', nome: 'Boas-vindas da Antessala.mp4', mime: 'video/mp4', tamanho: 98000000, criado: iso(-16), quem: 'Cláudia', miniatura: capa('Boas-vindas', '#1C3139', '#091216'), duracao: 95 },
    ],
    artes: [
      { id: 'ex-a1', nome: 'Carrossel 3 erros.pdf', mime: 'application/pdf', tamanho: 3100000, criado: iso(-4), quem: 'Juliana', miniatura: capa('3 erros', '#1C3139', '#C8AE7C') },
      { id: 'ex-a2', nome: 'Card Método aberto.png', mime: 'image/png', tamanho: 820000, criado: iso(-2), quem: 'Juliana', miniatura: capa('Método', '#091216', '#C8AE7C') },
    ],
    materiais: [{ id: 'ex-m1', nome: 'Apresentação Formação de Mentores.pdf', mime: 'application/pdf', tamanho: 3900000, criado: iso(-6), quem: 'Juliana', miniatura: capa('Apresentação', '#1C3139', '#9C7D4C') }],
  };
  return tudo[pasta] || [];
}
