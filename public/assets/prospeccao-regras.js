// Regras puras da Prospecção (Vendas → Prospecção), testáveis no Node. Pedido da Juliana (18/12/2026): "essa parte está muito poluída e
// meio confusa; talvez cooperativas de crédito, cooperativas agro, empresas, franqueadoras; e dentro de cada um algum tipo de filtro,
// como nas de crédito por sistema, inativo, ativo".
// A tela mostra primeiro os 4 GRUPOS (cartões) e, dentro do grupo escolhido, só os filtros que fazem sentido para ele:
//   crédito: sistema (botões), central, estado, porte;  agro: estado, porte;  empresas: segmento, estado, porte;  franqueadoras: porte, estado.
// Em todos: quem é (nunca comprou, cliente inativo, cliente ativo), em que pé está (a prospectar, em conversa, fechadas, perdidas),
// responsável e a busca.

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const GRUPOS = [
  { id: 'credito', nome: 'Cooperativas de crédito', icone: '🏦', desc: 'Sicoob, Sicredi, Cresol, Unicred e outros sistemas', filtros: ['sistema', 'central', 'uf', 'porte'] },
  { id: 'agro', nome: 'Cooperativas do agro', icone: '🌾', desc: 'Cooperativas agropecuárias médias e grandes', filtros: ['uf', 'porte'] },
  { id: 'empresas', nome: 'Empresas', icone: '🏢', desc: 'Empresas, Sistema S, instituições e outros', filtros: ['segmento', 'uf', 'porte'] },
  { id: 'franquias', nome: 'Franqueadoras', icone: '🏪', desc: 'Redes de franquia', filtros: ['porte', 'uf'] },
];
export const NOME_GRUPO = Object.fromEntries(GRUPOS.map((g) => [g.id, g.nome]));

const SISTEMAS_CREDITO = new Set(['sicoob', 'sicredi', 'cresol', 'unicred', 'ailos', 'credisis', 'uniprime', 'independentes', 'central']);

// Em qual dos 4 grupos a empresa entra (pelo sistema, segmento e tipo do cadastro).
export function grupoDe(e) {
  const emp = e || {};
  const s = norm(emp.sistema), seg = norm(emp.segmento), tipo = norm(emp.tipo);
  if (s === 'franquias' || seg.includes('franquia')) return 'franquias';
  if (s === 'agro' || (tipo === 'cooperativa' && /agro|agropecu/.test(seg))) return 'agro';
  if (SISTEMAS_CREDITO.has(s) || seg.includes('credito') || (tipo === 'cooperativa' && !seg)) return 'credito';
  return 'empresas';
}

// Em que pé está (uma linha só, no lugar do funil inteiro: o detalhe de cada etapa continua no Pipeline)
export const FASES = [['prospectar', 'A prospectar'], ['conversa', 'Em conversa'], ['fechado', 'Fechadas'], ['perdido', 'Perdidas'], ['', 'Todas']];
export const faseDe = (o) => (o.etapa === 'prospectar' ? 'prospectar' : o.etapa === 'fechado' ? 'fechado' : o.etapa === 'perdido' ? 'perdido' : 'conversa');

// Quem é: a situação do cliente (a mesma da ficha: automática pelo banco, ou a escolhida à mão)
export const QUEM = [['', 'Todas'], ['nunca', 'Nunca compraram'], ['ex_cliente', 'Clientes inativos'], ['ativa', 'Clientes ativos']];

// Fora da lista por padrão: as marcadas como cadastro repetido (aparecem só ao pedir)
export const REPETIDO = 'Cadastro repetido';
export const ehRepetido = (o) => o.lista === REPETIDO;

export const ESTADO_INICIAL = { grupo: 'credito', quem: '', fase: 'prospectar', sistema: '', central: '', uf: '', porte: '', segmento: '', responsavel: '', texto: '', repetidos: false, limite: 100 };

// Conta cada grupo: total, a prospectar, em conversa (para os 4 cartões do alto)
export function contarGrupos(base, { situacao = () => 'nunca', quem = '' } = {}) {
  const c = Object.fromEntries(GRUPOS.map((g) => [g.id, { total: 0, prospectar: 0, conversa: 0 }]));
  c.todas = { total: 0, prospectar: 0, conversa: 0 };
  for (const o of base) {
    if (ehRepetido(o)) continue;
    if (quem && situacao(o) !== quem) continue;
    const f = faseDe(o);
    for (const k of [grupoDe(o.empresa), 'todas']) {
      c[k].total += 1;
      if (f === 'prospectar') c[k].prospectar += 1;
      if (f === 'conversa') c[k].conversa += 1;
    }
  }
  return c;
}

// Aplica os filtros. Devolve { doGrupo (para contar as opções), lista (filtrada), contas: {quem, fase, sistema} }
export function filtrar(base, est, { situacao = () => 'nunca', contatosDe = () => [] } = {}) {
  const e = (o) => o.empresa || {};
  const doGrupo = base.filter((o) => (est.repetidos ? ehRepetido(o) : !ehRepetido(o)) && (!est.grupo || est.grupo === 'todas' || grupoDe(e(o)) === est.grupo));
  const t = norm(est.texto).trim();
  const passa = (o, ignorar = '') => {
    const emp = e(o);
    if (ignorar !== 'quem' && est.quem && situacao(o) !== est.quem) return false;
    if (ignorar !== 'fase' && est.fase && faseDe(o) !== est.fase) return false;
    if (ignorar !== 'sistema' && est.sistema && (emp.sistema || 'Sem sistema') !== est.sistema) return false;
    if (est.central && emp.central !== est.central) return false;
    if (est.uf && emp.uf !== est.uf) return false;
    if (est.porte && emp.porte !== est.porte) return false;
    if (est.segmento && (emp.segmento || 'Sem segmento') !== est.segmento) return false;
    if (est.responsavel === '-' ? o.responsavel_id : est.responsavel && o.responsavel_id !== est.responsavel && o.repasse_para !== est.responsavel) return false;
    if (t && !norm([emp.nome, emp.razao_social, emp.cidade, emp.uf, emp.central, emp.cnpj, emp.cnpj && String(emp.cnpj).replace(/\D/g, ''), o.titulo, ...contatosDe(o.empresa_id).map((c) => c.nome)].join(' ')).includes(t)) return false;
    return true;
  };
  const lista = doGrupo.filter((o) => passa(o));
  const conta = (campo, f) => { const m = {}; for (const o of doGrupo) if (passa(o, campo)) { const k = f(o); m[k] = (m[k] || 0) + 1; } return m; };
  return {
    doGrupo, lista,
    contas: {
      quem: conta('quem', (o) => situacao(o)),
      fase: conta('fase', faseDe),
      sistema: conta('sistema', (o) => e(o).sistema || 'Sem sistema'),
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
const PESO_FASE = { conversa: 0, prospectar: 0, fechado: 1, perdido: 2 };
export function ordenar(lista) {
  return [...lista].sort((a, b) => PESO_FASE[faseDe(a)] - PESO_FASE[faseDe(b)]
    || (a.proximo_contato_em || '9').localeCompare(b.proximo_contato_em || '9')
    || Number((b.empresa && b.empresa.total_notas) || 0) - Number((a.empresa && a.empresa.total_notas) || 0)
    || norm(a.empresa && a.empresa.nome).localeCompare(norm(b.empresa && b.empresa.nome)));
}
