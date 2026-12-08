// Painel do ROI de um treinamento (script 89): #/roi/<acordo>[/<aba>]. Para o RH do cliente e a administração.
// Abas: Resumo (ROI, os 5 andares, indicadores, alertas e linha do tempo), Resultados e ROI (memória de cálculo de cada número,
// métodos lado a lado, ganhos intangíveis, regras), Evolução e aplicação (percepções antes e depois por quem avalia, aplicação,
// barreiras, histórias sem nome, encontros), Lançar números (roi-numeros.js), Pesquisas (roi-pesquisas.js) e Acordo (o combinado).
// Tudo calculado na hora por roi-regras.js; nada de nomes de pessoas nem respostas individuais (pesquisas só com 3 ou mais).
import { sb, esc, dataBR, avisar, explicarErro } from '../base.js';
import * as R from '../roi-regras.js';
import { carregarAcordo, salvarAcordo, erroHtml, nomeEmpresa } from './roi-dados.js';
import { STATUS } from './roi.js';

const ABAS = [['resumo', 'Resumo'], ['resultados', 'Resultados e ROI'], ['evolucao', 'Evolução e aplicação'], ['numeros', 'Lançar números'], ['pesquisas', 'Pesquisas'], ['acordo', 'Acordo']];

// os 5 andares: participação, satisfação, intenção de usar, aplicação no trabalho e resultado
export function andares(d, calc) {
  const t = d.treinamento || {}, A = d.acordo, manual = calc.cfg.manual || {};
  const part = Number(A.participantes) || 0;
  let participacao = null, partTexto = '';
  if (t.tipo === 'trilha') {
    const feitos = (t.modulos || []).filter((m) => m.realizado);
    const comPresenca = feitos.filter((m) => m.presentes != null);
    const base = part || (t.turma && (t.turma.alunos || t.turma.previstos)) || 0;
    if (comPresenca.length && base) {
      // cada encontro conta no máximo 100% (aula aberta com convidados não infla a média)
      participacao = comPresenca.reduce((s, m) => s + Math.min(100, (Number(m.presentes) / base) * 100), 0) / comPresenca.length;
      partTexto = `presença média em ${comPresenca.length} de ${feitos.length} encontros`;
    } else partTexto = feitos.length ? 'presença ainda não registrada' : 'nenhum encontro realizado ainda';
  } else if (t.tipo === 'mentoria') {
    const prev = (t.mentorados || 0) * ((t.programa && t.programa.sessoes_por_mentorado) || 0);
    if (prev) { participacao = Math.min(100, ((t.realizadas || 0) / prev) * 100); partTexto = `${t.realizadas} de ${prev} sessões realizadas`; }
  } else if (R.numero(manual.presenca) !== null) { participacao = R.numero(manual.presenca); partTexto = 'informado pelo RH'; }
  const av = t.avaliacao || {};
  const nota = av.geral != null ? Number(av.geral) : R.numero(manual.nota);
  const nps = av.nps_n ? Math.round(((av.promotores - av.detratores) / av.nps_n) * 100) : null;
  const intencao = av.aplicar_n >= 3 ? (av.aplicar_boa / av.aplicar_n) * 100 : av.aprendeu_n >= 3 ? (av.aprendeu_bastante / av.aprendeu_n) * 100 : R.numero(manual.intencao);
  const intTexto = av.aplicar_n >= 3 ? `vão usar boa parte ou quase tudo no trabalho (${av.aplicar_n} respostas)` : av.aprendeu_n >= 3 ? `aprenderam bastante ou muito (${av.aprendeu_n} respostas, pergunta antiga)` : 'sem respostas suficientes';
  const ap = calc.resumo.aplicacao;
  const aplicacao = ap.n >= 3 ? (ap.boa / ap.n) * 100 : null;
  const percDif = calc.percepcoes.filter((p) => p.dif !== null);
  return [
    { n: 1, nome: 'Participação', valor: participacao == null ? '—' : R.pctTexto(participacao), texto: partTexto || 'sem dados' },
    { n: 2, nome: 'Satisfação', valor: nota == null ? '—' : `${R.fmt(nota, 1)}`, texto: nota == null ? (av.n ? `${av.n} avaliações (a nota aparece a partir de 3)` : 'sem avaliações') : av.geral != null ? `nota média de 0 a 10 (${av.n} avaliações)${nps != null ? ` · NPS ${nps}` : ''}` : 'nota de 0 a 10 informada pelo RH' },
    { n: 3, nome: 'Intenção de usar', valor: intencao == null ? '—' : R.pctTexto(intencao), texto: av.aplicar_n >= 3 || av.aprendeu_n >= 3 || intencao == null ? intTexto : 'vão usar boa parte ou quase tudo (informado pelo RH)' },
    { n: 4, nome: 'Aplicação no trabalho', valor: aplicacao == null ? (percDif.length ? R.comSinal(R.numero(percDif.reduce((s, p) => s + p.dif, 0) / percDif.length), 1) : '—') : R.pctTexto(aplicacao),
      texto: aplicacao != null ? `aplicam boa parte ou quase tudo (pesquisas, ${ap.n} respostas)` : percDif.length ? 'evolução média das percepções (1 a 5)' : 'aguardando as pesquisas' },
    { n: 5, nome: 'Resultado', valor: calc.comValor ? R.roiTexto(calc.roi) : '—', texto: calc.comValor ? `ROI · ${R.brl(calc.beneficio)} de benefício` : 'aguardando os números' },
  ];
}

export async function render(ctx, el, id, aba) {
  let d;
  try { d = await carregarAcordo(id); } catch (e) { el.innerHTML = erroHtml(ctx, e); return; }
  if (!d) { el.innerHTML = '<div class="vazio">Acordo não encontrado. <a href="#/roi">Voltar</a></div>'; return; }
  if (!ABAS.some(([k]) => k === aba)) aba = 'resumo';
  const A = d.acordo, cfg = d.cfg;
  const [st, cls] = STATUS[A.status] || STATUS.rascunho;
  const empresa = nomeEmpresa(A, d.empresas);
  el.innerHTML = `<div class="cab"><div><p class="apagado">${esc(empresa)}</p><h1>${esc(A.titulo)}</h1>
      <p class="sub">${A.fornecedor ? esc(A.fornecedor) : 'Mentorei'}${A.participantes ? ` · ${A.participantes} participantes` : ''}${A.inicio ? ` · ${dataBR(A.inicio)}${A.fim ? ` a ${dataBR(A.fim)}` : ''}` : ''} · <span class="selo ${cls}">${st}</span></p></div>
    <div class="acoes"><a class="btn" href="/relatorio-roi.html?id=${A.id}" target="_blank" rel="noopener">Relatório para a diretoria (PDF)</a><a class="btn" href="#/roi/${A.id}/acordo/1">Editar o acordo</a></div></div>
    ${A.simulacao ? `<div class="aviso roi-sim"><b>SIMULAÇÃO.</b> Números de exemplo para mostrar a máquina rodando. Só a administração vê; o RH do cliente nunca vê simulações.${A.exibir_como ? ` A empresa aparece como "${esc(A.exibir_como)}".` : ''}</div>` : ''}
    <nav class="abas mt" role="tablist">${ABAS.map(([k, n]) => `<button type="button" role="tab" data-aba="${k}"${k === aba ? ' class="atual" aria-selected="true"' : ''}>${n}</button>`).join('')}</nav>
    <div id="roi-aba"></div>`;
  el.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => ctx.irPara(`#/roi/${A.id}/${b.dataset.aba}`)));
  const alvo = el.querySelector('#roi-aba');
  const recarregar = () => render(ctx, el, id, aba);
  if (aba === 'numeros') { const m = await import('./roi-numeros.js'); return m.render(ctx, alvo, d, recarregar); }
  if (aba === 'pesquisas') { const m = await import('./roi-pesquisas.js'); return m.render(ctx, alvo, d, recarregar); }
  const calc = R.calcularAcordo(A, d.medicoes, d.pesquisas);
  if (aba === 'resultados') alvo.innerHTML = resultados(d, calc);
  else if (aba === 'evolucao') alvo.innerHTML = evolucao(d, calc);
  else if (aba === 'acordo') { alvo.innerHTML = acordoResumo(ctx, d, calc); ligarAcordo(ctx, alvo, d, recarregar); }
  else alvo.innerHTML = resumo(d, calc);
}

// ---------- resumo ----------
function resumo(d, calc) {
  const A = d.acordo, inv = calc.investimento;
  const temResultado = calc.comValor > 0;
  const pend = R.pendencias(A, d.medicoes, d.pesquisas);
  const linhaInd = (x) => {
    const i = x.indicador, casas = R.numero(i.casas) ?? 0;
    if (x.horas) return `<tr><td><b>${esc(i.nome)}</b></td><td colspan="3" class="peq">${x.texto ? esc(x.texto) : '<span class="apagado">aguardando a pesquisa</span>'}</td><td>${x.ganho ? `${R.fmt(x.ganho)} h` : '—'}</td><td style="white-space:nowrap"><b>${x.valor ? R.brl(x.valor) : '—'}</b></td></tr>`;
    const tab = R.tabelaIndicador(i, calc.mapa).filter((l) => l.recorte.papel === 'participantes');
    const metaTxt = tab.length === 1 && tab[0].recorte.meta != null ? R.fmt(tab[0].recorte.meta, casas) : tab.some((l) => l.recorte.meta != null) ? 'por recorte' : '—';
    const sit = tab.length ? tab.every((l) => l.situacao.chave === 'atingiu') ? ['Atingiu a meta', 'ok'] : tab.some((l) => l.situacao.chave === 'piorou') ? ['Piorou em algum recorte', 'erro'] : tab.some((l) => l.situacao.chave === 'melhorou' || l.situacao.chave === 'atingiu') ? ['Melhorou', ''] : ['Sem número', 'neutro'] : ['Sem número', 'neutro'];
    return `<tr><td><b>${esc(i.nome)}</b><br><span class="peq apagado">${esc(i.unidade)}, melhor quando ${i.sentido === 'cai' ? 'cai' : 'sobe'}</span></td>
      <td>${x.base != null ? R.fmt(x.base, casas) : '—'}</td><td>${x.atual != null ? `${R.fmt(x.atual, casas)}<br><span class="peq apagado">${esc(R.MOMENTO[x.momento].curto)}</span>` : '—'}</td>
      <td>${metaTxt}</td><td><span class="selo ${sit[1]}">${sit[0]}</span><br><span class="peq">${x.usado ? `${R.fmt(x.ganho, Math.max(casas, x.usado === 'estimativa' ? 1 : 0))} ${esc(i.unidade)} do treinamento` : ''}</span></td>
      <td style="white-space:nowrap"><b>${x.valor ? R.brl(x.valor) : i.entra_no_roi ? '—' : '<span class="peq apagado">intangível</span>'}</b></td></tr>`;
  };
  const hoje = new Date().toISOString().slice(0, 10);
  const linhaTempo = calc.cfg.momentos.map((m) => {
    const data = R.dataDoMomento(A, m);
    const nums = calc.cfg.indicadores.filter((i) => i.tipo === 'numero');
    const lancados = nums.filter((i) => (i.recortes || []).some((r) => d.medicoes.some((x) => x.recorte_id === r.id && x.momento === m))).length;
    const estado = lancados && lancados === nums.length ? ['feito', '✓ lançado'] : lancados ? ['parcial', `${lancados} de ${nums.length}`] : data && data > hoje ? ['futuro', 'previsto'] : ['pendente', 'falta lançar'];
    return `<li class="roi-tl-${estado[0]}"><b>${esc(R.MOMENTO[m].nome)}</b><span>${data ? dataBR(data) : 'data a definir'}</span><em>${estado[1]}</em></li>`;
  }).join('');
  return `
    <div class="grade g4">
      <div class="cartao destaque numero roi-grande"><b>${temResultado ? R.roiTexto(calc.roi) : '—'}</b><span>ROI${temResultado ? '' : ': aguardando os números'}</span></div>
      <div class="cartao numero"><b>${R.brl(calc.beneficio)}</b><span>benefício medido</span></div>
      <div class="cartao numero"><b>${R.brl(inv.total)}</b><span>investimento total</span></div>
      <div class="cartao numero"><b>${calc.porReal != null && temResultado ? R.brl(calc.porReal, 2) : '—'}</b><span>voltaram para cada R$ 1 investido</span></div>
    </div>
    <div class="cartao mt"><div class="linha"><h3 style="flex:1">Investimento recuperado</h3><b>${calc.recuperado != null ? R.pctTexto(calc.recuperado) : '—'}</b></div>
      <div class="roi-barra mt" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, calc.recuperado || 0)).toFixed(1)}%"></i></div>
      ${calc.equilibrio.length ? `<p class="peq apagado mt">O treinamento se paga com: ${calc.equilibrio.map((e) => `<b>${R.fmt(e.unidades, e.unidades % 1 ? 1 : 0)} ${esc(e.indicador.unidade)}</b> ${e.indicador.tipo === 'horas' ? 'ganhas' : e.indicador.sentido === 'cai' ? 'a menos' : 'a mais'} em ${esc(e.indicador.nome.toLowerCase())}`).join(', ou ')}.</p>` : ''}</div>
    <h2 class="mt2">Os 5 andares do resultado</h2>
    <div class="roi-andares mt">${andares(d, calc).map((x) => `<div class="roi-andar"><span class="roi-andar-n">${x.n}</span><b>${esc(x.valor)}</b><h4>${esc(x.nome)}</h4><p>${esc(x.texto)}</p></div>`).join('')}</div>
    <h2 class="mt2">Indicadores do acordo</h2>
    ${calc.numeros.length ? `<div class="cartao mt"><div class="tabela"><table><tr><th>Indicador</th><th>Antes</th><th>Agora</th><th>Meta</th><th>Situação e ganho</th><th>Valor</th></tr>
      ${calc.numeros.map(linhaInd).join('')}
      <tr class="roi-total-linha"><td colspan="5"><b>Benefício total</b></td><td style="white-space:nowrap"><b>${R.brl(calc.beneficio)}</b></td></tr></table></div></div>` : '<div class="vazio mt">Nenhum número no acordo ainda. <a href="#/roi/' + A.id + '/acordo/1">Escolher o que medir</a></div>'}
    <div class="grade g2 mt2">
      <div class="cartao"><h3>Alertas</h3>${pend.length || calc.avisos.length ? `<ul class="roi-alertas">${[...pend.map((p) => `<li class="pend">${esc(p.texto)}</li>`), ...calc.avisos.map((a) => `<li>${esc(a)}</li>`)].join('')}</ul>` : '<p class="peq apagado">Tudo em dia.</p>'}
        <div class="linha mt"><a class="btn peq" href="#/roi/${A.id}/numeros">Lançar números</a><a class="btn peq" href="#/roi/${A.id}/pesquisas">Pesquisas</a></div></div>
      <div class="cartao"><h3>Linha do tempo</h3><ol class="roi-tl mt">${linhaTempo}</ol></div>
    </div>`;
}

// ---------- resultados e ROI (memória de cálculo) ----------
const NOMES_METODO = { comparacao: 'Grupo de comparação', tendencia: 'Antes e depois com tendência', estimativa: 'Estimativa ajustada', antes_depois: 'Antes e depois (sem isolar)' };
function resultados(d, calc) {
  const inv = calc.investimento;
  const bloco = (x) => {
    const i = x.indicador;
    if (x.horas) return `<div class="cartao"><div class="linha"><h3 style="flex:1">${esc(i.nome)}</h3><b class="roi-valor">${R.brl(x.valor)}</b></div>
      ${x.texto ? `<p class="mt">${esc(x.texto)} × ${R.brl(i.valor_unidade)} por hora = <b>${R.brl(x.valor)}</b></p><p class="peq apagado">Fonte: ${esc(x.fonte)}. Certeza: ${esc(x.certFonte)}.</p>` : ''}
      ${x.avisos.length ? `<ul class="roi-alertas mt">${x.avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`;
    const casas = R.numero(i.casas) ?? 0;
    const metodos = Object.entries(x.metodos || {});
    return `<div class="cartao"><div class="linha"><h3 style="flex:1">${esc(i.nome)}</h3><b class="roi-valor">${x.valor ? R.brl(x.valor) : '—'}</b></div>
      ${x.momento ? `<p class="peq apagado">Participantes: ${R.fmt(x.base, casas)} antes → ${R.fmt(x.atual, casas)} em "${esc(R.MOMENTO[x.momento].nome)}" (${i.juntar === 'media' ? 'média' : 'soma'} dos recortes dos participantes).</p>` : ''}
      ${metodos.length ? `<div class="tabela mt"><table><tr><th>Método</th><th>Conta</th><th>Ganho</th></tr>${metodos.map(([k, m]) => `<tr${k === x.usado ? ' class="roi-usado"' : ''}><td><b>${esc(NOMES_METODO[k])}</b>${k === x.usado ? '<br><span class="selo ok">usado</span>' : ''}</td><td class="peq">${esc(m.texto)}</td><td><b>${R.fmt(m.ganho, Math.max(casas, 1))}</b></td></tr>`).join('')}</table></div>` : ''}
      ${x.usado ? `<p class="mt">Ganho do treinamento: <b>${R.fmt(x.ganho, Math.max(casas, x.usado === 'estimativa' ? 1 : 0))} ${esc(i.unidade)}</b>${i.entra_no_roi && R.numero(i.valor_unidade) ? ` × ${R.brl(i.valor_unidade)} = <b>${R.brl(x.valor)}</b>` : i.entra_no_roi ? '' : ' (ganho intangível, fora da conta em reais)'}</p>` : ''}
      ${x.avisos.length ? `<ul class="roi-alertas mt">${x.avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`;
  };
  return `<div class="cartao destaque"><div class="grade g4">
      <div class="numero"><b>${R.brl(calc.beneficio)}</b><span>benefício</span></div><div class="numero"><b>${R.brl(inv.total)}</b><span>investimento</span></div>
      <div class="numero"><b>${R.brl(calc.liquido)}</b><span>ganho líquido</span></div><div class="numero"><b>${calc.comValor ? R.roiTexto(calc.roi) : '—'}</b><span>ROI = líquido ÷ investimento</span></div></div></div>
    <h2 class="mt2">Memória de cálculo</h2>
    <p class="peq apagado">Método do acordo: <b>${esc(R.METODOS[calc.cfg.metodo].nome)}</b>. ${esc(R.METODOS[calc.cfg.metodo].ajuda)}</p>
    <div class="mt">${calc.numeros.map(bloco).join('') || '<div class="vazio">Nenhum número no acordo.</div>'}</div>
    <div class="grade g2 mt2">
      <div class="cartao"><h3>Investimento</h3><table class="mt">
        <tr><td>Treinamento</td><td><b>${R.brl(inv.treinamento)}</b></td></tr>
        <tr><td>Horas dos participantes${inv.horas ? ` (${R.fmt(inv.participantes)} × ${R.fmt(inv.horas_por_pessoa, 1)} h × ${R.brl(inv.valor_hora)})` : ''}</td><td><b>${R.brl(inv.horas)}</b></td></tr>
        <tr><td>Estrutura</td><td><b>${R.brl(inv.estrutura)}</b></td></tr>
        ${inv.outros ? `<tr><td>Outros${calc.cfg.investimento.outros_texto ? ` (${esc(calc.cfg.investimento.outros_texto)})` : ''}</td><td><b>${R.brl(inv.outros)}</b></td></tr>` : ''}
        <tr><td><b>Total</b></td><td><b>${R.brl(inv.total)}</b></td></tr></table></div>
      <div class="cartao"><h3>Regras usadas</h3><ul class="roi-regras mt">${R.REGRAS.map((r) => `<li class="${calc.cfg.regras[r.chave] !== false ? 'sim' : 'nao'}">${esc(r.nome)}</li>`).join('')}
        <li class="sim">Melhora negativa conta zero (o treinamento nunca "ganha" com piora)</li><li class="sim">Pesquisas só entram com 3 respostas ou mais</li></ul></div>
    </div>
    ${calc.percepcoes.length ? `<h2 class="mt2">Ganhos intangíveis</h2><p class="peq apagado">Percepções de 1 a 5: mostradas antes e depois, sem virar reais.</p>
      <div class="cartao mt"><div class="tabela"><table><tr><th>Critério</th><th>Antes</th><th>Agora</th><th>Mudança</th></tr>
        ${calc.percepcoes.map((p) => `<tr><td><b>${esc(p.indicador.nome)}</b></td><td>${R.fmt(p.base, 1)}</td><td>${R.fmt(p.atual, 1)}</td><td><b>${p.dif != null ? R.comSinal(p.dif, 1) : '<span class="peq apagado">aguardando pesquisas</span>'}</b></td></tr>`).join('')}</table></div></div>` : ''}`;
}

// ---------- evolução e aplicação ----------
function evolucao(d, calc) {
  const res = calc.resumo, t = d.treinamento || {};
  const barra = (v, max = 5) => `<span class="roi-mini"><i style="width:${v == null ? 0 : Math.max(2, (v / max) * 100).toFixed(1)}%"></i></span>`;
  const percep = calc.percepcoes.map((p) => `<div class="cartao"><div class="linha"><h3 style="flex:1">${esc(p.indicador.nome)}</h3>${p.dif != null ? `<b class="roi-valor">${R.comSinal(p.dif, 1)}</b>` : ''}</div>
    ${p.indicador.comportamentos && p.indicador.comportamentos.length ? `<p class="peq apagado">${p.indicador.comportamentos.map(esc).join(' · ')}</p>` : ''}
    <div class="tabela mt"><table><tr><th>Quem avalia</th><th>Antes</th><th>Agora</th><th></th><th>Mudança</th></tr>
      ${p.porPublico.map((x) => `<tr><td><b>${esc(R.PUBLICOS[x.publico].nome)}</b>${x.n ? `<br><span class="peq apagado">${x.n} respostas</span>` : ''}</td>
        <td>${x.base != null ? `${R.fmt(x.base, 1)}<br><span class="peq apagado">${esc(x.baseDe)}</span>` : '—'}</td>
        <td>${x.atual != null ? `${R.fmt(x.atual, 1)}<br><span class="peq apagado">${esc(R.MOMENTO_PESQUISA[x.atualDe].curto)}</span>` : '—'}</td>
        <td style="min-width:140px">${barra(x.base)}${barra(x.atual)}</td>
        <td><b>${x.dif != null ? R.comSinal(x.dif, 1) : '<span class="peq apagado">aguardando 3 respostas</span>'}</b></td></tr>`).join('')}</table></div></div>`).join('');
  const ap = res.aplicacao;
  const barreiras = Object.entries(res.barreiras).sort((a, b) => b[1] - a[1]);
  const maxB = Math.max(1, ...barreiras.map((b) => b[1]));
  return `${calc.percepcoes.length ? `<h2>Percepções antes e depois</h2><p class="peq apagado">Média de 1 (nunca) a 5 (sempre) por quem avalia. "Antes" vem da pesquisa do começo ou do "antes" lembrado na mesma resposta.</p><div class="mt">${percep}</div>` : ''}
    <div class="grade g2 mt2">
      <div class="cartao"><h3>Aplicação no trabalho</h3>${ap.n >= 3 ? `<p class="peq apagado">${ap.n} respostas das pesquisas</p>
        <div class="roi-barras mt">${Object.entries(R.APLICACAO).map(([k, n]) => { const v = ap.contagem[k] || 0; return `<div class="roi-barra-l"><span>${esc(n)}</span><span class="roi-mini g"><i style="width:${((v / ap.n) * 100).toFixed(1)}%"></i></span><b>${R.pctTexto((v / ap.n) * 100)}</b></div>`; }).join('')}</div>` : '<p class="peq apagado">Aparece com 3 respostas ou mais nas pesquisas.</p>'}</div>
      <div class="cartao"><h3>O que atrapalhou colocar em prática</h3>${barreiras.length ? `<div class="roi-barras mt">${barreiras.map(([b, v]) => `<div class="roi-barra-l"><span>${esc(b)}</span><span class="roi-mini g"><i style="width:${((v / maxB) * 100).toFixed(1)}%"></i></span><b>${v}</b></div>`).join('')}</div>` : '<p class="peq apagado">Sem respostas suficientes ainda.</p>'}</div>
    </div>
    <div class="cartao mt"><h3>Histórias de resultado</h3><p class="peq apagado">Exemplos contados nas pesquisas, sem nomes.</p>
      ${res.exemplos.length ? `<ul class="roi-historias mt">${res.exemplos.slice(0, 30).map((x) => `<li>"${esc(x.texto)}" <span class="peq apagado">· ${esc(R.PUBLICOS[x.publico].nome.toLowerCase())}</span></li>`).join('')}</ul>` : '<p class="peq apagado mt">Ainda não há histórias.</p>'}</div>
    ${t.tipo === 'trilha' && (t.modulos || []).length ? `<div class="cartao mt"><h3>Encontros da trilha</h3><div class="tabela mt"><table><tr><th>Encontro</th><th>Data</th><th>Presentes</th><th>Avaliações</th></tr>
      ${t.modulos.map((m) => `<tr><td><b>${m.numero}</b> · ${esc(m.titulo)}</td><td class="peq">${m.data_hora ? dataBR(m.data_hora) : 'a definir'}</td><td>${m.presentes ?? '—'}</td><td>${m.avaliacoes || (m.realizado ? 0 : '')}</td></tr>`).join('')}</table></div></div>` : ''}`;
}

// ---------- acordo ----------
function acordoResumo(ctx, d, calc) {
  const A = d.acordo, cfg = calc.cfg;
  const objetivos = cfg.objetivos.map((k) => (R.OBJETIVOS.find((o) => o.chave === k) || {}).nome).filter(Boolean);
  if (cfg.objetivo_outro) objetivos.push(cfg.objetivo_outro);
  return `<div class="grade g2">
    <div class="cartao"><h3>Objetivos</h3>${objetivos.length ? `<ul class="mt">${objetivos.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : '<p class="peq apagado mt">Nenhum marcado.</p>'}</div>
    <div class="cartao"><h3>Método e calendário</h3><p class="mt"><b>${esc(R.METODOS[cfg.metodo].nome)}</b></p>
      <p class="peq apagado mt">${cfg.momentos.map((m) => `${R.MOMENTO[m].curto}${R.dataDoMomento(A, m) ? ` (${dataBR(R.dataDoMomento(A, m))})` : ''}`).join(' · ')}</p></div></div>
    <div class="cartao mt"><h3>O que vamos medir</h3><div class="tabela mt"><table><tr><th>Indicador</th><th>Como</th><th>Recortes</th><th>Valor de 1 unidade</th></tr>
      ${cfg.indicadores.map((i) => `<tr><td><b>${esc(i.nome)}</b><br><span class="peq apagado">${esc(i.tipo === 'percepcao' ? 'percepção (1 a 5)' : i.tipo === 'horas' ? 'horas ganhas' : R.GRUPOS[i.grupo] || '')}</span></td>
        <td class="peq">${i.tipo === 'percepcao' ? `avaliam: ${(i.avaliadores || []).map((p) => R.PUBLICOS[p].nome.toLowerCase()).join(', ')}` : i.tipo === 'horas' ? `${R.fmt(i.semanas)} semanas` : `${esc(i.unidade)}, melhor quando ${i.sentido}`}</td>
        <td class="peq">${i.tipo === 'numero' ? (i.recortes || []).map((r) => `${esc(r.nome || R.TIPOS_RECORTE[r.tipo])} <span class="apagado">(${esc(R.PAPEIS_RECORTE[r.papel].nome.toLowerCase())})</span>`).join('<br>') : '—'}</td>
        <td>${i.tipo === 'percepcao' ? '<span class="peq apagado">intangível</span>' : R.numero(i.valor_unidade) ? R.brl(i.valor_unidade, R.numero(i.valor_unidade) % 1 ? 2 : 0) : '—'}</td></tr>`).join('')}</table></div></div>
    <div class="cartao mt"><h3>Situação do acordo</h3>
      <p class="peq apagado mt">${A.combinado_em ? `Combinado em ${dataBR(A.combinado_em)}. ` : 'Ainda não combinado. '}Última mudança em ${dataBR(A.atualizado_em)}.</p>
      <div class="linha mt"><a class="btn pri" href="#/roi/${A.id}/acordo/1">Editar o acordo</a>
        <label class="rotulo" for="ac-st">Situação</label><select id="ac-st" style="width:auto">${Object.entries(STATUS).map(([k, [n]]) => `<option value="${k}"${A.status === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
        ${ctx.ehAdmin || A.status === 'rascunho' ? '<button class="btn perigo" type="button" id="ac-apagar">Apagar este acordo</button>' : ''}</div></div>`;
}
function ligarAcordo(ctx, alvo, d, recarregar) {
  const A = d.acordo;
  alvo.querySelector('#ac-st')?.addEventListener('change', async (ev) => {
    try { await salvarAcordo(A.id, { status: ev.target.value, ...(ev.target.value !== 'rascunho' && !A.combinado_em ? { combinado_em: new Date().toISOString(), combinado_por: ctx.perfil.id } : {}) }); avisar('Situação atualizada.'); recarregar(); }
    catch (e) { avisar(explicarErro(e), true); }
  });
  alvo.querySelector('#ac-apagar')?.addEventListener('click', async () => {
    if (!confirm(`Apagar o acordo "${A.titulo}" com todos os números lançados e as pesquisas? Não dá para desfazer.`)) return;
    const { error } = await sb.from('roi_acordos').delete().eq('id', A.id);
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Acordo apagado.'); ctx.irPara('#/roi');
  });
}
