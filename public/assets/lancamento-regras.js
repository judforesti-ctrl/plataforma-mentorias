// Contas do painel de Lançamentos (Gestão › Lançamentos, script 108). Puras: não leem o banco nem a tela, para testar no Node.
// Pedido da Juliana (19/12/2026): um painel do lançamento com site e números, redes (patrocinado ou não), reels, vídeos, artes e
// materiais, comercial com funil e conversão de vários jeitos, e as partes que ela aceitou na mesma conversa (placar da meta,
// lista de cada sócia, linha do tempo com alertas, entrevistas, matrícula e pagamento, objeções, dinheiro, decisões, fechamento).

// ---------- etapas de cada pessoa ----------
// Andam nesta ordem; "agora não" (a pessoa não quis agora) e "não aprovada na seleção" são saídas (a pessoa continua contando nas etapas que já tinha passado).
export const ETAPAS = [
  ['a_convidar', 'A convidar'],
  ['convidada', 'Convite enviado'],
  ['interessada', 'Interessada'],
  ['entrevista_marcada', 'Entrevista marcada'],
  ['entrevistada', 'Entrevistada'],
  ['aprovada', 'Aprovada'],
  ['matriculada', 'Matriculada'],
];
export const SAIDAS = [['agora_nao', 'Agora não'], ['nao_aprovada', 'Não aprovada na seleção']];
const ORDEM = Object.fromEntries(ETAPAS.map(([k], i) => [k, i]));
export const nomeEtapa = (k) => (ETAPAS.find(([e]) => e === k) || SAIDAS.find(([e]) => e === k) || [k, k || '—'])[1];
export const ehSaida = (k) => SAIDAS.some(([e]) => e === k);

export const ORIGENS = [
  ['lista', 'Lista de uma sócia'], ['site', 'Site'], ['antessala', 'Antessala'], ['indicacao', 'Indicação'], ['redes', 'Redes sociais'], ['outro', 'Outro'],
];
export const nomeOrigem = (k) => (ORIGENS.find(([o]) => o === k) || [k, k || '—'])[1];

// O que fez a pessoa travar (marcado com um clique na ficha). Viram ranking e resposta pronta para o comercial e os roteiros.
export const OBJECOES = [
  ['preco', 'Preço'], ['tempo', 'Falta de tempo'], ['momento', 'Não é o momento'], ['perfil', 'Não sei se tenho perfil'],
  ['ganho', 'Quer garantia de ganho ou de clientes'], ['coach', 'Medo de parecer coach'], ['presencial', 'Prefere presencial'],
  ['imersao', 'Viajar para a imersão'], ['familia', 'Precisa falar com a família'], ['empresa', 'Depende da empresa pagar'], ['outra', 'Outra'],
];
export const nomeObjecao = (k) => (OBJECOES.find(([o]) => o === k) || [k, k])[1];

export const PAGAMENTOS = [['cartao', 'Cartão'], ['pix', 'PIX à vista'], ['boleto', 'Boleto'], ['outro', 'Outro']];

// ---------- datas ----------
export const diaDe = (iso) => (iso ? String(iso).slice(0, 10) : null);
const meioDia = (dia) => new Date(`${dia}T12:00:00Z`);
export const diasEntre = (a, b) => Math.round((meioDia(diaDe(b)) - meioDia(diaDe(a))) / 86400000);
export function somarDias(dia, n) { const d = meioDia(dia); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const diaCurto = (dia) => { if (!dia) return '—'; const [, m, d] = diaDe(dia).split('-'); return `${d}/${m}`; };
export const diaComSemana = (dia) => (dia ? `${SEMANA[meioDia(diaDe(dia)).getUTCDay()]}, ${diaCurto(dia)}` : '—');
export const mesCurto = (dia) => (dia ? `${Number(diaDe(dia).slice(8, 10))} ${MESES[Number(diaDe(dia).slice(5, 7)) - 1]}` : '—');

// ---------- até onde cada pessoa chegou ----------
// Maior etapa entre a de agora e as que o banco anotou (etapas jsonb). Quem saiu ("agora não") conta até onde tinha chegado.
export function alcance(p) {
  let max = ORDEM[p.etapa] != null ? ORDEM[p.etapa] : -1;
  for (const k of Object.keys(p.etapas || {})) if (ORDEM[k] != null && ORDEM[k] > max) max = ORDEM[k];
  // quem entrou como interessada (site) nunca precisou de convite: conta como se tivesse passado por ele
  return Math.max(max, 0);
}
export const chegou = (p, etapa) => alcance(p) >= ORDEM[etapa];
export const pagou = (p) => p.etapa === 'matriculada' && !!p.pago_em;

// Funil: quantas pessoas chegaram a cada etapa (acumulado) e quantas estão em cada uma agora.
export function funil(pessoas) {
  const lista = pessoas || [];
  const etapas = ETAPAS.map(([k, nome]) => ({
    k, nome,
    chegaram: lista.filter((p) => chegou(p, k)).length,
    agora: lista.filter((p) => p.etapa === k).length,
  }));
  const saidas = SAIDAS.map(([k, nome]) => ({ k, nome, n: lista.filter((p) => p.etapa === k).length }));
  return { total: lista.length, etapas, saidas, pagas: lista.filter(pagou).length };
}

const taxa = (a, b) => (b ? a / b : null);
// As conversões que interessam, uma de cada vez e a do começo ao fim.
export function conversoes(pessoas) {
  const f = funil(pessoas);
  const n = Object.fromEntries(f.etapas.map((e) => [e.k, e.chegaram]));
  return [
    { k: 'resposta', nome: 'Convite que virou interesse', de: n.convidada, para: n.interessada, taxa: taxa(n.interessada, n.convidada) },
    { k: 'marcou', nome: 'Interesse que marcou entrevista', de: n.interessada, para: n.entrevista_marcada, taxa: taxa(n.entrevista_marcada, n.interessada) },
    { k: 'compareceu', nome: 'Entrevista marcada que aconteceu', de: n.entrevista_marcada, para: n.entrevistada, taxa: taxa(n.entrevistada, n.entrevista_marcada) },
    { k: 'aprovou', nome: 'Entrevistada que foi aprovada', de: n.entrevistada, para: n.aprovada, taxa: taxa(n.aprovada, n.entrevistada) },
    { k: 'fechou', nome: 'Aprovada que se matriculou', de: n.aprovada, para: n.matriculada, taxa: taxa(n.matriculada, n.aprovada) },
    { k: 'pagou', nome: 'Matrícula com pagamento', de: n.matriculada, para: f.pagas, taxa: taxa(f.pagas, n.matriculada) },
    { k: 'geral', nome: 'Do convite à matrícula', de: n.convidada, para: n.matriculada, taxa: taxa(n.matriculada, n.convidada), geral: true },
  ];
}

// Conversão por grupo: por sócia (lista de quem), por origem, por criativo (utm_content de quem veio do site).
export function porGrupo(pessoas, chave, nomeDe = (k) => k) {
  const grupos = new Map();
  for (const p of pessoas || []) {
    const k = chave(p) || '';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(p);
  }
  return [...grupos.entries()].map(([k, lista]) => {
    const f = funil(lista);
    const n = Object.fromEntries(f.etapas.map((e) => [e.k, e.chegaram]));
    return {
      k, nome: nomeDe(k), total: lista.length,
      convidadas: n.convidada, interessadas: n.interessada, entrevistas: n.entrevista_marcada, entrevistadas: n.entrevistada,
      matriculadas: n.matriculada, pagas: f.pagas, sairam: f.saidas.reduce((s, x) => s + x.n, 0),
      taxa: taxa(n.matriculada, n.convidada), taxaEntrevista: taxa(n.matriculada, n.entrevistada),
    };
  }).sort((a, b) => b.matriculadas - a.matriculadas || b.total - a.total || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}

// Ranking das objeções (cada pessoa conta uma vez em cada objeção marcada).
export function rankingObjecoes(pessoas) {
  const c = new Map();
  for (const p of pessoas || []) for (const o of new Set(p.objecoes || [])) c.set(o, (c.get(o) || 0) + 1);
  const total = (pessoas || []).filter((p) => (p.objecoes || []).length).length;
  return [...c.entries()].map(([k, n]) => ({ k, nome: nomeObjecao(k), n, parte: taxa(n, total) })).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Dias entre entrar no lançamento e se matricular (só quem já se matriculou).
export function tempoAteMatricula(pessoas) {
  const dias = (pessoas || []).filter((p) => p.etapa === 'matriculada').map((p) => {
    const ini = Object.values(p.etapas || {}).concat(p.criado_em ? [p.criado_em] : []).filter(Boolean).sort()[0];
    const fim = (p.etapas || {}).matriculada || p.atualizado_em;
    return ini && fim ? Math.max(0, diasEntre(ini, fim)) : null;
  }).filter((x) => x != null).sort((a, b) => a - b);
  if (!dias.length) return null;
  const meio = Math.floor(dias.length / 2);
  return { n: dias.length, mediana: dias.length % 2 ? dias[meio] : Math.round((dias[meio - 1] + dias[meio]) / 2), menor: dias[0], maior: dias[dias.length - 1] };
}

// ---------- placar ----------
export function placar(l, pessoas, hoje) {
  const lista = pessoas || [];
  const mat = lista.filter((p) => p.etapa === 'matriculada');
  const preco = Number(l.preco) || 0, extra = Number(l.preco_extra) || 0;
  const valorDe = (p) => (p.valor != null ? Number(p.valor) : preco) + (p.imersao ? extra : 0);
  const pagas = mat.filter(pagou);
  const imersoes = mat.filter((p) => p.imersao).length;
  const entrevistas = lista.filter((p) => chegou(p, 'entrevista_marcada')).length;
  const faltam = l.inicio_turma ? diasEntre(hoje, l.inicio_turma) : null;
  return {
    meta: Number(l.meta_alunos) || 0,
    matriculas: mat.length,
    pagas: pagas.length,
    imersoes,
    previsto: mat.reduce((s, p) => s + valorDe(p), 0),
    recebido: pagas.reduce((s, p) => s + valorDe(p), 0),
    entrevistas,
    entrevistadas: lista.filter((p) => chegou(p, 'entrevistada')).length,
    faltam,
    pessoas: lista.length,
    parte: l.meta_alunos ? Math.min(1, mat.length / Number(l.meta_alunos)) : null,
  };
}

// Ritmo: com a conversão que já existe (ou uma suposição enquanto não há dados), quantas entrevistas faltam para a meta.
// Suposição de partida: metade das entrevistadas se matricula (a Ju espera converter boa parte da lista quente).
export const SUPOSICAO_ENTREVISTA_MATRICULA = 0.5;
export function ritmo(l, pessoas, hoje) {
  const pl = placar(l, pessoas, hoje);
  const meta = pl.meta;
  if (!meta) return null;
  const faltamAlunos = Math.max(0, meta - pl.matriculas);
  const decididas = (pessoas || []).filter((p) => chegou(p, 'entrevistada') && (p.etapa === 'matriculada' || ehSaida(p.etapa)));
  const conv = decididas.length >= 5 ? decididas.filter((p) => p.etapa === 'matriculada').length / decididas.length : SUPOSICAO_ENTREVISTA_MATRICULA;
  const usaSuposicao = decididas.length < 5;
  // entrevistas ainda em aberto (marcadas ou feitas sem decisão) também viram matrícula na mesma proporção
  const abertas = (pessoas || []).filter((p) => chegou(p, 'entrevista_marcada') && !ehSaida(p.etapa) && p.etapa !== 'matriculada').length;
  const esperadas = Math.round(abertas * conv);
  const entrevistasFaltam = conv > 0 ? Math.max(0, Math.ceil((faltamAlunos - esperadas) / conv)) : null;
  let situacao = 'ok';
  if (faltamAlunos === 0) situacao = 'meta';
  else if (pl.matriculas + esperadas < meta) situacao = pl.faltam != null && pl.faltam <= 10 ? 'ruim' : 'alerta';
  return { meta, faltamAlunos, conv, usaSuposicao, abertas, esperadas, entrevistasFaltam, situacao, faltamDias: pl.faltam };
}

// ---------- linha do tempo ----------
export function marcosOrdenados(marcos) {
  return [...(marcos || [])].filter((m) => m && (m.de || m.ate)).sort((a, b) => String(a.de || a.ate).localeCompare(String(b.de || b.ate)) || String(a.ate || a.de).localeCompare(String(b.ate || b.de)));
}
export function situacaoMarco(m, hoje) {
  const de = m.de || m.ate, ate = m.ate || m.de;
  if (hoje > ate) return 'passou';
  if (hoje >= de) return 'agora';
  return 'vem';
}
export function proximosMarcos(marcos, hoje, n = 3) {
  return marcosOrdenados(marcos).filter((m) => situacaoMarco(m, hoje) !== 'passou').slice(0, n);
}

// ---------- quem veio do site: de onde, por qual campanha e anúncio (do texto que a função do site grava) ----------
export function lerOrigemDoTexto(texto) {
  const t = String(texto || '');
  const pega = (rot) => {
    const m = t.match(new RegExp(`${rot}:\\s*([^\\n]*)`, 'i'));
    return m ? m[1].split(/\.\s+(?=\p{Lu})/u)[0].replace(/\.\s*$/, '').trim() : '';
  };
  const [origem, campanhaJunto] = pega('Veio de').split(/\s+·\s+/);
  return { origem: origem || '', campanha: pega('Campanha') || campanhaJunto || '', conteudo: pega('Conteúdo do anúncio') || pega('Termo ou anúncio') };
}

// ---------- site ----------
export function resumoVisitas(linhas, { desde, ate } = {}) {
  const ok = (linhas || []).filter((v) => (!desde || v.dia >= desde) && (!ate || v.dia <= ate));
  const soma = (f) => ok.filter(f).reduce((s, v) => s + (Number(v.n) || 0), 0);
  const agrupa = (f, chave) => {
    const m = new Map();
    for (const v of ok.filter(f)) { const k = chave(v) || ''; m.set(k, (m.get(k) || 0) + (Number(v.n) || 0)); }
    return [...m.entries()].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
  };
  const visita = (v) => v.evento === 'visita';
  return {
    visitas: soma(visita),
    cliques: soma((v) => v.evento === 'clique'),
    porDia: agrupa(visita, (v) => v.dia).sort((a, b) => a.k.localeCompare(b.k)),
    porOrigem: agrupa(visita, (v) => nomeOrigemSite(v.origem)),
    porPagina: agrupa(visita, (v) => (!v.pagina || v.pagina === '/' || v.pagina === '/index.html' ? 'Página inicial' : v.pagina)),
    porCampanha: agrupa((v) => visita(v) && (v.campanha || v.conteudo), (v) => [v.campanha, v.conteudo].filter(Boolean).join(' · ')),
    porBotao: agrupa((v) => v.evento === 'clique', (v) => v.pagina),
  };
}
// nome amigável de onde a pessoa veio (o contador guarda o utm_source ou o site de onde ela clicou)
export function nomeOrigemSite(o) {
  const t = String(o || '').toLowerCase();
  if (!t || t === 'direto') return 'Direto (digitou ou link salvo)';
  if (/instagram|^ig$|l\.instagram/.test(t)) return 'Instagram';
  if (/facebook|^fb$|l\.facebook|m\.facebook/.test(t)) return 'Facebook';
  if (/^meta$/.test(t)) return 'Anúncio da Meta';
  if (/google/.test(t)) return 'Google';
  if (/linkedin|lnkd/.test(t)) return 'LinkedIn';
  if (/whatsapp|wa\.me/.test(t)) return 'WhatsApp';
  if (/youtube|youtu\.be/.test(t)) return 'YouTube';
  if (/mentorei\.com\.br$/.test(t)) return 'Navegando no site';
  return t;
}
// visitas por dia dos últimos N dias (com zero nos dias sem visita), para o gráfico de barras
export function serieDias(porDia, hoje, n = 14) {
  const m = new Map((porDia || []).map((x) => [x.k, x.n]));
  return Array.from({ length: n }, (_, i) => { const d = somarDias(hoje, i - n + 1); return { dia: d, n: m.get(d) || 0 }; });
}

// ---------- redes ----------
export const NUMEROS = [
  ['alcance', 'Alcance'], ['visualizacoes', 'Visualizações'], ['curtidas', 'Curtidas'], ['comentarios', 'Comentários'],
  ['compartilhamentos', 'Compartilhamentos'], ['salvos', 'Salvos'], ['cliques', 'Cliques'], ['gasto', 'Gasto (R$)'], ['cadastros', 'Cadastros'],
];
export const REDES = [
  ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['meta', 'Anúncio da Meta'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'],
  ['tiktok', 'TikTok'], ['google', 'Google'], ['antessala', 'Grupo Antessala (WhatsApp)'], ['outro', 'Outro'],
];
export const nomeRede = (k) => (REDES.find(([r]) => r === k) || [k, k || '—'])[1];
export function somarNumeros(posts) {
  const t = Object.fromEntries(NUMEROS.map(([k]) => [k, 0]));
  for (const p of posts || []) for (const [k] of NUMEROS) t[k] += Number((p.numeros || {})[k]) || 0;
  return t;
}
export function resumoRedes(posts) {
  const lista = (posts || []).filter((p) => p.rede !== 'antessala');
  const pagos = lista.filter((p) => p.patrocinado), organicos = lista.filter((p) => !p.patrocinado);
  const tPago = somarNumeros(pagos), tOrg = somarNumeros(organicos);
  const engaj = (t) => t.curtidas + t.comentarios + t.compartilhamentos + t.salvos;
  return {
    posts: lista.length, pagos: pagos.length, organicos: organicos.length,
    total: somarNumeros(lista), pago: tPago, organico: tOrg,
    engajamento: engaj(somarNumeros(lista)),
    custoPorCadastro: tPago.cadastros ? tPago.gasto / tPago.cadastros : null,
    custoPorClique: tPago.cliques ? tPago.gasto / tPago.cliques : null,
    // os que mais trouxeram resultado: cadastro, depois clique, depois engajamento por alcance
    melhores: [...lista].sort((a, b) => (Number((b.numeros || {}).cadastros) || 0) - (Number((a.numeros || {}).cadastros) || 0)
      || (Number((b.numeros || {}).cliques) || 0) - (Number((a.numeros || {}).cliques) || 0)
      || engaj(somarNumeros([b])) - engaj(somarNumeros([a]))).slice(0, 3),
  };
}

// ---------- dinheiro ----------
export function dinheiro(l, { posts = [], despesas = [], pessoas = [] } = {}, hoje) {
  const anuncios = somarNumeros((posts || []).filter((p) => p.patrocinado)).gasto;
  const outros = (despesas || []).reduce((s, d) => s + (Number(d.valor) || 0), 0);
  const custo = anuncios + outros;
  const pl = placar(l, pessoas, hoje);
  const cadastros = (pessoas || []).filter((p) => p.origem === 'site').length;
  const div = (a, b) => (b ? a / b : null);
  return {
    verba: l.verba_anuncios != null ? Number(l.verba_anuncios) : null,
    anuncios, outros, custo,
    sobraVerba: l.verba_anuncios != null ? Number(l.verba_anuncios) - anuncios : null,
    previsto: pl.previsto, recebido: pl.recebido,
    porCadastro: div(custo, cadastros), porEntrevista: div(custo, pl.entrevistas), porMatricula: div(custo, pl.matriculas),
    retorno: custo ? pl.previsto / custo : null,
    cadastros,
  };
}

// ---------- pastas do Drive ----------
export const PASTAS = [
  ['reels', 'Reels', '🎬'], ['videos', 'Vídeos', '🎥'], ['artes', 'Artes', '🖼'], ['materiais', 'Materiais de marketing', '📎'],
];
export const nomePasta = (k) => (PASTAS.find(([p]) => p === k) || [k, k])[1];
export const SITUACOES_PECA = [
  ['ideia', 'Ideia'], ['gravar', 'Para gravar'], ['editar', 'Em edição'], ['aprovar', 'Esperando aprovação'], ['pronto', 'Pronto'],
  ['publicado', 'Publicado'], ['pausado', 'Pausado'],
];
export const nomeSituacaoPeca = (k) => (SITUACOES_PECA.find(([s]) => s === k) || [k, k])[1];
// Junta o que está no Drive com o que a plataforma anotou (situação, código, quem cuida). Peça sem arquivo (ideia) também entra.
export function juntarPecas(arquivos, pecas, pasta) {
  const porDrive = new Map((pecas || []).filter((p) => p.pasta === pasta && p.drive_id).map((p) => [p.drive_id, p]));
  const doDrive = (arquivos || []).map((a) => ({ ...(porDrive.get(a.id) || {}), arquivo: a, drive_id: a.id, titulo: (porDrive.get(a.id) || {}).titulo || a.nome, pasta }));
  const semArquivo = (pecas || []).filter((p) => p.pasta === pasta && (!p.drive_id || !(arquivos || []).some((a) => a.id === p.drive_id)));
  return [...doDrive, ...semArquivo.map((p) => ({ ...p, sumiu: !!p.drive_id && arquivos != null }))]
    .sort((a, b) => String((b.arquivo && b.arquivo.criado) || b.criado_em || '').localeCompare(String((a.arquivo && a.arquivo.criado) || a.criado_em || '')));
}

// ---------- alertas do painel ----------
// Cada alerta: { nivel: 'erro' | 'alerta' | 'info', texto, link } — só o que pede ação de alguém.
export function alertas(l, { pessoas = [], decisoes = [], tarefas = [], visitas = [], socias = [] } = {}, hoje) {
  const out = [];
  const r = ritmo(l, pessoas, hoje);
  const base = `#/lancamentos/${l.id}`;
  if (r && r.situacao === 'ruim') out.push({ nivel: 'erro', texto: `Faltam ${r.faltamDias} dias e o ritmo não chega à meta: precisa de mais ${r.entrevistasFaltam} entrevistas.`, link: `${base}/comercial` });
  // convite enviado há 3 dias ou mais sem resposta
  const paradas = pessoas.filter((p) => p.etapa === 'convidada' && (p.etapas || {}).convidada && diasEntre((p.etapas || {}).convidada, hoje) >= 3);
  if (paradas.length) out.push({ nivel: 'alerta', texto: `${paradas.length} ${paradas.length === 1 ? 'pessoa recebeu' : 'pessoas receberam'} o convite há 3 dias ou mais e ainda não ${paradas.length === 1 ? 'respondeu' : 'responderam'}.`, link: `${base}/comercial/pessoas?f=paradas` });
  // interessada sem entrevista há 2 dias
  const semEntrevista = pessoas.filter((p) => p.etapa === 'interessada' && (p.etapas || {}).interessada && diasEntre((p.etapas || {}).interessada, hoje) >= 2);
  if (semEntrevista.length) out.push({ nivel: 'alerta', texto: `${semEntrevista.length} ${semEntrevista.length === 1 ? 'interessada' : 'interessadas'} há 2 dias ou mais sem entrevista marcada.`, link: `${base}/comercial/pessoas?f=interessadas` });
  // entrevista que já passou e continua "marcada"
  const passou = pessoas.filter((p) => p.etapa === 'entrevista_marcada' && p.entrevista_em && diaDe(p.entrevista_em) < hoje);
  if (passou.length) out.push({ nivel: 'alerta', texto: `${passou.length} ${passou.length === 1 ? 'entrevista já passou' : 'entrevistas já passaram'} e falta dizer como ${passou.length === 1 ? 'foi' : 'foram'}.`, link: `${base}/comercial/entrevistas` });
  // matriculada sem pagamento
  const semPagar = pessoas.filter((p) => p.etapa === 'matriculada' && !p.pago_em);
  if (semPagar.length) out.push({ nivel: 'info', texto: `${semPagar.length} ${semPagar.length === 1 ? 'matrícula ainda sem' : 'matrículas ainda sem'} pagamento confirmado.`, link: `${base}/comercial/pessoas?f=sem_pagar` });
  // listas das sócias abaixo de 15 nomes enquanto os convites estão abertos
  const marcoListas = (l.marcos || []).find((m) => /lista/i.test(m.titulo || ''));
  if (marcoListas && hoje <= (marcoListas.ate || marcoListas.de)) {
    for (const s of socias) {
      const n = pessoas.filter((p) => p.socia_id === s.id).length;
      if (n < 15) out.push({ nivel: 'info', texto: `Lista de ${primeiro(s.nome)}: ${n} de 15 nomes (até ${diaCurto(marcoListas.ate || marcoListas.de)}).`, link: `${base}/comercial/pessoas?socia=${s.id}` });
    }
  }
  // decisões vencidas ou vencendo em 2 dias
  for (const d of decisoes.filter((x) => x.situacao !== 'decidida' && x.prazo)) {
    const dd = diasEntre(hoje, d.prazo);
    if (dd < 0) out.push({ nivel: 'erro', texto: `Decisão atrasada: ${d.pergunta}`, link: `${base}/decisoes` });
    else if (dd <= 2) out.push({ nivel: 'alerta', texto: `Decidir até ${diaCurto(d.prazo)}: ${d.pergunta}`, link: `${base}/decisoes` });
  }
  // tarefas atrasadas
  const atrasadas = tarefas.filter((t) => t.situacao !== 'feita' && t.prazo && t.prazo < hoje);
  if (atrasadas.length) out.push({ nivel: 'erro', texto: `${atrasadas.length} ${atrasadas.length === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'} no lançamento.`, link: `${base}/tarefas` });
  // site no ar sem visita contada há 3 dias (o contador pode ter caído)
  if (l.situacao === 'no_ar' && l.site_url) {
    const ultima = (visitas || []).filter((v) => v.evento === 'visita').map((v) => v.dia).sort().pop();
    if (ultima && diasEntre(ultima, hoje) >= 3) out.push({ nivel: 'alerta', texto: `O site não tem visita contada desde ${diaCurto(ultima)}.`, link: `${base}/site` });
  }
  const peso = { erro: 0, alerta: 1, info: 2 };
  return out.sort((a, b) => peso[a.nivel] - peso[b.nivel]);
}

// ---------- texto ----------
export const primeiro = (n) => String(n || '').trim().split(/\s+/)[0] || '';
export const so = (t) => String(t || '').replace(/\D/g, '');
// WhatsApp para link (wa.me): com 55 na frente quando o número é brasileiro
export function zap(t) {
  const d = so(t);
  if (!d) return '';
  return d.length <= 11 ? `55${d}` : d;
}
// Lista colada (uma pessoa por linha: "Nome, telefone, e-mail" em qualquer ordem, ou separada por tab/;)
export function lerListaColada(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((linha) => {
    let resto = linha;
    let email = '', whatsapp = '';
    const me = resto.match(/[^\s,;<>]+@[^\s,;<>]+\.[^\s,;<>]+/);
    if (me) { email = me[0]; resto = resto.replace(me[0], ' '); }
    const mz = resto.match(/\+?\(?\d[\d\s().-]{6,}\d/);
    if (mz && so(mz[0]).length >= 8) { whatsapp = mz[0].trim(); resto = resto.replace(mz[0], ' '); }
    const nome = resto.split(/\t|;|,/).map((x) => x.trim()).filter(Boolean).join(' ')
      .replace(/^[-–•*]+\s*/, '').replace(/^\d{1,3}[.)]\s+/, '').replace(/\s{2,}/g, ' ').trim();
    return { nome, whatsapp, email };
  }).filter((p) => p.nome || p.whatsapp || p.email);
}
