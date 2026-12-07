// Financeiro → Mentores → Pagamento do mês: documentos em PDF (pedidos da Cintia, 01/12/2026).
// 1) ANALÍTICO: "um botão para emitir um analítico, para eu conseguir mandar para a Vivi visualizar na hora de pagar, um PDF com
//    todos os atendimentos e valores de tudo". Do mês inteiro (todos os mentores, com o resumo) ou de um mentor só: cada turma e
//    mentoria, cada aula e sessão com data, duração e valor, ajustes, lançamentos da coordenação, nota ou recibo e dados para pagar.
// 2) RECIBO: "alguns mentores não emitem nota, eu faço recibo, alguns não possuem CNPJ; depois que eu marcar como pago, ter a opção
//    de emitir recibo com os dados da pessoa para ela assinar". Número do ano (2026/001), valor por extenso, detalhe, linha de
//    assinatura; guardado em fin_pagamentos.recibo (script 86) e, quando volta assinado, o arquivo na pasta privada "financeiro".
// Os dois abrem numa aba nova, no desenho A4 dos relatórios (relatorio-a4.css): "Baixar o PDF" = imprimir → Salvar como PDF.
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela } from './agenda-dados.js';
import * as F from '../financeiro-regras.js';

const br = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const primeiro = (n) => String(n || '').split(' ')[0];
const agoraBR = () => new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');

// Quantidade de uma linha do pagamento, em texto ("2 atendimentos", "4 h", "valor fechado")
export function unidadeTexto(l) {
  if (l.extra && l.forma === 'atendimento') return 'valor fechado';
  if (l.forma === 'hora') return `${String(F.arred(l.horas)).replace('.', ',')} h`;
  if (l.forma === 'percentual') return `${String(l.valor_unit ?? '?').replace('.', ',')}% do faturado`;
  if (l.forma === 'mensal') return 'mensal';
  const f = F.FORMAS[l.forma] || F.FORMAS.atendimento;
  return `${l.quantidade} ${l.quantidade === 1 ? f[1] : f[2]}`;
}

// ---------- aba nova ----------
// Abre a aba JÁ NO CLIQUE (senão o navegador bloqueia) e escreve o documento quando estiver pronto
export function abrirAba(titulo) {
  const w = window.open('', '_blank');
  if (!w) { avisar('O navegador bloqueou a aba nova. Clique no aviso de "pop-up bloqueado" na barra de endereço, escolha "Sempre permitir" e tente de novo.', true); return null; }
  try {
    w.document.open();
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title></head><body style="font:16px Arial,sans-serif;padding:40px;color:#0E171B">Preparando o documento…</body></html>`);
    w.document.close();
  } catch (_) { /* a aba continua aberta; o documento entra depois */ }
  return w;
}
function escrever(w, html) {
  if (!w || w.closed) { avisar('A aba do documento foi fechada antes de ficar pronta. Clique de novo.', true); return; }
  w.document.open(); w.document.write(html); w.document.close();
  try { w.focus(); } catch (_) { /* nada */ }
}

const ESTILO = `
  .barra b { color: var(--bege); }
  .tab { width: 100%; border-collapse: collapse; font-size: 9pt; font-variant-numeric: tabular-nums; line-height: 1.4; }
  .tab th { text-align: left; font: 700 7.3pt 'Inter', Arial, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--apagado);
    border-bottom: 1.5px solid var(--bege); padding: 1.6mm 2mm; }
  .tab td { padding: 1.5mm 2mm; border-bottom: 1px solid var(--linha); vertical-align: top; }
  .tab .num { text-align: right; white-space: nowrap; }
  .tab .data { white-space: nowrap; width: 20mm; }
  .tab tr { break-inside: avoid; }
  .tab tr.grupo td { background: var(--faixa); color: var(--petroleo); border-bottom: 1px solid var(--bege); padding-top: 2.2mm; }
  .tab tr.grupo td b { font-weight: 700; }
  .tab tr.grupo small { color: var(--bege-texto); font-weight: 600; }
  .tab tr.ajuste td { color: var(--bege-texto); font-style: italic; }
  .tab tr.total td { background: var(--petroleo); color: #fff; font-weight: 800; border: 0; font-size: 10pt; }
  .tab tfoot td { font-weight: 800; border-top: 1.5px solid var(--petroleo); border-bottom: 0; }
  .selo { display: inline-block; border-radius: 99px; padding: .2mm 2.2mm; font-size: 7.3pt; font-weight: 700; background: var(--bege-claro); color: var(--bege-texto); white-space: nowrap; }
  .selo.ok { background: var(--ok-claro); color: var(--ok); }
  .selo.alerta { background: var(--erro-claro); color: var(--erro); }
  .apagado { color: var(--apagado); }
  .peq { font-size: 8pt; }
  .numeros .numero b { font-size: 15pt; white-space: nowrap; }
  .mentor-bloco { margin-top: 10mm; }
  .mentor-cab { display: flex; justify-content: space-between; align-items: flex-end; gap: 4mm; border-bottom: 2px solid var(--petroleo); padding-bottom: 2mm; margin-bottom: 3mm; break-after: avoid; }
  .mentor-cab h3 { margin: 0; font-size: 14pt; }
  .mentor-cab .valor { font: 800 15pt 'Manrope', Arial, sans-serif; color: var(--petroleo); white-space: nowrap; }
  .ficha { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2mm 6mm; font-size: 8.5pt; line-height: 1.45; margin-bottom: 3.5mm; break-inside: avoid; break-after: avoid; }
  .ficha .rot { display: block; color: var(--apagado); font-size: 7.3pt; letter-spacing: .06em; text-transform: uppercase; font-weight: 700; }
  .como { font-size: 8pt; color: var(--apagado); margin-top: 8mm; border-top: 1px solid var(--linha); padding-top: 3mm; }
  @media screen and (max-width: 800px) { .ficha { grid-template-columns: 1fr; } }

  /* recibo */
  .recibo { position: relative; }
  .rc-topo { display: flex; justify-content: space-between; align-items: flex-start; gap: 6mm; border-bottom: 2px solid var(--bege); padding-bottom: 5mm; }
  .rc-topo img { height: 7mm; margin-top: 2mm; }
  .rc-titulo { text-align: right; }
  .rc-titulo h1 { font: 800 30pt 'Manrope', Arial, sans-serif; color: var(--petroleo); letter-spacing: .04em; margin: 0; line-height: 1; }
  .rc-titulo span { color: var(--bege-texto); font-weight: 700; font-size: 10pt; letter-spacing: .1em; }
  .rc-valor { margin: 8mm 0 7mm auto; width: max-content; background: var(--petroleo); color: #fff; border-radius: 3mm; padding: 3.5mm 7mm; text-align: right; }
  .rc-valor span { display: block; color: var(--bege); font: 700 7.5pt 'Inter', Arial, sans-serif; letter-spacing: .2em; text-transform: uppercase; }
  .rc-valor b { font: 800 22pt 'Manrope', Arial, sans-serif; font-variant-numeric: tabular-nums; }
  .rc-texto { font-size: 11.5pt; line-height: 1.75; text-align: justify; margin-bottom: 6mm; }
  .rc-texto i { font-style: normal; color: var(--bege-texto); }
  .rc-detalhe { margin: 2mm 0 7mm; }
  .rc-pag { font-size: 10.5pt; margin-bottom: 4mm; }
  .rc-local { font-size: 11pt; margin: 12mm 0 22mm; text-align: right; }
  .rc-local .branco { display: inline-block; width: 58mm; border-bottom: 1px solid var(--texto); margin-right: 1mm; }
  .rc-ass { width: 95mm; margin: 0 auto; text-align: center; font-size: 10pt; line-height: 1.5; }
  .rc-ass .linha-ass { border-top: 1.2px solid var(--texto); margin-bottom: 2mm; }
  .rc-ass b { display: block; font-size: 11pt; text-transform: uppercase; letter-spacing: .02em; }
  .rc-rodape { margin-top: 18mm; border-top: 1px solid var(--linha); padding-top: 3mm; font-size: 8pt; color: var(--apagado); display: flex; justify-content: space-between; gap: 4mm; flex-wrap: wrap; }
`;

function pagina({ titulo, barra, corpo }) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title><base href="${location.origin}/"><meta name="robots" content="noindex">
<link rel="icon" href="/assets/simbolo-m.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/relatorio-a4.css">
<style>${ESTILO}</style></head><body>
<div class="barra"><button type="button" id="pdf">Baixar o PDF</button><span>${barra}</span></div>
${corpo}
<script>document.getElementById('pdf').addEventListener('click', function () { window.print(); });</script>
</body></html>`;
}
const DICA_PDF = 'Na janela que abrir, em <b>Destino</b>, escolha <b>Salvar como PDF</b> e clique em <b>Salvar</b>.';

// ---------- analítico ----------
// Uma linha do pagamento com cada aula/sessão que entrou nela. itens = aulas e sessões do mês do mentor (itensDoMes da tela).
function descreverItem(i) {
  const x = i.detalhe || {};
  if (i.tipo === 'modulo') return `${[x.numero != null ? `Módulo ${esc(x.numero)}` : 'Aula', x.titulo && esc(x.titulo)].filter(Boolean).join(' · ')}${x.formato ? ` <span class="apagado">(${esc(x.formato)})</span>` : ''}`;
  if (i.tipo === 'sessao') return `Sessão ${x.numero ?? ''}${x.mentorado ? ` com ${esc(x.mentorado)}` : ''}${x.junto ? ` <span class="apagado">(atendida em dupla: ${esc(x.junto)})</span>` : ''}`;
  return 'Atendimento';
}
export function detalharLinhas(linhas, itens) {
  return (linhas || []).map((l) => {
    let ats;
    if (l.chave === 'mensal') ats = [];
    else if (l.extra || String(l.chave || '').startsWith('x:')) {
      ats = [{ data: (l.datas || [])[0] || null, html: `${esc(l.rotulo)} <span class="selo">lançado pela coordenação</span>`, minutos: l.forma === 'hora' ? Math.round(Number(l.horas || 0) * 60) : 0, valor: Number(l.total || 0), extra: true }];
    } else {
      const meus = itens.filter((i) => i.chave === l.chave).sort((a, b) => String(a.data).localeCompare(String(b.data)));
      const base = meus.length ? meus : (l.datas || []).map((dt) => ({ data: dt, minutos: 0, tipo: '' }));
      ats = base.map((i) => ({ data: i.data, html: descreverItem(i), minutos: i.minutos, valor: l.coberto_pelo_mensal ? null : F.valorDoAtendimento(l, i.minutos) }));
    }
    let diferenca = 0;
    if (ats.length && !l.coberto_pelo_mensal && ats.every((a) => a.valor != null)) {
      diferenca = F.arred(Number(l.total || 0) - F.soma(ats, (a) => a.valor));
      // centavos de arredondamento entre "horas somadas × valor" e "cada aula × valor": vão para a última aula
      if (Math.abs(diferenca) <= 0.01 * ats.length + 0.001) { ats[ats.length - 1].valor = F.arred(ats[ats.length - 1].valor + diferenca); diferenca = 0; }
    }
    return { l, ats, diferenca };
  });
}
const situacaoTexto = (x) => (!x.salvo ? 'Calculado pela agenda (falta aprovar)' : x.salvo.situacao === 'pago' ? `Pago em ${dataBR(x.salvo.pago_em)}`
  : x.salvo.situacao === 'aprovado' ? 'Aprovado, falta pagar' : 'Ajustado, falta aprovar');
const seloSituacao = (x) => `<span class="selo${x.salvo && x.salvo.situacao === 'pago' ? ' ok' : x.salvo && x.salvo.situacao === 'aprovado' ? ' alerta' : ''}">${esc(situacaoTexto(x))}</span>`;
function documentoFiscal(x) {
  const r = x.salvo && x.salvo.recibo;
  const partes = x.notas.map((n) => `Nota fiscal${n.numero ? ` nº ${esc(n.numero)}` : ''} · ${br(n.valor)}${Math.abs(Number(n.valor) - x.total) < 0.01 ? '' : ' <b>(diferente do total)</b>'}`);
  if (r && r.numero) partes.push(`Recibo nº ${esc(r.numero)}${r.assinado ? ' (assinado)' : ' (falta voltar assinado)'}`);
  else if (r && r.dispensado) partes.push(`Sem recibo${r.dispensado.motivo ? ` (${esc(r.dispensado.motivo)})` : ''}`);
  return partes.length ? partes.join('<br>') : (x.c && x.c.emite_nota ? 'Emite nota fiscal: ainda não enviou a deste mês' : 'Sem nota fiscal');
}
function dadosParaPagar(x, dm) {
  const c = x.c || {};
  const nome = c.nome_pagamento || (dm && dm.nome_pagamento);
  const doc = c.documento || (dm && dm.documento);
  const pix = c.pix || (dm && dm.pix);
  const banco = dm && dm.banco ? `${dm.banco} ag. ${dm.agencia || ''} conta ${dm.conta || ''}` : '';
  const t = [nome && esc(nome), doc && `${F.tipoDocumento(doc)} ${esc(F.mascaraDocumento(doc))}`, pix && `PIX ${esc(pix)}`, banco && esc(banco)].filter(Boolean);
  return t.length ? t.join(' · ') : '<span class="apagado">não cadastrados</span>';
}
function contas(x, linhasDet) {
  const ats = linhasDet.flatMap((g) => g.ats.filter((a) => !a.extra));
  return { atendimentos: ats.length, horas: F.arred(ats.reduce((a, i) => a + Number(i.minutos || 0), 0) / 60), lancamentos: linhasDet.filter((g) => g.ats.some((a) => a.extra)).length };
}
const horasTexto = (h) => `${String(F.arred(h)).replace('.', ',')} h`;

function blocoMentor(x, itens, dm, conferencia) {
  const det = detalharLinhas(x.linhas, itens);
  const n = contas(x, det);
  const c = x.c;
  const normais = det.filter((g) => !g.ats.some((a) => a.extra));
  const extras = det.filter((g) => g.ats.some((a) => a.extra));
  const grupoExtras = extras.length ? `
      <tr class="grupo"><td colspan="3"><b>Horas e trabalhos lançados pela coordenação</b></td><td class="num"><b>${br(F.soma(extras, (g) => g.l.total))}</b></td></tr>
      ${extras.map(({ l }) => `<tr><td class="data">${(l.datas || [])[0] ? dataBR(l.datas[0]) : '—'}</td><td>${esc(l.rotulo)} <span class="apagado">· ${esc(l.forma === 'hora' ? F.comoPagaTexto(l) : 'valor fechado')}</span>${l.ajuste ? `<br><span class="apagado">ajuste: ${esc(l.ajuste)}</span>` : ''}</td>
        <td class="num">${l.forma === 'hora' ? esc(F.duracaoTexto(Math.round(Number(l.horas || 0) * 60))) : '<span class="apagado">—</span>'}</td><td class="num">${br(l.total)}</td></tr>`).join('')}` : '';
  const linhasHtml = normais.map(({ l, ats, diferenca }) => `
      <tr class="grupo"><td colspan="3"><b>${esc(l.rotulo)}</b> <small>· ${esc(unidadeTexto(l))} · ${esc(F.comoPagaTexto(l))}${l.combinado ? ' (valor combinado)' : ''}</small></td>
        <td class="num"><b>${l.coberto_pelo_mensal ? 'no mensal' : br(l.total)}</b></td></tr>
      ${ats.map((a) => `<tr><td class="data">${a.data ? dataBR(a.data) : '—'}</td><td>${a.html}</td><td class="num">${esc(F.duracaoTexto(a.minutos)) || '<span class="apagado">—</span>'}</td>
        <td class="num">${a.valor == null ? '<span class="apagado">—</span>' : br(a.valor)}</td></tr>`).join('')}
      ${diferenca ? `<tr class="ajuste"><td></td><td colspan="2">${l.ajuste ? `Ajuste: ${esc(l.ajuste)}` : 'Diferença entre o valor salvo no pagamento e a agenda de hoje (ajuste ou mudança depois)'}</td><td class="num">${diferenca > 0 ? '+' : ''}${br(diferenca)}</td></tr>` : ''}
      ${l.sem_duracao ? `<tr class="ajuste"><td></td><td colspan="3">${l.sem_duracao} ${l.sem_duracao === 1 ? 'aula sem duração anotada' : 'aulas sem duração anotada'}</td></tr>` : ''}`).join('') + grupoExtras;
  return `<section class="mentor-bloco">
    <div class="mentor-cab"><div><h3>${esc(x.p.nome)}</h3>${seloSituacao(x)}</div><div class="valor">${br(x.total)}</div></div>
    <div class="ficha">
      <div><span class="rot">Como recebe</span>${c && c.valor != null ? `${esc(F.nomeForma(c.forma))} · ${c.forma === 'percentual' ? `${c.valor}%` : br(c.valor)} <span class="apagado">(cadastro; o combinado de cada turma vale por cima)</span>` : '<b>sem cadastro financeiro</b>'}</div>
      <div><span class="rot">Nota fiscal ou recibo</span>${documentoFiscal(x)}</div>
      <div><span class="rot">Dados para pagamento</span>${dadosParaPagar(x, dm)}</div>
      <div><span class="rot">No mês</span>${n.atendimentos} ${n.atendimentos === 1 ? 'aula ou sessão' : 'aulas e sessões'} · ${horasTexto(n.horas)}${n.lancamentos ? ` · ${n.lancamentos} ${n.lancamentos === 1 ? 'lançamento' : 'lançamentos'} da coordenação` : ''}${conferencia ? `<br>${esc(primeiro(x.p.nome))} conferiu o extrato em ${dataBR(conferencia.conferido_em)}${Math.abs(Number(conferencia.total) - x.total) < 0.01 ? ': está certo' : ` (viu ${br(conferencia.total)}; mudou depois)`}` : ''}</div>
    </div>
    ${x.linhas.length ? `<table class="tab"><thead><tr><th>Data</th><th>Aula, sessão ou lançamento</th><th class="num">Duração</th><th class="num">Valor</th></tr></thead>
      <tbody>${linhasHtml}<tr class="total"><td colspan="3">Total de ${esc(primeiro(x.p.nome))}</td><td class="num">${br(x.total)}</td></tr></tbody></table>`
    : '<p class="apagado">Nenhuma aula, sessão ou lançamento neste mês.</p>'}
    ${x.recados && x.recados.length ? `<p class="peq apagado" style="margin-top:2mm">Recado do mentor: ${x.recados.map((r) => esc(r.texto)).join(' · ')}</p>` : ''}
  </section>`;
}

// cartoes = os cartões da tela (p, c, salvo, linhas, total, notas, recados); itensDe(perfilId) = aulas e sessões do mês;
// so = id de um mentor (analítico só dele) ou null (o mês inteiro)
export function abrirAnalitico({ mes, cartoes, itensDe, dadosMentor, conferencia, quem, so = null }) {
  const lista = so ? cartoes.filter((x) => x.p.id === so) : cartoes;
  const titulo = so && lista[0] ? `Analítico de ${lista[0].p.nome} · ${F.nomeMes(mes)}` : `Analítico dos mentores · ${F.nomeMes(mes)}`;
  const w = abrirAba(titulo);
  if (!w) return;
  const pago = F.soma(lista.filter((x) => x.salvo && x.salvo.situacao === 'pago'), (x) => x.total);
  const total = F.soma(lista, (x) => x.total);
  const blocos = lista.map((x) => ({ x, itens: itensDe(x.p.id) }));
  const resumoContas = blocos.map(({ x, itens }) => ({ x, n: contas(x, detalharLinhas(x.linhas, itens)) }));
  const atend = resumoContas.reduce((a, r) => a + r.n.atendimentos, 0), horas = resumoContas.reduce((a, r) => a + r.n.horas, 0);
  const resumo = so ? '' : `
    <h3>Resumo do mês</h3>
    <table class="tab"><thead><tr><th>Mentor</th><th>Situação</th><th class="num">Aulas e sessões</th><th class="num">Horas</th><th>Nota ou recibo</th><th class="num">Total</th></tr></thead>
      <tbody>${resumoContas.map(({ x, n }) => `<tr><td><b>${esc(x.p.nome)}</b></td><td>${seloSituacao(x)}</td><td class="num">${n.atendimentos}</td><td class="num">${horasTexto(n.horas)}</td>
        <td class="peq">${documentoFiscal(x)}</td><td class="num"><b>${br(x.total)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">Total do mês</td><td class="num">${atend}</td><td class="num">${horasTexto(horas)}</td><td></td><td class="num">${br(total)}</td></tr></tfoot></table>`;
  const corpo = `<div class="folha">
    <div class="topo"><img src="/assets/logo-escura.png" alt="Mentorei"><span>Pagamento dos mentores parceiros · ${esc(F.nomeMes(mes))}</span></div>
    <div class="sobre">${so ? 'Analítico do mentor' : 'Analítico do pagamento dos mentores'}</div>
    <h2>${esc(so && lista[0] ? lista[0].p.nome : maiuscula(F.nomeMes(mes)))}</h2>
    <p class="apagado">${so ? `${esc(maiuscula(F.nomeMes(mes)))} · ` : ''}Gerado em ${esc(agoraBR())}${quem ? ` por ${esc(quem)}` : ''}. Valores do pagamento salvo na plataforma (ou calculados pela agenda, quando ainda não foram aprovados).</p>
    <div class="numeros${so ? ' n3' : ''}">
      <div class="numero"><b>${br(total)}</b><span>${so ? 'total do mês' : `total de ${lista.length} ${lista.length === 1 ? 'mentor' : 'mentores'}`}</span></div>
      ${so ? '' : `<div class="numero"><b>${br(pago)}</b><span>já pago</span></div>`}
      <div class="numero"><b>${br(F.arred(total - pago))}</b><span>falta pagar</span></div>
      <div class="numero"><b>${atend}</b><span>aulas e sessões no mês · ${horasTexto(horas)}</span></div>
    </div>
    ${resumo}
    ${lista.length ? blocos.map(({ x, itens }) => blocoMentor(x, itens, dadosMentor(x.p.id), conferencia(x.p.id))).join('') : '<p class="apagado">Nenhum mentor parceiro com aula, sessão ou lançamento neste mês.</p>'}
    <p class="como"><b>Como a conta é feita:</b> as aulas (módulos) das turmas até hoje e as sessões individuais realizadas no mês, vezes o valor
      combinado de cada turma ou mentoria (sem combinado, o valor do cadastro do mentor). Por hora = duração da aula ou sessão × valor da hora
      (sessão sem duração anotada conta 1 hora); por atendimento ou módulo = um valor por aula ou sessão. Sessão em dupla conta inteira para
      cada mentor. Horas e trabalhos lançados pela coordenação entram como linha própria. Ajustes feitos à mão aparecem com o motivo.</p>
  </div>`;
  escrever(w, pagina({ titulo, barra: `${esc(titulo)} · ${DICA_PDF}`, corpo }));
}

// ---------- recibo ----------
function htmlRecibo(r, linhas, mes) {
  const doc = F.mascaraDocumento(r.documento);
  const tipo = F.tipoDocumento(r.documento);
  const det = (linhas || []).filter((l) => Number(l.total) > 0);
  const corpo = `<div class="folha recibo">
    <div class="rc-topo"><img src="/assets/logo-escura.png" alt="Mentorei"><div class="rc-titulo"><h1>RECIBO</h1><span>Nº ${esc(r.numero)}</span></div></div>
    <div class="rc-valor"><span>Valor</span><b>${br(r.total)}</b></div>
    <p class="rc-texto">Eu, <b>${esc(r.nome)}</b>, ${tipo} nº <b>${esc(doc)}</b>, declaro que recebi de <b>${esc(r.pagador.nome)}</b>, CNPJ nº ${esc(r.pagador.cnpj)},
      a importância de <b>${br(r.total)}</b> <i>(${esc(F.valorPorExtenso(r.total))})</i>, referente a ${esc(r.descricao)}${r.detalhe && det.length ? ', conforme o detalhe abaixo' : ''}.</p>
    ${r.detalhe && det.length ? `<table class="tab rc-detalhe"><thead><tr><th>Descrição</th><th>Quantidade</th><th class="num">Valor</th></tr></thead><tbody>
      ${det.map((l) => `<tr><td>${esc(l.rotulo)}</td><td>${esc(unidadeTexto(l))}</td><td class="num">${br(l.total)}</td></tr>`).join('')}
      <tr class="total"><td colspan="2">Total</td><td class="num">${br(r.total)}</td></tr></tbody></table>` : ''}
    ${r.forma_pagamento || r.pago_em ? `<p class="rc-pag">Pagamento feito${r.pago_em ? ` em ${esc(F.dataPorExtenso(r.pago_em))}` : ''}${r.forma_pagamento ? `, por ${esc(r.forma_pagamento)}` : ''}.</p>` : ''}
    <p class="rc-pag">Por ser verdade, dou plena e geral quitação do valor recebido e assino o presente recibo.</p>
    <p class="rc-local">${r.cidade ? esc(r.cidade) : '<span class="branco"></span>'}, ${esc(F.dataPorExtenso(r.data))}.</p>
    <div class="rc-ass"><div class="linha-ass"></div><b>${esc(r.nome)}</b>${tipo} nº ${esc(doc)}</div>
    <div class="rc-rodape"><span>Pagador: ${esc(r.pagador.nome)} · CNPJ ${esc(r.pagador.cnpj)}</span><span>Serviços de ${esc(F.nomeMes(mes))} · Recibo nº ${esc(r.numero)}</span></div>
  </div>`;
  return corpo;
}
export function abrirRecibo(w, r, linhas, mes) {
  const titulo = `Recibo ${r.numero.replace('/', '-')} - ${r.nome} - ${F.nomeMes(mes)}`;
  escrever(w, pagina({ titulo, barra: `Recibo nº ${esc(r.numero)} · ${esc(r.nome)} · ${DICA_PDF} Depois mande o PDF para assinar (à mão ou pelo gov.br).`,
    corpo: htmlRecibo(r, linhas, mes) }));
}

// Janela do recibo: confere os dados de quem recebe e de quem paga, guarda e abre o PDF.
// x = cartão do mentor (p, c, salvo, linhas, total); ctx = { d, mes, pagamentos (todos, para o número), dadosMentor, recarregar }
export function janelaRecibo(x, { d, mes, pagamentos, dadosMentor, recarregar }) {
  const salvo = x.salvo;
  const r0 = salvo.recibo || {};
  const c = x.c || {};
  const dm = dadosMentor(x.p.id) || {};
  const ano = String(salvo.pago_em || hojeISO()).slice(0, 4);
  const numero = r0.numero || F.proximoNumeroRecibo(pagamentos.map((p) => p.recibo && p.recibo.numero), ano);
  // quem paga: pela conta de onde saiu o pagamento (Sicoob Mentorei = o CNPJ novo); senão o principal
  const contas = (salvo.despesas || []).map((id) => (d.despesas.find((y) => y.id === id) || {}).conta).filter(Boolean);
  const pagadorPadrao = (r0.pagador && r0.pagador.chave) || (contas.includes('Sicoob Mentorei') ? 'outro' : 'principal');
  const pixPadrao = c.pix || dm.pix;
  const v = {
    nome: r0.nome || c.nome_pagamento || dm.nome_pagamento || x.p.nome,
    documento: r0.documento || c.documento || dm.documento || '',
    descricao: r0.descricao || `serviços de mentoria e facilitação prestados à Mentorei em ${F.nomeMes(mes)}`,
    forma: r0.forma_pagamento ?? (pixPadrao ? `PIX (chave ${pixPadrao})` : 'PIX'),
    cidade: r0.cidade ?? (c.cidade_saida || ''),
    data: r0.data || salvo.pago_em || hojeISO(),
    detalhe: r0.detalhe !== false,
  };
  const mudouTotal = r0.numero && Math.abs(Number(r0.total) - Number(salvo.total)) >= 0.01;
  const j = janela(`Recibo de ${x.p.nome} · ${F.nomeMes(mes)}`, `<form class="grade" style="gap:12px" novalidate>
    <p class="apagado">Para quem não emite nota fiscal. Confira os dados, gere o recibo e mande o PDF para ${esc(primeiro(x.p.nome))} assinar
      (à mão ou pelo gov.br). Quando voltar assinado, anexe em "📎 Anexar o recibo assinado".</p>
    ${mudouTotal ? `<div class="aviso">O pagamento mudou depois do recibo (era ${br(r0.total)}, agora ${br(salvo.total)}). Gere de novo: o número continua o mesmo.</div>` : ''}
    <div class="aviso ok">Recibo nº <b>${esc(numero)}</b> · valor <b>${br(salvo.total)}</b> · pago em ${dataBR(salvo.pago_em)}</div>
    <div class="grade g2" style="gap:10px">
      <div class="campo"><label for="rc-nome">Nome completo de quem recebe *</label><input type="text" id="rc-nome" maxlength="160" value="${esc(v.nome)}"></div>
      <div class="campo"><label for="rc-doc">CPF (ou CNPJ) *</label><input type="text" id="rc-doc" maxlength="20" inputmode="numeric" placeholder="000.000.000-00" value="${esc(F.mascaraDocumento(v.documento))}"></div>
    </div>
    <p class="peq apagado" style="margin-top:-6px">O nome e o CPF ficam guardados no cadastro financeiro para os próximos recibos.</p>
    <div class="campo"><label for="rc-pagador">Quem pagou</label><select id="rc-pagador">${F.CHAVES_CNPJ.map((k) => `<option value="${k}"${k === pagadorPadrao ? ' selected' : ''}>${esc(d.cnpjs[k].nome)} · CNPJ ${esc(d.cnpjs[k].cnpj)}</option>`).join('')}</select></div>
    <div class="campo"><label for="rc-desc">Referente a</label><input type="text" id="rc-desc" maxlength="300" value="${esc(v.descricao)}"></div>
    <div class="grade g3" style="gap:10px">
      <div class="campo"><label for="rc-forma">Como foi pago</label><input type="text" id="rc-forma" maxlength="160" value="${esc(v.forma)}"></div>
      <div class="campo"><label for="rc-cidade">Cidade de quem assina</label><input type="text" id="rc-cidade" maxlength="80" placeholder="Ex.: Curitiba (PR)" value="${esc(v.cidade)}"></div>
      <div class="campo"><label for="rc-data">Data do recibo</label><input type="date" id="rc-data" value="${esc(v.data)}"></div>
    </div>
    <p class="peq apagado" style="margin-top:-6px">Cidade em branco = sai uma linha para a pessoa escrever à mão.</p>
    <label class="check"><input type="checkbox" id="rc-detalhe"${v.detalhe ? ' checked' : ''}><span>Mostrar no recibo o valor de cada turma e mentoria</span></label>
    <div class="linha"><button class="btn pri" type="submit">${r0.numero ? 'Gerar o recibo de novo (PDF)' : 'Gerar o recibo (PDF)'}</button><button class="btn" type="button" data-fechar>Desistir</button></div>
  </form>`, { largura: 760 });
  const f = j.corpo.querySelector('form');
  const $ = (s) => f.querySelector(s);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nome = $('#rc-nome').value.trim().replace(/\s+/g, ' ');
    const docNum = F.soAlgarismos($('#rc-doc').value);
    if (!nome) return avisar('Escreva o nome completo de quem recebe.', true);
    if (docNum.length !== 11 && docNum.length !== 14) return avisar('O CPF tem 11 números (o CNPJ, 14). Confira e escreva de novo.', true);
    const chave = $('#rc-pagador').value;
    const r = {
      ...(salvo.recibo || {}), dispensado: undefined, numero, nome, documento: F.mascaraDocumento(docNum),
      pagador: { chave, nome: d.cnpjs[chave].nome, cnpj: d.cnpjs[chave].cnpj },
      descricao: $('#rc-desc').value.trim() || v.descricao, forma_pagamento: $('#rc-forma').value.trim(), cidade: $('#rc-cidade').value.trim(),
      data: $('#rc-data').value || v.data, detalhe: $('#rc-detalhe').checked, total: Number(salvo.total), pago_em: salvo.pago_em,
      emitido_em: (salvo.recibo && salvo.recibo.emitido_em) || new Date().toISOString(), emitido_por: (salvo.recibo && salvo.recibo.emitido_por) || d.eu,
      atualizado_em: new Date().toISOString(),
    };
    const w = abrirAba(`Recibo ${numero}`);   // já no clique, antes de gravar
    if (!w) return;
    try {
      const u = await sb.from('fin_pagamentos').update({ recibo: r }).eq('id', salvo.id);
      if (u.error) throw u.error;
      salvo.recibo = r;
      // o CPF e o nome ficam no cadastro financeiro do mentor (próximos recibos e analítico)
      if (x.c && (x.c.documento !== r.documento || x.c.nome_pagamento !== nome)) {
        const k = await sb.from('fin_mentores').update({ documento: r.documento, nome_pagamento: nome, atualizado_em: new Date().toISOString() }).eq('perfil_id', x.p.id);
        if (!k.error) { x.c.documento = r.documento; x.c.nome_pagamento = nome; }
      }
      abrirRecibo(w, r, salvo.linhas, mes);
      j.fechar(); avisar(`Recibo nº ${numero} pronto na aba nova.`); recarregar();
    } catch (e) {
      try { w.close(); } catch (_) { /* nada */ }
      avisar(/recibo/.test(String(e && e.message)) ? 'Falta rodar o script 86-recibo-dos-mentores.sql no Supabase.' : explicarErro(e), true);
    }
  });
}

// Recibo assinado que volta: PDF ou foto, até 10 MB, na pasta privada "financeiro"
export function anexarAssinado(x, { mes, d, recarregar }) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/pdf,image/*';
  inp.addEventListener('change', async () => {
    const arq = inp.files && inp.files[0];
    if (!arq) return;
    if (arq.size > 10 * 1024 * 1024) return avisar('O arquivo passa de 10 MB. Mande um PDF menor ou uma foto.', true);
    const ext = (arq.name.match(/\.([a-z0-9]{2,5})$/i) || [, arq.type === 'application/pdf' ? 'pdf' : 'jpg'])[1].toLowerCase();
    const caminho = `recibos-mentores/${mes}/${x.p.id}-${Date.now()}.${ext}`;
    try {
      const up = await sb.storage.from('financeiro').upload(caminho, arq, { contentType: arq.type || 'application/octet-stream', upsert: false });
      if (up.error) throw up.error;
      const antigo = x.salvo.recibo && x.salvo.recibo.assinado && x.salvo.recibo.assinado.caminho;
      const r = { ...(x.salvo.recibo || {}), assinado: { caminho, arquivo: arq.name, enviado_em: new Date().toISOString(), enviado_por: d.eu } };
      const u = await sb.from('fin_pagamentos').update({ recibo: r }).eq('id', x.salvo.id);
      if (u.error) throw u.error;
      if (antigo) await sb.storage.from('financeiro').remove([antigo]);
      avisar('Recibo assinado guardado. 🗂️'); recarregar();
    } catch (e) { avisar(explicarErro(e), true); }
  });
  inp.click();
}
export async function verAssinado(caminho) {
  const w = abrirAba('Recibo assinado');
  if (!w) return;
  const { data, error } = await sb.storage.from('financeiro').createSignedUrl(caminho, 600);
  if (error || !data) { try { w.close(); } catch (_) { /* nada */ } return avisar(explicarErro(error), true); }
  w.location.href = data.signedUrl;
}

// ---------- nota fiscal que chega por fora e "não precisa de recibo" (07/12/2026, feedback da Cintia com print do cartão da Carla:
// "não estou sabendo onde colocar a nota fiscal do mentor que recebeu; fica lá como pendente fazer os recibos, mas nem todos
// precisam de recibo; preciso de uma opção 'sem recibo' e 'colocar a nota fiscal'") ----------

// A coordenação anexa a nota fiscal que o mentor mandou por e-mail ou WhatsApp. Vira uma nota do mês em fin_notas_mentor (a mesma
// tabela das que o mentor envia em Notas fiscais): já conferida, ou paga se o pagamento do mês já foi feito. O mentor vê na lista dele.
export function janelaAnexarNota(x, { mes, d, recarregar, feriado }) {
  const pago = !!(x.salvo && x.salvo.situacao === 'pago');
  const nome = primeiro(x.p.nome);
  const j = janela(`Nota fiscal de ${x.p.nome} · ${F.nomeMes(mes)}`, `<form class="grade" style="gap:12px" novalidate>
    <p class="apagado">Para a nota que ${esc(nome)} mandou por fora (e-mail, WhatsApp). Ela fica guardada junto com o pagamento de ${esc(F.nomeMes(mes))}${pago ? ', já como paga' : ''}, e ${esc(nome)} também vê em Notas fiscais.</p>
    <div class="grade g3" style="gap:10px">
      <div class="campo"><label for="an-valor">Valor da nota (R$) *</label><input type="number" id="an-valor" min="0.01" step="0.01" inputmode="decimal" value="${Number(x.total || 0).toFixed(2)}"></div>
      <div class="campo"><label for="an-num">Número da nota</label><input type="text" id="an-num" maxlength="30" inputmode="numeric"></div>
      <div class="campo"><label for="an-emissao">Emitida em</label><input type="date" id="an-emissao"></div>
    </div>
    <div class="campo"><label for="an-arq">Arquivo da nota (PDF ou foto, até 10 MB) *</label><input type="file" id="an-arq" accept="application/pdf,image/*"></div>
    ${x.c && !x.c.emite_nota ? `<label class="check"><input type="checkbox" id="an-sempre" checked><span>${esc(nome)} emite nota fiscal (marca no cadastro: nos próximos meses a plataforma não pede recibo)</span></label>` : ''}
    <div class="linha"><button class="btn pri" type="submit">Guardar a nota</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 640 });
  const f = j.corpo.querySelector('form');
  const $ = (s) => f.querySelector(s);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const valor = Number($('#an-valor').value);
    const arq = $('#an-arq').files[0];
    if (!(valor > 0)) return avisar('Escreva o valor da nota.', true);
    if (!arq) return avisar('Escolha o arquivo da nota (PDF ou foto).', true);
    if (arq.size > 10 * 1024 * 1024) return avisar('O arquivo passa de 10 MB. Mande um PDF menor ou uma foto.', true);
    const b = $('[type="submit"]'); b.disabled = true;
    const id = crypto.randomUUID();
    const ext = (arq.name.match(/\.[a-z0-9]{2,5}$/i) || [arq.type === 'application/pdf' ? '.pdf' : '.jpg'])[0].toLowerCase();
    const caminho = `notas-mentores/${x.p.id}/${mes}/${id}${ext}`;
    try {
      const up = await sb.storage.from('financeiro').upload(caminho, arq, { contentType: arq.type || 'application/pdf', upsert: false });
      if (up.error) throw up.error;
      const agora = new Date().toISOString();
      const previsto = pago ? x.salvo.pago_em : F.pagamentoDaNota({ enviadaEm: agora, mesReferencia: mes, feriado });
      const { error } = await sb.from('fin_notas_mentor').insert({ id, perfil_id: x.p.id, mes_referencia: mes, valor, numero: $('#an-num').value.trim() || null,
        emitida_em: $('#an-emissao').value || null, arquivo: caminho, arquivo_nome: arq.name.slice(0, 120), observacao: 'Anexada pela coordenação',
        enviada_em: agora, pagamento_previsto: previsto, situacao: pago ? 'paga' : 'conferida', pago_em: pago ? x.salvo.pago_em : null,
        conferida_por: d.eu, conferida_em: agora, avisado_em: agora });
      if (error) { await sb.storage.from('financeiro').remove([caminho]); throw error; }
      if ($('#an-sempre') && $('#an-sempre').checked) await sb.from('fin_mentores').update({ emite_nota: true, atualizado_em: agora }).eq('perfil_id', x.p.id);
      j.fechar(); avisar(`Nota de ${nome} guardada. ${pago ? 'O recibo não é mais pedido. ' : ''}🗂️`); recarregar();
    } catch (e) { b.disabled = false; avisar(explicarErro(e), true); }
  });
}

// "Não precisa de recibo" deste mês: fica em fin_pagamentos.recibo.dispensado { em, por, motivo } e sai do Conferir.
export function janelaSemRecibo(x, { mes, d, recarregar }) {
  const nome = primeiro(x.p.nome);
  const j = janela('Não precisa de recibo', `<form class="grade" style="gap:12px" novalidate>
    <p>${esc(x.p.nome)} · ${esc(F.nomeMes(mes))} · ${br(x.total)}</p>
    <p class="apagado">O pagamento fica sem nota e sem recibo e sai da lista do Conferir. Se ${esc(nome)} mandou nota fiscal, use "📎 Anexar a nota fiscal" em vez disso.</p>
    <div class="campo"><label for="sr-motivo">Por quê? <small class="apagado">(opcional)</small></label><input type="text" id="sr-motivo" maxlength="160" placeholder="Ex.: pago pela empresa dela, que manda a fatura"></div>
    <div class="linha"><button class="btn pri" type="submit">Não precisa de recibo</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 560 });
  const f = j.corpo.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = { ...(x.salvo.recibo || {}), dispensado: { em: new Date().toISOString(), por: d.eu, motivo: f.querySelector('#sr-motivo').value.trim() || null } };
    const { error } = await sb.from('fin_pagamentos').update({ recibo: r }).eq('id', x.salvo.id);
    if (error) { avisar(explicarErro(error), true); return; }
    j.fechar(); avisar('Pronto: sem recibo neste mês. 👌'); recarregar();
  });
}
export async function desfazerSemRecibo(x, { recarregar }) {
  const { dispensado, ...resto } = x.salvo.recibo || {};
  const { error } = await sb.from('fin_pagamentos').update({ recibo: Object.keys(resto).length ? resto : null }).eq('id', x.salvo.id);
  if (error) { avisar(explicarErro(error), true); return; }
  avisar('Voltou a pedir o recibo ou a nota.'); recarregar();
}
