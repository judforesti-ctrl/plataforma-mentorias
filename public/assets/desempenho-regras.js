// Financeiro → Desempenho (pedido da Viviane pelo WhatsApp, 16/12/2026): "visão do histórico mensal e anual de faturamento da
// Mentorei (faturamento é NF emitida)" e "performance financeira e previsibilidade: evolução mensal e anual, comparativo entre anos,
// meta × realizado, crescimento, receita contratada a realizar, realizada a faturar, faturada a receber, recebida, inadimplência,
// projeção de fechamento do ano, DRE gerencial mensal e acumulada, fluxo de caixa realizado e projetado".
// Regras puras, sem tela e sem banco: testadas no Node. Usadas por telas/financeiro-desempenho.js.
//
// FATURAMENTO = NOTA FISCAL EMITIDA, pela data da nota (faturamentoNF):
//  - até a última nota importada (planilha de notas da Contabilizei, 2019 até 02/10/2026, CNPJ principal): as notas importadas;
//  - depois dela: as linhas da plataforma com nota emitida, pela data da nota (dos dois CNPJs);
//  - o CNPJ novo (emite pela prefeitura) nunca está nas notas importadas: vale sempre a plataforma;
//  - plano sem nota fiscal (permuta, script 90) não é faturamento; linha cancelada também não; plano repetido conta uma vez.
// A nota importada mostra quem pagou (às vezes o Sescoop); se uma linha da plataforma tem o mesmo número (a até 90 dias), a nota
// fica com o cliente da linha (a cooperativa atendida).
import { arred, soma, mesDe, somarMeses, somarDias, notasPorNumero, notaDaLinha, diasEntre } from './relatorios-financeiros.js';

export { arred, soma, mesDe, somarMeses, somarDias };
export const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
// crescimento em %: null quando não dá para comparar (base zero ou sem valor)
export const crescimento = (agora, antes) => (antes ? Math.round(((agora - antes) / Math.abs(antes)) * 1000) / 10 : null);
export const mesesDoAno = (ano) => MESES_CURTOS.map((_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);

// a data da nota de uma linha da plataforma: a anotada; sem ela, a linha com número e nota emitida/recebida vale pela data da linha
export function dataDaNota(l) {
  if (l.nota_emitida_em) return l.nota_emitida_em;
  if ((l.situacao === 'faturado' || l.situacao === 'recebido') && l.nota_numero) return l.data || null;
  return null;
}

export function faturamentoNF({ notas = [], linhas = [], cnpjDe = () => 'principal', semNota = (l) => !!l.sem_nota, ignorarPlanos = new Map() }) {
  const corte = notas.reduce((m, n) => (n.emissao && n.emissao > m ? n.emissao : m), '');
  const porNumero = notasPorNumero(notas);
  const clienteDaNota = new Map();
  const itens = [];
  for (const l of linhas) {
    if (l.situacao === 'cancelado' || ignorarPlanos.has(l.plano_id) || semNota(l) || !(Number(l.valor) > 0)) continue;
    const cnpj = cnpjDe(l) || 'principal';
    if (cnpj === 'principal' && l.empresa_id) { const n = notaDaLinha(porNumero, l); if (n && !clienteDaNota.has(n)) clienteDaNota.set(n, l.empresa_id); }
    const dia = dataDaNota(l);
    if (!dia || (cnpj === 'principal' && dia <= corte)) continue;
    itens.push({ data: dia, mes: mesDe(dia), valor: arred(l.valor), empresa_id: l.empresa_id || null, cnpj, origem: 'plataforma', numero: l.nota_numero || null, ref: l.id });
  }
  for (const n of notas) {
    if (!n.emissao || !(Number(n.valor) > 0)) continue;
    itens.push({ data: n.emissao, mes: mesDe(n.emissao), valor: arred(n.valor), empresa_id: clienteDaNota.get(n) || n.empresa_id || null, cnpj: 'principal', origem: 'nota', numero: n.numero, tomador: n.empresa_id || null });
  }
  return { itens: itens.sort((a, b) => a.data.localeCompare(b.data)), corte };
}

const doCnpj = (itens, cnpj) => (cnpj && cnpj !== 'todos' ? itens.filter((x) => x.cnpj === cnpj) : itens);

// soma por mês (AAAA-MM → valor)
export function porMes(itens, cnpj = 'todos') {
  const m = new Map();
  for (const x of doCnpj(itens, cnpj)) m.set(x.mes, arred((m.get(x.mes) || 0) + x.valor));
  return m;
}

// faturado entre duas datas (inclusive)
export const faturadoEntre = (itens, de, ate, cnpj = 'todos') => soma(doCnpj(itens, cnpj).filter((x) => x.data >= de && x.data <= ate), (x) => x.valor);

// Histórico ano a ano: total, notas, clientes, crescimento sobre o ano anterior e, no ano corrente, o "mesmo período" do ano
// anterior (até o mesmo dia) para a comparação justa.
export function historicoAnual(itens, { hoje, cnpj = 'todos' }) {
  const lista = doCnpj(itens, cnpj);
  const anos = [...new Set(lista.map((x) => Number(x.data.slice(0, 4))))].sort();
  const anoAtual = Number(hoje.slice(0, 4));
  if (anos.length && !anos.includes(anoAtual) && anoAtual > anos[anos.length - 1]) anos.push(anoAtual);
  return anos.map((a, i) => {
    const doAno = lista.filter((x) => x.data.startsWith(`${a}-`) && x.data <= hoje);
    const total = soma(doAno, (x) => x.valor);
    const antes = i > 0 ? soma(lista.filter((x) => x.data.startsWith(`${a - 1}-`)), (x) => x.valor) : null;
    const parcial = a === anoAtual;
    const mesmoPeriodo = parcial ? faturadoEntre(lista, `${a - 1}-01-01`, `${a - 1}${hoje.slice(4)}`) : null;
    return { ano: a, total, notas: doAno.length, clientes: new Set(doAno.map((x) => x.empresa_id).filter(Boolean)).size,
      ticket: doAno.length ? arred(total / doAno.length) : 0, anterior: antes, cresc: antes ? crescimento(total, antes) : null,
      parcial, mesmoPeriodo, crescMesmoPeriodo: parcial && mesmoPeriodo ? crescimento(total, mesmoPeriodo) : null };
  });
}

// Matriz ano × mês (para a tabela comparativa); meses do futuro ficam null
export function matrizAnos(itens, { hoje, cnpj = 'todos', anos }) {
  const pm = porMes(itens, cnpj);
  const mesAtual = hoje.slice(0, 7);
  return anos.map((a) => {
    const meses = mesesDoAno(a).map((m) => (m > mesAtual ? null : pm.get(m) || 0));
    return { ano: a, meses, total: soma(meses.filter((v) => v != null)) };
  });
}

// O ano mês a mês: faturado, ano anterior, crescimento sobre o mesmo mês do ano anterior e sobre o mês anterior, meta, % da meta,
// acumulados. metaDe(mes) → número ou null.
export function anoMesAMes(itens, { ano, hoje, cnpj = 'todos', metaDe = () => null }) {
  const pm = porMes(itens, cnpj);
  const mesAtual = hoje.slice(0, 7);
  let acum = 0, acumAnt = 0, acumMeta = 0, acumMetaAteAgora = 0;
  return mesesDoAno(ano).map((m) => {
    const futuro = m > mesAtual;
    const v = futuro ? null : pm.get(m) || 0;
    const ant = pm.get(somarMeses(m, -12)) || 0;
    const anterior = pm.get(somarMeses(m, -1)) || 0;
    const meta = metaDe(m);
    if (!futuro) { acum += v; acumAnt += ant; if (meta != null) acumMetaAteAgora += Number(meta); }
    if (meta != null) acumMeta += Number(meta);
    return { mes: m, valor: v, anoAnterior: ant, crescAno: futuro ? null : crescimento(v, ant), crescMes: futuro ? null : crescimento(v, anterior),
      meta: meta != null ? Number(meta) : null, pctMeta: !futuro && meta ? pct(v, meta) : null, parcial: m === mesAtual,
      acumulado: futuro ? null : arred(acum), acumuladoAnterior: arred(acumAnt), acumuladoMeta: arred(acumMeta), acumuladoMetaAteAgora: arred(acumMetaAteAgora) };
  });
}

// Faturamento por cliente, ano a ano (a tabela "Cliente × 2023 · 2024 · 2025 · 2026" que a Vivi mandou)
export function clientesPorAno(itens, { cnpj = 'todos', anos }) {
  const por = new Map();
  for (const x of doCnpj(itens, cnpj)) {
    const a = Number(x.data.slice(0, 4));
    if (!anos.includes(a)) continue;
    const k = x.empresa_id || '—';
    const c = por.get(k) || { empresa_id: x.empresa_id, porAno: Object.fromEntries(anos.map((y) => [y, 0])), total: 0, notas: 0 };
    c.porAno[a] = arred(c.porAno[a] + x.valor); c.total = arred(c.total + x.valor); c.notas += 1;
    por.set(k, c);
  }
  const ult = anos[anos.length - 1], pen = anos[anos.length - 2];
  return [...por.values()].map((c) => ({ ...c, cresc: pen != null && c.porAno[pen] ? crescimento(c.porAno[ult], c.porAno[pen]) : null,
    novo: pen != null && !c.porAno[pen] && c.porAno[ult] > 0 && anos.slice(0, -1).every((y) => !c.porAno[y]) }))
    .sort((a, b) => (b.porAno[ult] - a.porAno[ult]) || (b.total - a.total));
}

// ---------- receita: contratada, a faturar, faturada a receber, recebida ----------
// prazoDe(linha) → dias do plano até o vencimento (padrão 30). Plano sem nota: a receber depois da data, sem passar por "a faturar".
export const FAIXAS_ATRASO = [[1, 30, '1 a 30 dias'], [31, 60, '31 a 60 dias'], [61, 90, '61 a 90 dias'], [91, Infinity, 'Mais de 90 dias']];
export function situacaoDaReceita({ linhas = [], hoje, cnpjDe = () => 'principal', ignorarPlanos = new Map(), prazoDe = () => 30 }) {
  const out = { contratado: [], aFaturar: [], aReceber: [], recebido: [], semData: [] };
  for (const l of linhas) {
    if (l.situacao === 'cancelado' || ignorarPlanos.has(l.plano_id) || !(Number(l.valor) > 0)) continue;
    const base = { ref: l.id, empresa_id: l.empresa_id || null, valor: arred(l.valor), cnpj: cnpjDe(l) || 'principal', descricao: l.descricao || '', data: l.data || null, nota: l.nota_numero || null, semNota: !!l.sem_nota, plano_id: l.plano_id || null };
    if (l.situacao === 'recebido') { out.recebido.push({ ...base, dia: l.recebido_em || null, valor: arred(l.valor_recebido != null ? l.valor_recebido : l.valor) }); continue; }
    if (l.situacao === 'faturado') {
      const venc = l.vencimento || (l.nota_emitida_em ? somarDias(l.nota_emitida_em, prazoDe(l)) : null) || hoje;
      out.aReceber.push({ ...base, emissao: l.nota_emitida_em || null, vencimento: venc, atraso: venc < hoje ? diasEntre(venc, hoje) : 0 });
      continue;
    }
    if (!l.data) { out.semData.push(base); continue; }
    if (l.sem_nota && l.data <= hoje) {
      const venc = somarDias(l.data, prazoDe(l));
      out.aReceber.push({ ...base, emissao: null, vencimento: venc, atraso: venc < hoje ? diasEntre(venc, hoje) : 0 });
    } else if (l.data <= hoje) out.aFaturar.push({ ...base, dias: diasEntre(l.data, hoje) });
    else out.contratado.push(base);
  }
  const total = (lista) => soma(lista, (x) => x.valor);
  const vencido = out.aReceber.filter((x) => x.atraso > 0);
  const aging = FAIXAS_ATRASO.map(([de, ate, nome]) => { const xs = vencido.filter((x) => x.atraso >= de && x.atraso <= ate); return { nome, valor: total(xs), qtd: xs.length }; });
  return { ...out, totais: { contratado: total(out.contratado), aFaturar: total(out.aFaturar), aReceber: total(out.aReceber), vencido: total(vencido),
    aVencer: arred(total(out.aReceber) - total(vencido)), semData: total(out.semData) }, vencido, aging };
}

// recebido por mês (pela data do recebimento; sem data não entra)
export function recebidoPorMes(recebidos, cnpj = 'todos') {
  const m = new Map();
  for (const x of recebidos) if (x.dia && (cnpj === 'todos' || x.cnpj === cnpj)) m.set(mesDe(x.dia), arred((m.get(mesDe(x.dia)) || 0) + x.valor));
  return m;
}

// Inadimplência: o que venceu e não entrou ÷ tudo o que está a receber; e ÷ o faturado dos últimos 12 meses
export function inadimplencia({ receita, itens, hoje, cnpj = 'todos' }) {
  const so = (l) => (cnpj === 'todos' ? l : l.filter((x) => x.cnpj === cnpj));
  const vencido = soma(so(receita.vencido), (x) => x.valor);
  const aReceber = soma(so(receita.aReceber), (x) => x.valor);
  const doze = faturadoEntre(itens, somarDias(hoje, -364), hoje, cnpj);
  const clientes = new Map();
  for (const x of so(receita.vencido)) { const c = clientes.get(x.empresa_id) || { empresa_id: x.empresa_id, valor: 0, maior: 0, qtd: 0 }; c.valor = arred(c.valor + x.valor); c.maior = Math.max(c.maior, x.atraso); c.qtd += 1; clientes.set(x.empresa_id, c); }
  return { vencido, aReceber, pctAReceber: pct(vencido, aReceber), faturado12: doze, pct12: pct(vencido, doze),
    clientes: [...clientes.values()].sort((a, b) => b.valor - a.valor) };
}

// Projeção de fechamento do ano.
//  pelo contratado = faturado até hoje + o que já aconteceu e falta a nota (data no ano) + o contratado com data até 31/12;
//  pelo ritmo      = faturado até hoje ÷ dias que passaram × dias do ano;
//  ano que já acabou: o realizado.
export function projecaoDoAno({ itens, receita, ano, hoje, cnpj = 'todos', metas = [] }) {
  const anoAtual = Number(hoje.slice(0, 4));
  const realizado = faturadoEntre(itens, `${ano}-01-01`, `${ano}-12-31` < hoje ? `${ano}-12-31` : hoje, cnpj);
  const meta = metas.length ? soma(metas) : null;
  if (ano < anoAtual) return { realizado, contratado: realizado, ritmo: realizado, meta, pctMeta: meta ? pct(realizado, meta) : null, fechado: true, falta: 0 };
  const noAno = (x) => x.data && x.data.startsWith(`${ano}-`) && (cnpj === 'todos' || x.cnpj === cnpj) && !x.semNota;
  const aFaturar = soma(receita.aFaturar.filter(noAno), (x) => x.valor);
  const contratadoAno = soma(receita.contratado.filter(noAno), (x) => x.valor);
  const contratado = arred(realizado + aFaturar + contratadoAno);
  const dias = ano === anoAtual ? diasEntre(`${ano}-01-01`, hoje) + 1 : 0;
  const diasAno = diasEntre(`${ano}-01-01`, `${ano}-12-31`) + 1;
  const ritmo = dias > 0 ? arred(realizado / dias * diasAno) : null;
  return { realizado, aFaturar, contratadoAno, contratado, ritmo, meta, pctMeta: meta ? pct(contratado, meta) : null, falta: meta ? arred(Math.max(0, meta - contratado)) : null, fechado: false };
}

// ---------- DRE gerencial ----------
// Cada despesa vai para um grupo e para um mês de competência:
//  impostos (Simples, INSS): no mês do faturamento a que se referem = o mês ANTERIOR ao pagamento (o DAS pago em 20/11 é de outubro);
//  mentores parceiros: o mês dos serviços, que o pagamento diz na descrição ("Pagamento de X · novembro de 2026"), senão o mês
//    anterior ao pagamento (eles recebem nos dias 5, 15 e 25 do mês seguinte);
//  o resto: a competência da despesa (fixas), senão a data.
// Grupos: impostos · parceiros · custos diretos dos programas (viagem, impressão, material e tudo o que está ligado a turma,
// mentoria, módulo ou cliente) · despesas da empresa (o resto) · despesas pessoais das sócias (fora do resultado: saem da parte
// delas na distribuição, como no fechamento).
const DIRETAS = ['passagem', 'hospedagem', 'refeicao', 'transporte', 'impressao', 'material'];
export function grupoDaDespesa(x) {
  if (x.categoria === 'impostos') return 'impostos';
  if (x.categoria === 'parceiros') return 'parceiros';
  if (x.categoria === 'socia') return 'socias';
  if (DIRETAS.includes(x.categoria) || /desloc|hosped|viag/.test(String(x.categoria || '')) || x.turma_id || x.programa_id || x.modulo_id || x.empresa_id) return 'diretos';
  return 'empresa';
}
export function mesDoServico(descricao) {
  const m = String(descricao || '').toLowerCase().match(/(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro) de (\d{4})/);
  if (!m) return null;
  const i = MESES_NOMES.indexOf(m[1] === 'marco' ? 'março' : m[1]);
  return `${m[2]}-${String(i + 1).padStart(2, '0')}`;
}
export function competenciaDaDespesa(x, { impostos = 'competencia' } = {}) {
  const base = (x.competencia && /^\d{4}-\d{2}/.test(x.competencia) ? x.competencia.slice(0, 7) : null) || mesDe(x.data);
  if (x.categoria === 'impostos') return impostos === 'caixa' ? mesDe(x.pago_em || x.data) : somarMeses(mesDe(x.data), -1);
  // mentores são pagos nos dias 5, 15 e 25 do mês seguinte aos serviços: sem o mês escrito, é o mês anterior ao pagamento
  if (x.categoria === 'parceiros') return mesDoServico(x.descricao) || somarMeses(mesDe(x.pago_em || x.data), -1);
  return base;
}

// fat(mes) → faturado (NF) · proLabore = total por mês · parceirosPrevistos(mes) → estimativa para o mês sem pagamento lançado ·
// pctImposto = alíquota real, para o mês cujo imposto ainda não foi pago · retiradas = [{data, valor (positivo)}]
export function dre({ ano, hoje, fat, despesas = [], proLabore = 0, parceirosPrevistos = null, pctImposto = 0, retiradas = [], impostos = 'competencia', primeiroMesDespesas = null }) {
  const mesAtual = hoje.slice(0, 7);
  const ms = mesesDoAno(ano).filter((m) => m <= mesAtual);
  const por = new Map(ms.map((m) => [m, { impostos: 0, parceiros: 0, diretos: 0, empresa: 0, socias: 0 }]));
  for (const x of despesas) {
    // imposto ainda não pago (a conta fixa do mês repete o valor do anterior) fica de fora: entra a estimativa pela alíquota
    if (x.categoria === 'impostos' && !x.pago_em) continue;
    const m = competenciaDaDespesa(x, { impostos });
    if (!por.has(m)) continue;
    por.get(m)[grupoDaDespesa(x)] += Number(x.valor || 0);
  }
  const temDados = (m) => !primeiroMesDespesas || m >= primeiroMesDespesas;
  const linhas = ms.map((m) => {
    const g = por.get(m);
    const receita = arred(fat(m) || 0);
    const est = { impostos: false, parceiros: false };
    let imp = arred(g.impostos);
    // imposto ainda não pago (o do mês atual e o do anterior, que vence no dia 20): estimado pela alíquota real
    if (!imp && receita && impostos === 'competencia' && m >= somarMeses(mesAtual, -1) && temDados(m)) { imp = arred(receita * pctImposto / 100); est.impostos = true; }
    let parc = arred(g.parceiros);
    if (!parc && parceirosPrevistos && m >= somarMeses(mesAtual, -1) && temDados(m)) { const p = arred(parceirosPrevistos(m) || 0); if (p) { parc = p; est.parceiros = true; } }
    const liquida = arred(receita - imp);
    const margem = arred(liquida - parc - g.diretos);
    const operacional = arred(margem - g.empresa);
    const pl = temDados(m) ? arred(proLabore) : 0;
    const resultado = arred(operacional - pl);
    const ret = soma(retiradas.filter((r) => mesDe(r.data) === m), (r) => r.valor);
    return { mes: m, receita, impostos: imp, liquida, parceiros: parc, diretos: arred(g.diretos), margem, margemPct: pct(margem, receita),
      empresa: arred(g.empresa), operacional, proLabore: pl, resultado, resultadoPct: pct(resultado, receita), socias: arred(g.socias), retiradas: ret,
      estimado: est, semDespesas: !temDados(m), parcial: m === mesAtual };
  });
  const chaves = ['receita', 'impostos', 'liquida', 'parceiros', 'diretos', 'margem', 'empresa', 'operacional', 'proLabore', 'resultado', 'socias', 'retiradas'];
  const acumulado = Object.fromEntries(chaves.map((k) => [k, soma(linhas, (l) => l[k])]));
  acumulado.margemPct = pct(acumulado.margem, acumulado.receita);
  acumulado.resultadoPct = pct(acumulado.resultado, acumulado.receita);
  return { meses: linhas, acumulado };
}

// Despesas que parecem lançadas duas vezes: mesmo tipo e valor, a até 10 dias, uma veio da conta fixa ou à mão e a outra do extrato
// (16/12/2026: o Simples de novembro estava duas vezes). Só aviso: quem apaga é a pessoa.
export function despesasEmDobro(despesas = []) {
  const out = [];
  const ord = despesas.filter((x) => Number(x.valor) > 0).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const usadas = new Set();
  for (let i = 0; i < ord.length; i++) for (let j = i + 1; j < ord.length; j++) {
    const a = ord[i], b = ord[j];
    if (diasEntre(a.data, b.data) > 10) break;
    if (usadas.has(a.id) || usadas.has(b.id) || a.categoria !== b.categoria || Number(a.valor) !== Number(b.valor)) continue;
    if (a.grupo && a.grupo === b.grupo) continue;
    const origens = [a.origem, b.origem];
    if (!origens.includes('extrato') || origens.every((o) => o === 'extrato')) continue;
    if (a.categoria === 'parceiros' || (a.pessoa_id && b.pessoa_id && a.pessoa_id !== b.pessoa_id)) continue;
    if (a.conta && b.conta && a.conta !== b.conta) continue;   // contas diferentes (a tarifa de cada conta) não é repetição
    usadas.add(a.id); usadas.add(b.id);
    out.push([a, b]);
  }
  return out;
}

// ---------- fluxo de caixa ----------
// Realizado, mês a mês: entra o que foi recebido (pela data do recebimento) e as outras entradas do extrato; sai o que foi pago
// (despesas pela data de pagamento, inclusive as pessoais das sócias), as retiradas das sócias e o que foi aplicado na reserva.
export function fluxoRealizado({ ano, hoje, recebidos = [], outrasEntradas = [], despesas = [], retiradas = [], reserva = [] }) {
  const ms = mesesDoAno(ano).filter((m) => m <= hoje.slice(0, 7));
  let acum = 0;
  const linhas = ms.map((m) => {
    const recebido = soma(recebidos.filter((x) => x.dia && mesDe(x.dia) === m), (x) => x.valor);
    const outras = soma(outrasEntradas.filter((x) => mesDe(x.data) === m), (x) => x.valor);
    const pago = soma(despesas.filter((x) => x.pago_em && mesDe(x.pago_em) === m && x.categoria !== 'socia'), (x) => x.valor);
    const pessoais = soma(despesas.filter((x) => x.pago_em && mesDe(x.pago_em) === m && x.categoria === 'socia'), (x) => x.valor);
    const ret = soma(retiradas.filter((x) => mesDe(x.data) === m), (x) => x.valor);
    const res = soma(reserva.filter((x) => mesDe(x.data) === m), (x) => x.valor);
    const entra = arred(recebido + outras), sai = arred(pago + pessoais + ret + res);
    acum = arred(acum + entra - sai);
    return { mes: m, recebido, outras, entra, pago, pessoais, retiradas: ret, reserva: res, sai, saldo: arred(entra - sai), acumulado: acum, parcial: m === hoje.slice(0, 7) };
  });
  return { meses: linhas, entra: soma(linhas, (l) => l.entra), sai: soma(linhas, (l) => l.sai), saldo: soma(linhas, (l) => l.saldo) };
}

// Projetado, mês a mês: movimentos = [{dia, valor (+ entra / − sai), tipo, rotulo}]; os de antes de hoje contam no mês atual.
export function fluxoProjetado({ hoje, saldo = 0, movimentos = [], meses = 6 }) {
  const mesAtual = hoje.slice(0, 7);
  let atual = arred(saldo);
  const out = [];
  for (let k = 0; k < meses; k++) {
    const m = somarMeses(mesAtual, k);
    const dentro = movimentos.filter((x) => (k === 0 ? mesDe(x.dia) <= m : mesDe(x.dia) === m));
    const porTipo = {};
    for (const x of dentro) porTipo[x.tipo] = arred((porTipo[x.tipo] || 0) + x.valor);
    const entra = soma(dentro.filter((x) => x.valor > 0), (x) => x.valor);
    const sai = soma(dentro.filter((x) => x.valor < 0), (x) => -x.valor);
    const inicio = atual;
    atual = arred(atual + entra - sai);
    out.push({ mes: m, inicio, entra, sai, saldo: atual, porTipo, itens: dentro });
  }
  const menor = out.reduce((a, x) => (x.saldo < a.saldo ? x : a), out[0] || { saldo: atual });
  return { meses: out, menor, final: atual };
}
