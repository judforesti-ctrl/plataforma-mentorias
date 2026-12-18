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
import { planosRepetidos } from '../relatorios-financeiros.js';

const CHAVE = 'mentorei.desempenho';
const est = (() => {
  const padrao = { ano: null, cnpj: 'todos', impostos: null, retiradas: true, anosClientes: 4, todosClientes: false, busca: '' };
  // o jeito de contar o imposto não fica guardado no aparelho: vale o da empresa (a resposta da Vivi), e a escolha na tela só vale até sair
  try { return { ...padrao, ...JSON.parse(localStorage.getItem(CHAVE) || '{}'), busca: '', impostos: null }; } catch (_) { return padrao; }
})();
const guardar = () => { try { const { busca, impostos, impostosTela, ...resto } = est; localStorage.setItem(CHAVE, JSON.stringify(resto)); } catch (_) { /* sem armazenamento */ } };
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// sem centavos nas tabelas largas (DRE e caixa), para caber na tela
const reais = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }));
const SECOES = [['ds-resumo', 'Resumo'], ['ds-mes', 'Mês a mês'], ['ds-historico', 'Histórico anual'], ['ds-clientes', 'Clientes ano a ano'], ['ds-programas', 'Programas ano a ano'],
  ['ds-receita', 'Receita e inadimplência'], ['ds-dre', 'DRE gerencial'], ['ds-caixa', 'Fluxo de caixa']];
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
  const [notas, movs, mentores, alocs, emps] = await Promise.all([
    lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, cancelada_em').then((r) => (r.error ? lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor') : r)),
    lerTodas('fin_movimentos', 'data, valor, acao', (q) => q.eq('situacao', 'conciliado').in('acao', ['retirada', 'entrada', 'reserva'])),
    import('./financeiro-mentores.js').then((m) => m.previsaoMentores(d)).catch(() => null),
    // cliente atendido e programa de cada nota importada (script 98; sem ele, vale quem recebeu a nota)
    lerTodas('nota_alocacoes', 'nota_id, empresa_id, programa_nome, valor, conferir'),
    lerTodas('empresas', 'id, nome, razao_social'),
  ]);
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
  const retiradas = (movs.data || []).filter((m) => m.acao === 'retirada').map((m) => ({ data: m.data, valor: -Number(m.valor) }));
  const outrasEntradas = (movs.data || []).filter((m) => m.acao === 'entrada').map((m) => ({ data: m.data, valor: Number(m.valor) }));
  const reserva = (movs.data || []).filter((m) => m.acao === 'reserva').map((m) => ({ data: m.data, valor: -Number(m.valor) }));
  const anos = [...new Set(nf.itens.map((x) => Number(x.data.slice(0, 4))))].concat(anoAtual).filter((a, i, l) => l.indexOf(a) === i).sort();
  if (!est.ano || !anos.includes(Number(est.ano))) est.ano = anoAtual;
  const primeiroMesDespesas = d.despesas.reduce((m, x) => (x.data && (!m || x.data < m) ? x.data : m), null)?.slice(0, 7) || null;
  const dobro = D.despesasEmDobro(d.despesas);
  const metaDe = (m) => { const x = d.meses.find((y) => y.mes === m); return x && x.meta != null ? Number(x.meta) : null; };
  const nomeEmp = (id) => (id ? (empresas.get(id) || d.empresa(id)).nome : 'Sem cliente');
  const razaoEmp = (id) => (id ? (empresas.get(id) || d.empresa(id) || {}).razao_social || '' : '');
  const linkEmp = (id) => (id ? `<a href="#/vendas/empresa/${id}">${esc(nomeEmp(id))}</a>` : 'Sem cliente');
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
    const inad = D.inadimplencia({ receita, itens: nf.itens, hoje, cnpj });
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
          <div class="cartao numero"><b>${dinheiro(tot(receita.aReceber))}</b><span>faturado a receber · ${dinheiro(inad.vencido)} vencido</span></div>
          <div class="cartao numero"><b>${dinheiro(tot(receita.aFaturar))}</b><span>realizado a faturar (aconteceu e falta a nota)</span></div>
          <div class="cartao numero"><b>${dinheiro(tot(receita.contratado))}</b><span>contratado a realizar (módulos e parcelas à frente)</span></div>
        </div>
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

      <section id="ds-receita" class="cartao mt"><h3>Receita: contratada, a faturar, a receber e recebida</h3>
        <div class="grade g4 mt">
          <div class="cartao numero"><b>${dinheiro(tot(receita.contratado))}</b><span>contratado a realizar · ${so(receita.contratado).length} módulo(s) ou parcela(s) à frente</span></div>
          <div class="cartao numero"><b>${dinheiro(tot(receita.aFaturar))}</b><span>realizado a faturar · ${so(receita.aFaturar).length} sem nota</span></div>
          <div class="cartao numero"><b>${dinheiro(inad.aReceber)}</b><span>faturado a receber · ${dinheiro(inad.aReceber - inad.vencido)} a vencer</span></div>
          <div class="cartao numero"><b style="${inad.vencido ? 'color:var(--erro)' : ''}">${inad.pctAReceber == null ? '0%' : `${String(inad.pctAReceber).replace('.', ',')}%`}</b><span>inadimplência: ${dinheiro(inad.vencido)} vencido do que está a receber${inad.pct12 != null ? ` · ${String(inad.pct12).replace('.', ',')}% do faturado em 12 meses` : ''}</span></div></div>
        <div class="grade g2 mt">
          <div><h4>Vencido e não recebido, por tempo de atraso</h4><div class="tabela mt"><table><tbody>
            ${D.FAIXAS_ATRASO.map(([de, ate, nome]) => { const xs = so(receita.vencido).filter((x) => x.atraso >= de && x.atraso <= ate); return `<tr><td>${nome}</td><td class="fn-num" style="text-align:right">${xs.length}</td>${num(D.soma(xs, (x) => x.valor))}</tr>`; }).join('')}
          </tbody></table></div>
            ${inad.clientes.length ? `<div class="lista mt">${inad.clientes.map((c) => `<div class="item" style="grid-template-columns:1fr auto"><span class="nome">${linkEmp(c.empresa_id)}<br><span class="info">${c.qtd} nota(s) · até ${c.maior} dia(s) de atraso</span></span><b style="color:var(--erro)">${dinheiro(c.valor)}</b></div>`).join('')}</div>
              <p class="peq mt"><a href="#/financeiro/receber">Ver em A receber</a></p>` : '<p class="peq apagado mt">Nada vencido. 🎉</p>'}</div>
          <div><h4>Aconteceu e falta emitir a nota</h4>
            ${so(receita.aFaturar).length ? `<div class="lista mt">${so(receita.aFaturar).sort((a, b) => b.dias - a.dias).slice(0, 12).map((x) => `<div class="item" style="grid-template-columns:1fr auto"><span class="nome">${linkEmp(x.empresa_id)}<br><span class="info">${esc(x.descricao)} · ${dataBR(x.data)} (há ${x.dias} dia${x.dias === 1 ? '' : 's'})</span></span><b>${dinheiro(x.valor)}</b></div>`).join('')}</div>
              <p class="peq mt"><a href="#/financeiro/emitir">Emitir as notas</a></p>` : '<p class="peq apagado mt">Tudo o que aconteceu já tem nota. 🎉</p>'}
            <h4 class="mt">Contratado a realizar, por mês</h4>${contratadoPorMes(so(receita.contratado))}</div>
        </div>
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
        <li><b>DRE gerencial</b>: receita = notas do mês; impostos por competência (o Simples pago em novembro é do faturamento de outubro; mês sem nota não tem imposto; o que ainda não foi pago, pela alíquota real; a guia fixa de parcelamento e as taxas ficam numa linha própria; guia que não cabe em nenhum mês fica "para conferir"); mentores no mês dos serviços (a descrição do pagamento diz o mês; sem ela, o mês anterior ao pagamento); custos diretos = viagem, impressão, material e o que está ligado a turma, mentoria ou cliente; despesas da empresa = o resto.${socia ? ' Pró-labore pelos valores de Ajustes, como no Fechamento.' : ''}</li>
        <li><b>Fluxo de caixa realizado</b>: entra o recebido (pela data do recebimento) e outras entradas do extrato; sai o que foi pago (pela data de pagamento), as retiradas das sócias e o que foi para a reserva. <b>Projetado</b>: começa no saldo do último extrato de cada conta; entra o que está a receber (no vencimento) e o contratado (data + prazo do plano); sai o que está lançado e não pago, as contas fixas, os mentores, o imposto, a média dos outros custos e, se marcado, a média das retiradas.</li>
        ${repetidos.size ? '<li>Plano de faturamento lançado duas vezes conta uma vez só (o mais antigo).</li>' : ''}</ul></details>`;

    el.querySelector('#ds-ano').addEventListener('change', (ev) => { est.ano = Number(ev.target.value); guardar(); desenhar(); });
    el.querySelector('#ds-cnpj').addEventListener('change', (ev) => { est.cnpj = ev.target.value; guardar(); desenhar(); });
    el.querySelector('#ds-anos-cli').addEventListener('change', (ev) => { est.anosClientes = Number(ev.target.value); guardar(); desenharClientes(); });
    el.querySelector('#ds-busca').addEventListener('input', (ev) => { est.busca = ev.target.value; desenharClientes(); });
    el.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => { const alvo = el.querySelector(`#${b.dataset.ir}`); if (alvo) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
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
    desenharCaixa(ano);
  };

  // ---------- DRE ----------
  const desenharDre = (ano) => {
    const box = el.querySelector('#ds-dre');
    const pmTodos = D.porMes(nf.itens, 'todos');
    const r = D.dre({ ano, hoje, fat: (m) => pmTodos.get(m) || 0, despesas: d.despesas, proLabore: socia ? proLabore : 0, pctImposto: d.aliquota.pct,
      parceirosPrevistos: mentores ? (m) => mentores.totalDoMes(m) : null, retiradas, impostos: est.impostos, primeiroMesDespesas, parcelamento });
    const temParc = r.meses.some((l) => l.parcelamento), temConf = r.meses.some((l) => l.confirmar);
    const escolhaVivi = dreCfg.imposto ? ` (a escolha da Vivi${dreCfg.imposto_em ? ` em ${dataBR(String(dreCfg.imposto_em).slice(0, 10))}` : ''})` : '';
    const semDados = r.meses.every((l) => l.semDespesas);
    const linha = (rotulo, k, { forte = false, menos = false, pctK = null, ajuda = '', marca = null } = {}) => `<tr${forte ? ' class="fn-forte"' : ''}><td style="min-width:210px">${rotulo}${ajuda ? `<br><small class="apagado">${ajuda}</small>` : ''}</td>
      ${r.meses.map((l) => `<td class="fn-num" style="text-align:right;white-space:nowrap;${l[k] < 0 ? 'color:var(--erro)' : ''}">${l.semDespesas && k !== 'receita' ? '<span class="apagado">—</span>' : `${menos && l[k] ? '−' : ''}${reais(menos ? Math.abs(l[k]) : l[k])}${marca && l.estimado[marca] ? '<sup title="estimado">*</sup>' : ''}${pctK && l[pctK] != null ? `<br><small class="apagado">${String(l[pctK]).replace('.', ',')}%</small>` : ''}`}</td>`).join('')}
      <td class="fn-num" style="text-align:right;white-space:nowrap;${r.acumulado[k] < 0 ? 'color:var(--erro)' : ''}"><b>${menos && r.acumulado[k] ? '−' : ''}${reais(menos ? Math.abs(r.acumulado[k]) : r.acumulado[k])}</b>${pctK && r.acumulado[pctK] != null ? `<br><small class="apagado">${String(r.acumulado[pctK]).replace('.', ',')}%</small>` : ''}</td></tr>`;
    box.innerHTML = `<div class="linha"><h3 style="flex:1">DRE gerencial de ${ano}: mensal e acumulada</h3>
        <label class="peq linha" style="gap:6px;align-items:center">Impostos <select id="ds-imp" data-busca="nao" style="width:auto">
          <option value="guia"${est.impostos === 'guia' ? ' selected' : ''}>por competência: a guia paga do mês${dreCfg.imposto === 'guia' ? escolhaVivi : ''}</option>
          <option value="aliquota"${est.impostos === 'aliquota' ? ' selected' : ''}>por competência: faturado × alíquota${dreCfg.imposto === 'aliquota' ? escolhaVivi : ''}</option>
          <option value="caixa"${est.impostos === 'caixa' ? ' selected' : ''}>no mês em que foram pagos (caixa)</option></select></label></div>
      <p class="peq apagado mt">${est.impostos === 'guia' ? 'Por competência: o imposto de cada mês é a guia do Simples daquele faturamento (paga no mês seguinte). Mês sem nota emitida não tem imposto.'
        : est.impostos === 'aliquota' ? `Por competência: o imposto de cada mês é o faturado do mês × a alíquota efetiva do Simples (${String((r.efetiva || {}).pct || 0).replace('.', ',')}%, das guias de ${(r.efetiva || {}).meses || 0} meses). Mês sem nota emitida não tem imposto.`
          : 'Caixa: cada guia no mês em que foi paga (por isso um mês sem nota pode ter imposto).'}
        ${!dreCfg.imposto ? ' Qual dos dois jeitos de competência usar é uma das <a href="#/financeiro/conferir">perguntas para a Vivi</a>.' : ''}</p>
      ${temConf && est.impostos !== 'caixa' ? `<div class="aviso mt"><b>${r.paraConferir.length === 1 ? '1 guia de imposto' : `${r.paraConferir.length} guias de imposto`} com o mês para conferir</b> (${dinheiro(D.soma(r.paraConferir, (x) => x.valor))}): o mês anterior ao pagamento não teve nota, ou já tinha outra guia. Ficam na linha "Guias de imposto para conferir", no mês em que foram pagas, até a Vivi dizer de que mês são em <a href="#/financeiro/conferir">Conferir</a>.</div>` : ''}
      ${semDados ? `<p class="aviso mt">As despesas começaram a ser lançadas na plataforma em ${primeiroMesDespesas ? maiuscula(F.nomeMes(primeiroMesDespesas)) : 'janeiro de 2026'}: para ${ano} só dá para mostrar a receita.</p>` : ''}
      ${dobro.length ? `<div class="aviso mt">${dobro.length === 1 ? '1 despesa parece lançada' : `${dobro.length} despesas parecem lançadas`} <b>duas vezes</b> (${dinheiro(F.soma(dobro, ([a]) => a.valor))} a mais nos custos): a conta fixa e a mesma saída criada de novo pelo extrato. A DRE soma como está lançado. <a href="#/financeiro/conferir">Juntar em Conferir</a>
        <details class="mt"><summary>Ver quais</summary><ul class="peq" style="margin:6px 0 0 18px">${dobro.map(([a, b]) => `<li>${esc(a.descricao)} (${dataBR(a.data)}) e ${esc(b.descricao)} (${dataBR(b.data)}): ${dinheiro(a.valor)}</li>`).join('')}</ul></details></div>` : ''}
      <div class="tabela mt"><table><thead><tr><th></th>${r.meses.map((l) => `<th style="text-align:right">${maiuscula(F.nomeMes(l.mes, true))}${l.parcial ? '*' : ''}</th>`).join('')}<th style="text-align:right">Acumulado</th></tr></thead><tbody>
        ${linha('Receita bruta (notas emitidas)', 'receita', { forte: true })}
        ${linha('(−) Impostos sobre o faturamento', 'impostos', { menos: true, marca: 'impostos', ajuda: 'Simples e INSS' })}
        ${linha('= Receita líquida', 'liquida', { forte: true })}
        ${linha('(−) Mentores parceiros', 'parceiros', { menos: true, marca: 'parceiros' })}
        ${linha('(−) Custos diretos dos programas', 'diretos', { menos: true, ajuda: 'viagem, impressão, material e o que é de turma ou cliente' })}
        ${linha('= Margem de contribuição', 'margem', { forte: true, pctK: 'margemPct' })}
        ${linha('(−) Despesas da empresa', 'empresa', { menos: true, ajuda: 'equipe, contabilidade, marketing, banco…' })}
        ${temParc && est.impostos !== 'caixa' ? linha('(−) Parcelamento de impostos antigos e taxas', 'parcelamento', { menos: true, ajuda: `pelo mês do pagamento${parcelamento.ligado !== false && !(dreCfg.parcelamento && dreCfg.parcelamento.resposta_em) ? ' · a guia fixa de R$ 534,93 ainda falta a Vivi confirmar' : ''}` }) : ''}
        ${temConf && est.impostos !== 'caixa' ? linha('(−) Guias de imposto para conferir', 'confirmar', { menos: true, ajuda: 'mês a confirmar · pelo mês do pagamento' }) : ''}
        ${linha(socia ? '= Resultado operacional' : '= Resultado operacional (antes do pró-labore e da distribuição)', 'operacional', { forte: true })}
        ${socia ? `${linha('(−) Pró-labore das sócias', 'proLabore', { menos: true, ajuda: `${reais(proLabore)} por mês (Ajustes)` })}
          ${linha('= Resultado do mês (para o caixa e a distribuição)', 'resultado', { forte: true, pctK: 'resultadoPct' })}
          <tr><td colspan="${r.meses.length + 2}" class="apagado peq" style="padding-top:14px">Para conferir (fora do resultado):</td></tr>
          ${linha('Despesas pessoais das sócias', 'socias', { ajuda: 'saem da parte de cada uma' })}
          ${linha('Retiradas das sócias (extrato)', 'retiradas', { ajuda: 'o que saiu do banco' })}` : ''}
      </tbody></table></div>
      <p class="peq apagado">* estimado: ${est.impostos === 'aliquota' ? 'imposto pela alíquota efetiva' : `imposto ainda não pago (pela alíquota real de ${String(d.aliquota.pct).replace('.', ',')}%)`} ou mentores do mês ainda não pagos (pelas aulas e sessões). Mês com * no título: até hoje.</p>`;
    box.querySelector('#ds-imp').addEventListener('change', (ev) => { est.impostos = est.impostosTela = ev.target.value; desenharDre(ano); });
    box._dre = r;
  };

  // ---------- fluxo de caixa ----------
  const movimentosProjetados = () => {
    const mesAtual = hoje.slice(0, 7);
    const fimMes = D.somarMeses(mesAtual, 5);
    const depois = (dia) => (dia < hoje ? hoje : dia);
    const movs2 = [];
    const emp = (l) => nomeEmp(l.empresa_id);
    for (const x of receita.aReceber) movs2.push({ dia: depois(x.vencimento), valor: x.valor, tipo: 'receber', rotulo: `${emp(x)} · ${x.descricao}${x.atraso ? ' (vencida)' : ''}` });
    for (const x of [...receita.aFaturar, ...receita.contratado]) {
      const dia = D.somarDias(x.data, Number((d.plano(x.plano_id) || {}).prazo_dias ?? 30));
      if (D.mesDe(dia) <= fimMes) movs2.push({ dia: depois(dia), valor: x.valor, tipo: 'contratado', rotulo: `${emp(x)} · ${x.descricao}` });
    }
    for (const x of d.despesas) if (!x.pago_em && x.data && x.data >= D.somarDias(hoje, -60) && D.mesDe(x.data) <= fimMes && x.categoria !== 'socia') movs2.push({ dia: depois(x.data), valor: -Number(x.valor), tipo: 'lancada', rotulo: x.descricao });
    const meses = [0, 1, 2, 3, 4, 5].map((k) => D.somarMeses(mesAtual, k));
    for (const m of meses.slice(1)) for (const f of d.fixas.filter((y) => y.ativo !== false)) {
      if (d.despesas.some((x) => x.fixa_id === f.id && x.competencia && x.competencia.slice(0, 7) === m)) continue;
      movs2.push({ dia: `${m}-${String(Math.min(28, f.dia || 10)).padStart(2, '0')}`, valor: -Number(f.valor), tipo: 'fixa', rotulo: f.descricao });
    }
    const pmTodos = D.porMes(nf.itens, 'todos');
    for (const m of [D.somarMeses(mesAtual, -1), ...meses.slice(0, 5)]) {
      const pagar = `${D.somarMeses(m, 1)}-05`;
      if (mentores) {
        const v = F.soma(mentores.parceiros, (p) => { const x = mentores.doMes(p.id, m); return x.pago ? 0 : x.total; });
        if (v && (pagar >= hoje || m === D.somarMeses(mesAtual, -1))) movs2.push({ dia: depois(pagar), valor: -v, tipo: 'mentores', rotulo: `Mentores parceiros de ${F.nomeMes(m)}` });
      }
      const mesPaga = D.somarMeses(m, 1);
      const jaLancado = d.despesas.some((x) => x.categoria === 'impostos' && D.mesDe(x.data) === mesPaga);
      const base = (pmTodos.get(m) || 0) + D.soma([...receita.aFaturar, ...receita.contratado].filter((x) => D.mesDe(x.data) === m && !x.semNota), (x) => x.valor);
      const dia = `${mesPaga}-20`;
      if (!jaLancado && base && dia >= hoje) movs2.push({ dia, valor: -F.impostoSobre(base, d.aliquota.pct), tipo: 'imposto', rotulo: `Imposto sobre ${F.nomeMes(m)}` });
    }
    const ultimos3 = [1, 2, 3].map((k) => D.somarMeses(mesAtual, -k));
    const outrosMedia = D.arred(D.soma(d.despesas.filter((x) => ultimos3.includes(D.mesDe(x.data)) && !x.fixa_id && !['parceiros', 'impostos', 'socia'].includes(x.categoria)), (x) => x.valor) / 3);
    const retMedia = D.arred(D.soma(retiradas.filter((x) => ultimos3.includes(D.mesDe(x.data))), (x) => x.valor) / 3);
    for (const m of meses.slice(1)) {
      if (outrosMedia) movs2.push({ dia: `${m}-15`, valor: -outrosMedia, tipo: 'outros', rotulo: 'Outros custos (média dos 3 últimos meses)' });
      if (retMedia && est.retiradas) movs2.push({ dia: `${m}-10`, valor: -retMedia, tipo: 'retirada', rotulo: 'Retiradas das sócias (média dos 3 últimos meses)' });
    }
    return { movs: movs2, retMedia };
  };
  const desenharCaixa = (ano) => {
    const box = el.querySelector('#ds-caixa');
    const real = D.fluxoRealizado({ ano, hoje, recebidos: receita.recebido, outrasEntradas, despesas: d.despesas, retiradas, reserva });
    const ultimos = new Map();
    for (const x of d.extratos || []) if (x.saldo_final != null && (!ultimos.has(x.conta) || x.periodo_ate > ultimos.get(x.conta).periodo_ate)) ultimos.set(x.conta, x);
    const contas = [...ultimos.values()];
    const saldo = F.soma(contas, (x) => x.saldo_final);
    const { movs: mp, retMedia } = movimentosProjetados();
    const proj = D.fluxoProjetado({ hoje, saldo, movimentos: mp, meses: 6 });
    const inicio = d.config.inicio || '2026-11';
    const tabelaReal = (ls, velhos = false) => (!ls.length ? '<p class="peq apagado mt">Nenhum mês ainda.</p>' : (() => {
      let acum = 0;
      return `<div class="tabela mt"><table><thead><tr><th>Mês</th><th style="text-align:right">Recebido</th><th style="text-align:right">Outras entradas</th><th style="text-align:right">Contas pagas</th><th style="text-align:right">Retiradas das sócias</th><th style="text-align:right">Para a reserva</th><th style="text-align:right">Saldo do mês</th>${velhos ? '' : '<th style="text-align:right">Acumulado</th>'}</tr></thead><tbody>
        ${ls.map((l) => { acum = D.arred(acum + l.saldo); return `<tr${velhos ? ' class="apagado"' : ''}><td>${maiuscula(F.nomeMes(l.mes, true))}${l.parcial ? ' (até hoje)' : ''}</td>
          <td class="fn-num" style="text-align:right;color:var(--ok)">${reais(l.recebido)}</td><td class="fn-num" style="text-align:right">${l.outras ? reais(l.outras) : '—'}</td><td class="fn-num" style="text-align:right;color:var(--erro)">${reais(l.pago + l.pessoais)}</td>
          <td class="fn-num" style="text-align:right">${l.retiradas ? reais(l.retiradas) : '—'}</td><td class="fn-num" style="text-align:right">${l.reserva ? reais(l.reserva) : '—'}</td>
          <td class="fn-num" style="text-align:right;${l.saldo < 0 ? 'color:var(--erro)' : ''}">${reais(l.saldo)}</td>${velhos ? '' : `<td class="fn-num" style="text-align:right;${acum < 0 ? 'color:var(--erro)' : ''}">${reais(acum)}</td>`}</tr>`; }).join('')}
      </tbody></table></div>`; })());
    const tipos = [['receber', 'Notas a receber'], ['contratado', 'Módulos e parcelas sem nota'], ['lancada', 'Contas lançadas'], ['fixa', 'Contas fixas'], ['mentores', 'Mentores parceiros'],
      ['imposto', 'Imposto (estimado)'], ['outros', 'Outros custos (média)'], ['retirada', 'Retiradas das sócias (média)']];
    box.innerHTML = `<h3>Fluxo de caixa</h3>
      <h4 class="mt">Realizado em ${ano}</h4>
      ${tabelaReal(real.meses.filter((l) => l.mes >= inicio))}
      ${real.meses.some((l) => l.mes < inicio) ? `<details class="mt"><summary class="peq">Os meses antes de ${F.nomeMes(inicio)} (incompletos: recebimentos e retiradas ficavam só na planilha da Cintia)</summary>${tabelaReal(real.meses.filter((l) => l.mes < inicio), true)}</details>` : ''}
      <p class="peq apagado">Recebido = pela data em que o dinheiro entrou. Retiradas das sócias entram pelos extratos conferidos.</p>
      <div class="linha mt"><h4 style="flex:1">Projetado: os próximos 6 meses</h4>
        ${retMedia ? `<label class="check peq"><input type="checkbox" id="ds-ret"${est.retiradas ? ' checked' : ''}><span>Contar as retiradas das sócias (${dinheiro(retMedia)}/mês)</span></label>` : ''}</div>
      <p class="peq apagado">Começa em ${contas.length ? `<b>${dinheiro(saldo)}</b>, o saldo do último extrato de cada conta` : '<b>R$ 0</b>: ainda não há extrato importado'}. O fundo de reserva fica de fora.</p>
      <div class="tabela mt"><table><thead><tr><th></th>${proj.meses.map((x) => `<th style="text-align:right">${maiuscula(F.nomeMes(x.mes, true))}</th>`).join('')}</tr></thead><tbody>
        <tr><td style="min-width:210px">Saldo no começo</td>${proj.meses.map((x) => num(x.inicio, reais)).join('')}</tr>
        ${tipos.filter(([k]) => proj.meses.some((x) => x.porTipo[k])).map(([k, t]) => `<tr><td>${k === 'receber' || k === 'contratado' ? '+ ' : '− '}${t}</td>${proj.meses.map((x) => `<td class="fn-num" style="text-align:right;color:${(x.porTipo[k] || 0) < 0 ? 'var(--erro)' : 'var(--ok)'}">${x.porTipo[k] ? reais(Math.abs(x.porTipo[k])) : '—'}</td>`).join('')}</tr>`).join('')}
        <tr class="fn-forte"><td>Saldo no fim</td>${proj.meses.map((x) => `<td class="fn-num" style="text-align:right;${x.saldo < 0 ? 'color:var(--erro)' : ''}">${reais(x.saldo)}</td>`).join('')}</tr>
      </tbody></table></div>
      <p class="peq mt">Menor saldo: <b style="${proj.menor.saldo < 0 ? 'color:var(--erro)' : ''}">${dinheiro(proj.menor.saldo)}</b> no fim de ${F.nomeMes(proj.menor.mes)} · em 6 meses: <b>${dinheiro(proj.final)}</b>. O que venceu e não entrou (ou não foi pago) conta no mês atual.</p>`;
    const cb = box.querySelector('#ds-ret');
    if (cb) cb.addEventListener('change', () => { est.retiradas = cb.checked; guardar(); desenharCaixa(ano); });
    box._real = real; box._proj = proj;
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
    const so = (l) => (cnpj === 'todos' ? l : l.filter((x) => x.cnpj === cnpj));
    aba('Receita', [['Situação', 'Cliente', 'Descrição', 'Data', 'Vencimento', 'Dias de atraso', 'Valor'],
      ...so(receita.contratado).map((x) => ['Contratado a realizar', nomeEmp(x.empresa_id), x.descricao, x.data, '', '', x.valor]),
      ...so(receita.aFaturar).map((x) => ['Realizado a faturar', nomeEmp(x.empresa_id), x.descricao, x.data, '', '', x.valor]),
      ...so(receita.aReceber).map((x) => [x.atraso ? 'Vencido' : 'A vencer', nomeEmp(x.empresa_id), x.descricao, x.emissao || x.data, x.vencimento, x.atraso || 0, x.valor])]);
    const dreBox = el.querySelector('#ds-dre')._dre;
    if (dreBox) {
      const ks = [['Receita bruta (notas emitidas)', 'receita'], ['Impostos', 'impostos'], ['Receita líquida', 'liquida'], ['Mentores parceiros', 'parceiros'], ['Custos diretos dos programas', 'diretos'],
        ['Margem de contribuição', 'margem'], ['Despesas da empresa', 'empresa'], ['Parcelamento de impostos antigos e taxas', 'parcelamento'], ['Guias de imposto para conferir', 'confirmar'], ['Resultado operacional', 'operacional'], ...(socia ? [['Pró-labore das sócias', 'proLabore'], ['Resultado do mês', 'resultado'], ['Despesas pessoais das sócias', 'socias'], ['Retiradas das sócias', 'retiradas']] : [])];
      aba(`DRE ${ano}`, [['', ...dreBox.meses.map((l) => maiuscula(F.nomeMes(l.mes, true))), 'Acumulado'], ...ks.map(([t, k]) => [t, ...dreBox.meses.map((l) => l[k]), dreBox.acumulado[k]])]);
    }
    const cx = el.querySelector('#ds-caixa');
    if (cx._real) aba(`Caixa realizado ${ano}`, [['Mês', 'Recebido', 'Outras entradas', 'Contas pagas', 'Retiradas das sócias', 'Para a reserva', 'Saldo do mês', 'Acumulado'],
      ...cx._real.meses.map((l) => [maiuscula(F.nomeMes(l.mes)), l.recebido, l.outras, D.arred(l.pago + l.pessoais), l.retiradas, l.reserva, l.saldo, l.acumulado])]);
    if (cx._proj) aba('Caixa projetado', [['Mês', 'Saldo no começo', 'Entra', 'Sai', 'Saldo no fim'], ...cx._proj.meses.map((x) => [maiuscula(F.nomeMes(x.mes)), x.inicio, x.entra, x.sai, x.saldo]),
      [], ['Data', 'O quê', 'Valor'], ...cx._proj.meses.flatMap((x) => x.itens).sort((a, b) => a.dia.localeCompare(b.dia)).map((m) => [m.dia, m.rotulo, m.valor])]);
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
