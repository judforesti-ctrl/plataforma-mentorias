// Financeiro → Desempenho (pedido da Viviane pelo WhatsApp, 16/12/2026, repassado pela Juliana): o histórico mensal e anual do
// faturamento (faturamento = NOTA FISCAL EMITIDA, desde a primeira nota do CNPJ) e o painel de performance e previsibilidade:
// evolução mensal e anual, comparativo entre anos, meta × realizado, crescimento, receita contratada a realizar, realizada a
// faturar, faturada a receber, recebida, inadimplência, projeção de fechamento do ano, DRE gerencial mensal e acumulada e fluxo de
// caixa realizado e projetado. Contas em ../desempenho-regras.js (testadas no Node com os dados reais).
// O pró-labore, o resultado depois dele e as despesas pessoais das sócias aparecem só para as sócias (como o Fechamento).
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { dinheiro } from './vendas.js';
import * as F from '../financeiro-regras.js';
import * as D from '../desempenho-regras.js';
import * as R from '../relatorios-financeiros.js';
import { planosRepetidos } from '../relatorios-financeiros.js';

const CHAVE = 'mentorei.desempenho';
const est = (() => {
  const padrao = { ano: null, cnpj: 'todos', impostos: null, retiradas: true, anosClientes: 4, todosClientes: false, busca: '', fluxo: 'p6', fluxoPossiveis: null, fluxoAbertos: [] };
  // o jeito de contar o imposto não fica guardado no aparelho: vale o da empresa (a resposta da Vivi), e a escolha na tela só vale até sair
  try { return { ...padrao, ...JSON.parse(localStorage.getItem(CHAVE) || '{}'), busca: '', impostos: null }; } catch (_) { return padrao; }
})();
const guardar = () => { try { const { busca, impostos, impostosTela, ...resto } = est; localStorage.setItem(CHAVE, JSON.stringify(resto)); } catch (_) { /* sem armazenamento */ } };
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// sem centavos nas tabelas largas (DRE e caixa), para caber na tela
const reais = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }));
const SECOES = [['ds-resumo', 'Resumo'], ['ds-mes', 'Mês a mês'], ['ds-historico', 'Histórico anual'], ['ds-clientes', 'Clientes ano a ano'], ['ds-programas', 'Programas ano a ano'],
  ['ds-dre', 'DRE gerencial'], ['ds-caixa', 'Fluxo de caixa']];
const num = (v, f = dinheiro) => `<td class="fn-num" style="text-align:right">${v == null ? '<span class="apagado">—</span>' : f(v)}</td>`;
const pctTxt = (v) => (v == null ? '—' : `${v > 0 ? '+' : ''}${String(v).replace('.', ',')}%`);
const pctCor = (v) => (v == null ? '' : v >= 0 ? 'color:var(--ok)' : 'color:var(--erro)');
const pctTd = (v) => `<td class="fn-num" style="text-align:right;${pctCor(v)}">${pctTxt(v)}</td>`;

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

export async function abaDesempenho(ctx, d, el, { socia = false } = {}) {
  el.innerHTML = '<p class="carregando">Somando todas as notas fiscais desde a primeira…</p>';
  const [notas, movs, mentores, alocs, emps, opsR, propsR, todasDesp] = await Promise.all([
    lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, cancelada_em').then((r) => (r.error ? lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor') : r)),
    lerTodas('fin_movimentos', 'data, valor, acao, pessoa_id', (q) => q.eq('situacao', 'conciliado').in('acao', ['retirada', 'entrada', 'reserva'])),
    import('./financeiro-mentores.js').then((m) => m.previsaoMentores(d)).catch(() => null),
    // cliente atendido e programa de cada nota importada (script 98; sem ele, vale quem recebeu a nota)
    lerTodas('nota_alocacoes', 'nota_id, empresa_id, programa_nome, valor, conferir'),
    lerTodas('empresas', 'id, nome, razao_social'),
    // vendas fechadas sem plano e propostas em aberto, para o fluxo de caixa por contrato
    sb.from('oportunidades').select('id, empresa_id, titulo, valor, etapa, chance, fechamento_previsto, fechado_em, turma_id, programa_id').in('etapa', ['fechado', 'proposta', 'negociacao']),
    sb.from('propostas').select('oportunidade_id, versao, conteudo->pagamento, conteudo->condicoes'),
    // todas as despesas (o Financeiro lê só os últimos 24 meses): a DRE dos anos de antes usa o histórico da planilha
    lerTodas('fin_despesas', '*'),
  ]).then((r) => r);
  const despesasDre = todasDesp && !todasDesp.error && todasDesp.data.length ? todasDesp.data : d.despesas;
  if (notas.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(notas.error))}</div>`; return; }
  const hoje = hojeISO();
  const anoAtual = Number(hoje.slice(0, 4));
  const repetidos = planosRepetidos(d.planos, d.receber);
  const prazoDe = (l) => Number((d.plano(l.plano_id) || {}).prazo_dias ?? 30);
  const nf = D.faturamentoNF({ notas: notas.data, linhas: d.receber, cnpjDe: d.cnpjDe, ignorarPlanos: repetidos, alocacoes: alocs.error ? [] : alocs.data, programaDe: d.programaDe });
  const empresas = new Map((emps.data || []).map((e) => [e.id, e]));
  const nConferirNotas = alocs.error ? 0 : new Set((alocs.data || []).filter((a) => a.conferir).map((a) => a.nota_id)).size;
  // jeito de contar o imposto na DRE: o escolhido aqui (só nesta tela) > o que a Vivi respondeu (Ajustes / perguntas) > guia paga
  const dreCfg = d.config.dre || {};
  est.impostos = est.impostosTela || dreCfg.imposto || 'guia';
  const parcelamento = { ...D.PARCELAMENTO_PADRAO, ...(dreCfg.parcelamento || {}) };
  const receita = D.situacaoDaReceita({ linhas: d.receber, hoje, cnpjDe: d.cnpjDe, ignorarPlanos: repetidos, prazoDe });
  const retiradas = (movs.data || []).filter((m) => m.acao === 'retirada').map((m) => ({ data: m.data, valor: -Number(m.valor), pessoa_id: m.pessoa_id || null }));
  const propostas = (propsR && propsR.data || []).map((p) => ({ oportunidade_id: p.oportunidade_id, versao: p.versao, conteudo: { pagamento: p.pagamento, condicoes: p.condicoes } }));
  const outrasEntradas = (movs.data || []).filter((m) => m.acao === 'entrada').map((m) => ({ data: m.data, valor: Number(m.valor) }));
  const reserva = (movs.data || []).filter((m) => m.acao === 'reserva').map((m) => ({ data: m.data, valor: -Number(m.valor) }));
  const anos = [...new Set(nf.itens.map((x) => Number(x.data.slice(0, 4))))].concat(anoAtual).filter((a, i, l) => l.indexOf(a) === i).sort();
  if (!est.ano || !anos.includes(Number(est.ano))) est.ano = anoAtual;
  const primeiroMesDespesas = despesasDre.reduce((m, x) => (x.data && (!m || x.data < m) ? x.data : m), null)?.slice(0, 7) || null;
  const dobro = D.despesasEmDobro(d.despesas);
  const metaDe = (m) => { const x = d.meses.find((y) => y.mes === m); return x && x.meta != null ? Number(x.meta) : null; };
  const nomeEmp = (id) => (id ? (empresas.get(id) || d.empresa(id)).nome : 'Sem cliente');
  const razaoEmp = (id) => (id ? (empresas.get(id) || d.empresa(id) || {}).razao_social || '' : '');
  const linkEmp = (id) => (id ? `<a href="#/vendas/empresa/${id}/historico" title="Ver todo o histórico do cliente">${esc(nomeEmp(id))}</a>` : 'Sem cliente');
  // cliente com o nome fantasia e, embaixo, a razão social (como sai na nota fiscal; pedido da Viviane, 17/12/2026)
  const clienteCompleto = (id) => (id ? `${linkEmp(id)}${razaoEmp(id) ? `<br><small class="apagado">${esc(razaoEmp(id))}</small>` : '<br><small style="color:var(--erro)">sem razão social no cadastro · <a href="#/clientes/' + id + '">completar</a></small>'}` : 'Sem cliente');
  const nomeCnpj = (k) => (k === 'todos' ? 'Os dois CNPJs' : esc(d.cnpjs[k].apelido || d.cnpjs[k].nome));
  const proLabore = Object.values(F.custos(d.config).pro_labore || {}).reduce((a, x) => a + Number(x || 0), 0);

  const desenhar = () => {
    const ano = Number(est.ano);
    const cnpj = est.cnpj;
    const pm = D.porMes(nf.itens, cnpj);
    const am = D.anoMesAMes(nf.itens, { ano, hoje, cnpj, metaDe: cnpj === 'todos' ? metaDe : () => null });
    const hist = D.historicoAnual(nf.itens, { hoje, cnpj });
    const hAno = hist.find((h) => h.ano === ano) || { total: 0, notas: 0, clientes: 0 };
    const hAnt = hist.find((h) => h.ano === ano - 1);
    const metas = am.map((x) => x.meta).filter((v) => v != null);
    const proj = D.projecaoDoAno({ itens: nf.itens, receita, ano, hoje, cnpj, metas: cnpj === 'todos' ? metas : [] });
    const so = (l) => (cnpj === 'todos' ? l : l.filter((x) => x.cnpj === cnpj));
    const recMes = D.recebidoPorMes(receita.recebido, cnpj);
    const recebidoAno = D.soma([...recMes].filter(([m]) => m.startsWith(`${ano}-`)), ([, v]) => v);
    const tot = (l) => D.soma(so(l), (x) => x.valor);
    const comparacao = ano === anoAtual ? hAno.crescMesmoPeriodo : hAno.cresc;
    const metaAno = metas.length && cnpj === 'todos' ? D.soma(metas) : null;
    const maxMes = Math.max(1, ...am.map((x) => Math.max(x.valor || 0, x.anoAnterior || 0, x.meta || 0)));

    el.innerHTML = `
      <div class="linha ag-filtros" style="margin-bottom:12px">
        <select id="ds-ano" aria-label="Ano" data-busca="nao">${anos.slice().reverse().map((a) => `<option value="${a}"${a === ano ? ' selected' : ''}>${a}${a === anoAtual ? ' (até hoje)' : ''}</option>`).join('')}</select>
        <select id="ds-cnpj" aria-label="CNPJ" data-busca="nao">${['todos', 'principal', 'outro'].map((k) => `<option value="${k}"${k === cnpj ? ' selected' : ''}>${nomeCnpj(k)}</option>`).join('')}</select>
        <span style="flex:1"></span>
        <button class="btn peq" type="button" id="ds-excel">Baixar em Excel</button></div>
      <nav class="linha" style="gap:6px;flex-wrap:wrap;margin-bottom:12px" aria-label="Partes do desempenho">${SECOES.map(([id, t]) => `<button class="btn peq" type="button" data-ir="${id}">${t}</button>`).join('')}</nav>
      ${repetidos.size ? `<div class="aviso" style="margin-bottom:12px">Estes planos estão lançados <b>duas vezes</b> (mesmo cliente, mesmas parcelas e valores): ${[...repetidos].map(([a, b]) => `<b>${esc(d.plano(a).titulo || 'plano')}</b> repete <b>${esc(d.plano(b).titulo || 'plano')}</b> (${esc(nomeEmp(d.plano(a).empresa_id))})`).join('; ')}. Aqui contei só um. Apague o repetido em <a href="#/financeiro/planos">Turmas e mentorias</a> para todas as abas ficarem certas.</div>` : ''}

      <section id="ds-resumo">
        <div class="grade g4">
          <div class="cartao numero destaque"><b>${dinheiro(hAno.total)}</b><span>faturado em ${ano}${ano === anoAtual ? ' até hoje' : ''} (notas emitidas) · ${hAno.notas} nota${hAno.notas === 1 ? '' : 's'} · ${hAno.clientes} cliente${hAno.clientes === 1 ? '' : 's'}</span></div>
          <div class="cartao numero"><b style="${pctCor(comparacao)}">${pctTxt(comparacao)}</b><span>${ano === anoAtual ? `sobre o mesmo período de ${ano - 1} (${dinheiro(hAno.mesmoPeriodo)})` : hAnt ? `sobre ${ano - 1} (${dinheiro(hAnt.total)})` : 'primeiro ano com notas'}</span></div>
          <div class="cartao numero"><b>${metaAno ? `${String(D.pct(hAno.total, metaAno)).replace('.', ',')}%` : '—'}</b><span>${metaAno ? `da meta de ${ano} (${dinheiro(metaAno)})` : `sem meta cadastrada para ${ano}${cnpj !== 'todos' ? ' (a meta é dos dois CNPJs)' : ''}`}</span></div>
          <div class="cartao numero"><b>${dinheiro(proj.contratado)}</b><span>${proj.fechado ? `fechamento de ${ano}` : `projeção de fechamento de ${ano} pelo contratado${proj.ritmo ? ` · pelo ritmo do ano: ${dinheiro(proj.ritmo)}` : ''}${metaAno ? ` · ${String(proj.pctMeta).replace('.', ',')}% da meta` : ''}`}</span></div>
          <div class="cartao numero"><b>${dinheiro(recebidoAno)}</b><span>recebido em ${ano} (pela data do recebimento)</span></div>
          <div class="cartao numero"><b>${dinheiro(tot(receita.contratado))}</b><span>contratado a realizar (módulos e parcelas à frente) · <a href="#" data-ir="ds-caixa">ver por cliente no fluxo de caixa</a></span></div>
        </div>
        <p class="peq apagado mt">As notas emitidas esperando pagamento (contas a receber) ficam só em <a href="#/financeiro/receber">A receber</a>.</p>
        <p class="peq apagado mt">Faturamento = <b>nota fiscal emitida</b>, pela data da nota: até ${dataBR(nf.corte)}, as notas importadas da Contabilizei (desde a primeira, em ${dataBR(nf.itens[0] ? nf.itens[0].data : nf.corte)}); depois, as notas marcadas como emitidas no Financeiro (dos dois CNPJs). Permuta e plano sem nota fiscal não contam.</p>
      </section>

      <section id="ds-mes" class="cartao mt"><h3>${ano} mês a mês: realizado, ano anterior e meta</h3>
        ${graficoMeses(am, maxMes, ano)}
        <p class="peq apagado"><span class="pv-leg"></span> ${ano} · <span class="pv-leg pv-est"></span> ${ano - 1} · traço vermelho = meta do mês</p>
        <div class="tabela mt ds-compacta"><table><thead><tr><th>Mês</th><th style="text-align:right">${ano}</th><th style="text-align:right">${ano - 1}</th><th style="text-align:right">Cresc. sobre ${ano - 1}</th><th style="text-align:right">Cresc. sobre o mês anterior</th><th style="text-align:right">Meta</th><th style="text-align:right">% da meta</th><th style="text-align:right">Acumulado ${ano}</th><th style="text-align:right">Acumulado ${ano - 1}</th></tr></thead><tbody>
          ${am.map((x) => `<tr><td><b>${maiuscula(F.nomeMes(x.mes, true))}</b>${x.parcial ? '<br><small class="apagado">até hoje</small>' : ''}</td>${num(x.valor)}${num(x.anoAnterior)}${pctTd(x.crescAno)}${pctTd(x.crescMes)}${num(x.meta)}
            <td class="fn-num" style="text-align:right;${x.pctMeta == null ? '' : x.pctMeta >= 100 ? 'color:var(--ok)' : 'color:var(--erro)'}">${x.pctMeta == null ? '—' : `${String(x.pctMeta).replace('.', ',')}%`}</td>${num(x.acumulado)}${num(x.valor == null ? null : x.acumuladoAnterior)}</tr>`).join('')}
          <tr class="fn-forte"><td>Total</td>${num(hAno.total)}${num(hAnt ? hAnt.total : null)}${pctTd(hAno.cresc)}<td></td>${num(metaAno)}<td class="fn-num" style="text-align:right">${metaAno ? `${String(D.pct(hAno.total, metaAno)).replace('.', ',')}%` : '—'}</td><td></td><td></td></tr>
        </tbody></table></div>
        ${proj.fechado ? '' : `<div class="cartao mt" style="background:var(--faixa);box-shadow:none"><h4 style="margin:0">Projeção de fechamento de ${ano}</h4>
          <div class="tabela mt"><table><tbody>
            <tr><td>Faturado até hoje (notas emitidas)</td>${num(proj.realizado)}</tr>
            <tr><td>+ Já aconteceu e falta emitir a nota (data em ${ano})</td>${num(proj.aFaturar)}</tr>
            <tr><td>+ Contratado com data até 31/12</td>${num(proj.contratadoAno)}</tr>
            <tr class="fn-forte"><td>= Fechamento pelo contratado</td>${num(proj.contratado)}</tr>
            <tr><td>Fechamento pelo ritmo do ano (faturado ÷ dias que passaram × dias do ano)</td>${num(proj.ritmo)}</tr>
            ${metaAno ? `<tr><td>Meta do ano</td>${num(metaAno)}</tr><tr><td>Falta para a meta (pelo contratado)</td>${num(proj.falta)}</tr>` : ''}
          </tbody></table></div></div>`}
      </section>

      <section id="ds-historico" class="cartao mt"><h3>Histórico anual desde a primeira nota</h3>
        <div class="fn-barras mt">${hist.map((h) => { const max = Math.max(1, ...hist.map((y) => y.total)); return `
          <button type="button" class="fn-barra${h.ano === ano ? ' atual' : ''}" data-ano="${h.ano}" title="Ver ${h.ano}">
            <span>${h.ano}${h.parcial ? ' (até hoje)' : ''}</span><span class="fn-trilho"><i style="width:${Math.round(h.total / max * 100)}%"></i></span>
            <span class="fn-v">${dinheiro(h.total)} <small style="${pctCor(h.parcial ? h.crescMesmoPeriodo : h.cresc)}">${(h.parcial ? h.crescMesmoPeriodo : h.cresc) == null ? '' : pctTxt(h.parcial ? h.crescMesmoPeriodo : h.cresc)}</small></span></button>`; }).join('')}</div>
        <div class="tabela mt"><table><thead><tr><th>Ano</th><th style="text-align:right">Faturado</th><th style="text-align:right">Crescimento</th><th style="text-align:right">Notas</th><th style="text-align:right">Clientes</th><th style="text-align:right">Valor médio por nota</th>${cnpj === 'todos' ? '<th style="text-align:right">Planilha de controle (Excel)</th>' : ''}</tr></thead><tbody>
          ${hist.slice().reverse().map((h) => { const pl = D.soma(d.meses.filter((m) => m.mes.startsWith(`${h.ano}-`) && m.faturado_planilha != null), (m) => m.faturado_planilha); const temPl = d.meses.some((m) => m.mes.startsWith(`${h.ano}-`) && m.faturado_planilha != null);
            return `<tr><td><b>${h.ano}</b>${h.parcial ? '<br><small class="apagado">até hoje</small>' : ''}</td>${num(h.total)}<td class="fn-num" style="text-align:right;${pctCor(h.parcial ? h.crescMesmoPeriodo : h.cresc)}">${pctTxt(h.parcial ? h.crescMesmoPeriodo : h.cresc)}${h.parcial && h.crescMesmoPeriodo != null ? '<br><small class="apagado">mesmo período</small>' : ''}</td>
            <td class="fn-num" style="text-align:right">${h.notas}</td><td class="fn-num" style="text-align:right">${h.clientes}</td>${num(h.ticket)}${cnpj === 'todos' ? num(temPl ? pl : null) : ''}</tr>`; }).join('')}
        </tbody></table></div>
        ${cnpj === 'todos' ? `<p class="peq apagado">A planilha de controle soma pela data do serviço (e vai até ${F.nomeMes(d.meses.filter((m) => m.faturado_planilha != null).map((m) => m.mes).sort().pop() || '2026-10')}); aqui vale a data da nota. Por isso os números do mesmo ano podem ser diferentes.</p>` : ''}
        <h4 class="mt">Comparativo entre os anos, mês a mês</h4>
        ${matriz(D.matrizAnos(nf.itens, { hoje, cnpj, anos: hist.map((h) => h.ano) }).reverse())}
      </section>

      <section id="ds-clientes" class="cartao mt"><div class="linha"><h3 style="flex:1">Faturamento por cliente, ano a ano</h3>
          <select id="ds-anos-cli" aria-label="Quantos anos" data-busca="nao">${[[4, 'Últimos 4 anos'], [6, 'Últimos 6 anos'], [99, 'Desde 2019']].map(([n, t]) => `<option value="${n}"${n === Number(est.anosClientes) ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <input id="ds-busca" type="search" placeholder="Procurar cliente" value="${esc(est.busca)}" style="max-width:220px"></div>
        <div id="ds-tab-clientes"></div>
        <p class="peq apagado">Cliente = <b>quem foi atendido</b>, mesmo quando a nota foi emitida para outro (o Sescoop ou o Instituto Cresol, que pagam pelas cooperativas). Cada nota fica com o cliente e o programa escolhidos em <a href="#/financeiro/notas">Notas fiscais</a>; uma nota pode ser dividida entre várias cooperativas.${nConferirNotas ? ` <b>${nConferirNotas} nota${nConferirNotas === 1 ? '' : 's'} com dúvida</b>: <a href="#/financeiro/notas/conferir">conferir</a>.` : ''}</p>
      </section>

      <section id="ds-programas" class="cartao mt"><div class="linha"><h3 style="flex:1">Faturamento por programa, ano a ano</h3>
          <input id="ds-busca-prog" type="search" placeholder="Procurar programa" style="max-width:220px"></div>
        <div id="ds-tab-programas"></div>
        <p class="peq apagado">O programa de cada nota: o escolhido na emissão da nota (ou no plano da turma ou mentoria); nas notas antigas, o que a descrição da nota diz. Para mudar, use <a href="#/financeiro/notas">Notas fiscais</a> → Alocar.</p>
      </section>

      <section id="ds-dre" class="cartao mt"></section>
      <section id="ds-caixa" class="cartao mt"></section>
      <details class="cartao mt"><summary><b>Como cada número é calculado</b></summary><ul class="peq" style="margin:8px 0 0 18px">
        <li><b>Faturamento</b>: nota fiscal emitida, pela data da nota. Até ${dataBR(nf.corte)}, as notas importadas da Contabilizei; depois, o que o Financeiro marca como "Nota emitida" (dos dois CNPJs; o CNPJ novo emite pela prefeitura e entra sempre pelo Financeiro). Permuta e plano sem nota fiscal não contam.</li>
        <li><b>Crescimento</b>: o mês contra o mesmo mês do ano anterior e contra o mês anterior. No ano que ainda não acabou, o ano contra o mesmo período do ano anterior (até o mesmo dia).</li>
        <li><b>Meta</b>: as metas mensais de Ajustes (dos dois CNPJs juntos).</li>
        <li><b>Contratado a realizar</b>: módulos e parcelas dos planos com data à frente. <b>Realizado a faturar</b>: já aconteceu e falta a nota. <b>Faturado a receber</b>: nota emitida e não recebida (vencida = passou do vencimento). <b>Recebido</b>: pela data em que entrou.</li>
        <li><b>Inadimplência</b>: o vencido ÷ tudo o que está a receber (e ÷ o faturado dos últimos 12 meses).</li>
        <li><b>Projeção de fechamento</b>: faturado até hoje + o que aconteceu e falta a nota + o contratado até 31/12. "Pelo ritmo" = faturado ÷ dias que passaram × dias do ano.</li>
        <li><b>DRE gerencial</b>: receita = notas do mês; Simples e INSS separados; margem = líquido ÷ faturamento; impostos por competência (o Simples pago em novembro é do faturamento de outubro; mês sem nota não tem imposto; o que ainda não foi pago, pela alíquota real; a guia fixa de parcelamento e as taxas ficam numa linha própria; guia que não cabe em nenhum mês fica "para conferir"); mentores no mês dos serviços (a descrição do pagamento diz o mês; sem ela, o mês anterior ao pagamento); custos diretos = viagem, impressão, material e o que está ligado a turma, mentoria ou cliente; despesas da empresa = o resto.${socia ? ' Pró-labore pelos valores de Ajustes, como no Fechamento.' : ''}</li>
        <li><b>Fluxo de caixa</b>: na frente, só o contratado e vendido, por cliente e contrato, no mês em que o dinheiro deve entrar (nota emitida: o vencimento; sem nota: a data + o prazo do plano; o que já passou entra no mês atual); venda fechada sem plano entra pela proposta; possíveis receitas = propostas em aberto × chance, fora do saldo. Saídas: custos fixos, contas lançadas, mentores (o que fizeram no mês anterior), imposto sobre o faturamento do mês anterior, a média dos outros custos e, se marcado, das retiradas. Nos últimos 12 meses: o que entrou e saiu de verdade.</li>
        ${repetidos.size ? '<li>Plano de faturamento lançado duas vezes conta uma vez só (o mais antigo).</li>' : ''}</ul></details>`;

    el.querySelector('#ds-ano').addEventListener('change', (ev) => { est.ano = Number(ev.target.value); guardar(); desenhar(); });
    el.querySelector('#ds-cnpj').addEventListener('change', (ev) => { est.cnpj = ev.target.value; guardar(); desenhar(); });
    el.querySelector('#ds-anos-cli').addEventListener('change', (ev) => { est.anosClientes = Number(ev.target.value); guardar(); desenharClientes(); });
    el.querySelector('#ds-busca').addEventListener('input', (ev) => { est.busca = ev.target.value; desenharClientes(); });
    el.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', (ev) => { ev.preventDefault(); const alvo = el.querySelector(`#${b.dataset.ir}`); if (alvo) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    el.querySelectorAll('[data-ano]').forEach((b) => b.addEventListener('click', () => { est.ano = Number(b.dataset.ano); guardar(); desenhar(); }));
    el.querySelector('#ds-excel').addEventListener('click', () => baixarExcel());

    const desenharClientes = () => {
      const ultimos = anos.filter((a) => a <= ano).slice(-Math.min(Number(est.anosClientes) || 4, 99));
      let lista = D.clientesPorAno(nf.itens, { cnpj, anos: ultimos });
      const q = est.busca.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (q) lista = lista.filter((c) => `${nomeEmp(c.empresa_id)} ${razaoEmp(c.empresa_id)}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q));
      const mostrar = est.todosClientes || q ? lista : lista.slice(0, 25);
      const totais = Object.fromEntries(ultimos.map((a) => [a, D.soma(lista, (c) => c.porAno[a])]));
      const ult = ultimos[ultimos.length - 1], pen = ultimos[ultimos.length - 2];
      el.querySelector('#ds-tab-clientes').innerHTML = `<div class="tabela mt"><table><thead><tr><th>Cliente</th>${ultimos.map((a) => `<th style="text-align:right">${a}${a === anoAtual ? '*' : ''}</th>`).join('')}<th style="text-align:right">Total</th>${pen ? `<th style="text-align:right">${ult} × ${pen}</th>` : ''}</tr></thead><tbody>
        ${mostrar.map((c) => `<tr><td>${clienteCompleto(c.empresa_id)}${c.novo ? ' <span class="selo ok">novo</span>' : ''}</td>${ultimos.map((a) => num(c.porAno[a] || null)).join('')}${num(c.total)}${pen ? (c.novo ? '<td class="fn-num" style="text-align:right">novo</td>' : pctTd(c.cresc)) : ''}</tr>`).join('')}
        <tr class="fn-forte"><td>Total (${lista.length} cliente${lista.length === 1 ? '' : 's'})</td>${ultimos.map((a) => num(totais[a])).join('')}${num(D.soma(lista, (c) => c.total))}${pen ? pctTd(D.crescimento(totais[ult], totais[pen])) : ''}</tr>
      </tbody></table></div>
      ${ultimos.includes(anoAtual) ? `<p class="peq apagado">* ${anoAtual} até hoje.</p>` : ''}
      ${!q && lista.length > 25 ? `<button class="btn peq mt" type="button" id="ds-todos">${est.todosClientes ? 'Mostrar só os 25 maiores' : `Mostrar todos os ${lista.length}`}</button>` : ''}`;
      const b = el.querySelector('#ds-todos');
      if (b) b.addEventListener('click', () => { est.todosClientes = !est.todosClientes; guardar(); desenharClientes(); });
    };
    desenharClientes();
    const desenharProgramas = () => {
      const ultimos = anos.filter((a) => a <= ano).slice(-Math.min(Number(est.anosClientes) || 4, 99));
      const qp = String(el.querySelector('#ds-busca-prog').value || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      let lista = D.programasPorAno(nf.itens, { cnpj, anos: ultimos });
      if (qp) lista = lista.filter((c) => c.chave.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(qp));
      const totais = Object.fromEntries(ultimos.map((a) => [a, D.soma(lista, (c) => c.porAno[a])]));
      const ult = ultimos[ultimos.length - 1], pen = ultimos[ultimos.length - 2];
      el.querySelector('#ds-tab-programas').innerHTML = `<div class="tabela mt"><table><thead><tr><th>Programa</th>${ultimos.map((a) => `<th style="text-align:right">${a}${a === anoAtual ? '*' : ''}</th>`).join('')}<th style="text-align:right">Total</th><th style="text-align:right">Clientes</th>${pen ? `<th style="text-align:right">${ult} × ${pen}</th>` : ''}</tr></thead><tbody>
        ${lista.map((c) => `<tr><td>${c.chave === D.SEM_PROGRAMA ? `<span class="apagado">${esc(c.chave)}</span> <a class="peq" href="#/financeiro/notas/semprograma">completar</a>` : `<b>${esc(c.chave)}</b>`}</td>${ultimos.map((a) => num(c.porAno[a] || null)).join('')}${num(c.total)}<td class="fn-num" style="text-align:right">${c.clientes.size}</td>${pen ? (c.novo ? '<td class="fn-num" style="text-align:right">novo</td>' : pctTd(c.cresc)) : ''}</tr>`).join('')}
        <tr class="fn-forte"><td>Total (${lista.length} programa${lista.length === 1 ? '' : 's'})</td>${ultimos.map((a) => num(totais[a])).join('')}${num(D.soma(lista, (c) => c.total))}<td></td>${pen ? pctTd(D.crescimento(totais[ult], totais[pen])) : ''}</tr>
      </tbody></table></div>${ultimos.includes(anoAtual) ? `<p class="peq apagado">* ${anoAtual} até hoje.</p>` : ''}`;
    };
    el.querySelector('#ds-busca-prog').addEventListener('input', desenharProgramas);
    desenharProgramas();
    desenharDre(ano);
    desenharCaixa();
  };

  // ---------- DRE ----------
  const desenharDre = (ano) => {
    const box = el.querySelector('#ds-dre');
    const pmTodos = D.porMes(nf.itens, 'todos');
    const cfgCustos = F.custos(d.config);
    const distribuicao = socia ? { caixaPct: cfgCustos.caixa_pct, retiradas,
      socias: d.socias.map((x) => ({ id: x.id, nome: x.nome, pct: Number(cfgCustos.participacao[F.primeiroNome(x.nome)] || 0), proLabore: Number(cfgCustos.pro_labore[F.primeiroNome(x.nome)] || 0) }))
        .filter((x) => x.pct || x.proLabore).sort((a, b) => b.pct - a.pct) } : null;
    const r = D.dre({ ano, hoje, fat: (m) => pmTodos.get(m) || 0, despesas: despesasDre, proLabore: socia ? proLabore : 0, pctImposto: d.aliquota.pct,
      parceirosPrevistos: mentores ? (m) => mentores.totalDoMes(m) : null, retiradas, impostos: est.impostos, primeiroMesDespesas, parcelamento,
      pctFixo: Number(dreCfg.imposto_pct || 15), distribuicao, proLaboreDesde: cfgCustos.pro_labore_desde || null });
    const temParc = r.meses.some((l) => l.parcelamento), temConf = r.meses.some((l) => l.confirmar);
    const escolhaVivi = dreCfg.imposto ? ` (a escolha da Vivi${dreCfg.imposto_em ? ` em ${dataBR(String(dreCfg.imposto_em).slice(0, 10))}` : ''})` : '';
    const semDados = r.meses.every((l) => l.semDespesas);
    const linha = (rotulo, k, { forte = false, menos = false, pctK = null, ajuda = '', marca = null } = {}) => `<tr${forte ? ' class="fn-forte"' : ''}><td style="min-width:210px">${rotulo}${ajuda ? `<br><small class="apagado">${ajuda}</small>` : ''}</td>
      ${r.meses.map((l) => `<td class="fn-num" style="text-align:right;white-space:nowrap;${l[k] < 0 ? 'color:var(--erro)' : ''}">${l.semDespesas && k !== 'receita' ? '<span class="apagado">—</span>' : `${menos && l[k] ? '−' : ''}${reais(menos ? Math.abs(l[k]) : l[k])}${marca && l.estimado[marca] ? '<sup title="estimado">*</sup>' : ''}${pctK && l[pctK] != null ? `<br><small class="apagado">${String(l[pctK]).replace('.', ',')}%</small>` : ''}`}</td>`).join('')}
      <td class="fn-num" style="text-align:right;white-space:nowrap;${r.acumulado[k] < 0 ? 'color:var(--erro)' : ''}"><b>${menos && r.acumulado[k] ? '−' : ''}${reais(menos ? Math.abs(r.acumulado[k]) : r.acumulado[k])}</b>${pctK && r.acumulado[pctK] != null ? `<br><small class="apagado">${String(r.acumulado[pctK]).replace('.', ',')}%</small>` : ''}</td></tr>`;
    for (const l of [...r.meses, r.acumulado]) l.operacionalPct = l.receita ? D.pct(l.operacional, l.receita) : null;
    const linhaPct = (rotulo, k) => `<tr class="fn-forte"><td style="min-width:210px">${rotulo}</td>${r.meses.map((l) => `<td class="fn-num" style="text-align:right;${(l[k] || 0) < 0 ? 'color:var(--erro)' : ''}">${l.semDespesas || l[k] == null ? '<span class="apagado">—</span>' : `${String(l[k]).replace('.', ',')}%`}</td>`).join('')}
      <td class="fn-num" style="text-align:right"><b>${r.acumulado[k] == null ? '—' : `${String(r.acumulado[k]).replace('.', ',')}%`}</b></td></tr>`;
    const linhaDist = (rotulo, f, { forte = false, menos = false } = {}) => `<tr${forte ? ' class="fn-forte"' : ''}><td style="min-width:210px;padding-left:18px">${rotulo}</td>${r.meses.map((l) => { const v = l.dist ? f(l.dist) : null; return `<td class="fn-num" style="text-align:right;white-space:nowrap;${(v || 0) < 0 ? 'color:var(--erro)' : ''}">${v == null ? '<span class="apagado">—</span>' : `${menos && v ? '−' : ''}${reais(menos ? Math.abs(v) : v)}`}</td>`; }).join('')}
      <td class="fn-num" style="text-align:right;white-space:nowrap"><b>${r.acumulado.dist ? `${menos && f(r.acumulado.dist) ? '−' : ''}${reais(Math.abs(f(r.acumulado.dist)))}` : '—'}</b></td></tr>`;
    box.innerHTML = `<div class="linha"><h3 style="flex:1">DRE gerencial de ${ano}: mensal e acumulada</h3>
        <label class="peq linha" style="gap:6px;align-items:center">Impostos <select id="ds-imp" data-busca="nao" style="width:auto">
          <option value="guia"${est.impostos === 'guia' ? ' selected' : ''}>por competência: a guia paga do mês${dreCfg.imposto === 'guia' ? escolhaVivi : ''}</option>
          <option value="aliquota"${est.impostos === 'aliquota' ? ' selected' : ''}>por competência: faturado × alíquota efetiva${dreCfg.imposto === 'aliquota' ? escolhaVivi : ''}</option>
          <option value="fixo"${est.impostos === 'fixo' ? ' selected' : ''}>por competência: ${String(Number(dreCfg.imposto_pct || 15)).replace('.', ',')}% do faturado (como na distribuição de outubro)${dreCfg.imposto === 'fixo' ? escolhaVivi : ''}</option>
          <option value="caixa"${est.impostos === 'caixa' ? ' selected' : ''}>no mês em que foram pagos (caixa)</option></select></label></div>
      <p class="peq apagado mt">${est.impostos === 'guia' ? 'Por competência: o imposto de cada mês é a guia do Simples daquele faturamento (paga no mês seguinte). Mês sem nota emitida não tem imposto.'
        : est.impostos === 'aliquota' ? `Por competência: o imposto de cada mês é o faturado do mês × a alíquota efetiva do Simples (${String((r.efetiva || {}).pct || 0).replace('.', ',')}%, das guias de ${(r.efetiva || {}).meses || 0} meses). Mês sem nota emitida não tem imposto.`
        : est.impostos === 'fixo' ? `Por competência: o Simples de cada mês é ${String(Number(dreCfg.imposto_pct || 15)).replace('.', ',')}% do faturado (como na planilha de distribuição de outubro/2026). Mês sem nota emitida não tem imposto.`
          : 'Caixa: cada guia no mês em que foi paga (por isso um mês sem nota pode ter imposto).'}
        ${!dreCfg.imposto ? ' Qual dos dois jeitos de competência usar é uma das <a href="#/financeiro/conferir">perguntas para a Vivi</a>.' : ''}</p>
      ${temConf && est.impostos !== 'caixa' ? `<div class="aviso mt"><b>${r.paraConferir.length === 1 ? '1 guia de imposto' : `${r.paraConferir.length} guias de imposto`} com o mês para conferir</b> (${dinheiro(D.soma(r.paraConferir, (x) => x.valor))}): o mês anterior ao pagamento não teve nota, ou já tinha outra guia. Ficam na linha "Guias de imposto para conferir", no mês em que foram pagas, até a Vivi dizer de que mês são em <a href="#/financeiro/conferir">Conferir</a>.</div>` : ''}
      ${semDados ? `<p class="aviso mt">As despesas começaram a ser lançadas na plataforma em ${primeiroMesDespesas ? maiuscula(F.nomeMes(primeiroMesDespesas)) : 'janeiro de 2026'}: para ${ano} só dá para mostrar a receita.</p>` : ''}
      ${dobro.length ? `<div class="aviso mt">${dobro.length === 1 ? '1 despesa parece lançada' : `${dobro.length} despesas parecem lançadas`} <b>duas vezes</b> (${dinheiro(F.soma(dobro, ([a]) => a.valor))} a mais nos custos): a conta fixa e a mesma saída criada de novo pelo extrato. A DRE soma como está lançado. <a href="#/financeiro/conferir">Juntar em Conferir</a>
        <details class="mt"><summary>Ver quais</summary><ul class="peq" style="margin:6px 0 0 18px">${dobro.map(([a, b]) => `<li>${esc(a.descricao)} (${dataBR(a.data)}) e ${esc(b.descricao)} (${dataBR(b.data)}): ${dinheiro(a.valor)}</li>`).join('')}</ul></details></div>` : ''}
      <div class="tabela mt"><table><thead><tr><th></th>${r.meses.map((l) => `<th style="text-align:right">${maiuscula(F.nomeMes(l.mes, true))}${l.parcial ? '*' : ''}</th>`).join('')}<th style="text-align:right">Acumulado</th></tr></thead><tbody>
        ${linha('Receita bruta (notas emitidas)', 'receita', { forte: true })}
        ${linha('(−) Simples Nacional', 'impostos', { menos: true, marca: 'impostos', pctK: 'impostosPct' })}
        ${r.meses.some((l) => l.inss) || r.acumulado.inss ? linha('(−) INSS do pró-labore', 'inss', { menos: true }) : ''}
        ${linha('= Receita líquida', 'liquida', { forte: true })}
        ${linha('(−) Mentores parceiros', 'parceiros', { menos: true, marca: 'parceiros' })}
        ${linha('(−) Custos diretos dos programas', 'diretos', { menos: true, ajuda: 'viagem, impressão, material e o que é de turma ou cliente' })}
        ${linha('= Sobra depois dos custos dos programas', 'margem', { forte: true })}
        ${linha('(−) Despesas da empresa', 'empresa', { menos: true, ajuda: 'equipe, contabilidade, marketing, banco…' })}
        ${temParc && est.impostos !== 'caixa' ? linha('(−) Parcelamento de impostos antigos e taxas', 'parcelamento', { menos: true, ajuda: `pelo mês do pagamento${parcelamento.ligado !== false && !(dreCfg.parcelamento && dreCfg.parcelamento.resposta_em) ? ' · a guia fixa de R$ 534,93 ainda falta a Vivi confirmar' : ''}` }) : ''}
        ${temConf && est.impostos !== 'caixa' ? linha('(−) Guias de imposto para conferir', 'confirmar', { menos: true, ajuda: 'mês a confirmar · pelo mês do pagamento' }) : ''}
        ${socia ? `${linha('= Resultado operacional', 'operacional', { forte: true })}
          ${linha('(−) Pró-labore das sócias', 'proLabore', { menos: true, ajuda: `${reais(proLabore)} por mês (Ajustes)` })}
          ${linha('= Líquido Mentorei', 'resultado', { forte: true })}
          ${linhaPct('Margem (líquido ÷ faturamento)', 'resultadoPct')}
          ${distribuicao && distribuicao.socias.length ? `
          <tr><td colspan="${r.meses.length + 2}" style="padding-top:16px"><b>Distribuição</b> <small class="apagado">· como a planilha de distribuição: ${String(cfgCustos.caixa_pct).replace('.', ',')}% do líquido fica no caixa, o resto vai pela participação de cada sócia (Ajustes)</small></td></tr>
          ${linhaDist(`(−) Caixa da empresa (${String(cfgCustos.caixa_pct).replace('.', ',')}%)`, (x) => x.caixa, { menos: true })}
          ${linhaDist('= Total a distribuir', (x) => x.distribuir, { forte: true })}
          ${distribuicao.socias.map((sc, i) => linhaDist(`${esc(sc.nome.split(' ')[0])} (${String(sc.pct).replace('.', ',')}%)`, (x) => x.partes[i].parte)).join('')}
          <tr><td colspan="${r.meses.length + 2}" class="peq" style="padding-top:12px"><b>Total a receber por sócia</b> <small class="apagado">· a parte + o pró-labore${r.meses.some((l) => l.dist && l.dist.partes.some((x) => x.pessoais)) ? ' − as despesas pessoais' : ''}</small></td></tr>
          ${distribuicao.socias.map((sc, i) => linhaDist(esc(sc.nome.split(' ')[0]), (x) => x.partes[i].total, { forte: true })).join('')}
          <tr><td colspan="${r.meses.length + 2}" class="peq" style="padding-top:12px"><b>Retiradas já feitas</b> <small class="apagado">· do extrato; a retirada feita até o dia 20 conta para o mês anterior</small></td></tr>
          ${distribuicao.socias.map((sc, i) => linhaDist(esc(sc.nome.split(' ')[0]), (x) => x.partes[i].retirado)).join('')}
          <tr><td colspan="${r.meses.length + 2}" class="peq" style="padding-top:12px"><b>Falta receber</b></td></tr>
          ${distribuicao.socias.map((sc, i) => linhaDist(esc(sc.nome.split(' ')[0]), (x) => x.partes[i].falta, { forte: true })).join('')}` : ''}` : `${linha('= Resultado operacional (antes do pró-labore e da distribuição)', 'operacional', { forte: true })}
          ${linhaPct('Margem (resultado ÷ faturamento)', 'operacionalPct')}`}
      </tbody></table></div>
      <p class="peq apagado">* estimado: ${est.impostos === 'aliquota' ? 'imposto pela alíquota efetiva' : `imposto ainda não pago (pela alíquota real de ${String(d.aliquota.pct).replace('.', ',')}%)`} ou mentores do mês ainda não pagos (pelas aulas e sessões). Mês com * no título: até hoje.</p>`;
    box.querySelector('#ds-imp').addEventListener('change', (ev) => { est.impostos = est.impostosTela = ev.target.value; desenharDre(ano); });
    box._dre = r;
  };

  // ---------- fluxo de caixa (18/12/2026, pedido da Viviane) ----------
  // Meses na horizontal (6 meses, 12 meses, 5 anos por ano ou os últimos 12 meses realizados) e, na vertical, cada cliente com os
  // seus contratos: quando o dinheiro de cada contrato entra. Só o contratado/vendido (o "a receber" não é separado: a
  // inadimplência é zero, então a nota emitida entra no vencimento e o resto na data + prazo do plano). Possíveis receitas
  // (propostas em aberto × chance) aparecem à parte e não entram no saldo.
  const PERIODOS_FLUXO = [['p6', 'Próximos 6 meses'], ['p12', 'Próximos 12 meses'], ['p60', 'Próximos 5 anos (por ano)'], ['r12', 'Últimos 12 meses (o que entrou e saiu)']];
  const fluxoDados = () => {
    const mesAtual = hoje.slice(0, 7);
    const tipo = PERIODOS_FLUXO.some(([k]) => k === est.fluxo) ? est.fluxo : 'p6';
    const realizado = tipo === 'r12', porAno = tipo === 'p60';
    // 5 anos = o resto deste ano + os 4 anos seguintes, por ano
    const nMeses = tipo === 'p12' ? 12 : porAno ? 48 + 13 - Number(mesAtual.slice(5, 7)) : 6;
    const meses = realizado ? Array.from({ length: 12 }, (_, k) => D.somarMeses(mesAtual, k - 11)) : Array.from({ length: nMeses }, (_, k) => D.somarMeses(mesAtual, k));
    const colunas = porAno ? [...new Set(meses.map((m) => m.slice(0, 4)))] : meses;
    const colDe = (m) => (porAno ? m.slice(0, 4) : m);
    const naCol = (cnpjItem) => est.cnpj === 'todos' || (cnpjItem || 'principal') === est.cnpj;
    // vendas fechadas sem plano e possíveis receitas (a mesma conta da Previsão; o dinheiro entra uns 30 dias depois)
    const extras = [];
    if (!realizado) {
      const pv = R.previsao({ hoje, meses: nMeses + 1, linhas: d.receber.filter((l) => !repetidos.has(l.plano_id)), planos: d.planos, cnpjDe: d.cnpjDe, oportunidades: (opsR && opsR.data) || [], propostas,
        turmas: d.turmas, modulos: d.modulos, programas: d.programas, nomeEmpresa: (id) => (id ? nomeEmp(id) : '') });
      for (const m of pv.meses) {
        for (const it of m.estimado.itens) if (naCol(it.cnpj)) extras.push({ grupo: 'contratado', empresa_id: it.empresa_id, chave: `venda:${it.id}`, titulo: `${it.descricao} (venda fechada, ainda sem plano)`, dia: D.somarDias(it.data || `${m.mes}-15`, 30), valor: it.valor });
        for (const it of m.negociacao.itens) if (naCol(it.cnpj)) extras.push({ grupo: 'possivel', empresa_id: it.empresa_id, chave: `prop:${it.id}`, titulo: it.descricao, dia: D.somarDias(it.data || `${m.mes}-15`, 30), valor: it.valor });
      }
    }
    const fx = D.fluxoContratos({ hoje, colunas, porAno, linhas: d.receber, planos: d.planos, ignorarPlanos: repetidos, extras, realizado, cnpjDe: d.cnpjDe, cnpj: est.cnpj, prazoDe });
    // saídas
    const said = { fixas: {}, lancadas: {}, mentores: {}, impostos: {}, outros: {}, retiradas: {}, reserva: {} };
    const add = (k, m, v) => { const c = colDe(m); if (!colunas.includes(c) || !v) return; said[k][c] = D.arred((said[k][c] || 0) + v); };
    if (realizado) {
      for (const x of d.despesas) {
        if (!x.pago_em) continue;
        const m = D.mesDe(x.pago_em);
        add(x.fixa_id ? 'fixas' : x.categoria === 'parceiros' ? 'mentores' : x.categoria === 'impostos' ? 'impostos' : 'outros', m, Number(x.valor));
      }
      for (const r of retiradas) add('retiradas', D.mesDe(r.data), r.valor);
      for (const r of reserva) add('reserva', D.mesDe(r.data), r.valor);
    } else {
      // o Simples do faturamento (DAS) entra pela estimativa de imposto, não pela conta fixa
      const ativas = d.fixas.filter((y) => y.ativo !== false && !F.ehImpostoVariavel(y));
      const pmTodos = D.porMes(nf.itens, 'todos');
      const fatEsperado = (m) => (m < mesAtual ? (pmTodos.get(m) || 0) : D.soma(d.receber.filter((l) => l.situacao !== 'cancelado' && l.data && D.mesDe(l.data) === m && !repetidos.has(l.plano_id)), (l) => Number(l.valor)));
      const pctImp = est.impostos === 'fixo' ? Number(dreCfg.imposto_pct || 15) : d.aliquota.pct;
      const ultimos3 = [1, 2, 3].map((k) => D.somarMeses(mesAtual, -k));
      const outrosMedia = D.arred(D.soma(d.despesas.filter((x) => ultimos3.includes(D.mesDe(x.data)) && !x.fixa_id && !['parceiros', 'impostos', 'socia'].includes(x.categoria)), (x) => x.valor) / 3);
      const retMedia = D.arred(D.soma(retiradas.filter((x) => ultimos3.includes(D.mesDe(x.data))), (x) => x.valor) / 3);
      for (const m of meses) {
        for (const f of ativas) {
          const lanc = d.despesas.find((x) => x.fixa_id === f.id && (x.competencia ? x.competencia.slice(0, 7) : D.mesDe(x.data)) === m);
          if (lanc && lanc.pago_em) continue;
          add('fixas', m, Number(lanc ? lanc.valor : f.valor));
        }
        if (mentores) { const prev = D.somarMeses(m, -1); add('mentores', m, F.soma(mentores.parceiros, (pp) => { const x = mentores.doMes(pp.id, prev); return x.pago ? 0 : x.total; })); }
        const jaPago = d.despesas.some((x) => x.categoria === 'impostos' && x.pago_em && D.mesDe(x.pago_em) === m && !D.ehParcelamentoPorValor(x, parcelamento) && !D.ehINSS(x));
        if (!jaPago) add('impostos', m, D.arred(fatEsperado(D.somarMeses(m, -1)) * pctImp / 100));
        if (m > mesAtual) add('outros', m, outrosMedia);
        if (socia && est.retiradas && m > mesAtual) add('retiradas', m, retMedia);
      }
      for (const x of d.despesas) if (!x.pago_em && !x.fixa_id && x.data && x.data >= D.somarDias(hoje, -60) && x.categoria !== 'socia' && x.categoria !== 'impostos') add('lancadas', D.mesDe(x.data) < mesAtual ? mesAtual : D.mesDe(x.data), Number(x.valor));
      said._retMedia = retMedia; said._outrosMedia = outrosMedia;
    }
    const ultimosExt = new Map();
    for (const x of d.extratos || []) if (x.saldo_final != null && (!ultimosExt.has(x.conta) || x.periodo_ate > ultimosExt.get(x.conta).periodo_ate)) ultimosExt.set(x.conta, x);
    const saldoIni = realizado ? 0 : F.soma([...ultimosExt.values()], (x) => x.saldo_final);
    const tiposSaida = [['fixas', 'Contas fixas'], ['lancadas', 'Contas lançadas e não pagas'], ['mentores', 'Mentores parceiros'], ['impostos', realizado ? 'Impostos' : 'Impostos (estimados)'],
      ['outros', realizado ? 'Outras contas pagas' : 'Outros custos (média dos 3 últimos meses)'], ['retiradas', 'Retiradas das sócias'], ['reserva', 'Para a reserva']];
    let acum = saldoIni, acumP = saldoIni;
    const porCol = colunas.map((c) => {
      const entra = fx.totalContratado[c] || 0, possivel = fx.totalPossivel[c] || 0;
      const sai = D.soma(tiposSaida, ([k]) => said[k][c] || 0);
      acum = D.arred(acum + entra - sai); acumP = D.arred(acumP + entra + possivel - sai);
      return { c, entra, possivel, sai, saldo: D.arred(entra - sai), acum, acumP };
    });
    return { tipo, realizado, porAno, colunas, fx, said, tiposSaida, porCol, saldoIni, contas: ultimosExt.size };
  };
  const desenharCaixa = () => {
    const box = el.querySelector('#ds-caixa');
    const f = fluxoDados();
    // mostrar as possíveis receitas: a escolha nesta tela > a resposta da Vivi (Conferir) > não
    const possiveis = est.fluxoPossiveis ?? !!(d.config.fluxo && d.config.fluxo.possiveis);
    const nomeCol = (c) => (f.porAno ? (c === hoje.slice(0, 4) ? `${c}*` : c) : `${maiuscula(F.nomeMes(c, true))}${c === hoje.slice(0, 7) ? '*' : ''}`);
    const abertos = new Set(est.fluxoAbertos || []);
    // valores sem "R$" e sem centavos, para os 12 meses caberem na tela (o título diz que é em reais)
    const n0 = (v) => Math.round(Number(v || 0)).toLocaleString('pt-BR');
    const cel = (v, cor = '') => `<td class="fn-num" style="text-align:right;white-space:nowrap;${cor}">${v ? n0(v) : '<span class="apagado">—</span>'}</td>`;
    const totalLinha = (obj) => D.soma(f.colunas, (c) => obj[c] || 0);
    const grupoHtml = (lista, chaveGrupo) => lista.map((cl) => {
      const k = `${chaveGrupo}:${cl.empresa_id || ''}`;
      const aberto = abertos.has(k);
      return `<tr class="ds-fx-cli" data-abrir="${esc(k)}" style="cursor:pointer"><td><span aria-hidden="true">${aberto ? '▾' : '▸'}</span> <b>${esc(cl.empresa_id ? nomeEmp(cl.empresa_id) : 'Sem cliente')}</b> <small class="apagado">${cl.contratos.length} contrato${cl.contratos.length === 1 ? '' : 's'}</small></td>${f.colunas.map((c) => cel(cl.porCol[c])).join('')}${cel(cl.total)}</tr>
        ${aberto ? cl.contratos.map((ct) => `<tr class="apagado-fundo"><td style="padding-left:30px"><small>${esc(ct.titulo)} · ${ct.modo === 'possivel' || ct.modo === 'vendido' ? 'estimado' : `${ct.n} ${ct.modo === 'modulo' ? (ct.n === 1 ? 'módulo' : 'módulos') : (ct.n === 1 ? 'parcela' : 'parcelas')}`}</small></td>${f.colunas.map((c) => cel(ct.porCol[c])).join('')}${cel(ct.total)}</tr>`).join('') : ''}`;
    }).join('');
    const sub = (t) => `<tr><td colspan="${f.colunas.length + 2}" style="padding-top:14px"><b>${t}</b></td></tr>`;
    box.innerHTML = `<div class="linha" style="flex-wrap:wrap;gap:8px"><h3 style="flex:1">Fluxo de caixa por cliente e contrato <small class="apagado">(em reais)</small></h3>
        <select id="ds-fx-per" aria-label="Período" data-busca="nao" style="width:auto">${PERIODOS_FLUXO.map(([k, t]) => `<option value="${k}"${k === f.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="linha mt" style="gap:16px;flex-wrap:wrap">
        ${f.realizado ? '' : `<label class="check peq"><input type="checkbox" id="ds-fx-pos"${possiveis ? ' checked' : ''}><span>Mostrar as possíveis receitas (propostas em aberto × chance)</span></label>`}
        ${socia && !f.realizado ? `<label class="check peq"><input type="checkbox" id="ds-ret"${est.retiradas ? ' checked' : ''}><span>Contar as retiradas das sócias${f.said._retMedia ? ` (${dinheiro(f.said._retMedia)}/mês, a média dos 3 últimos meses)` : ''}</span></label>` : ''}
        <button class="btn peq" type="button" id="ds-fx-todos">${abertos.size ? 'Fechar todos os clientes' : 'Abrir todos os clientes'}</button></div>
      <p class="peq apagado mt">${f.realizado ? 'O que entrou de cada cliente (pela data do recebimento) e o que saiu (pela data de pagamento).'
        : `Só o contratado e vendido: cada parcela ou módulo entra no mês em que o dinheiro deve entrar (nota emitida: o vencimento; sem nota: a data + o prazo do plano; o que já passou conta no mês atual). Começa em ${f.contas ? `<b>${dinheiro(f.saldoIni)}</b>, o saldo do último extrato de cada conta` : '<b>R$ 0</b> (sem extrato importado)'}; o fundo de reserva fica de fora.`}
        ${est.cnpj !== 'todos' ? ` Só o CNPJ ${nomeCnpj(est.cnpj)}.` : ''} Clique no cliente para ver cada contrato.</p>
      <div class="tabela mt ds-compacta ds-fluxo"><table><thead><tr><th style="min-width:170px"></th>${f.colunas.map((c) => `<th style="text-align:right">${nomeCol(c)}</th>`).join('')}<th style="text-align:right">Total</th></tr></thead><tbody>
        ${f.realizado ? '' : `<tr><td>Saldo no começo</td>${f.porCol.map((x, i) => cel(i ? f.porCol[i - 1].acum : f.saldoIni)).join('')}<td></td></tr>`}
        ${sub(f.realizado ? 'Entrou (por cliente)' : 'Entradas: contratado e vendido')}
        ${grupoHtml(f.fx.contratado, 'c') || `<tr><td colspan="${f.colunas.length + 2}" class="apagado">Nada no período.</td></tr>`}
        <tr class="fn-forte"><td>= Total das entradas</td>${f.colunas.map((c) => cel(f.fx.totalContratado[c], 'color:var(--ok)')).join('')}${cel(totalLinha(f.fx.totalContratado), 'color:var(--ok)')}</tr>
        ${!f.realizado && possiveis ? `${sub('Possíveis receitas (propostas em aberto × chance) · não entram no saldo')}${grupoHtml(f.fx.possivel, 'p') || `<tr><td colspan="${f.colunas.length + 2}" class="apagado">Nenhuma proposta em aberto com valor.</td></tr>`}
          <tr class="fn-forte"><td>= Total das possíveis</td>${f.colunas.map((c) => cel(f.fx.totalPossivel[c])).join('')}${cel(totalLinha(f.fx.totalPossivel))}</tr>` : ''}
        ${sub('Saídas')}
        ${f.tiposSaida.filter(([k]) => f.colunas.some((c) => f.said[k][c])).map(([k, t]) => `<tr><td>${t}</td>${f.colunas.map((c) => cel(f.said[k][c], 'color:var(--erro)')).join('')}${cel(totalLinha(f.said[k]), 'color:var(--erro)')}</tr>`).join('')}
        <tr class="fn-forte"><td>= Total das saídas</td>${f.porCol.map((x) => cel(x.sai, 'color:var(--erro)')).join('')}${cel(D.soma(f.porCol, (x) => x.sai), 'color:var(--erro)')}</tr>
        <tr class="fn-forte"><td>Saldo do ${f.porAno ? 'ano' : 'mês'}</td>${f.porCol.map((x) => `<td class="fn-num" style="text-align:right;${x.saldo < 0 ? 'color:var(--erro)' : ''}">${n0(x.saldo)}</td>`).join('')}${cel(D.soma(f.porCol, (x) => x.saldo))}</tr>
        <tr class="fn-forte"><td>${f.realizado ? 'Acumulado no período' : 'Saldo no fim'}</td>${f.porCol.map((x) => `<td class="fn-num" style="text-align:right;${x.acum < 0 ? 'color:var(--erro)' : ''}">${n0(x.acum)}</td>`).join('')}<td></td></tr>
        ${!f.realizado && possiveis && f.fx.possivel.length ? `<tr><td>Saldo no fim, se as possíveis fecharem</td>${f.porCol.map((x) => `<td class="fn-num" style="text-align:right">${n0(x.acumP)}</td>`).join('')}<td></td></tr>` : ''}
      </tbody></table></div>
      <p class="peq apagado">${f.porAno ? `* ${hoje.slice(0, 4)} a partir deste mês. ` : '* este mês. '}${f.realizado ? '' : `Impostos: ${est.impostos === 'fixo' ? `${String(Number(dreCfg.imposto_pct || 15)).replace('.', ',')}% do faturado` : `a alíquota real (${String(d.aliquota.pct).replace('.', ',')}%)`} sobre o faturamento do mês anterior, pagos no mês. Mentores: o que fizeram no mês anterior. Custos fixos: os cadastrados em Ajustes, até alguém desligar.`}</p>`;
    box.querySelector('#ds-fx-per').addEventListener('change', (ev) => { est.fluxo = ev.target.value; guardar(); desenharCaixa(); });
    box.querySelector('#ds-fx-pos')?.addEventListener('change', (ev) => { est.fluxoPossiveis = ev.target.checked; guardar(); desenharCaixa(); });
    box.querySelector('#ds-ret')?.addEventListener('change', (ev) => { est.retiradas = ev.target.checked; guardar(); desenharCaixa(); });
    box.querySelector('#ds-fx-todos').addEventListener('click', () => {
      est.fluxoAbertos = abertos.size ? [] : [...f.fx.contratado.map((x) => `c:${x.empresa_id || ''}`), ...f.fx.possivel.map((x) => `p:${x.empresa_id || ''}`)]; guardar(); desenharCaixa(); });
    box.querySelectorAll('[data-abrir]').forEach((tr) => tr.addEventListener('click', () => {
      const k = tr.dataset.abrir; const l = new Set(est.fluxoAbertos || []); if (l.has(k)) l.delete(k); else l.add(k); est.fluxoAbertos = [...l]; guardar(); desenharCaixa(); }));
    box._fluxo = f;
  };

  // ---------- Excel ----------
  const baixarExcel = async () => {
    let XLSX;
    try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
    const ano = Number(est.ano), cnpj = est.cnpj;
    const wb = XLSX.utils.book_new();
    const aba = (titulo, linhas) => { const ws = XLSX.utils.aoa_to_sheet(linhas); ws['!cols'] = linhas[0].map((_, i) => ({ wch: i === 0 ? 34 : 16 })); XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31)); };
    const am = D.anoMesAMes(nf.itens, { ano, hoje, cnpj, metaDe: cnpj === 'todos' ? metaDe : () => null });
    aba(`${ano} mês a mês`, [['Mês', `${ano}`, `${ano - 1}`, `Cresc. sobre ${ano - 1} (%)`, 'Cresc. sobre o mês anterior (%)', 'Meta', '% da meta', `Acumulado ${ano}`, `Acumulado ${ano - 1}`],
      ...am.map((x) => [maiuscula(F.nomeMes(x.mes)), x.valor, x.anoAnterior, x.crescAno, x.crescMes, x.meta, x.pctMeta, x.acumulado, x.acumuladoAnterior])]);
    const hist = D.historicoAnual(nf.itens, { hoje, cnpj });
    aba('Histórico anual', [['Ano', 'Faturado (notas)', 'Crescimento (%)', 'Notas', 'Clientes', 'Valor médio por nota'], ...hist.map((h) => [h.ano, h.total, h.parcial ? h.crescMesmoPeriodo : h.cresc, h.notas, h.clientes, h.ticket])]);
    const mz = D.matrizAnos(nf.itens, { hoje, cnpj, anos: hist.map((h) => h.ano) });
    aba('Ano x mês', [['Ano', ...D.MESES_CURTOS, 'Total'], ...mz.map((r) => [r.ano, ...r.meses, r.total])]);
    const anosCli = hist.map((h) => h.ano);
    aba('Clientes por ano', [['Cliente (nome fantasia)', 'Razão social', ...anosCli, 'Total'], ...D.clientesPorAno(nf.itens, { cnpj, anos: anosCli }).map((c) => [nomeEmp(c.empresa_id), razaoEmp(c.empresa_id), ...anosCli.map((a) => c.porAno[a] || 0), c.total])]);
    aba('Programas por ano', [['Programa', ...anosCli, 'Total', 'Clientes'], ...D.programasPorAno(nf.itens, { cnpj, anos: anosCli }).map((c) => [c.chave, ...anosCli.map((a) => c.porAno[a] || 0), c.total, c.clientes.size])]);
    const dreBox = el.querySelector('#ds-dre')._dre;
    if (dreBox) {
      const ks = [['Receita bruta (notas emitidas)', 'receita'], ['Simples Nacional', 'impostos'], ['INSS do pró-labore', 'inss'], ['Receita líquida', 'liquida'], ['Mentores parceiros', 'parceiros'], ['Custos diretos dos programas', 'diretos'],
        ['Sobra depois dos custos dos programas', 'margem'], ['Despesas da empresa', 'empresa'], ['Parcelamento de impostos antigos e taxas', 'parcelamento'], ['Guias de imposto para conferir', 'confirmar'], ['Resultado operacional', 'operacional'],
        ...(socia ? [['Pró-labore das sócias', 'proLabore'], ['Líquido Mentorei', 'resultado'], ['Margem (%)', 'resultadoPct']] : [['Margem (%)', 'operacionalPct']])];
      const linhasDre = ks.map(([t, k]) => [t, ...dreBox.meses.map((l) => l[k]), dreBox.acumulado[k]]);
      if (dreBox.acumulado.dist) {
        const dd = (t, f) => [t, ...dreBox.meses.map((l) => (l.dist ? f(l.dist) : null)), f(dreBox.acumulado.dist)];
        linhasDre.push([], dd('Caixa da empresa', (x) => x.caixa), dd('Total a distribuir', (x) => x.distribuir));
        dreBox.acumulado.dist.partes.forEach((sc, i) => linhasDre.push(dd(`Parte de ${sc.nome.split(' ')[0]} (${sc.pct}%)`, (x) => x.partes[i].parte)));
        dreBox.acumulado.dist.partes.forEach((sc, i) => linhasDre.push(dd(`Total a receber: ${sc.nome.split(' ')[0]}`, (x) => x.partes[i].total)));
        dreBox.acumulado.dist.partes.forEach((sc, i) => linhasDre.push(dd(`Retiradas já feitas: ${sc.nome.split(' ')[0]}`, (x) => x.partes[i].retirado)));
        dreBox.acumulado.dist.partes.forEach((sc, i) => linhasDre.push(dd(`Falta receber: ${sc.nome.split(' ')[0]}`, (x) => x.partes[i].falta)));
      }
      aba(`DRE ${ano}`, [['', ...dreBox.meses.map((l) => maiuscula(F.nomeMes(l.mes, true))), 'Acumulado'], ...linhasDre]);
    }
    const fl = el.querySelector('#ds-caixa')._fluxo;
    if (fl) {
      const col = fl.colunas;
      const linhas = [['Fluxo de caixa', ...col.map((c) => (fl.porAno ? c : maiuscula(F.nomeMes(c, true)))), 'Total']];
      const ln = (t, o) => [t, ...col.map((c) => o[c] || 0), D.soma(col, (c) => o[c] || 0)];
      if (!fl.realizado) linhas.push(['Saldo no começo', ...fl.porCol.map((x, i) => (i ? fl.porCol[i - 1].acum : fl.saldoIni)), '']);
      linhas.push([fl.realizado ? 'Entrou' : 'Entradas: contratado e vendido']);
      for (const cl of fl.fx.contratado) { linhas.push(ln(cl.empresa_id ? nomeEmp(cl.empresa_id) : 'Sem cliente', cl.porCol)); for (const ct of cl.contratos) linhas.push(ln(`   ${ct.titulo}`, ct.porCol)); }
      linhas.push(ln('Total das entradas', fl.fx.totalContratado));
      if (!fl.realizado && fl.fx.possivel.length) { linhas.push(['Possíveis receitas (não entram no saldo)']); for (const cl of fl.fx.possivel) { linhas.push(ln(cl.empresa_id ? nomeEmp(cl.empresa_id) : 'Sem cliente', cl.porCol)); for (const ct of cl.contratos) linhas.push(ln(`   ${ct.titulo}`, ct.porCol)); } }
      linhas.push(['Saídas']);
      for (const [k, t] of fl.tiposSaida) if (col.some((c) => fl.said[k][c])) linhas.push(ln(t, fl.said[k]));
      linhas.push(['Total das saídas', ...fl.porCol.map((x) => x.sai)], ['Saldo', ...fl.porCol.map((x) => x.saldo)], [fl.realizado ? 'Acumulado' : 'Saldo no fim', ...fl.porCol.map((x) => x.acum)]);
      aba('Fluxo de caixa', linhas);
    }
    XLSX.writeFile(wb, `Desempenho financeiro Mentorei ${hoje}.xlsx`);
  };

  desenhar();
}

// barras do ano (realizado × ano anterior × meta), em SVG com as cores da plataforma
function graficoMeses(am, max, ano) {
  const L = 760, A = 220, base = 190, larg = L / 12;
  const h = (v) => Math.round((Number(v || 0) / max) * 170);
  return `<svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Faturamento de ${ano} mês a mês, com ${ano - 1} e a meta" style="width:100%;height:auto;margin-top:8px">
    <line x1="0" y1="${base}" x2="${L}" y2="${base}" stroke="var(--linha)" />
    ${am.map((x, i) => { const x0 = i * larg + 8, w = (larg - 22) / 2; return `
      <g><title>${D.MESES_CURTOS[i]}: ${x.valor == null ? 'ainda não chegou' : dinheiro(x.valor)} · ${ano - 1}: ${dinheiro(x.anoAnterior)}${x.meta ? ` · meta ${dinheiro(x.meta)}` : ''}</title>
      <rect x="${x0 + w + 2}" y="${base - h(x.anoAnterior)}" width="${w}" height="${h(x.anoAnterior)}" rx="3" fill="var(--bege)" />
      ${x.valor == null ? '' : `<rect x="${x0}" y="${base - h(x.valor)}" width="${w}" height="${h(x.valor)}" rx="3" fill="var(--petroleo-3)" />`}
      ${x.meta ? `<line x1="${x0 - 2}" x2="${x0 + 2 * w + 4}" y1="${base - h(x.meta)}" y2="${base - h(x.meta)}" stroke="var(--erro)" stroke-width="2.5" />` : ''}
      <text x="${x0 + w + 1}" y="${base + 18}" text-anchor="middle" font-size="12" fill="var(--apagado)">${D.MESES_CURTOS[i]}</text></g>`; }).join('')}
  </svg>`;
}

// tabela ano × mês com o tom da célula pelo valor (o comparativo entre os anos)
function matriz(linhas) {
  const max = Math.max(1, ...linhas.flatMap((r) => r.meses.filter((v) => v != null)));
  const cel = (v) => (v == null ? '<td></td>' : `<td class="fn-num" style="text-align:right;background:rgba(28,49,57,${(0.04 + 0.5 * (v / max)).toFixed(2)});${v / max > 0.55 ? 'color:#fff' : ''}">${v ? Math.round(v / 1000).toLocaleString('pt-BR') : '0'}</td>`);
  return `<div class="tabela mt"><table><thead><tr><th>Ano</th>${D.MESES_CURTOS.map((m) => `<th style="text-align:right">${m}</th>`).join('')}<th style="text-align:right">Total</th></tr></thead><tbody>
    ${linhas.map((r) => `<tr><td><b>${r.ano}</b></td>${r.meses.map(cel).join('')}<td class="fn-num" style="text-align:right"><b>${Math.round(r.total / 1000).toLocaleString('pt-BR')}</b></td></tr>`).join('')}
  </tbody></table></div><p class="peq apagado">Em milhares de reais (R$ mil). Quanto mais escura a célula, maior o faturamento do mês.</p>`;
}

function contratadoPorMes(lista) {
  if (!lista.length) return '<p class="peq apagado mt">Nada contratado à frente.</p>';
  const por = new Map();
  for (const x of lista) { const m = D.mesDe(x.data); por.set(m, D.arred((por.get(m) || 0) + x.valor)); }
  const ms = [...por].sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...ms.map(([, v]) => v));
  return `<div class="fn-barras mt">${ms.map(([m, v]) => `<div class="fn-barra"><span>${maiuscula(F.nomeMes(m, true))}</span><span class="fn-trilho"><i style="width:${Math.round(v / max * 100)}%"></i></span><span class="fn-v">${dinheiro(v)}</span></div>`).join('')}</div>
    <p class="peq mt"><a href="#/financeiro/previsao">Ver a Previsão completa</a></p>`;
}
