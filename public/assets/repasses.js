// Passar um cliente para outra pessoa do time (script 103, pedido da Juliana, 18/12/2026: "quero poder assinalar um contato comercial
// meu para outra pessoa do time; aí entra direto na agenda da outra pessoa também e só sai da minha quando a outra pessoa aceita o
// cliente na carteira; quero isso para todos do time").
// Enquanto está pendente, a oportunidade tem repasse_para: aparece no Meu dia, no Painel do consultor e na agenda das DUAS pessoas.
// Quem recebe aceita (vira a responsável) ou não aceita (continua com quem tinha). Quem pediu pode desistir enquanto está pendente.
// Este arquivo tem a janela "Passar para…", o bloco de pedidos (Meu dia e Painel do consultor) e os selos das listas.
import { sb, esc, avisar, explicarErro, dataBR, dataHoraBR, avatar } from './base.js';
import { janela, api, primeiroNome } from './telas/agenda-dados.js';

// quem pode receber cliente na carteira: a administração (as sócias e a Cintia; quem vende entra aqui quando tiver login)
export const podeReceber = (p) => !!p && p.papel === 'admin';
const DIAS_RESPOSTAS = 15;
const ETAPA = { prospectar: 'A prospectar', novo: 'Contato novo', contato: 'Primeiro contato feito', reuniao: 'Reunião marcada', apresentacao: 'Apresentação feita',
  proposta: 'Proposta enviada', negociacao: 'Negociação', fechado: 'Fechado', perdido: 'Perdido' };

// ---------- regras puras (testáveis no Node) ----------
// Separa os repasses do jeito que a tela mostra para uma pessoa.
export function separarRepasses(repasses, eu) {
  const meu = (r) => r.pedido_por === eu || r.de_id === eu;
  const paraMim = repasses.filter((r) => r.situacao === 'pendente' && r.para_id === eu);
  const esperando = repasses.filter((r) => r.situacao === 'pendente' && r.para_id !== eu && meu(r));
  const respostas = repasses.filter((r) => (r.situacao === 'aceito' || r.situacao === 'recusado') && !r.visto_em && meu(r) && r.respondido_por !== eu);
  return { paraMim: porLote(paraMim), esperando: porLote(esperando), respostas: porLote(respostas) };
}
// junta os repasses do mesmo pedido (o mesmo "lote"), o mais novo primeiro
export function porLote(lista) {
  const m = new Map();
  for (const r of lista) { if (!m.has(r.lote)) m.set(r.lote, []); m.get(r.lote).push(r); }
  return [...m.values()].sort((a, b) => String(b[0].respondido_em || b[0].criado_em).localeCompare(String(a[0].respondido_em || a[0].criado_em)));
}
// As outras oportunidades abertas do mesmo cliente, com o mesmo responsável (vão junto quando o cliente inteiro é passado)
export function outrasDoCliente(escolhidas, todas) {
  const ids = new Set(escolhidas.map((o) => o.id));
  const abertas = (o) => o.etapa !== 'fechado' && o.etapa !== 'perdido';
  return todas.filter((x) => !ids.has(x.id) && abertas(x) && escolhidas.some((o) => o.empresa_id === x.empresa_id && (o.responsavel_id || null) === (x.responsavel_id || null)));
}
// "há 2 horas", "ontem", "há 3 dias"
export function haQuanto(iso, agora = Date.now()) {
  const m = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60000));
  if (m < 2) return 'agora há pouco';
  if (m < 60) return `há ${m} minutos`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

// ---------- dados ----------
// os pendentes de todo mundo e as respostas dos últimos dias (a tabela é pequena; sem o script 103 devolve vazio)
export async function lerRepasses() {
  const desde = new Date(Date.now() - DIAS_RESPOSTAS * 86400e3).toISOString();
  const r = await sb.from('repasses').select('*').or(`situacao.eq.pendente,respondido_em.gte.${desde}`).order('criado_em', { ascending: false });
  return r.error ? [] : r.data || [];
}
export const avisarMudanca = () => window.dispatchEvent(new Event('mentorei:repasses'));

// ---------- selos nas listas ----------
export function seloRepasse(o, eu, nomeDe) {
  if (!o || !o.repasse_para) return '';
  if (o.repasse_para === eu) return '<span class="selo alerta" title="Alguém do time passou este cliente para você. Aceite ou não no Meu dia.">🔁 passado para você</span>';
  return `<span class="selo neutro" title="Continua com quem está até a outra pessoa aceitar">🔁 esperando ${esc(primeiroNome(nomeDe(o.repasse_para)) || 'aceitar')} aceitar</span>`;
}

// ---------- janela "Passar para outra pessoa" ----------
// oportunidades: as escolhidas (uma ou várias); d: { oportunidades, equipe }
export function janelaPassar(ctx, { oportunidades, d, aoTerminar }) {
  const eu = ctx.perfil.id;
  const equipe = (d.equipe || []).filter((p) => podeReceber(p) && p.id !== eu);
  if (!equipe.length) { avisar('Ninguém mais do time comercial tem acesso a Vendas para receber clientes.', true); return; }
  const pendentes = oportunidades.filter((o) => o.repasse_para);
  const livres = oportunidades.filter((o) => !o.repasse_para);
  if (!livres.length) { avisar(oportunidades.length === 1 ? 'Este cliente já está esperando alguém aceitar. Desista do pedido antes de passar para outra pessoa.' : 'Todos os escolhidos já estão esperando alguém aceitar.', true); return; }
  const outras = outrasDoCliente(livres, d.oportunidades || []).filter((o) => !o.repasse_para);
  const nomeEmp = (o) => (o.empresa && o.empresa.nome) || o.titulo || 'Cliente';
  const empresas = [...new Set(livres.map(nomeEmp))];
  const emConversa = (pid) => (d.oportunidades || []).filter((o) => o.responsavel_id === pid && o.etapa !== 'prospectar' && o.etapa !== 'fechado' && o.etapa !== 'perdido').length;
  const titulo = empresas.length === 1 ? `Passar ${empresas[0]}` : `Passar ${empresas.length} clientes`;
  const html = `<form id="rp-f" class="grade" style="gap:14px" novalidate>
    ${empresas.length > 1 ? `<p class="peq">${empresas.slice(0, 8).map(esc).join(' · ')}${empresas.length > 8 ? ` <span class="apagado">e mais ${empresas.length - 8}</span>` : ''}</p>` : ''}
    ${pendentes.length ? `<p class="aviso peq">${pendentes.length} ${pendentes.length === 1 ? 'já está' : 'já estão'} esperando alguém aceitar e ${pendentes.length === 1 ? 'fica' : 'ficam'} de fora.</p>` : ''}
    <fieldset class="grade" style="gap:8px;border:0;padding:0;margin:0"><legend class="peq" style="margin-bottom:6px"><b>Para quem?</b></legend>
      ${equipe.map((p, i) => `<label class="check rp-pessoa"><input type="radio" name="rp-para" value="${p.id}"${i === 0 && equipe.length === 1 ? ' checked' : ''}>
        <span class="linha" style="gap:8px;align-items:center">${avatar(p)}<span><b>${esc(p.nome)}</b><br><span class="peq apagado">${emConversa(p.id)} ${emConversa(p.id) === 1 ? 'cliente' : 'clientes'} em conversa hoje</span></span></span></label>`).join('')}</fieldset>
    <div class="campo"><label for="rp-recado">Recado para quem vai receber (opcional)</label>
      <textarea id="rp-recado" maxlength="1000" placeholder="Ex.: já falei com a Ana do RH, ela espera a proposta até sexta. Ela prefere WhatsApp."></textarea></div>
    ${outras.length ? `<label class="check"><input type="checkbox" id="rp-inteiro" checked><span>Passar o cliente inteiro: ${outras.length === 1 ? 'a outra oportunidade aberta' : `as outras ${outras.length} oportunidades abertas`} ${empresas.length === 1 ? 'deste cliente' : 'desses clientes'} também</span></label>` : ''}
    <label class="check"><input type="checkbox" id="rp-email" checked><span>Avisar por e-mail <span id="rp-quem-email" class="apagado"></span></span></label>
    <p class="peq apagado" id="rp-explica">O cliente entra na hora na agenda e no Meu dia de quem vai receber. Ele só sai da ${livres.every((o) => o.responsavel_id === eu) ? 'sua' : 'lista de quem está com ele'} quando a pessoa aceitar.</p>
    <div class="linha"><button class="btn pri" type="submit">🔁 Passar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(titulo, html, { largura: 560 });
  const f = j.corpo.querySelector('#rp-f');
  const nomeEscolhido = () => { const v = (f.querySelector('input[name=rp-para]:checked') || {}).value; return v ? primeiroNome((equipe.find((p) => p.id === v) || {}).nome) : ''; };
  const atualizar = () => { const n = nomeEscolhido(); f.querySelector('#rp-quem-email').textContent = n ? `(${n} recebe um e-mail com o pedido)` : ''; f.querySelector('button[type=submit]').textContent = n ? `🔁 Passar para ${n}` : '🔁 Passar'; };
  f.addEventListener('change', atualizar); atualizar();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const para = (f.querySelector('input[name=rp-para]:checked') || {}).value;
    if (!para) { avisar('Escolha para quem vai o cliente.', true); return; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const { data, error } = await sb.rpc('pedir_repasse', { p_oportunidades: livres.map((o) => o.id), p_para: para, p_recado: f.querySelector('#rp-recado').value.trim() || null,
        p_cliente_inteiro: !!(f.querySelector('#rp-inteiro') && f.querySelector('#rp-inteiro').checked) });
      if (error) throw error;
      const n = nomeEscolhido();
      let email = '';
      if (data && data.criados && f.querySelector('#rp-email').checked) {
        const r = await api('/api/repasse', { acao: 'avisar', lote: data.lote });
        email = r.enviado ? ` ${n} recebeu um e-mail.` : r.mensagem ? ` (O e-mail não saiu: ${r.mensagem})` : '';
      }
      avisar(data && data.criados
        ? `Pronto! ${data.criados === 1 ? 'O pedido foi' : `${data.criados} pedidos foram`} para ${n}.${email} Fica na sua lista até ${n} aceitar.`
        : 'Nada foi passado: esses clientes já estavam com essa pessoa ou esperando alguém aceitar.', !(data && data.criados));
      j.fechar(); avisarMudanca();
      import('./telas/agenda-dados.js').then(({ limparCache }) => limparCache());
      if (aoTerminar) aoTerminar();
    } catch (err) { avisar(explicarErro(err), true); btn.disabled = false; }
  });
}

// ---------- responder, desistir, entendi ----------
export async function aceitar(ids, aoTerminar) {
  const { data, error } = await sb.rpc('responder_repasse', { p_ids: ids, p_aceitar: true, p_resposta: null });
  if (error) { avisar(explicarErro(error), true); return; }
  avisar(data === 1 ? 'Pronto! O cliente agora está na sua carteira.' : `Pronto! ${data} oportunidades agora estão na sua carteira.`);
  avisarMudanca(); import('./telas/agenda-dados.js').then(({ limparCache }) => limparCache());
  if (aoTerminar) aoTerminar();
}
export function janelaNaoAceitar(nomeQuemPassou, ids, aoTerminar) {
  const j = janela('Não aceitar o cliente', `<form id="rn-f" class="grade" style="gap:12px" novalidate>
    <p class="peq">O cliente continua com ${esc(nomeQuemPassou || 'quem estava')}, que vê a sua resposta no Meu dia.</p>
    <div class="campo"><label for="rn-motivo">Por quê? (opcional, ajuda quem passou)</label><textarea id="rn-motivo" maxlength="1000" placeholder="Ex.: estou sem agenda até janeiro; é melhor a Vivi, que conhece o RH de lá"></textarea></div>
    <div class="linha"><button class="btn pri" type="submit">Não aceitar</button><button class="btn" type="button" data-fechar>Voltar</button></div></form>`, { largura: 520 });
  j.corpo.querySelector('#rn-f').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true;
    const { error } = await sb.rpc('responder_repasse', { p_ids: ids, p_aceitar: false, p_resposta: j.corpo.querySelector('#rn-motivo').value.trim() || null });
    if (error) { avisar(explicarErro(error), true); btn.disabled = false; return; }
    avisar('Resposta enviada. O cliente continua com quem estava.');
    j.fechar(); avisarMudanca(); import('./telas/agenda-dados.js').then(({ limparCache }) => limparCache());
    if (aoTerminar) aoTerminar();
  });
}
export async function desistir(ids, aoTerminar) {
  if (!window.confirm('Desistir de passar este cliente? Ele continua com você e sai da agenda da outra pessoa.')) return;
  const { error } = await sb.rpc('cancelar_repasse', { p_ids: ids });
  if (error) { avisar(explicarErro(error), true); return; }
  avisar('Pronto, o pedido foi desfeito.'); avisarMudanca(); import('./telas/agenda-dados.js').then(({ limparCache }) => limparCache());
  if (aoTerminar) aoTerminar();
}
export async function entendi(ids, aoTerminar) {
  const { error } = await sb.rpc('repasse_visto', { p_ids: ids });
  if (error) { avisar(explicarErro(error), true); return; }
  avisarMudanca(); if (aoTerminar) aoTerminar();
}

// ---------- bloco "Clientes passados" (Meu dia e Painel do consultor) ----------
// ops: as oportunidades carregadas (para o nome da empresa, etapa e próximo contato); nomeDe(id) = nome da pessoa
export function blocoRepasses({ repasses, eu, ops, nomeDe, compacto = false }) {
  const { paraMim, esperando, respostas } = separarRepasses(repasses, eu);
  if (!paraMim.length && !esperando.length && !respostas.length) return '';
  const op = (id) => ops.find((o) => o.id === id) || {};
  const nomeOp = (r) => { const o = op(r.oportunidade_id); return (o.empresa && o.empresa.nome) || o.titulo || 'Cliente'; };
  const linhaOp = (r) => {
    const o = op(r.oportunidade_id);
    return `<li><a href="#/vendas/oportunidade/${r.oportunidade_id}"><b>${esc(nomeOp(r))}</b></a> <span class="peq apagado">· ${esc(o.titulo || '')}${o.etapa ? ` · ${esc(ETAPA[o.etapa] || o.etapa)}` : ''}${o.proximo_contato_em ? ` · próximo contato ${esc(dataHoraBR(o.proximo_contato_em))}` : ''}</span></li>`;
  };
  const ids = (l) => l.map((r) => r.id).join(',');
  const quemPassou = (l) => primeiroNome(nomeDe(l[0].pedido_por)) || 'Alguém';
  const partes = [];
  if (paraMim.length) {
    const total = new Set(paraMim.flat().map((r) => r.empresa_id || r.oportunidade_id)).size;   // clientes (empresas), não oportunidades
    partes.push(`<div class="rp-grupo"><div class="linha"><h3 style="flex:1">🔁 ${total === 1 ? 'Um cliente foi passado para você' : `${total} clientes foram passados para você`}</h3>
        ${paraMim.length > 1 ? `<button class="btn peq pri" type="button" data-rp="aceitar" data-ids="${paraMim.flat().map((r) => r.id).join(',')}">✓ Aceitar todos</button>` : ''}</div>
      <p class="peq apagado">${total === 1 ? 'Já está na sua agenda e no seu Meu dia. Aceite para ele ficar na sua carteira (e sair da lista de quem passou).' : 'Já estão na sua agenda e no seu Meu dia. Aceite para ficarem na sua carteira (e saírem da lista de quem passou).'}</p>
      ${paraMim.map((l) => `<div class="rp-pedido"><div class="peq"><b>${esc(quemPassou(l))}</b> passou ${(() => { const ne = new Set(l.map((r) => r.empresa_id || r.oportunidade_id)).size; return ne > 1 ? `estes ${ne} clientes` : l.length > 1 ? `este cliente (${l.length} oportunidades)` : 'este cliente'; })()} para você · ${esc(haQuanto(l[0].criado_em))}${l[0].de_id && l[0].de_id !== l[0].pedido_por ? ` <span class="apagado">(estava com ${esc(primeiroNome(nomeDe(l[0].de_id)))})</span>` : ''}</div>
        ${l[0].recado ? `<p class="rp-recado">“${esc(l[0].recado)}”</p>` : ''}
        <ul class="rp-lista">${l.map(linhaOp).join('')}</ul>
        <div class="linha" style="gap:8px"><button class="btn peq pri" type="button" data-rp="aceitar" data-ids="${ids(l)}">✓ Aceitar na minha carteira</button>
          <button class="btn peq" type="button" data-rp="recusar" data-ids="${ids(l)}" data-quem="${esc(primeiroNome(nomeDe(l[0].de_id || l[0].pedido_por)))}">Não aceitar</button></div></div>`).join('')}</div>`);
  }
  if (respostas.length && !compacto) {
    partes.push(`<div class="rp-grupo">${respostas.map((l) => {
      const ok = l[0].situacao === 'aceito';
      const quem = primeiroNome(nomeDe(l[0].para_id));
      return `<div class="rp-resposta ${ok ? 'ok' : 'nao'}"><span>${ok ? '✓' : '✕'} <b>${esc(quem)}</b> ${ok ? 'aceitou' : 'não aceitou'} ${l.length === 1 ? esc(nomeOp(l[0])) : `${l.length} oportunidades (${esc([...new Set(l.map(nomeOp))].slice(0, 3).join(', '))})`}${ok ? ' na carteira.' : '. Continua com você.'}
        ${l[0].resposta ? `<span class="peq apagado"> “${esc(l[0].resposta)}”</span>` : ''}</span>
        <button class="btn peq" type="button" data-rp="entendi" data-ids="${ids(l)}">Entendi</button></div>`;
    }).join('')}</div>`);
  }
  if (esperando.length && !compacto) {
    partes.push(`<details class="rp-grupo"${paraMim.length ? '' : ' open'}><summary class="peq"><b>Esperando aceitar (${esperando.reduce((a, l) => a + l.length, 0)})</b> <span class="apagado">· continuam na sua lista até a pessoa aceitar</span></summary>
      ${esperando.map((l) => `<div class="rp-resposta"><span>Para <b>${esc(primeiroNome(nomeDe(l[0].para_id)))}</b> · ${l.map((r) => `<a href="#/vendas/oportunidade/${r.oportunidade_id}">${esc(nomeOp(r))}</a>`).join(', ')} <span class="peq apagado">· pedido ${esc(haQuanto(l[0].criado_em))}</span></span>
        <button class="btn peq" type="button" data-rp="desistir" data-ids="${ids(l)}">Desistir</button></div>`).join('')}</details>`);
  }
  return partes.length ? `<section class="cartao rp-bloco">${partes.join('')}</section>` : '';
}
// liga os botões do bloco (aceitar, não aceitar, desistir, entendi) dentro de raiz
export function ligarBlocoRepasses(raiz, aoMudar) {
  raiz.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rp]'); if (!b || !raiz.contains(b)) return;
    const ids = String(b.dataset.ids || '').split(',').filter(Boolean);
    if (!ids.length) return;
    if (b.dataset.rp === 'aceitar') { b.disabled = true; aceitar(ids, aoMudar); }
    if (b.dataset.rp === 'recusar') janelaNaoAceitar(b.dataset.quem, ids, aoMudar);
    if (b.dataset.rp === 'desistir') desistir(ids, aoMudar);
    if (b.dataset.rp === 'entendi') { b.disabled = true; entendi(ids, aoMudar); }
  });
}

// ---------- faixa na página da oportunidade ----------
export function faixaOportunidade(o, repasses, eu, nomeDe) {
  const r = repasses.find((x) => x.oportunidade_id === o.id && x.situacao === 'pendente');
  if (!r) return '';
  const para = primeiroNome(nomeDe(r.para_id)), quem = primeiroNome(nomeDe(r.pedido_por));
  if (r.para_id === eu) {
    return `<div class="aviso rp-faixa" style="margin-bottom:14px">🔁 <b>${esc(quem)}</b> passou este cliente para você ${esc(haQuanto(r.criado_em))}.${r.recado ? ` <i>“${esc(r.recado)}”</i>` : ''}
      <span class="linha" style="gap:8px;margin-top:8px"><button class="btn peq pri" type="button" data-rp="aceitar" data-ids="${r.id}">✓ Aceitar na minha carteira</button>
      <button class="btn peq" type="button" data-rp="recusar" data-ids="${r.id}" data-quem="${esc(primeiroNome(nomeDe(r.de_id || r.pedido_por)))}">Não aceitar</button></span></div>`;
  }
  const posso = r.pedido_por === eu || r.de_id === eu;
  return `<div class="aviso rp-faixa" style="margin-bottom:14px">🔁 Esperando <b>${esc(para)}</b> aceitar este cliente (pedido por ${esc(quem)} em ${esc(dataBR(r.criado_em))}). Até lá ele continua com ${esc(primeiroNome(nomeDe(r.de_id)) || 'quem está')} e aparece na agenda das duas pessoas.
    ${posso ? `<button class="btn peq" type="button" data-rp="desistir" data-ids="${r.id}" style="margin-left:6px">Desistir</button>` : ''}</div>`;
}
