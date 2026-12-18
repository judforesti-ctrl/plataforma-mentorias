// Gestão › Estudo de novos investimentos (pedido da Juliana, 18/12/2026): "uma aba conectada com todas as informações do
// financeiro da mentoria, para a gente fazer simulações de investimento: se quisermos fazer um curso, uma formação, uma
// contratação nova, ver o impacto financeiro que isso pode ter nos nossos custos ao longo dos meses ou anos. Da maneira mais
// inteligente, verificando exatamente todos os números, e de muito fácil usabilidade."
// Mesmo dia, ao ver a 1ª versão: "o mais simples possível, mesmo que você tenha que deixar ocultada grande parte dos cálculos".
// Por isso: na frente, só o essencial de cada custo (o resto em "Mais opções") e uma resposta curta ao lado (cabe ou não,
// quanto custa, quando se paga, quanto pesa para cada sócia); gráficos, mês a mês, ajustes da base e de onde vem cada número
// ficam em seções fechadas.
// Rotas: #/investimentos (lista e modelos), #/investimentos/<id> (o estudo), #/investimentos/juntos/<id>,<id>… (vários juntos).
// Só a administração. A parte de cada sócia (pró-labore, distribuição e o dinheiro guardado, que depende dela) só para as sócias,
// como na DRE do Financeiro (a Cintia vê até a sobra da Mentorei). Contas em ../investimentos-regras.js; a base vem do Financeiro
// com as mesmas contas da DRE gerencial (desempenho-regras.js), dos relatórios (ticket médio, previsão) e da Visão da direção.
import { sb, esc, dataBR, hojeISO, avisar, explicarErro, autoSalvar } from '../base.js';
import { janela, faltaScript } from './agenda-dados.js';
import * as F from '../financeiro-regras.js';
import * as D from '../desempenho-regras.js';
import * as R from '../relatorios-financeiros.js';
import * as I from '../investimentos-regras.js';
import { AREAS } from '../aprovacoes-regras.js';

const ehSocia = (p) => p && p.papel === 'admin' && !!p.tambem_mentor;
const reais = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }));
const centavos = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const pctTxt = (v, casas = 2) => (v == null ? '—' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`);
const sinal = (v) => (v > 0 ? `+${reais(v)}` : v < 0 ? `−${reais(-v)}` : reais(0));
const maiuscula = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
const primeiro = (n) => String(n || '').split(/\s+/)[0];
const SITUACOES = { estudo: ['Em estudo', 'neutro'], aprovacao: ['Na aprovação', 'alerta'], aprovado: ['Aprovado', 'ok'], descartado: ['Descartado', 'erro'] };
const seloSit = (s) => { const [t, c] = SITUACOES[s] || SITUACOES.estudo; return `<span class="selo ${c}">${t}</span>`; };
const COR_VEREDITO = { ok: 'ok', alerta: 'alerta', ruim: 'erro', neutro: 'neutro' };
const HORIZONTES = [[12, '1 ano'], [24, '2 anos'], [36, '3 anos'], [60, '5 anos']];
const nomeHorizonte = (n) => (HORIZONTES.find(([k]) => k === n) || [0, `${n} meses`])[1];
// reajuste padrão de salário e contrato por ano: a inflação esperada para 2027 (Boletim Focus de 07/12/2026: IPCA de 5,32%)
const REAJUSTE_PADRAO = 5.3;
const AVISO_104 = '<div class="aviso">Falta rodar o script <b>104-estudo-de-investimentos.sql</b> no Supabase. Até lá os estudos não ficam guardados.</div>';
const uid = () => Math.random().toString(36).slice(2, 10);
// cores das duas linhas dos gráficos (sem × com o investimento): azul e laranja validados para daltonismo (as mesmas do Checklist)
const COR_SEM = '#2a78d6', COR_COM = '#eb6834';

// ---------- modelos para começar ----------
const MODELOS = {
  clt: { icone: '👤', nome: 'Contratar uma pessoa (CLT)', titulo: 'Contratar uma pessoa',
    itens: [{ tipo: 'clt', nome: 'Nova pessoa (CLT)', salario: null, beneficios: null, multa: true, entrada: null, reajuste: REAJUSTE_PADRAO }] },
  pj: { icone: '🤝', nome: 'Contratar PJ ou freelancer', titulo: 'Contratar PJ ou freelancer',
    itens: [{ tipo: 'pj', nome: 'Pessoa ou empresa (PJ)', valor: null, entrada: null, reajuste: REAJUSTE_PADRAO }] },
  curso: { icone: '🎓', nome: 'Curso ou formação', titulo: 'Curso ou formação',
    itens: [{ tipo: 'unico', nome: 'Curso ou formação', valor: null, parcelas: 1 }] },
  ferramenta: { icone: '🧰', nome: 'Ferramenta ou assinatura', titulo: 'Nova ferramenta',
    itens: [{ tipo: 'mensal', nome: 'Assinatura', valor: null, entrada: null, reajuste: 0 }] },
  marketing: { icone: '📣', nome: 'Marketing e anúncios', titulo: 'Marketing e anúncios',
    itens: [{ tipo: 'mensal', nome: 'Anúncios e agência', valor: null, reajuste: 0 }] },
  branco: { icone: '✏️', nome: 'Outro investimento', titulo: 'Novo estudo', itens: [] },
};
const NOVO_CUSTO = [['clt', '👤 Pessoa CLT'], ['pj', '🤝 PJ ou freelancer'], ['mensal', '🔁 Conta por mês'], ['anual', '📅 Conta por ano'], ['unico', '💳 Pagamento único ou parcelado']];
const NOVO_RETORNO = [['receita', '📈 Vendas novas por mês'], ['venda', '💰 Uma venda'], ['economia', '✂️ Uma conta que deixa de existir']];

// ---------- dados: tudo o que vem do Financeiro (guardado por 5 minutos para ir e voltar entre as telas sem esperar) ----------
let cache = null;
async function lerTodas(t, sel, f = (q) => q) {
  const out = [];
  for (let de = 0; de < 50000; de += 1000) {
    const r = await f(sb.from(t).select(sel)).order('id').range(de, de + 999);
    if (r.error) return { error: r.error, data: out };
    out.push(...(r.data || []));
    if ((r.data || []).length < 1000) break;
  }
  return { data: out, error: null };
}
async function carregarBase(ctx, { forcar = false } = {}) {
  const socia = ehSocia(ctx.perfil);
  if (!forcar && cache && Date.now() - cache.em < 300000 && cache.socia === socia) return cache.x;
  const fin = await import('./financeiro.js');
  const d = await fin.carregar();
  if (d.falta) return { falta52: true };
  const hoje = hojeISO();
  const [notas, alocs, todasDesp, opsR, propsR, fm, mentores, plan, premissas] = await Promise.all([
    lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, cancelada_em').then((r) => (r.error ? lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor') : r)),
    lerTodas('nota_alocacoes', 'id, nota_id, empresa_id, programa_nome, valor, conferir'),
    lerTodas('fin_despesas', '*'),
    sb.from('oportunidades').select('id, empresa_id, titulo, valor, etapa, chance, fechamento_previsto, fechado_em, turma_id, programa_id').in('etapa', ['fechado', 'proposta', 'negociacao']),
    sb.from('propostas').select('oportunidade_id, versao, conteudo->pagamento, conteudo->condicoes'),
    sb.from('fin_mentores').select('forma, valor'),
    import('./financeiro-mentores.js').then((m) => m.previsaoMentores(d)).catch(() => null),
    sb.from('planejamento_docs').select('dados->PESSOAS').eq('colecao', 'conteudo').eq('id', 'base').maybeSingle(),
    sb.from('planejamento_docs').select('dados').eq('colecao', 'finpremissas').eq('id', 'pessoas').maybeSingle(),
  ]);
  if (notas.error) throw notas.error;
  const despesas = todasDesp && !todasDesp.error && todasDesp.data.length ? todasDesp.data : d.despesas;
  const repetidos = R.planosRepetidos(d.planos, d.receber);
  const nf = D.faturamentoNF({ notas: notas.data, linhas: d.receber, cnpjDe: d.cnpjDe, ignorarPlanos: repetidos, alocacoes: alocs.error ? [] : alocs.data, programaDe: d.programaDe });
  const porMes = D.porMes(nf.itens, 'todos');
  const fat = (m) => porMes.get(m) || 0;
  const anoAtual = Number(hoje.slice(0, 4));
  const dreCfg = d.config.dre || {};
  const parcelamento = { ...D.PARCELAMENTO_PADRAO, ...(dreCfg.parcelamento || {}) };
  const primeiroMesDespesas = despesas.reduce((m, x) => (x.data && (!m || x.data < m) ? x.data : m), null)?.slice(0, 7) || null;
  // a DRE gerencial dos meses fechados (o mesmo jeito do Financeiro → Desempenho)
  const dre = [anoAtual - 1, anoAtual].flatMap((ano) => D.dre({ ano, hoje, fat, despesas, pctImposto: d.aliquota.pct, parceirosPrevistos: mentores ? (m) => mentores.totalDoMes(m) : null,
    impostos: dreCfg.imposto || 'guia', primeiroMesDespesas, parcelamento, pctFixo: Number(dreCfg.imposto_pct || 15) }).meses);
  // imposto da base: o jeito escolhido na DRE (Vivi). Fixo = o % dela; senão a alíquota efetiva das guias de 12 meses
  const efetiva = D.aliquotaEfetiva({ despesas, fat, hoje, pctImposto: d.aliquota.pct, parcelamento });
  const fixo = dreCfg.imposto === 'fixo';
  const pctImposto = fixo ? Number(dreCfg.imposto_pct || 15) : efetiva.pct;
  const de365 = F.somarDias(hoje, -365);
  const ult = nf.itens.filter((x) => x.data > de365 && x.data <= hoje);
  const ultimos12 = F.soma(ult, (x) => x.valor);
  const rbt12 = { principal: F.soma(ult.filter((x) => x.cnpj !== 'outro'), (x) => x.valor), outro: F.soma(ult.filter((x) => x.cnpj === 'outro'), (x) => x.valor) };
  const fixasHoje = d.fixas.filter(F.ehCustoFixo);
  const fixoHoje = F.soma(fixasHoje, (f) => f.valor);
  const lancs = d.config.reserva && Array.isArray(d.config.reserva.lancamentos) ? d.config.reserva.lancamentos : F.RESERVA_INICIAL;
  const sr = F.saldoReserva(lancs);
  // ticket médio por venda nos últimos 12 meses (o mesmo de Financeiro → Relatórios)
  const baseF = R.baseFaturamento({ notas: notas.data, linhas: d.receber, cnpjDe: d.cnpjDe, alocacoes: alocs.error ? [] : alocs.data, programaDe: d.programaDe });
  const tk = R.ticketMedio({ itens: baseF.itens, vendas: R.vendasDe(baseF.itens), filtro: { de: de365, ate: hoje, cnpj: 'todos' } });
  const cfg = F.custos(d.config);
  const horaSocia = Number(cfg.socia_vezes || 3) * F.horaReferencia(cfg, (fm && fm.data) || []);
  const socias = d.socias.map((x) => ({ id: x.id, nome: x.nome, pct: Number(cfg.participacao[F.primeiroNome(x.nome)] || 0) })).filter((x) => x.pct).sort((a, b) => b.pct - a.pct);
  const proLabore = Object.values(cfg.pro_labore || {}).reduce((a, x) => a + Number(x || 0), 0);
  const b = I.baseDaMentorei({ hoje, porMes, ultimos12, dre, fixoHoje, pctImposto, impostoComo: fixo ? 'fixo' : 'guias', rbt12, proLabore, caixaPct: cfg.caixa_pct,
    socias, reserva: sr.saldo || 0, reservaData: sr.data, ticket: tk.porVenda, horaSocia });
  // o que já está contratado ou vendido em cada mês dos próximos 5 anos (o mesmo de Financeiro → Previsão)
  const propostas = ((propsR && propsR.data) || []).map((p) => ({ oportunidade_id: p.oportunidade_id, versao: p.versao, conteudo: { pagamento: p.pagamento, condicoes: p.condicoes } }));
  const pv = R.previsao({ hoje, meses: 72, linhas: d.receber.filter((l) => !repetidos.has(l.plano_id)), planos: d.planos, cnpjDe: d.cnpjDe, oportunidades: (opsR && opsR.data) || [], propostas,
    turmas: d.turmas, modulos: d.modulos, programas: d.programas, nomeEmpresa: (id) => d.empresa(id).nome });
  const contratado = new Map(pv.meses.map((x) => [x.mes, x.previsto]));
  // dinheiro nas contas (último extrato de cada conta), só para mostrar
  const ultimosExt = new Map();
  for (const x of d.extratos || []) if (x.saldo_final != null && (!ultimosExt.has(x.conta) || x.periodo_ate > ultimosExt.get(x.conta).periodo_ate)) ultimosExt.set(x.conta, x);
  // funções do Planejamento 2027 (para começar uma contratação já com o salário de referência)
  const pessoas = plan && plan.data && Array.isArray(plan.data.PESSOAS) ? plan.data.PESSOAS : [];
  const salarios = (premissas && premissas.data && premissas.data.dados && premissas.data.dados.valores && premissas.data.dados.valores.salarios) || {};
  const x = { d, hoje, b, contratado, fixasHoje, ultimosExt: [...ultimosExt.values()], efetiva, aliquotaReal: d.aliquota, dreCfg, tk, pessoas, salarios,
    dre: dre.filter((l) => b.fechados12.includes(l.mes)), porMes, nf, dreImposto: dreCfg.imposto || 'guia' };
  cache = { em: Date.now(), socia, x };
  return x;
}

async function lerEstudos(ids = null) {
  let q = sb.from('investimentos_estudos').select('*').order('atualizado_em', { ascending: false });
  if (ids) q = q.in('id', ids);
  const r = await q;
  if (r.error) return { falta: faltaScript(r.error), erro: r.error, lista: [] };
  return { lista: r.data || [] };
}
const proximoMes = (hoje) => I.somarMeses(hoje.slice(0, 7), 1);
function normalizar(e, hoje) {
  const dados = e.dados && typeof e.dados === 'object' ? e.dados : {};
  return { ...e, dados: { porque: '', horizonte: 36, inicio: proximoMes(hoje), horas: null, ...dados, base: dados.base && typeof dados.base === 'object' ? dados.base : {}, itens: Array.isArray(dados.itens) ? dados.itens : [] } };
}


// ---------- a simulação de um estudo ----------
// Começa no mês do primeiro custo ou retorno (não há campo para isso: um a menos para preencher).
// A simulação corre do mês que vem (o fundo de reserva chega ao começo do investimento com os meses de antes) até o fim do
// período escolhido, contado do mês do primeiro custo ou retorno; o resumo conta desse primeiro mês em diante (`desde`).
function simularEstudo(x, dados, { socia }) {
  const itens = (dados.itens || []).filter((it) => it.inicio);
  const agora = proximoMes(x.hoje);
  const montar = (its) => {
    const desde = I.inicioDosItens(its, agora);
    const comeco = desde < agora ? desde : agora;
    const meses = I.listaDeMeses(comeco, I.mesesEntre(comeco, desde) + (Number(dados.horizonte) || 36));
    return { meses, desde, base: I.baseDoEstudo(x.b, dados.base, { meses, contratado: x.contratado, comSocias: socia }) };
  };
  const { meses, base, desde } = montar(itens);
  const sim = I.simular({ itens, meses, base, desde });
  const melhor = I.melhorInicio({ itens, meses, base, desde, montar });
  return { meses, base, itens, sim, melhor, desde };
}
const periodoTxt = (r) => nomeHorizonte(r.meses);
// estudo sem nenhum valor ainda (só o modelo escolhido): nada a responder
const semValor = (r) => (!r.temCusto && !r.temRetorno) || (!r.custoTotal && !r.retornoTotal);

// ---------- tela ----------
export async function render(ctx, el, params) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso">Só a administração vê o estudo de investimentos.</div>'; return; }
  el.innerHTML = '<p class="carregando">Juntando os números do Financeiro…</p>';
  let x;
  try { x = await carregarBase(ctx, { forcar: !params[0] }); } catch (e) { console.error(e); el.innerHTML = `<div class="aviso erro">Não consegui ler o Financeiro: ${esc(explicarErro(e))}</div>`; return; }
  if (x.falta52) { el.innerHTML = '<div class="aviso">O Financeiro ainda não foi montado no banco (script 52). O estudo de investimentos usa os números dele.</div>'; return; }
  const socia = ehSocia(ctx.perfil);
  if (params[0] === 'juntos') return juntos(ctx, el, x, String(params[1] || '').split(',').filter(Boolean), socia);
  if (params[0]) return editor(ctx, el, x, params[0], socia);
  return lista(ctx, el, x, socia);
}

// ---------- lista ----------
async function lista(ctx, el, x, socia) {
  const r = await lerEstudos();
  const estudos = r.lista.map((e) => normalizar(e, x.hoje));
  // o pedido de aprovação andou: o estudo acompanha (aprovado nas Aprovações = aprovado aqui)
  const ids = estudos.map((e) => e.aprovacao_id).filter(Boolean);
  const aprov = new Map();
  if (ids.length) { const a = await sb.from('aprovacoes').select('id, situacao').in('id', ids); for (const y of (a.data || [])) aprov.set(y.id, y.situacao); }
  for (const e of estudos) {
    const s = e.aprovacao_id && aprov.get(e.aprovacao_id);
    if (s === 'aprovada' && e.situacao === 'aprovacao') { e.situacao = 'aprovado'; sb.from('investimentos_estudos').update({ situacao: 'aprovado' }).eq('id', e.id).then(() => {}); }
  }
  const est = { descartados: false };
  const linhas = estudos.map((e) => ({ e, s: simularEstudo(x, e.dados, { socia }) }));
  const funcoes = x.pessoas.filter((f) => f && f.id);
  const nDesc = linhas.filter(({ e }) => e.situacao === 'descartado').length;

  el.innerHTML = `
    <div class="cab"><div><h1>Estudo de novos investimentos</h1>
      <p class="sub">Simule um curso, uma formação, uma contratação ou uma ferramenta e veja se cabe nas contas da Mentorei, com os números reais do Financeiro.</p></div></div>
    ${r.falta ? AVISO_104 : r.erro ? `<div class="aviso erro">${esc(explicarErro(r.erro))}</div>` : ''}
    <h2 style="margin:6px 0 10px">O que vocês querem simular?</h2>
    <div class="iv-modelos">${Object.entries(MODELOS).map(([k, m]) => `<button type="button" class="iv-modelo" data-modelo="${k}"><span class="iv-ic" aria-hidden="true">${m.icone}</span><b>${esc(m.nome)}</b></button>`).join('')}</div>
    ${funcoes.length ? `<div class="linha mt" style="gap:8px"><label for="iv-func" class="peq">Ou uma função do Planejamento 2027:</label>
      <select id="iv-func" data-busca="nao" style="max-width:380px"><option value="">Escolha a função</option>${funcoes.map((f) => `<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('')}</select></div>` : ''}
    <h2 style="margin:30px 0 10px">Estudos</h2>
    <div id="iv-lista"></div>
    <div class="linha mt" style="gap:10px">
      ${linhas.length >= 2 ? '<button class="btn peq" type="button" id="iv-somar">Somar dois ou mais estudos</button>' : ''}
      ${nDesc ? `<button class="btn peq" type="button" id="iv-desc">Mostrar os descartados (${nDesc})</button>` : ''}
      <span style="flex:1"></span>
      <button class="btn peq" type="button" data-ver-base>De onde vêm os números</button></div>`;

  const desenharLista = () => {
    const vis = linhas.filter(({ e }) => est.descartados || e.situacao !== 'descartado');
    const box = el.querySelector('#iv-lista');
    if (!linhas.length) { box.innerHTML = '<div class="cartao apagado">Nenhum estudo ainda. Escolha acima o que vocês querem simular.</div>'; return; }
    if (!vis.length) { box.innerHTML = '<div class="cartao apagado">Só há estudos descartados.</div>'; return; }
    box.innerHTML = `<div class="tabela"><table><thead><tr><th>Estudo</th><th style="text-align:right">Quanto custa</th><th>Como fica</th></tr></thead><tbody>
      ${vis.map(({ e, s }) => { const rr = s.sim.resumo; const v = rr.veredito; return `<tr>
        <td><a href="#/investimentos/${e.id}"><b>${esc(e.titulo)}</b></a>${e.situacao !== 'estudo' ? ` ${seloSit(e.situacao)}` : ''}<br><small class="apagado">${esc(primeiro(e.atualizado_por_nome || e.criado_por_nome || ''))} · ${dataBR(e.atualizado_em)}</small></td>
        <td class="fn-num" style="text-align:right;white-space:nowrap">${custoCurto(rr)}</td>
        <td>${semValor(rr) ? '<span class="apagado">Falta o valor</span>' : `<span class="selo ${COR_VEREDITO[v.cor] || 'neutro'}">${esc(v.titulo)}</span>`}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  };
  desenharLista();

  el.addEventListener('click', async (ev) => {
    const m = ev.target.closest('[data-modelo]');
    if (m) { m.disabled = true; await criar(ctx, x, MODELOS[m.dataset.modelo], m.dataset.modelo); m.disabled = false; return; }
    if (ev.target.closest('#iv-desc')) { est.descartados = !est.descartados; ev.target.closest('#iv-desc').textContent = est.descartados ? 'Esconder os descartados' : `Mostrar os descartados (${nDesc})`; desenharLista(); return; }
    if (ev.target.closest('#iv-somar')) { janelaSomar(linhas.map(({ e }) => e)); return; }
    if (ev.target.closest('[data-ver-base]')) janelaBase(x, socia);
  });
  el.addEventListener('change', async (ev) => {
    if (ev.target.id === 'iv-func' && ev.target.value) {
      const fn = funcoes.find((y) => y.id === ev.target.value);
      ev.target.disabled = true;
      const it = I.itemDaFuncao(fn, { salarios: x.salarios, mes0: proximoMes(x.hoje) > '2027-01' ? proximoMes(x.hoje) : '2027-01', reajuste: REAJUSTE_PADRAO });
      await criar(ctx, x, { titulo: `Contratar: ${fn.nome}`, porque: [fn.faz, fn.porque].filter(Boolean).join(' '), itens: [{ ...it, id: uid() }], area: null }, it.tipo);
      ev.target.disabled = false;
    }
  });
}
// "R$ 6.607 por mês + R$ 5.000 de uma vez" (o que a pessoa precisa saber primeiro)
const custoCurto = (rr) => [rr.custoMes ? `${reais(rr.custoMes)} por mês` : '', rr.custoUnico ? `${reais(rr.custoUnico)} de uma vez` : ''].filter(Boolean).join(' + ') || '<span class="apagado">—</span>';

function janelaSomar(estudos) {
  const j = janela('Somar estudos', `<p>Marque os estudos para ver o peso de todos ao mesmo tempo (por exemplo: e se fizermos as duas coisas?).</p>
    <div class="mt" style="display:grid;gap:8px">${estudos.map((e) => `<label class="linha" style="gap:8px"><input type="checkbox" value="${e.id}"> ${esc(e.titulo)}</label>`).join('')}</div>
    <div class="linha mt"><button class="btn pri" type="button" id="iv-somar-ir" disabled>Ver juntos</button></div>`, { largura: 520 });
  const ir = j.corpo.querySelector('#iv-somar-ir');
  const marcados = () => [...j.corpo.querySelectorAll('input[type=checkbox]:checked')].map((c) => c.value);
  j.corpo.addEventListener('change', () => { const n = marcados().length; ir.disabled = n < 2; ir.textContent = n >= 2 ? `Ver os ${n} juntos` : 'Ver juntos'; });
  ir.addEventListener('click', () => { const ids = marcados(); j.fechar?.(); location.hash = `#/investimentos/juntos/${ids.join(',')}`; });
}

async function criar(ctx, x, modelo, tipo) {
  const inicio = proximoMes(x.hoje);
  const itens = (modelo.itens || []).map((it) => ({ ...it, id: it.id || uid(), inicio: it.inicio || inicio }));
  const dados = { porque: modelo.porque || '', horizonte: 36, inicio: I.inicioDosItens(itens, inicio), horas: null, base: {}, itens };
  const r = await sb.from('investimentos_estudos').insert({ titulo: modelo.titulo, tipo, dados, area: modelo.area || null }).select('id').single();
  if (r.error) {
    if (faltaScript(r.error)) { avisar('Falta rodar o script 104 no Supabase para guardar os estudos.', true); return; }
    avisar(explicarErro(r.error), true); return;
  }
  location.hash = `#/investimentos/${r.data.id}`;
}

// A base de todas as simulações (abre numa janela: quem quer conferir, confere; quem não quer, nem vê)
function cartaoHoje(x, socia) {
  const b = x.b;
  return `<div class="grade g3 fn-ind iv-hoje">
      <div class="cartao numero"><b>${reais(b.nivel)}</b><span>faturado nos últimos 12 meses (notas emitidas): ${reais(b.mediaMes)} por mês em média, com janeiro e fevereiro bem mais fracos</span></div>
      <div class="cartao numero"><b>${pctTxt(100 - b.pctImposto - b.pctEntrega, 1)}</b><span>de cada real faturado sobra depois do imposto (${pctTxt(b.pctImposto)}) e do custo de entrega: mentores parceiros, viagens e materiais (${pctTxt(b.pctEntrega)})</span></div>
      <div class="cartao numero"><b>${reais(b.custoEmpresa)}</b><span>de despesas da empresa por mês (média de 6 meses); as contas fixas são ${reais(b.fixoHoje)}</span></div>
      <div class="cartao numero"><b>${reais(b.ticket)}</b><span>de ticket médio por venda (últimos 12 meses, ${x.tk.nVendas} vendas)</span></div>
      ${socia ? `<div class="cartao numero"><b>${reais(b.proLabore)}</b><span>de pró-labore por mês (as três sócias), antes da distribuição</span></div>
      <div class="cartao numero"><b>${reais(b.reservaInicial)}</b><span>no fundo de reserva${b.reservaData ? ` (${dataBR(b.reservaData)})` : ''}${b.fixoHoje ? `: ${(b.reservaInicial / b.fixoHoje).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses de contas fixas` : ''}</span></div>` : ''}
    </div>`;
}
function janelaBase(x, socia) {
  const s = simularEstudo(x, { inicio: proximoMes(x.hoje), horizonte: 12, base: {}, itens: [] }, { socia });
  const j = janela('Os números de hoje, do Financeiro', `<p class="peq apagado">Toda simulação parte destes números. Eles vêm do Financeiro com as mesmas contas da DRE e se atualizam sozinhos.</p><div class="mt">${cartaoHoje(x, socia)}</div><div id="iv-base-j" class="mt"></div>`, { largura: 1000 });
  desenharBase(j.corpo.querySelector('#iv-base-j'), x, s, { socia });
  const det = j.corpo.querySelector('#iv-base-j details'); if (det) det.open = true;
}

// ---------- o estudo ----------
async function editor(ctx, el, x, id, socia) {
  const r = await lerEstudos([id]);
  if (r.falta) { el.innerHTML = AVISO_104; return; }
  if (r.erro) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(r.erro))}</div>`; return; }
  if (!r.lista.length) { el.innerHTML = '<div class="aviso erro">Estudo não encontrado. <a href="#/investimentos">Voltar aos estudos</a></div>'; return; }
  const e = normalizar(r.lista[0], x.hoje);
  let aprovacao = null;
  if (e.aprovacao_id) { const a = await sb.from('aprovacoes').select('id, situacao, titulo').eq('id', e.aprovacao_id).maybeSingle(); aprovacao = a.data || null; }

  el.innerHTML = `
    <div class="cab"><div style="flex:1;min-width:260px"><p class="peq"><a href="#/investimentos">‹ Estudos de investimentos</a></p>
      <label for="iv-tit" class="sr-only">Nome do estudo</label>
      <input id="iv-tit" class="iv-titulo" type="text" maxlength="160" value="${esc(e.titulo)}" placeholder="Nome do estudo (ex.: Contratar SDR)">
      <span class="salvo" id="iv-salvo"></span></div>
      <div class="acoes"><button class="btn pri" type="button" id="iv-aprov">${aprovacao ? 'Ver o pedido de aprovação' : 'Levar para aprovação'}</button>
        <details class="pp-mais"><summary class="btn">Mais</summary><div class="pp-menu cartao">
          <div class="campo" style="padding:6px 8px"><label for="iv-sit">Situação</label><select id="iv-sit" data-busca="nao">${Object.entries(SITUACOES).map(([k, [t]]) => `<option value="${k}"${k === e.situacao ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="campo" style="padding:6px 8px"><label for="iv-area">Área</label><select id="iv-area" data-busca="nao"><option value="">Nenhuma</option>${AREAS.map((a) => `<option${a === e.area ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
          <button type="button" id="iv-dup">Fazer uma cópia para comparar</button>
          <button type="button" id="iv-excel">Baixar em Excel</button>
          <button type="button" id="iv-apagar" style="color:var(--erro)">Apagar o estudo</button></div></details></div></div>
    ${aprovacao ? `<div class="aviso" style="margin-bottom:12px">Este estudo virou o pedido de aprovação <a href="#/aprovacoes/${aprovacao.id}"><b>${esc(aprovacao.titulo)}</b></a> (${esc({ aberta: 'esperando respostas', em_reuniao: 'na pauta da reunião', aprovada: 'aprovado', nao_aprovada: 'não aprovado', retirada: 'retirado', informada: 'para ciência' }[aprovacao.situacao] || aprovacao.situacao)}). Mudanças aqui não mudam o pedido.</div>` : ''}
    <div class="iv-duas">
      <div class="iv-form" id="iv-form"></div>
      <aside class="iv-lado" id="iv-resumo" aria-live="polite"></aside>
    </div>
    <details class="cartao mt iv-conta" id="iv-detalhes"><summary><b>Ver a conta completa</b> <span class="peq apagado">gráficos, mês a mês e de onde vem cada número</span></summary>
      <div id="iv-det" class="mt"></div></details>`;

  const salvo = el.querySelector('#iv-salvo');
  const salvar = autoSalvar({ indicador: salvo, salvar: async () => {
    const { error } = await sb.from('investimentos_estudos').update({ titulo: e.titulo || 'Estudo sem nome', situacao: e.situacao, area: e.area || null, dados: e.dados }).eq('id', e.id);
    if (error) throw error;
  } });
  const mudou = () => { salvar.mudou(); atualizar(); };

  // ---- o formulário ----
  const form = el.querySelector('#iv-form');
  const desenharForm = () => {
    const dd = e.dados;
    const custos = dd.itens.filter(I.ehCusto), retornos = dd.itens.filter(I.ehRetorno);
    const ajustada = (I.baseDoEstudo(x.b, dd.base).mudou || []).length > 0;
    // o que a pessoa tinha aberto continua aberto quando o formulário é redesenhado (ao incluir ou tirar um custo)
    const abertos = [...form.querySelectorAll('details[data-abre][open]')].map((d) => d.dataset.abre);
    form.innerHTML = `
      <div class="cartao"><h3>Quanto custa</h3>
        <div class="iv-itens">${custos.map((it) => cartaoItem(it, x)).join('') || '<p class="apagado mt">Escolha abaixo o tipo de custo.</p>'}</div>
        <details class="pp-mais mt" style="display:inline-block"${custos.length ? '' : ' open'}><summary class="btn peq">+ Acrescentar ${custos.length ? 'outro custo' : 'um custo'}</summary><div class="pp-menu cartao" style="left:0;right:auto">
          ${NOVO_CUSTO.map(([k, t]) => `<button type="button" data-novo="${k}">${t}</button>`).join('')}</div></details></div>

      <details class="cartao mt iv-sec" id="iv-ret" data-abre="ret"${retornos.length ? ' open' : ''}><summary><h3>O que ele traz de volta</h3> <span class="peq apagado">(opcional) vendas novas ou um gasto que acaba</span></summary>
        <p class="peq apagado mt">Com isso a plataforma diz em quanto tempo o investimento se paga. Sem isso, ela diz quanto precisaria vender para empatar.</p>
        <div class="iv-itens">${retornos.map((it) => cartaoItem(it, x)).join('')}</div>
        <div class="linha mt" style="gap:6px">${NOVO_RETORNO.map(([k, t]) => `<button class="btn peq" type="button" data-novo="${k}">${t}</button>`).join('')}</div>
        <div class="campo mt" style="max-width:360px"><label for="iv-horas">Horas por mês que ficam livres para as sócias</label>
          <input id="iv-horas" type="number" min="0" step="1" inputmode="numeric" value="${dd.horas == null ? '' : esc(dd.horas)}" placeholder="Ex.: 40"></div></details>

      <details class="cartao mt iv-sec" data-abre="porque"><summary><h3>Por que fazer</h3> <span class="peq apagado">(opcional) vai junto no pedido de aprovação</span></summary>
        <label for="iv-porque" class="sr-only">Por que fazer</label>
        <textarea id="iv-porque" class="mt" rows="3" maxlength="3000" placeholder="Ex.: contratar uma SDR para ligar para as cooperativas e marcar reuniões, liberando as sócias para as propostas.">${esc(dd.porque || '')}</textarea></details>

      <details class="cartao mt iv-sec" id="iv-ajustes" data-abre="ajustes"${ajustada ? ' open' : ''}><summary><h3>Ajustar a previsão</h3> <span class="peq apagado">(opcional) a conta já usa os números do Financeiro</span></summary>
        <fieldset class="iv-jeito"><legend class="rotulo">Quanto a Mentorei vai faturar sem o investimento</legend>
          ${[['ritmo', 'No ritmo de hoje', 'o faturado nos últimos 12 meses, do jeito que costuma cair em cada mês'],
            ['crescimento', 'Crescendo por ano', 'o ritmo de hoje com um crescimento que vocês escolhem'],
            ['contratado', 'Só o que já está contratado', 'o jeito mais cauteloso']].map(([k, t, f]) => `
            <label class="iv-op"><input type="radio" name="iv-jeito" value="${k}"${(dd.base.jeito || 'ritmo') === k ? ' checked' : ''}><span><b>${t}</b><br><small class="apagado">${f}</small></span></label>`).join('')}
          <div class="campo" id="iv-cresc-box" style="max-width:220px;margin:4px 0 0 28px"${(dd.base.jeito || 'ritmo') === 'crescimento' ? '' : ' hidden'}><label for="iv-cresc">Crescimento por ano (%)</label>
            <input id="iv-cresc" type="number" step="0.5" value="${dd.base.crescimento == null ? 10 : esc(dd.base.crescimento)}"><small>2026 cresceu ${pctTxt(crescimentoDoAno(x), 1)} sobre 2025 até aqui.</small></div>
        </fieldset>
        <p class="rotulo mt">Trocar algum número só neste estudo</p>
        <div class="grade g3" style="gap:12px">${camposBase(x, dd, socia)}</div>
        ${ajustada ? '<button class="btn peq mt" type="button" id="iv-volta-base">Voltar aos números do Financeiro</button>' : ''}</details>`;
    for (const k of abertos) { const d = form.querySelector(`details[data-abre="${k}"]`); if (d) d.open = true; }
  };

  // ---- resultados ----
  let ultimo = null;
  const detalhes = el.querySelector('#iv-detalhes');
  const atualizar = () => {
    ultimo = simularEstudo(x, e.dados, { socia });
    desenharResumo(el.querySelector('#iv-resumo'), ultimo, { socia, e, x });
    if (detalhes.open) desenharDetalhes(el.querySelector('#iv-det'), ultimo, { socia, e, x });
    for (const it of e.dados.itens) { const alvo = form.querySelector(`[data-total="${it.id}"]`); if (alvo) alvo.innerHTML = totalDoItem(it, ultimo); }
  };
  detalhes.addEventListener('toggle', () => { if (detalhes.open) desenharDetalhes(el.querySelector('#iv-det'), ultimo, { socia, e, x }); });
  desenharForm();
  atualizar();

  // ---- leitura dos campos ----
  const valorCampo = (inp) => (inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? (inp.value === '' ? null : Number(inp.value)) : inp.value);
  form.addEventListener('input', (ev) => {
    const t = ev.target;
    const card = t.closest('[data-item]');
    if (card && t.dataset.k) {
      const it = e.dados.itens.find((y) => y.id === card.dataset.item);
      if (!it || t.dataset.k === 'prazo') return;
      it[t.dataset.k] = valorCampo(t);
      if (it.tipo === 'clt') { const det = card.querySelector('[data-clt]'); if (det) det.innerHTML = detalheClt(it); }
      mudou(); return;
    }
    if (t.id === 'iv-porque') { e.dados.porque = t.value; salvar.mudou(); return; }
    if (t.id === 'iv-horas') { e.dados.horas = t.value === '' ? null : Number(t.value); mudou(); return; }
    if (t.id === 'iv-cresc') { e.dados.base.crescimento = t.value === '' ? null : Number(t.value); mudou(); return; }
    if (t.dataset.base) { e.dados.base[t.dataset.base] = t.value === '' ? null : Number(t.value); mudou(); }
  });
  form.addEventListener('change', (ev) => {
    const t = ev.target;
    const card = t.closest('[data-item]');
    if (card && t.dataset.k === 'prazo') {
      const it = e.dados.itens.find((y) => y.id === card.dataset.item);
      const qt = card.querySelector('[data-k="meses"], [data-k="anos"]');
      if (t.value === 'sempre') { if (it.tipo === 'anual') it.anos = null; else it.meses = null; if (qt) { qt.value = ''; qt.disabled = true; } }
      else if (qt) { qt.disabled = false; qt.focus(); if (!qt.value) { qt.value = it.tipo === 'anual' ? 1 : 12; it[qt.dataset.k] = Number(qt.value); } }
      mudou(); return;
    }
    if (t.name === 'iv-jeito') { e.dados.base.jeito = t.value; form.querySelector('#iv-cresc-box').hidden = t.value !== 'crescimento'; mudou(); }
  });
  form.addEventListener('click', (ev) => {
    const n = ev.target.closest('[data-novo]');
    if (n) {
      const it = novoItem(n.dataset.novo, I.inicioDosItens(e.dados.itens, proximoMes(x.hoje)));
      e.dados.itens.push(it); desenharForm(); mudou();
      const campo1 = form.querySelector(`[data-item="${it.id}"] input[data-k="valor"], [data-item="${it.id}"] input[data-k="salario"]`);
      if (campo1) campo1.focus();
      return;
    }
    const tirar = ev.target.closest('[data-tirar]');
    if (tirar) { const i = e.dados.itens.findIndex((y) => y.id === tirar.dataset.tirar); if (i >= 0) { e.dados.itens.splice(i, 1); desenharForm(); mudou(); } return; }
    if (ev.target.closest('#iv-volta-base')) { e.dados.base = {}; desenharForm(); mudou(); }
  });
  // no resumo: começar depois (todos os itens andam juntos), o período e o atalho para a conta completa
  const resumo = el.querySelector('#iv-resumo');
  resumo.addEventListener('click', (ev) => {
    const b2 = ev.target.closest('[data-adiar]');
    if (b2) {
      const k = Number(b2.dataset.adiar);
      for (const it of e.dados.itens) if (it.inicio) it.inicio = I.somarMeses(it.inicio, k);
      desenharForm(); mudou();
      avisar(`Pronto: tudo começa ${k} ${k === 1 ? 'mês' : 'meses'} depois.`);
      return;
    }
    if (ev.target.closest('[data-abrir-conta]')) { detalhes.open = true; detalhes.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  resumo.addEventListener('change', (ev) => { if (ev.target.id === 'iv-horizonte') { e.dados.horizonte = Number(ev.target.value); mudou(); } });

  // ---- cabeçalho ----
  el.querySelector('#iv-tit').addEventListener('input', (ev) => { e.titulo = ev.target.value; salvar.mudou(); });
  el.querySelector('#iv-sit').addEventListener('change', (ev) => { e.situacao = ev.target.value; salvar.mudou(); });
  el.querySelector('#iv-area').addEventListener('change', (ev) => { e.area = ev.target.value || null; salvar.mudou(); });
  el.querySelector('#iv-excel').addEventListener('click', () => baixarExcel([e], ultimo, { socia, x }));
  el.querySelector('#iv-dup').addEventListener('click', async (ev) => {
    ev.currentTarget.disabled = true;
    await salvar.agora();
    const novo = { titulo: `${e.titulo} (cópia)`, tipo: e.tipo, area: e.area, dados: { ...JSON.parse(JSON.stringify(e.dados)), itens: e.dados.itens.map((it) => ({ ...it, id: uid() })) } };
    const rr = await sb.from('investimentos_estudos').insert(novo).select('id').single();
    if (rr.error) { avisar(explicarErro(rr.error), true); ev.currentTarget.disabled = false; return; }
    avisar('Cópia criada: mude o que quiser para comparar.');
    location.hash = `#/investimentos/${rr.data.id}`;
  });
  el.querySelector('#iv-apagar').addEventListener('click', async () => {
    if (!confirm(`Apagar o estudo "${e.titulo}"? Ele some da lista para todas as pessoas.`)) return;
    salvar.parar();
    const { error } = await sb.from('investimentos_estudos').delete().eq('id', e.id);
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Estudo apagado.');
    location.hash = '#/investimentos';
  });
  el.querySelector('#iv-aprov').addEventListener('click', async () => {
    if (aprovacao) { location.hash = `#/aprovacoes/${aprovacao.id}`; return; }
    if (!e.dados.itens.some(I.ehCusto)) { avisar('Coloque pelo menos um custo antes de levar para aprovação.', true); return; }
    await salvar.agora();
    const rascunho = textoParaAprovacao(e, ultimo, x);
    try { sessionStorage.setItem('mentorei.aprovacaoRascunho', JSON.stringify(rascunho)); } catch (_) { /* sem armazenamento */ }
    location.hash = '#/aprovacoes/nova';
  });
  return { sair: () => { salvar.agora(); salvar.parar(); } };
}

// Quantas vendas pagam o investimento inteiro no período, em palavras (menos de uma, algumas no período ou tantas por ano)
function vendasTexto(r, anos, ticket, negrito = true) {
  if (r.vendasNoPeriodo == null || !ticket) return '';
  const b = (t) => (negrito ? `<b>${t}</b>` : t);
  const n = (v) => String(v).replace('.', ',');
  if (r.vendasNoPeriodo < 1) return `${b(`menos de uma venda em ${anos}`)} (${pctTxt(Math.round(r.vendasNoPeriodo * 100), 0)} de uma venda média de ${reais(ticket)})`;
  if (r.vendasPorAno < 1) return `cerca de ${b(`${n(r.vendasNoPeriodo)} vendas em ${anos}`)} com o ticket médio de ${reais(ticket)}`;
  return `cerca de ${b(`${n(r.vendasPorAno)} ${r.vendasPorAno === 1 ? 'venda' : 'vendas'} por ano`)} com o ticket médio de ${reais(ticket)}`;
}

const crescimentoDoAno = (x) => {
  const hoje = x.hoje, ano = Number(hoje.slice(0, 4));
  const hist = D.historicoAnual(x.nf.itens, { hoje, cnpj: 'todos' });
  const h = hist.find((y) => y.ano === ano);
  return h ? (h.crescMesmoPeriodo ?? h.cresc ?? 0) : 0;
};

function novoItem(tipo, inicio) {
  const base = { id: uid(), tipo, inicio };
  switch (tipo) {
    case 'clt': return { ...base, nome: 'Nova pessoa (CLT)', salario: null, beneficios: null, multa: true, entrada: null, reajuste: REAJUSTE_PADRAO };
    case 'pj': return { ...base, nome: 'Pessoa ou empresa (PJ)', valor: null, entrada: null, reajuste: REAJUSTE_PADRAO };
    case 'mensal': return { ...base, nome: 'Conta por mês', valor: null, entrada: null, reajuste: 0 };
    case 'anual': return { ...base, nome: 'Conta por ano', valor: null, anos: null, reajuste: 0 };
    case 'unico': return { ...base, nome: 'Pagamento', valor: null, parcelas: 1 };
    case 'receita': return { ...base, nome: 'Vendas novas', valor: null, rampa: 3, comissao: 0, reajuste: 0 };
    case 'venda': return { ...base, nome: 'Uma venda', valor: null, parcelas: 1, comissao: 0 };
    case 'economia': return { ...base, nome: 'Conta que deixa de existir', valor: null, reajuste: 0 };
    default: return base;
  }
}

// ---- um cartão por custo ou retorno: na frente só o essencial; o resto em "Mais opções" ----
const campo = (it, k, rotulo, { tipo = 'number', passo = '0.01', ajuda = '', min = '0', placeholder = '' } = {}) => `<div class="campo"><label for="f-${it.id}-${k}">${rotulo}</label>
  <input id="f-${it.id}-${k}" data-k="${k}" type="${tipo}"${tipo === 'number' ? ` step="${passo}" min="${min}" inputmode="decimal"` : ''} value="${it[k] == null ? '' : esc(it[k])}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}>${ajuda ? `<small>${ajuda}</small>` : ''}</div>`;
function prazoHtml(it, rotuloQt = 'meses') {
  const k = it.tipo === 'anual' ? 'anos' : 'meses';
  const tem = Number(it[k]) > 0;
  return `<div class="campo"><label for="f-${it.id}-prazo">Por quanto tempo</label>
    <div class="linha" style="gap:6px;flex-wrap:nowrap"><select id="f-${it.id}-prazo" data-k="prazo" data-busca="nao" style="width:auto"><option value="sempre"${tem ? '' : ' selected'}>Sem prazo</option><option value="prazo"${tem ? ' selected' : ''}>Por um tempo</option></select>
    <input data-k="${k}" type="number" min="1" step="1" inputmode="numeric" aria-label="Quantos ${rotuloQt}" style="max-width:90px" value="${tem ? esc(it[k]) : ''}"${tem ? '' : ' disabled'}><span class="peq">${rotuloQt}</span></div></div>`;
}
function cartaoItem(it, x) {
  const t = I.TIPOS_CUSTO[it.tipo] || I.TIPOS_RETORNO[it.tipo] || { nome: it.tipo, icone: '•' };
  const ret = I.ehRetorno(it);
  const quando = (rot) => `<div class="campo"><label for="f-${it.id}-inicio">${rot}</label><input id="f-${it.id}-inicio" data-k="inicio" type="month" value="${esc(it.inicio || '')}"></div>`;
  const reaj = campo(it, 'reajuste', 'Reajuste por ano (%)', { passo: '0.1', ajuda: it.tipo === 'clt' || it.tipo === 'pj' ? 'Já vem com a inflação esperada para 2027' : 'Zero = o mesmo valor sempre' });
  const mais = (conteudo) => `<details class="iv-mais mt" data-abre="mais-${it.id}"><summary class="peq">Mais opções</summary><div class="grade g3 mt" style="gap:12px">${conteudo}</div></details>`;
  // os campos antigos de benefícios (estudos feitos antes de juntar tudo num campo só) continuam aparecendo se tiverem valor
  const antigos = ['vr', 'vt', 'saude', 'outros'].filter((k) => Number(it[k]));
  let frente = '', resto = '';
  switch (it.tipo) {
    case 'clt':
      frente = `${campo(it, 'salario', 'Salário bruto por mês (R$)')}${campo(it, 'beneficios', 'Benefícios por mês (R$)', { ajuda: 'O que a empresa paga: vale-refeição, plano de saúde…' })}${quando('Começa em')}`;
      resto = mais(`${campo(it, 'entrada', 'Gastos de entrada, uma vez (R$)', { ajuda: 'Computador, recrutamento, acessos' })}${prazoHtml(it)}${reaj}
        ${antigos.map((k) => campo(it, k, { vr: 'Vale-refeição (R$)', vt: 'Vale-transporte: passagens por mês (R$)', saude: 'Plano de saúde (R$)', outros: 'Outros benefícios (R$)' }[k])).join('')}
        <label class="linha" style="gap:8px;grid-column:1/-1"><input type="checkbox" data-k="multa"${it.multa !== false ? ' checked' : ''}> Guardar todo mês para a multa do FGTS se um dia a pessoa sair</label>
        <div style="grid-column:1/-1"><p class="rotulo">A conta de um mês</p><div data-clt>${detalheClt(it)}</div></div>`);
      break;
    case 'pj': case 'mensal':
      frente = `${campo(it, 'valor', it.tipo === 'pj' ? 'Valor da nota por mês (R$)' : 'Valor por mês (R$)')}${quando('Começa em')}`;
      resto = mais(`${campo(it, 'entrada', 'Gasto de começo, uma vez (R$)', { ajuda: it.tipo === 'pj' ? 'Ex.: computador, implantação' : 'Ex.: implantação, configuração' })}${prazoHtml(it)}${reaj}`);
      break;
    case 'anual':
      frente = `${campo(it, 'valor', 'Valor por ano (R$)')}${quando('Começa em')}`;
      resto = mais(`${prazoHtml(it, 'anos')}${reaj}`);
      break;
    case 'unico':
      frente = `${campo(it, 'valor', 'Valor total (R$)')}${campo(it, 'parcelas', 'Em quantas vezes', { passo: '1', min: '1', ajuda: '1 = à vista' })}${quando(Number(it.parcelas) > 1 ? 'Primeira parcela em' : 'Mês do pagamento')}`;
      break;
    case 'receita':
      frente = `${campo(it, 'valor', 'Vendas novas por mês (R$)', { ajuda: 'Quando estiver rodando' })}${quando('Começa em')}`;
      resto = mais(`${campo(it, 'rampa', 'Em quantos meses chega nesse valor', { passo: '1', ajuda: 'Começa devagar e cresce (0 = já no 1º mês)' })}${prazoHtml(it)}${campo(it, 'comissao', 'Comissão (%)', { passo: '0.5' })}${reaj}${custoDaVenda(it, x)}`);
      break;
    case 'venda':
      frente = `${campo(it, 'valor', 'Valor da venda (R$)')}${quando('Mês da venda')}`;
      resto = mais(`${campo(it, 'parcelas', 'Em quantas vezes o cliente paga', { passo: '1', min: '1' })}${campo(it, 'comissao', 'Comissão (%)', { passo: '0.5' })}${custoDaVenda(it, x)}`);
      break;
    case 'economia':
      frente = `${campo(it, 'valor', 'Quanto deixa de gastar por mês (R$)')}${quando('A partir de')}`;
      resto = mais(`${prazoHtml(it)}${reaj}`);
      break;
    default:
  }
  return `<div class="iv-item${ret ? ' ret' : ''}" data-item="${it.id}">
    <div class="linha" style="gap:8px;flex-wrap:nowrap"><span class="iv-ic" aria-hidden="true">${t.icone}</span>
      <label for="f-${it.id}-nome" class="sr-only">Nome</label><input id="f-${it.id}-nome" data-k="nome" type="text" maxlength="120" value="${esc(it.nome || '')}" placeholder="${esc(t.nome)}" class="iv-nome">
      <button class="btn peq" type="button" data-tirar="${it.id}" aria-label="Tirar ${esc(it.nome || t.nome)}">✕</button></div>
    ${it.origem ? `<p class="peq apagado" style="margin-top:4px">${esc(it.origem)}: salário de referência do planejamento, troque pelo real</p>` : ''}
    <div class="grade g3 mt" style="gap:12px">${frente}</div>
    <p class="peq iv-total" data-total="${it.id}"></p>
    ${resto}</div>`;
}
function custoDaVenda(it, x) {
  return `${campo(it, 'imposto', 'Imposto sobre essa venda (%)', { passo: '0.01', placeholder: String(x.b.pctImpostoNovo), ajuda: `Vazio = ${pctTxt(x.b.pctImpostoNovo, 1)}, a faixa do Simples em que a Mentorei está` })}
    ${campo(it, 'entrega', 'Custo para entregar (%)', { passo: '0.01', placeholder: String(x.b.pctEntrega), ajuda: `Vazio = ${pctTxt(x.b.pctEntrega)}, o que as vendas de hoje gastam com mentores, viagens e materiais` })}`;
}
function detalheClt(it) {
  const c = I.custoClt({ salario: it.salario, beneficios: it.beneficios, vr: it.vr, vt: it.vt, saude: it.saude, outros: it.outros, multa: it.multa !== false, inssPct: it.inss });
  if (!c.salario) return '<p class="peq apagado">Coloque o salário para ver a conta.</p>';
  const l = (t, v, a = '') => `<tr><td>${t}${a ? `<br><small class="apagado">${a}</small>` : ''}</td><td class="fn-num" style="text-align:right">${centavos(v)}</td></tr>`;
  return `<div class="tabela"><table><tbody>
    ${l('Salário bruto', c.salario)}
    ${l('13º salário guardado no mês', c.decimo, '1/12 do salário')}
    ${l('Férias + 1/3 guardados no mês', c.ferias, '1/12 do salário + o terço')}
    ${l('FGTS', c.fgts, '8% do salário, do 13º e das férias')}
    ${c.multa ? l('Reserva para a multa do FGTS', c.multa, '40% do FGTS, se a pessoa sair sem justa causa') : ''}
    ${c.vr ? l('Vale-refeição ou alimentação', c.vr) : ''}${c.vt || Number(it.vt) ? l('Vale-transporte (parte da empresa)', c.vt, `o que passa de 6% do salário (${centavos(c.salario * 0.06)})`) : ''}
    ${c.saude ? l('Plano de saúde', c.saude) : ''}${c.outros ? l('Benefícios', c.outros) : ''}
    <tr class="fn-forte"><td>Custo da pessoa por mês</td><td class="fn-num" style="text-align:right">${centavos(c.total)}</td></tr>
  </tbody></table></div>
  <p class="peq apagado mt">No Simples Nacional (Anexo III, o da Mentorei) o INSS da empresa já está dentro do imposto do mês: não há 20% por fora. O 13º e as férias são pagos de uma vez, mas aqui entram aos pouquinhos, todo mês, para não ter surpresa.</p>`;
}
// A linha embaixo de cada custo: o que ele pesa de verdade (na CLT, o custo da pessoa com tudo)
function totalDoItem(it, s) {
  const ls = s.sim.linhas;
  if (!ls.some((l) => (l.porItem[it.id] || 0) !== 0)) return '';
  const ctx = { pctImpostoNovo: s.base.pctImpostoNovo, pctEntrega: s.base.pctEntrega };
  const tot = F.soma(ls, (l) => l.porItem[it.id] || 0);
  const per = periodoTxt({ meses: ls.length });
  if (it.tipo === 'clt') {
    const c = I.custoClt({ salario: it.salario, beneficios: it.beneficios, vr: it.vr, vt: it.vt, saude: it.saude, outros: it.outros, multa: it.multa !== false });
    return `Custo real para a Mentorei: <b>${reais(c.total)} por mês</b>${c.fator ? ` (${Number(c.fator).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vez${c.fator >= 2 ? 'es' : ''} o salário, com 13º, férias e FGTS)` : ''}`;
  }
  if (it.tipo === 'receita') return `Volta <b>${reais(I.valorDoItem({ ...it, rampa: 0 }, it.inicio, ctx).liquido)} por mês</b> já sem imposto e custo de entrega`;
  if (it.tipo === 'venda') return `Volta <b>${reais(tot)}</b> já sem imposto e custo de entrega`;
  if (it.tipo === 'economia') return `Economiza <b>${reais(tot)}</b> em ${per}`;
  if (it.tipo === 'unico') return Number(it.parcelas) > 1 ? `${it.parcelas} parcelas de <b>${reais(I.parcelaDe(it.valor, it.parcelas, 0))}</b>` : '';
  return `Custa <b>${reais(tot)}</b> em ${per}${Number(it.reajuste) ? ', com o reajuste' : ''}`;
}
function camposBase(x, dd, socia) {
  const b = x.b, a = dd.base || {};
  const c = (k, rot, padrao, { passo = '0.01' } = {}) => `<div class="campo"><label for="b-${k}">${rot}</label><input id="b-${k}" data-base="${k}" type="number" step="${passo}" value="${a[k] == null ? '' : esc(a[k])}" placeholder="${esc(String(padrao))}"><small>Do Financeiro: <b>${k.startsWith('pct') ? pctTxt(padrao) : reais(padrao)}</b></small></div>`;
  return [
    c('nivel', 'Faturamento de 12 meses (R$)', b.nivel, { passo: '1000' }),
    c('pctImposto', 'Imposto sobre o faturamento (%)', b.pctImposto),
    c('pctImpostoNovo', 'Imposto sobre venda nova (%)', b.pctImpostoNovo),
    c('pctEntrega', 'Custo de entrega (%)', b.pctEntrega),
    c('custoEmpresa', 'Despesas da empresa por mês (R$)', b.custoEmpresa, { passo: '100' }),
    c('ticket', 'Ticket médio por venda (R$)', b.ticket, { passo: '1000' }),
    socia ? c('reservaInicial', 'Fundo de reserva hoje (R$)', b.reservaInicial, { passo: '1000' }) : '',
    socia ? `<div class="campo"><label for="b-colchaoMeses">Colchão de segurança (meses)</label><input id="b-colchaoMeses" data-base="colchaoMeses" type="number" step="1" min="0" value="${a.colchaoMeses == null ? '' : esc(a.colchaoMeses)}" placeholder="3"><small>Padrão: <b>3 meses</b> de contas fixas</small></div>` : '',
  ].join('');
}

// ---------- a resposta, ao lado: curta, com o que decide ----------
function desenharResumo(box, s, { socia, e, x, fixo = false }) {
  const r = s.sim.resumo, b = s.base;
  const v = r.veredito;
  const anos = periodoTxt(r);
  if (semValor(r)) {
    box.innerHTML = '<div class="cartao iv-vered neutro"><h3>Coloque o valor</h3><p class="mt">Assim que entrar o primeiro valor, aparece aqui se cabe nas contas, quanto pesa e em quanto tempo se paga.</p></div>';
    return;
  }
  const n = (valor, rotulo) => `<div class="iv-n"><b>${valor}</b><span>${rotulo}</span></div>`;
  // a frase do "se paga?": com retorno, em quanto tempo; sem retorno, quanto precisaria vender
  let paga = '';
  if (r.temRetorno) {
    paga = r.payback
      ? (r.payback.desdeOComeco ? '<b>Se paga desde o começo.</b>' : `<b>Se paga em ${r.payback.meses} meses</b> (${esc(I.mesTexto(r.payback.mes, true))}).`)
      : `<b>Não se paga em ${anos}</b>: volta ${reais(r.retornoTotal)} para ${reais(r.custoTotal)} de custo.`;
  } else if (r.vendaParaEmpatarMes || r.vendaParaEmpatarTotal) {
    const vt = vendasTexto(r, anos, b.ticket);
    paga = r.vendaParaEmpatarMes
      ? `Para se pagar, precisa trazer <b>${reais(r.vendaParaEmpatarMes)} por mês</b> em vendas novas${vt ? `: ${vt}` : ''}.`
      : `Para se pagar, precisa trazer <b>${reais(r.vendaParaEmpatarTotal)}</b> em vendas novas em ${anos}${vt ? `: ${vt}` : ''}.`;
  }
  const seletor = fixo ? esc(anos) : `<select id="iv-horizonte" data-busca="nao" aria-label="Por quanto tempo simular" class="iv-sel-peq">${HORIZONTES.map(([k, t]) => `<option value="${k}"${k === r.meses ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  box.innerHTML = `
    <div class="cartao iv-vered ${COR_VEREDITO[v.cor] || 'neutro'}"><span class="selo ${COR_VEREDITO[v.cor] || 'neutro'}">${v.cor === 'ok' ? '✓' : v.cor === 'ruim' ? '✕' : '!'} ${esc(v.titulo)}</span>
      <p class="mt">${esc(v.texto)}</p>
      ${s.melhor ? `<p class="mt iv-dica">💡 Começando em <b>${esc(I.mesTexto(s.melhor.inicio, true))}</b> (${s.melhor.meses} ${s.melhor.meses === 1 ? 'mês' : 'meses'} depois), fica <b>“${esc(s.melhor.titulo)}”</b>. <button class="btn peq" type="button" data-adiar="${s.melhor.meses}">Começar em ${esc(I.mesTexto(s.melhor.inicio))}</button></p>` : ''}</div>
    <div class="cartao mt">
      <div class="iv-ns">
        ${r.custoMes ? n(reais(r.custoMes), 'por mês') : ''}
        ${r.custoUnico ? n(reais(r.custoUnico), 'de uma vez') : ''}
        ${n(reais(r.custoAno1), 'no 1º ano')}
      </div>
      ${paga ? `<p class="mt">${paga}</p>` : ''}
      ${socia && r.partes ? (r.partes.every((p) => Math.abs(p.porMes) < 1)
        ? '<p class="mt">A parte de cada sócia não muda: o custo sai do fundo de reserva.</p>'
        : `<p class="mt">Para cada sócia, em média por mês: ${r.partes.map((p) => `${esc(primeiro(p.nome))} <b style="white-space:nowrap">${sinal(p.porMes)}</b>`).join(' · ')}.</p>`) : ''}
      <p class="peq apagado mt iv-confia">✓ Simulação de ${seletor} a partir de ${esc(I.mesTexto(r.inicio, true))}, com os números reais do Financeiro (faturamento, impostos, custos${socia ? ' e fundo de reserva' : ''}). <button class="iv-link" type="button" data-abrir-conta>Ver a conta completa</button></p></div>`;
}

// ---------- a conta completa (fechada até alguém abrir) ----------
function desenharDetalhes(box, s, { socia, e, x }) {
  const r = s.sim.resumo, b = s.base;
  const anos = periodoTxt(r);
  if (semValor(r)) { box.innerHTML = '<p class="apagado">Coloque um valor para ver a conta.</p>'; desenharBase(box.appendChild(document.createElement('div')), x, s, { socia }); return; }
  const n = (valor, rotulo, cor = '') => `<div class="iv-n"><b${cor ? ` style="color:${cor}"` : ''}>${valor}</b><span>${rotulo}</span></div>`;
  const horas = Number(e.dados.horas) > 0 ? Number(e.dados.horas) : 0;
  box.innerHTML = `
    <div class="iv-ns iv-ns4">
      ${n(reais(r.custoTotal), `custo em ${anos}`)}
      ${r.temRetorno ? n(reais(r.retornoTotal), `volta em ${anos} (sem imposto e entrega)`) : ''}
      ${r.temRetorno ? n(sinal(r.resultado), `resultado em ${anos}`, r.resultado >= 0 ? 'var(--ok)' : 'var(--erro)') : ''}
      ${n(`${reais(r.sobraMesSem)} → ${reais(r.sobraMesCom)}`, `sobra da Mentorei por mês, sem → com${socia ? ' (antes do pró-labore)' : ''}`)}
      ${r.equilibrioSem ? n(`${reais(r.equilibrioSem)}${r.custoMes ? ` → ${reais(r.equilibrioCom)}` : ''}`, `faturamento mínimo por mês para pagar ${socia ? 'as contas e o pró-labore' : 'as contas da empresa'}`) : ''}
      ${socia && r.menorReservaCom.mes ? n(reais(r.menorReservaCom.v), `menor valor do fundo de reserva (${esc(I.mesTexto(r.menorReservaCom.mes))}); sem o investimento, ${reais(r.menorReservaSem.v)}`) : ''}
      ${r.temRetorno && r.payback && !r.payback.desdeOComeco ? n(reais(-r.menorAcumulado), `o máximo que fica no vermelho antes de se pagar (${esc(I.mesTexto(r.mesMenorAcumulado))})`) : ''}
      ${horas ? n(reais(horas * b.horaSocia), `por mês: o valor das ${horas} horas livres das sócias (não entra no caixa)`) : ''}
    </div>
    <p class="peq apagado mt">Sobra = faturamento − imposto − custo de entrega − despesas da empresa. De cada real de venda nova sobram ${pctTxt(r.sobraDeCadaReal, 1)} depois do Simples (${pctTxt(b.pctImpostoNovo, 1)}) e da entrega (${pctTxt(b.pctEntrega)}).${socia ? ' Nos meses bons, 10% do que sobra depois do pró-labore vai para o fundo de reserva e o resto é distribuído; nos meses no vermelho, o fundo cobre.' : ''}</p>
    <div id="iv-graficos" class="mt"></div>
    <div id="iv-tabela" class="mt"></div>
    <div id="iv-base" class="mt"></div>`;
  desenharGraficos(box.querySelector('#iv-graficos'), s, { socia });
  desenharTabela(box.querySelector('#iv-tabela'), s, { socia });
  desenharBase(box.querySelector('#iv-base'), x, s, { socia });
}

// ---------- gráficos ----------
function desenharGraficos(box, s, { socia }) {
  const r = s.sim.resumo, ls = s.sim.linhas;
  if (!r.temCusto && !r.temRetorno) { box.innerHTML = ''; return; }
  const meses = ls.map((l) => l.mes);
  box.innerHTML = `<div class="grade g2">
    <div class="cartao"><h3>${socia ? 'Fundo de reserva da Mentorei' : 'Sobra da Mentorei por mês'}</h3>
      <p class="peq apagado">${socia ? 'Mês a mês, sem e com o investimento. A linha tracejada é o colchão de segurança.' : 'Mês a mês, sem e com o investimento.'}</p>
      <div class="iv-graf" id="iv-g1"></div></div>
    <div class="cartao"><h3>${r.temRetorno ? 'O investimento se paga?' : 'Quanto o investimento já custou'}</h3>
      <p class="peq apagado">${r.temRetorno ? 'O que volta menos o que custa, somado mês a mês. Quando passa do zero, se pagou.' : 'O custo somado mês a mês.'}</p>
      <div class="iv-graf" id="iv-g2"></div></div></div>`;
  if (socia) {
    grafico(box.querySelector('#iv-g1'), { meses, series: [{ nome: 'Sem o investimento', rotulo: 'sem', cor: COR_SEM, valores: ls.map((l) => l.reservaSem) }, { nome: 'Com o investimento', rotulo: 'com', cor: COR_COM, valores: ls.map((l) => l.reservaCom) }],
      ref: { nome: 'Colchão', valores: ls.map((l) => l.colchao) } });
  } else {
    grafico(box.querySelector('#iv-g1'), { meses, series: [{ nome: 'Sem o investimento', rotulo: 'sem', cor: COR_SEM, valores: ls.map((l) => l.sobraSem) }, { nome: 'Com o investimento', rotulo: 'com', cor: COR_COM, valores: ls.map((l) => l.sobraCom) }] });
  }
  grafico(box.querySelector('#iv-g2'), { meses, series: [{ nome: r.temRetorno ? 'Acumulado do investimento' : 'Custo acumulado', rotulo: r.temRetorno ? 'acumulado' : 'custo', cor: COR_COM, valores: ls.map((l) => (r.temRetorno ? l.acumulado : -l.acumulado)) }] });
}

// Gráfico de linhas: 2 px, pontinho no fim com anel, legenda (2+ séries), nome e valor no fim de cada linha, grade clara,
// linha tracejada de referência e uma linha fina que acompanha o mouse (ou as setas do teclado) com os valores de todas as séries.
function grafico(box, { meses, series, ref = null }) {
  const L = 680, A = 250, esq = 80, dir = 104, topo = 14, base = 30;
  const todos = [...series.flatMap((x) => x.valores), ...(ref ? ref.valores : []), 0];
  let min = Math.min(...todos), max = Math.max(...todos);
  if (max === min) max = min + 1;
  const passo = passoBonito((max - min) / 4);
  min = Math.floor(min / passo) * passo; max = Math.ceil(max / passo) * passo;
  const W = L - esq - dir, H = A - topo - base;
  const px = (i) => esq + (meses.length > 1 ? (i / (meses.length - 1)) * W : W / 2);
  const py = (v) => topo + H - ((v - min) / (max - min)) * H;
  const ticks = []; for (let v = min; v <= max + passo / 2; v += passo) ticks.push(v);
  const curto = (v) => { const a = Math.abs(v); const s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}R$ ${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : a >= 1000 ? `${s}R$ ${Math.round(a / 1000)} mil` : `${s}R$ ${Math.round(a)}`; };
  const marcaX = meses.map((m, i) => ({ m, i })).filter(({ m, i }) => (meses.length <= 12 ? i % 2 === 0 : meses.length <= 36 ? /-(01|07)$/.test(m) : m.endsWith('-01')) || (i === 0 && meses.length <= 36));
  const caminho = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  // nomes no fim das linhas, sem encostar um no outro
  const fins = series.map((x, k) => ({ k, y: py(x.valores[x.valores.length - 1]) })).sort((a, b) => a.y - b.y);
  for (let j = 1; j < fins.length; j++) if (fins[j].y - fins[j - 1].y < 30) fins[j].y = fins[j - 1].y + 30;
  const yFim = new Map(fins.map((f) => [f.k, f.y]));
  box.innerHTML = `${series.length > 1 || ref ? `<div class="iv-leg">${series.map((x) => `<span><i style="background:${x.cor}"></i>${esc(x.nome)}</span>`).join('')}${ref ? `<span><i class="trac"></i>${esc(ref.nome)}</span>` : ''}</div>` : ''}
    <div class="iv-graf-in"><svg viewBox="0 0 ${L} ${A}" role="img" tabindex="0" aria-label="${esc(series.map((x) => x.nome).join(' e '))}, mês a mês. Use as setas para ver cada mês." style="width:100%;height:auto;display:block">
      ${ticks.map((v) => `<line x1="${esq}" x2="${esq + W}" y1="${py(v)}" y2="${py(v)}" stroke="${v === 0 ? '#9AA3A7' : 'var(--linha)'}" stroke-width="1"/><text x="${esq - 8}" y="${py(v) + 4}" text-anchor="end" font-size="11" fill="var(--apagado)">${curto(v)}</text>`).join('')}
      ${marcaX.map(({ m, i }) => `<text x="${px(i)}" y="${A - 10}" text-anchor="middle" font-size="11" fill="var(--apagado)">${I.mesTexto(m)}</text>`).join('')}
      ${ref ? `<path d="${caminho(ref.valores)}" fill="none" stroke="var(--apagado)" stroke-width="1.5" stroke-dasharray="6 4"/>` : ''}
      ${series.map((x) => `<path d="${caminho(x.valores)}" fill="none" stroke="${x.cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
      ${series.map((x, k) => { const i = x.valores.length - 1; const v = x.valores[i]; return `<circle cx="${px(i)}" cy="${py(v)}" r="4.5" fill="${x.cor}" stroke="#fff" stroke-width="2"/>
        <text x="${px(i) + 10}" y="${yFim.get(k) - 2}" font-size="11.5" fill="var(--texto)" font-weight="700">${curto(v)}</text><text x="${px(i) + 10}" y="${yFim.get(k) + 12}" font-size="10.5" fill="var(--apagado)">${esc(x.rotulo || x.nome)}</text>`; }).join('')}
      <line class="iv-mira" x1="0" x2="0" y1="${topo}" y2="${topo + H}" stroke="var(--texto)" stroke-width="1" opacity="0"/>
      <rect x="${esq}" y="${topo}" width="${W}" height="${H}" fill="transparent" class="iv-alvo"/>
    </svg><div class="iv-dica-graf" hidden></div></div>`;
  const svg = box.querySelector('svg'), mira = box.querySelector('.iv-mira'), dica = box.querySelector('.iv-dica-graf');
  let atual = -1;
  const mostrar = (i) => {
    atual = Math.max(0, Math.min(meses.length - 1, i));
    const x0 = px(atual);
    mira.setAttribute('x1', x0); mira.setAttribute('x2', x0); mira.setAttribute('opacity', '0.35');
    dica.replaceChildren();
    const t = document.createElement('b'); t.textContent = I.mesTexto(meses[atual], true); dica.append(t);
    for (const x of [...series, ...(ref ? [{ ...ref, cor: null }] : [])]) {
      const ln = document.createElement('div');
      const k = document.createElement('i'); if (x.cor) k.style.background = x.cor; else k.className = 'trac';
      const v = document.createElement('strong'); v.textContent = reais(x.valores[atual]);
      const nm = document.createElement('span'); nm.textContent = ` ${x.nome}`;
      ln.append(k, v, nm); dica.append(ln);
    }
    dica.hidden = false;
    const larg = svg.getBoundingClientRect().width || L;
    const xPx = (x0 / L) * larg;
    dica.style.left = `${Math.min(Math.max(0, xPx + 12), Math.max(0, larg - 220))}px`;
  };
  const esconder = () => { mira.setAttribute('opacity', '0'); dica.hidden = true; };
  svg.addEventListener('pointermove', (ev) => {
    const rect = svg.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * L;
    if (x < esq - 10 || x > esq + W + 10) { esconder(); return; }
    mostrar(Math.round(((x - esq) / W) * (meses.length - 1)));
  });
  svg.addEventListener('pointerleave', esconder);
  svg.addEventListener('blur', esconder);
  svg.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowRight') { ev.preventDefault(); mostrar(atual < 0 ? 0 : atual + 1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); mostrar(atual < 0 ? meses.length - 1 : atual - 1); }
    else if (ev.key === 'Escape') esconder();
  });
}
function passoBonito(bruto) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, Math.abs(bruto)))));
  const f = bruto / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

// ---------- mês a mês ----------
function desenharTabela(box, s, { socia }) {
  const ls = s.sim.linhas, r = s.sim.resumo;
  if (!r.temCusto && !r.temRetorno) { box.innerHTML = ''; return; }
  const anos = [...new Set(ls.map((l) => l.mes.slice(0, 4)))];
  const td = (v, { cor = false, forte = false } = {}) => `<td class="fn-num" style="text-align:right;white-space:nowrap;${cor && v < 0 ? 'color:var(--erro)' : ''}">${forte ? '<b>' : ''}${v === 0 ? '<span class="apagado">—</span>' : reais(v)}${forte ? '</b>' : ''}</td>`;
  const cab = `<tr><th>Mês</th><th style="text-align:right">Faturamento previsto</th><th style="text-align:right">Sobra sem o investimento</th><th style="text-align:right">Custo do investimento</th>
    ${r.temRetorno ? '<th style="text-align:right">O que volta</th>' : ''}<th style="text-align:right">Sobra com o investimento</th>
    ${socia ? '<th style="text-align:right">Para as sócias (sem → com)</th><th style="text-align:right">Dinheiro guardado (sem → com)</th>' : ''}</tr>`;
  const linha = (l) => {
    const p = s.base.previsto.get(l.mes);
    return `<tr${s.desde && l.mes < s.desde ? ' class="apagado"' : ''}><td><b>${maiuscula(I.mesTexto(l.mes))}</b>${s.desde && l.mes < s.desde ? '<br><small>antes do investimento</small>' : p && p.usou === 'contratado' && s.base.jeito !== 'contratado' ? '<br><small class="apagado">já contratado</small>' : ''}</td>${td(l.receita)}${td(l.sobraSem, { cor: true })}${td(-l.custo, { cor: true })}
      ${r.temRetorno ? td(l.liquido) : ''}${td(l.sobraCom, { cor: true, forte: true })}
      ${socia ? `<td class="fn-num" style="text-align:right;white-space:nowrap">${reais(l.distSem)} → <b>${reais(l.distCom)}</b></td><td class="fn-num" style="text-align:right;white-space:nowrap;${l.reservaCom < l.colchao ? 'color:var(--erro)' : ''}">${reais(l.reservaSem)} → <b>${reais(l.reservaCom)}</b>${l.reservaCom < l.colchao ? '<br><small>abaixo do colchão</small>' : ''}</td>` : ''}</tr>`;
  };
  const total = (doAno, rot) => `<tr class="fn-forte"><td>${rot}</td>${td(F.soma(doAno, (l) => l.receita))}${td(F.soma(doAno, (l) => l.sobraSem), { cor: true })}${td(-F.soma(doAno, (l) => l.custo), { cor: true })}
    ${r.temRetorno ? td(F.soma(doAno, (l) => l.liquido)) : ''}${td(F.soma(doAno, (l) => l.sobraCom), { cor: true })}
    ${socia ? `<td class="fn-num" style="text-align:right;white-space:nowrap">${reais(F.soma(doAno, (l) => l.distSem))} → ${reais(F.soma(doAno, (l) => l.distCom))}</td><td></td>` : ''}</tr>`;
  box.innerHTML = `<h3>Mês a mês</h3>
    <p class="peq apagado">Por competência, como a DRE do Financeiro. A simulação começa no mês que vem, para o fundo de reserva chegar ao começo do investimento com os meses de antes. Reais redondos; o Excel tem os centavos.</p>
    ${anos.map((a, i) => { const doAno = ls.filter((l) => l.mes.startsWith(a)); return `<details class="mt"${i === 0 ? ' open' : ''}><summary><b>${a}</b> <span class="peq apagado">· custo ${reais(F.soma(doAno, (l) => l.custo))}${r.temRetorno ? ` · volta ${reais(F.soma(doAno, (l) => l.liquido))}` : ''} · sobra ${reais(F.soma(doAno, (l) => l.sobraSem))} → ${reais(F.soma(doAno, (l) => l.sobraCom))}</span></summary>
      <div class="tabela mt"><table><thead>${cab}</thead><tbody>${doAno.map(linha).join('')}${total(doAno, `Total de ${a}`)}</tbody></table></div></details>`; }).join('')}`;
}

// ---------- de onde vem cada número ----------
function desenharBase(box, x, s, { socia }) {
  const b = s.base, o = x.b;
  const mudou = (k) => (b.mudou || []).includes(k);
  const marca = (k) => (mudou(k) ? ' <span class="selo alerta">mudado neste estudo</span>' : '');
  const pesos = o.pesos.map((p, i) => `${I.MESES_CURTOS[i]} ${pctTxt(p * 100, 1)}`).join(' · ');
  const ult = x.dre;
  const lin = (rot, f) => `<tr><td>${rot}</td>${ult.map((l) => `<td class="fn-num" style="text-align:right;white-space:nowrap">${reais(f(l))}</td>`).join('')}<td class="fn-num" style="text-align:right;white-space:nowrap"><b>${reais(F.soma(ult, f))}</b></td></tr>`;
  box.innerHTML = `<details><summary><h3 style="display:inline">De onde vem cada número</h3> <span class="peq apagado">· tudo do Financeiro, conferido com as mesmas contas da DRE</span></summary>
    <ul class="iv-memoria mt">
      <li><b>Faturamento previsto${marca('nivel')}</b>: ${b.jeito === 'contratado' ? 'só o que já está contratado ou vendido em cada mês (Financeiro → Previsão).' : `os ${reais(b.nivel)} faturados nos últimos 12 meses (notas emitidas, de ${dataBR(F.somarDias(x.hoje, -364))} a ${dataBR(x.hoje)})${b.jeito === 'crescimento' ? `, crescendo ${pctTxt(b.crescimento, 1)} por ano` : ''}, divididos pelos meses do jeito que eles costumam cair nos anos de ${o.anosPeso.join(', ')}: ${pesos}. Mês em que já há mais contratado do que isso usa o contratado.`}</li>
      <li><b>Imposto: ${pctTxt(b.pctImposto)}${marca('pctImposto')}</b>: ${x.dreImposto === 'fixo' ? 'o % fixo escolhido na DRE do Financeiro.' : `as guias do Simples dos últimos ${x.efetiva.meses} meses ÷ o faturado desses meses (a alíquota efetiva da DRE). Nos 3 últimos meses pagos deu ${pctTxt(x.aliquotaReal.pct)}.`}</li>
      <li><b>Imposto sobre venda nova: ${pctTxt(b.pctImpostoNovo, 1)}${marca('pctImpostoNovo')}</b>: o treinamento é do Anexo III do Simples. A FSK faturou ${reais(o.rbt12.principal)} em 12 meses: faixa ${o.faixa.faixa} (até ${reais(o.faixa.ate)}), alíquota cheia ${pctTxt(o.faixa.nominal, 1)} com desconto fixo de ${reais(o.faixa.deduzir)}. Por isso a média fica perto de ${pctTxt(o.faixa.efetiva)}, mas cada real a mais paga ${pctTxt(o.faixa.nominal, 1)}.${o.faixa.proxima ? ` Faltam ${reais(o.faixa.falta)} para a próxima faixa, em que cada real a mais paga ${pctTxt(o.faixa.proxima, 1)}.` : ''} O CNPJ Mentorei Treinamento faturou ${reais(o.rbt12.outro)} em 12 meses (faixa ${o.faixaOutro.faixa}, ${pctTxt(o.faixaOutro.nominal, 1)}).</li>
      <li><b>Custo de entrega: ${pctTxt(b.pctEntrega)}${marca('pctEntrega')}</b>: mentores parceiros + custos dos programas (viagem, impressão, material e o que está ligado a turma, mentoria ou cliente) dos últimos 12 meses fechados (${reais(o.entrega12)}) ÷ o faturado desses meses (${reais(o.receita12)}).</li>
      <li><b>Despesas da empresa: ${reais(b.custoEmpresa)} por mês${marca('custoEmpresa')}</b>: a média dos últimos 6 meses fechados da DRE (${I.mesTexto(o.fechados6[0])} a ${I.mesTexto(o.fechados6[o.fechados6.length - 1])}: ${reais(o.empresa6)}), que já inclui as contas fixas de hoje (${reais(o.fixoHoje)} por mês: ${x.fixasHoje.map((f) => `${esc(f.descricao)} ${reais(f.valor)}`).join(', ')}).</li>
      <li><b>Ticket médio: ${reais(b.ticket)}${marca('ticket')}</b>: o valor das vendas que começaram nos últimos 12 meses ÷ quantas foram (${x.tk.nVendas}), como em Financeiro → Relatórios.</li>
      ${socia ? `<li><b>Pró-labore: ${reais(o.proLabore)} por mês</b> e <b>distribuição</b>: ${o.socias.map((y) => `${esc(primeiro(y.nome))} ${pctTxt(y.pct, 0)}`).join(', ')}, depois de ${pctTxt(o.caixaPct, 0)} para o caixa (Financeiro → Ajustes).</li>
      <li><b>Dinheiro guardado: ${reais(b.reservaInicial)}${marca('reservaInicial')}</b>: o fundo de reserva${o.reservaData ? ` (último lançamento em ${dataBR(o.reservaData)})` : ''}. O dinheiro da conta corrente${x.ultimosExt.length ? ` (${reais(F.soma(x.ultimosExt, (y) => y.saldo_final))} nos últimos extratos)` : ''} não entra: ele já tem destino (impostos, mentores e a distribuição das sócias).</li>
      <li><b>Colchão: ${b.colchaoMeses} meses de contas fixas${marca('colchaoMeses')}</b>: as contas fixas de hoje (${reais(o.fixoHoje)}) + as do investimento que se repetem todo mês. Ficar abaixo dele é o sinal amarelo; a reserva acabar é o vermelho.</li>` : ''}
    </ul>
    <h4 class="mt">A DRE dos últimos 12 meses fechados (a base dos percentuais)</h4>
    <div class="tabela mt"><table><thead><tr><th></th>${ult.map((l) => `<th style="text-align:right">${maiuscula(I.mesTexto(l.mes))}</th>`).join('')}<th style="text-align:right">Total</th></tr></thead><tbody>
      ${lin('Faturamento (notas emitidas)', (l) => l.receita)}
      ${lin('Impostos', (l) => l.impostos)}
      ${lin('Mentores parceiros', (l) => l.parceiros)}
      ${lin('Custos dos programas', (l) => l.diretos)}
      ${lin('Despesas da empresa', (l) => Number(l.empresa) + Number(l.parcelamento) + Number(l.inss))}
    </tbody></table></div>
    <p class="peq apagado mt">Quer conferir mais a fundo? <a href="#/financeiro/desempenho">Financeiro → Desempenho</a> (DRE gerencial) e <a href="#/financeiro/previsao">Financeiro → Previsão</a> (o contratado).</p></details>`;
}

// ---------- vários estudos juntos ----------
async function juntos(ctx, el, x, ids, socia) {
  const r = await lerEstudos(ids);
  if (r.falta) { el.innerHTML = AVISO_104; return; }
  const estudos = r.lista.map((e) => normalizar(e, x.hoje));
  if (estudos.length < 2) { el.innerHTML = '<div class="aviso">Escolha dois ou mais estudos para ver juntos. <a href="#/investimentos">Voltar</a></div>'; return; }
  const horizonte = Math.max(...estudos.map((e) => Number(e.dados.horizonte) || 36));
  const dados = { inicio: estudos.map((e) => e.dados.inicio).sort()[0], horizonte, base: {}, itens: I.juntarEstudos(estudos), horas: F.soma(estudos, (e) => Number(e.dados.horas) || 0) || null };
  const s = simularEstudo(x, dados, { socia });
  const cada = estudos.map((e) => ({ e, s: simularEstudo(x, e.dados, { socia }) }));
  el.innerHTML = `
    <div class="cab"><div><p class="peq"><a href="#/investimentos">‹ Estudos de investimentos</a></p><h1>${estudos.length} estudos juntos</h1>
      <p class="sub">${estudos.map((e) => esc(e.titulo)).join(' + ')}, cada um no mês em que começa.</p></div>
      <div class="acoes"><button class="btn" type="button" id="iv-excel">Baixar em Excel</button></div></div>
    <div class="iv-duas">
      <div class="cartao"><h3>Cada um sozinho</h3><div class="tabela mt"><table><thead><tr><th>Estudo</th><th style="text-align:right">Quanto custa</th><th>Sozinho</th></tr></thead><tbody>
        ${cada.map(({ e, s: si }) => { const rr = si.sim.resumo; return `<tr><td><a href="#/investimentos/${e.id}"><b>${esc(e.titulo)}</b></a><br><small class="apagado">a partir de ${esc(I.mesTexto(rr.inicio, true))}</small></td>
          <td class="fn-num" style="text-align:right">${custoCurto(rr)}</td><td><span class="selo ${COR_VEREDITO[rr.veredito.cor]}">${esc(rr.veredito.titulo)}</span></td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="peq apagado mt">Ao lado, a resposta para fazer tudo junto, com os números do Financeiro (sem os ajustes que cada estudo tenha feito na previsão).</p></div>
      <aside class="iv-lado" id="iv-resumo"></aside></div>
    <details class="cartao mt iv-conta" id="iv-detalhes"><summary><b>Ver a conta completa</b> <span class="peq apagado">gráficos, mês a mês e de onde vem cada número</span></summary>
      <div id="iv-det" class="mt"></div></details>`;
  desenharResumo(el.querySelector('#iv-resumo'), { ...s, melhor: null }, { socia, e: { dados }, x, fixo: true });
  const det = el.querySelector('#iv-detalhes');
  det.addEventListener('toggle', () => { if (det.open) desenharDetalhes(el.querySelector('#iv-det'), s, { socia, e: { dados }, x }); });
  el.querySelector('#iv-resumo').addEventListener('click', (ev) => { if (ev.target.closest('[data-abrir-conta]')) { det.open = true; det.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  el.querySelector('#iv-excel').addEventListener('click', () => baixarExcel(estudos, s, { socia, x, juntos: true }));
}

// ---------- pedido de aprovação ----------
// O texto vai para quem for marcado no pedido (pode ser a Cintia ou um mentor): sem pró-labore nem a parte de cada sócia.
function textoParaAprovacao(e, s, x) {
  const r = s.sim.resumo;
  const anos = HORIZONTES.find(([n]) => n === r.meses)?.[1] || `${r.meses} meses`;
  const din = (v) => reais(v);
  const itens = e.dados.itens.filter((it) => it.inicio);
  const linhas = [
    e.dados.porque ? e.dados.porque.trim() : '',
    'O que entra na conta:',
    ...itens.filter(I.ehCusto).map((it) => `• ${I.resumoDoItem(it, din)}`),
    ...(itens.some(I.ehRetorno) ? ['O que ele traz de volta:', ...itens.filter(I.ehRetorno).map((it) => `• ${I.resumoDoItem(it, din)}`)] : []),
    '',
    `Simulação na plataforma (${anos}, a partir de ${I.mesTexto(r.inicio, true)}, com os números do Financeiro):`,
    `• Custa ${r.custoMes ? `${din(r.custoMes)} por mês` : ''}${r.custoMes && r.custoUnico ? ' + ' : ''}${r.custoUnico ? `${din(r.custoUnico)} de uma vez` : ''}: ${din(r.custoAno1)} no 1º ano e ${din(r.custoTotal)} em ${anos}.`,
    r.temRetorno ? `• ${r.payback ? (r.payback.desdeOComeco ? 'Se paga desde o começo.' : `Se paga em ${r.payback.meses} meses (${I.mesTexto(r.payback.mes, true)}).`) : `Não se paga em ${anos}.`} Resultado em ${anos}: ${sinal(r.resultado)}.` : '',
    r.vendaParaEmpatarMes || r.vendaParaEmpatarTotal ? `• Para empatar, precisa de ${r.vendaParaEmpatarMes ? `${din(r.vendaParaEmpatarMes)} por mês` : `${din(r.vendaParaEmpatarTotal)} em ${anos}`} em vendas novas${vendasTexto(r, anos, s.base.ticket, false) ? ` (para pagar tudo em ${anos}: ${vendasTexto(r, anos, s.base.ticket, false)})` : ''}.` : '',
    `• Sobra média da Mentorei por mês: ${din(r.sobraMesSem)} sem e ${din(r.sobraMesCom)} com o investimento.`,
    `• ${r.veredito.titulo}: ${r.veredito.texto}`,
  ].filter((t, i, l) => t !== '' || (i > 0 && l[i - 1] !== ''));
  const custo = [r.custoMes ? `${din(r.custoMes)} por mês` : '', r.custoUnico ? `${din(r.custoUnico)} de uma vez` : ''].filter(Boolean).join(' + ') + ` (${din(r.custoAno1)} no 1º ano)`;
  return {
    titulo: e.titulo, descricao: linhas.join('\n').slice(0, 5900), custo: custo.slice(0, 200), area: e.area || null,
    anexos: [{ tipo: 'link', nome: 'Estudo do investimento na plataforma', url: `${location.origin}/app.html#/investimentos/${e.id}` }],
    origem: { tipo: 'investimento', id: e.id },
  };
}

// ---------- Excel ----------
async function baixarExcel(estudos, s, { socia, x, juntos: j = false }) {
  let XLSX;
  try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
  const wb = XLSX.utils.book_new();
  const aba = (titulo, linhas, larg = 16) => { const ws = XLSX.utils.aoa_to_sheet(linhas); ws['!cols'] = (linhas[0] || []).map((_, i) => ({ wch: i === 0 ? 30 : larg })); XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31)); };
  const ls = s.sim.linhas, r = s.sim.resumo;
  const itens = s.itens;
  aba('Mês a mês', [
    ['Mês', 'Faturamento previsto', 'Imposto', 'Entrega', 'Despesas da empresa', 'Sobra sem o investimento', ...itens.map((it) => `${I.ehRetorno(it) ? 'Volta: ' : 'Custo: '}${it.nome || it.tipo}`), 'Custo do investimento', 'O que volta (líquido)', 'Efeito no mês', 'Acumulado do investimento', 'Sobra com o investimento',
      ...(socia ? ['Pró-labore', 'Líquido sem', 'Líquido com', 'Para as sócias sem', 'Para as sócias com', ...((ls[0] && ls[0].partesCom) || []).flatMap((p) => [`${primeiro(p.nome)} sem`, `${primeiro(p.nome)} com`]), 'Dinheiro guardado sem', 'Dinheiro guardado com', 'Colchão'] : [])],
    ...ls.map((l) => [I.mesTexto(l.mes), l.receita, l.imposto, l.entrega, l.empresa, l.sobraSem, ...itens.map((it) => (I.ehRetorno(it) ? 1 : -1) * (l.porItem[it.id] || 0)), -l.custo, l.liquido, l.efeito, l.acumulado, l.sobraCom,
      ...(socia ? [l.proLabore, l.liqSem, l.liqCom, l.distSem, l.distCom, ...l.partesSem.flatMap((p, i) => [p.valor, l.partesCom[i].valor]), l.reservaSem, l.reservaCom, l.colchao] : [])]),
  ]);
  aba('Resumo', [
    ['Estudo', j ? estudos.map((e) => e.titulo).join(' + ') : estudos[0].titulo],
    ['Período', `${I.mesTexto(r.inicio, true)} a ${I.mesTexto(r.fim, true)}`],
    ['Veredito', `${r.veredito.titulo}: ${r.veredito.texto}`],
    ['Custo por mês (pessoas, PJ, contas mensais)', r.custoMes], ['Custo de uma vez', r.custoUnico], ['Custo no 1º ano', r.custoAno1], ['Custo no período', r.custoTotal],
    ['O que volta no período (sem imposto e entrega)', r.retornoTotal], ['Resultado do investimento no período', r.resultado],
    ['Se paga em', r.payback ? (r.payback.desdeOComeco ? 'desde o começo' : `${r.payback.meses} meses (${I.mesTexto(r.payback.mes, true)})`) : r.temRetorno ? 'não se paga no período' : '—'],
    ['Venda nova por mês para empatar', r.vendaParaEmpatarMes], ['Venda nova no período para empatar', r.vendaParaEmpatarTotal], ['Vendas por ano para empatar (ticket médio)', r.vendasPorAno],
    ['Sobra média por mês sem o investimento', r.sobraMesSem], ['Sobra média por mês com o investimento', r.sobraMesCom],
    ...(socia && r.partes ? [['Dinheiro guardado: menor valor sem', r.menorReservaSem.v], ['Dinheiro guardado: menor valor com', r.menorReservaCom.v], ...r.partes.map((p) => [`${primeiro(p.nome)}: diferença média por mês`, p.porMes])] : []),
    [],
    ['Base (do Financeiro)'], ['Faturamento de 12 meses', s.base.nivel], ['Jeito da previsão', { ritmo: 'ritmo de hoje', crescimento: `crescendo ${s.base.crescimento}% ao ano`, contratado: 'só o contratado' }[s.base.jeito]],
    ['Imposto sobre o faturamento (%)', s.base.pctImposto], ['Imposto sobre venda nova (%)', s.base.pctImpostoNovo], ['Custo de entrega (%)', s.base.pctEntrega], ['Despesas da empresa por mês', s.base.custoEmpresa],
    ['Ticket médio', s.base.ticket], ...(socia ? [['Pró-labore por mês', s.base.proLabore], ['Dinheiro guardado no começo', s.base.reservaInicial], ['Colchão (meses de contas fixas)', s.base.colchaoMeses]] : []),
  ], 22);
  aba('Custos e retornos', [['Estudo', 'Tipo', 'Nome', 'Começa', 'Descrição'], ...itens.map((it) => [(estudos.find((e) => e.id === it.estudo) || estudos[0]).titulo, (I.TIPOS_CUSTO[it.tipo] || I.TIPOS_RETORNO[it.tipo] || {}).nome || it.tipo, it.nome || '', I.mesTexto(it.inicio), I.resumoDoItem(it, centavos)])], 30);
  XLSX.writeFile(wb, `Estudo de investimento ${j ? 'juntos' : (estudos[0].titulo || '').replace(/[^\p{L}\d .-]+/gu, '').slice(0, 60)} ${x.hoje}.xlsx`);
}
