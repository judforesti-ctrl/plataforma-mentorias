// Histórico completo de um cliente (pedido da Juliana, 19/12/2026: "quero poder entrar no cliente e ver todo o histórico dele,
// com contatos feitos, notas emitidas etc."). Contas puras, sem banco nem tela: telas/cliente-historico.js monta a página.
// O faturamento vem dos itens de faturamentoNF (relatorios-financeiros.js): a MESMA conta do Desempenho, dos Relatórios e da
// Visão da direção, então o total do cliente aqui bate com o do ranking.

const arred = (v) => Math.round(Number(v || 0) * 100) / 100;
const soma = (lista, f = (x) => x) => arred(lista.reduce((a, x) => a + Number(f(x) || 0), 0));
const dia = (q) => String(q || '').slice(0, 10);
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const digitos = (t) => String(t || '').replace(/\D/g, '');

// tipos de acontecimento da linha do tempo, na ordem dos botões
export const TIPOS = [
  ['nota', '🧾', 'Notas fiscais'],
  ['recebido', '✅', 'Pagamentos recebidos'],
  ['conversa', '💬', 'Conversas'],
  ['proposta', '📄', 'Propostas'],
  ['venda', '🤝', 'Vendas'],
  ['aula', '🎓', 'Encontros das turmas'],
  ['sessao', '🧭', 'Sessões de mentoria'],
  ['contato', '👤', 'Contatos cadastrados'],
];
export const ICONE = Object.fromEntries(TIPOS.map(([k, i]) => [k, i]));

// a mesma nota aparece em vários itens quando é dividida (vários programas ou clientes): junta por nota
export const chaveDaNota = (x) => (x.origem === 'nota' ? `n:${x.nota_id || x.numero}` : `p:${x.cnpj}:${x.numero || x.ref}:${x.data}`);

// as notas fiscais do cliente (a parte de cada nota que é dele), da mais nova para a mais antiga
export function notasDoCliente(itens, id) {
  const por = new Map();
  for (const x of itens) {
    if (x.empresa_id !== id) continue;
    const k = chaveDaNota(x);
    const n = por.get(k) || { chave: k, data: x.data, numero: x.numero || null, cnpj: x.cnpj, origem: x.origem, valor: 0, programas: [], tomador: x.tomador || null, refs: [], alocada: !!x.alocada };
    n.valor += Number(x.valor || 0);
    if (x.programa && !n.programas.includes(x.programa)) n.programas.push(x.programa);
    if (x.ref && x.origem === 'plataforma') n.refs.push(x.ref);
    por.set(k, n);
  }
  return [...por.values()].map((n) => ({ ...n, valor: arred(n.valor) }))
    .sort((a, b) => b.data.localeCompare(a.data) || String(b.numero || '').localeCompare(String(a.numero || ''), 'pt', { numeric: true }));
}

// notas que este CNPJ recebeu (pagou) por outros clientes: o Sescoop, o Instituto Cresol… A nota importada diz quem recebeu
// (tomador); na plataforma é o pagador do plano (refsPagas = as linhas desses planos)
export function notasPorOutros(itens, id, refsPagas = new Set()) {
  const por = new Map();
  for (const x of itens) {
    const dele = x.origem === 'nota' ? x.tomador === id : refsPagas.has(x.ref);
    if (!dele || x.empresa_id === id) continue;
    const k = chaveDaNota(x);
    const n = por.get(k) || { chave: k, data: x.data, numero: x.numero || null, cnpj: x.cnpj, origem: x.origem, valor: 0, clientes: [] };
    n.valor += Number(x.valor || 0);
    const c = n.clientes.find((y) => y.empresa_id === x.empresa_id && y.programa === (x.programa || null));
    if (c) c.valor = arred(c.valor + Number(x.valor || 0)); else n.clientes.push({ empresa_id: x.empresa_id || null, programa: x.programa || null, valor: arred(x.valor) });
    por.set(k, n);
  }
  return [...por.values()].map((n) => ({ ...n, valor: arred(n.valor) })).sort((a, b) => b.data.localeCompare(a.data));
}

// linhas de planos em que este cliente é quem paga (pagador do plano = o CNPJ ou o nome dele)
export function linhasPagasPor(empresa, planos = [], linhas = []) {
  const doc = digitos(empresa && empresa.cnpj);
  const nomes = [norm(empresa && empresa.nome), norm(empresa && empresa.razao_social)].filter(Boolean);
  const ids = new Set(planos.filter((p) => p.empresa_id !== (empresa && empresa.id) && ((doc && digitos(p.pagador_cnpj) === doc) || (p.pagador_nome && nomes.includes(norm(p.pagador_nome))))).map((p) => p.id));
  return new Set(linhas.filter((l) => ids.has(l.plano_id)).map((l) => l.id));
}

// faturado por ano (do mais novo ao mais antigo), com quantas notas
export function porAno(notas) {
  const por = new Map();
  for (const n of notas) { const a = n.data.slice(0, 4); const x = por.get(a) || { ano: a, valor: 0, notas: 0 }; x.valor += n.valor; x.notas += 1; por.set(a, x); }
  return [...por.values()].map((x) => ({ ...x, valor: arred(x.valor) })).sort((a, b) => b.ano.localeCompare(a.ano));
}

// posição do cliente no ranking de faturamento do período (empate = mesma posição)
export function posicaoNoRanking(itens, id, de, ate) {
  const por = new Map();
  for (const x of itens) if (x.empresa_id && x.data >= de && x.data <= ate) por.set(x.empresa_id, (por.get(x.empresa_id) || 0) + Number(x.valor || 0));
  const meu = arred(por.get(id) || 0);
  if (!meu) return { posicao: null, de: por.size, valor: 0 };
  const acima = [...por.values()].filter((v) => arred(v) > meu).length;
  return { posicao: acima + 1, de: por.size, valor: meu };
}

// resumo de um plano de faturamento (contrato) com as linhas dele
export function resumoDoPlano(plano, linhas = [], hoje = '') {
  const ls = linhas.filter((l) => l.plano_id === plano.id && l.situacao !== 'cancelado').sort((a, b) => String(a.data || '9999').localeCompare(String(b.data || '9999')));
  const comNota = (l) => !!(l.nota_emitida_em || ((l.situacao === 'faturado' || l.situacao === 'recebido') && l.nota_numero));
  const recebidas = ls.filter((l) => l.situacao === 'recebido');
  const abertas = ls.filter((l) => l.situacao === 'aberto' && !comNota(l));
  // combinado = o que o plano cobra (as linhas); o valor do contrato fica à parte quando é diferente (reembolso cobrado junto etc.)
  const contrato = Number(plano.valor_total) > 0 ? arred(plano.valor_total) : null;
  const total = ls.length ? soma(ls, (l) => l.valor) : contrato || 0;
  return {
    plano, linhas: ls, total, contrato,
    faturado: soma(ls.filter(comNota), (l) => l.valor),
    recebido: soma(recebidas, (l) => (l.valor_recebido != null ? l.valor_recebido : l.valor)),
    aFaturar: soma(abertas, (l) => l.valor),
    esperando: soma(ls.filter((l) => comNota(l) && l.situacao !== 'recebido'), (l) => l.valor),
    proxima: abertas.find((l) => !hoje || !l.data || l.data >= hoje) || abertas[0] || null,
    primeira: ls.length ? ls[0].data : null, ultima: ls.length ? ls[ls.length - 1].data : null,
  };
}

// pagamentos recebidos (linhas do Financeiro marcadas como recebidas), juntos por dia e nota
export function recebimentos(linhas, id) {
  const por = new Map();
  for (const l of linhas) {
    if (l.empresa_id !== id || l.situacao !== 'recebido' || !l.recebido_em) continue;
    const k = `${l.recebido_em}|${l.nota_numero || ''}`;
    const x = por.get(k) || { data: l.recebido_em, numero: l.nota_numero || null, valor: 0, linhas: [] };
    x.valor += Number(l.valor_recebido != null ? l.valor_recebido : l.valor || 0);
    x.linhas.push(l);
    por.set(k, x);
  }
  return [...por.values()].map((x) => ({ ...x, valor: arred(x.valor) }));
}

// sessões de mentoria individual realizadas, juntas por dia
export function sessoesPorDia(sessoes, mentorados, hoje) {
  const nome = new Map(mentorados.map((m) => [m.id, m.nome]));
  const por = new Map();
  for (const s of sessoes) {
    const d = dia(s.data_hora);
    if (!d || (hoje && d > hoje) || s.situacao !== 'realizada') continue;
    const x = por.get(d) || { data: d, n: 0, nomes: [] };
    x.n += 1;
    const n = nome.get(s.mentorado_id);
    if (n && !x.nomes.includes(n)) x.nomes.push(n);
    por.set(d, x);
  }
  return [...por.values()];
}

// Linha do tempo: tudo o que aconteceu com o cliente, do mais novo para o mais antigo. Cada parte já chega pronta da tela (nomes,
// links) com data = o dia (AAAA-MM-DD) e, quando tem, hora ("14:30"); aqui só junta e ordena. Item: { tipo, data, hora, titulo,
// texto, link, valor }.
export function linhaDoTempo(partes = {}) {
  const ev = [];
  const por = (tipo, lista, titulo) => { for (const x of lista || []) ev.push({ tipo, data: dia(x.data), hora: x.hora || '', titulo: titulo ? titulo(x) : x.titulo, texto: x.texto || '', valor: x.valor == null ? null : x.valor, link: x.link || '' }); };
  por('nota', partes.notas, (n) => `Nota fiscal${n.numero ? ` nº ${n.numero}` : ''} emitida`);
  por('recebido', partes.recebidos, (r) => `Pagamento recebido${r.numero ? ` (nota ${r.numero})` : ''}`);
  por('conversa', partes.conversas);
  por('proposta', partes.propostas);
  por('venda', partes.vendas);
  por('aula', partes.aulas);
  por('sessao', partes.sessoes, (s) => (s.n === 1 ? '1 sessão de mentoria individual' : `${s.n} sessões de mentoria individual`));
  por('contato', partes.contatos);
  const ordem = (t) => TIPOS.findIndex((x) => x[0] === t);
  return ev.filter((x) => x.data).sort((a, b) => b.data.localeCompare(a.data) || b.hora.localeCompare(a.hora) || ordem(a.tipo) - ordem(b.tipo));
}

// quantos acontecimentos de cada tipo (para os botões de filtro)
export function contarTipos(eventos) {
  const c = Object.fromEntries(TIPOS.map(([k]) => [k, 0]));
  for (const e of eventos) c[e.tipo] = (c[e.tipo] || 0) + 1;
  return c;
}

// "dezembro de 2026" para os títulos dos meses
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeDoMes = (d) => `${MESES[Number(String(d).slice(5, 7)) - 1]} de ${String(d).slice(0, 4)}`;
