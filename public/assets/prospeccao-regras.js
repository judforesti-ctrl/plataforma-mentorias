// Regras puras da Prospecção (Vendas → Prospecção), testáveis no Node. Pedido da Juliana (18/12/2026): "essa parte está muito poluída e
// meio confusa; talvez cooperativas de crédito, cooperativas agro, empresas, franqueadoras; e dentro de cada um algum tipo de filtro,
// como nas de crédito por sistema, inativo, ativo".
// A tela mostra primeiro os 5 GRUPOS (cartões; o 5º, produtores rurais, desde 19/12/2026) e, dentro do grupo escolhido, só os filtros que fazem sentido para ele:
//   crédito: sistema (botões), central, estado, porte;  agro: estado, porte;  empresas: segmento, estado, porte;  franqueadoras: porte, estado.
// Em todos: quem é (nunca comprou, cliente inativo, cliente ativo), em que pé está (a prospectar, em conversa, fechadas, perdidas),
// responsável e a busca.

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const GRUPOS = [
  { id: 'credito', nome: 'Cooperativas de crédito', icone: '🏦', desc: 'Sicoob, Sicredi, Cresol, Unicred e outros sistemas', filtros: ['sistema', 'central', 'uf', 'porte'] },
  { id: 'agro', nome: 'Cooperativas do agro', icone: '🌾', desc: 'Cooperativas agropecuárias médias e grandes', filtros: ['uf', 'porte'] },
  { id: 'empresas', nome: 'Empresas', icone: '🏢', desc: 'Empresas, Sistema S, instituições e outros', filtros: ['segmento', 'uf', 'porte'] },
  { id: 'franquias', nome: 'Franqueadoras', icone: '🏪', desc: 'Redes de franquia', filtros: ['porte', 'uf'] },
  // 19/12/2026, pedido da Juliana: "crie uma categoria nova de produtor rural Holambra" (149 contatos da aba Leads Holambra)
  { id: 'produtores', nome: 'Produtores rurais', icone: '🌷', desc: 'Produtores rurais de Holambra e região', filtros: ['uf'] },
];
export const NOME_GRUPO = Object.fromEntries(GRUPOS.map((g) => [g.id, g.nome]));

const SISTEMAS_CREDITO = new Set(['sicoob', 'sicredi', 'cresol', 'unicred', 'ailos', 'credisis', 'uniprime', 'independentes', 'central']);

// Em qual dos 4 grupos a empresa entra (pelo sistema, segmento e tipo do cadastro).
export function grupoDe(e) {
  const emp = e || {};
  const s = norm(emp.sistema), seg = norm(emp.segmento), tipo = norm(emp.tipo);
  if (s === 'franquias' || seg.includes('franquia')) return 'franquias';
  if (seg.includes('produtor rural') || s.startsWith('produtores')) return 'produtores';
  if (s === 'agro' || (tipo === 'cooperativa' && /agro|agropecu/.test(seg))) return 'agro';
  if (SISTEMAS_CREDITO.has(s) || seg.includes('credito') || (tipo === 'cooperativa' && !seg)) return 'credito';
  return 'empresas';
}

// Em que pé está (uma linha só, no lugar do funil inteiro: o detalhe de cada etapa continua no Pipeline)
// 'sem' = cliente (ativo ou inativo) sem nenhuma conversa aberta na plataforma: entra na lista como uma linha da empresa
// (`semConversa`), para "Clientes ativos" mostrar todos os clientes (18/12/2026); o chip só aparece quando há alguma
export const FASES = [['prospectar', 'A prospectar'], ['conversa', 'Em conversa'], ['fechado', 'Fechadas'], ['perdido', 'Perdidas'], ['sem', 'Sem conversa'], ['', 'Todas']];
export const faseDe = (o) => (o.semConversa ? 'sem' : o.etapa === 'prospectar' ? 'prospectar' : o.etapa === 'fechado' ? 'fechado' : o.etapa === 'perdido' ? 'perdido' : 'conversa');

// Uma linha para cada cliente (já comprou) que não tem nenhuma conversa na plataforma
export function linhasSemConversa(empresas, oportunidades, situacao) {
  const comConversa = new Set(oportunidades.map((o) => o.empresa_id));
  return empresas.filter((e) => !comConversa.has(e.id) && !/^cliente sem nome/i.test(e.nome || '') && situacao({ empresa: e, empresa_id: e.id }) !== 'nunca')
    .map((e) => ({ id: `emp:${e.id}`, empresa_id: e.id, empresa: e, etapa: null, semConversa: true }));
}

// Quem é: a situação do cliente (a mesma da ficha: automática pelo banco, ou a escolhida à mão)
export const QUEM = [['', 'Todas'], ['nunca', 'Nunca compraram'], ['ex_cliente', 'Clientes inativos'], ['ativa', 'Clientes ativos']];

// Fora da lista por padrão: as marcadas como cadastro repetido (aparecem só ao pedir)
export const REPETIDO = 'Cadastro repetido';
export const ehRepetido = (o) => o.lista === REPETIDO;

export const ESTADO_INICIAL = { grupo: 'credito', quem: '', fase: 'prospectar', sistema: '', central: '', uf: '', porte: '', segmento: '', responsavel: '', texto: '', repetidos: false, limite: 100 };

// Conta cada grupo para os 4 cartões do alto: total de EMPRESAS (o mesmo número do "Todas" da linha "Quem"; uma empresa com
// duas conversas conta uma vez) e quantas conversas estão a prospectar e em conversa
export function contarGrupos(base, { situacao = () => 'nunca', quem = '' } = {}) {
  const c = Object.fromEntries(GRUPOS.map((g) => [g.id, { total: 0, prospectar: 0, conversa: 0, _emps: new Set() }]));
  c.todas = { total: 0, prospectar: 0, conversa: 0, _emps: new Set() };
  for (const o of base) {
    if (ehRepetido(o)) continue;
    if (quem && situacao(o) !== quem) continue;
    const f = faseDe(o);
    for (const k of [grupoDe(o.empresa), 'todas']) {
      c[k]._emps.add(o.empresa_id);
      if (f === 'prospectar') c[k].prospectar += 1;
      if (f === 'conversa') c[k].conversa += 1;
    }
  }
  for (const v of Object.values(c)) { v.total = v._emps.size; delete v._emps; }
  return c;
}

// Aplica os filtros. Devolve { doGrupo (para contar as opções), lista (filtrada), contas: {quem, fase, sistema} }
export function filtrar(base, est, { situacao = () => 'nunca', contatosDe = () => [] } = {}) {
  const e = (o) => o.empresa || {};
  const doGrupo = base.filter((o) => (est.repetidos ? ehRepetido(o) : !ehRepetido(o)) && (!est.grupo || est.grupo === 'todas' || grupoDe(e(o)) === est.grupo));
  const t = norm(est.texto).trim();
  const passa = (o, ignorar = []) => {
    const emp = e(o);
    if (!ignorar.includes('quem') && est.quem && situacao(o) !== est.quem) return false;
    if (!ignorar.includes('fase') && est.fase && faseDe(o) !== est.fase) return false;
    if (!ignorar.includes('sistema') && est.sistema && (emp.sistema || 'Sem sistema') !== est.sistema) return false;
    if (est.central && emp.central !== est.central) return false;
    if (est.uf && emp.uf !== est.uf) return false;
    if (est.porte && emp.porte !== est.porte) return false;
    if (est.segmento && (emp.segmento || 'Sem segmento') !== est.segmento) return false;
    if (est.responsavel === '-' ? o.responsavel_id : est.responsavel && o.responsavel_id !== est.responsavel && o.repasse_para !== est.responsavel) return false;
    if (t && !norm([emp.nome, emp.razao_social, emp.cidade, emp.uf, emp.central, emp.cnpj, emp.cnpj && String(emp.cnpj).replace(/\D/g, ''), o.titulo, ...contatosDe(o.empresa_id).map((c) => c.nome)].join(' ')).includes(t)) return false;
    return true;
  };
  const lista = doGrupo.filter((o) => passa(o));
  const conta = (ignorar, f) => { const m = {}; for (const o of doGrupo) if (passa(o, ignorar)) { const k = f(o); m[k] = (m[k] || 0) + 1; } return m; };
  // "Quem" conta EMPRESAS (um cliente com duas conversas é um cliente só); as outras contas são de linhas da lista
  const contaEmpresas = (ignorar, f) => {
    const m = {}, vistas = new Set();
    for (const o of doGrupo) {
      if (!passa(o, ignorar) || vistas.has(o.empresa_id)) continue;
      vistas.add(o.empresa_id);
      const k = f(o); m[k] = (m[k] || 0) + 1;
    }
    return m;
  };
  return {
    doGrupo, lista,
    contas: {
      // "Quem" conta em todas as etapas (18/12/2026: com a etapa "A prospectar" escolhida, "Clientes ativos" dava sempre 0, porque
      // cliente ativo nunca está em A prospectar); "Etapa" conta só dentro de quem foi escolhido
      quem: contaEmpresas(['quem', 'fase'], (o) => situacao(o)),
      fase: conta(['fase'], faseDe),
      sistema: conta(['sistema'], (o) => e(o).sistema || 'Sem sistema'),
    },
  };
}

// Valores de um campo dentro do grupo (para as caixas de escolha), do mais comum ao menos comum
export function opcoesDe(lista, campo, vazio = '') {
  const m = new Map();
  for (const o of lista) {
    const v = (o.empresa && o.empresa[campo]) || vazio;
    if (!v) continue;
    m.set(v, (m.get(v) || 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'pt-BR'));
}

// Ordem da lista: em aberto primeiro (fechadas e perdidas no fim), depois o retorno marcado mais perto, quem mais comprou e o nome
const PESO_FASE = { conversa: 0, prospectar: 0, fechado: 1, sem: 1, perdido: 2 };
export function ordenar(lista) {
  return [...lista].sort((a, b) => PESO_FASE[faseDe(a)] - PESO_FASE[faseDe(b)]
    || (a.proximo_contato_em || '9').localeCompare(b.proximo_contato_em || '9')
    || Number((b.empresa && b.empresa.total_notas) || 0) - Number((a.empresa && a.empresa.total_notas) || 0)
    || norm(a.empresa && a.empresa.nome).localeCompare(norm(b.empresa && b.empresa.nome)));
}
