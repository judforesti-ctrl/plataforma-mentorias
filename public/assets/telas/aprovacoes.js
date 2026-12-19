// Aprovações internas (script 97, pedido da Juliana, 17/12/2026): as diretoras sobem pedidos, marcam quem vota (sócias, Cintia,
// mentores) e a plataforma avisa cada pessoa (WhatsApp da plataforma ou e-mail, /api/aprovacao). Três tipos: votação (vale a
// UNANIMIDADE), para ciência (só avisa; cada uma marca que viu) e reunião (entra na pauta da reunião das sócias).
// Rotas: #/aprovacoes[/responder|andamento|pauta|decisoes] (abas), #/aprovacoes/nova, #/aprovacoes/<id>, #/aprovacoes/<id>/editar
// (ajustar e reenviar como nova versão). Quem vê: quem pediu, quem foi marcado e as sócias (RLS do script 97).
// As respostas e as mudanças de situação passam pelas funções do banco (responder_aprovacao, decidir_aprovacao, reenviar_aprovacao).
import { sb, esc, avisar, explicarErro, dataBR, dataHoraBR, avatar } from '../base.js';
import { janela, api, faltaScript } from './agenda-dados.js';
import { TIPOS_APROVACAO, RESPOSTAS, SITUACOES, AREAS, VERTENTES, contagem, resumoVotos, prazoPadrao, textoPrazo, prazoVencido,
  podeResponder, primeiroNome, juntar } from '../aprovacoes-regras.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ABAS = [['responder', 'Esperando você'], ['andamento', 'Em andamento'], ['pauta', 'Pauta da reunião'], ['decisoes', 'Livro de decisões']];
const FECHADAS = ['aprovada', 'nao_aprovada', 'retirada', 'informada'];
const est = { busca: '', situacao: '', area: '', ano: '' };
const avisarMenu = () => window.dispatchEvent(new Event('mentorei:aprovacoes'));
const falta = (ctx) => `<div class="aviso erro">${ctx.ehAdmin ? 'Para usar as Aprovações, falta rodar o script <b>97-aprovacoes.sql</b> no Supabase.' : 'As Aprovações ainda não foram ligadas. Avise a administração.'}</div>`;

const ehSocia = (ctx) => ctx.perfil.papel === 'admin' && !!ctx.perfil.tambem_mentor;
const souDono = (ctx, a) => ehSocia(ctx) || (ctx.perfil.papel === 'admin' && a.criado_por === ctx.perfil.id);
const minhaLinha = (ctx, a) => (a.pessoas || []).find((p) => p.perfil_id === ctx.perfil.id) || null;
const esperandoMim = (ctx, a) => { const m = minhaLinha(ctx, a); return !!m && !m.resposta && podeResponder(a); };
const emAndamento = (a) => a.situacao === 'aberta' || a.situacao === 'em_reuniao' || (a.situacao === 'informada' && contagem(a.pessoas).faltam.length > 0);

async function carregar() {
  const [a, p] = await Promise.all([
    sb.from('aprovacoes').select('*').order('criado_em', { ascending: false }).limit(1000),
    sb.from('aprovacao_pessoas').select('*'),
  ]);
  if (a.error) return { falta: faltaScript(a.error), erro: a.error, lista: [] };
  const por = new Map();
  for (const x of p.data || []) { if (!por.has(x.aprovacao_id)) por.set(x.aprovacao_id, []); por.get(x.aprovacao_id).push(x); }
  const lista = (a.data || []).map((x) => ({ ...x, pessoas: (por.get(x.id) || []).sort((m, n) => String(m.nome).localeCompare(String(n.nome), 'pt-BR')) }));
  return { lista };
}
// equipe que pode ser marcada (o servidor lê os perfis: o mentor não enxerga todos)
async function lerEquipe(ctx) {
  const eq = await api('/api/reuniao', { acao: 'equipe' });
  const lista = (eq.ok && eq.equipe) || [{ id: ctx.perfil.id, nome: ctx.perfil.nome, papel: ctx.perfil.papel, socia: ehSocia(ctx), foto_url: ctx.perfil.foto_url }];
  return lista.map((p) => ({ ...p, grupo: p.socia ? 'socias' : p.papel === 'admin' ? 'coordenacao' : 'mentores' }));
}

// ---------- entrada ----------
export async function render(ctx, el, params) {
  const p0 = params[0] || '';
  if (p0 === 'nova') return formulario(ctx, el, null);
  if (UUID.test(p0)) return params[1] === 'editar' ? formularioDoPedido(ctx, el, p0) : detalhe(ctx, el, p0);
  return lista(ctx, el, ABAS.some(([k]) => k === p0) ? p0 : null);
}

// ---------- lista com abas ----------
async function lista(ctx, el, abaPedida) {
  el.innerHTML = `
    <div class="cab"><div><h1>Aprovações</h1><p class="sub">Pedidos que precisam do ok da equipe. Na votação, só é aprovado quando todas as pessoas marcadas concordam.</p></div>
      <div class="acoes">${ctx.ehAdmin ? '<a class="btn pri" href="#/aprovacoes/nova">+ Novo pedido</a>' : ''}</div></div>
    <div id="apv-corpo"><p class="carregando">Carregando…</p></div>`;
  const corpo = el.querySelector('#apv-corpo');
  const { lista: todos, falta: semScript, erro } = await carregar();
  if (semScript || erro) { corpo.innerHTML = semScript ? falta(ctx) : `<div class="aviso erro">${esc(explicarErro(erro))}</div>`; return; }
  const meus = todos.filter((a) => esperandoMim(ctx, a));
  let aba = abaPedida || (meus.length ? 'responder' : 'andamento');
  const conf = ctx.ehAdmin ? await sb.from('configuracoes').select('valor').eq('chave', 'aprovacoes').maybeSingle() : { data: null };
  const proxima = conf.data && conf.data.valor ? conf.data.valor.proxima_reuniao : null;

  const contar = { responder: meus.length, andamento: todos.filter(emAndamento).length, pauta: todos.filter((a) => a.situacao === 'em_reuniao').length, decisoes: 0 };
  const desenhar = () => {
    corpo.innerHTML = `
      <div class="ag-vistas apv-abas" role="group" aria-label="Partes das aprovações">${ABAS.map(([k, n]) => `<button type="button" data-aba="${k}" class="${k === aba ? 'atual' : ''}">${n}${contar[k] ? ` <span class="apv-n">${contar[k]}</span>` : ''}</button>`).join('')}</div>
      <div id="apv-aba"></div>
      <div id="apv-avisos"></div>`;
    corpo.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => { aba = b.dataset.aba; history.replaceState(null, '', `#/aprovacoes/${aba}`); desenhar(); }));
    const alvo = corpo.querySelector('#apv-aba');
    if (aba === 'responder') alvo.innerHTML = meus.length ? `<div class="lista">${meus.map((a) => linha(ctx, a)).join('')}</div>` : '<div class="vazio">Nenhum pedido esperando a sua resposta. 🎉</div>';
    if (aba === 'andamento') {
      const l = todos.filter(emAndamento);
      alvo.innerHTML = l.length ? `<div class="lista">${l.map((a) => linha(ctx, a)).join('')}</div>` : `<div class="vazio">Nenhum pedido em andamento.${ctx.ehAdmin ? ' Clique em <b>+ Novo pedido</b> para subir o primeiro.' : ''}</div>`;
    }
    if (aba === 'pauta') desenharPauta(ctx, alvo, todos.filter((a) => a.situacao === 'em_reuniao'), proxima);
    if (aba === 'decisoes') desenharLivro(ctx, alvo, todos.filter((a) => FECHADAS.includes(a.situacao)));
    cartaoAvisos(ctx, corpo.querySelector('#apv-avisos'));
  };
  desenhar();
}

function linha(ctx, a) {
  const t = TIPOS_APROVACAO[a.tipo] || TIPOS_APROVACAO.votacao;
  const sit = SITUACOES[a.situacao] || SITUACOES.aberta;
  const minha = minhaLinha(ctx, a);
  const vencido = a.situacao === 'aberta' && prazoVencido(a);
  const info = [`${primeiroNome(a.criado_por_nome) || 'Equipe'} pediu em ${dataBR(a.criado_em)}`, a.area,
    a.situacao === 'aberta' && a.prazo ? `responder até ${textoPrazo(a.prazo)}` : '', resumoVotos(a, a.pessoas), a.versao > 1 ? `versão ${a.versao}` : ''].filter(Boolean).join(' · ');
  const selo = esperandoMim(ctx, a) ? `<span class="selo ${vencido ? 'erro' : 'alerta'}">${vencido ? 'Travado esperando você' : a.tipo === 'ciencia' ? 'Marque que viu' : 'Sua resposta'}</span>`
    : vencido ? '<span class="selo erro">Passou do prazo</span>'
    : `<span class="selo ${sit.cls}">${esc(sit.nome)}${minha && minha.resposta && a.situacao === 'aberta' ? ` · você: ${esc(RESPOSTAS[minha.resposta].nome.toLowerCase())}` : ''}</span>`;
  return `<a class="item apv-item" href="#/aprovacoes/${a.id}"><span class="apv-icone" title="${esc(t.nome)}" aria-hidden="true">${t.icone}</span>
    <span style="min-width:0"><span class="nome">${esc(a.titulo)}</span><span class="info">${esc(t.nome)} · ${esc(info)}</span></span>${selo}</a>`;
}

function desenharPauta(ctx, alvo, itens, proxima) {
  alvo.innerHTML = `
    <div class="cartao"><div class="linha" style="justify-content:space-between">
      <div><h3>Próxima reunião das sócias</h3><p class="peq apagado" style="margin-top:4px">Os pedidos que vão para a reunião entram aqui sozinhos. Na reunião, abram esta aba e registrem a decisão de cada um.</p></div>
      ${ctx.ehAdmin ? `<label class="campo" style="min-width:200px"><span class="rotulo">Data da próxima reunião</span><input type="date" id="apv-proxima" value="${esc(proxima || '')}"><small>${proxima ? '' : 'Sem data: a reunião fixa está pausada.'}</small></label>` : ''}</div></div>
    <div class="mt">${itens.length ? `<div class="lista">${itens.map((a) => linha(ctx, a)).join('')}</div>` : '<div class="vazio">Nenhum assunto na pauta.</div>'}</div>`;
  alvo.querySelector('#apv-proxima')?.addEventListener('change', async (ev) => {
    const valor = { proxima_reuniao: ev.target.value || null };
    const { error } = await sb.from('configuracoes').upsert({ chave: 'aprovacoes', valor, atualizado_em: new Date().toISOString() });
    if (error) avisar(explicarErro(error), true); else avisar(ev.target.value ? `Próxima reunião: ${dataBR(ev.target.value)}.` : 'Reunião sem data (pausada).');
  });
}

function desenharLivro(ctx, alvo, itens) {
  const anos = [...new Set(itens.map((a) => String(a.decidido_em || a.criado_em).slice(0, 4)))].sort().reverse();
  alvo.innerHTML = `
    <div class="linha" style="margin-bottom:12px">
      <input type="search" id="lv-busca" placeholder="Procurar no título, na decisão ou em quem pediu" value="${esc(est.busca)}" style="flex:1;min-width:220px">
      <select id="lv-sit" style="width:auto" aria-label="Situação"><option value="">Todas as situações</option>${['aprovada', 'nao_aprovada', 'informada', 'retirada'].map((k) => `<option value="${k}"${est.situacao === k ? ' selected' : ''}>${SITUACOES[k].nome}</option>`).join('')}</select>
      <select id="lv-area" style="width:auto" aria-label="Área"><option value="">Todas as áreas</option>${AREAS.map((x) => `<option${est.area === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>
      ${anos.length > 1 ? `<select id="lv-ano" style="width:auto" aria-label="Ano"><option value="">Todos os anos</option>${anos.map((x) => `<option${est.ano === x ? ' selected' : ''}>${x}</option>`).join('')}</select>` : ''}
    </div><div id="lv-lista"></div>`;
  const desenharItens = () => {
    const t = est.busca.trim().toLowerCase();
    const l = itens.filter((a) => (!est.situacao || a.situacao === est.situacao) && (!est.area || a.area === est.area)
      && (!est.ano || String(a.decidido_em || a.criado_em).startsWith(est.ano))
      && (!t || `${a.titulo} ${a.decisao || ''} ${a.criado_por_nome || ''} ${a.descricao || ''}`.toLowerCase().includes(t)))
      .sort((x, y) => String(y.decidido_em || y.criado_em).localeCompare(String(x.decidido_em || x.criado_em)));
    alvo.querySelector('#lv-lista').innerHTML = l.length ? `<div class="lista">${l.map((a) => {
      const sit = SITUACOES[a.situacao];
      const quando = a.decidido_em || a.criado_em;
      const info = [dataBR(quando), `pedido de ${primeiroNome(a.criado_por_nome) || 'equipe'}`, a.area, a.vertente, a.atividade_id ? 'virou tarefa no checklist' : ''].filter(Boolean).join(' · ');
      return `<a class="item apv-item" href="#/aprovacoes/${a.id}"><span class="apv-icone" aria-hidden="true">${(TIPOS_APROVACAO[a.tipo] || {}).icone || '🗳'}</span>
        <span style="min-width:0"><span class="nome">${esc(a.titulo)}</span><span class="info">${esc(info)}</span>${a.decisao ? `<span class="info apv-corta">${esc(a.decisao)}</span>` : ''}</span>
        <span class="selo ${sit.cls}">${esc(sit.nome)}</span></a>`;
    }).join('')}</div><p class="peq apagado mt">${l.length} de ${itens.length} ${itens.length === 1 ? 'pedido' : 'pedidos'}.</p>` : '<div class="vazio">Nada no livro de decisões com esses filtros.</div>';
  };
  alvo.querySelector('#lv-busca').addEventListener('input', (ev) => { est.busca = ev.target.value; desenharItens(); });
  alvo.querySelector('#lv-sit').addEventListener('input', (ev) => { est.situacao = ev.target.value; desenharItens(); });
  alvo.querySelector('#lv-area').addEventListener('input', (ev) => { est.area = ev.target.value; desenharItens(); });
  alvo.querySelector('#lv-ano')?.addEventListener('input', (ev) => { est.ano = ev.target.value; desenharItens(); });
  desenharItens();
}

// Por onde chegam os avisos: o WhatsApp da plataforma só manda para quem autorizou aqui (a Meta exige a autorização).
async function cartaoAvisos(ctx, alvo) {
  if (!alvo) return;
  const sit = await api('/api/aprovacao', { acao: 'situacao' });
  if (!alvo.isConnected) return;
  const aut = ctx.perfil.autorizacoes || {};
  const quer = !!aut.avisos_whatsapp;
  const num = ctx.perfil.whatsapp || '';
  alvo.innerHTML = `<div class="cartao mt2"><h3>Por onde chegam os seus avisos</h3>
    <p class="peq apagado">${sit.whatsapp
      ? (quer && num ? `Os avisos de aprovação chegam no seu WhatsApp (${esc(num)}), pelo número da plataforma.` : 'O WhatsApp da plataforma está ligado. Marque abaixo para receber os avisos por lá; sem isso, eles chegam por e-mail.')
      : `Por enquanto os avisos chegam por e-mail${ctx.perfil.email ? ` (${esc(ctx.perfil.email)})` : ''}. Quando o WhatsApp da plataforma for ligado, passam a chegar no seu WhatsApp, se você marcar abaixo.`}</p>
    <label class="check mt"><input type="checkbox" id="apv-whats"${quer ? ' checked' : ''}${num ? '' : ' disabled'}><span>Quero receber os avisos de aprovação no meu WhatsApp${num ? `: ${esc(num)}` : ''}.${num ? '' : ' <span class="apagado">Coloque o seu WhatsApp em <a href="#/perfil">Meu perfil</a> primeiro.</span>'}</span></label>
    ${sit.whatsapp && quer && num && ctx.ehAdmin ? '<button class="btn peq mt" type="button" id="apv-teste">Mandar uma mensagem de teste para mim</button>' : ''}</div>`;
  alvo.querySelector('#apv-whats').addEventListener('change', async (ev) => {
    const novo = { ...(ctx.perfil.autorizacoes || {}), avisos_whatsapp: ev.target.checked, avisos_whatsapp_em: new Date().toISOString() };
    const { error } = await sb.from('perfis').update({ autorizacoes: novo }).eq('id', ctx.perfil.id);
    if (error) { avisar(explicarErro(error), true); ev.target.checked = !ev.target.checked; return; }
    ctx.perfil.autorizacoes = novo;
    avisar(ev.target.checked ? 'Pronto: os avisos de aprovação vão para o seu WhatsApp quando ele estiver ligado.' : 'Pronto: os avisos de aprovação vão só por e-mail.');
    cartaoAvisos(ctx, alvo);
  });
  alvo.querySelector('#apv-teste')?.addEventListener('click', async (ev) => {
    ev.currentTarget.disabled = true;
    const r = await api('/api/aprovacao', { acao: 'testar' });
    avisar(r.mensagem || (r.ok ? 'Enviada.' : 'Não deu certo.'), !r.ok);
  });
}

// ---------- um pedido ----------
async function lerUm(id) {
  const [a, p] = await Promise.all([sb.from('aprovacoes').select('*').eq('id', id).maybeSingle(), sb.from('aprovacao_pessoas').select('*').eq('aprovacao_id', id)]);
  if (a.error) return { erro: a.error, falta: faltaScript(a.error) };
  if (!a.data) return { nada: true };
  return { a: { ...a.data, pessoas: (p.data || []).sort((m, n) => String(m.nome).localeCompare(String(n.nome), 'pt-BR')) } };
}

async function detalhe(ctx, el, id) {
  el.innerHTML = '<p class="carregando">Carregando…</p>';
  const r = await lerUm(id);
  if (r.falta) { el.innerHTML = falta(ctx); return; }
  if (r.erro || r.nada) { el.innerHTML = `<div class="cab"><div><h1>Pedido não encontrado</h1><p class="sub">${r.erro ? esc(explicarErro(r.erro)) : 'Ele pode ter sido apagado, ou você não foi marcada(o) nele.'}</p></div></div><a class="btn" href="#/aprovacoes">Voltar para as aprovações</a>`; return; }
  const a = r.a;
  const t = TIPOS_APROVACAO[a.tipo] || TIPOS_APROVACAO.votacao;
  const sit = SITUACOES[a.situacao] || SITUACOES.aberta;
  const dono = souDono(ctx, a);
  const minha = minhaLinha(ctx, a);
  const c = contagem(a.pessoas);
  const vencido = a.situacao === 'aberta' && prazoVencido(a);
  const recarregar = () => { avisarMenu(); detalhe(ctx, el, id); };

  const anexos = Array.isArray(a.anexos) ? a.anexos : [];
  const pessoasHtml = a.pessoas.map((p) => {
    const rsp = p.resposta ? RESPOSTAS[p.resposta] : null;
    const semResposta = a.tipo === 'reuniao' ? '' : a.situacao === 'aberta' || a.situacao === 'informada'
      ? `<span class="selo ${vencido ? 'erro' : 'neutro'}">${a.tipo === 'ciencia' ? 'Ainda não viu' : vencido ? 'Travado: falta responder' : 'Ainda não respondeu'}</span>`
      : '<span class="selo neutro">Não chegou a responder</span>';
    return `<div class="apv-pessoa">${avatar({ nome: p.nome })}<div style="min-width:0;flex:1">
      <div class="linha" style="gap:8px"><b>${esc(p.nome)}</b>${rsp ? `<span class="selo ${rsp.cls}">${esc(rsp.nome)}</span>` : semResposta}
        ${p.respondido_em ? `<span class="peq apagado">${dataHoraBR(p.respondido_em)}</span>` : ''}</div>
      ${p.comentario ? `<p class="apv-texto mt" style="margin-top:6px">${esc(p.comentario)}</p>` : ''}
      ${!p.resposta && (a.situacao === 'aberta' || a.situacao === 'informada' || a.tipo === 'reuniao') && (p.avisado_em || p.travado_em || p.cobrado_em) ? `<p class="peq apagado" style="margin-top:4px">${[p.avisado_em ? `avisada(o) ${p.avisado_por === 'whatsapp' ? 'pelo WhatsApp' : p.avisado_por === 'email' ? 'por e-mail' : 'na plataforma'} em ${dataHoraBR(p.avisado_em)}` : '', p.lembrete_em ? `lembrete em ${dataHoraBR(p.lembrete_em)}` : '', p.travado_em ? `aviso de travado em ${dataHoraBR(p.travado_em)}` : '', p.cobrado_em ? `cobrada(o) em ${dataHoraBR(p.cobrado_em)}` : ''].filter(Boolean).join(' · ')}</p>` : ''}
    </div></div>`;
  }).join('');

  el.innerHTML = `
    <div class="cab"><div><p class="peq"><a href="#/aprovacoes">‹ Aprovações</a></p><h1>${esc(a.titulo)}</h1>
      <p class="sub"><span class="selo neutro">${t.icone} ${esc(t.nome)}</span> <span class="selo ${vencido ? 'erro' : sit.cls}">${vencido ? 'Passou do prazo' : esc(sit.nome)}</span>${a.versao > 1 ? ` <span class="selo neutro">versão ${a.versao}</span>` : ''}</p></div></div>
    <div class="grade g2 apv-colunas">
      <div>
        <div class="cartao"><h3>O pedido</h3>
          <p class="peq apagado">${esc(a.criado_por_nome || 'Equipe')} pediu em ${dataHoraBR(a.criado_em)}${a.area ? ` · ${esc(a.area)}` : ''}${a.vertente ? ` · planejamento 2027: ${esc(a.vertente)}` : ''}</p>
          ${a.descricao ? `<p class="apv-texto mt">${esc(a.descricao)}</p>` : ''}
          ${a.custo ? `<p class="mt"><b>Quanto custa:</b> ${esc(a.custo)}</p>` : ''}
          ${a.se_nao ? `<p class="mt"><b>Se não aprovar:</b> ${esc(a.se_nao)}</p>` : ''}
          ${anexos.length ? `<div class="mt"><span class="rotulo">Anexos</span><div class="lista mt" style="margin-top:6px">${anexos.map((x, i) => `<button type="button" class="btn peq apv-anexo" data-anexo="${i}">${x.tipo === 'link' ? '🔗' : '📎'} ${esc(x.nome || x.url || 'arquivo')}</button>`).join('')}</div></div>` : ''}
          ${a.tipo === 'votacao' && a.prazo ? `<p class="mt ${vencido ? 'apv-vencido' : ''}"><b>Responder até:</b> ${esc(textoPrazo(a.prazo))}${vencido ? ' (passou)' : ''}</p>` : ''}
        </div>
        ${a.decisao || ['aprovada', 'nao_aprovada', 'retirada'].includes(a.situacao) ? `<div class="cartao ${a.situacao === 'aprovada' ? 'apv-ok' : ''}"><h3>${a.situacao === 'retirada' ? 'Pedido retirado' : 'Decisão'}</h3>
          <p class="peq apagado">${a.decidido_em ? dataHoraBR(a.decidido_em) : ''}${a.decidido_por_nome ? ` · registrada por ${esc(a.decidido_por_nome)}` : a.situacao !== 'retirada' ? ' · pelas respostas' : ''}</p>
          <p class="mt"><b>${esc(SITUACOES[a.situacao].nome)}</b>${!a.decidido_por && a.situacao === 'aprovada' ? `: todas as ${c.total} pessoas concordaram${c.ressalva ? `, com ${c.ressalva} ${c.ressalva === 1 ? 'ressalva' : 'ressalvas'}` : ''}.` : ''}${!a.decidido_por && a.situacao === 'nao_aprovada' ? `: ${esc(juntar(a.pessoas.filter((p) => p.resposta === 'discordo').map((p) => primeiroNome(p.nome))))} discordou.` : ''}</p>
          ${a.decisao ? `<p class="apv-texto mt">${esc(a.decisao)}</p>` : ''}
          ${a.atividade_id ? `<p class="mt"><a class="btn peq" href="#/checklist/${a.atividade_id}">Ver a tarefa no checklist</a></p>` : ''}</div>` : ''}
        ${a.situacao === 'em_reuniao' ? `<div class="cartao"><h3>🤝 Vai para a reunião</h3>
          <p class="mt">${a.tipo === 'reuniao' ? `${esc(primeiroNome(a.criado_por_nome))} subiu este assunto para conversar na reunião das sócias.` : `${esc(primeiroNome(a.reuniao_pedida_por_nome) || 'Alguém')} pediu reunião${a.reuniao_pedida_em ? ` em ${dataHoraBR(a.reuniao_pedida_em)}` : ''}.`}</p>
          ${a.reuniao_motivo ? `<p class="apv-texto mt"><b>Por quê:</b> ${esc(a.reuniao_motivo)}</p>` : ''}
          ${a.reuniao_quando ? `<p class="mt"><b>Reunião marcada:</b> ${dataHoraBR(a.reuniao_quando)}</p>` : '<p class="peq apagado mt">Entra na pauta da próxima reunião fixa das sócias (aba Pauta da reunião). Se for urgente, marque uma reunião agora.</p>'}
          ${dono ? `<div class="linha mt"><button class="btn pri" type="button" data-acao="decidir">Registrar a decisão</button><button class="btn" type="button" data-acao="marcar">${a.reuniao_quando ? 'Marcar outra reunião' : 'Marcar reunião agora'}</button></div>` : ''}</div>` : ''}
        <div id="apv-responder"></div>
      </div>
      <div>
        <div class="cartao"><h3>${a.tipo === 'ciencia' ? 'Quem viu' : a.tipo === 'reuniao' ? 'Quem participa' : 'Respostas'} ${a.tipo === 'reuniao' ? '' : `<span class="peq apagado">${esc(resumoVotos(a, a.pessoas))}</span>`}</h3>
          ${a.tipo === 'votacao' && a.situacao === 'aberta' ? `<p class="peq apagado">Aprovado quando ${c.total === 1 ? 'a pessoa marcada concordar' : `as ${c.total} pessoas marcadas concordarem`}. "Concordo com ressalvas" conta como sim, com o recado para quem pediu.</p>` : ''}
          <div class="mt">${pessoasHtml || '<p class="apagado">Ninguém marcado.</p>'}</div>
          ${dono && a.situacao === 'aberta' && c.faltam.length ? '<button class="btn mt" type="button" data-acao="cobrar">Cobrar quem falta</button>' : ''}</div>
        ${dono ? `<div class="cartao"><h3>O que você pode fazer</h3><div class="grade mt" style="gap:8px">
          ${a.situacao === 'aberta' ? '<button class="btn" type="button" data-acao="incluir">+ Incluir pessoa</button>' : ''}
          ${['aberta', 'nao_aprovada', 'em_reuniao'].includes(a.situacao) || a.situacao === 'informada' ? `<a class="btn" href="#/aprovacoes/${a.id}/editar">${a.situacao === 'informada' ? 'Corrigir e avisar de novo' : a.situacao === 'em_reuniao' ? 'Voltar para votação com ajustes' : 'Ajustar e reenviar (nova versão)'}</a>` : ''}
          ${['aberta', 'nao_aprovada'].includes(a.situacao) && a.tipo === 'votacao' ? '<button class="btn" type="button" data-acao="reuniao">Levar para a reunião</button>' : ''}
          ${a.situacao === 'aprovada' && !a.atividade_id ? '<button class="btn pri" type="button" data-acao="tarefa">Criar tarefa no checklist</button>' : ''}
          ${['aberta', 'em_reuniao', 'informada', 'nao_aprovada'].includes(a.situacao) ? '<button class="btn perigo" type="button" data-acao="retirar">Retirar o pedido</button>' : ''}
          ${a.situacao === 'retirada' || (a.versao === 1 && !c.responderam && !['aprovada', 'nao_aprovada'].includes(a.situacao)) ? '<button class="btn perigo" type="button" data-acao="apagar">Apagar o pedido</button>' : ''}
          </div></div>` : ''}
        ${Array.isArray(a.historico) && a.historico.length ? `<div class="cartao"><h3>Versões anteriores</h3>${a.historico.slice().reverse().map((v) => `<details class="mt"><summary><b>Versão ${v.versao}</b> · ${dataHoraBR(v.em)}${v.situacao && SITUACOES[v.situacao] ? ` · ${esc(SITUACOES[v.situacao].nome)}` : ''}</summary>
          ${v.mudancas ? `<p class="mt"><b>O que mudou depois dela:</b> ${esc(v.mudancas)}</p>` : ''}
          ${(v.respostas || []).map((x) => `<p class="peq mt" style="margin-top:6px"><b>${esc(x.nome)}</b>: ${x.resposta ? esc(RESPOSTAS[x.resposta] ? RESPOSTAS[x.resposta].nome : x.resposta) : 'não respondeu'}${x.comentario ? ` · "${esc(x.comentario)}"` : ''}</p>`).join('')}</details>`).join('')}</div>` : ''}
      </div>
    </div>`;

  // minha resposta
  if (minha && podeResponder(a)) cartaoResponder(ctx, el.querySelector('#apv-responder'), a, minha, recarregar);

  // anexos: link temporário para os arquivos (pasta privada)
  el.querySelectorAll('[data-anexo]').forEach((b) => b.addEventListener('click', async () => {
    const x = anexos[Number(b.dataset.anexo)];
    if (!x) return;
    if (x.tipo === 'link') { window.open(x.url, '_blank', 'noopener'); return; }
    const { data, error } = await sb.storage.from('aprovacoes').createSignedUrl(x.caminho, 600);
    if (error || !data) { avisar(explicarErro(error || 'Não consegui abrir o arquivo.'), true); return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  }));

  el.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', () => acao(ctx, a, b.dataset.acao, recarregar, b)));
}

function cartaoResponder(ctx, alvo, a, minha, recarregar) {
  if (a.tipo === 'ciencia') {
    alvo.innerHTML = `<div class="cartao apv-destaque"><h3>Para você saber</h3><p class="mt">Não é preciso votar. Leia o pedido e marque que viu.</p>
      <button class="btn pri mt" type="button" id="apv-vi">👁 Marcar que vi</button></div>`;
    alvo.querySelector('#apv-vi').addEventListener('click', async (ev) => {
      ev.currentTarget.disabled = true;
      const { error } = await sb.rpc('responder_aprovacao', { p_id: a.id, p_resposta: 'vi', p_comentario: null });
      if (error) { avisar(explicarErro(error), true); ev.currentTarget.disabled = false; return; }
      avisar('Pronto: marcado que você viu.');
      recarregar();
    });
    return;
  }
  const atual = minha.resposta && minha.resposta !== 'vi' ? minha.resposta : '';
  const rotulo = { concordo: 'Quer deixar um comentário? (opcional)', ressalva: 'Qual é a sua ressalva? *', discordo: 'Por que você discorda? *', reuniao: 'Por que precisa de reunião? (opcional)' };
  alvo.innerHTML = `<div class="cartao apv-destaque"><h3>${atual ? 'Sua resposta' : 'Qual é a sua resposta?'}</h3>
    ${atual ? `<p class="peq apagado">Você respondeu "${esc(RESPOSTAS[atual].nome)}" em ${dataHoraBR(minha.respondido_em)}. Dá para mudar enquanto o pedido estiver aberto.</p>` : ''}
    <div class="apv-respostas mt" role="group" aria-label="Sua resposta">${['concordo', 'ressalva', 'discordo', 'reuniao'].map((k) => `<button type="button" class="apv-resp ${RESPOSTAS[k].cls}" data-resp="${k}" aria-pressed="${k === atual}">${RESPOSTAS[k].icone} ${RESPOSTAS[k].nome}</button>`).join('')}</div>
    <div class="campo mt" id="apv-com-caixa"${atual ? '' : ' hidden'}><label for="apv-com" id="apv-com-rot">${rotulo[atual || 'concordo']}</label><textarea id="apv-com" maxlength="2000" rows="3">${esc(minha.comentario || '')}</textarea></div>
    <button class="btn pri mt" type="button" id="apv-enviar"${atual ? '' : ' hidden'}>Enviar a minha resposta</button></div>`;
  let escolha = atual;
  alvo.querySelectorAll('[data-resp]').forEach((b) => b.addEventListener('click', () => {
    escolha = b.dataset.resp;
    alvo.querySelectorAll('[data-resp]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    alvo.querySelector('#apv-com-caixa').hidden = false;
    alvo.querySelector('#apv-enviar').hidden = false;
    alvo.querySelector('#apv-com-rot').textContent = rotulo[escolha];
    if (escolha === 'ressalva' || escolha === 'discordo') alvo.querySelector('#apv-com').focus();
  }));
  alvo.querySelector('#apv-enviar').addEventListener('click', async (ev) => {
    const com = alvo.querySelector('#apv-com').value.trim();
    if (!escolha) { avisar('Escolha uma das respostas.', true); return; }
    if ((escolha === 'ressalva' || escolha === 'discordo') && !com) { avisar('Escreva a sua ressalva ou o motivo de discordar: quem pediu precisa saber o que ajustar.', true); alvo.querySelector('#apv-com').focus(); return; }
    if (escolha === 'reuniao' && !confirm('Pedir reunião tira o pedido da votação: ele vai para a pauta da reunião das sócias. Continuar?')) return;
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Enviando…';
    const { data, error } = await sb.rpc('responder_aprovacao', { p_id: a.id, p_resposta: escolha, p_comentario: com || null });
    if (error) { avisar(explicarErro(error), true); b.disabled = false; b.textContent = 'Enviar a minha resposta'; return; }
    const av = await api('/api/aprovacao', { acao: 'avisar', id: a.id });
    const sit = data && data.situacao;
    const fim = sit === 'aprovada' ? ' Com a sua resposta, o pedido foi aprovado por todas as pessoas.' : sit === 'nao_aprovada' ? ' Todas responderam e o pedido não foi aprovado.' : sit === 'em_reuniao' ? ' O pedido foi para a pauta da reunião.' : '';
    avisar(`Resposta enviada.${fim}${textoAvisos(av)}`);
    recarregar();
  });
}

const CANAL = { whatsapp: 'WhatsApp', email: 'e-mail' };
function textoAvisos(r) {
  const l = (r && r.saiu) || [];
  if (!l.length) return '';
  return ` Avisos: ${l.map((x) => `${primeiroNome(x.nome)}${x.canal ? ` (${CANAL[x.canal] || x.canal})` : ''}`).join(', ')}.`;
}

async function acao(ctx, a, qual, recarregar, botao) {
  if (qual === 'cobrar') {
    botao.disabled = true;
    const r = await api('/api/aprovacao', { acao: 'cobrar', id: a.id });
    if (!r.ok) { avisar(r.mensagem || 'Não deu certo agora.', true); botao.disabled = false; return; }
    const foi = (r.saiu || []).map((x) => `${primeiroNome(x.nome)}${x.canal ? ` (${CANAL[x.canal]})` : ' (sem WhatsApp nem e-mail: só na plataforma)'}`);
    avisar(`${foi.length ? `Cobrança enviada: ${foi.join(', ')}.` : 'Ninguém para cobrar agora.'}${(r.esperar || []).length ? ` ${juntar(r.esperar.map(primeiroNome))} já ${r.esperar.length > 1 ? 'foram cobradas' : 'foi cobrada(o)'} há menos de 12 horas.` : ''}`);
    recarregar();
    return;
  }
  if (qual === 'reuniao' || qual === 'retirar') {
    const reun = qual === 'reuniao';
    const j = janela(reun ? 'Levar para a reunião' : 'Retirar o pedido', `
      <p>${reun ? 'A votação para e o assunto entra na pauta da reunião das sócias. Todas as pessoas marcadas recebem o aviso.' : 'O pedido sai da votação e vai para o livro de decisões como "Retirado". Todas as pessoas marcadas recebem o aviso.'}</p>
      <div class="campo mt"><label for="j-txt">${reun ? 'Por que levar para a reunião? (opcional)' : 'Motivo (opcional)'}</label><textarea id="j-txt" rows="3" maxlength="2000"></textarea></div>
      <div class="linha mt"><button class="btn ${reun ? 'pri' : 'perigo'}" type="button" id="j-ok">${reun ? 'Levar para a reunião' : 'Retirar o pedido'}</button><button class="btn" type="button" data-fechar>Desistir</button></div>`, { largura: 520 });
    j.corpo.querySelector('#j-ok').addEventListener('click', async (ev) => {
      ev.currentTarget.disabled = true;
      const { error } = await sb.rpc('decidir_aprovacao', { p_id: a.id, p_situacao: reun ? 'em_reuniao' : 'retirada', p_decisao: j.corpo.querySelector('#j-txt').value.trim() || null });
      if (error) { avisar(explicarErro(error), true); ev.currentTarget.disabled = false; return; }
      const av = await api('/api/aprovacao', { acao: 'avisar', id: a.id });
      avisar(`${reun ? 'Pronto: o pedido foi para a pauta da reunião.' : 'Pedido retirado.'}${textoAvisos(av)}`);
      j.fechar(); recarregar();
    });
    return;
  }
  if (qual === 'decidir') return janelaDecisao(ctx, a, recarregar);
  if (qual === 'marcar') return marcarReuniao(ctx, a, recarregar);
  if (qual === 'tarefa') return janelaTarefa(ctx, a, recarregar);
  if (qual === 'incluir') return janelaIncluir(ctx, a, recarregar);
  if (qual === 'apagar') {
    if (!confirm(`Apagar o pedido "${a.titulo}"? Ele some da plataforma, com as respostas e os anexos. Não dá para desfazer.`)) return;
    const arquivos = (a.anexos || []).filter((x) => x.tipo === 'arquivo' && x.caminho).map((x) => x.caminho);
    if (arquivos.length) await sb.storage.from('aprovacoes').remove(arquivos);
    const { error } = await sb.from('aprovacoes').delete().eq('id', a.id);
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Pedido apagado.'); avisarMenu();
    location.hash = '#/aprovacoes';
  }
}

function janelaDecisao(ctx, a, recarregar) {
  const j = janela('Registrar a decisão da reunião', `
    <p class="peq apagado">O que for registrado aqui vai para o livro de decisões, e todas as pessoas marcadas recebem o aviso.</p>
    <div class="grade mt" style="gap:8px">
      <label class="check"><input type="radio" name="j-dec" value="aprovada" checked><span><b>Aprovado</b></span></label>
      <label class="check"><input type="radio" name="j-dec" value="nao_aprovada"><span><b>Não aprovado</b></span></label>
      <label class="check"><input type="radio" name="j-dec" value="votar"><span><b>Voltar para votação</b><br><span class="peq apagado">Cada pessoa marcada responde de novo, com prazo de 2 dias úteis. Para mudar o texto antes, use "Voltar para votação com ajustes".</span></span></label>
    </div>
    <div class="campo mt"><label for="j-txt" id="j-rot">O que ficou decidido? *</label><textarea id="j-txt" rows="4" maxlength="4000" placeholder="Ex.: Aprovado contratar a partir de fevereiro, com teto de R$ 3.000 por mês. A Ju acompanha os resultados."></textarea></div>
    <div class="linha mt"><button class="btn pri" type="button" id="j-ok">Registrar</button><button class="btn" type="button" data-fechar>Desistir</button></div>`, { largura: 560 });
  const rot = j.corpo.querySelector('#j-rot');
  j.corpo.querySelectorAll('input[name="j-dec"]').forEach((r) => r.addEventListener('change', () => { rot.textContent = r.value === 'votar' ? 'O que a reunião pediu? (opcional)' : 'O que ficou decidido? *'; }));
  j.corpo.querySelector('#j-ok').addEventListener('click', async (ev) => {
    const dec = j.corpo.querySelector('input[name="j-dec"]:checked').value;
    const txt = j.corpo.querySelector('#j-txt').value.trim();
    if (dec !== 'votar' && !txt) { avisar('Escreva em poucas linhas o que ficou decidido.', true); return; }
    ev.currentTarget.disabled = true;
    const { error } = dec === 'votar'
      ? await sb.rpc('reenviar_aprovacao', { p_id: a.id, p_mudancas: `Voltou para votação depois da reunião${txt ? `: ${txt}` : '.'}`, p_prazo: prazoPadrao() })
      : await sb.rpc('decidir_aprovacao', { p_id: a.id, p_situacao: dec, p_decisao: txt });
    if (error) { avisar(explicarErro(error), true); ev.currentTarget.disabled = false; return; }
    const av = await api('/api/aprovacao', { acao: 'avisar', id: a.id });
    avisar(`${dec === 'votar' ? 'Pronto: o pedido voltou para votação.' : 'Decisão registrada.'}${textoAvisos(av)}`);
    j.fechar(); recarregar();
  });
}

// Reunião com Meet pela Google Agenda (a mesma janela da Agenda), já com quem foi marcado e o pedido na pauta.
async function marcarReuniao(ctx, a, recarregar) {
  const { carregarAgenda } = await import('./agenda-dados.js');
  const { abrirFormReuniao } = await import('./agenda-semana.js');
  const ag = await carregarAgenda(ctx);
  const participantes = [...new Set([...(a.pessoas || []).map((p) => p.perfil_id), a.criado_por, ctx.perfil.id].filter(Boolean))];
  const pauta = [`Aprovação: ${a.titulo}`, a.descricao || '', a.custo ? `Quanto custa: ${a.custo}` : '', `Pedido na plataforma: ${location.origin}/app.html#/aprovacoes/${a.id}`].filter(Boolean).join('\n\n');
  abrirFormReuniao(ctx, ag, { titulo: `Aprovação: ${a.titulo}`, participantes, pauta }, async (r) => {
    if (r && r.dia) {
      const quando = new Date(`${r.dia}T${String(r.hora_inicio || '09:00').slice(0, 5)}:00-03:00`).toISOString();
      const { error } = await sb.from('aprovacoes').update({ reuniao_id: r.id || null, reuniao_quando: quando }).eq('id', a.id);
      if (error) avisar(explicarErro(error), true);
    }
    recarregar();
  });
}

// Depois de aprovado: a tarefa de pôr em prática vai para o checklist, com responsável e data (pedido da Juliana: o que for
// aprovado é acompanhado em 2027).
async function janelaTarefa(ctx, a, recarregar) {
  const equipe = await lerEquipe(ctx);
  const marcados = new Set([a.criado_por].filter(Boolean));
  const j = janela('Criar tarefa no checklist', `
    <div class="campo"><label for="t-tit">O que fazer *</label><input type="text" id="t-tit" maxlength="200" value="${esc(`Pôr em prática: ${a.titulo}`.slice(0, 200))}"></div>
    <div class="campo mt"><span class="rotulo">Quem é responsável *</span><div class="ag-pessoas" id="t-resp">${equipe.map((p) => `<label class="check"><input type="checkbox" value="${p.id}"${marcados.has(p.id) ? ' checked' : ''}>${avatar(p)}<span>${esc(p.nome)}</span></label>`).join('')}</div></div>
    <div class="campo mt"><label for="t-prazo">Entregar até (opcional)</label><input type="date" id="t-prazo"></div>
    <div class="linha mt"><button class="btn pri" type="button" id="t-ok">Criar a tarefa</button><button class="btn" type="button" data-fechar>Desistir</button></div>`, { largura: 600 });
  j.corpo.querySelector('#t-ok').addEventListener('click', async (ev) => {
    const titulo = j.corpo.querySelector('#t-tit').value.trim();
    const resp = [...j.corpo.querySelectorAll('#t-resp input:checked')].map((x) => x.value);
    if (titulo.length < 2) { avisar('Escreva o que fazer.', true); return; }
    if (!resp.length) { avisar('Marque pelo menos uma pessoa responsável.', true); return; }
    ev.currentTarget.disabled = true;
    const descricao = [`Aprovado em ${dataBR(a.decidido_em || new Date().toISOString())} (Aprovações).`, a.decisao ? `Decisão: ${a.decisao}` : '', `Pedido: ${location.origin}/app.html#/aprovacoes/${a.id}`].filter(Boolean).join('\n');
    const r = await sb.from('atividades').insert({ titulo, descricao, grupo: 'Aprovações', responsaveis: resp, responsaveis_nomes: resp.map((id) => (equipe.find((x) => x.id === id) || {}).nome || ''),
      prazo: j.corpo.querySelector('#t-prazo').value || null, prazo_hora: null, passos: [], na_agenda: 'prazo', convidados: [], participantes: [], participantes_nomes: [], externos: [],
      criado_por: ctx.perfil.id, criado_por_nome: ctx.perfil.nome }).select('id').single();
    if (r.error) { avisar(explicarErro(r.error), true); ev.currentTarget.disabled = false; return; }
    await sb.from('aprovacoes').update({ atividade_id: r.data.id }).eq('id', a.id);
    const env = await api('/api/atividade', { acao: 'salvo', id: r.data.id });
    avisar(`Tarefa criada no checklist.${(env.enviados || []).length ? ` ${env.enviados.map(primeiroNome).join(', ')} ${env.enviados.length > 1 ? 'receberam' : 'recebeu'} um e-mail.` : ''}`);
    j.fechar(); recarregar();
  });
}

async function janelaIncluir(ctx, a, recarregar) {
  const equipe = (await lerEquipe(ctx)).filter((p) => !a.pessoas.some((x) => x.perfil_id === p.id));
  if (!equipe.length) { avisar('Toda a equipe já está marcada neste pedido.'); return; }
  const j = janela('Incluir pessoa no pedido', `<p class="peq apagado">Quem entrar recebe o aviso do pedido e também precisa concordar para aprovar.</p>
    ${quemRecebeHtml(equipe, new Set(), 'i-')}
    <div class="linha mt"><button class="btn pri" type="button" id="i-ok">Incluir e avisar</button><button class="btn" type="button" data-fechar>Desistir</button></div>`, { largura: 600 });
  j.corpo.querySelector('#i-ok').addEventListener('click', async (ev) => {
    const ids = [...j.corpo.querySelectorAll('.apv-quem input:checked')].map((x) => x.value);
    if (!ids.length) { avisar('Marque pelo menos uma pessoa.', true); return; }
    ev.currentTarget.disabled = true;
    const { error } = await sb.from('aprovacao_pessoas').insert(ids.map((id) => ({ aprovacao_id: a.id, perfil_id: id })));
    if (error) { avisar(explicarErro(error), true); ev.currentTarget.disabled = false; return; }
    const av = await api('/api/aprovacao', { acao: 'avisar', id: a.id });
    avisar(`Pronto.${textoAvisos(av)}`);
    j.fechar(); recarregar();
  });
}

// caixinhas de quem recebe, em três grupos (sócias, coordenação, mentores)
function quemRecebeHtml(equipe, marcados, pre = 'q-') {
  const grupos = [['socias', 'Sócias'], ['coordenacao', 'Coordenação'], ['mentores', 'Mentores']];
  return `<div class="apv-quem">${grupos.map(([g, nome]) => {
    const l = equipe.filter((p) => p.grupo === g);
    if (!l.length) return '';
    return `<div class="mt"><span class="rotulo">${nome}</span><div class="ag-pessoas" style="margin-top:6px">${l.map((p) => `<label class="check"><input type="checkbox" id="${pre}${p.id}" value="${p.id}"${marcados.has(p.id) ? ' checked' : ''}>${avatar(p)}<span>${esc(p.nome)}${p.temEmail === false ? ' <span class="peq apagado">(sem e-mail)</span>' : ''}</span></label>`).join('')}</div></div>`;
  }).join('')}</div>`;
}

// ---------- formulário: pedido novo ou nova versão ----------
async function formularioDoPedido(ctx, el, id) {
  el.innerHTML = '<p class="carregando">Carregando…</p>';
  const r = await lerUm(id);
  if (r.falta) { el.innerHTML = falta(ctx); return; }
  if (!r.a) { el.innerHTML = '<div class="aviso erro">Pedido não encontrado.</div>'; return; }
  if (!souDono(ctx, r.a)) { el.innerHTML = '<div class="aviso erro">Só quem pediu (ou uma sócia) pode ajustar o pedido.</div>'; return; }
  return formulario(ctx, el, r.a);
}

async function formulario(ctx, el, a) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso erro">Só a administração (sócias e coordenação) sobe pedidos de aprovação.</div>'; return; }
  const novo = !a;
  // rascunho vindo de outra tela (Estudo de investimentos → "Levar para aprovação", 18/12/2026): título, texto, custo, área e o link
  let rascunho = null;
  if (novo) { try { rascunho = JSON.parse(sessionStorage.getItem('mentorei.aprovacaoRascunho') || 'null'); sessionStorage.removeItem('mentorei.aprovacaoRascunho'); } catch (_) { rascunho = null; } }
  const x = a || { tipo: 'votacao', anexos: [], pessoas: [], ...(rascunho ? { titulo: rascunho.titulo, descricao: rascunho.descricao, custo: rascunho.custo, area: rascunho.area,
    anexos: Array.isArray(rascunho.anexos) ? rascunho.anexos : [] } : {}) };
  el.innerHTML = `
    <div class="cab"><div><p class="peq"><a href="${novo ? '#/aprovacoes' : `#/aprovacoes/${x.id}`}">‹ ${novo ? 'Aprovações' : 'Voltar ao pedido'}</a></p>
      <h1>${novo ? 'Novo pedido de aprovação' : x.situacao === 'informada' ? 'Corrigir e avisar de novo' : `Nova versão do pedido (versão ${x.versao + 1})`}</h1>
      <p class="sub">${novo && rascunho ? 'Já preenchi com o estudo do investimento: confira o texto, marque quem aprova e envie.' : novo ? 'Escreva como se a pessoa fosse ler no celular: o que é, por que e quanto custa.' : 'As respostas da versão atual ficam guardadas no histórico e todas as pessoas marcadas respondem de novo.'}</p></div></div>
    <div id="apv-form"><p class="carregando">Carregando a equipe…</p></div>`;
  const equipe = await lerEquipe(ctx);
  const marcados = new Set(novo ? equipe.filter((p) => p.grupo === 'socias' && p.id !== ctx.perfil.id).map((p) => p.id) : x.pessoas.map((p) => p.perfil_id));
  const prazoIni = (() => { const p = x.prazo && Date.parse(x.prazo) > Date.now() ? x.prazo : prazoPadrao(); const d = new Date(Date.parse(p) - 3 * 3600000).toISOString(); return { dia: d.slice(0, 10), hora: d.slice(11, 16) }; })();
  const anexos = (Array.isArray(x.anexos) ? x.anexos : []).slice();
  const novosArquivos = [];
  const alvo = el.querySelector('#apv-form');
  alvo.innerHTML = `<form class="grade" style="gap:16px;max-width:860px" novalidate id="f-apv">
    ${novo ? `<div class="cartao"><span class="rotulo">Que tipo de pedido é? *</span><div class="apv-tipos mt">${Object.entries(TIPOS_APROVACAO).map(([k, t]) => `<label class="apv-tipo"><input type="radio" name="f-tipo" value="${k}"${k === x.tipo ? ' checked' : ''}><b>${t.icone} ${t.nome}</b><span class="peq apagado">${t.frase}</span></label>`).join('')}</div></div>` : ''}
    <div class="cartao grade" style="gap:14px">
      <div class="campo"><label for="f-tit">O que precisa ser aprovado? *</label><input type="text" id="f-tit" maxlength="200" placeholder="Ex.: Contratar gestor de tráfego" value="${esc(x.titulo || '')}"></div>
      <div class="campo"><label for="f-desc">O que é e por quê *</label><textarea id="f-desc" rows="5" maxlength="6000" placeholder="Conte o contexto, o que você propõe e o resultado que espera.">${esc(x.descricao || '')}</textarea></div>
      <div class="grade g2" style="gap:14px">
        <div class="campo"><label for="f-custo">Quanto custa (opcional)</label><input type="text" id="f-custo" maxlength="200" placeholder="Ex.: R$ 3.000 por mês" value="${esc(x.custo || '')}"></div>
        <div class="campo" data-so="votacao reuniao"><label for="f-senao">Se não aprovar, o que acontece? (opcional)</label><input type="text" id="f-senao" maxlength="400" value="${esc(x.se_nao || '')}"></div>
        <div class="campo"><label for="f-area">Área</label><select id="f-area" data-busca="nao"><option value="">Escolha</option>${AREAS.map((v) => `<option${v === x.area ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="campo"><label for="f-vert">Ligado ao planejamento 2027 (opcional)</label><select id="f-vert" data-busca="nao"><option value="">Nenhuma parte</option>${VERTENTES.map((v) => `<option${v === x.vertente ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
      </div>
      <div class="campo"><span class="rotulo">Anexos (opcional)</span><div id="f-anexos" class="lista"></div>
        <div class="linha mt" style="margin-top:6px"><label class="btn peq" style="cursor:pointer">📎 Anexar arquivo<input type="file" id="f-arq" multiple hidden></label><button class="btn peq" type="button" id="f-link">🔗 Colar um link</button></div>
        <small>Planilha, proposta, orçamento, print… até 20 MB cada. Links do Drive ou de um site também servem.</small></div>
    </div>
    <div class="cartao"><span class="rotulo" id="f-quem-rot">Quem precisa aprovar? *</span>
      <p class="peq apagado" style="margin-top:4px" id="f-quem-dica">Cada pessoa marcada recebe o aviso. Na votação, só é aprovado quando todas concordam.</p>
      ${quemRecebeHtml(equipe, marcados)}</div>
    <div class="cartao" data-so="votacao"><div class="grade g2" style="gap:14px">
      <div class="campo"><label for="f-dia">Responder até *</label><input type="date" id="f-dia" value="${prazoIni.dia}"></div>
      <div class="campo"><label for="f-hora">Horário</label><input type="time" id="f-hora" value="${prazoIni.hora}" step="900"></div></div>
      <small class="apagado">Um dia antes, quem não respondeu recebe um lembrete. Se o prazo passar, só quem falta recebe o aviso de que o pedido está travado esperando a resposta dela.</small></div>
    ${novo ? '' : `<div class="cartao"><div class="campo"><label for="f-mud">O que mudou nesta versão? *</label><textarea id="f-mud" rows="3" maxlength="2000" placeholder="Ex.: Ajustei o valor depois da ressalva da Vivi."></textarea></div></div>`}
    <div class="linha"><button class="btn pri" type="submit" id="f-salvar">Enviar o pedido</button><a class="btn" href="${novo ? '#/aprovacoes' : `#/aprovacoes/${x.id}`}">Desistir</a>
      <span class="peq apagado">Vai um aviso para cada pessoa marcada, pelo WhatsApp da plataforma ou por e-mail.</span></div>
  </form>`;
  const f = alvo.querySelector('#f-apv');
  const tipoAtual = () => (novo ? (f.querySelector('input[name="f-tipo"]:checked') || {}).value : x.tipo === 'reuniao' ? 'votacao' : x.tipo) || 'votacao';
  const ajustarTipo = () => {
    const t = tipoAtual();
    f.querySelectorAll('[data-so]').forEach((n) => { n.hidden = !n.dataset.so.split(' ').includes(t); });
    f.querySelector('#f-quem-rot').textContent = t === 'votacao' ? 'Quem precisa aprovar? *' : t === 'ciencia' ? 'Quem precisa saber? *' : 'Quem participa da conversa? *';
    f.querySelector('#f-quem-dica').textContent = t === 'votacao' ? 'Cada pessoa marcada recebe o aviso. Na votação, só é aprovado quando todas concordam.'
      : t === 'ciencia' ? 'Cada pessoa marcada recebe o aviso e marca que viu. Ninguém vota.' : 'Cada pessoa marcada recebe o aviso de que o assunto vai para a reunião.';
    f.querySelector('#f-salvar').textContent = !novo ? 'Enviar a nova versão' : t === 'ciencia' ? 'Avisar' : t === 'reuniao' ? 'Mandar para a pauta da reunião' : 'Enviar o pedido';
  };
  f.querySelectorAll('input[name="f-tipo"]').forEach((r) => r.addEventListener('change', ajustarTipo));
  ajustarTipo();

  const desenharAnexos = () => {
    f.querySelector('#f-anexos').innerHTML = [...anexos.map((v, i) => ({ v, i, novo: false })), ...novosArquivos.map((v, i) => ({ v: { tipo: 'arquivo', nome: v.name }, i, novo: true }))]
      .map(({ v, i, novo: n }) => `<div class="linha" style="gap:8px"><span>${v.tipo === 'link' ? '🔗' : '📎'} ${esc(v.nome || v.url)}</span>${n ? '<span class="peq apagado">(vai junto ao enviar)</span>' : ''}<button class="btn peq" type="button" data-tirar="${n ? 'n' : 'a'}${i}" aria-label="Tirar ${esc(v.nome || v.url)}">✕</button></div>`).join('');
  };
  f.querySelector('#f-anexos').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tirar]'); if (!b) return;
    const [k, i] = [b.dataset.tirar[0], Number(b.dataset.tirar.slice(1))];
    if (k === 'n') novosArquivos.splice(i, 1); else anexos.splice(i, 1);
    desenharAnexos();
  });
  f.querySelector('#f-arq').addEventListener('change', (ev) => {
    for (const arq of ev.target.files) {
      if (arq.size > 20 * 1024 * 1024) { avisar(`"${arq.name}" passa de 20 MB. Coloque no Drive e cole o link.`, true); continue; }
      novosArquivos.push(arq);
    }
    ev.target.value = ''; desenharAnexos();
  });
  f.querySelector('#f-link').addEventListener('click', () => {
    const url = prompt('Cole o link (Drive, site, planilha…):');
    if (!url) return;
    if (!/^https?:\/\//i.test(url.trim())) { avisar('O link precisa começar com http:// ou https://', true); return; }
    const nome = prompt('Que nome mostrar para este link?', '') || url.trim();
    anexos.push({ tipo: 'link', url: url.trim(), nome: nome.trim().slice(0, 120) });
    desenharAnexos();
  });
  desenharAnexos();

  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const tipo = novo ? tipoAtual() : x.tipo;
    const titulo = f.querySelector('#f-tit').value.trim();
    const descricao = f.querySelector('#f-desc').value.trim();
    const pessoas = [...f.querySelectorAll('.apv-quem input:checked')].map((c) => c.value);
    const votacao = (novo ? tipo : tipoAtual()) === 'votacao';
    let prazo = null;
    if (votacao) {
      const dia = f.querySelector('#f-dia').value, hora = f.querySelector('#f-hora').value || '18:00';
      if (!dia) { avisar('Escolha até quando as pessoas podem responder.', true); return; }
      prazo = new Date(`${dia}T${hora}:00-03:00`).toISOString();
      if (Date.parse(prazo) <= Date.now()) { avisar('O prazo precisa ser no futuro.', true); return; }
    }
    if (titulo.length < 2) { avisar('Escreva o que precisa ser aprovado.', true); f.querySelector('#f-tit').focus(); return; }
    if (!descricao) { avisar('Conte o que é e por quê.', true); f.querySelector('#f-desc').focus(); return; }
    if (!pessoas.length) { avisar('Marque pelo menos uma pessoa.', true); return; }
    const mudancas = novo ? '' : f.querySelector('#f-mud').value.trim();
    if (!novo && !mudancas) { avisar('Conte em uma frase o que mudou nesta versão.', true); f.querySelector('#f-mud').focus(); return; }
    const btn = f.querySelector('#f-salvar'); btn.disabled = true; btn.textContent = 'Enviando…';
    const dados = { titulo, descricao, custo: f.querySelector('#f-custo').value.trim() || null, se_nao: tipo === 'ciencia' ? null : f.querySelector('#f-senao').value.trim() || null,
      area: f.querySelector('#f-area').value || null, vertente: f.querySelector('#f-vert').value || null, prazo, anexos };
    const desfazer = () => { btn.disabled = false; ajustarTipo(); };
    let id = x.id;
    if (novo) {
      const r = await sb.from('aprovacoes').insert({ ...dados, tipo, criado_por: ctx.perfil.id }).select('id').single();
      if (r.error) { avisar(faltaScript(r.error) ? 'Falta rodar o script 97-aprovacoes.sql no Supabase.' : explicarErro(r.error), true); desfazer(); return; }
      id = r.data.id;
      // o estudo de investimento que virou este pedido passa para "Na aprovação" e guarda o pedido (script 104)
      if (rascunho && rascunho.origem && rascunho.origem.tipo === 'investimento' && rascunho.origem.id) {
        await sb.from('investimentos_estudos').update({ aprovacao_id: id, situacao: 'aprovacao' }).eq('id', rascunho.origem.id).then(() => {}, () => {});
      }
      // a decisão pendente do lançamento que foi para votação guarda o pedido (script 108)
      if (rascunho && rascunho.origem && rascunho.origem.tipo === 'lancamento_decisao' && rascunho.origem.id) {
        await sb.from('lancamento_decisoes').update({ aprovacao_id: id }).eq('id', rascunho.origem.id).then(() => {}, () => {});
      }
      const p = await sb.from('aprovacao_pessoas').insert(pessoas.map((pid) => ({ aprovacao_id: id, perfil_id: pid })));
      if (p.error) { avisar(`O pedido foi criado, mas não consegui marcar as pessoas: ${explicarErro(p.error)}`, true); location.hash = `#/aprovacoes/${id}`; return; }
    } else {
      const r = await sb.from('aprovacoes').update(dados).eq('id', id);
      if (r.error) { avisar(explicarErro(r.error), true); desfazer(); return; }
      const antes = new Set(x.pessoas.map((p) => p.perfil_id)), agora = new Set(pessoas);
      const sair = [...antes].filter((pid) => !agora.has(pid)), entrar = [...agora].filter((pid) => !antes.has(pid));
      if (sair.length) await sb.from('aprovacao_pessoas').delete().eq('aprovacao_id', id).in('perfil_id', sair);
      if (entrar.length) await sb.from('aprovacao_pessoas').insert(entrar.map((pid) => ({ aprovacao_id: id, perfil_id: pid })));
    }
    // arquivos novos: pasta privada aprovacoes/<pedido>/
    if (novosArquivos.length) {
      btn.textContent = 'Enviando os anexos…';
      const subidos = [];
      for (const arq of novosArquivos) {
        const limpo = arq.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);
        const caminho = `${id}/${Date.now()}-${limpo}`;
        const up = await sb.storage.from('aprovacoes').upload(caminho, arq, { contentType: arq.type || undefined });
        if (up.error) { avisar(`Não consegui enviar "${arq.name}": ${explicarErro(up.error)}`, true); continue; }
        subidos.push({ tipo: 'arquivo', nome: arq.name, caminho, tamanho: arq.size });
      }
      if (subidos.length) await sb.from('aprovacoes').update({ anexos: [...anexos, ...subidos] }).eq('id', id);
    }
    if (!novo) {
      const rv = await sb.rpc('reenviar_aprovacao', { p_id: id, p_mudancas: mudancas, p_prazo: prazo });
      if (rv.error) { avisar(explicarErro(rv.error), true); desfazer(); return; }
    }
    btn.textContent = 'Avisando…';
    const av = await api('/api/aprovacao', { acao: 'avisar', id });
    avisar(`${novo ? (tipo === 'ciencia' ? 'Aviso registrado.' : tipo === 'reuniao' ? 'Assunto na pauta da reunião.' : 'Pedido enviado.') : 'Nova versão enviada.'}${textoAvisos(av) || (av.ok ? ' Os avisos ficaram na plataforma (sem WhatsApp ligado nem e-mail de quem foi marcado).' : ' Os avisos não saíram agora; a plataforma tenta de novo em até uma hora.')}`, !av.ok);
    avisarMenu();
    location.hash = `#/aprovacoes/${id}`;
  });
}

// Contador do menu: pedidos esperando a resposta de quem está usando (app.js chama ao abrir e quando algo muda).
export async function quantosEsperando(perfilId) {
  const { data, error } = await sb.from('aprovacao_pessoas').select('resposta, aprovacao:aprovacoes(tipo, situacao, decidido_por)').eq('perfil_id', perfilId).is('resposta', null);
  if (error || !Array.isArray(data)) return { n: 0, tem: false, erro: !!error };
  return { n: data.filter((x) => x.aprovacao && podeResponder(x.aprovacao)).length, tem: data.length > 0 };
}
