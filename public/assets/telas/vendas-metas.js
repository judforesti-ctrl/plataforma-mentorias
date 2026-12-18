// Vendas › Metas do mês (pedido da Juliana, 27/11/2026; tabela vendas_metas_pessoa do script 85).
// Uma linha por pessoa que vende (as sócias, a Cintia e a vaga "Vendedor 1", que ainda não tem login): meta do mês, quanto fechou,
// % da meta, comissão (% sobre o valor fechado no mês), propostas enviadas, reuniões, contatos feitos, conversão e pipeline em aberto.
// Quem fechou = o responsável da oportunidade. Contatos e reuniões = quem registrou no histórico.
import { sb, esc, hojeISO, avisar, explicarErro } from '../base.js';
import { primeiroNome, faltaScript } from './agenda-dados.js';
import { lerTudo, dinheiro, noFunil, motivoDe } from './vendas.js';
import { montarConversao } from '../conversao-regras.js';

const TZ = 'America/Sao_Paulo';
const diaBR = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ }) : '');
const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const nomeMes = (m, longo = false) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('pt-BR', { month: longo ? 'long' : 'short', year: longo ? 'numeric' : '2-digit', timeZone: 'UTC' });
const somaMes = (m, n) => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b - 1 + n, 1)).toISOString().slice(0, 7); };
const ultimoDia = (m) => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b, 0)).toISOString().slice(0, 10); };
export const VAGA = { id: 'vendedor1', nome: 'Vendedor 1 (a contratar)', vaga: true };

export function pessoasDoPainel(equipe, ops, mes) {
  const admins = equipe.filter((p) => p.papel === 'admin');
  const socias = admins.filter((p) => p.tambem_mentor).sort((a, b) => a.nome.localeCompare(b.nome));
  const coord = admins.filter((p) => !p.tambem_mentor).sort((a, b) => a.nome.localeCompare(b.nome));
  const ids = new Set([...socias, ...coord].map((p) => p.id));
  // quem não é da administração, mas fechou venda no mês, também aparece
  const outros = equipe.filter((p) => !ids.has(p.id) && ops.some((o) => o.responsavel_id === p.id && o.etapa === 'fechado' && String(o.fechado_em || '').slice(0, 7) === mes));
  return [...socias, ...coord, ...outros, VAGA];
}

export async function abaMetas(ctx, el, d, mesParam) {
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : hojeISO().slice(0, 7);
  const anterior = somaMes(mes, -1);
  el.innerHTML = '<p class="apagado">Carregando as metas…</p>';
  const seisMeses = [-5, -4, -3, -2, -1, 0].map((n) => somaMes(mes, n));
  const [rm, rmv, ri, rp] = await Promise.all([
    sb.from('vendas_metas_pessoa').select('*').in('mes', [...seisMeses, anterior].map((m) => `${m}-01`)),
    sb.from('metas_vendas').select('*'),
    lerTudo(() => sb.from('interacoes').select('oportunidade_id, tipo, texto, quando, por').in('tipo', ['etapa', 'proposta', 'reuniao', 'apresentacao', 'ligacao', 'email', 'whatsapp', 'mensagem']).order('quando')),
    lerTudo(() => sb.from('propostas').select('oportunidade_id, enviada_em, status, criado_em').order('criado_em')),
  ]);
  if (rm.error && faltaScript(rm.error)) { el.innerHTML = '<div class="aviso erro">Para as metas por pessoa, falta rodar o script 85 no Supabase. Peça ao Claude.</div>'; return; }
  for (const r of [rm, ri, rp]) if (r.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(r.error))}</div>`; return; }
  const metas = rm.data || [];
  const metaDe = (pessoa, m) => metas.find((x) => x.pessoa === pessoa && String(x.mes).slice(0, 7) === m) || {};
  const metaEmpresa = (rmv.data || []).find((x) => String(x.mes).slice(0, 7) === mes);
  const ops = d.oportunidades;
  const opPorId = new Map(ops.map((o) => [o.id, o]));
  const pessoas = pessoasDoPainel(d.equipe, ops, mes);
  const noMes = (iso) => diaBR(iso).slice(0, 7) === mes;
  const de = `${mes}-01`, ate = ultimoDia(mes);

  const linha = (p) => {
    const m = metaDe(p.id, mes);
    if (p.vaga) return { p, meta: m.meta, pctCom: m.comissao_pct, vaga: true };
    const fechadas = ops.filter((o) => o.etapa === 'fechado' && o.responsavel_id === p.id && String(o.fechado_em || '').slice(0, 7) === mes);
    const valor = fechadas.reduce((a, o) => a + Number(o.valor || 0), 0);
    const doMes = (ri.data || []).filter((i) => i.por === p.id && noMes(i.quando));
    const propostas = (rp.data || []).filter((x) => (x.enviada_em || x.status === 'enviada') && noMes(x.enviada_em || x.criado_em) && (opPorId.get(x.oportunidade_id) || {}).responsavel_id === p.id).length;
    const conv = montarConversao({ ops, interacoes: ri.data || [], propostas: rp.data || [], filtro: { de, ate, responsavel: p.id }, hoje: hojeISO(), motivoDe });
    const aberto = ops.filter((o) => noFunil(o) && o.responsavel_id === p.id);
    return { p, meta: m.meta, pctCom: m.comissao_pct, fechadas: fechadas.length, valor, propostas,
      reunioes: doMes.filter((i) => i.tipo === 'reuniao' || i.tipo === 'apresentacao').length, contatos: doMes.filter((i) => ['ligacao', 'email', 'whatsapp', 'mensagem'].includes(i.tipo)).length,
      conversao: conv.conversao, decididas: conv.fechadas + conv.perdidasConversa, pipeline: aberto.reduce((a, o) => a + Number(o.valor || 0), 0), qtdAberto: aberto.length };
  };
  const linhas = pessoas.map(linha);
  const tot = linhas.filter((l) => !l.vaga).reduce((a, l) => ({ valor: a.valor + l.valor, fechadas: a.fechadas + l.fechadas, propostas: a.propostas + l.propostas, reunioes: a.reunioes + l.reunioes, contatos: a.contatos + l.contatos, pipeline: a.pipeline + l.pipeline }),
    { valor: 0, fechadas: 0, propostas: 0, reunioes: 0, contatos: 0, pipeline: 0 });
  const metaTotal = linhas.reduce((a, l) => a + Number(l.meta || 0), 0);
  const comissaoDe = (l) => (l.vaga ? 0 : l.valor * Number(l.pctCom || 0) / 100);
  const fechadoEmpresa = ops.filter((o) => o.etapa === 'fechado' && String(o.fechado_em || '').slice(0, 7) === mes);
  const valorEmpresa = fechadoEmpresa.reduce((a, o) => a + Number(o.valor || 0), 0);
  const semResp = fechadoEmpresa.filter((o) => !o.responsavel_id);
  const barra = (valor, meta) => { if (!meta) return '<span class="peq apagado">sem meta</span>'; const p = valor / meta; return `<div class="cv-trilho${p >= 1 ? ' ok' : ''}" title="${pct(p)} da meta"><span style="width:${Math.min(100, Math.round(p * 100))}%"></span></div><span class="peq"><b>${pct(p)}</b></span>`; };
  const nome = (p) => (p.vaga ? `<b>${esc(p.nome)}</b><div class="peq apagado">ainda sem login</div>` : `<b>${esc(primeiroNome(p.nome))}</b><div class="peq apagado">${p.papel === 'admin' ? (p.tambem_mentor ? 'Sócia' : 'Coordenação') : 'Equipe'}</div>`);

  el.innerHTML = `
    <div class="linha" style="margin-bottom:12px;gap:8px;align-items:center">
      <a class="btn peq" href="#/vendas/metas/${anterior}" aria-label="Mês anterior">‹</a><h2 style="margin:0;min-width:180px;text-align:center">${nomeMes(mes, true).replace(/^./, (c) => c.toUpperCase())}</h2><a class="btn peq" href="#/vendas/metas/${somaMes(mes, 1)}" aria-label="Próximo mês">›</a>
      ${mes !== hojeISO().slice(0, 7) ? `<a class="btn peq" href="#/vendas/metas">Voltar para este mês</a>` : ''}</div>
    <div class="grade g4">
      <div class="cartao numero"><b>${dinheiro(valorEmpresa)}</b><span>fechado pela Mentorei no mês (${fechadoEmpresa.length})${metaEmpresa ? ` · meta ${dinheiro(metaEmpresa.valor)} · ${pct(valorEmpresa / Number(metaEmpresa.valor))} da meta` : ''}</span></div>
      <div class="cartao numero"><b>${metaTotal ? pct(tot.valor / metaTotal) : '—'}</b><span>da soma das metas por pessoa (${dinheiro(metaTotal)})</span></div>
      <div class="cartao numero"><b>${dinheiro(linhas.reduce((a, l) => a + comissaoDe(l), 0))}</b><span>comissões do mês (sobre o valor fechado)</span></div>
      <div class="cartao numero"><b>${tot.propostas} · ${tot.reunioes} · ${tot.contatos}</b><span>propostas enviadas · reuniões · contatos feitos</span></div></div>
    ${semResp.length ? `<div class="aviso mt">${semResp.length} venda(s) fechada(s) no mês sem responsável (${dinheiro(semResp.reduce((a, o) => a + Number(o.valor || 0), 0))}): elas entram no total da Mentorei, mas não na linha de ninguém. Abra a oportunidade e escolha o responsável em Editar.</div>` : ''}
    <div class="tabela cartao mt" style="padding:0"><table class="vm-tab"><thead><tr><th>Pessoa</th><th>Meta do mês (R$)</th><th>Fechado</th><th>% da meta</th><th>Comissão (%)</th><th>Comissão (R$)</th><th>Propostas enviadas</th><th>Reuniões</th><th>Contatos feitos</th><th title="Fechadas ÷ (fechadas + perdidas) no mês">Conversão</th><th>Pipeline em aberto</th></tr></thead><tbody>
      ${linhas.map((l) => `<tr data-pessoa="${l.p.id}"><td>${nome(l.p)}</td>
        <td><input type="number" class="vm-meta" min="0" step="500" value="${l.meta ?? ''}" placeholder="R$" style="width:120px" aria-label="Meta de ${esc(l.p.nome)}"></td>
        ${l.vaga ? '<td colspan="2" class="peq apagado">Entra quando a pessoa de vendas tiver login</td>' : `<td>${dinheiro(l.valor)}<div class="peq apagado">${l.fechadas} venda(s)</div></td><td style="min-width:120px">${barra(l.valor, Number(l.meta || 0))}</td>`}
        <td><input type="number" class="vm-com" min="0" max="100" step="0.5" value="${l.pctCom ?? ''}" placeholder="%" style="width:80px" aria-label="Comissão de ${esc(l.p.nome)}"></td>
        <td>${l.vaga ? '—' : dinheiro(comissaoDe(l))}</td>
        ${l.vaga ? '<td colspan="5"></td>' : `<td>${l.propostas}</td><td>${l.reunioes}</td><td>${l.contatos}</td><td>${pct(l.conversao)}${l.decididas ? `<div class="peq apagado">${l.decididas} decidida(s)</div>` : ''}</td><td>${dinheiro(l.pipeline)}<div class="peq apagado">${l.qtdAberto} em aberto</div></td>`}</tr>`).join('')}
      <tr class="vm-total"><td><b>Total</b></td><td><b>${dinheiro(metaTotal)}</b></td><td><b>${dinheiro(tot.valor)}</b><div class="peq apagado">${tot.fechadas} venda(s)</div></td><td>${barra(tot.valor, metaTotal)}</td><td></td><td><b>${dinheiro(linhas.reduce((a, l) => a + comissaoDe(l), 0))}</b></td><td><b>${tot.propostas}</b></td><td><b>${tot.reunioes}</b></td><td><b>${tot.contatos}</b></td><td></td><td><b>${dinheiro(tot.pipeline)}</b></td></tr>
    </tbody></table></div>
    <div class="linha mt"><button class="btn pri" type="button" id="vm-salvar">Salvar metas e comissões de ${nomeMes(mes)}</button><button class="btn" type="button" id="vm-copiar">Copiar as metas de ${nomeMes(anterior)}</button>
      <label class="peq" style="display:flex;gap:6px;align-items:center">Meta da Mentorei no mês (R$) <input type="number" id="vm-empresa" min="0" step="1000" value="${metaEmpresa ? metaEmpresa.valor : ''}" style="width:130px"></label></div>
    <div class="cartao mt"><h3>Últimos 6 meses: quanto cada pessoa fechou</h3><div class="tabela mt"><table><tr><th>Pessoa</th>${seisMeses.map((m) => `<th>${nomeMes(m)}</th>`).join('')}</tr>
      ${pessoas.filter((p) => !p.vaga).map((p) => `<tr><td>${esc(primeiroNome(p.nome))}</td>${seisMeses.map((m) => {
        const v = ops.filter((o) => o.etapa === 'fechado' && o.responsavel_id === p.id && String(o.fechado_em || '').slice(0, 7) === m).reduce((a, o) => a + Number(o.valor || 0), 0);
        const mt = Number(metaDe(p.id, m).meta || 0);
        return `<td${v ? '' : ' class="apagado"'}>${v ? dinheiro(v) : '—'}${mt ? `<div class="peq apagado">meta ${dinheiro(mt)} · ${pct(v / mt)}</div>` : ''}</td>`;
      }).join('')}</tr>`).join('')}</table></div></div>
    <details class="mt"><summary class="peq"><b>Como a conta é feita</b></summary><div class="peq mt" style="line-height:1.6">
      <p><b>Fechado:</b> oportunidades movidas para Fechado neste mês, na linha do responsável da oportunidade (mude em Editar, na página da oportunidade).</p>
      <p><b>Comissão:</b> o % de cada pessoa sobre o valor fechado por ela no mês.</p>
      <p><b>Propostas enviadas:</b> propostas com data de envio no mês, das oportunidades em que a pessoa é responsável. <b>Reuniões e contatos:</b> o que a própria pessoa registrou no histórico no mês (reunião marcada ou feita; ligação, e-mail ou WhatsApp). Tentativa sem resposta não conta.</p>
      <p><b>Vendedor 1:</b> a linha guarda a meta e a comissão da vaga. Quando a pessoa de vendas for contratada e tiver login, a linha passa a ser dela.</p></div></details>`;

  el.querySelector('#vm-copiar').addEventListener('click', () => {
    let n = 0;
    el.querySelectorAll('tr[data-pessoa]').forEach((tr) => {
      const m = metaDe(tr.dataset.pessoa, anterior);
      if (m.meta != null) { tr.querySelector('.vm-meta').value = m.meta; n += 1; }
      if (m.comissao_pct != null) tr.querySelector('.vm-com').value = m.comissao_pct;
    });
    avisar(n ? `Metas de ${nomeMes(anterior)} copiadas. Confira e clique em Salvar.` : `${nomeMes(anterior)} não tem metas salvas.`, !n);
  });
  el.querySelector('#vm-salvar').addEventListener('click', async (ev) => {
    const linhasSalvar = [...el.querySelectorAll('tr[data-pessoa]')].map((tr) => {
      const v = (s) => tr.querySelector(s).value; const num = (x) => (x === '' ? null : Number(x));
      return { mes: `${mes}-01`, pessoa: tr.dataset.pessoa, meta: num(v('.vm-meta')), comissao_pct: num(v('.vm-com')), atualizado_em: new Date().toISOString() };
    });
    if (linhasSalvar.some((l) => l.comissao_pct != null && (l.comissao_pct < 0 || l.comissao_pct > 100))) { avisar('A comissão vai de 0 a 100%.', true); return; }
    ev.currentTarget.disabled = true;
    const r = await sb.from('vendas_metas_pessoa').upsert(linhasSalvar, { onConflict: 'mes,pessoa' });
    const ve = el.querySelector('#vm-empresa').value;
    const r2 = ve === '' ? { error: null } : await sb.from('metas_vendas').upsert({ mes: `${mes}-01`, valor: Number(ve), atualizado_em: new Date().toISOString() });
    if (r.error || r2.error) { avisar(explicarErro(r.error || r2.error), true); ev.currentTarget.disabled = false; return; }
    avisar('Metas e comissões salvas.'); ctx.irPara(`#/vendas/metas/${mes}`);
  });
}
