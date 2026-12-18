// Gestão › Estudo de novos investimentos (pedido da Juliana, 18/12/2026): "uma aba conectada com todas as informações do
// financeiro da mentoria, para a gente fazer simulações de investimento: se quisermos fazer um curso, uma formação, uma
// contratação nova, ver o impacto financeiro que isso pode ter nos nossos custos ao longo dos meses ou anos. Da maneira mais
// inteligente, verificando exatamente todos os números, e de muito fácil usabilidade."
// Rotas: #/investimentos (lista, base e modelos), #/investimentos/<id> (o estudo), #/investimentos/juntos/<id>,<id>… (vários juntos).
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
// reajuste padrão de salário e contrato por ano: a inflação esperada para 2027 (Boletim Focus de 07/12/2026: IPCA de 5,32%)
const REAJUSTE_PADRAO = 5.3;
const AVISO_104 = '<div class="aviso">Falta rodar o script <b>104-estudo-de-investimentos.sql</b> no Supabase. Até lá dá para simular, mas os estudos não ficam guardados.</div>';
const uid = () => Math.random().toString(36).slice(2, 10);
// cores das duas linhas dos gráficos (sem × com o investimento): azul e laranja validados para daltonismo (as mesmas do Checklist)
const COR_SEM = '#2a78d6', COR_COM = '#eb6834';

// ---------- modelos para começar ----------
const MODELOS = {
  clt: { icone: '👤', nome: 'Contratar uma pessoa (CLT)', frase: 'Salário, 13º, férias, FGTS e benefícios', titulo: 'Contratar uma pessoa',
    itens: [{ tipo: 'clt', nome: 'Nova pessoa (CLT)', salario: null, vr: null, vt: null, saude: null, outros: null, multa: true, entrada: null, reajuste: REAJUSTE_PADRAO }] },
  pj: { icone: '🤝', nome: 'Contratar PJ ou freelancer', frase: 'Um valor por mês, pela nota', titulo: 'Contratar PJ ou freelancer',
    itens: [{ tipo: 'pj', nome: 'Pessoa ou empresa (PJ)', valor: null, entrada: null, reajuste: REAJUSTE_PADRAO }] },
  curso: { icone: '🎓', nome: 'Curso ou formação', frase: 'Para as sócias, a Cintia ou os mentores', titulo: 'Curso ou formação',
    itens: [{ tipo: 'unico', nome: 'Curso ou formação', valor: null, parcelas: 1 }, { tipo: 'unico', nome: 'Viagem e hospedagem (se tiver)', valor: null, parcelas: 1 }] },
  ferramenta: { icone: '🧰', nome: 'Ferramenta ou assinatura', frase: 'Sistema, aplicativo, licença', titulo: 'Nova ferramenta',
    itens: [{ tipo: 'mensal', nome: 'Assinatura por mês', valor: null, entrada: null, reajuste: 0 }] },
  marketing: { icone: '📣', nome: 'Marketing e anúncios', frase: 'Mídia, agência, gestor de tráfego', titulo: 'Marketing e anúncios',
    itens: [{ tipo: 'mensal', nome: 'Anúncios (mídia)', valor: null, reajuste: 0 }, { tipo: 'mensal', nome: 'Agência ou gestor de tráfego', valor: null, reajuste: 0 },
      { tipo: 'receita', nome: 'Vendas que os anúncios trazem', valor: null, rampa: 3, comissao: 0, reajuste: 0 }] },
  produto: { icone: '🚀', nome: 'Novo produto ou serviço', frase: 'Criar, divulgar e vender', titulo: 'Novo produto ou serviço',
    itens: [{ tipo: 'unico', nome: 'Criar o produto', valor: null, parcelas: 1 }, { tipo: 'mensal', nome: 'Divulgação por mês', valor: null, reajuste: 0 },
      { tipo: 'receita', nome: 'Vendas do produto por mês', valor: null, rampa: 6, comissao: 0, reajuste: 0 }] },
  compra: { icone: '💻', nome: 'Compra ou equipamento', frase: 'Computador, câmera, móveis…', titulo: 'Compra',
    itens: [{ tipo: 'unico', nome: 'Compra', valor: null, parcelas: 1 }] },
  branco: { icone: '✏️', nome: 'Outro investimento', frase: 'Começar em branco', titulo: 'Novo estudo', itens: [] },
};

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
function simularEstudo(x, dados, { socia }) {
  const meses = I.listaDeMeses(dados.inicio || proximoMes(x.hoje), Number(dados.horizonte) || 36);
  const base = I.baseDoEstudo(x.b, dados.base, { meses, contratado: x.contratado, comSocias: socia });
  const itens = (dados.itens || []).filter((it) => it.inicio);
  const sim = I.simular({ itens, meses, base });
  const melhor = I.melhorInicio({ itens, meses, base });
  return { meses, base, itens, sim, melhor };
}

// ---------- tela ----------
export async function render(ctx, el, params) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso">Só a administração vê o estudo de investimentos.</div>'; return; }
  el.innerHTML = '<p class="carregando">Juntando os números do Financeiro (faturamento, DRE, custos, reserva)…</p>';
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
  const filtroGuardado = (() => { try { return localStorage.getItem('mentorei.investimentos.filtro') || 'abertos'; } catch (_) { return 'abertos'; } })();
  const est = { filtro: filtroGuardado, marcados: new Set() };
  const b = x.b;
  const linhas = estudos.map((e) => ({ e, s: simularEstudo(x, e.dados, { socia }) }));
  const funcoes = x.pessoas.filter((f) => f && f.id);

  el.innerHTML = `
    <div class="cab"><div><h1>Estudo de novos investimentos</h1>
      <p class="sub">Antes de decidir, veja quanto um curso, uma formação, uma contratação ou uma ferramenta pesa nas contas da Mentorei, mês a mês, com os números de verdade do Financeiro.</p></div></div>
    ${r.falta ? AVISO_104 : r.erro ? `<div class="aviso erro">${esc(explicarErro(r.erro))}</div>` : ''}
    ${cartaoHoje(x, socia)}
    <h2 style="margin:26px 0 10px">Começar um estudo</h2>
    <div class="iv-modelos">${Object.entries(MODELOS).map(([k, m]) => `<button type="button" class="iv-modelo" data-modelo="${k}"><span class="iv-ic" aria-hidden="true">${m.icone}</span><b>${esc(m.nome)}</b><span>${esc(m.frase)}</span></button>`).join('')}</div>
    ${funcoes.length ? `<div class="linha mt" style="gap:8px"><label for="iv-func" class="peq"><b>Ou uma função do Planejamento 2027:</b></label>
      <select id="iv-func" data-busca="nao" style="max-width:420px"><option value="">Escolha a função</option>${funcoes.map((f) => `<option value="${esc(f.id)}">${esc(f.nome)} · ${esc(f.tipo || '')}${x.salarios[f.id] ? ` · ${reais(x.salarios[f.id])}` : ''}</option>`).join('')}</select>
      <span class="peq apagado">Vem com o salário de referência do planejamento (premissa inicial: troque pelo valor real).</span></div>` : ''}
    <div class="linha" style="margin:28px 0 10px"><h2 style="flex:1">Estudos</h2>
      <div class="chips" role="group" aria-label="Quais estudos mostrar">${[['abertos', 'Em estudo e na aprovação'], ['aprovado', 'Aprovados'], ['descartado', 'Descartados'], ['todos', 'Todos']].map(([k, t]) => `<button type="button" class="btn peq${est.filtro === k ? ' pri' : ''}" data-filtro="${k}">${t}</button>`).join('')}</div></div>
    <div id="iv-lista"></div>`;

  const desenharLista = () => {
    const vis = linhas.filter(({ e }) => est.filtro === 'todos' || (est.filtro === 'abertos' ? ['estudo', 'aprovacao'].includes(e.situacao) : e.situacao === est.filtro));
    const box = el.querySelector('#iv-lista');
    if (!linhas.length) { box.innerHTML = '<div class="cartao apagado">Nenhum estudo ainda. Escolha um dos modelos acima para começar: a plataforma já traz os números do Financeiro.</div>'; return; }
    if (!vis.length) { box.innerHTML = '<div class="cartao apagado">Nenhum estudo nesse filtro.</div>'; return; }
    box.innerHTML = `<div class="tabela"><table><thead><tr><th style="width:36px"><span class="sr-only">Marcar</span></th><th>Estudo</th><th>Situação</th><th style="text-align:right">Custa por mês</th><th style="text-align:right">De uma vez</th><th style="text-align:right">No 1º ano</th><th>Se paga?</th><th>Como fica</th></tr></thead><tbody>
      ${vis.map(({ e, s }) => { const rr = s.sim.resumo; const v = rr.veredito; return `<tr>
        <td><input type="checkbox" data-marca="${e.id}" aria-label="Marcar ${esc(e.titulo)} para ver junto"${est.marcados.has(e.id) ? ' checked' : ''}></td>
        <td><a href="#/investimentos/${e.id}"><b>${esc(e.titulo)}</b></a><br><small class="apagado">${esc(resumoCurto(e.dados.itens))}${e.area ? ` · ${esc(e.area)}` : ''} · ${esc(primeiro(e.atualizado_por_nome || e.criado_por_nome || ''))} ${dataBR(e.atualizado_em)}</small></td>
        <td>${seloSit(e.situacao)}${e.aprovacao_id ? `<br><a class="peq" href="#/aprovacoes/${e.aprovacao_id}">ver o pedido</a>` : ''}</td>
        <td class="fn-num" style="text-align:right">${rr.custoMes ? reais(rr.custoMes) : '—'}</td>
        <td class="fn-num" style="text-align:right">${rr.custoUnico ? reais(rr.custoUnico) : '—'}</td>
        <td class="fn-num" style="text-align:right">${reais(rr.custoAno1)}</td>
        <td>${rr.payback ? (rr.payback.desdeOComeco ? 'Desde o começo' : `Em ${rr.payback.meses} meses`) : rr.temRetorno ? '<span class="apagado">Não no período</span>' : '<span class="apagado">Sem retorno informado</span>'}</td>
        <td><span class="selo ${COR_VEREDITO[v.cor] || 'neutro'}">${esc(v.titulo)}</span></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="linha mt"><button class="btn" type="button" id="iv-juntos"${est.marcados.size < 2 ? ' disabled' : ''}>Ver juntos os marcados (${est.marcados.size})</button>
        <span class="peq apagado">Marque dois ou mais para ver o peso de todos ao mesmo tempo.</span></div>`;
  };
  desenharLista();

  el.addEventListener('click', async (ev) => {
    const m = ev.target.closest('[data-modelo]');
    if (m) { m.disabled = true; await criar(ctx, x, MODELOS[m.dataset.modelo], m.dataset.modelo); m.disabled = false; return; }
    const f = ev.target.closest('[data-filtro]');
    if (f) { est.filtro = f.dataset.filtro; try { localStorage.setItem('mentorei.investimentos.filtro', est.filtro); } catch (_) { /* sem armazenamento */ } el.querySelectorAll('[data-filtro]').forEach((b2) => b2.classList.toggle('pri', b2 === f)); desenharLista(); return; }
    if (ev.target.closest('#iv-juntos')) { location.hash = `#/investimentos/juntos/${[...est.marcados].join(',')}`; return; }
    if (ev.target.closest('[data-ver-base]')) janelaBase(x, socia);
  });
  el.addEventListener('change', async (ev) => {
    const c = ev.target.closest('[data-marca]');
    if (c) { if (c.checked) est.marcados.add(c.dataset.marca); else est.marcados.delete(c.dataset.marca); const bj = el.querySelector('#iv-juntos'); if (bj) { bj.disabled = est.marcados.size < 2; bj.textContent = `Ver juntos os marcados (${est.marcados.size})`; } return; }
    if (ev.target.id === 'iv-func' && ev.target.value) {
      const fn = funcoes.find((y) => y.id === ev.target.value);
      ev.target.disabled = true;
      const it = I.itemDaFuncao(fn, { salarios: x.salarios, mes0: proximoMes(x.hoje) > '2027-01' ? proximoMes(x.hoje) : '2027-01', reajuste: REAJUSTE_PADRAO });
      await criar(ctx, x, { titulo: `Contratar: ${fn.nome}`, porque: [fn.faz, fn.porque].filter(Boolean).join(' '), itens: [{ ...it, id: uid() }], area: null }, it.tipo);
      ev.target.disabled = false;
    }
  });
}
const resumoCurto = (itens = []) => {
  const c = itens.filter(I.ehCusto).length, r = itens.filter(I.ehRetorno).length;
  if (!c && !r) return 'ainda sem custos';
  return `${c} custo${c === 1 ? '' : 's'}${r ? ` · ${r} retorno${r === 1 ? '' : 's'}` : ''}`;
};

async function criar(ctx, x, modelo, tipo) {
  const inicio = proximoMes(x.hoje);
  const itens = (modelo.itens || []).map((it) => ({ ...it, id: it.id || uid(), inicio: it.inicio || inicio }));
  const dados = { porque: modelo.porque || '', horizonte: 36, inicio: itens.reduce((m, it) => (it.inicio && it.inicio < m ? it.inicio : m), inicio), horas: null, base: {}, itens };
  const r = await sb.from('investimentos_estudos').insert({ titulo: modelo.titulo, tipo, dados, area: modelo.area || null }).select('id').single();
  if (r.error) {
    if (faltaScript(r.error)) { avisar('Falta rodar o script 104 no Supabase para guardar os estudos.', true); return; }
    avisar(explicarErro(r.error), true); return;
  }
  location.hash = `#/investimentos/${r.data.id}`;
}

// "A Mentorei hoje": a base de todas as simulações, com os números do Financeiro
function cartaoHoje(x, socia) {
  const b = x.b;
  return `<div class="cartao"><div class="linha"><h3 style="flex:1">A Mentorei hoje: a base de todas as simulações</h3><button class="btn peq" type="button" data-ver-base>De onde vem cada número</button></div>
    <div class="grade g3 mt fn-ind iv-hoje">
      <div class="cartao numero"><b>${reais(b.nivel)}</b><span>faturado nos últimos 12 meses (notas emitidas): ${reais(b.mediaMes)} por mês em média, com janeiro e fevereiro bem mais fracos</span></div>
      <div class="cartao numero"><b>${pctTxt(100 - b.pctImposto - b.pctEntrega, 1)}</b><span>de cada real faturado sobra depois do imposto (${pctTxt(b.pctImposto)}) e do custo de entrega: mentores parceiros, viagens e materiais (${pctTxt(b.pctEntrega)})</span></div>
      <div class="cartao numero"><b>${reais(b.custoEmpresa)}</b><span>de despesas da empresa por mês (média de 6 meses); as contas fixas são ${reais(b.fixoHoje)}</span></div>
      <div class="cartao numero"><b>${reais(b.ticket)}</b><span>de ticket médio por venda (últimos 12 meses, ${x.tk.nVendas} vendas)</span></div>
      ${socia ? `<div class="cartao numero"><b>${reais(b.proLabore)}</b><span>de pró-labore por mês (as três sócias), antes da distribuição</span></div>
      <div class="cartao numero"><b>${reais(b.reservaInicial)}</b><span>no fundo de reserva${b.reservaData ? ` (${dataBR(b.reservaData)})` : ''}${b.fixoHoje ? `: ${(b.reservaInicial / b.fixoHoje).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses de contas fixas` : ''}</span></div>` : ''}
    </div></div>`;
}
function janelaBase(x, socia) {
  const s = simularEstudo(x, { inicio: proximoMes(x.hoje), horizonte: 12, base: {}, itens: [] }, { socia });
  const j = janela('De onde vem cada número', '<div id="iv-base-j"></div>', { largura: 1000 });
  const box = j.corpo.querySelector('#iv-base-j');
  desenharBase(box, x, s, { socia });
  const det = box.querySelector('details'); if (det) det.open = true;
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
      <div class="linha" style="gap:8px;margin-top:6px"><select id="iv-sit" data-busca="nao" aria-label="Situação do estudo" style="width:auto">${Object.entries(SITUACOES).map(([k, [t]]) => `<option value="${k}"${k === e.situacao ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <select id="iv-area" data-busca="nao" aria-label="Área" style="width:auto"><option value="">Área (opcional)</option>${AREAS.map((a) => `<option${a === e.area ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <span class="salvo" id="iv-salvo"></span></div></div>
      <div class="acoes"><button class="btn" type="button" id="iv-excel">Baixar em Excel</button><button class="btn" type="button" id="iv-dup">Duplicar</button>
        <button class="btn pri" type="button" id="iv-aprov">${aprovacao ? 'Ver o pedido de aprovação' : 'Levar para aprovação'}</button>
        <button class="btn perigo" type="button" id="iv-apagar">Apagar</button></div></div>
    ${aprovacao ? `<div class="aviso" style="margin-bottom:12px">Este estudo virou o pedido de aprovação <a href="#/aprovacoes/${aprovacao.id}"><b>${esc(aprovacao.titulo)}</b></a> (${esc({ aberta: 'esperando respostas', em_reuniao: 'na pauta da reunião', aprovada: 'aprovado', nao_aprovada: 'não aprovado', retirada: 'retirado', informada: 'para ciência' }[aprovacao.situacao] || aprovacao.situacao)}). Mudanças aqui não mudam o pedido.</div>` : ''}
    <div class="iv-duas">
      <div class="iv-form" id="iv-form"></div>
      <aside class="iv-lado" id="iv-resumo" aria-live="polite"></aside>
    </div>
    <section class="mt" id="iv-graficos"></section>
    <section class="cartao mt" id="iv-tabela"></section>
    <section class="cartao mt" id="iv-base"></section>`;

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
    form.innerHTML = `
      <div class="cartao"><h3>1. O que é e por quê</h3>
        <div class="campo mt"><label for="iv-porque">Conte em poucas linhas o que vocês querem fazer e o que esperam (opcional)</label>
          <textarea id="iv-porque" rows="3" maxlength="3000" placeholder="Ex.: contratar uma SDR para ligar para as cooperativas e marcar reuniões, liberando as sócias para as propostas.">${esc(dd.porque || '')}</textarea></div></div>

      <div class="cartao mt"><h3>2. Quanto custa</h3>
        <p class="peq apagado">Coloque cada gasto do investimento. A plataforma soma tudo, mês a mês.</p>
        <div class="iv-itens">${custos.map((it) => cartaoItem(it, x, dd)).join('') || '<p class="apagado mt">Nenhum custo ainda.</p>'}</div>
        <div class="linha mt" style="gap:6px"><span class="peq"><b>+ Acrescentar:</b></span>${Object.entries(I.TIPOS_CUSTO).map(([k, t]) => `<button class="btn peq" type="button" data-novo="${k}" title="${esc(t.frase)}">${t.icone} ${esc(t.nome)}</button>`).join('')}</div></div>

      <div class="cartao mt"><h3>3. O que ele traz de volta <span class="peq apagado" style="font-weight:400">(opcional)</span></h3>
        <p class="peq apagado">Se o investimento vai trazer vendas novas ou acabar com algum gasto, coloque aqui para ver em quanto tempo ele se paga. Sem isso, a simulação mostra só o custo e quanto precisaria vender para empatar.</p>
        <div class="iv-itens">${retornos.map((it) => cartaoItem(it, x, dd)).join('')}</div>
        <div class="linha mt" style="gap:6px"><span class="peq"><b>+ Acrescentar:</b></span>${Object.entries(I.TIPOS_RETORNO).map(([k, t]) => `<button class="btn peq" type="button" data-novo="${k}" title="${esc(t.frase)}">${t.icone} ${esc(t.nome)}</button>`).join('')}</div>
        <div class="campo mt" style="max-width:420px"><label for="iv-horas">Horas por mês que ficam livres para as sócias (opcional)</label>
          <input id="iv-horas" type="number" min="0" step="1" inputmode="numeric" value="${dd.horas == null ? '' : esc(dd.horas)}" placeholder="Ex.: 40">
          <small>Não entra no caixa: mostra quanto vale esse tempo pela hora da sócia do Financeiro (${reais(x.b.horaSocia)} por hora).</small></div></div>

      <div class="cartao mt"><h3>4. Como simular</h3>
        <div class="grade g2 mt" style="gap:14px">
          <div class="campo"><label for="iv-inicio">A simulação começa em</label><input id="iv-inicio" type="month" value="${esc(dd.inicio)}"></div>
          <div class="campo"><span class="rotulo">Olhar por</span><div class="chips" role="group" aria-label="Por quanto tempo olhar">${HORIZONTES.map(([n, t]) => `<button type="button" class="btn peq${Number(dd.horizonte) === n ? ' pri' : ''}" data-horizonte="${n}">${t}</button>`).join('')}</div></div>
        </div>
        <fieldset class="iv-jeito mt"><legend class="rotulo">Faturamento previsto da Mentorei (sem o investimento)</legend>
          ${[['ritmo', 'No ritmo de hoje', `os ${reais(x.b.nivel)} dos últimos 12 meses, divididos pelos meses do jeito que costumam cair (janeiro e fevereiro fracos), nunca menos do que já está contratado`],
            ['crescimento', 'Crescendo por ano', 'o ritmo de hoje com um crescimento por ano que vocês escolhem'],
            ['contratado', 'Só o que já está contratado', 'o jeito mais cauteloso: só planos das turmas e mentorias e vendas fechadas']].map(([k, t, f]) => `
            <label class="iv-op"><input type="radio" name="iv-jeito" value="${k}"${(dd.base.jeito || 'ritmo') === k ? ' checked' : ''}><span><b>${t}</b><br><small class="apagado">${f}</small></span></label>`).join('')}
          <div class="campo" id="iv-cresc-box" style="max-width:220px;margin:4px 0 0 28px"${(dd.base.jeito || 'ritmo') === 'crescimento' ? '' : ' hidden'}><label for="iv-cresc">Crescimento por ano (%)</label>
            <input id="iv-cresc" type="number" step="0.5" value="${dd.base.crescimento == null ? 10 : esc(dd.base.crescimento)}"><small>2026 cresceu ${pctTxt(crescimentoDoAno(x), 1)} sobre 2025 até aqui.</small></div>
        </fieldset>
        <details class="mt" id="iv-ajustes"${(I.baseDoEstudo(x.b, dd.base).mudou || []).filter((k) => !['jeito', 'crescimento'].includes(k)).length ? ' open' : ''}><summary><b>Mudar algum número da base nesta simulação</b> <span class="peq apagado">(só vale para este estudo)</span></summary>
          <div class="grade g3 mt" style="gap:12px">${camposBase(x, dd, socia)}</div>
          <button class="btn peq mt" type="button" id="iv-volta-base">Voltar aos números do Financeiro</button></details></div>`;
  };

  // ---- resultados ----
  let ultimo = null;
  const atualizar = () => {
    ultimo = simularEstudo(x, e.dados, { socia });
    desenharResumo(el.querySelector('#iv-resumo'), ultimo, { socia, e, x });
    desenharGraficos(el.querySelector('#iv-graficos'), ultimo, { socia });
    desenharTabela(el.querySelector('#iv-tabela'), ultimo, { socia });
    desenharBase(el.querySelector('#iv-base'), x, ultimo, { socia });
    // o custo de cada cartão, na hora
    for (const it of e.dados.itens) { const alvo = form.querySelector(`[data-total="${it.id}"]`); if (alvo) alvo.innerHTML = totalDoItem(it, ultimo); }
  };
  desenharForm();
  atualizar();

  // ---- leitura dos campos ----
  const valorCampo = (inp) => (inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? (inp.value === '' ? null : Number(inp.value)) : inp.value);
  form.addEventListener('input', (ev) => {
    const t = ev.target;
    const card = t.closest('[data-item]');
    if (card && t.dataset.k) {
      const it = e.dados.itens.find((y) => y.id === card.dataset.item);
      if (!it) return;
      if (t.dataset.k === 'prazo') return;
      it[t.dataset.k] = valorCampo(t);
      if (t.dataset.k === 'inicio') { const av = card.querySelector('[data-antes]'); if (av) av.hidden = !(it.inicio && it.inicio < e.dados.inicio); }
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
      else { if (qt) { qt.disabled = false; qt.focus(); if (!qt.value) { qt.value = it.tipo === 'anual' ? 1 : 12; it[qt.dataset.k] = Number(qt.value); } } }
      mudou(); return;
    }
    if (card && (t.type === 'checkbox' || t.type === 'month' || t.tagName === 'SELECT')) return;   // já tratado no input
    if (t.id === 'iv-inicio' && /^\d{4}-\d{2}$/.test(t.value)) {
      const antes = e.dados.inicio; e.dados.inicio = t.value;
      // itens que começavam junto com a simulação andam junto
      for (const it of e.dados.itens) if (it.inicio === antes) it.inicio = t.value;
      desenharForm(); mudou(); return;
    }
    if (t.name === 'iv-jeito') { e.dados.base.jeito = t.value; form.querySelector('#iv-cresc-box').hidden = t.value !== 'crescimento'; mudou(); }
  });
  form.addEventListener('click', (ev) => {
    const n = ev.target.closest('[data-novo]');
    if (n) {
      const it = novoItem(n.dataset.novo, e.dados.inicio);
      e.dados.itens.push(it); desenharForm(); mudou();
      const campo = form.querySelector(`[data-item="${it.id}"] input[data-k="valor"], [data-item="${it.id}"] input[data-k="salario"]`);
      if (campo) campo.focus();
      return;
    }
    const tirar = ev.target.closest('[data-tirar]');
    if (tirar) { const i = e.dados.itens.findIndex((y) => y.id === tirar.dataset.tirar); if (i >= 0) { e.dados.itens.splice(i, 1); desenharForm(); mudou(); } return; }
    const h = ev.target.closest('[data-horizonte]');
    if (h) { e.dados.horizonte = Number(h.dataset.horizonte); form.querySelectorAll('[data-horizonte]').forEach((b2) => b2.classList.toggle('pri', b2 === h)); mudou(); return; }
    if (ev.target.closest('#iv-volta-base')) { e.dados.base = { jeito: e.dados.base.jeito, crescimento: e.dados.base.crescimento }; desenharForm(); mudou(); }
  });
  // começar depois (sugestão do resumo): todos os itens andam juntos
  el.querySelector('#iv-resumo').addEventListener('click', (ev) => {
    const b2 = ev.target.closest('[data-adiar]');
    if (!b2) return;
    const k = Number(b2.dataset.adiar);
    for (const it of e.dados.itens) if (it.inicio) it.inicio = I.somarMeses(it.inicio, k);
    desenharForm(); mudou();
    avisar(`Pronto: tudo começa ${k} ${k === 1 ? 'mês' : 'meses'} depois.`);
  });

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
    case 'clt': return { ...base, nome: 'Nova pessoa (CLT)', salario: null, vr: null, vt: null, saude: null, outros: null, multa: true, entrada: null, reajuste: REAJUSTE_PADRAO };
    case 'pj': return { ...base, nome: 'Pessoa ou empresa (PJ)', valor: null, entrada: null, reajuste: REAJUSTE_PADRAO };
    case 'mensal': return { ...base, nome: 'Conta por mês', valor: null, entrada: null, reajuste: 0 };
    case 'anual': return { ...base, nome: 'Conta por ano', valor: null, anos: null, reajuste: 0 };
    case 'unico': return { ...base, nome: 'Pagamento', valor: null, parcelas: 1 };
    case 'receita': return { ...base, nome: 'Vendas novas por mês', valor: null, rampa: 3, comissao: 0, reajuste: 0 };
    case 'venda': return { ...base, nome: 'Venda de uma vez', valor: null, parcelas: 1, comissao: 0 };
    case 'economia': return { ...base, nome: 'Conta que deixa de existir', valor: null, reajuste: 0 };
    default: return base;
  }
}

// ---- um cartão por custo ou retorno ----
const campo = (it, k, rotulo, { tipo = 'number', passo = '0.01', ajuda = '', max = null, min = '0', largura = '', placeholder = '' } = {}) => `<div class="campo"${largura ? ` style="max-width:${largura}"` : ''}><label for="f-${it.id}-${k}">${rotulo}</label>
  <input id="f-${it.id}-${k}" data-k="${k}" type="${tipo}"${tipo === 'number' ? ` step="${passo}" min="${min}" inputmode="decimal"` : ''}${max != null ? ` max="${max}"` : ''} value="${it[k] == null ? '' : esc(it[k])}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}>${ajuda ? `<small>${ajuda}</small>` : ''}</div>`;
function prazoHtml(it, rotuloQt = 'meses') {
  const k = it.tipo === 'anual' ? 'anos' : 'meses';
  const tem = Number(it[k]) > 0;
  return `<div class="campo"><label for="f-${it.id}-prazo">Por quanto tempo</label>
    <div class="linha" style="gap:6px;flex-wrap:nowrap"><select id="f-${it.id}-prazo" data-k="prazo" data-busca="nao" style="width:auto"><option value="sempre"${tem ? '' : ' selected'}>Sem prazo</option><option value="prazo"${tem ? ' selected' : ''}>Por um tempo</option></select>
    <input data-k="${k}" type="number" min="1" step="1" inputmode="numeric" aria-label="Quantos ${rotuloQt}" style="max-width:90px" value="${tem ? esc(it[k]) : ''}"${tem ? '' : ' disabled'}><span class="peq">${rotuloQt}</span></div></div>`;
}
function cartaoItem(it, x, dd) {
  const t = I.TIPOS_CUSTO[it.tipo] || I.TIPOS_RETORNO[it.tipo] || { nome: it.tipo, icone: '•' };
  const ret = I.ehRetorno(it);
  const inicio = `<div class="campo"><label for="f-${it.id}-inicio">${['unico', 'venda'].includes(it.tipo) ? (Number(it.parcelas) > 1 ? 'Primeira parcela em' : 'Mês do pagamento') : 'Começa em'}</label><input id="f-${it.id}-inicio" data-k="inicio" type="month" value="${esc(it.inicio || '')}"></div>`;
  const reaj = campo(it, 'reajuste', 'Reajuste por ano (%)', { passo: '0.1', ajuda: it.tipo === 'clt' || it.tipo === 'pj' ? 'Padrão: a inflação esperada para 2027 (5,3%)' : 'Zero = o mesmo valor sempre' });
  let corpo = '';
  switch (it.tipo) {
    case 'clt': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'salario', 'Salário bruto por mês (R$) *')}${campo(it, 'vr', 'Vale-refeição ou alimentação por mês (R$)')}
        ${campo(it, 'vt', 'Vale-transporte: gasto de passagem por mês (R$)', { ajuda: 'A empresa paga só o que passar de 6% do salário' })}${campo(it, 'saude', 'Plano de saúde por mês (R$)')}${campo(it, 'outros', 'Outros benefícios por mês (R$)')}
        ${campo(it, 'entrada', 'Gastos de entrada, uma vez (R$)', { ajuda: 'Computador, recrutamento, acessos' })}${inicio}${prazoHtml(it)}${reaj}</div>
        <label class="linha mt" style="gap:8px"><input type="checkbox" data-k="multa"${it.multa !== false ? ' checked' : ''}> Guardar todo mês para a multa do FGTS se um dia a pessoa sair (40% do FGTS)</label>
        <details class="mt"><summary class="peq"><b>Ver a conta de um mês</b></summary><div data-clt class="mt">${detalheClt(it)}</div></details>`; break;
    case 'pj': case 'mensal': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'valor', `${it.tipo === 'pj' ? 'Valor da nota por mês' : 'Valor por mês'} (R$) *`)}${campo(it, 'entrada', 'Gasto de começo, uma vez (R$)', { ajuda: it.tipo === 'pj' ? 'Ex.: computador, implantação' : 'Ex.: implantação, configuração' })}${inicio}${prazoHtml(it)}${reaj}</div>`; break;
    case 'anual': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'valor', 'Valor por ano (R$) *')}${inicio}${prazoHtml(it, 'anos')}${reaj}</div>`; break;
    case 'unico': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'valor', 'Valor total (R$) *')}${campo(it, 'parcelas', 'Em quantas vezes', { passo: '1', min: '1', ajuda: '1 = à vista' })}${inicio}</div>`; break;
    case 'receita': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'valor', 'Vendas novas por mês, quando estiver rodando (R$) *')}${campo(it, 'rampa', 'Em quantos meses chega nesse valor', { passo: '1', ajuda: 'Começa devagar e cresce até lá (0 = já no 1º mês)' })}
        ${inicio}${prazoHtml(it)}${campo(it, 'comissao', 'Comissão sobre essas vendas (%)', { passo: '0.5' })}${reaj}</div>${custoDaVenda(it, x)}`; break;
    case 'venda': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'valor', 'Valor da venda (R$) *')}${campo(it, 'parcelas', 'Em quantas vezes o cliente paga', { passo: '1', min: '1' })}${inicio}${campo(it, 'comissao', 'Comissão (%)', { passo: '0.5' })}</div>${custoDaVenda(it, x)}`; break;
    case 'economia': corpo = `<div class="grade g3" style="gap:12px">${campo(it, 'valor', 'Quanto deixa de gastar por mês (R$) *')}${inicio}${prazoHtml(it)}${reaj}</div>`; break;
    default: corpo = '';
  }
  return `<div class="iv-item${ret ? ' ret' : ''}" data-item="${it.id}">
    <div class="linha" style="gap:8px"><span class="iv-ic" aria-hidden="true">${t.icone}</span><span class="peq apagado">${esc(t.nome)}</span><span style="flex:1"></span><span class="iv-total" data-total="${it.id}"></span>
      <button class="btn peq" type="button" data-tirar="${it.id}" aria-label="Tirar ${esc(it.nome || t.nome)}">✕</button></div>
    <div class="campo mt"><label for="f-${it.id}-nome" class="sr-only">Nome</label><input id="f-${it.id}-nome" data-k="nome" type="text" maxlength="120" value="${esc(it.nome || '')}" placeholder="Nome (ex.: ${ret ? 'Vendas da SDR' : 'SDR para cooperativas'})" style="font-weight:700"></div>
    ${it.origem ? `<p class="peq apagado" style="margin-top:4px">${esc(it.origem)} · salário de referência do planejamento: troque pelo real</p>` : ''}
    <p class="peq" data-antes style="color:var(--erro);margin-top:4px"${it.inicio && it.inicio < dd.inicio ? '' : ' hidden'}>Começa antes da simulação: os meses antes de ${esc(I.mesTexto(dd.inicio))} não entram na conta.</p>
    <div class="mt">${corpo}</div></div>`;
}
function custoDaVenda(it, x) {
  return `<details class="mt"><summary class="peq">Cada real dessa venda paga <b>${pctTxt(it.imposto ?? x.b.pctImpostoNovo, 2)}</b> de Simples e <b>${pctTxt(it.entrega ?? x.b.pctEntrega, 2)}</b> de custo de entrega${Number(it.comissao) ? ` + ${pctTxt(it.comissao)} de comissão` : ''}. <u>Mudar</u></summary>
    <div class="grade g3 mt" style="gap:12px">${campo(it, 'imposto', 'Imposto sobre essa venda (%)', { passo: '0.01', placeholder: String(x.b.pctImpostoNovo), ajuda: `Vazio = ${pctTxt(x.b.pctImpostoNovo, 1)}, a faixa ${x.b.faixa.faixa} do Simples da FSK (cada real a mais paga a alíquota cheia da faixa)` })}
      ${campo(it, 'entrega', 'Custo para entregar (%)', { passo: '0.01', placeholder: String(x.b.pctEntrega), ajuda: `Vazio = ${pctTxt(x.b.pctEntrega)}, o que as vendas de hoje gastam com mentores parceiros, viagens e materiais` })}</div></details>`;
}
function detalheClt(it) {
  const c = I.custoClt({ salario: it.salario, vr: it.vr, vt: it.vt, saude: it.saude, outros: it.outros, multa: it.multa !== false, inssPct: it.inss });
  if (!c.salario) return '<p class="peq apagado">Coloque o salário para ver a conta.</p>';
  const l = (t, v, a = '') => `<tr><td>${t}${a ? `<br><small class="apagado">${a}</small>` : ''}</td><td class="fn-num" style="text-align:right">${centavos(v)}</td></tr>`;
  return `<div class="tabela"><table><tbody>
    ${l('Salário bruto', c.salario)}
    ${l('13º salário guardado no mês', c.decimo, '1/12 do salário')}
    ${l('Férias + 1/3 guardados no mês', c.ferias, '1/12 do salário + o terço')}
    ${l('FGTS', c.fgts, '8% do salário, do 13º e das férias')}
    ${c.multa ? l('Reserva para a multa do FGTS', c.multa, '40% do FGTS, se a pessoa sair sem justa causa') : ''}
    ${c.vr ? l('Vale-refeição ou alimentação', c.vr) : ''}${c.vt || Number(it.vt) ? l('Vale-transporte (parte da empresa)', c.vt, `o que passa de 6% do salário (${centavos(c.salario * 0.06)})`) : ''}
    ${c.saude ? l('Plano de saúde', c.saude) : ''}${c.outros ? l('Outros benefícios', c.outros) : ''}
    <tr class="fn-forte"><td>Custo da pessoa por mês</td><td class="fn-num" style="text-align:right">${centavos(c.total)}</td></tr>
  </tbody></table></div>
  <p class="peq apagado mt">${c.fator ? `${String(c.fator).replace('.', ',')} vezes o salário. ` : ''}No Simples Nacional (Anexo III, o da Mentorei) o INSS da empresa já está dentro do DAS: não há 20% por fora. O 13º e as férias são pagos de uma vez, mas aqui entram aos pouquinhos, todo mês, para não ter surpresa.</p>`;
}
function totalDoItem(it, s) {
  const ls = s.sim.linhas;
  const tot = F.soma(ls, (l) => l.porItem[it.id] || 0);
  const ret = I.ehRetorno(it);
  if (!ls.some((l) => (l.porItem[it.id] || 0) !== 0)) return '<span class="peq apagado">—</span>';
  const ctx = { pctImpostoNovo: s.base.pctImpostoNovo, pctEntrega: s.base.pctEntrega };
  // por mês: o 1º mês da pessoa, do PJ ou da conta (sem a entrada); nas vendas, o mês em que já chegou no valor cheio
  let porMes = null;
  if (I.ehRecorrente(it)) porMes = I.valorDoItem(it, it.inicio, ctx).recorrente;
  else if (it.tipo === 'receita') porMes = I.valorDoItem({ ...it, rampa: 0 }, it.inicio, ctx).liquido;
  else if (it.tipo === 'economia') porMes = Number(it.valor) || 0;
  const periodo = HORIZONTES.find(([n]) => n === ls.length)?.[1] || `${ls.length} meses`;
  return `<span class="peq"${ret ? ' title="Já sem o imposto, o custo de entrega e a comissão"' : ''}>${porMes ? `<b>${reais(porMes)}</b> por mês${ret && it.tipo === 'receita' ? ' líquido' : ''} · ` : ''}${ret ? 'volta' : 'custa'} <b>${reais(tot)}</b> em ${periodo}</span>`;
}
function camposBase(x, dd, socia) {
  const b = x.b, a = dd.base || {};
  const c = (k, rot, padrao, { passo = '0.01', ajuda = '' } = {}) => `<div class="campo"><label for="b-${k}">${rot}</label><input id="b-${k}" data-base="${k}" type="number" step="${passo}" value="${a[k] == null ? '' : esc(a[k])}" placeholder="${esc(String(padrao))}"><small>Do Financeiro: <b>${k.startsWith('pct') ? pctTxt(padrao) : reais(padrao)}</b>${ajuda ? ` · ${ajuda}` : ''}</small></div>`;
  return [
    c('nivel', 'Faturamento de 12 meses (R$)', b.nivel, { passo: '1000' }),
    c('pctImposto', 'Imposto sobre o faturamento (%)', b.pctImposto),
    c('pctImpostoNovo', 'Imposto sobre venda nova (%)', b.pctImpostoNovo, { ajuda: `faixa ${b.faixa.faixa} do Simples` }),
    c('pctEntrega', 'Custo de entrega (%)', b.pctEntrega),
    c('custoEmpresa', 'Despesas da empresa por mês (R$)', b.custoEmpresa, { passo: '100' }),
    c('ticket', 'Ticket médio por venda (R$)', b.ticket, { passo: '1000' }),
    socia ? c('reservaInicial', 'Dinheiro guardado hoje (R$)', b.reservaInicial, { passo: '1000', ajuda: 'o fundo de reserva' }) : '',
    socia ? `<div class="campo"><label for="b-colchaoMeses">Colchão de segurança (meses de contas fixas)</label><input id="b-colchaoMeses" data-base="colchaoMeses" type="number" step="1" min="0" value="${a.colchaoMeses == null ? '' : esc(a.colchaoMeses)}" placeholder="3"><small>Padrão: <b>3 meses</b> das contas fixas (as de hoje + as do investimento)</small></div>` : '',
  ].join('');
}

// ---------- o resumo ao lado ----------
function desenharResumo(box, s, { socia, e, x }) {
  const r = s.sim.resumo, b = s.base;
  const v = r.veredito;
  const anos = HORIZONTES.find(([n]) => n === r.meses)?.[1] || `${r.meses} meses`;
  if (!r.temCusto && !r.temRetorno) {
    box.innerHTML = '<div class="cartao iv-vered neutro"><h3>Coloque os custos</h3><p class="mt">Assim que entrar o primeiro valor, aparece aqui quanto pesa, se cabe no caixa e em quanto tempo se paga.</p></div>';
    return;
  }
  const n = (valor, rotulo, extra = '') => `<div class="iv-n"><b>${valor}</b><span>${rotulo}</span>${extra ? `<small>${extra}</small>` : ''}</div>`;
  const horas = Number(e.dados.horas) > 0 ? Number(e.dados.horas) : 0;
  box.innerHTML = `
    <div class="cartao iv-vered ${COR_VEREDITO[v.cor] || 'neutro'}"><span class="selo ${COR_VEREDITO[v.cor] || 'neutro'}">${v.cor === 'ok' ? '✓' : v.cor === 'ruim' ? '✕' : '!'} ${esc(v.titulo)}</span>
      <p class="mt">${esc(v.texto)}</p>
      ${s.melhor ? `<p class="mt iv-dica">💡 Começando <b>${s.melhor.meses} ${s.melhor.meses === 1 ? 'mês' : 'meses'} depois</b> (${esc(I.mesTexto(s.melhor.inicio, true))}), o resultado passa a ser <b>“${esc(s.melhor.titulo)}”</b>. <button class="btn peq" type="button" data-adiar="${s.melhor.meses}">Começar em ${esc(I.mesTexto(s.melhor.inicio))}</button></p>` : ''}</div>
    <div class="cartao mt"><h3>Quanto custa</h3>
      <div class="iv-ns mt">
        ${r.custoMes ? n(reais(r.custoMes), 'por mês', 'pessoas, PJ e contas mensais (1º ano)') : ''}
        ${r.custoUnico ? n(reais(r.custoUnico), 'de uma vez', 'entradas, cursos, compras, anuidades') : ''}
        ${n(reais(r.custoAno1), 'no 1º ano')}
        ${n(reais(r.custoTotal), `em ${anos}`)}
      </div></div>
    <div class="cartao mt"><h3>${r.temRetorno ? 'Se paga?' : 'Para empatar'}</h3>
      ${r.temRetorno ? `<p class="mt">${r.payback ? (r.payback.desdeOComeco ? '<b>Se paga desde o começo</b>: o que volta já é maior que o custo.' : `<b>Se paga em ${r.payback.meses} meses</b> (${esc(I.mesTexto(r.payback.mes, true))}). Até lá, o investimento chega a ${reais(-r.menorAcumulado)} no vermelho (${esc(I.mesTexto(r.mesMenorAcumulado))}).`) : `<b>Não se paga em ${anos}</b>: volta ${reais(r.retornoTotal)} (já sem imposto e entrega) para ${reais(r.custoTotal)} de custo.`}</p>
        <p class="peq apagado mt">Resultado do investimento em ${anos}: <b style="color:${r.resultado >= 0 ? 'var(--ok)' : 'var(--erro)'}">${sinal(r.resultado)}</b>.</p>` : ''}
      ${r.vendaParaEmpatarMes || r.vendaParaEmpatarTotal ? `<p class="mt">${r.temRetorno ? 'Para empatar só com vendas, precisaria' : 'Para se pagar, o investimento precisa'} trazer ${r.vendaParaEmpatarMes ? `<b>${reais(r.vendaParaEmpatarMes)} por mês</b> em vendas novas (paga o custo de todo mês)` : `<b>${reais(r.vendaParaEmpatarTotal)}</b> em vendas novas em ${anos}`}.${vendasTexto(r, anos, b.ticket) ? ` Para pagar tudo em ${anos}${r.custoUnico ? ', inclusive o de uma vez' : ''}: ${vendasTexto(r, anos, b.ticket)}.` : ''}</p>
        <p class="peq apagado mt">De cada real vendido sobram ${pctTxt(r.sobraDeCadaReal, 1)} depois do Simples (${pctTxt(b.pctImpostoNovo, 1)}) e da entrega (${pctTxt(b.pctEntrega)}).</p>` : ''}
      ${horas ? `<p class="mt">Libera <b>${horas} horas por mês</b> das sócias: pela hora da sócia do Financeiro (${reais(b.horaSocia)}), esse tempo vale <b>${reais(horas * b.horaSocia)} por mês</b>. Não entra no caixa: vira dinheiro se esse tempo for usado para vender ou atender.</p>` : ''}</div>
    <div class="cartao mt"><h3>Na sobra da Mentorei</h3>
      <p class="peq apagado">Sobra = faturamento − imposto − entrega − despesas da empresa${socia ? ', antes do pró-labore' : ''}. Média por mês em ${anos}:</p>
      <div class="iv-ns mt">${n(reais(r.sobraMesSem), 'sem o investimento')}${n(reais(r.sobraMesCom), 'com o investimento', r.pctSobra == null ? '' : `<span style="color:${r.pctSobra >= 0 ? 'var(--ok)' : 'var(--erro)'}">${r.pctSobra > 0 ? '+' : ''}${pctTxt(r.pctSobra, 1)}</span>`)}</div>
      ${r.equilibrioSem ? `<p class="peq mt">Faturamento mínimo por mês para pagar ${socia ? 'as contas e o pró-labore' : 'as contas da empresa'}: <b>${reais(r.equilibrioSem)}</b>${r.custoMes ? ` → <b>${reais(r.equilibrioCom)}</b> com o investimento` : ''}.</p>` : ''}</div>
    ${socia && r.partes ? `<div class="cartao mt"><h3>Para cada sócia <span class="peq apagado" style="font-weight:400">(só as sócias veem)</span></h3>
      <p class="peq apagado">Na distribuição (depois do pró-labore e dos 10% do caixa), em média por mês em ${anos}:</p>
      <div class="tabela mt"><table><tbody>${r.partes.map((p) => `<tr><td>${esc(primeiro(p.nome))} (${pctTxt(p.pct, 0)})</td><td class="fn-num" style="text-align:right;color:${p.porMes >= 0 ? 'var(--ok)' : 'var(--erro)'}"><b>${sinal(p.porMes)}</b> por mês</td></tr>`).join('')}</tbody></table></div>
      <p class="peq mt">Dinheiro guardado (fundo de reserva): começa em ${reais(r.reservaInicial)}; o menor valor ${r.menorReservaCom.mes ? `com o investimento é <b style="color:${r.menorReservaCom.v < 0 ? 'var(--erro)' : 'inherit'}">${reais(r.menorReservaCom.v)}</b> em ${esc(I.mesTexto(r.menorReservaCom.mes))} (sem ele, ${reais(r.menorReservaSem.v)})` : '—'}.</p></div>` : ''}`;
}

// ---------- gráficos ----------
function desenharGraficos(box, s, { socia }) {
  const r = s.sim.resumo, ls = s.sim.linhas;
  if (!r.temCusto && !r.temRetorno) { box.innerHTML = ''; return; }
  const meses = ls.map((l) => l.mes);
  box.innerHTML = `<div class="grade g2">
    <div class="cartao"><h3>${socia ? 'Dinheiro guardado da Mentorei' : 'Sobra da Mentorei por mês'}</h3>
      <p class="peq apagado">${socia ? 'Fundo de reserva mês a mês: recebe 10% do líquido de cada mês bom e cobre os meses no vermelho (as sócias continuam com o pró-labore). A linha tracejada é o colchão de segurança.' : 'Faturamento previsto − imposto − entrega − despesas da empresa, mês a mês.'}</p>
      <div class="iv-graf" id="iv-g1"></div></div>
    <div class="cartao"><h3>${r.temRetorno ? 'O investimento se paga?' : 'Quanto o investimento já custou'}</h3>
      <p class="peq apagado">${r.temRetorno ? 'Soma, mês a mês, do que volta (já sem imposto e entrega) menos o que custa. Quando passa do zero, se pagou.' : 'Soma do custo do investimento, mês a mês.'}</p>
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
    return `<tr><td><b>${maiuscula(I.mesTexto(l.mes))}</b>${p && p.usou === 'contratado' && s.base.jeito !== 'contratado' ? '<br><small class="apagado">já contratado</small>' : ''}</td>${td(l.receita)}${td(l.sobraSem, { cor: true })}${td(-l.custo, { cor: true })}
      ${r.temRetorno ? td(l.liquido) : ''}${td(l.sobraCom, { cor: true, forte: true })}
      ${socia ? `<td class="fn-num" style="text-align:right;white-space:nowrap">${reais(l.distSem)} → <b>${reais(l.distCom)}</b></td><td class="fn-num" style="text-align:right;white-space:nowrap;${l.reservaCom < l.colchao ? 'color:var(--erro)' : ''}">${reais(l.reservaSem)} → <b>${reais(l.reservaCom)}</b>${l.reservaCom < l.colchao ? '<br><small>abaixo do colchão</small>' : ''}</td>` : ''}</tr>`;
  };
  const total = (doAno, rot) => `<tr class="fn-forte"><td>${rot}</td>${td(F.soma(doAno, (l) => l.receita))}${td(F.soma(doAno, (l) => l.sobraSem), { cor: true })}${td(-F.soma(doAno, (l) => l.custo), { cor: true })}
    ${r.temRetorno ? td(F.soma(doAno, (l) => l.liquido)) : ''}${td(F.soma(doAno, (l) => l.sobraCom), { cor: true })}
    ${socia ? `<td class="fn-num" style="text-align:right;white-space:nowrap">${reais(F.soma(doAno, (l) => l.distSem))} → ${reais(F.soma(doAno, (l) => l.distCom))}</td><td></td>` : ''}</tr>`;
  box.innerHTML = `<h3>Mês a mês</h3>
    <p class="peq apagado">Por competência, como a DRE do Financeiro. Custo e sobra em reais redondos; o Excel tem os centavos.</p>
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
  if (estudos.length < 2) { el.innerHTML = '<div class="aviso">Marque dois ou mais estudos na lista para ver juntos. <a href="#/investimentos">Voltar</a></div>'; return; }
  const inicio = estudos.map((e) => e.dados.inicio).sort()[0];
  const horizonte = Math.max(...estudos.map((e) => Number(e.dados.horizonte) || 36));
  const dados = { inicio, horizonte, base: {}, itens: I.juntarEstudos(estudos), horas: F.soma(estudos, (e) => Number(e.dados.horas) || 0) || null };
  const s = simularEstudo(x, dados, { socia });
  const cada = estudos.map((e) => ({ e, s: simularEstudo(x, e.dados, { socia }) }));
  el.innerHTML = `
    <div class="cab"><div><p class="peq"><a href="#/investimentos">‹ Estudos de investimentos</a></p><h1>${estudos.length} estudos juntos</h1>
      <p class="sub">${estudos.map((e) => esc(e.titulo)).join(' + ')}. Cada um no mês em que começa, com a base do Financeiro (sem as mudanças de cada estudo).</p></div>
      <div class="acoes"><button class="btn" type="button" id="iv-excel">Baixar em Excel</button></div></div>
    <div class="cartao"><h3>Cada um</h3><div class="tabela mt"><table><thead><tr><th>Estudo</th><th>Começa</th><th style="text-align:right">Por mês</th><th style="text-align:right">De uma vez</th><th style="text-align:right">No 1º ano</th><th style="text-align:right">No período</th><th>Se paga?</th><th>Sozinho</th></tr></thead><tbody>
      ${cada.map(({ e, s: si }) => { const rr = si.sim.resumo; return `<tr><td><a href="#/investimentos/${e.id}"><b>${esc(e.titulo)}</b></a></td><td>${esc(I.mesTexto(e.dados.itens.map((it) => it.inicio).filter(Boolean).sort()[0] || e.dados.inicio))}</td>
        <td class="fn-num" style="text-align:right">${rr.custoMes ? reais(rr.custoMes) : '—'}</td><td class="fn-num" style="text-align:right">${rr.custoUnico ? reais(rr.custoUnico) : '—'}</td><td class="fn-num" style="text-align:right">${reais(rr.custoAno1)}</td><td class="fn-num" style="text-align:right">${reais(rr.custoTotal)}</td>
        <td>${rr.payback ? (rr.payback.desdeOComeco ? 'Desde o começo' : `Em ${rr.payback.meses} meses`) : rr.temRetorno ? 'Não no período' : '—'}</td><td><span class="selo ${COR_VEREDITO[rr.veredito.cor]}">${esc(rr.veredito.titulo)}</span></td></tr>`; }).join('')}
    </tbody></table></div></div>
    <div class="iv-duas mt"><div><section id="iv-graficos"></section></div><aside class="iv-lado" id="iv-resumo"></aside></div>
    <section class="cartao mt" id="iv-tabela"></section>`;
  desenharResumo(el.querySelector('#iv-resumo'), { ...s, melhor: null }, { socia, e: { dados }, x });
  desenharGraficos(el.querySelector('#iv-graficos'), s, { socia });
  el.querySelectorAll('#iv-graficos .grade').forEach((g) => { g.classList.remove('g2'); });
  desenharTabela(el.querySelector('#iv-tabela'), s, { socia });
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
