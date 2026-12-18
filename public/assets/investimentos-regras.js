// Estudo de novos investimentos (Gestão, pedido da Juliana em 18/12/2026): "uma aba conectada com todas as informações do financeiro,
// para simular o impacto que um curso, uma formação ou uma contratação nova podem ter nos nossos custos ao longo dos meses ou anos".
// Regras puras, sem tela e sem banco: testadas no Node com os dados reais. Usadas por telas/investimentos.js.
//
// COMO A SIMULAÇÃO PENSA (tudo por competência, como a DRE gerencial do Financeiro):
//  base de cada mês (sem o investimento) = faturamento previsto − impostos (% efetivo das guias) − custo de entrega (mentores
//    parceiros e custos dos programas, % do faturamento) − despesas da empresa (R$ por mês) = sobra da Mentorei (resultado
//    operacional). Para as sócias: − pró-labore = líquido; mês com líquido positivo: 10% fica no caixa (reserva) e 90% vai para a
//    distribuição pela participação; mês negativo: a reserva cobre (as sócias continuam com o pró-labore).
//  investimento = custos (CLT com encargos, PJ, mensalidade, anuidade, compra à vista ou parcelada) e, se houver, o que ele traz:
//    receita nova (paga o imposto da faixa do Simples, o custo de entrega e a comissão), venda única e economia (conta que deixa
//    de existir: entra inteira). O efeito do mês = o que volta − o que custa; a sobra "com o investimento" = base + efeito.
//  O custo do investimento é exato (os números que a pessoa digitou); a base é previsão (de onde vem cada número fica na tela).
import { arred, soma, somarMeses } from './relatorios-financeiros.js';

export { arred, soma, somarMeses };

// ---------- meses ----------
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesTexto = (m, longo = false) => { if (!m) return '—'; const [a, n] = String(m).split('-').map(Number); return longo ? `${MESES_LONGOS[n - 1]} de ${a}` : `${MESES_CURTOS[n - 1]}/${String(a).slice(2)}`; };
export function mesesEntre(a, b) { const [ya, ma] = String(a).split('-').map(Number); const [yb, mb] = String(b).split('-').map(Number); return (yb - ya) * 12 + (mb - ma); }
export const listaDeMeses = (inicio, n) => Array.from({ length: Math.max(0, n) }, (_, k) => somarMeses(inicio, k));
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// ---------- Simples Nacional, Anexo III (LC 123/2006 com a LC 155/2016; tabela igual desde 2018) ----------
// O treinamento em desenvolvimento profissional e gerencial (CNAE 8599-6/04) é do Anexo III, sem fator R. Alíquota efetiva =
// (faturamento de 12 meses × nominal − parcela a deduzir) ÷ faturamento de 12 meses. Cada real A MAIS paga a nominal da faixa
// (a parcela a deduzir é fixa): é o imposto que a receita nova de um investimento paga.
export const ANEXO_III = [
  { ate: 180000, nominal: 6, deduzir: 0 },
  { ate: 360000, nominal: 11.2, deduzir: 9360 },
  { ate: 720000, nominal: 13.5, deduzir: 17640 },
  { ate: 1800000, nominal: 16, deduzir: 35640 },
  { ate: 3600000, nominal: 21, deduzir: 125640 },
  { ate: 4800000, nominal: 33, deduzir: 648000 },
];
export function faixaDoSimples(rbt12) {
  const r = Math.max(0, num(rbt12));
  const i = ANEXO_III.findIndex((f) => r <= f.ate);
  const k = i < 0 ? ANEXO_III.length - 1 : i;
  const f = ANEXO_III[k];
  const efetiva = r > 0 ? Math.round(((r * f.nominal / 100 - f.deduzir) / r) * 10000) / 100 : f.nominal;
  const proxima = ANEXO_III[k + 1] || null;
  return { faixa: k + 1, nominal: f.nominal, deduzir: f.deduzir, efetiva, ate: f.ate, falta: arred(f.ate - r), proxima: proxima ? proxima.nominal : null };
}

// ---------- custo de uma pessoa CLT (empresa do Simples, Anexo III) ----------
// O INSS da empresa (CPP) já está dentro do DAS no Anexo III: por fora a empresa paga FGTS e guarda, todo mês, o 13º e as férias
// com o terço. Provisão mensal: 13º = 1/12 do salário; férias + 1/3 = 1/12 × 4/3; FGTS = 8% sobre salário, 13º e férias com o terço;
// multa do FGTS (se um dia a pessoa sair sem justa causa) = 40% do FGTS depositado. Vale-transporte: a empresa paga o que passar de
// 6% do salário (o resto é descontado da pessoa). inssPct = INSS da empresa por fora (0 no Anexo III; 20% + RAT em outros regimes).
export const CLT = { fgts: 8, multaFgts: 40, vtDesconto: 6 };
export function custoClt({ salario = 0, beneficios = 0, vr = 0, vt = 0, saude = 0, outros = 0, multa = true, inssPct = 0 } = {}) {
  const s = num(salario);
  const decimo = s / 12;
  const ferias = (s / 12) * (4 / 3);
  const base = s + decimo + ferias;
  const fgts = base * CLT.fgts / 100;
  const multaFgts = multa ? fgts * CLT.multaFgts / 100 : 0;
  const inss = base * num(inssPct) / 100;
  const vtEmpresa = Math.max(0, num(vt) - s * CLT.vtDesconto / 100);
  const encargos = decimo + ferias + fgts + multaFgts + inss;
  const beneficiosTotal = num(beneficios) + num(vr) + vtEmpresa + num(saude) + num(outros);
  const total = s + encargos + beneficiosTotal;
  return { salario: arred(s), decimo: arred(decimo), ferias: arred(ferias), fgts: arred(fgts), multa: arred(multaFgts), inss: arred(inss),
    vr: arred(vr), vt: arred(vtEmpresa), saude: arred(saude), outros: arred(num(outros) + num(beneficios)), encargos: arred(encargos), beneficios: arred(beneficiosTotal),
    total: arred(total), fator: s ? Math.round((total / s) * 1000) / 1000 : null };
}

// ---------- tipos de custo e de retorno ----------
// Cada item tem `id`, `tipo`, `nome`, `inicio` ('AAAA-MM') e os campos do tipo. `meses` vazio = sem prazo (até o fim da simulação).
// `reajuste` = % ao ano (no aniversário do início). Retorno: receita (por mês, com rampa até o valor cheio), venda (uma vez,
// à vista ou em parcelas) e economia (conta que deixa de existir).
export const TIPOS_CUSTO = {
  clt: { nome: 'Pessoa contratada (CLT)', icone: '👤', frase: 'Salário com 13º, férias, FGTS e benefícios, do jeito do Simples' },
  pj: { nome: 'Pessoa ou empresa (PJ, freelancer)', icone: '🤝', frase: 'Um valor por mês, pela nota da pessoa ou empresa' },
  mensal: { nome: 'Conta por mês', icone: '🔁', frase: 'Assinatura, ferramenta, anúncios, agência, aluguel…' },
  anual: { nome: 'Conta por ano', icone: '📅', frase: 'Anuidade, licença, renovação…' },
  unico: { nome: 'Pagamento único ou parcelado', icone: '💳', frase: 'Curso, formação, computador, viagem…' },
};
export const TIPOS_RETORNO = {
  receita: { nome: 'Vendas novas por mês', icone: '📈', frase: 'Quanto a mais vai entrar por mês por causa do investimento' },
  venda: { nome: 'Venda de uma vez', icone: '💰', frase: 'Um contrato ou uma turma que vai acontecer por causa dele' },
  economia: { nome: 'Economia por mês', icone: '✂️', frase: 'Uma conta que deixa de existir (ex.: cancelar uma ferramenta)' },
};

// Valor de um item num mês. ctx = { pctImpostoNovo, pctEntrega }. Devolve { custo, bruto, liquido, partes }.
// partes (só retorno de venda): imposto, entrega e comissão daquele mês, para a memória de cálculo.
export function valorDoItem(it, mes, ctx = {}) {
  const zero = { custo: 0, recorrente: 0, bruto: 0, liquido: 0, imposto: 0, entrega: 0, comissao: 0 };
  if (!it || !it.inicio || !mes) return zero;
  const k = mesesEntre(it.inicio, mes);
  if (k < 0) return zero;
  const prazo = num(it.meses) > 0 ? Math.round(num(it.meses)) : null;
  const reaj = (v) => num(v) * Math.pow(1 + num(it.reajuste) / 100, Math.floor(k / 12));
  const dentro = !prazo || k < prazo;
  const parcelas = Math.max(1, Math.round(num(it.parcelas) || 1));
  const venda = (bruto) => {
    const pctImp = it.imposto != null && it.imposto !== '' ? num(it.imposto) : num(ctx.pctImpostoNovo);
    const pctEnt = it.entrega != null && it.entrega !== '' ? num(it.entrega) : num(ctx.pctEntrega);
    const imposto = bruto * pctImp / 100, entrega = bruto * pctEnt / 100, comissao = bruto * num(it.comissao) / 100;
    return { ...zero, bruto: arred(bruto), liquido: arred(bruto - imposto - entrega - comissao), imposto: arred(imposto), entrega: arred(entrega), comissao: arred(comissao) };
  };
  switch (it.tipo) {
    case 'clt': {
      if (!dentro) return zero;
      const c = custoClt({ salario: reaj(it.salario), beneficios: reaj(it.beneficios), vr: reaj(it.vr), vt: reaj(it.vt), saude: reaj(it.saude), outros: reaj(it.outros), multa: it.multa !== false, inssPct: it.inss });
      return { ...zero, custo: arred(c.total + (k === 0 ? num(it.entrada) : 0)), recorrente: c.total, clt: c };
    }
    // a entrada (computador, recrutamento, implantação) é custo de uma vez: não entra no custo por mês nem no colchão
    case 'pj': case 'mensal': {
      if (!dentro) return zero;
      const v = arred(reaj(it.valor));
      return { ...zero, custo: arred(v + (k === 0 ? num(it.entrada) : 0)), recorrente: v };
    }
    case 'anual': {
      const anos = num(it.anos) > 0 ? Math.round(num(it.anos)) : null;
      if (k % 12 !== 0 || (anos && k / 12 >= anos)) return zero;
      return { ...zero, custo: arred(num(it.valor) * Math.pow(1 + num(it.reajuste) / 100, k / 12)) };
    }
    case 'unico': {
      if (k >= parcelas) return zero;
      return { ...zero, custo: parcelaDe(it.valor, parcelas, k) };
    }
    case 'receita': {
      if (!dentro) return zero;
      const rampa = Math.max(0, Math.round(num(it.rampa)));
      const fator = rampa > 0 ? Math.min(1, (k + 1) / rampa) : 1;
      return venda(reaj(it.valor) * fator);
    }
    case 'venda': {
      if (k >= parcelas) return zero;
      return venda(parcelaDe(it.valor, parcelas, k));
    }
    case 'economia':
      return dentro ? { ...zero, bruto: arred(reaj(it.valor)), liquido: arred(reaj(it.valor)) } : zero;
    default: return zero;
  }
}
// parcela k (0…n−1) de um valor dividido em n, com os centavos que sobram na última (a soma dá o valor certinho)
export function parcelaDe(valor, n, k) {
  const c = Math.round(num(valor) * 100);
  const cada = Math.floor(c / n);
  return (k === n - 1 ? c - cada * (n - 1) : cada) / 100;
}
export const ehCusto = (it) => Object.prototype.hasOwnProperty.call(TIPOS_CUSTO, it.tipo);
export const ehRetorno = (it) => Object.prototype.hasOwnProperty.call(TIPOS_RETORNO, it.tipo);
// custo que se repete todo mês (entra no custo fixo e no colchão): CLT, PJ e conta por mês
export const ehRecorrente = (it) => ['clt', 'pj', 'mensal'].includes(it.tipo);

// Uma frase curta de cada item, para a lista e o pedido de aprovação
export function resumoDoItem(it, dinheiro = (v) => `R$ ${arred(v).toFixed(2)}`) {
  const quando = `${it.inicio ? `a partir de ${mesTexto(it.inicio)}` : ''}${num(it.meses) > 0 ? `, por ${Math.round(num(it.meses))} meses` : ''}`;
  const reaj = num(it.reajuste) ? `, reajuste de ${String(num(it.reajuste)).replace('.', ',')}% ao ano` : '';
  switch (it.tipo) {
    case 'clt': { const c = custoClt({ salario: it.salario, beneficios: it.beneficios, vr: it.vr, vt: it.vt, saude: it.saude, outros: it.outros, multa: it.multa !== false, inssPct: it.inss });
      return `${it.nome || 'Pessoa CLT'}: salário de ${dinheiro(it.salario)} = ${dinheiro(c.total)} por mês com encargos e benefícios${it.entrada ? ` + ${dinheiro(it.entrada)} na entrada` : ''} (${quando}${reaj})`; }
    case 'pj': case 'mensal': return `${it.nome || TIPOS_CUSTO[it.tipo].nome}: ${dinheiro(it.valor)} por mês${it.entrada ? ` + ${dinheiro(it.entrada)} no começo` : ''} (${quando}${reaj})`;
    case 'anual': return `${it.nome || 'Conta por ano'}: ${dinheiro(it.valor)} por ano (${it.inicio ? `a partir de ${mesTexto(it.inicio)}` : ''}${num(it.anos) > 0 ? `, por ${Math.round(num(it.anos))} anos` : ''})`;
    case 'unico': return `${it.nome || 'Pagamento'}: ${dinheiro(it.valor)}${num(it.parcelas) > 1 ? ` em ${Math.round(num(it.parcelas))} parcelas` : ' à vista'} (${it.inicio ? mesTexto(it.inicio) : ''})`;
    case 'receita': return `${it.nome || 'Vendas novas'}: ${dinheiro(it.valor)} por mês${num(it.rampa) > 1 ? `, chegando nesse valor em ${Math.round(num(it.rampa))} meses` : ''}${num(it.comissao) ? `, comissão de ${String(num(it.comissao)).replace('.', ',')}%` : ''} (${quando}${reaj})`;
    case 'venda': return `${it.nome || 'Venda'}: ${dinheiro(it.valor)}${num(it.parcelas) > 1 ? ` em ${Math.round(num(it.parcelas))} parcelas` : ''}${num(it.comissao) ? `, comissão de ${String(num(it.comissao)).replace('.', ',')}%` : ''} (${it.inicio ? mesTexto(it.inicio) : ''})`;
    case 'economia': return `${it.nome || 'Economia'}: ${dinheiro(it.valor)} por mês a menos (${quando}${reaj})`;
    default: return it.nome || '';
  }
}

// ---------- faturamento previsto (a base) ----------
// Peso de cada mês do ano: a parte do faturamento do ano que costuma cair nele, na média dos anos completos escolhidos (os últimos
// 3: em janeiro e fevereiro quase nada, em março e no fim do ano bem mais). porMes = Map('AAAA-MM' → faturado).
export function pesosDosMeses(porMes, anos) {
  const usados = anos.filter((a) => Array.from({ length: 12 }, (_, i) => num(porMes.get(`${a}-${String(i + 1).padStart(2, '0')}`))).reduce((x, y) => x + y, 0) > 0);
  if (!usados.length) return Array(12).fill(1 / 12);
  const pesos = Array(12).fill(0);
  for (const a of usados) {
    const ms = Array.from({ length: 12 }, (_, i) => num(porMes.get(`${a}-${String(i + 1).padStart(2, '0')}`)));
    const t = ms.reduce((x, y) => x + y, 0);
    ms.forEach((v, i) => { pesos[i] += v / t / usados.length; });
  }
  return pesos;
}
// Faturamento previsto de cada mês. jeito:
//  'ritmo' = faturamento dos últimos 12 meses (até hoje) × o peso do mês; nunca menos que o já contratado para o mês;
//  'crescimento' = o ritmo + crescimento de X% ao ano (o 1º ano da simulação já cresce X%);
//  'contratado' = só o que já está contratado ou vendido (planos das turmas e mentorias + vendas fechadas sem plano).
// contratado = Map('AAAA-MM' → valor). Devolve Map('AAAA-MM' → { valor, ritmo, contratado, usou: 'ritmo'|'contratado' }).
export function projetarFaturamento({ meses, nivel = 0, pesos = Array(12).fill(1 / 12), contratado = new Map(), jeito = 'ritmo', crescimento = 0 }) {
  const out = new Map();
  meses.forEach((m, k) => {
    const i = Number(m.slice(5, 7)) - 1;
    const anoSim = Math.floor(k / 12) + 1;
    const fator = jeito === 'crescimento' ? Math.pow(1 + num(crescimento) / 100, anoSim) : 1;
    const ritmo = arred(num(nivel) * num(pesos[i]) * fator);
    const ct = arred(num(contratado.get(m)));
    const valor = jeito === 'contratado' ? ct : Math.max(ritmo, ct);
    out.set(m, { valor: arred(valor), ritmo, contratado: ct, usou: jeito === 'contratado' || ct > ritmo ? 'contratado' : 'ritmo' });
  });
  return out;
}

// ---------- a simulação ----------
// base = { receita(mes) → número, pctImposto, pctEntrega, custoEmpresa (R$/mês), proLabore (R$/mês; 0 = sem a parte das sócias),
//   caixaPct (10), socias [{ id, nome, pct }], reservaInicial, colchaoMeses (3), fixoHoje (contas fixas por mês), pctImpostoNovo }
// Devolve { linhas: [...uma por mês], resumo }.
// `desde` (opcional): o mês em que o investimento começa. A simulação pode começar antes (no mês que vem, para o fundo de reserva
// chegar ao começo do investimento já com os meses de antes, que no começo do ano são fracos); os números do resumo (1º ano,
// médias, quando se paga, a parte de cada sócia, os meses no vermelho) contam só daí em diante.
export function simular({ itens = [], meses = [], base, desde = null }) {
  const ctx = { pctImpostoNovo: base.pctImpostoNovo, pctEntrega: base.pctEntrega };
  const custos = itens.filter(ehCusto), retornos = itens.filter(ehRetorno);
  const socias = (base.socias || []).filter((s) => num(s.pct) > 0);
  const totalPct = socias.reduce((a, s) => a + num(s.pct), 0) || 1;
  const comSocias = num(base.proLabore) > 0;
  let resSem = num(base.reservaInicial), resCom = num(base.reservaInicial), acum = 0;
  const linhas = meses.map((m) => {
    const receita = arred(base.receita(m));
    const imposto = arred(receita * num(base.pctImposto) / 100);
    const entrega = arred(receita * num(base.pctEntrega) / 100);
    const empresa = arred(base.custoEmpresa);
    const sobraSem = arred(receita - imposto - entrega - empresa);
    const porItem = {};
    let custo = 0, bruto = 0, liquido = 0, recorrente = 0;
    for (const it of custos) { const v = valorDoItem(it, m, ctx); porItem[it.id] = v.custo; custo += v.custo; recorrente += v.recorrente; }
    for (const it of retornos) { const v = valorDoItem(it, m, ctx); porItem[it.id] = v.liquido; bruto += v.bruto; liquido += v.liquido; }
    custo = arred(custo); bruto = arred(bruto); liquido = arred(liquido);
    const efeito = arred(liquido - custo);
    acum = arred(acum + efeito);
    const sobraCom = arred(sobraSem + efeito);
    const linha = { mes: m, receita, imposto, entrega, empresa, sobraSem, custo, recorrente: arred(recorrente), bruto, liquido, efeito, acumulado: acum, sobraCom, porItem };
    if (comSocias) {
      const parte = (sobra) => {
        const liq = arred(sobra - num(base.proLabore));
        const caixa = liq > 0 ? arred(liq * num(base.caixaPct) / 100) : liq;
        const dist = liq > 0 ? arred(liq - caixa) : 0;
        return { liq, caixa, dist, partes: socias.map((s) => ({ id: s.id, nome: s.nome, pct: num(s.pct), valor: arred(dist * num(s.pct) / totalPct) })) };
      };
      const sem = parte(sobraSem), com = parte(sobraCom);
      resSem = arred(resSem + sem.caixa); resCom = arred(resCom + com.caixa);
      const colchao = arred(num(base.colchaoMeses) * (num(base.fixoHoje) + linha.recorrente));
      Object.assign(linha, { proLabore: arred(base.proLabore), liqSem: sem.liq, liqCom: com.liq, caixaSem: sem.caixa, caixaCom: com.caixa,
        distSem: sem.dist, distCom: com.dist, partesSem: sem.partes, partesCom: com.partes, reservaSem: resSem, reservaCom: resCom, colchao,
        colchaoSem: arred(num(base.colchaoMeses) * num(base.fixoHoje)) });
    }
    return linha;
  });
  return { linhas, resumo: resumir(linhas, { itens, base, comSocias, socias, desde }) };
}

// Os números que a tela mostra em cima: quanto custa, quanto volta, quando se paga, quanto a sobra cai, como fica a reserva e
// a parte de cada sócia, e um veredito em palavras (verde, amarelo, vermelho).
function resumir(todas, { itens, base, comSocias, socias, desde = null }) {
  const linhas = desde ? todas.filter((l) => l.mes >= desde) : todas;
  const n = linhas.length;
  const ano1 = linhas.slice(0, 12);
  const custoTotal = soma(linhas, (l) => l.custo), custoAno1 = soma(ano1, (l) => l.custo);
  const retornoTotal = soma(linhas, (l) => l.liquido), brutoTotal = soma(linhas, (l) => l.bruto);
  // custo por mês "andando" (pessoa, PJ, conta por mês): a média dos meses em que ele existe; o resto (curso, compra, anuidade,
  // gastos de entrada) é custo de uma vez
  // (no 1º ano da simulação, sem os reajustes que vêm depois; se tudo começa depois do 1º ano, nos meses em que existe)
  const recorrentes1 = linhas.slice(0, 12).filter((l) => l.recorrente > 0);
  const recorrentes = recorrentes1.length ? recorrentes1 : linhas.filter((l) => l.recorrente > 0);
  const custoMes = recorrentes.length ? arred(soma(recorrentes, (l) => l.recorrente) / recorrentes.length) : 0;
  const custoUnico = arred(custoTotal - soma(linhas, (l) => l.recorrente));
  // payback: primeiro mês em que o acumulado volta a zero depois de ficar negativo
  let menorAcum = 0, iMenor = -1, payback = null;
  linhas.forEach((l, i) => { if (l.acumulado < menorAcum) { menorAcum = l.acumulado; iMenor = i; } });
  if (iMenor < 0 && retornoTotal > 0) payback = { mes: linhas[0] ? linhas[0].mes : null, meses: 0, desdeOComeco: true };
  else if (iMenor >= 0) for (let i = iMenor + 1; i < n; i++) if (linhas[i].acumulado >= 0) { payback = { mes: linhas[i].mes, meses: i + 1 }; break; }
  const sobraSem = soma(linhas, (l) => l.sobraSem), sobraCom = soma(linhas, (l) => l.sobraCom);
  const pctSobra = sobraSem ? Math.round(((sobraCom - sobraSem) / Math.abs(sobraSem)) * 1000) / 10 : null;
  const negativosSem = linhas.filter((l) => l.sobraSem < 0).map((l) => l.mes), negativosCom = linhas.filter((l) => l.sobraCom < 0).map((l) => l.mes);
  // para empatar: quanto de venda nova paga o investimento, depois do imposto da faixa do Simples e do custo de entrega
  // (sem comissão): por mês (o custo que se repete) e no período inteiro (tudo), e quantas vendas isso dá pelo ticket médio
  const sobraDeCadaReal = 1 - num(base.pctImpostoNovo) / 100 - num(base.pctEntrega) / 100;
  const vendaParaEmpatarMes = sobraDeCadaReal > 0 && custoMes ? arred(custoMes / sobraDeCadaReal) : null;
  const vendaParaEmpatarTotal = sobraDeCadaReal > 0 && custoTotal ? arred(custoTotal / sobraDeCadaReal) : null;
  const vendasNoPeriodo = vendaParaEmpatarTotal && num(base.ticket) > 0 ? Math.round((vendaParaEmpatarTotal / num(base.ticket)) * 10) / 10 : null;
  const vendasPorAno = vendasNoPeriodo != null && n ? Math.round((vendasNoPeriodo / (n / 12)) * 10) / 10 : null;
  // ponto de equilíbrio: faturamento do mês que paga as contas da empresa (+ o pró-labore, para as sócias), antes e com o custo
  // por mês do investimento
  const fixoBase = num(base.custoEmpresa) + (comSocias ? num(base.proLabore) : 0);
  const margemBase = 1 - num(base.pctImposto) / 100 - num(base.pctEntrega) / 100;
  const pe = (fixo) => (margemBase > 0 ? arred(fixo / margemBase) : null);
  const r = {
    meses: n, inicio: linhas[0] ? linhas[0].mes : null, fim: linhas[n - 1] ? linhas[n - 1].mes : null,
    custoTotal, custoAno1, custoMes, custoUnico, retornoTotal, brutoTotal, resultado: arred(retornoTotal - custoTotal), payback, menorAcumulado: arred(menorAcum),
    mesMenorAcumulado: iMenor >= 0 ? linhas[iMenor].mes : null,
    sobraSem, sobraCom, sobraMesSem: n ? arred(sobraSem / n) : 0, sobraMesCom: n ? arred(sobraCom / n) : 0, pctSobra, negativosSem, negativosCom,
    sobraDeCadaReal: Math.round(sobraDeCadaReal * 1000) / 10, vendaParaEmpatarMes, vendaParaEmpatarTotal, vendasNoPeriodo, vendasPorAno,
    equilibrioSem: pe(fixoBase), equilibrioCom: pe(fixoBase + custoMes),
    temRetorno: itens.some(ehRetorno), temCusto: itens.some(ehCusto),
  };
  if (comSocias) {
    const menor = (k) => linhas.reduce((a, l) => (l[k] < a.v ? { v: l[k], mes: l.mes } : a), { v: Infinity, mes: null });
    const mSem = menor('reservaSem'), mCom = menor('reservaCom');
    const abaixo = (k) => linhas.filter((l) => l[k] < (k === 'reservaSem' ? l.colchaoSem : l.colchao)).map((l) => l.mes);
    const distSem = soma(linhas, (l) => l.distSem), distCom = soma(linhas, (l) => l.distCom);
    Object.assign(r, {
      reservaInicial: arred(base.reservaInicial), reservaFimSem: linhas.length ? linhas[n - 1].reservaSem : arred(base.reservaInicial), reservaFimCom: linhas.length ? linhas[n - 1].reservaCom : arred(base.reservaInicial),
      colchaoMeses: num(base.colchaoMeses), menorReservaSem: mSem, menorReservaCom: mCom, abaixoColchaoSem: abaixo('reservaSem'), abaixoColchaoCom: abaixo('reservaCom'),
      negativaSem: linhas.filter((l) => l.reservaSem < 0).map((l) => l.mes), negativaCom: linhas.filter((l) => l.reservaCom < 0).map((l) => l.mes),
      distSem, distCom, distMesSem: n ? arred(distSem / n) : 0, distMesCom: n ? arred(distCom / n) : 0,
      partes: socias.map((s, i) => {
        const sem = soma(linhas, (l) => l.partesSem[i].valor), com = soma(linhas, (l) => l.partesCom[i].valor);
        return { id: s.id, nome: s.nome, pct: num(s.pct), sem, com, porMes: n ? arred((com - sem) / n) : 0, diferenca: arred(com - sem) };
      }),
    });
  }
  r.veredito = veredito(r, comSocias);
  return r;
}

// Veredito em palavras. Sócias: pela reserva (negativa = vermelho; abaixo do colchão = amarelo). Coordenação (sem a parte das
// sócias): pela sobra do mês (mês que passa a fechar no vermelho por causa do investimento = amarelo; metade ou mais = vermelho).
export function veredito(r, comSocias) {
  const lista = (ms) => juntarMeses(ms);
  if (!r.temCusto && !r.temRetorno) return { cor: 'neutro', titulo: 'Coloque os custos para ver a simulação', texto: '' };
  if (comSocias) {
    const novosNeg = r.negativaCom.filter((m) => !r.negativaSem.includes(m));
    const novosAbaixo = r.abaixoColchaoCom.filter((m) => !r.abaixoColchaoSem.includes(m));
    const colchao = `${r.colchaoMeses ?? 3} ${Number(r.colchaoMeses ?? 3) === 1 ? 'mês' : 'meses'} de contas fixas`;
    if (r.negativaCom.length) {
      return { cor: 'ruim', titulo: 'Não cabe como está', texto: `O fundo de reserva acabaria em ${lista(r.negativaCom)}${r.menorReservaCom.v < 0 ? ` (faltariam ${moeda(-r.menorReservaCom.v)} em ${mesTexto(r.menorReservaCom.mes)})` : ''}.${r.negativaSem.length ? ' Mesmo sem o investimento ele já não aguentaria esses meses: a base precisa de atenção.' : ''}` };
    }
    if (novosAbaixo.length) {
      return { cor: 'alerta', titulo: 'Cabe, mas aperta', texto: `O fundo de reserva não acaba, mas fica abaixo do colchão de segurança (${colchao}) em ${lista(novosAbaixo)}, chegando a ${moeda(r.menorReservaCom.v)} em ${mesTexto(r.menorReservaCom.mes)}.${r.abaixoColchaoSem.length ? ` Sem o investimento ele já ficaria abaixo em ${lista(r.abaixoColchaoSem)} (começo de ano é fraco).` : ''}` };
    }
    return { cor: 'ok', titulo: 'Cabe com folga', texto: `O fundo de reserva não fica abaixo do colchão de segurança (${colchao})${r.abaixoColchaoSem.length ? ' além dos meses em que já ficaria sem o investimento' : ''}. O menor valor é ${moeda(r.menorReservaCom.v)}, em ${mesTexto(r.menorReservaCom.mes)}.` };
  }
  const novos = r.negativosCom.filter((m) => !r.negativosSem.includes(m));
  if (novos.length >= Math.max(1, Math.ceil(r.meses / 2))) return { cor: 'ruim', titulo: 'Pesa demais na sobra', texto: `Com o investimento, a sobra da Mentorei fecha no vermelho em ${lista(novos)}.` };
  if (novos.length) return { cor: 'alerta', titulo: 'Cabe, mas aperta', texto: `Com o investimento, a sobra da Mentorei fecha no vermelho em ${lista(novos)}${r.negativosSem.length ? ` (sem ele, já fecharia em ${lista(r.negativosSem)})` : ''}.` };
  return { cor: 'ok', titulo: 'Cabe na sobra', texto: `A sobra da Mentorei continua positiva${r.negativosSem.length ? ' (fora dos meses em que já ficaria negativa sem o investimento)' : ' em todos os meses'}.` };
}
const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
// ['2027-01','2027-02','2027-03','2027-07'] → "jan a mar/27 e jul/27"
export function juntarMeses(ms) {
  const ord = [...new Set(ms)].sort();
  const grupos = [];
  for (const m of ord) { const g = grupos[grupos.length - 1]; if (g && mesesEntre(g[1], m) === 1) g[1] = m; else grupos.push([m, m]); }
  const txt = grupos.map(([a, b]) => (a === b ? mesTexto(a) : a.slice(0, 4) === b.slice(0, 4) ? `${MESES_CURTOS[Number(a.slice(5)) - 1]} a ${mesTexto(b)}` : `${mesTexto(a)} a ${mesTexto(b)}`));
  return txt.length <= 1 ? txt.join('') : `${txt.slice(0, -1).join(', ')} e ${txt[txt.length - 1]}`;
}

// Melhor mês para começar: tenta começar 1 a `ate` meses depois (todos os itens andam juntos) e devolve o primeiro que tira o
// veredito do vermelho ou do amarelo. null = mudar o começo não ajuda (ou já está bom).
// `montar(itensMovidos)` (opcional) devolve { meses, base } da simulação com os itens mudados de mês: quando a simulação começa
// no primeiro item, ela anda junto, e a sugestão tem de ser conferida do mesmo jeito que vai aparecer depois do clique.
export function melhorInicio({ itens, meses, base, desde = null, ate = 6, montar = null }) {
  const atual = simular({ itens, meses, base, desde }).resumo.veredito.cor;
  if (atual === 'ok' || atual === 'neutro') return null;
  const ordem = { ruim: 0, alerta: 1, ok: 2 };
  for (let k = 1; k <= ate; k++) {
    const mov = itens.map((it) => ({ ...it, inicio: it.inicio ? somarMeses(it.inicio, k) : it.inicio }));
    const jan = montar ? montar(mov) : { meses, base, desde: desde ? somarMeses(desde, k) : null };
    const r = simular({ itens: mov, meses: jan.meses, base: jan.base, desde: jan.desde }).resumo;
    if (ordem[r.veredito.cor] > ordem[atual]) return { meses: k, inicio: mov.find((x) => x.inicio) ? mov.map((x) => x.inicio).filter(Boolean).sort()[0] : null, cor: r.veredito.cor, titulo: r.veredito.titulo };
  }
  return null;
}

// ---------- a base, tirada do Financeiro ----------
// Os números de "como a Mentorei está hoje", todos do Financeiro, com a memória de cálculo de cada um:
//  hoje, porMes (Map faturado por mês, notas emitidas), ultimos12 (faturado nos 12 meses até hoje), dre (linhas da DRE gerencial
//  dos meses fechados: receita, impostos, inss, parceiros, diretos, empresa, parcelamento), fixoHoje (contas fixas por mês),
//  pctImposto (alíquota efetiva das guias de 12 meses, ou o % escolhido no DRE), rbt12 { principal, outro }, proLabore, caixaPct,
//  socias [{ id, nome, pct }], reserva (saldo do fundo de reserva), ticket (por venda, 12 meses), horaSocia.
export function baseDaMentorei({ hoje, porMes = new Map(), ultimos12 = 0, dre = [], fixoHoje = 0, pctImposto = 0, impostoComo = 'guias', rbt12 = {}, proLabore = 0,
  caixaPct = 10, socias = [], reserva = 0, reservaData = null, ticket = 0, horaSocia = 0 }) {
  const mesAtual = hoje.slice(0, 7);
  const fechados12 = Array.from({ length: 12 }, (_, k) => somarMeses(mesAtual, k - 12));
  const fechados6 = fechados12.slice(-6);
  const doMes = (m) => dre.find((l) => l.mes === m) || null;
  const l12 = fechados12.map(doMes).filter(Boolean), l6 = fechados6.map(doMes).filter(Boolean);
  const receita12 = soma(l12, (l) => l.receita);
  const entrega12 = soma(l12, (l) => num(l.parceiros) + num(l.diretos));
  const pctEntrega = receita12 ? Math.round((entrega12 / receita12) * 10000) / 100 : 0;
  const empresa6 = soma(l6, (l) => num(l.empresa) + num(l.parcelamento) + num(l.inss));
  const mediaEmpresa = l6.length ? arred(empresa6 / l6.length) : 0;
  const custoEmpresa = Math.max(mediaEmpresa, arred(fixoHoje));
  // o jeito de cada mês: os 3 últimos anos completos (em dezembro, o ano atual já conta: só falta o fim do mês)
  const anoAtual = Number(hoje.slice(0, 4));
  const ultimoAno = hoje.slice(5, 7) === '12' ? anoAtual : anoAtual - 1;
  const anosPeso = [ultimoAno - 2, ultimoAno - 1, ultimoAno];
  const pesos = pesosDosMeses(porMes, anosPeso);
  const faixa = faixaDoSimples(rbt12.principal || 0);
  const faixaOutro = faixaDoSimples(rbt12.outro || 0);
  return {
    hoje, nivel: arred(ultimos12), mediaMes: arred(ultimos12 / 12), pesos, anosPeso,
    pctImposto: num(pctImposto), impostoComo, pctEntrega, entrega12, receita12, fechados12, fechados6,
    custoEmpresa, mediaEmpresa, fixoHoje: arred(fixoHoje), empresa6, pctImpostoNovo: faixa.nominal, faixa, faixaOutro, rbt12,
    proLabore: arred(proLabore), caixaPct: num(caixaPct), socias, reservaInicial: arred(reserva), reservaData, colchaoMeses: 3,
    ticket: arred(ticket), horaSocia: arred(horaSocia),
  };
}
// A base com as mudanças que a pessoa fez no estudo (dados.base: só o que ela mudou) e o faturamento previsto de cada mês
export function baseDoEstudo(b, ajustes = {}, { meses = [], contratado = new Map(), comSocias = true } = {}) {
  const a = ajustes || {};
  const v = (k, padrao) => (a[k] == null || a[k] === '' ? padrao : num(a[k]));
  const jeito = ['ritmo', 'crescimento', 'contratado'].includes(a.jeito) ? a.jeito : 'ritmo';
  const nivel = v('nivel', b.nivel);
  const prev = projetarFaturamento({ meses, nivel, pesos: b.pesos, contratado, jeito, crescimento: v('crescimento', 10) });
  return {
    ...b, jeito, nivel, crescimento: v('crescimento', 10), previsto: prev,
    receita: (m) => (prev.get(m) || { valor: 0 }).valor,
    pctImposto: v('pctImposto', b.pctImposto), pctEntrega: v('pctEntrega', b.pctEntrega), custoEmpresa: v('custoEmpresa', b.custoEmpresa),
    pctImpostoNovo: v('pctImpostoNovo', b.pctImpostoNovo), reservaInicial: v('reservaInicial', b.reservaInicial), colchaoMeses: v('colchaoMeses', b.colchaoMeses),
    ticket: v('ticket', b.ticket), proLabore: comSocias ? b.proLabore : 0,
    mudou: Object.keys(a).filter((k) => a[k] != null && a[k] !== '' && !(k === 'jeito' && a[k] === 'ritmo')),
  };
}

// A simulação começa no mês do primeiro custo ou retorno (sem itens: o mês que vem)
export const inicioDosItens = (itens = [], padrao) => itens.map((it) => it.inicio).filter((m) => /^\d{4}-\d{2}$/.test(m || '')).sort()[0] || padrao;

// Juntar vários estudos ("ver juntos"): os itens de todos, com o id prefixado para não colidir
export const juntarEstudos = (estudos) => estudos.flatMap((e) => ((e.dados && e.dados.itens) || []).map((it) => ({ ...it, id: `${e.id}:${it.id}`, estudo: e.id })));

// Funções do Planejamento 2027 (conteúdo PESSOAS + premissas de salário) → item de custo pronto. tipo do texto: "CLT", "CLT ou PJ",
// "CLT com variável" → clt; "PJ…", "Freelancer PJ", "Terceirizado" → pj. inicio = mês 0 do planejamento + o "inicio" da função.
export function itemDaFuncao(f, { salarios = {}, mes0 = '2027-01', reajuste = 0 } = {}) {
  const t = String(f.tipo || '').toLowerCase();
  const clt = /^clt/.test(t);
  const valor = num(salarios[f.id]);
  const base = { id: `p-${f.id}`, nome: f.nome, inicio: somarMeses(mes0, Math.max(0, Math.round(num(f.inicio)))), reajuste, origem: `Planejamento 2027: ${f.tipo || ''}`.trim() };
  return clt ? { ...base, tipo: 'clt', salario: valor, beneficios: null, multa: true, entrada: null } : { ...base, tipo: 'pj', valor, entrada: null };
}
