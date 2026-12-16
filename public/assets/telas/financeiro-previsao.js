// Financeiro → Previsão (pedido da Viviane pelo WhatsApp, 16/12/2026: "criar uma visão de faturamento futuro: previsão de
// fluxo de faturamento, baseado nas propostas que vão sendo fechadas e forma de pagamento, assim como temos no Excel hoje").
// Mês a mês, do mês atual em diante:
//  contratado        = linhas a receber dos planos (módulo a módulo ou parcela a parcela), separado pelos dois CNPJs;
//  vendido sem plano = venda fechada (Vendas) que ainda não tem plano de faturamento: espalhada pelas datas dos módulos da turma ou
//                      pelas parcelas que a proposta diz; "Montar plano" deixa exato;
//  em negociação     = propostas em aberto × chance (só para olhar; não entra no total);
//  entra no caixa    = quando o dinheiro deve entrar (vencimento da nota; sem nota, data + prazo do plano).
// O que ainda não está na plataforma (como as linhas de janeiro da planilha da Cintia) entra por "+ Previsão avulsa" (um plano
// avulso, com as parcelas e datas). Contas em ../relatorios-financeiros.js.
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { dinheiro } from './vendas.js';
import * as F from '../financeiro-regras.js';
import * as R from '../relatorios-financeiros.js';

const CHAVE = 'mentorei.previsao';
const est = (() => { try { return { meses: 12, negociacao: true, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch (_) { return { meses: 12, negociacao: true }; } })();
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(est)); } catch (_) { /* sem armazenamento */ } };
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export async function abaPrevisao(ctx, d, el) {
  el.innerHTML = '<p class="carregando">Montando a previsão…</p>';
  const [ops, props] = await Promise.all([
    sb.from('oportunidades').select('id, empresa_id, titulo, valor, etapa, chance, fechamento_previsto, fechado_em, turma_id, programa_id').in('etapa', ['fechado', 'proposta', 'negociacao']),
    sb.from('propostas').select('oportunidade_id, versao, conteudo->pagamento, conteudo->condicoes'),
  ]);
  if (ops.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(ops.error))}</div>`; return; }
  const propostas = (props.error ? [] : props.data || []).map((p) => ({ oportunidade_id: p.oportunidade_id, versao: p.versao, conteudo: { pagamento: p.pagamento || '', condicoes: p.condicoes || '' } }));
  const nomeEmpresa = (id) => d.empresa(id).nome;
  // plano lançado duas vezes (mesmas parcelas) conta uma vez só
  const repetidos = R.planosRepetidos(d.planos, d.receber);

  const desenhar = () => {
    const hoje = hojeISO();
    const pv = R.previsao({ hoje, meses: est.meses, linhas: d.receber.filter((l) => !repetidos.has(l.plano_id)), planos: d.planos, cnpjDe: d.cnpjDe, oportunidades: ops.data || [], propostas,
      turmas: d.turmas, modulos: d.modulos, programas: d.programas, nomeEmpresa });
    const meta = (m) => { const x = d.meses.find((y) => y.mes === m); return x && x.meta != null ? Number(x.meta) : null; };
    const p3 = R.soma(pv.meses.slice(0, 3), (x) => x.previsto);
    const neg = R.soma(pv.meses, (x) => x.negociacao.total);
    const maior = Math.max(1, ...pv.meses.map((x) => x.previsto + (est.negociacao ? x.negociacao.total : 0)), ...pv.meses.map((x) => meta(x.mes) || 0));
    const nomeCnpj = (k) => esc(d.cnpjs[k].apelido || d.cnpjs[k].nome);
    el.innerHTML = `
      <div class="linha ag-filtros" style="margin-bottom:12px">
        <select id="pv-meses" aria-label="Quantos meses" data-busca="nao">${[6, 12, 18].map((n) => `<option value="${n}"${n === est.meses ? ' selected' : ''}>Próximos ${n} meses</option>`).join('')}</select>
        <label class="check"><input type="checkbox" id="pv-neg"${est.negociacao ? ' checked' : ''}> Mostrar o que está em negociação (× chance)</label>
        <span style="flex:1"></span>
        <button class="btn peq" type="button" id="pv-avulsa" title="Venda que ainda não está na plataforma: lança as parcelas e as datas">+ Previsão avulsa</button>
        <button class="btn peq" type="button" id="pv-excel">Baixar em Excel</button></div>
      <div class="grade g4">
        <div class="cartao numero destaque"><b>${dinheiro(p3)}</b><span>previsto para os próximos 3 meses</span></div>
        <div class="cartao numero"><b>${dinheiro(pv.total)}</b><span>previsto em ${est.meses} meses (contratado + vendido sem plano)</span></div>
        <div class="cartao numero"><b>${dinheiro(R.soma(pv.meses, (x) => x.estimado.total))}</b><span>vendido sem plano de faturamento (estimado)</span></div>
        <div class="cartao numero"><b>${dinheiro(neg)}</b><span>em negociação × chance (fora do total)</span></div></div>
      <div class="cartao mt"><h3>Faturamento previsto por mês</h3>
        <div class="fn-barras mt pv-barras" aria-label="Previsão por mês">${pv.meses.map((x) => { const mt = meta(x.mes); return `
          <button type="button" class="fn-barra" data-mes="${x.mes}" title="${esc(F.nomeMes(x.mes))}: ${dinheiro(x.previsto)}${mt ? ` · meta ${dinheiro(mt)}` : ''}">
            <span>${maiuscula(F.nomeMes(x.mes, true))}</span>
            <span class="fn-trilho pv-trilho"><i style="width:${Math.round(x.contratado.total / maior * 100)}%"></i><i class="pv-est" style="width:${Math.round(x.estimado.total / maior * 100)}%"></i>${est.negociacao ? `<i class="pv-neg" style="width:${Math.round(x.negociacao.total / maior * 100)}%"></i>` : ''}${mt ? `<em style="left:${Math.round(mt / maior * 100)}%"></em>` : ''}</span>
            <span class="fn-v">${dinheiro(x.previsto)}</span></button>`; }).join('')}</div>
        <p class="peq apagado mt"><span class="pv-leg"></span> contratado · <span class="pv-leg pv-est"></span> vendido sem plano (estimado)${est.negociacao ? ' · <span class="pv-leg pv-neg"></span> em negociação × chance' : ''} · traço vermelho = meta do mês. Clique num mês para ver cada lançamento.</p>
        <div class="tabela mt"><table><thead><tr><th>Mês</th><th style="text-align:right">${nomeCnpj('principal')}</th><th style="text-align:right">${nomeCnpj('outro')}</th><th style="text-align:right">Vendido sem plano</th><th style="text-align:right">Total previsto</th><th style="text-align:right">Meta</th><th style="text-align:right">Entra no caixa</th>${est.negociacao ? '<th style="text-align:right">Em negociação</th>' : ''}</tr></thead><tbody>
          ${pv.meses.map((x) => { const mt = meta(x.mes); return `<tr class="clicavel" data-mes="${x.mes}"><td><b>${maiuscula(F.nomeMes(x.mes))}</b>${x.mes === hoje.slice(0, 7) ? `<br><small class="apagado">${dinheiro(x.feito)} já aconteceu</small>` : ''}</td>
            <td class="fn-num" style="text-align:right">${dinheiro(x.contratado.principal)}</td><td class="fn-num" style="text-align:right">${dinheiro(x.contratado.outro)}</td>
            <td class="fn-num" style="text-align:right">${x.estimado.total ? dinheiro(x.estimado.total) : '—'}</td><td class="fn-num" style="text-align:right"><b>${dinheiro(x.previsto)}</b></td>
            <td class="fn-num" style="text-align:right">${mt ? `${dinheiro(mt)}<br><small class="${x.previsto >= mt ? '' : 'apagado'}">${Math.round(x.previsto / mt * 100)}%</small>` : '—'}</td>
            <td class="fn-num" style="text-align:right">${dinheiro(x.recebimento)}</td>${est.negociacao ? `<td class="fn-num apagado" style="text-align:right">${x.negociacao.total ? dinheiro(x.negociacao.total) : '—'}</td>` : ''}</tr>`; }).join('')}
          <tr class="fn-forte"><td>Total</td><td class="fn-num" style="text-align:right">${dinheiro(R.soma(pv.meses, (x) => x.contratado.principal))}</td><td class="fn-num" style="text-align:right">${dinheiro(R.soma(pv.meses, (x) => x.contratado.outro))}</td>
            <td class="fn-num" style="text-align:right">${dinheiro(R.soma(pv.meses, (x) => x.estimado.total))}</td><td class="fn-num" style="text-align:right">${dinheiro(pv.total)}</td><td></td><td class="fn-num" style="text-align:right">${dinheiro(R.soma(pv.meses, (x) => x.recebimento))}</td>${est.negociacao ? `<td class="fn-num" style="text-align:right">${dinheiro(neg)}</td>` : ''}</tr>
        </tbody></table></div></div>
      ${pv.semPlano.length ? `<div class="cartao mt"><h3>Vendas fechadas sem plano de faturamento (${pv.semPlano.length})</h3>
        <p class="peq apagado">Entram na previsão como estimativa (pelas datas dos módulos ou pelas parcelas da proposta). Monte o plano para ficar exato e a nota aparecer na hora certa.</p>
        <div class="lista mt">${pv.semPlano.map((s) => `<div class="item" style="grid-template-columns:1fr auto"><span><span class="nome">${esc(nomeEmpresa(s.empresa_id))} · ${esc(s.titulo || 'Venda')}</span><br>
          <span class="info">${dinheiro(s.valor)}${s.passado ? ` · ${dinheiro(s.passado)} de módulos que já aconteceram e ainda não foram faturados` : ''}</span></span>
          <span class="linha" style="gap:6px"><a class="btn peq" href="#/vendas/oportunidade/${s.oportunidade_id}">Ver a venda</a><button class="btn peq pri" type="button" data-montar="${s.turma_id ? `turma:${s.turma_id}` : s.programa_id ? `programa:${s.programa_id}` : 'avulso:'}">Montar plano</button></span></div>`).join('')}</div></div>` : ''}
      <details class="cartao mt"><summary><b>Como a previsão é feita</b></summary><ul class="peq" style="margin:8px 0 0 18px">
        <li><b>Contratado</b>: as linhas dos planos de faturamento (aba Turmas e mentorias), pela data do módulo ou da parcela, separadas pelo CNPJ que emite a nota. Módulo remarcado muda de mês sozinho.</li>
        <li><b>Vendido sem plano</b>: venda fechada em Vendas sem plano ainda. Com turma, o valor se divide pelos módulos (só os de hoje em diante entram); sem turma, em parcelas mensais a partir do mês seguinte ao fechamento (quantas parcelas a proposta diz, senão à vista).</li>
        <li><b>Em negociação</b>: propostas enviadas e em negociação × a chance da oportunidade (padrão 50% e 70%), a partir do mês seguinte ao fechamento previsto. Só para olhar: não soma no total.</li>
        <li><b>Entra no caixa</b>: vencimento da nota emitida; sem nota, a data + o prazo do plano (30 dias, se não disser). O que já venceu e não entrou aparece no mês atual.</li>
        <li>Venda que ainda não está na plataforma (por exemplo, combinada por WhatsApp): <b>+ Previsão avulsa</b> cria um plano avulso com as parcelas e as datas.</li></ul></details>`;

    el.querySelector('#pv-meses').addEventListener('change', (ev) => { est.meses = Number(ev.target.value); guardar(); desenhar(); });
    el.querySelector('#pv-neg').addEventListener('change', (ev) => { est.negociacao = ev.target.checked; guardar(); desenhar(); });
    el.querySelector('#pv-avulsa').addEventListener('click', () => d.editorPlano({ tipo: 'avulso' }));
    el.querySelector('#pv-excel').addEventListener('click', () => baixarExcel(d, pv, meta, nomeEmpresa));
    el.querySelectorAll('[data-montar]').forEach((b) => b.addEventListener('click', () => { const [tipo, id] = b.dataset.montar.split(':'); d.editorPlano(id ? { tipo, id } : { tipo: 'avulso' }); }));
    el.querySelectorAll('[data-mes]').forEach((b) => b.addEventListener('click', () => detalheMes(d, pv.meses.find((x) => x.mes === b.dataset.mes), nomeEmpresa)));
  };
  desenhar();
}

function detalheMes(d, x, nomeEmpresa) {
  if (!x) return;
  const linha = (i) => `<tr><td>${i.data ? dataBR(i.data) : '—'}</td><td>${esc(i.descricao || nomeEmpresa(i.empresa_id))}${i.como ? ` <small class="apagado">(${esc(i.como)})</small>` : ''}</td>
    <td class="peq">${i.tipo === 'linha' ? `${esc(d.cnpjs[i.cnpj].apelido || d.cnpjs[i.cnpj].nome)} · ${esc((F.SITUACOES[i.situacao] || i.situacao || '').toLowerCase())}` : i.tipo === 'venda' ? 'estimado' : 'em negociação'}</td>
    <td class="fn-num" style="text-align:right">${dinheiro(i.valor)}</td></tr>`;
  const bloco = (t, l) => (l.length ? `<h4 class="mt2">${t} · ${dinheiro(R.soma(l, (i) => i.valor))}</h4><div class="tabela mt"><table><thead><tr><th>Data</th><th>O quê</th><th>Como</th><th style="text-align:right">Valor</th></tr></thead><tbody>${l.map(linha).join('')}</tbody></table></div>` : '');
  const html = `${bloco('Contratado', x.contratado.itens)}${bloco('Vendido sem plano (estimado)', x.estimado.itens)}${bloco('Em negociação × chance (fora do total)', x.negociacao.itens)}
    ${!x.contratado.itens.length && !x.estimado.itens.length && !x.negociacao.itens.length ? '<p class="apagado">Nada previsto para este mês ainda.</p>' : ''}
    <p class="peq apagado mt2">Para mudar valor ou data de uma linha contratada: Financeiro → Turmas e mentorias → abrir o plano.</p>`;
  import('./agenda-dados.js').then(({ janela }) => janela(`${maiuscula(F.nomeMes(x.mes))} · ${dinheiro(x.previsto)} previsto`, html, { largura: 820 }));
}

async function baixarExcel(d, pv, meta, nomeEmpresa) {
  let XLSX;
  try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
  const wb = XLSX.utils.book_new();
  const n = (k) => d.cnpjs[k].apelido || d.cnpjs[k].nome;
  const resumo = [['Previsão de faturamento · Mentorei'], [`Gerada em ${dataBR(hojeISO())}`], [],
    ['Mês', `Contratado ${n('principal')}`, `Contratado ${n('outro')}`, 'Vendido sem plano (estimado)', 'Total previsto', 'Meta', 'Entra no caixa', 'Em negociação × chance'],
    ...pv.meses.map((x) => [F.nomeMes(x.mes), x.contratado.principal, x.contratado.outro, x.estimado.total, x.previsto, meta(x.mes) || '', x.recebimento, x.negociacao.total])];
  const ws = XLSX.utils.aoa_to_sheet(resumo); ws['!cols'] = [18, 16, 16, 18, 16, 14, 16, 18].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, 'Por mês');
  const det = [['Mês', 'Data', 'Cliente', 'O quê', 'Tipo', 'CNPJ', 'Valor'],
    ...pv.meses.flatMap((x) => [...x.contratado.itens.map((i) => [x.mes, i.data || '', nomeEmpresa(i.empresa_id), i.descricao, 'Contratado', n(i.cnpj), i.valor]),
      ...x.estimado.itens.map((i) => [x.mes, i.data || '', nomeEmpresa(i.empresa_id), `${i.descricao} (${i.como || ''})`, 'Vendido sem plano (estimado)', '', i.valor]),
      ...x.negociacao.itens.map((i) => [x.mes, '', nomeEmpresa(i.empresa_id), i.descricao, 'Em negociação × chance', '', i.valor])])];
  const ws2 = XLSX.utils.aoa_to_sheet(det); ws2['!cols'] = [9, 12, 30, 60, 26, 16, 14].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws2, 'Cada lançamento');
  XLSX.writeFile(wb, `Previsao de faturamento Mentorei ${hojeISO()}.xlsx`);
}
