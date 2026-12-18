// Vendas › Relatórios › Conversão de vendas (pedido da Juliana, 27/11/2026). Contas em ../conversao-regras.js.
// Mostra quantas oportunidades viram venda, em que etapa elas param, por que perdemos (motivo obrigatório desde o script 85)
// e a conversão por serviço, por origem, por responsável e mês a mês. As perdidas sem motivo podem ser completadas daqui.
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela, primeiroNome } from './agenda-dados.js';
import { lerTudo, dinheiro, SERVICOS, MOTIVOS, motivoDe, camposMotivo, gravarOportunidade } from './vendas.js';
import { montarConversao, periodo } from '../conversao-regras.js';

const PERIODOS = [['ano', 'Este ano'], ['mes', 'Este mês'], ['mes-passado', 'Mês passado'], ['3m', 'Últimos 3 meses'], ['12m', 'Últimos 12 meses'], ['ano-passado', 'Ano passado'], ['tudo', 'Desde o começo']];
const est = { periodo: 'ano', responsavel: '', servico: '' };
const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const nomeMes = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' });

export async function secaoConversao(ctx, el, d) {
  el.innerHTML = '<p class="apagado">Calculando a conversão…</p>';
  const [ri, rp] = await Promise.all([
    lerTudo(() => sb.from('interacoes').select('oportunidade_id, tipo, texto, quando').in('tipo', ['etapa', 'proposta', 'reuniao', 'apresentacao', 'ligacao', 'email', 'whatsapp', 'mensagem']).order('quando')),
    lerTudo(() => sb.from('propostas').select('oportunidade_id, enviada_em, status, criado_em').order('criado_em')),
  ]);
  if (ri.error || rp.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(ri.error || rp.error))}</div>`; return; }
  const nomeResp = (id) => (id ? ((d.equipe.find((p) => p.id === id) || {}).nome || 'Outra pessoa') : 'Sem responsável');
  const desenhar = () => {
    const { de, ate } = periodo(est.periodo, hojeISO());
    const c = montarConversao({ ops: d.oportunidades, interacoes: ri.data || [], propostas: rp.data || [], filtro: { de, ate, responsavel: est.responsavel, servico: est.servico }, hoje: hojeISO(), nomeResp, motivoDe });
    const semMotivoTodas = d.oportunidades.filter((o) => o.etapa === 'perdido' && !o.motivo_perda);
    const max = Math.max(1, c.funil[0].qtd);
    const tabelaDim = (titulo, linhas) => `<div class="cartao"><h3>${titulo}</h3><div class="tabela mt"><table><tr><th></th><th title="Oportunidades com conversa no período">Oport.</th><th>Propostas</th><th>Fechadas</th><th>Valor fechado</th><th>Perdidas</th><th title="Fechadas ÷ (fechadas + perdidas)">Conversão</th><th title="Das que tiveram proposta e já foram decididas, quantas fecharam">Proposta → venda</th></tr>
      ${linhas.map((l) => `<tr><td>${esc(l.nome)}</td><td>${l.qtd}</td><td>${l.propostas}</td><td>${l.fechadas}</td><td>${dinheiro(l.valorFechado)}</td><td>${l.perdidas}</td><td><b>${pct(l.conversao)}</b></td><td>${pct(l.propostaVenda)}</td></tr>`).join('') || '<tr><td colspan="8" class="apagado">Nada no período.</td></tr>'}</table></div></div>`;
    el.innerHTML = `
      <div class="linha ag-filtros">
        <select id="cv-periodo" aria-label="Período">${PERIODOS.map(([k, n]) => `<option value="${k}"${k === est.periodo ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <select id="cv-resp" aria-label="Responsável"><option value="">Toda a equipe</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === est.responsavel ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
        <select id="cv-serv" aria-label="Serviço"><option value="">Todos os serviços</option>${Object.entries(SERVICOS).map(([k, n]) => `<option value="${k}"${k === est.servico ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <span class="peq apagado">${de ? `${dataBR(de)} a ${dataBR(ate)}` : 'todas as datas'}</span></div>
      ${semMotivoTodas.length ? `<div class="aviso" style="margin-bottom:12px">⚠ <b>${semMotivoTodas.length} ${semMotivoTodas.length === 1 ? 'oportunidade perdida está' : 'oportunidades perdidas estão'} sem motivo</b>. Sem o motivo, o relatório não mostra por que as vendas não fecham. <button class="btn peq pri" type="button" id="cv-completar">Completar os motivos</button></div>` : ''}
      <div class="grade g4">
        <div class="cartao numero"><b>${pct(c.conversao)}</b><span>conversão: ${c.fechadas} fechada(s) de ${c.fechadas + c.perdidasConversa} decidida(s)</span></div>
        <div class="cartao numero"><b>${pct(c.propostaVenda)}</b><span>das propostas decididas, quantas viraram venda</span></div>
        <div class="cartao numero"><b>${dinheiro(c.valorFechado)}</b><span>fechado no período (${c.fechadas}) · ticket médio ${c.ticket == null ? '—' : dinheiro(c.ticket)}</span></div>
        <div class="cartao numero"><b>${c.cicloMedio == null ? '—' : `${c.cicloMedio} dias`}</b><span>da primeira proposta até fechar (média)</span></div></div>
      <div class="grade g4 mt">
        <div class="cartao numero"><b>${c.conversaram}</b><span>oportunidades com conversa no período (${c.abertas} ainda em aberto)</span></div>
        <div class="cartao numero"><b>${c.propostasEnviadas}</b><span>propostas enviadas no período · ${dinheiro(c.valorPropostas)}</span></div>
        <div class="cartao numero"><b>${c.perdidasConversa}</b><span>perdidas depois de conversar · ${dinheiro(c.valorPerdido)}</span></div>
        <div class="cartao numero"><b>${pct(c.conversaoValor)}</b><span>conversão em valor (R$ fechado ÷ R$ decidido)</span></div></div>
      <div class="cartao mt"><h3>Funil: até onde as oportunidades chegaram</h3>
        <p class="peq apagado">Cada barra conta as oportunidades do período que chegaram pelo menos até aquela etapa. Entre parênteses: quantas passaram da etapa anterior para esta.</p>
        <div class="cv-funil mt">${c.funil.map((f) => `<div class="cv-linha"><span class="cv-nome">${f.nome}</span><div class="cv-trilho"><span style="width:${Math.max(f.qtd ? 2 : 0, Math.round(f.qtd / max * 100))}%"></span></div>
          <span class="cv-num"><b>${f.qtd}</b>${f.doAnterior != null ? ` <span class="apagado">(${pct(f.doAnterior)})</span>` : ''}</span></div>`).join('')}</div></div>
      <div class="grade g2 mt" style="align-items:start">
        <div class="cartao"><h3>Por que perdemos</h3><div class="tabela mt"><table><tr><th>Motivo</th><th>Quantas</th><th>Valor</th><th>%</th></tr>
          ${c.motivos.map((m) => `<tr${m.k ? '' : ' class="apagado"'}><td>${m.k ? esc(MOTIVOS[m.k] || m.k) : 'Sem motivo registrado'}</td><td>${m.qtd}</td><td>${dinheiro(m.valor)}</td><td>${pct(m.qtd / Math.max(1, c.perdidas))}</td></tr>`).join('') || '<tr><td colspan="4" class="apagado">Nenhuma perdida no período.</td></tr>'}</table></div>
          ${c.tiradasDaLista ? `<p class="peq apagado mt">Inclui ${c.tiradasDaLista} tirada(s) da lista de prospecção sem conversa (não entram na conversão).</p>` : ''}</div>
        <div class="cartao"><h3>Em que etapa perdemos</h3><p class="peq apagado">Até onde a oportunidade tinha chegado antes de ser perdida.</p><div class="tabela mt"><table><tr><th>Chegou até</th><th>Quantas</th><th>Valor</th></tr>
          ${c.ondePerdemos.map((x) => `<tr><td>${esc(x.nome)}</td><td>${x.qtd}</td><td>${dinheiro(x.valor)}</td></tr>`).join('') || '<tr><td colspan="3" class="apagado">Nenhuma perdida depois de conversar.</td></tr>'}</table></div></div></div>
      <div class="grade mt" style="gap:14px">
        ${tabelaDim('Por serviço', c.porServico.map((l) => ({ ...l, nome: SERVICOS[l.nome] || l.nome })))}
        ${tabelaDim('Por origem (como chegou)', c.porOrigem)}
        ${tabelaDim('Por responsável', c.porResponsavel.map((l) => ({ ...l, nome: l.nome === 'Sem responsável' ? l.nome : primeiroNome(l.nome) })))}
        <div class="cartao"><h3>Mês a mês (12 meses)</h3><div class="tabela mt"><table><tr><th>Mês</th><th>Propostas enviadas</th><th>Valor das propostas</th><th>Fechadas</th><th>Valor fechado</th><th>Perdidas</th><th>Conversão</th></tr>
          ${c.porMes.map((m) => `<tr><td>${nomeMes(m.mes)}</td><td>${m.propostas}</td><td>${dinheiro(m.valorPropostas)}</td><td>${m.fechadas}</td><td>${dinheiro(m.valorFechado)}</td><td>${m.perdidas}</td><td><b>${pct(m.conversao)}</b></td></tr>`).join('')}</table></div>
          <p class="peq apagado mt">O mês a mês não usa o filtro de período (mostra sempre os últimos 12 meses), mas segue o responsável e o serviço escolhidos.</p></div></div>
      <details class="mt"><summary class="peq"><b>Como a conta é feita</b></summary><div class="peq mt" style="line-height:1.6">
        <p><b>Período:</b> as fechadas e as perdidas contam pela data em que fecharam ou foram perdidas; as que estão em aberto, pela data em que começaram.</p>
        <p><b>Conversão:</b> fechadas ÷ (fechadas + perdidas). As oportunidades em aberto ainda não entram. Quem foi tirado da lista de prospecção sem nenhuma conversa também não entra (só aparece nos motivos).</p>
        <p><b>Até onde chegou:</b> a etapa mais adiantada que a oportunidade alcançou, pelo histórico (mudanças de etapa, ligações, reuniões, apresentações) e pelas propostas enviadas.</p>
        <p><b>Proposta → venda:</b> das oportunidades que receberam proposta e já foram decididas, quantas fecharam.</p>
        <p><b>Responsável:</b> o responsável da oportunidade (Editar, na página da oportunidade).</p></div></details>`;
    el.querySelector('#cv-periodo').addEventListener('input', (ev) => { est.periodo = ev.target.value; desenhar(); });
    el.querySelector('#cv-resp').addEventListener('input', (ev) => { est.responsavel = ev.target.value; desenhar(); });
    el.querySelector('#cv-serv').addEventListener('input', (ev) => { est.servico = ev.target.value; desenhar(); });
    el.querySelector('#cv-completar')?.addEventListener('click', () => janelaCompletarMotivos(ctx, semMotivoTodas, () => ctx.irPara('#/vendas/relatorios/conversao')));
  };
  desenhar();
}

// Completar o motivo de várias perdidas de uma vez (as importadas sem motivo e as de antes do motivo obrigatório).
export function janelaCompletarMotivos(ctx, lista, aoSalvar) {
  const ord = [...lista].sort((a, b) => String(b.perdido_em || '').localeCompare(String(a.perdido_em || '')));
  const opcoes = (i) => camposMotivo(`cm${i}`).match(/<select[\s\S]*?<\/select>/)[0];
  const html = `<p class="peq">Escolha o motivo de cada uma. As que ficarem sem escolha continuam como estão.</p>
    <div class="tabela cartao mt" style="padding:0;max-height:60vh;overflow:auto"><table><thead><tr><th>Oportunidade</th><th>Perdida em</th><th>Motivo</th><th>Detalhe</th></tr></thead><tbody>
    ${ord.map((o, i) => `<tr><td><b>${esc((o.empresa && o.empresa.nome) || 'Empresa')}</b><div class="peq">${esc(o.titulo || '')}${o.valor ? ` · ${dinheiro(o.valor)}` : ''}</div>${o.motivo_perda_texto ? `<div class="peq apagado">${esc(o.motivo_perda_texto)}</div>` : ''}</td>
      <td class="peq">${dataBR(o.perdido_em)}</td><td>${opcoes(i)}</td><td><input type="text" id="cm${i}-det" maxlength="200" placeholder="O que o cliente disse" style="min-width:200px"></td></tr>`).join('')}
    </tbody></table></div>
    <div class="linha mt"><button class="btn pri" type="button" id="cm-ok">Salvar os motivos</button><button class="btn" type="button" data-fechar>Desistir</button><span class="peq apagado" id="cm-info"></span></div>`;
  const j = janela(`Motivos das perdidas (${ord.length})`, html, { largura: 1000 });
  j.corpo.querySelector('#cm-ok').addEventListener('click', async (ev) => {
    const b = ev.currentTarget;
    const pedidos = ord.map((o, i) => ({ o, motivo: j.corpo.querySelector(`#cm${i}-motivo`).value, det: j.corpo.querySelector(`#cm${i}-det`).value.trim() })).filter((x) => x.motivo);
    if (!pedidos.length) { avisar('Escolha o motivo de pelo menos uma.', true); return; }
    const semTexto = pedidos.find((x) => x.motivo === 'outro' && !x.det && !x.o.motivo_perda_texto);
    if (semTexto) { avisar(`Em "Outro motivo", escreva qual foi (${(semTexto.o.empresa && semTexto.o.empresa.nome) || semTexto.o.titulo}).`, true); return; }
    b.disabled = true; b.textContent = 'Salvando…';
    let ok = 0;
    for (const x of pedidos) {
      const texto = [x.det, x.o.motivo_perda_texto].filter(Boolean).join(' · ') || null;
      const r = await gravarOportunidade(x.o.id, { motivo_perda: x.motivo, motivo_perda_texto: texto });
      if (r.error) { avisar(explicarErro(r.error), true); break; }
      await sb.from('interacoes').insert({ oportunidade_id: x.o.id, tipo: 'nota', texto: `Motivo da perda: ${MOTIVOS[x.motivo]}${x.det ? `: ${x.det}` : ''}` });
      ok += 1;
      j.corpo.querySelector('#cm-info').textContent = `${ok} de ${pedidos.length} salvos…`;
    }
    if (ok) { avisar(`${ok} motivo(s) salvo(s).`); j.fechar(); if (aoSalvar) aoSalvar(); } else { b.disabled = false; b.textContent = 'Salvar os motivos'; }
  });
}
