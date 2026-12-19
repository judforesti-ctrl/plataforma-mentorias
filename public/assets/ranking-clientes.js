// Melhores clientes (Financeiro → Visão geral → Visão da direção). Pedido da Juliana em 19/12/2026, depois de achar a Unicred
// fora do ranking: "quero ver meus melhores clientes, por margem, por segmento, por estado, por carteira (queremos colocar clientes
// nas carteiras das pessoas)" e "não quero cometer os mesmos erros da planilha na plataforma".
// FATURADO = a mesma base do Desempenho e dos Relatórios (`faturamentoNF` de relatorios-financeiros.js, `d.fat` no Financeiro): nota fiscal emitida pela data da nota, com o
// cliente ATENDIDO (nota_alocacoes), não quem pagou. Antes o ranking lia só as linhas de Turmas e mentorias, que existem só para o
// que estava em andamento em 30/10/2026: a Unicred Integração (fev a abr, R$ 210.600) e o Sicoob Centro BR ficavam de fora.
// PREVISTO (só em "ano inteiro com o previsto"): linhas da plataforma em aberto (ainda sem nota) com data no período.
// CUSTOS = despesas ligadas ao cliente (turma, mentoria, módulo ou o próprio cliente), sem impostos nem despesa pessoal de sócia.
// MARGEM = faturado + previsto − custos − imposto (alíquota real do Financeiro).
// Contas puras (testadas no Node com os dados reais); a tela fica em telas/financeiro-painel.js.
import { arred, impostoSobre } from './financeiro-regras.js';

export const VER_POR = [['cliente', 'Cliente'], ['segmento', 'Segmento'], ['estado', 'Estado'], ['sistema', 'Sistema'], ['carteira', 'Carteira']];
export const SEM = { segmento: 'Sem segmento', estado: 'Sem estado', sistema: 'Sem sistema', carteira: 'Sem carteira' };

// Um número por cliente no período [de, ate]. itens = faturamentoNF().itens; linhas = fin_receber (para o previsto).
export function porCliente({ itens = [], linhas = [], despesas = [], de, ate, hoje, comPrevisto = false, empresaDaDespesa = () => null,
  pct = 0, ignorarPlanos = new Map(), semNota = (l) => !!l.sem_nota }) {
  const fimReal = hoje && hoje < ate ? hoje : ate;
  const por = new Map();
  const pega = (id) => { if (!por.has(id)) por.set(id, { empresa_id: id, faturado: 0, previsto: 0, custos: 0, notas: 0 }); return por.get(id); };
  for (const x of itens) {
    if (!x.empresa_id || !(x.data >= de && x.data <= fimReal)) continue;
    const c = pega(x.empresa_id); c.faturado += Number(x.valor || 0); c.notas += 1;
  }
  if (comPrevisto) {
    for (const l of linhas) {
      if (l.situacao !== 'aberto' || l.nota_emitida_em || !l.empresa_id || !l.data || semNota(l) || ignorarPlanos.has(l.plano_id)) continue;
      if (l.data >= de && l.data <= ate) pega(l.empresa_id).previsto += Number(l.valor || 0);
    }
  }
  for (const x of despesas) {
    if (x.categoria === 'impostos' || x.categoria === 'socia' || !(x.data >= de && x.data <= ate)) continue;
    const id = empresaDaDespesa(x);
    if (id) pega(id).custos += Number(x.valor || 0);
  }
  return [...por.values()].map((c) => {
    const faturado = arred(c.faturado), previsto = arred(c.previsto), custos = arred(c.custos);
    const total = arred(faturado + previsto), imposto = impostoSobre(total, pct);
    const margem = arred(total - custos - imposto);
    return { empresa_id: c.empresa_id, faturado, previsto, total, custos, imposto, margem, notas: c.notas,
      margem_pct: total ? Math.round(margem / total * 1000) / 10 : null };
  }).filter((c) => c.total > 0);
}

// Em que grupo o cliente entra em cada "Ver por" (empresa = linha de empresas; carteira = nome da dona da carteira)
export function grupoDo(por, empresa, nomeCarteira = () => null) {
  const e = empresa || {};
  if (por === 'segmento') return limpo(e.segmento) || SEM.segmento;
  if (por === 'estado') return limpo(e.uf).toUpperCase() || SEM.estado;
  if (por === 'sistema') return limpo(e.sistema) || SEM.sistema;
  if (por === 'carteira') return (e.carteira_id && nomeCarteira(e.carteira_id)) || SEM.carteira;
  return e.id || null;
}
const limpo = (t) => String(t || '').trim();

// Filtros (segmento, estado, carteira): vazio = todos. Valor do filtro = o mesmo texto de grupoDo.
export function filtrar(lista, filtros = {}, empresaDe = () => ({}), nomeCarteira = () => null) {
  return lista.filter((c) => {
    const e = empresaDe(c.empresa_id);
    for (const k of ['segmento', 'estado', 'sistema', 'carteira']) if (filtros[k] && grupoDo(k, e, nomeCarteira) !== filtros[k]) return false;
    return true;
  });
}

// Soma por grupo (segmento, estado, sistema ou carteira); cada grupo diz quantos clientes tem e qual é o maior.
export function agrupar(lista, por, empresaDe = () => ({}), nomeCarteira = () => null) {
  const g = new Map();
  for (const c of lista) {
    const k = grupoDo(por, empresaDe(c.empresa_id), nomeCarteira);
    if (!g.has(k)) g.set(k, { grupo: k, faturado: 0, previsto: 0, total: 0, custos: 0, imposto: 0, margem: 0, clientes: 0, maior: null });
    const x = g.get(k);
    for (const f of ['faturado', 'previsto', 'total', 'custos', 'imposto', 'margem']) x[f] = arred(x[f] + c[f]);
    x.clientes += 1;
    if (!x.maior || c.total > x.maior.total) x.maior = c;
  }
  return [...g.values()].map((x) => ({ ...x, margem_pct: x.total ? Math.round(x.margem / x.total * 1000) / 10 : null }));
}

// Valores que aparecem em cada filtro (só os que têm cliente na lista), do maior faturamento para o menor
export function opcoesDoFiltro(lista, campo, empresaDe = () => ({}), nomeCarteira = () => null) {
  return agrupar(lista, campo, empresaDe, nomeCarteira).sort((a, b) => b.total - a.total).map((x) => x.grupo);
}

// Ordem: pelo que está escolhido (total = faturamento, margem), maior primeiro
export const ordenar = (lista, por = 'total') => [...lista].sort((a, b) => b[por] - a[por] || b.total - a.total);
