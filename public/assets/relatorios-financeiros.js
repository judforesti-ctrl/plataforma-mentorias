// Relatórios da visão financeira e previsão de faturamento (pedidos da Viviane pelo WhatsApp, 16/12/2026). Regras puras, sem
// tela e sem banco: testadas no Node. Usadas por telas/financeiro-relatorios.js e telas/financeiro-previsao.js.
//
// DE ONDE VEM O FATURAMENTO: faturamentoNF, logo abaixo (nota fiscal emitida, pela data da nota; a mesma conta em todas as telas).

import { corteAtivo } from './cliente-ativo.js';
import { repartir } from './programas-regras.js';

const TZ = 'America/Sao_Paulo';
export const arred = (v) => Math.round(Number(v || 0) * 100) / 100;
export const soma = (l, f = (x) => x) => arred(l.reduce((a, x) => a + Number(f(x) || 0), 0));
export const mesDe = (d) => (d ? String(d).slice(0, 7) : null);
export function somarMeses(mes, k) { const [a, m] = mes.split('-').map(Number); const t = a * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; }
export function somarDias(dia, k) { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }
const diaDe = (iso) => (!iso ? null : /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ }));
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const soNumeros = (t) => String(t || '').replace(/\D/g, '');
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

// ---------- grupos dos relatórios ----------
// Sistema cooperativo (pedido: "Sicoob, Cresol, Sicredi, Unicred e outros"). O Sescoop aparece à parte: nas notas antigas ele é
// quem pagou pelas cooperativas (de vários sistemas).
export const SISTEMAS = ['Sicoob', 'Cresol', 'Sicredi', 'Unicred', 'Outras cooperativas', 'Sescoop (pagou pelas cooperativas)', 'Empresas (não cooperativas)', 'Pessoa física'];
export function sistemaDe(e) {
  if (!e) return 'Empresas (não cooperativas)';
  const txt = semAcento(`${e.sistema || ''} ${e.nome || ''} ${e.razao_social || ''}`);
  const s = semAcento(e.sistema || '');
  for (const k of ['sicoob', 'cresol', 'sicredi', 'unicred']) if (s.includes(k)) return k[0].toUpperCase() + k.slice(1);
  if (/sescoop|servico nacional de aprendizagem do cooperativismo/.test(txt)) return 'Sescoop (pagou pelas cooperativas)';
  for (const k of ['sicoob', 'cresol', 'sicredi', 'unicred']) if (txt.includes(k)) return k[0].toUpperCase() + k.slice(1);
  if (s || e.tipo === 'cooperativa' || /\bcooperativa\b|\bcoop\b|uniprime|ailos/.test(txt)) return 'Outras cooperativas';
  if (soNumeros(e.cnpj).length === 11) return 'Pessoa física';
  return 'Empresas (não cooperativas)';
}
// Segmento de mercado: o do cadastro; sem cadastro, o que dá para deduzir (cooperativa de crédito pelo sistema etc.)
export function segmentoDe(e) {
  if (e && e.segmento) return e.segmento;
  const s = sistemaDe(e);
  if (['Sicoob', 'Cresol', 'Sicredi', 'Unicred'].includes(s)) return 'Cooperativa de crédito';
  if (s.startsWith('Sescoop')) return 'Sistema S e cooperativismo';
  if (s === 'Pessoa física') return 'Pessoa física';
  return 'Sem segmento no cadastro';
}
export const ufDe = (e, ufNota = null) => String((e && e.uf) || ufNota || '').toUpperCase().slice(0, 2) || 'Sem UF';

// ---------- base do faturamento ----------
// notas: [{numero, emissao, empresa_id, valor, uf}] · linhas: fin_receber · cnpjDe(linha) → 'principal' | 'outro'
// A numeração das notas recomeçou em novembro de 2026 (nota 4, 8, 9…): o mesmo número existe numa nota de 2019. Por isso a linha
// só "é" a nota importada se o número bate E a data da nota fica a até 90 dias da linha (notaDaLinha).
export function notaDaLinha(porNumero, l) {
  const num = Number(l.nota_numero) || null;
  const dia = l.nota_emitida_em || l.data;
  if (!num || !dia || !porNumero.has(num)) return null;
  const perto = porNumero.get(num).filter((n) => n.emissao && Math.abs(diasEntre(n.emissao, dia)) <= 90);
  return perto.sort((a, b) => Math.abs(diasEntre(a.emissao, dia)) - Math.abs(diasEntre(b.emissao, dia)))[0] || null;
}
export const diasEntre = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
export function notasPorNumero(notas) {
  const m = new Map();
  for (const n of notas) { const k = Number(n.numero) || null; if (k) (m.get(k) || m.set(k, []).get(k)).push(n); }
  return m;
}

// UMA CONTA SÓ DO FATURAMENTO (19/12/2026; antes cada tela somava de um jeito e a Unicred aparecia com R$ 102 mil na Visão da
// direção, R$ 312 mil nos Relatórios). FATURAMENTO = NOTA FISCAL EMITIDA, pela data da nota (definição da Viviane):
//  - até a última nota importada (planilha de notas da Contabilizei, 2019 até 02/10/2026, CNPJ principal): as notas importadas;
//  - depois dela: as linhas da plataforma com nota emitida, pela data da nota (dos dois CNPJs);
//  - o CNPJ novo (emite pela prefeitura) nunca está nas notas importadas: vale sempre a plataforma;
//  - plano sem nota fiscal (permuta, script 90), linha cancelada e módulo dado sem nota ainda NÃO são faturamento; plano repetido
//    conta uma vez (ignorarPlanos).
// Cliente e programa de cada nota (pedido da Viviane, 17/12/2026): a nota importada fica com as alocações da nota
// (nota_alocacoes: cliente atendido + programa + valor) > as linhas da plataforma com o mesmo número (a até 90 dias), na proporção
// do valor de cada linha > quem recebeu a nota (o tomador). Usada pela Visão geral, Visão da direção, Desempenho, Relatórios,
// Margem, Fechamento e Estudo de investimentos: o mesmo cliente tem o mesmo número em todo lugar.
// Cada item: { data, mes, valor, empresa_id, cnpj, origem 'nota'|'plataforma', numero, nf, ref, plano, programa, tomador, uf }.
export function dataDaNota(l) {
  if (l.nota_emitida_em) return l.nota_emitida_em;
  if ((l.situacao === 'faturado' || l.situacao === 'recebido') && l.nota_numero) return l.data || null;
  return null;
}
export function faturamentoNF({ notas = [], linhas = [], cnpjDe = () => 'principal', semNota = (l) => !!l.sem_nota, ignorarPlanos = new Map(), alocacoes = [], programaDe = (l) => l.programa_nome || null }) {
  const corte = notas.reduce((m, n) => (n.emissao && n.emissao > m ? n.emissao : m), '');
  const porNumero = notasPorNumero(notas);
  const linhasDaNota = new Map();
  const aloc = new Map();
  for (const a of alocacoes) if (a.nota_id) (aloc.get(a.nota_id) || aloc.set(a.nota_id, []).get(a.nota_id)).push(a);
  const itens = [];
  for (const l of linhas) {
    if (l.situacao === 'cancelado' || ignorarPlanos.has(l.plano_id) || semNota(l) || !(Number(l.valor) > 0)) continue;
    const cnpj = cnpjDe(l) || 'principal';
    if (cnpj === 'principal' && l.empresa_id) { const n = notaDaLinha(porNumero, l); if (n) (linhasDaNota.get(n) || linhasDaNota.set(n, []).get(n)).push(l); }
    const dia = dataDaNota(l);
    if (!dia || (cnpj === 'principal' && dia <= corte)) continue;
    const nf = Number(l.nota_numero) || null;
    itens.push({ data: dia, mes: mesDe(dia), valor: arred(l.valor), empresa_id: l.empresa_id || null, cnpj, origem: 'plataforma', numero: l.nota_numero || null, nf, ref: l.id, plano: l.plano_id || null, programa: programaDe(l) || null, tomador: null, uf: null });
  }
  for (const n of notas) {
    if (!n.emissao || !(Number(n.valor) > 0) || n.cancelada_em) continue;
    const base = { data: n.emissao, mes: mesDe(n.emissao), cnpj: 'principal', origem: 'nota', numero: n.numero, nf: Number(n.numero) || null, ref: n.numero, plano: null, tomador: n.empresa_id || null, nota_id: n.id || null, uf: n.uf || null };
    const al = n.id ? aloc.get(n.id) : null;
    if (al && al.length) { for (const a of al) itens.push({ ...base, valor: arred(a.valor), empresa_id: a.empresa_id || n.empresa_id || null, programa: a.programa_nome || null, alocada: true }); continue; }
    const ls = linhasDaNota.get(n);
    if (ls && ls.length) { for (const p of repartir(n.valor, ls)) itens.push({ ...base, valor: arred(p.valor), empresa_id: p.empresa_id || n.empresa_id || null, programa: programaDe(p) || null, plano: p.plano_id || null }); continue; }
    itens.push({ ...base, valor: arred(n.valor), empresa_id: n.empresa_id || null, programa: null });
  }
  return { itens: itens.sort((a, b) => a.data.localeCompare(b.data)), corte };
}
// Os relatórios usam a mesma conta (o nome antigo continua valendo para quem já chamava)
export const baseFaturamento = (args) => faturamentoNF(args);
// faturado de cada mês (AAAA-MM → valor), de um CNPJ ou dos dois
export function faturadoPorMes(itens, cnpj = 'todos') {
  const m = new Map();
  for (const x of itens) if (cnpj === 'todos' || x.cnpj === cnpj) m.set(x.mes, arred((m.get(x.mes) || 0) + x.valor));
  return m;
}

// Faturado por programa no período (o programa de cada item: ver baseFaturamento): valor, quantos lançamentos e quantos clientes
export function porPrograma(itens, filtro, semPrograma = 'Programa não informado') {
  const por = new Map();
  for (const x of filtrar(itens, filtro)) {
    const k = x.programa || semPrograma;
    const c = por.get(k) || { programa: k, faturado: 0, qtd: 0, clientes: new Set(), principal: 0, outro: 0 };
    c.faturado += x.valor; c.qtd += 1; c[x.cnpj] = (c[x.cnpj] || 0) + x.valor;
    if (x.empresa_id) c.clientes.add(x.empresa_id);
    por.set(k, c);
  }
  const total = [...por.values()].reduce((a, c) => a + c.faturado, 0);
  return [...por.values()].map((c) => ({ ...c, faturado: arred(c.faturado), principal: arred(c.principal), outro: arred(c.outro), nClientes: c.clientes.size, pct: pct(c.faturado, total) }))
    .sort((a, b) => b.faturado - a.faturado);
}

// Planos de faturamento lançados duas vezes (16/12/2026: a Brasdiesel tinha o plano de 30/10, ligado ao programa e às entradas do
// banco, e outro igual de 08/12, ligado à turma). Iguais = mesmo cliente, por parcelas, mesmo valor total, as mesmas parcelas
// (descrição e valor) e não são de turmas ou programas diferentes. Devolve Map(plano repetido → plano que fica, o mais antigo).
// Os números da Previsão, dos Relatórios e do Desempenho contam só o que fica, até alguém apagar o repetido.
export function planosRepetidos(planos = [], linhas = []) {
  const ls = new Map();
  for (const l of linhas) if (l.plano_id && l.situacao !== 'cancelado') (ls.get(l.plano_id) || ls.set(l.plano_id, []).get(l.plano_id)).push(l);
  const assinatura = (p) => (ls.get(p.id) || []).map((l) => `${String(l.descricao || '').trim().toLowerCase()}|${Number(l.valor).toFixed(2)}`).sort().join(';');
  const ord = planos.filter((p) => p.modo === 'parcelas' && Number(p.valor_total) > 0 && (ls.get(p.id) || []).length >= 2)
    .sort((a, b) => String(a.criado_em || '').localeCompare(String(b.criado_em || '')));
  const fora = new Map();
  for (let i = 0; i < ord.length; i++) for (let j = i + 1; j < ord.length; j++) {
    const a = ord[i], b = ord[j];
    if (fora.has(a.id) || fora.has(b.id) || a.empresa_id !== b.empresa_id || Number(a.valor_total) !== Number(b.valor_total)) continue;
    if ((a.turma_id && b.turma_id && a.turma_id !== b.turma_id) || (a.programa_id && b.programa_id && a.programa_id !== b.programa_id)) continue;
    if (assinatura(a) === assinatura(b)) fora.set(b.id, a.id);
  }
  return fora;
}

const filtrar = (itens, { de, ate, cnpj = 'todos' }) => itens.filter((x) => x.data >= de && x.data <= ate && (cnpj === 'todos' || x.cnpj === cnpj));

// faturado, quantidade de notas/lançamentos, primeira e última compra no período, por cliente
export function porCliente(itens, filtro) {
  const por = new Map();
  for (const x of filtrar(itens, filtro)) {
    const c = por.get(x.empresa_id) || { empresa_id: x.empresa_id, faturado: 0, qtd: 0, primeira: x.data, ultima: x.data, principal: 0, outro: 0 };
    c.faturado += x.valor; c.qtd += 1; c[x.cnpj] = (c[x.cnpj] || 0) + x.valor;
    if (x.data < c.primeira) c.primeira = x.data;
    if (x.data > c.ultima) c.ultima = x.data;
    por.set(x.empresa_id, c);
  }
  const lista = [...por.values()].map((c) => ({ ...c, faturado: arred(c.faturado), principal: arred(c.principal), outro: arred(c.outro), ticket: c.qtd ? arred(c.faturado / c.qtd) : 0 }));
  return lista.sort((a, b) => b.faturado - a.faturado);
}

// ranking com posição, % do total e % acumulado
export function ranking(lista, valor = (x) => x.faturado, n = 10) {
  const total = lista.reduce((a, x) => a + Number(valor(x) || 0), 0);
  let acum = 0;
  return lista.slice().sort((a, b) => valor(b) - valor(a)).slice(0, n).map((x, i) => {
    acum += Number(valor(x) || 0);
    return { ...x, posicao: i + 1, pct: pct(valor(x), total), pct_acumulado: pct(acum, total) };
  });
}

// quanto do faturamento está nos 5 e nos 10 maiores
export function concentracao(lista) {
  const ord = lista.slice().sort((a, b) => b.faturado - a.faturado);
  const total = soma(ord, (x) => x.faturado);
  const top = (n) => soma(ord.slice(0, n), (x) => x.faturado);
  return { total, clientes: ord.length, top5: top(5), top10: top(10), pct5: pct(top(5), total), pct10: pct(top(10), total),
    // o "resto": quantos clientes fazem os outros
    resto: arred(total - top(10)), clientesResto: Math.max(0, ord.length - 10) };
}

// faturamento agrupado (sistema, segmento, estado...): chave(empresa_id) → nome do grupo
export function agrupar(lista, chave) {
  const por = new Map();
  const total = lista.reduce((a, x) => a + x.faturado, 0);
  for (const c of lista) {
    const g = chave(c.empresa_id) || '—';
    const x = por.get(g) || { grupo: g, faturado: 0, clientes: 0, qtd: 0 };
    x.faturado += c.faturado; x.clientes += 1; x.qtd += c.qtd;
    por.set(g, x);
  }
  return [...por.values()].map((x) => ({ ...x, faturado: arred(x.faturado), pct: pct(x.faturado, total), ticket: x.clientes ? arred(x.faturado / x.clientes) : 0 }))
    .sort((a, b) => b.faturado - a.faturado);
}

// Clientes novos, recorrentes e inativos no período.
//  novo = a primeira compra da história caiu no período · recorrente = comprou no período e já tinha comprado antes
//  inativo = já tinha comprado antes do período e não comprou nele · hoje90 = última compra antes do corte de cliente ativo
//  (regra de Vendas, cliente-ativo.js: 6 meses desde 18/12/2026; o nome hoje90 ficou de quando eram 90 dias)
export function novosRecorrentesInativos(itens, { de, ate, cnpj = 'todos', hoje }) {
  const todos = itens.filter((x) => (cnpj === 'todos' || x.cnpj === cnpj) && x.data <= (hoje || ate));
  const hist = new Map();
  for (const x of todos) {
    const h = hist.get(x.empresa_id) || { empresa_id: x.empresa_id, primeira: x.data, ultima: x.data, total: 0 };
    if (x.data < h.primeira) h.primeira = x.data;
    if (x.data > h.ultima) h.ultima = x.data;
    h.total += x.valor;
    hist.set(x.empresa_id, h);
  }
  const noPeriodo = new Map(porCliente(itens, { de, ate, cnpj }).map((c) => [c.empresa_id, c]));
  const novos = [], recorrentes = [], inativos = [];
  for (const h of hist.values()) {
    const p = noPeriodo.get(h.empresa_id);
    if (p && h.primeira >= de) novos.push({ ...h, faturado: p.faturado });
    else if (p) recorrentes.push({ ...h, faturado: p.faturado });
    else if (h.primeira < de) inativos.push({ ...h, faturado: 0, total: arred(h.total) });
  }
  const corte90 = corteAtivo(hoje || ate);
  const hoje90 = [...hist.values()].filter((h) => h.ultima < corte90).map((h) => ({ ...h, total: arred(h.total) }));
  const ord = (l, k) => l.sort((a, b) => b[k] - a[k]);
  return { novos: ord(novos, 'faturado'), recorrentes: ord(recorrentes, 'faturado'), inativos: inativos.sort((a, b) => b.ultima.localeCompare(a.ultima)),
    hoje90: hoje90.sort((a, b) => b.total - a.total), corte90 };
}

// ---------- encontros e horas (o que está na plataforma) ----------
// Duração de um módulo sem duração anotada: presencial 8 h, online 3 h (a mesma estimativa do ranking de horas dos mentores).
export const duracaoModulo = (m) => Number(m.duracao_min) || (m.formato === 'presencial' ? 480 : 180);
// sessão sem duração: a do programa, senão 60 min
export const duracaoSessao = (s, prog) => Number(s.duracao_min) || Number(prog && prog.duracao_min) || 60;

// Encontros realizados no período por cliente: módulos de turma com data no período (até hoje) + sessões individuais
// "realizada" no período. Horas = duração de cada um.
export function encontrosPorCliente({ modulos = [], turmas = [], sessoes = [], mentorados = [], programas = [], de, ate, hoje }) {
  const fim = ate < hoje ? ate : hoje;
  const turma = new Map(turmas.map((t) => [t.id, t]));
  const prog = new Map(programas.map((p) => [p.id, p]));
  const ment = new Map(mentorados.map((m) => [m.id, m]));
  const por = new Map();
  const pega = (id) => { if (!por.has(id)) por.set(id, { empresa_id: id, encontros: 0, modulos: 0, sessoes: 0, minutos: 0 }); return por.get(id); };
  for (const m of modulos) {
    const t = turma.get(m.turma_id); const dia = diaDe(m.data_hora);
    if (!t || !t.empresa_id || !dia || dia < de || dia > fim) continue;
    const c = pega(t.empresa_id); c.encontros += 1; c.modulos += 1; c.minutos += duracaoModulo(m);
  }
  for (const s of sessoes) {
    if (s.situacao !== 'realizada') continue;
    const dia = diaDe(s.data_hora); if (!dia || dia < de || dia > fim) continue;
    const mt = ment.get(s.mentorado_id); const p = mt && prog.get(mt.programa_id);
    if (!p || !p.empresa_id || /\b(modelo|teste)\b/i.test(mt.nome || '')) continue;
    const c = pega(p.empresa_id); c.encontros += 1; c.sessoes += 1; c.minutos += duracaoSessao(s, p);
  }
  return [...por.values()].map((c) => ({ ...c, horas: Math.round(c.minutos / 6) / 10 })).sort((a, b) => b.encontros - a.encontros || b.horas - a.horas);
}

// Horas contratadas por cliente: cada turma ou programa que tem alguma aula/sessão no período (ou começa/termina nele) entra
// com o contrato INTEIRO (todos os módulos; na mentoria individual, as sessões previstas: as cadastradas sem as canceladas ou
// sessões por mentorado × mentorados, o que for maior).
export function horasContratadas({ modulos = [], turmas = [], sessoes = [], mentorados = [], programas = [], de, ate }) {
  const dentro = (dia) => dia && dia >= de && dia <= ate;
  const cruza = (ini, fim) => (ini || fim) && (ini || fim) <= ate && (fim || ini) >= de;
  const por = new Map();
  const pega = (id) => { if (!por.has(id)) por.set(id, { empresa_id: id, contratos: 0, minutos: 0, realizadas: 0, itens: [] }); return por.get(id); };
  for (const t of turmas) {
    if (!t.empresa_id) continue;
    const ms = modulos.filter((m) => m.turma_id === t.id);
    if (!ms.some((m) => dentro(diaDe(m.data_hora))) && !cruza(t.inicio, t.fim_previsto)) continue;
    if (!ms.length) continue;
    const min = ms.reduce((a, m) => a + duracaoModulo(m), 0);
    const c = pega(t.empresa_id); c.contratos += 1; c.minutos += min;
    c.itens.push({ tipo: 'turma', id: t.id, nome: t.nome, horas: Math.round(min / 6) / 10, encontros: ms.length });
  }
  for (const p of programas) {
    if (!p.empresa_id) continue;
    const mts = mentorados.filter((m) => m.programa_id === p.id && !/\b(modelo|teste)\b/i.test(m.nome || ''));
    if (!mts.length) continue;
    const ids = new Set(mts.map((m) => m.id));
    const ss = sessoes.filter((s) => ids.has(s.mentorado_id) && s.situacao !== 'cancelada');
    if (!ss.some((s) => dentro(diaDe(s.data_hora))) && !cruza(p.inicio, p.fim_previsto)) continue;
    const previstas = Math.max(ss.length, (Number(p.sessoes_por_mentorado) || 0) * mts.length);
    const min = ss.reduce((a, s) => a + duracaoSessao(s, p), 0) + Math.max(0, previstas - ss.length) * (Number(p.duracao_min) || 60);
    const c = pega(p.empresa_id); c.contratos += 1; c.minutos += min;
    c.itens.push({ tipo: 'programa', id: p.id, nome: p.nome, horas: Math.round(min / 6) / 10, encontros: previstas });
  }
  return [...por.values()].map((c) => ({ ...c, horas: Math.round(c.minutos / 6) / 10 })).sort((a, b) => b.horas - a.horas);
}

// ---------- previsão de faturamento ----------
// Quantas parcelas a proposta diz ("em 8 parcelas", "8x", "6 vezes"); sem nada = 1
export function parcelasDoTexto(t) {
  const m = semAcento(typeof t === 'string' ? t : JSON.stringify(t || '')).match(/(\d{1,2})\s*(x\b|parcelas?|vezes|mensalidades|pagamentos)/);
  const n = m ? Number(m[1]) : 1;
  return n >= 1 && n <= 36 ? n : 1;
}
export const CHANCE_PADRAO = { contato: 10, reuniao: 20, apresentacao: 30, proposta: 50, negociacao: 70 };

// Faturamento previsto mês a mês, do mês atual em diante (pedido: "visão de faturamento futuro, previsão de fluxo de
// faturamento baseado nas propostas que vão sendo fechadas e forma de pagamento, assim como temos no Excel hoje").
// Três camadas:
//  contratado = linhas a receber da plataforma (planos das turmas e mentorias, parcelas, avulsos), pela data;
//  vendido sem plano = venda fechada que ainda não tem plano de faturamento: o valor se espalha pelas datas dos módulos da turma
//    (só os de hoje em diante) ou, sem turma, em parcelas mensais a partir do mês seguinte ao fechamento (quantas a proposta diz);
//  em negociação = proposta/negociação × chance, a partir do mês seguinte ao fechamento previsto (só mostra, não soma no total).
// recebimento = quando o dinheiro deve entrar: vencimento da nota; sem nota, data + prazo do plano.
export function previsao({ hoje, meses = 12, linhas = [], planos = [], cnpjDe = () => 'principal', oportunidades = [], propostas = [],
  turmas = [], modulos = [], programas = [], nomeEmpresa = () => '' }) {
  const mes0 = hoje.slice(0, 7);
  const lista = Array.from({ length: meses }, (_, i) => somarMeses(mes0, i));
  const ultimo = lista[lista.length - 1];
  const vazio = () => ({ total: 0, principal: 0, outro: 0, itens: [] });
  const por = new Map(lista.map((m) => [m, { mes: m, contratado: vazio(), feito: 0, estimado: vazio(), negociacao: vazio(), recebimento: 0, meta: null }]));
  const plano = new Map(planos.map((p) => [p.id, p]));
  const pos = (m) => por.get(m);
  const somaEm = (cam, m, valor, item, cnpj = 'principal') => { const x = pos(m); if (!x) return; x[cam].total += valor; x[cam][cnpj] += valor; x[cam].itens.push({ ...item, valor: arred(valor), cnpj }); };

  // 1) contratado
  for (const l of linhas) {
    if (l.situacao === 'cancelado' || !l.data || !(Number(l.valor) > 0)) continue;
    const m = mesDe(l.data);
    const p = plano.get(l.plano_id) || null;
    const cnpj = cnpjDe(l) || 'principal';
    if (pos(m)) {
      somaEm('contratado', m, Number(l.valor), { tipo: 'linha', id: l.id, plano_id: l.plano_id, empresa_id: l.empresa_id, data: l.data,
        descricao: `${(p && p.titulo) || nomeEmpresa(l.empresa_id) || 'Avulso'} · ${l.descricao || ''}`.replace(/ · $/, ''), situacao: l.situacao }, cnpj);
      if (l.data <= hoje) pos(m).feito += Number(l.valor);
    }
    // quando entra o dinheiro
    if (l.situacao !== 'recebido') {
      const prazo = Number(p && p.prazo_dias) || 30;
      const entra = l.situacao === 'faturado' ? (l.vencimento || somarDias(l.nota_emitida_em || l.data, prazo)) : somarDias(l.data, prazo);
      const me = mesDe(entra < hoje ? hoje : entra);
      if (pos(me)) pos(me).recebimento += Number(l.valor);
    }
  }

  // 2) vendido sem plano
  const temPlano = (o) => planos.some((p) => p.oportunidade_id === o.id || (o.turma_id && p.turma_id === o.turma_id) || (o.programa_id && p.programa_id === o.programa_id));
  const propostaDe = (o) => propostas.filter((p) => p.oportunidade_id === o.id).sort((a, b) => (b.versao || 0) - (a.versao || 0))[0] || null;
  const pagamentoDe = (o) => { const p = propostaDe(o); return (p && p.conteudo && (p.conteudo.pagamento || p.conteudo.condicoes)) || ''; };
  const semPlano = [];
  const espalhar = (o, valor, cam, rotulo) => {
    const nome = nomeEmpresa(o.empresa_id);
    const base = { tipo: cam === 'estimado' ? 'venda' : 'negociacao', id: o.id, empresa_id: o.empresa_id, descricao: `${nome ? `${nome} · ` : ''}${o.titulo || 'Venda'}${rotulo}` };
    const ms = o.turma_id ? modulos.filter((m) => m.turma_id === o.turma_id && m.data_hora).map((m) => diaDe(m.data_hora)).sort() : [];
    if (cam === 'estimado' && ms.length) {
      const cada = valor / ms.length;
      const futuros = ms.filter((d) => d >= hoje);
      for (const d of futuros) somaEm(cam, mesDe(d), cada, { ...base, data: d, como: `${ms.length} módulos` });
      return { passado: arred(cada * (ms.length - futuros.length)) };
    }
    const n = parcelasDoTexto(pagamentoDe(o));
    let inicio = somarMeses(mesDe(cam === 'estimado' ? (diaDe(o.fechado_em) || hoje) : (o.fechamento_previsto || hoje)), 1);
    if (inicio < mes0) inicio = mes0;
    const cada = valor / n;
    for (let i = 0; i < n; i++) somaEm(cam, somarMeses(inicio, i), cada, { ...base, como: n > 1 ? `${i + 1}/${n}` : 'à vista' });
    return { passado: 0 };
  };
  for (const o of oportunidades) {
    if (o.etapa !== 'fechado' || !(Number(o.valor) > 0) || temPlano(o)) continue;
    if (o.fechado_em && diaDe(o.fechado_em) < somarDias(hoje, -365)) continue;              // venda antiga: não é previsão
    const r = espalhar(o, Number(o.valor), 'estimado', '');
    semPlano.push({ oportunidade_id: o.id, empresa_id: o.empresa_id, titulo: o.titulo, valor: Number(o.valor), turma_id: o.turma_id || null, programa_id: o.programa_id || null, passado: r.passado });
  }
  // 3) em negociação (ponderada pela chance)
  for (const o of oportunidades) {
    if (!['proposta', 'negociacao'].includes(o.etapa) || !(Number(o.valor) > 0)) continue;
    const chance = Number(o.chance) || CHANCE_PADRAO[o.etapa] || 50;
    espalhar(o, Number(o.valor) * chance / 100, 'negociacao', ` (${chance}% de chance)`);
  }

  const meses2 = lista.map((m) => {
    const x = pos(m);
    for (const k of ['contratado', 'estimado', 'negociacao']) { x[k].total = arred(x[k].total); x[k].principal = arred(x[k].principal); x[k].outro = arred(x[k].outro); x[k].itens.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')) || b.valor - a.valor); }
    return { ...x, feito: arred(x.feito), recebimento: arred(x.recebimento), previsto: arred(x.contratado.total + x.estimado.total) };
  });
  return { meses: meses2, semPlano, total: soma(meses2, (x) => x.previsto), ultimo };
}

// ---------- ticket médio (18/12/2026, pedido da Juliana: "a fórmula está errada; o comum é dividir o valor faturado pela quantidade
// de vendas") ----------
// VENDA = um contrato: o plano de faturamento da turma ou mentoria (todas as parcelas e módulos dele). Nas notas antigas, sem plano:
// o mesmo cliente atendido + o mesmo programa, com notas a menos de 6 meses uma da outra (passou disso, é uma venda nova).
// Uma venda entra no período quando começa nele (a primeira nota ou parcela) e conta com o valor INTEIRO do contrato, inclusive as
// parcelas que ainda vão vir. Assim o ticket é "quanto vale, em média, cada venda que fizemos".
export function vendasDe(itens) {
  const grupos = new Map();
  for (const x of itens) {
    const k = x.plano ? `p:${x.plano}` : `n:${x.empresa_id}|${x.programa || ''}`;
    (grupos.get(k) || grupos.set(k, []).get(k)).push(x);
  }
  const vendas = [];
  for (const [k, xs] of grupos) {
    const ord = xs.slice().sort((a, b) => a.data.localeCompare(b.data));
    let atual = null;
    for (const x of ord) {
      if (!atual || (!k.startsWith('p:') && diasEntre(atual.ultima, x.data) > 180)) {
        atual = { chave: `${k}#${vendas.length}`, empresa_id: x.empresa_id, programa: x.programa || null, plano: x.plano || null, inicio: x.data, ultima: x.data, valor: 0, itens: 0, cnpj: x.cnpj };
        vendas.push(atual);
      }
      atual.valor += x.valor; atual.itens += 1; atual.ultima = x.data;
    }
  }
  return vendas.map((v) => ({ ...v, valor: arred(v.valor) }));
}
// tipo de serviço pelo programa
export function tipoDeServico(programa) {
  const t = semAcento(programa || '');
  if (!t || t === 'programa nao informado') return 'Sem programa';
  if (/mentoria individual/.test(t)) return 'Mentoria individual';
  if (/palestra|live|workshop/.test(t)) return 'Palestras e workshops';
  if (/consultoria|planejamento estrategico|tutoria/.test(t)) return 'Consultoria e projetos';
  if (/reembolso/.test(t)) return 'Reembolso de despesas';
  return 'Trilhas, programas e treinamentos';
}
export const ehPessoaFisica = (e) => !!e && (soNumeros(e.cnpj).length === 11 || /pessoa f[ií]sica/i.test(e.segmento || ''));
// Os jeitos de medir o ticket médio no período. emp(id) → cadastro da empresa; horas = total de horas de aula e sessão no período
// (encontrosPorCliente); vendas = vendasDe(todos os itens). Notas do CNPJ escolhido: filtro.cnpj.
export function ticketMedio({ itens, vendas, filtro, emp = () => null, horasDoCliente = () => 0 }) {
  const no = (d) => d >= filtro.de && d <= filtro.ate;
  const doCnpj = (x) => !filtro.cnpj || filtro.cnpj === 'todos' || x.cnpj === filtro.cnpj;
  // reembolso de despesas não é venda
  const vs = vendas.filter((v) => no(v.inicio) && doCnpj(v) && tipoDeServico(v.programa) !== 'Reembolso de despesas');
  const fat = filtrar(itens, filtro);
  const totalFat = soma(fat, (x) => x.valor);
  const porVenda = vs.length ? arred(soma(vs, (v) => v.valor) / vs.length) : 0;
  const clientes = porCliente(itens, filtro);
  const pj = clientes.filter((c) => !ehPessoaFisica(emp(c.empresa_id))), pf = clientes.filter((c) => ehPessoaFisica(emp(c.empresa_id)));
  const media = (l) => (l.length ? arred(soma(l, (c) => c.faturado) / l.length) : 0);
  const horas = clientes.reduce((a, c) => a + Number(horasDoCliente(c.empresa_id) || 0), 0);
  const fatComHoras = soma(clientes.filter((c) => horasDoCliente(c.empresa_id) > 0), (c) => c.faturado);
  const notas = new Set(fat.map((x) => (x.origem === 'nota' ? `n:${x.ref}` : x.nf ? `n${x.cnpj === 'outro' ? 'o' : ''}:${x.nf}` : `l:${x.ref}`))).size;
  const agrupar2 = (chave) => {
    const m = new Map();
    for (const v of vs) { const g = chave(v); const x = m.get(g) || { grupo: g, vendas: 0, valor: 0, clientes: new Set() }; x.vendas += 1; x.valor += v.valor; x.clientes.add(v.empresa_id); m.set(g, x); }
    return [...m.values()].map((x) => ({ grupo: x.grupo, vendas: x.vendas, valor: arred(x.valor), clientes: x.clientes.size, ticket: arred(x.valor / x.vendas) })).sort((a, b) => b.valor - a.valor);
  };
  const porClienteVenda = new Map();
  for (const v of vs) { const x = porClienteVenda.get(v.empresa_id) || { empresa_id: v.empresa_id, vendas: 0, valor: 0, programas: new Set() }; x.vendas += 1; x.valor += v.valor; if (v.programa) x.programas.add(v.programa); porClienteVenda.set(v.empresa_id, x); }
  return {
    vendas: vs, nVendas: vs.length, valorVendas: arred(soma(vs, (v) => v.valor)), porVenda,
    porEmpresa: media(pj), nEmpresas: pj.length, porPessoaFisica: media(pf), nPessoasFisicas: pf.length,
    porHora: horas ? arred(fatComHoras / horas) : 0, horas: Math.round(horas * 10) / 10,
    porNota: notas ? arred(totalFat / notas) : 0, notas,
    porTipo: agrupar2((v) => tipoDeServico(v.programa)),
    porSistema: agrupar2((v) => sistemaDe(emp(v.empresa_id))),
    porCliente: [...porClienteVenda.values()].map((x) => ({ empresa_id: x.empresa_id, vendas: x.vendas, valor: arred(x.valor), ticket: arred(x.valor / x.vendas), programas: [...x.programas] })).sort((a, b) => b.valor - a.valor),
  };
}
