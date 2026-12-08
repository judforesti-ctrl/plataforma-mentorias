// ROI dos treinamentos para o RH (script 89, pedido da Juliana em 08/12/2026). Regras puras, sem tela e sem banco: usadas pelas
// telas (#/roi), pelo relatório de 1 página (relatorio-roi.html), pela pesquisa pública (pesquisa.html) e pelos testes no Node.
//
// IDEIA CENTRAL: o ROI se combina no começo. Antes do treinamento o RH preenche o Acordo de Resultados (o que medir, como medir,
// método e investimento). Depois lança os números de cada momento (antes, fim, 30/60/90 dias, 6 e 12 meses) e manda as pesquisas
// para participantes, gestores e equipes. A plataforma faz a conta sozinha, sempre do jeito mais conservador:
//   ganho de cada número = melhora isolada do efeito do treinamento, pelo método combinado no Acordo:
//     comparação  = melhora dos participantes − melhora do grupo de comparação (mesmo período);
//     tendência   = melhora − o que o número mudaria sozinho (informado pelo RH);
//     estimativa  = melhora × quanto veio do treinamento (atribuição) × certeza (do Acordo; sem comparação, também das pesquisas);
//     combinado   = o MENOR entre os que existirem (recomendado). Sem nenhum: antes e depois puro, com aviso.
//   benefício = ganho × valor de 1 unidade em reais (só o que já aconteceu, no máximo 12 meses, melhora negativa conta zero);
//   horas ganhas = horas por semana das pesquisas (quem não respondeu conta zero) × participantes × semanas × certeza × valor da hora;
//   investimento = valor do treinamento + horas dos participantes (participantes × horas × valor da hora) + estrutura + outros;
//   ROI = (benefício − investimento) ÷ investimento; ponto de equilíbrio = investimento ÷ valor de 1 unidade.
// Percepções (comunicação, integração...) são ganho intangível: mostradas antes e depois, nunca somadas em reais.
// Pesquisas são anônimas e só aparecem com 3 respostas ou mais (mesma regra das avaliações).

export const MINIMO_RESPOSTAS = 3;

export const MOMENTOS = [
  { id: 'antes', nome: 'Antes do treinamento', curto: 'Antes', dias: null },
  { id: 'fim', nome: 'Fim do treinamento', curto: 'Fim', dias: 0 },
  { id: '30d', nome: '30 dias depois', curto: '30 dias', dias: 30 },
  { id: '60d', nome: '60 dias depois', curto: '60 dias', dias: 60 },
  { id: '90d', nome: '90 dias depois', curto: '90 dias', dias: 90 },
  { id: '6m', nome: '6 meses depois', curto: '6 meses', dias: 182 },
  { id: '12m', nome: '12 meses depois', curto: '12 meses', dias: 365 },
];
export const MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m]));
export const ORDEM_MOMENTO = Object.fromEntries(MOMENTOS.map((m, i) => [m.id, i]));
export const MOMENTOS_PADRAO = ['antes', 'fim', '90d', '12m'];

// pesquisas: o "inicio" é a linha de base das percepções; "retro" pergunta antes (lembrando) e agora na mesma resposta
export const MOMENTOS_PESQUISA = [{ id: 'inicio', nome: 'Começo do treinamento', curto: 'Começo' }, ...MOMENTOS.filter((m) => m.id !== 'antes')];
export const MOMENTO_PESQUISA = Object.fromEntries(MOMENTOS_PESQUISA.map((m) => [m.id, m]));

export const PUBLICOS = {
  participante: { nome: 'Participantes', quem: 'Você participou do treinamento', sobre: 'você mesmo(a)' },
  gestor: { nome: 'Gestores dos participantes', quem: 'Você lidera alguém que participou do treinamento', sobre: 'a pessoa da sua equipe que participou' },
  equipe: { nome: 'Equipes dos participantes', quem: 'Seu líder participou do treinamento', sobre: 'o seu líder' },
  pares: { nome: 'Áreas parceiras', quem: 'Você trabalha com alguém de outra área que participou', sobre: 'a pessoa de outra área que participou' },
  mentor: { nome: 'Mentores', quem: 'Você foi mentor(a) do treinamento', sobre: 'a turma' },
};

export const GRUPOS = {
  pessoas: 'Pessoas',
  resultado: 'Resultado',
  cliente: 'Cliente ou cooperado',
  eficiencia: 'Eficiência',
};

// Cardápio de indicadores em números. valor_ajuda = como pensar o valor de 1 unidade em reais.
export const CARDAPIO = [
  { chave: 'saida', grupo: 'pessoas', nome: 'Saída de pessoas (desligamentos)', unidade: 'pessoas', sentido: 'cai', juntar: 'soma', casas: 0, calculadora: 'desligamento',
    valor_ajuda: 'Quanto custa repor 1 pessoa: rescisão, recrutamento, treinamento e o tempo até a pessoa nova render.' },
  { chave: 'faltas', grupo: 'pessoas', nome: 'Faltas e atestados (dias perdidos)', unidade: 'dias', sentido: 'cai', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto custa 1 dia de trabalho perdido: salário médio com encargos ÷ 22 dias.' },
  { chave: 'sucessao', grupo: 'pessoas', nome: 'Pessoas promovidas ou prontas para sucessão', unidade: 'pessoas', sentido: 'sobe', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto a empresa economiza ao promover alguém de dentro em vez de contratar de fora.' },
  { chave: 'clima', grupo: 'pessoas', nome: 'Nota da pesquisa de clima', unidade: 'pontos', sentido: 'sobe', juntar: 'media', casas: 1,
    valor_ajuda: 'Normalmente não entra em reais: deixe sem valor para ficar como ganho intangível.' },
  { chave: 'meta', grupo: 'resultado', nome: 'Cumprimento da meta', unidade: 'pontos de meta (%)', sentido: 'sobe', juntar: 'media', casas: 1,
    valor_ajuda: 'Quanto vale para a empresa 1 ponto a mais no cumprimento da meta (ex.: resultado da meta ÷ 100).' },
  { chave: 'producao', grupo: 'resultado', nome: 'Produção, carteira ou vendas (R$)', unidade: 'reais', sentido: 'sobe', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto sobra de cada R$ 1 vendido ou captado (a margem). Ex.: 0,05 = 5 centavos por real.' },
  { chave: 'produtos', grupo: 'resultado', nome: 'Produtos ou serviços vendidos', unidade: 'unidades', sentido: 'sobe', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto a empresa ganha, em média, com 1 produto vendido.' },
  { chave: 'inadimplencia', grupo: 'resultado', nome: 'Inadimplência', unidade: 'pontos percentuais', sentido: 'cai', juntar: 'media', casas: 2,
    valor_ajuda: 'Quanto a empresa deixa de perder com 1 ponto a menos de inadimplência na carteira.' },
  { chave: 'reclamacoes', grupo: 'cliente', nome: 'Reclamações de clientes ou cooperados', unidade: 'reclamações', sentido: 'cai', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto custa tratar 1 reclamação (tempo das pessoas, ouvidoria, desconto dado).' },
  { chave: 'nps', grupo: 'cliente', nome: 'NPS ou satisfação do cliente ou cooperado', unidade: 'pontos', sentido: 'sobe', juntar: 'media', casas: 1,
    valor_ajuda: 'Normalmente não entra em reais: deixe sem valor para ficar como ganho intangível.' },
  { chave: 'novos', grupo: 'cliente', nome: 'Novos clientes ou cooperados', unidade: 'pessoas', sentido: 'sobe', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto a empresa ganha, em média, com 1 cliente ou cooperado novo no período.' },
  { chave: 'evasao', grupo: 'cliente', nome: 'Clientes ou cooperados que saíram', unidade: 'pessoas', sentido: 'cai', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto a empresa deixa de perder ao manter 1 cliente ou cooperado.' },
  { chave: 'horas', grupo: 'eficiencia', tipo: 'horas', nome: 'Horas ganhas por semana (pesquisa com os participantes)', unidade: 'horas', sentido: 'sobe', juntar: 'soma', casas: 0,
    valor_ajuda: 'Valor de 1 hora de trabalho do participante: salário médio com encargos ÷ horas trabalhadas no mês.' },
  { chave: 'retrabalho', grupo: 'eficiencia', nome: 'Retrabalho ou erros', unidade: 'ocorrências', sentido: 'cai', juntar: 'soma', casas: 0,
    valor_ajuda: 'Quanto custa refazer ou corrigir 1 erro.' },
  { chave: 'prazo', grupo: 'eficiencia', nome: 'Tempo de atendimento ou de resposta', unidade: 'dias', sentido: 'cai', juntar: 'media', casas: 1,
    valor_ajuda: 'Normalmente não entra em reais: deixe sem valor para ficar como ganho intangível.' },
];
export const CARDAPIO_CHAVE = Object.fromEntries(CARDAPIO.map((c) => [c.chave, c]));

// Percepções: cada critério vira perguntas de 1 a 5 sobre comportamentos que dá para observar.
export const PERCEPCOES = [
  { chave: 'comunicacao', nome: 'Capacidade de se comunicar', comportamentos: ['Dá retorno claro e no tempo certo', 'Escuta antes de responder', 'Explica o porquê das decisões'] },
  { chave: 'integracao', nome: 'Integração entre as áreas', comportamentos: ['Procura outras áreas para resolver junto', 'Compartilha informação sem precisar pedir', 'Resolve diferenças entre áreas sem precisar escalar'] },
  { chave: 'clima', nome: 'Clima da equipe', comportamentos: ['A equipe fala dos problemas abertamente', 'As pessoas se ajudam no dia a dia', 'O bom trabalho é reconhecido'] },
  { chave: 'desenvolvimento', nome: 'Desenvolvimento da equipe', comportamentos: ['Combina metas de desenvolvimento com cada pessoa', 'Faz conversas de feedback com frequência', 'Delega para a pessoa crescer'] },
  { chave: 'conflitos', nome: 'Gestão de conflitos', comportamentos: ['Trata o conflito logo, sem deixar crescer', 'Busca um acordo bom para os dois lados', 'Mantém o respeito na conversa difícil'] },
  { chave: 'autonomia', nome: 'Autonomia e iniciativa', comportamentos: ['Resolve sem esperar ordem', 'Propõe melhorias', 'Assume a responsabilidade pelo resultado'] },
  { chave: 'negocio', nome: 'Visão de negócio', comportamentos: ['Entende como o próprio trabalho gera resultado', 'Usa números para decidir', 'Olha o cliente ou cooperado como dono e cliente ao mesmo tempo'] },
  { chave: 'cultura', nome: 'Cultura cooperativista', comportamentos: ['Explica os princípios do cooperativismo com exemplos', 'Decide pensando no cooperado', 'Estimula a participação do cooperado'] },
];
export const PERCEPCAO_CHAVE = Object.fromEntries(PERCEPCOES.map((p) => [p.chave, p]));
export const ESCALA = { 1: 'Nunca ou quase nunca', 2: 'Poucas vezes', 3: 'Às vezes', 4: 'Muitas vezes', 5: 'Sempre ou quase sempre' };

export const OBJETIVOS = [
  { chave: 'saida', nome: 'Reduzir a saída de pessoas', sugere: ['saida', 'clima'] },
  { chave: 'metas', nome: 'Bater mais metas', sugere: ['meta', 'producao', 'produtos'] },
  { chave: 'cliente', nome: 'Melhorar o atendimento ao cliente ou cooperado', sugere: ['reclamacoes', 'nps', 'evasao'] },
  { chave: 'tempo', nome: 'Ganhar tempo e produtividade', sugere: ['horas', 'retrabalho', 'prazo'] },
  { chave: 'comunicacao', nome: 'Melhorar a comunicação entre líderes e equipes', sugere: ['p:comunicacao', 'p:conflitos'] },
  { chave: 'integracao', nome: 'Integrar as áreas', sugere: ['p:integracao'] },
  { chave: 'lideranca', nome: 'Desenvolver líderes e sucessores', sugere: ['sucessao', 'p:desenvolvimento', 'p:autonomia'] },
  { chave: 'cultura', nome: 'Fortalecer a cultura e a visão de negócio', sugere: ['p:cultura', 'p:negocio'] },
  { chave: 'clima', nome: 'Melhorar o clima', sugere: ['clima', 'faltas', 'p:clima'] },
];

export const TIPOS_RECORTE = {
  empresa: 'Empresa toda',
  area: 'Área ou departamento',
  unidade: 'Agência ou unidade',
  equipes: 'Equipes dos participantes',
  cargo: 'Cargo',
  pessoa: 'Pessoa',
  outro: 'Outro',
};
export const PAPEIS_RECORTE = {
  participantes: { nome: 'Participantes', ajuda: 'Recorte onde o treinamento atua. Entra na conta.' },
  comparacao: { nome: 'Grupo de comparação', ajuda: 'Parecido, mas não fez o treinamento. Mostra o que mudaria sozinho.' },
  referencia: { nome: 'Só para acompanhar', ajuda: 'Aparece na tabela, mas não entra na conta (ex.: empresa toda).' },
};

export const METODOS = {
  combinado: { nome: 'Combinado (recomendado)', ajuda: 'A plataforma calcula por todos os métodos possíveis e fica com o MENOR resultado.' },
  comparacao: { nome: 'Grupo de comparação', ajuda: 'Compara quem fez com um grupo parecido que não fez, no mesmo período.' },
  antes_depois: { nome: 'Antes e depois com tendência', ajuda: 'Compara antes e depois e desconta o que o número mudaria sozinho.' },
  estimativa: { nome: 'Estimativa ajustada', ajuda: 'Melhora × quanto veio do treinamento × certeza da resposta. O RH informa no acordo ou, quando não há grupo de comparação, vem da média das pesquisas com gestores e participantes.' },
};
export const REGRAS = [
  { chave: 'so_aconteceu', nome: 'Só conta o que já aconteceu (nada de projeção)' },
  { chave: 'horas_no_custo', nome: 'As horas dos participantes entram no custo' },
  { chave: 'doze_meses', nome: 'Benefício de no máximo 12 meses' },
  { chave: 'na_duvida', nome: 'Na dúvida, fica o número menor' },
];

export const BARREIRAS = ['Falta de tempo', 'Falta de apoio do gestor', 'Equipe resistente à mudança', 'Metas e cobranças do dia a dia', 'Ainda não tive oportunidade', 'Nada atrapalhou'];
export const APLICACAO = { nada: 'Nada', uma_ou_outra: 'Uma ou outra coisa', boa_parte: 'Boa parte', quase_tudo: 'Quase tudo' };

// ---------- formatos ----------
const n = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export const numero = (v) => n(v);
export function fmt(v, casas = 0) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}
export function brl(v, casas = 0) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return `R$ ${fmt(v, casas)}`;
}
export function comSinal(v, casas = 0) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const r = Math.round(Number(v) * 10 ** casas) / 10 ** casas;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${fmt(Math.abs(r), casas)}`;
}
export const pctTexto = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : `${fmt(Math.round(Number(v)))}%`);
// ROI: arredonda para BAIXO (na dúvida, o menor): 55,5% aparece como 55% e −55,5% como −56%
export const roiTexto = (v) => { if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—'; const f = Math.floor(Number(v)); return `${f < 0 ? '−' : ''}${fmt(Math.abs(f))}%`; };
// arredonda para cima com as casas do indicador (ponto de equilíbrio: "na dúvida, o maior que precisa acontecer")
export function paraCima(v, casas = 0) { const f = 10 ** casas; return Math.ceil(Math.round(v * f * 1e6) / 1e6) / f; }

export const novoId = () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`);

// ---------- acordo e indicadores ----------
export function configPadrao() {
  return {
    objetivos: [], objetivo_outro: '', indicadores: [], metodo: 'combinado',
    regras: { so_aconteceu: true, horas_no_custo: true, doze_meses: true, na_duvida: true },
    momentos: [...MOMENTOS_PADRAO],
    investimento: { treinamento: null, horas_por_pessoa: null, valor_hora: null, estrutura: null, outros: null, outros_texto: '' },
    manual: {},
  };
}
export const configDe = (acordo) => ({ ...configPadrao(), ...((acordo && acordo.config) || {}) });

export function novoIndicador(base) {
  if (base && base.tipo === 'percepcao') {
    return { id: novoId(), tipo: 'percepcao', chave: base.chave || null, nome: base.nome, comportamentos: [...(base.comportamentos || [])],
      avaliadores: base.avaliadores || ['participante', 'gestor'], quando: base.quando || ['inicio', 'fim', '90d'] };
  }
  const c = base || {};
  return {
    id: novoId(), tipo: c.tipo || 'numero', chave: c.chave || null, grupo: c.grupo || 'resultado', nome: c.nome || 'Novo indicador',
    unidade: c.unidade || 'unidades', sentido: c.sentido || 'sobe', juntar: c.juntar || 'soma', casas: c.casas ?? 0,
    valor_unidade: null, entra_no_roi: c.tipo === 'horas' ? true : !['clima', 'nps', 'prazo'].includes(c.chave),
    atribuicao: null, certeza: null, tendencia: null, periodo: '', quem_lanca: 'rh', semanas: c.tipo === 'horas' ? 20 : null,
    recortes: c.tipo === 'horas' ? [] : [{ id: novoId(), papel: 'participantes', tipo: 'equipes', nome: 'Equipes dos participantes', meta: null }],
  };
}

// datas de cada momento, a partir do início e do fim do treinamento (AAAA-MM-DD)
export function somarDias(iso, dias) {
  if (!iso) return null;
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export function dataDoMomento(acordo, momento) {
  if (momento === 'antes' || momento === 'inicio') return acordo.inicio || null;
  const m = MOMENTO[momento];
  return m && acordo.fim ? somarDias(acordo.fim, m.dias) : null;
}

// ---------- medições ----------
// medicoes: [{ recorte_id, momento, valor }] → mapa recorte → momento → valor
export function mapaMedicoes(medicoes) {
  const mapa = new Map();
  for (const x of medicoes || []) {
    const v = n(x.valor);
    if (v === null) continue;
    if (!mapa.has(x.recorte_id)) mapa.set(x.recorte_id, {});
    mapa.get(x.recorte_id)[x.momento] = v;
  }
  return mapa;
}
const valorEm = (mapa, recorteId, momento) => { const r = mapa.get(recorteId); return r && r[momento] !== undefined ? r[momento] : null; };

function juntar(valores, como) {
  if (!valores.length) return null;
  const s = valores.reduce((a, b) => a + b, 0);
  return como === 'media' ? s / valores.length : s;
}

// situação de um recorte contra a meta: atingiu, melhorou (no caminho), não melhorou, sem número
export function situacaoMeta(ind, base, atual, meta) {
  if (atual === null || atual === undefined) return { chave: 'sem', texto: 'Sem número' };
  const s = ind.sentido === 'cai' ? -1 : 1;
  if (meta !== null && meta !== undefined && (atual - meta) * s >= 0) return { chave: 'atingiu', texto: 'Atingiu a meta' };
  if (base !== null && base !== undefined && (atual - base) * s > 0) return { chave: 'melhorou', texto: meta != null ? 'Melhorou, ainda abaixo da meta' : 'Melhorou' };
  if (base !== null && base !== undefined && atual === base) return { chave: 'igual', texto: 'Não mudou' };
  if (base !== null && base !== undefined) return { chave: 'piorou', texto: 'Piorou' };
  return { chave: 'sem', texto: 'Falta o número de antes' };
}

// crescimento de um valor em relação ao de antes: pontos (diferença) e, para contagens, também em %
export function crescimento(ind, base, atual) {
  if (base === null || atual === null || base === undefined || atual === undefined) return null;
  const dif = atual - base;
  const pct = base !== 0 && ind.juntar === 'soma' ? (dif / Math.abs(base)) * 100 : null;
  const melhorou = (ind.sentido === 'cai' ? -dif : dif) > 0;
  return { dif, pct, melhorou, piorou: dif !== 0 && !melhorou };
}

// Tabela de um indicador: uma linha por recorte, com o valor de cada momento, a meta e a situação no último momento lançado.
export function tabelaIndicador(ind, medicoes, momentos = MOMENTOS.map((m) => m.id)) {
  const mapa = medicoes instanceof Map ? medicoes : mapaMedicoes(medicoes);
  return (ind.recortes || []).map((r) => {
    const valores = Object.fromEntries(momentos.map((m) => [m, valorEm(mapa, r.id, m)]));
    const ultimo = [...momentos].reverse().find((m) => m !== 'antes' && valores[m] !== null) || null;
    const base = valores.antes, atual = ultimo ? valores[ultimo] : null;
    return { recorte: r, valores, ultimo, base, atual, crescimento: crescimento(ind, base, atual), situacao: situacaoMeta(ind, base, atual, n(r.meta)) };
  });
}

// ---------- pesquisas ----------
// pesquisas: [{ id, publico, momento, retro, n, respostas: [ {criterios:{<id>:{antes,agora}}, horas, atribuicao, certeza, aplicacao, barreiras[], exemplo} ] | null }]
// respostas só chegam com MINIMO_RESPOSTAS ou mais (o banco esconde as outras).
const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const ordemPesquisa = (p) => (p.momento === 'inicio' ? -1 : ORDEM_MOMENTO[p.momento] ?? 99);

export function resumirPesquisas(pesquisas) {
  const validas = (pesquisas || []).filter((p) => Array.isArray(p.respostas) && p.respostas.length >= MINIMO_RESPOSTAS);
  const depois = validas.filter((p) => p.momento !== 'inicio');
  const todas = depois.flatMap((p) => p.respostas.map((r) => ({ ...r, _p: p })));
  const atribs = todas.filter((r) => ['participante', 'gestor'].includes(r._p.publico)).map((r) => n(r.atribuicao)).filter((v) => v !== null);
  const certs = todas.filter((r) => ['participante', 'gestor'].includes(r._p.publico)).map((r) => n(r.certeza)).filter((v) => v !== null);
  // horas: a pesquisa de participantes mais recente com respostas suficientes
  const partic = depois.filter((p) => p.publico === 'participante').sort((a, b) => ordemPesquisa(b) - ordemPesquisa(a));
  const pHoras = partic.find((p) => p.respostas.some((r) => n(r.horas) !== null));
  const horas = pHoras ? pHoras.respostas.map((r) => n(r.horas)).filter((v) => v !== null) : [];
  const certHoras = pHoras ? pHoras.respostas.map((r) => n(r.certeza)).filter((v) => v !== null) : [];
  const aplic = todas.filter((r) => APLICACAO[r.aplicacao]);
  const contagem = (lista, chave) => lista.reduce((o, r) => { for (const v of [].concat(r[chave] || [])) o[v] = (o[v] || 0) + 1; return o; }, {});
  return {
    total: (pesquisas || []).reduce((s, p) => s + (Number(p.n) || 0), 0),
    validas: validas.length,
    atribuicao: media(atribs), atribuicao_n: atribs.length,
    certeza: media(certs), certeza_n: certs.length,
    horas, horas_momento: pHoras ? pHoras.momento : null, horas_certeza: media(certHoras),
    aplicacao: { n: aplic.length, boa: aplic.filter((r) => ['boa_parte', 'quase_tudo'].includes(r.aplicacao)).length, contagem: contagem(aplic, 'aplicacao') },
    barreiras: contagem(todas, 'barreiras'),
    exemplos: todas.filter((r) => String(r.exemplo || '').trim()).map((r) => ({ texto: String(r.exemplo).trim(), publico: r._p.publico, momento: r._p.momento })),
  };
}

// Evolução de uma percepção: por quem avalia, a linha de base (pesquisa do começo ou "antes" lembrado) e o valor mais recente.
export function evolucaoPercepcao(ind, pesquisas) {
  const validas = (pesquisas || []).filter((p) => Array.isArray(p.respostas) && p.respostas.length >= MINIMO_RESPOSTAS);
  const porPublico = (ind.avaliadores || []).map((pub) => {
    const ps = validas.filter((p) => p.publico === pub).sort((a, b) => ordemPesquisa(a) - ordemPesquisa(b));
    const notas = (p, campo) => p.respostas.map((r) => (r.criterios && r.criterios[ind.id] ? n(r.criterios[ind.id][campo]) : null)).filter((v) => Number.isFinite(v));
    let base = null, baseDe = null, atual = null, atualDe = null, nAtual = 0;
    for (const p of ps) {
      const ag = notas(p, 'agora');
      if (p.retro && base === null) { const an = notas(p, 'antes'); if (an.length) { base = media(an); baseDe = 'antes (lembrando)'; } }
      if (p.momento === 'inicio' && base === null && ag.length) { base = media(ag); baseDe = 'começo'; continue; }
      if (p.momento !== 'inicio' && ag.length) { atual = media(ag); atualDe = p.momento; nAtual = ag.length; }
    }
    return { publico: pub, base, baseDe, atual, atualDe, n: nAtual, dif: base !== null && atual !== null ? atual - base : null };
  });
  const comDif = porPublico.filter((x) => x.dif !== null);
  return { indicador: ind, porPublico, base: media(comDif.map((x) => x.base)), atual: media(comDif.map((x) => x.atual)), dif: media(comDif.map((x) => x.dif)) };
}

// ---------- cálculo do ROI ----------
export function investimentoDe(acordo) {
  const cfg = configDe(acordo), inv = cfg.investimento || {};
  const participantes = n(acordo.participantes) || 0;
  const treinamento = n(inv.treinamento) || 0;
  const horas = cfg.regras.horas_no_custo !== false ? participantes * (n(inv.horas_por_pessoa) || 0) * (n(inv.valor_hora) || 0) : 0;
  const estrutura = n(inv.estrutura) || 0, outros = n(inv.outros) || 0;
  return { treinamento, horas, estrutura, outros, total: treinamento + horas + estrutura + outros, participantes,
    horas_por_pessoa: n(inv.horas_por_pessoa), valor_hora: n(inv.valor_hora), faltando: !treinamento };
}

// momentos lançados de um indicador, em ordem, até 12 meses (regra), sem o "antes"
function momentosDepois(cfg) {
  return MOMENTOS.filter((m) => m.id !== 'antes' && (!cfg.regras.doze_meses || (m.dias ?? 0) <= 365)).map((m) => m.id);
}

export function calcularIndicador(ind, mapa, acordo, resumo = {}) {
  const cfg = configDe(acordo);
  const s = ind.sentido === 'cai' ? -1 : 1;
  const casas = n(ind.casas) ?? 0;
  const r = { indicador: ind, avisos: [], metodos: {}, ganho: 0, valor: 0, usado: null };
  const parts = (ind.recortes || []).filter((x) => x.papel === 'participantes');
  const comp = (ind.recortes || []).find((x) => x.papel === 'comparacao');
  if (!parts.length) { r.avisos.push('Falta dizer qual recorte é o dos participantes.'); return r; }
  // último momento em que os participantes têm número (e o "antes" também)
  const comAntes = parts.filter((x) => valorEm(mapa, x.id, 'antes') !== null);
  if (!comAntes.length) { r.avisos.push('Falta o número de antes do treinamento.'); return r; }
  const depois = momentosDepois(cfg);
  let momento = null, usados = [];
  for (const m of [...depois].reverse()) {
    const u = comAntes.filter((x) => valorEm(mapa, x.id, m) !== null);
    if (u.length) { momento = m; usados = u; break; }
  }
  if (!momento) { r.avisos.push('Ainda não há número lançado depois do treinamento.'); return r; }
  if (usados.length < parts.length) r.avisos.push(`${parts.length - usados.length} recorte(s) dos participantes sem número em "${MOMENTO[momento].curto}": a conta usou só os que têm.`);
  const base = juntar(usados.map((x) => valorEm(mapa, x.id, 'antes')), ind.juntar);
  const atual = juntar(usados.map((x) => valorEm(mapa, x.id, momento)), ind.juntar);
  const melhora = (atual - base) * s;
  Object.assign(r, { momento, base, atual, melhora, casas });

  // métodos possíveis
  r.metodos.antes_depois = { ganho: melhora, texto: `${fmt(base, casas)} → ${fmt(atual, casas)}: melhora de ${comSinal(melhora, casas)} ${ind.unidade}` };
  if (comp) {
    const cb = valorEm(mapa, comp.id, 'antes'), ca = valorEm(mapa, comp.id, momento);
    if (cb !== null && ca !== null) {
      const mc = (ca - cb) * s;
      r.metodos.comparacao = { ganho: melhora - mc, base: cb, atual: ca, melhora: mc,
        texto: `participantes ${comSinal(melhora, casas)}, comparação ${comSinal(mc, casas)} (${fmt(cb, casas)} → ${fmt(ca, casas)}): diferença de ${comSinal(melhora - mc, casas)} ${ind.unidade}` };
    } else r.avisos.push(`O grupo de comparação está sem número em "Antes" ou em "${MOMENTO[momento].curto}".`);
  }
  if (n(ind.tendencia) !== null) {
    const t = n(ind.tendencia) * s;
    r.metodos.tendencia = { ganho: melhora - t, texto: `melhora ${comSinal(melhora, casas)} menos o que mudaria sozinho (${comSinal(t, casas)}) = ${comSinal(melhora - t, casas)} ${ind.unidade}` };
  }
  // estimativa: o que o RH informou no Acordo vale sempre; a média das pesquisas só entra quando não há grupo de comparação
  // (com comparação, ela é o jeito mais confiável de isolar o efeito; a estimativa das pesquisas fica para quem não tem)
  const semComp = !r.metodos.comparacao;
  const atrib = n(ind.atribuicao) ?? (semComp ? resumo.atribuicao ?? null : null);
  const cert = n(ind.certeza) ?? (semComp ? resumo.certeza ?? null : null);
  if (atrib !== null && cert !== null) {
    const g = melhora > 0 ? melhora * (atrib / 100) * (cert / 100) : melhora;
    const origem = n(ind.atribuicao) !== null ? 'informado no Acordo' : 'média das pesquisas';
    r.metodos.estimativa = { ganho: g, atribuicao: atrib, certeza: cert, origem,
      texto: `${fmt(melhora, casas)} × ${pctTexto(atrib)} veio do treinamento × ${pctTexto(cert)} de certeza (${origem}) = ${fmt(g, Math.max(casas, 1))} ${ind.unidade}` };
  }

  // escolha pelo método do Acordo
  const metodo = cfg.metodo || 'combinado';
  const ok = (k) => r.metodos[k] && Number.isFinite(r.metodos[k].ganho);
  let usado = null;
  if (metodo === 'comparacao' && ok('comparacao')) usado = 'comparacao';
  else if (metodo === 'estimativa' && ok('estimativa')) usado = 'estimativa';
  else if (metodo === 'antes_depois') usado = ok('tendencia') ? 'tendencia' : 'antes_depois';
  if (!usado) {
    if (metodo !== 'combinado') r.avisos.push(`O método escolhido (${METODOS[metodo].nome}) ainda não tem os números: a conta usou o combinado.`);
    const cand = ['comparacao', 'tendencia', 'estimativa'].filter(ok);
    if (cand.length) usado = cand.reduce((a, b) => (r.metodos[b].ganho < r.metodos[a].ganho ? b : a));
    else { usado = 'antes_depois'; r.avisos.push('Sem comparação, tendência nem estimativa: o ganho é o antes e depois puro e pode estar exagerado. Responda a atribuição e a certeza (no Acordo ou pela pesquisa).'); }
  }
  r.usado = usado;
  const g = r.metodos[usado].ganho;
  if (g < 0) r.avisos.push('O número piorou em relação ao esperado: não entra no benefício.');
  r.ganho = Math.max(0, g);
  if (ind.entra_no_roi) {
    if (n(ind.valor_unidade) > 0) r.valor = r.ganho * n(ind.valor_unidade);
    else r.avisos.push('Falta o valor de 1 unidade em reais: este número ainda não entra no ROI.');
  }
  return r;
}

export function calcularHoras(ind, acordo, resumo = {}, mapa = new Map(), hoje = new Date().toISOString().slice(0, 10)) {
  const r = { indicador: ind, avisos: [], ganho: 0, valor: 0, horas: true };
  const participantes = n(acordo.participantes) || 0;
  let semanas = n(ind.semanas) || 0;
  // "só o que já aconteceu": não conta semanas que ainda não passaram desde o começo do treinamento até a pesquisa (ou hoje)
  const cfg = configDe(acordo);
  if (cfg.regras.so_aconteceu !== false && acordo.inicio && semanas) {
    const ate = [resumo.horas_momento && dataDoMomento(acordo, resumo.horas_momento), hoje].filter(Boolean).sort()[0];
    const passadas = Math.max(0, Math.floor((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${String(acordo.inicio).slice(0, 10)}T12:00:00Z`)) / (7 * 86400000)));
    if (passadas < semanas) { r.avisos.push(`Só ${passadas} semanas se passaram desde o começo do treinamento: a conta usou ${passadas} (e não ${semanas}).`); semanas = passadas; }
  }
  let mediaPorPessoa = null, fonte = null;
  if (resumo.horas && resumo.horas.length) {
    const soma = resumo.horas.reduce((a, b) => a + b, 0);
    const divisor = Math.max(participantes, resumo.horas.length);
    mediaPorPessoa = divisor ? soma / divisor : 0;
    fonte = `pesquisa com os participantes (${resumo.horas.length} responderam de ${participantes}; quem não respondeu conta zero)`;
    Object.assign(r, { respostas: resumo.horas.length, soma });
  } else {
    const m = [...MOMENTOS].reverse().find((x) => valorEm(mapa, `${ind.id}:media`, x.id) !== null);
    if (m) { mediaPorPessoa = valorEm(mapa, `${ind.id}:media`, m.id); fonte = `número lançado em "${m.curto}"`; }
  }
  if (mediaPorPessoa === null) { r.avisos.push('Ainda não há resposta da pesquisa dos participantes (ou número lançado) sobre as horas.'); return r; }
  if (!participantes) r.avisos.push('Falta o número de participantes no Acordo.');
  if (!semanas) r.avisos.push('Falta dizer por quantas semanas as horas contam.');
  let cert = n(ind.certeza) ?? resumo.horas_certeza ?? resumo.certeza ?? null, certFonte = n(ind.certeza) !== null ? 'informada no Acordo' : 'média das pesquisas';
  if (cert === null) { cert = 50; certFonte = 'não informada: usamos 50% (conservador)'; r.avisos.push('Certeza das horas não informada: a conta usou 50%.'); }
  const total = mediaPorPessoa * participantes * semanas;
  const ajustadas = total * (cert / 100);
  Object.assign(r, { mediaPorPessoa, fonte, semanas, participantes, total, certeza: cert, certFonte, ajustadas, ganho: ajustadas, usado: 'horas',
    texto: `${fmt(mediaPorPessoa, 2)} h por semana em média × ${fmt(participantes)} participantes × ${fmt(semanas)} semanas = ${fmt(total)} h × ${pctTexto(cert)} de certeza = ${fmt(ajustadas)} h` });
  if (ind.entra_no_roi !== false) {
    if (n(ind.valor_unidade) > 0) r.valor = ajustadas * n(ind.valor_unidade);
    else r.avisos.push('Falta o valor de 1 hora em reais.');
  }
  return r;
}

export function pontoDeEquilibrio(acordo, total = investimentoDe(acordo).total) {
  const cfg = configDe(acordo);
  return cfg.indicadores.filter((i) => i.tipo !== 'percepcao' && i.entra_no_roi !== false && n(i.valor_unidade) > 0)
    .map((i) => ({ indicador: i, unidades: total ? paraCima(total / n(i.valor_unidade), i.tipo === 'horas' ? 0 : (n(i.casas) ?? 0) === 0 ? 0 : 1) : 0 }));
}

export function calcularAcordo(acordo, medicoes, pesquisas) {
  const cfg = configDe(acordo);
  const mapa = medicoes instanceof Map ? medicoes : mapaMedicoes(medicoes);
  const resumo = resumirPesquisas(pesquisas);
  const inv = investimentoDe(acordo);
  const numeros = cfg.indicadores.filter((i) => i.tipo !== 'percepcao')
    .map((i) => (i.tipo === 'horas' ? calcularHoras(i, acordo, resumo, mapa) : calcularIndicador(i, mapa, acordo, resumo)));
  const percepcoes = cfg.indicadores.filter((i) => i.tipo === 'percepcao').map((i) => evolucaoPercepcao(i, pesquisas));
  const beneficio = numeros.reduce((s, x) => s + (x.valor || 0), 0);
  const liquido = beneficio - inv.total;
  const roi = inv.total ? (liquido / inv.total) * 100 : null;
  const porReal = inv.total ? beneficio / inv.total : null;
  const avisos = [];
  if (inv.faltando) avisos.push('Falta o valor do treinamento no investimento (Acordo, passo 3).');
  if (!acordo.participantes) avisos.push('Falta o número de participantes (Acordo, passo 1).');
  for (const x of numeros) for (const a of x.avisos) avisos.push(`${x.indicador.nome}: ${a}`);
  const comValor = numeros.filter((x) => x.valor > 0).length;
  return { cfg, investimento: inv, numeros, percepcoes, resumo, beneficio, liquido, roi, porReal, comValor,
    recuperado: inv.total ? Math.min(100, (beneficio / inv.total) * 100) : null,
    equilibrio: pontoDeEquilibrio(acordo, inv.total), avisos, mapa };
}

// "Para fazer": o que falta para o ROI sair (Acordo, números por momento, pesquisas)
export function pendencias(acordo, medicoes, pesquisas, hoje = new Date().toISOString().slice(0, 10)) {
  const cfg = configDe(acordo), mapa = mapaMedicoes(medicoes), lista = [];
  if (!cfg.indicadores.length) lista.push({ tipo: 'acordo', texto: 'Escolher o que medir (Acordo, passo 1).' });
  if (!n((cfg.investimento || {}).treinamento)) lista.push({ tipo: 'acordo', texto: 'Informar o investimento (Acordo, passo 3).' });
  for (const m of cfg.momentos || []) {
    const data = dataDoMomento(acordo, m);
    if (m !== 'antes' && data && data > hoje) continue;
    const faltam = cfg.indicadores.filter((i) => i.tipo === 'numero').filter((i) => (i.recortes || []).some((r) => valorEm(mapa, r.id, m) === null));
    if (faltam.length) lista.push({ tipo: 'numeros', momento: m, texto: `Lançar os números de "${MOMENTO[m].nome}" (${faltam.length} indicador${faltam.length > 1 ? 'es' : ''}).` });
  }
  const precisa = new Set(cfg.indicadores.filter((i) => i.tipo === 'percepcao').flatMap((i) => i.avaliadores || []));
  if (cfg.indicadores.some((i) => i.tipo === 'horas')) precisa.add('participante');
  for (const pub of precisa) if (!(pesquisas || []).some((p) => p.publico === pub)) lista.push({ tipo: 'pesquisa', publico: pub, texto: `Criar a pesquisa para ${PUBLICOS[pub].nome.toLowerCase()}.` });
  return lista;
}

// Perguntas de uma pesquisa (a página pública e a prévia usam a mesma lista)
export function perguntasDaPesquisa(cfg, publico) {
  const criterios = (cfg.indicadores || []).filter((i) => i.tipo === 'percepcao' && (i.avaliadores || []).includes(publico))
    .map((i) => ({ id: i.id, nome: i.nome, comportamentos: i.comportamentos || [] }));
  const temNumeros = (cfg.indicadores || []).some((i) => i.tipo === 'numero');
  const temHoras = (cfg.indicadores || []).some((i) => i.tipo === 'horas');
  return {
    criterios,
    horas: publico === 'participante' && temHoras,
    atribuicao: ['participante', 'gestor'].includes(publico) && (temNumeros || temHoras),
    aplicacao: ['participante', 'gestor', 'equipe'].includes(publico),
    barreiras: ['participante', 'gestor'].includes(publico),
    exemplo: true,
  };
}
