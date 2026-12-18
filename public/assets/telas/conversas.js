// Comercial › Conversas (script 101; pedido da Juliana, 18/12/2026: "quero ter as mesmas funcionalidades da Startalk na nossa
// plataforma"). WhatsApp (API oficial da Meta), Instagram Direct e Messenger numa lista só, com a ficha do cliente ao lado.
//  #/conversas[/<id>]   lista (Minhas, Sem dono, Esperando resposta, Todas, Concluídas) + conversa + ficha
//  #/conversas/canais   o que está ligado e o passo a passo para ligar (endereço e palavra do webhook, páginas, números)
// Decisões dela: a conversa nova vai para o DONO DO CLIENTE (regra em conversas-regras.js: responsável da oportunidade aberta
// mais adiantada, senão o do sistema na Prospecção); sem dono, qualquer pessoa pega (quem responde primeiro vira o dono).
// Mandar passa pelo servidor (/api/conversa); notas internas, quem atende, concluir e ligar ao cliente a tela grava direto (RLS:
// só a administração). A conversa entra no histórico da empresa uma vez por dia, na primeira resposta (o funil anda sozinho).
import { sb, esc, dataBR, horaBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela, primeiroNome, api } from './agenda-dados.js';
import { NOME_ETAPA, SITUACOES, dinheiro, lerTudo } from './vendas.js';
import * as R from '../conversas-regras.js';

const est = { filtro: 'minhas', busca: '' };
const CAMPOS = 'id, canal_id, externo, nome, telefone, contato_id, empresa_id, oportunidade_id, responsavel_id, situacao, esperando, nao_lidas, ultima_em, ultima_previa, ultima_direcao, cliente_em, origem, registrado_em, concluida_em';
const LIMITE_ARQUIVO = { imagem: 5, audio: 16, video: 16, documento: 50 };   // MB que a Meta aceita
const faltaScript = (e) => e && /conversas|canais_mensagem|mensagens/.test(e.message || '') && /(does not exist|schema cache|not find)/i.test(e.message || '');
const seloCanal = (tipo) => { const c = R.CANAIS[tipo] || { nome: tipo || '?', cor: '#1C3139', fundo: '#E3E9EB' }; return `<span class="cm-canal" style="color:${c.cor};background:${c.fundo}">${esc(c.nome)}</span>`; };
const quandoCurto = (iso) => (!iso ? '' : new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) === hojeISO() ? horaBR(iso) : dataBR(iso).slice(0, 5));
const urlsAssinadas = new Map();
async function linkArquivo(caminho) {
  if (urlsAssinadas.has(caminho)) return urlsAssinadas.get(caminho);
  const { data } = await sb.storage.from('conversas').createSignedUrl(caminho, 3600);
  const u = data && data.signedUrl;
  if (u) urlsAssinadas.set(caminho, u);
  return u || null;
}

export async function render(ctx, el, params) {
  if (params[0] === 'canais') return telaCanais(ctx, el);
  return telaConversas(ctx, el, params[0] || null);
}

// =====================================================================================================================
async function telaConversas(ctx, el, idInicial) {
  el.innerHTML = '<p class="carregando">Abrindo as conversas…</p>';
  const [rcan, req, rsit] = await Promise.all([
    sb.from('canais_mensagem').select('*').order('criado_em'),
    sb.from('perfis').select('id, nome, foto_url').eq('ativo', true).eq('papel', 'admin').order('nome'),
    sb.rpc('situacao_clientes'),
  ]);
  if (rcan.error) {
    el.innerHTML = faltaScript(rcan.error) ? '<div class="aviso erro">Falta rodar o script 101 (Conversas) no banco. Peça ao Claude.</div>' : `<div class="aviso erro">${esc(explicarErro(rcan.error))}</div>`;
    return null;
  }
  const canais = new Map((rcan.data || []).map((c) => [c.id, c]));
  const equipe = req.data || [];
  const nomeDe = (id) => primeiroNome((equipe.find((p) => p.id === id) || {}).nome || '');
  const situacao = new Map(((rsit.error ? [] : rsit.data) || []).map((s) => [s.empresa_id, s.situacao]));
  const empresas = new Map();
  const st = { lista: [], aberta: null, msgs: [], assinatura: null, timer: null, modoNota: false, enviando: false, rascunho: '', primeira: true };

  el.innerHTML = `
    <div class="cab cv-cab"><div><h1>Conversas</h1><p class="sub">WhatsApp, Instagram e Messenger numa lista só, ligados à ficha de cada cliente.</p></div>
      <div class="acoes"><a class="btn" href="#/conversas/canais">Canais e como ligar</a></div></div>
    ${canais.size ? '' : '<div class="aviso">Nenhum canal ligado ainda. Assim que o WhatsApp, o Instagram ou o Messenger estiverem ligados, as mensagens aparecem aqui. <a href="#/conversas/canais">Ver como ligar</a></div>'}
    <div class="cv">
      <aside class="cv-lista cartao" aria-label="Lista de conversas">
        <label class="cv-procura"><span class="sr-only">Procurar</span><input type="search" id="cv-busca" placeholder="Procurar nome, empresa ou número" value="${esc(est.busca)}"></label>
        <div class="cv-filtros" id="cv-filtros"></div>
        <div id="cv-itens" class="cv-itens"><p class="apagado peq">Carregando…</p></div>
      </aside>
      <section class="cv-meio cartao" id="cv-meio" aria-label="Conversa aberta"><div class="vazio">Escolha uma conversa na lista.</div></section>
      <aside class="cv-ficha cartao" id="cv-ficha" aria-label="Ficha do cliente"></aside>
    </div>`;
  const $ = (s) => el.querySelector(s);
  $('#cv-busca').addEventListener('input', (ev) => { est.busca = ev.target.value; desenharLista(); });

  async function carregarLista() {
    const q = sb.from('conversas').select(CAMPOS).order('ultima_em', { ascending: false, nullsFirst: false }).limit(400);
    const { data, error } = est.filtro === 'concluidas' ? await q.eq('situacao', 'concluida') : await q.eq('situacao', 'aberta');
    if (error) { $('#cv-itens').innerHTML = `<div class="aviso erro">${esc(explicarErro(error))}</div>`; return; }
    st.lista = data || [];
    const faltam = [...new Set(st.lista.map((c) => c.empresa_id).filter((id) => id && !empresas.has(id)))];
    if (faltam.length) {
      const { data: es } = await sb.from('empresas').select('id, nome, razao_social, sistema, cidade, uf').in('id', faltam.slice(0, 300));
      for (const e of es || []) empresas.set(e.id, e);
    }
  }
  const passa = (c) => {
    if (est.filtro === 'minhas') return c.responsavel_id === ctx.perfil.id;
    if (est.filtro === 'semdono') return !c.responsavel_id;
    if (est.filtro === 'esperando') return c.esperando;
    return true;
  };
  function desenharLista() {
    const abertas = est.filtro === 'concluidas' ? [] : st.lista;
    const conta = { minhas: abertas.filter((c) => c.responsavel_id === ctx.perfil.id).length, semdono: abertas.filter((c) => !c.responsavel_id).length, esperando: abertas.filter((c) => c.esperando).length, todas: abertas.length };
    const chip = (k, t) => `<button type="button" class="cv-chip${est.filtro === k ? ' atual' : ''}" data-f="${k}">${t}${k !== 'concluidas' && est.filtro !== 'concluidas' ? ` <b>${conta[k]}</b>` : ''}</button>`;
    $('#cv-filtros').innerHTML = chip('minhas', 'Minhas') + chip('semdono', 'Sem dono') + chip('esperando', 'Esperando resposta') + chip('todas', 'Todas') + chip('concluidas', 'Concluídas');
    const termo = R.cortar(est.busca, 80).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const lista = st.lista.filter((c) => (est.filtro === 'concluidas' || passa(c)) && (!termo || norm([c.nome, c.telefone, (empresas.get(c.empresa_id) || {}).nome, c.ultima_previa].join(' ')).includes(termo) || String(c.telefone || '').includes(termo.replace(/\D/g, '') || '§')));
    $('#cv-itens').innerHTML = lista.length ? lista.map((c) => {
      const canal = canais.get(c.canal_id) || {};
      const e = empresas.get(c.empresa_id);
      return `<a class="cv-item${st.aberta && st.aberta.id === c.id ? ' atual' : ''}${c.nao_lidas ? ' nova' : ''}" href="#/conversas/${c.id}" data-id="${c.id}">
        <span class="linha cv-item-l1"><b class="cv-corta">${esc(c.nome || R.foneBonito(c.telefone) || 'Sem nome')}</b><span class="cv-hora">${esc(quandoCurto(c.ultima_em))}</span></span>
        <span class="cv-item-l2">${seloCanal(canal.tipo)} <span class="peq apagado cv-corta">${e ? esc(e.nome) : 'sem cliente ligado'} · ${c.responsavel_id ? esc(nomeDe(c.responsavel_id)) : '<b class="cv-semdono">sem dono</b>'}</span></span>
        <span class="linha cv-item-l3"><span class="peq cv-corta">${c.ultima_direcao === 'saida' ? '<span class="apagado">Você: </span>' : ''}${esc(R.cortar(c.ultima_previa, 90))}</span>${c.nao_lidas ? `<span class="cv-bolinha">${c.nao_lidas}</span>` : c.esperando ? `<span class="cv-espera" title="esperando resposta">${esc(R.esperaTexto(c.cliente_em))}</span>` : ''}</span></a>`;
    }).join('') : `<p class="apagado peq cv-nada">${est.busca ? 'Nada encontrado.' : est.filtro === 'minhas' ? 'Nenhuma conversa com você agora.' : est.filtro === 'semdono' ? 'Nenhuma conversa sem dono.' : 'Nenhuma conversa aqui.'}</p>`;
  }
  $('#cv-filtros').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-f]'); if (!b) return;
    const antes = est.filtro; est.filtro = b.dataset.f;
    if ((antes === 'concluidas') !== (est.filtro === 'concluidas')) await carregarLista();
    desenharLista();
  });
  $('#cv-itens').addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-id]'); if (!a) return;
    ev.preventDefault();
    history.replaceState(null, '', `#/conversas/${a.dataset.id}`);
    abrirConversa(a.dataset.id);
  });

  // ---------- conversa aberta ----------
  async function abrirConversa(id) {
    let c = st.lista.find((x) => x.id === id);
    if (!c) { const { data } = await sb.from('conversas').select(CAMPOS).eq('id', id).maybeSingle(); c = data; }
    if (!c) { $('#cv-meio').innerHTML = '<div class="vazio">Conversa não encontrada.</div>'; return; }
    if (c.empresa_id && !empresas.has(c.empresa_id)) { const { data: e } = await sb.from('empresas').select('id, nome, razao_social, sistema, cidade, uf').eq('id', c.empresa_id).maybeSingle(); if (e) empresas.set(e.id, e); }
    st.aberta = c; st.msgs = []; st.assinatura = null; st.modoNota = false; st.rascunho = '';
    el.querySelector('.cv').classList.add('com-conversa');
    desenharLista();
    desenharCabeca();
    await carregarMensagens(true);
    desenharFicha();
    if (c.nao_lidas) { c.nao_lidas = 0; desenharLista(); api('/api/conversa', { acao: 'lida', conversa_id: c.id }).then(() => window.dispatchEvent(new Event('mentorei:conversas'))); }
  }

  function desenharCabeca() {
    const c = st.aberta; const canal = canais.get(c.canal_id) || {};
    st.assinatura = null;   // a caixa das mensagens nasce de novo: desenhar tudo outra vez
    const aberta = R.janelaAberta(c.cliente_em);
    const fim = R.fimDaJanela(c.cliente_em);
    const faixa = !c.cliente_em ? '' : aberta
      ? `<div class="cv-janela ok">Pode responder à vontade até ${esc(dataBR(fim) === dataBR(new Date().toISOString()) ? `hoje, ${horaBR(fim)}` : `${dataBR(fim).slice(0, 5)}, ${horaBR(fim)}`)}.${canal.tipo === 'whatsapp' ? ' Depois, só com modelo aprovado pela Meta.' : ''}</div>`
      : `<div class="cv-janela fechada">${canal.tipo === 'whatsapp' ? 'Passaram 24 horas desde a última mensagem do cliente: agora só dá para mandar um <b>modelo aprovado pela Meta</b>.' : `Passaram 24 horas desde a última mensagem: o ${esc(R.nomeCanal(canal.tipo))} só deixa responder quando a pessoa escrever de novo.`}</div>`;
    $('#cv-meio').innerHTML = `
      <div class="cv-topo">
        <button class="btn peq cv-voltar" type="button" id="cv-voltar">‹ Lista</button>
        <div class="cv-quem"><b>${esc(c.nome || R.foneBonito(c.telefone) || 'Sem nome')}</b>
          <div class="peq apagado">${seloCanal(canal.tipo)} ${c.telefone ? esc(R.foneBonito(c.telefone)) : ''} ${canal.nome || canal.exibicao ? `· para ${esc(canal.nome || (canal.tipo === 'whatsapp' ? R.foneBonito(canal.exibicao) : canal.exibicao))}` : ''}</div></div>
        <label class="peq cv-dono">Quem atende <select id="cv-dono" data-busca="nao"><option value="">Sem dono</option>${equipe.map((p) => `<option value="${p.id}"${p.id === c.responsavel_id ? ' selected' : ''}>${esc(primeiroNome(p.nome))}</option>`).join('')}</select></label>
        <button class="btn peq" type="button" id="cv-concluir">${c.situacao === 'concluida' ? 'Reabrir' : 'Concluir'}</button>
      </div>
      ${faixa}
      ${c.origem && c.origem.tipo === 'anuncio' ? `<div class="cv-origem">Veio por um anúncio${c.origem.titulo ? `: <b>${esc(c.origem.titulo)}</b>` : ''}${c.origem.link ? ` · <a href="${esc(c.origem.link)}" target="_blank" rel="noopener">ver o anúncio</a>` : ''}</div>` : ''}
      <div class="cv-msgs" id="cv-msgs"><p class="apagado peq">Carregando as mensagens…</p></div>
      <div class="cv-escrever" id="cv-escrever"></div>`;
    $('#cv-voltar').addEventListener('click', () => { el.querySelector('.cv').classList.remove('com-conversa'); });
    $('#cv-dono').addEventListener('change', async (ev) => {
      const novo = ev.target.value || null;
      const { error } = await sb.from('conversas').update({ responsavel_id: novo }).eq('id', c.id);
      if (error) { avisar(explicarErro(error), true); return; }
      c.responsavel_id = novo;
      await sb.from('mensagens').insert({ conversa_id: c.id, direcao: 'sistema', texto: novo ? `Passou para ${nomeDe(novo)} (por ${primeiroNome(ctx.perfil.nome)})` : `Ficou sem dono (por ${primeiroNome(ctx.perfil.nome)})`, por: ctx.perfil.id, por_nome: ctx.perfil.nome });
      avisar(novo ? `Agora quem atende é ${nomeDe(novo)}.` : 'A conversa ficou sem dono.');
      desenharLista(); carregarMensagens(); window.dispatchEvent(new Event('mentorei:conversas'));
    });
    $('#cv-concluir').addEventListener('click', async () => {
      const concluir = c.situacao !== 'concluida';
      const mud = concluir ? { situacao: 'concluida', concluida_em: new Date().toISOString(), concluida_por: ctx.perfil.id, esperando: false } : { situacao: 'aberta', concluida_em: null, concluida_por: null };
      const { error } = await sb.from('conversas').update(mud).eq('id', c.id);
      if (error) { avisar(explicarErro(error), true); return; }
      Object.assign(c, mud);
      avisar(concluir ? 'Conversa concluída. Se o cliente escrever de novo, ela volta sozinha.' : 'Conversa reaberta.');
      await carregarLista(); desenharLista(); desenharCabeca(); carregarMensagens(true); window.dispatchEvent(new Event('mentorei:conversas'));
    });
    desenharEscrever();
  }

  async function carregarMensagens(rolar = false) {
    const c = st.aberta; if (!c) return;
    const { data, error } = await sb.from('mensagens').select('*').eq('conversa_id', c.id).order('em', { ascending: false }).limit(300);
    if (error) { $('#cv-msgs').innerHTML = `<div class="aviso erro">${esc(explicarErro(error))}</div>`; return; }
    const msgs = (data || []).reverse();
    const assin = msgs.map((m) => [m.id, m.status, m.midia && (m.midia.caminho || m.midia.falhou), m.transcricao].join('|')).join(';');
    if (assin === st.assinatura) return;
    st.assinatura = assin; st.msgs = msgs;
    const caixa = $('#cv-msgs'); if (!caixa) return;
    const perto = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 120;
    caixa.innerHTML = msgs.length ? msgs.map(htmlMensagem).join('') : '<p class="apagado peq">Nenhuma mensagem ainda.</p>';
    const descer = rolar || perto;
    caixa.querySelectorAll('[data-arq]').forEach(async (alvo) => {
      const u = await linkArquivo(alvo.dataset.arq);
      if (!u) { alvo.outerHTML = '<span class="peq apagado">arquivo indisponível</span>'; return; }
      // foto e vídeo mudam a altura quando terminam de carregar: desce de novo para a última mensagem continuar à vista
      if (descer && alvo.tagName !== 'A') alvo.addEventListener(alvo.tagName === 'IMG' ? 'load' : 'loadedmetadata', () => { caixa.scrollTop = caixa.scrollHeight; }, { once: true });
      if (alvo.tagName === 'A') alvo.href = u; else alvo.src = u;
    });
    caixa.querySelectorAll('[data-vel]').forEach((s) => s.addEventListener('change', () => { const a = s.closest('.cv-audio').querySelector('audio'); if (a) a.playbackRate = Number(s.value); }));
    if (rolar || perto) caixa.scrollTop = caixa.scrollHeight;
  }

  function htmlMensagem(m) {
    const hora = `${dataBR(m.em) === dataBR(new Date().toISOString()) ? '' : `${dataBR(m.em).slice(0, 5)} `}${horaBR(m.em)}`;
    if (m.direcao === 'sistema') return `<div class="cv-sis">${esc(m.texto)} · ${esc(hora)}</div>`;
    if (m.direcao === 'nota') return `<div class="cv-nota"><b>Nota interna · ${esc(primeiroNome(m.por_nome || ''))}, ${esc(hora)}</b> <span class="apagado">(o cliente não vê)</span><div>${esc(m.texto || '')}</div></div>`;
    const md = m.midia || {};
    let corpo = '';
    if (md.pendente) corpo += '<div class="peq apagado">⏳ Baixando o arquivo…</div>';
    else if (md.falhou) corpo += '<div class="peq apagado">Não consegui baixar o arquivo da Meta.</div>';
    else if (md.caminho) {
      if (m.tipo === 'imagem' || m.tipo === 'figurinha') corpo += `<a data-arq="${esc(md.caminho)}" target="_blank" rel="noopener"><img class="cv-img" data-arq="${esc(md.caminho)}" alt="Foto enviada"></a>`;
      else if (m.tipo === 'audio') corpo += `<div class="cv-audio"><audio controls preload="none" data-arq="${esc(md.caminho)}"></audio><label class="peq">velocidade <select data-vel data-busca="nao"><option value="1">1×</option><option value="1.5">1,5×</option><option value="2">2×</option></select></label></div>`;
      else if (m.tipo === 'video') corpo += `<video class="cv-img" controls preload="none" data-arq="${esc(md.caminho)}"></video>`;
      else corpo += `<a class="cv-doc" data-arq="${esc(md.caminho)}" target="_blank" rel="noopener">📄 ${esc(md.nome || 'Baixar o arquivo')}</a>`;
    }
    if (m.tipo === 'audio' && m.transcricao) corpo += `<div class="cv-transc"><b>Transcrição:</b> ${esc(m.transcricao)}</div>`;
    if (m.texto && m.tipo !== 'reacao') corpo += `<div class="cv-texto">${esc(m.texto)}</div>`;
    if (m.tipo === 'reacao') corpo += `<div class="cv-texto">Reagiu com ${esc(m.texto || '')}</div>`;
    if (m.tipo === 'outro' && !m.texto) corpo += '<div class="peq apagado">Mensagem que a plataforma ainda não mostra (abra no celular).</div>';
    const status = m.direcao === 'saida' ? ({ enviando: '…', enviada: '✓', entregue: '✓✓', lida: '<span class="cv-lida">✓✓</span>', erro: '<span class="cv-erro">⚠ não foi</span>' }[m.status] || '') : '';
    return `<div class="cv-msg ${m.direcao === 'entrada' ? 'entra' : 'sai'}">${corpo || '<div class="peq apagado">(vazia)</div>'}
      <div class="cv-rodape">${m.direcao === 'saida' && m.por_nome ? `${esc(primeiroNome(m.por_nome))} · ` : ''}${esc(hora)} ${status}</div>
      ${m.status === 'erro' && m.erro ? `<div class="cv-erro peq">${esc(m.erro)}</div>` : ''}</div>`;
  }

  function desenharEscrever() {
    const c = st.aberta; const canal = canais.get(c.canal_id) || {};
    const aberta = R.janelaAberta(c.cliente_em);
    const box = $('#cv-escrever');
    const podeTexto = aberta || st.modoNota;
    box.innerHTML = `
      <div class="linha cv-botoes">
        <button type="button" class="cv-chip" id="cv-modelos-prontos"${podeTexto ? '' : ' disabled'}>Modelos prontos</button>
        <label class="cv-chip${aberta && !st.modoNota ? '' : ' desligado'}"><input type="file" id="cv-arquivo" hidden${aberta && !st.modoNota ? '' : ' disabled'}>Anexar arquivo</label>
        <button type="button" class="cv-chip${st.modoNota ? ' atual' : ''}" id="cv-nota">${st.modoNota ? '✓ Nota interna' : 'Nota interna'}</button>
        ${canal.tipo === 'whatsapp' && !aberta ? '<button type="button" class="btn pri peq" id="cv-modelo-meta">Mandar um modelo aprovado</button>' : ''}
      </div>
      <div class="cv-caixa${st.modoNota ? ' nota' : ''}">
        <label style="flex:1"><span class="sr-only">Mensagem</span><textarea id="cv-texto" rows="2" placeholder="${st.modoNota ? 'Nota interna: só a equipe vê' : podeTexto ? `Escreva a resposta${c.nome ? ` para ${esc(primeiroNome(c.nome))}` : ''} (Enter manda, Shift+Enter pula linha)` : 'Fora da janela de 24 horas'}"${podeTexto ? '' : ' disabled'}></textarea></label>
        <button class="btn pri" type="button" id="cv-mandar"${podeTexto ? '' : ' disabled'}>${st.modoNota ? 'Guardar' : 'Enviar'}</button>
      </div>
      <div id="cv-anexo" class="peq"></div>`;
    const texto = $('#cv-texto');
    if (podeTexto) texto.value = st.rascunho || '';
    texto.addEventListener('input', () => { st.rascunho = texto.value; });
    texto.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); mandar(); } });
    $('#cv-mandar').addEventListener('click', () => mandar());
    $('#cv-nota').addEventListener('click', () => { st.modoNota = !st.modoNota; desenharEscrever(); $('#cv-texto').focus(); });
    $('#cv-modelos-prontos').addEventListener('click', () => modelosProntos(ctx, c, empresas.get(c.empresa_id), (t) => { texto.value = st.rascunho = t; texto.focus(); }));
    const arq = $('#cv-arquivo');
    arq.addEventListener('change', () => { const f = arq.files[0]; $('#cv-anexo').innerHTML = f ? `📎 ${esc(f.name)} <button type="button" class="btn peq" id="cv-tirar">Tirar</button> <span class="apagado">(o texto vai como legenda)</span>` : ''; const t = $('#cv-tirar'); if (t) t.addEventListener('click', () => { arq.value = ''; $('#cv-anexo').innerHTML = ''; }); });
    const bm = $('#cv-modelo-meta');
    if (bm) bm.addEventListener('click', () => modeloAprovado(ctx, c, () => carregarMensagens(true)));
  }

  async function mandar() {
    if (st.enviando) return;
    const c = st.aberta; const t = $('#cv-texto'); const texto = t.value.trim();
    const arqEl = $('#cv-arquivo'); const arquivo = arqEl && arqEl.files && arqEl.files[0];
    if (!texto && !arquivo) return;
    st.enviando = true; $('#cv-mandar').disabled = true;
    try {
      if (st.modoNota) {
        const { error } = await sb.from('mensagens').insert({ conversa_id: c.id, direcao: 'nota', texto, por: ctx.perfil.id, por_nome: ctx.perfil.nome });
        if (error) throw error;
        t.value = ''; st.rascunho = '';
      } else {
        let arq = null;
        if (arquivo) {
          const tipo = arquivo.type === 'image/jpeg' || arquivo.type === 'image/png' ? 'imagem' : arquivo.type.startsWith('audio/') ? 'audio' : arquivo.type === 'video/mp4' ? 'video' : 'documento';
          if (arquivo.size > LIMITE_ARQUIVO[tipo] * 1024 * 1024) { avisar(`Arquivo grande demais: a Meta aceita até ${LIMITE_ARQUIVO[tipo]} MB para ${tipo === 'documento' ? 'documento' : tipo}.`, true); return; }
          const nome = arquivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-80) || 'arquivo';
          const caminho = `${c.id}/saida/${crypto.randomUUID().slice(0, 8)}-${nome}`;
          $('#cv-anexo').textContent = 'Enviando o arquivo…';
          const up = await sb.storage.from('conversas').upload(caminho, arquivo, { contentType: arquivo.type || 'application/octet-stream' });
          if (up.error) throw up.error;
          arq = { caminho, nome: arquivo.name, mime: arquivo.type || 'application/octet-stream' };
        }
        const r = await api('/api/conversa', { acao: 'enviar', conversa_id: c.id, texto, arquivo: arq });
        if (!r.ok) {
          avisar(r.mensagem || 'Não foi possível enviar.', true);
          if (r.janela) { c.cliente_em = c.cliente_em || null; desenharCabeca(); await carregarMensagens(true); }
          if (!r.guardada) return;
        }
        t.value = ''; st.rascunho = ''; if (arqEl) arqEl.value = ''; $('#cv-anexo').innerHTML = '';
        c.esperando = false; c.nao_lidas = 0; c.ultima_direcao = 'saida'; c.ultima_em = new Date().toISOString(); c.ultima_previa = R.previaDe(r.guardada || { texto });
        if (!c.responsavel_id) { c.responsavel_id = ctx.perfil.id; desenharCabeca(); }
        window.dispatchEvent(new Event('mentorei:conversas'));
      }
      await carregarMensagens(true); desenharLista();
    } catch (e) {
      avisar(explicarErro(e), true);
    } finally {
      st.enviando = false; const b = $('#cv-mandar'); if (b) b.disabled = false;
    }
  }

  // ---------- ficha do cliente ----------
  async function desenharFicha() {
    const c = st.aberta; const box = $('#cv-ficha'); if (!c || !box) return;
    const canal = canais.get(c.canal_id) || {};
    const e = empresas.get(c.empresa_id);
    const [rc, ro, rh] = await Promise.all([
      c.contato_id ? sb.from('contatos').select('id, nome, cargo, email, whatsapp, decisor').eq('id', c.contato_id).maybeSingle() : { data: null },
      c.empresa_id ? sb.from('oportunidades').select('id, titulo, etapa, valor, responsavel_id, criado_em, fechado_em, perdido_em, proximo_contato_em, proximo_contato_obs').eq('empresa_id', c.empresa_id) : { data: [] },
      c.oportunidade_id || c.empresa_id ? sb.from('interacoes').select('tipo, texto, quando').or([c.oportunidade_id ? `oportunidade_id.eq.${c.oportunidade_id}` : null, c.empresa_id ? `empresa_id.eq.${c.empresa_id}` : null].filter(Boolean).join(',')).not('tipo', 'in', '(sistema,etapa)').order('quando', { ascending: false }).limit(6) : { data: [] },
    ]);
    const contato = rc.data; const ops = ro.data || [];
    const op = ops.find((o) => o.id === c.oportunidade_id) || R.oportunidadeDaConversa(ops);
    const sit = e ? situacao.get(e.id) : null;
    const etapas = R.ORDEM_ETAPAS.slice(1);
    box.innerHTML = `
      <div class="cv-bloco"><div class="cv-rot">CONTATO</div><b>${esc((contato && contato.nome) || c.nome || 'Sem nome')}</b>
        <div class="peq apagado">${[contato && contato.cargo, c.telefone ? R.foneBonito(c.telefone) : null, contato && contato.email].filter(Boolean).map(esc).join(' · ') || esc(R.nomeCanal(canal.tipo))}</div></div>
      <div class="cv-bloco cv-emp"><div class="cv-rot">EMPRESA</div>
        ${e ? `<a href="#/vendas/empresa/${e.id}"><b>${esc(e.nome)}</b></a>${sit && SITUACOES[sit] ? ` <span class="${SITUACOES[sit][1]}">${SITUACOES[sit][0]}</span>` : ''}
          <div class="peq apagado">${[e.sistema, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).map(esc).join(' · ')}</div>`
        : '<p class="peq apagado" style="margin:4px 0 8px">Esta conversa ainda não está ligada a um cliente.</p>'}
        <button class="btn peq mt" type="button" id="cv-ligar">${e ? 'Trocar o cliente' : 'Ligar a um cliente'}</button></div>
      <div class="cv-bloco"><div class="cv-rot">OPORTUNIDADE</div>
        ${op ? `<div class="cv-etapas">${etapas.map((k) => `<span class="${R.ORDEM_ETAPAS.indexOf(k) <= R.ORDEM_ETAPAS.indexOf(op.etapa) ? 'feita' : ''}" title="${esc(NOME_ETAPA[k])}"></span>`).join('')}</div>
          <a href="#/vendas/oportunidade/${op.id}"><b>${esc(NOME_ETAPA[op.etapa] || op.etapa)}</b> · ${esc(op.titulo)}</a>${op.valor ? `<div class="peq apagado">${dinheiro(op.valor)}</div>` : ''}`
        : e ? '<p class="peq apagado" style="margin:4px 0">Nenhuma oportunidade aberta.</p><button class="btn peq" type="button" id="cv-criar-op">Criar oportunidade</button>' : '<p class="peq apagado" style="margin:4px 0">Ligue a um cliente primeiro.</p>'}</div>
      <div class="cv-bloco cv-acoes">
        <button class="btn" type="button" id="cv-reuniao">Marcar reunião com Meet</button>
        ${op ? `<a class="btn" href="#/vendas/oportunidade/${op.id}">Gerar proposta com a IA</a>` : ''}
      </div>
      <div class="cv-bloco"><div class="cv-rot">HISTÓRICO COM A MENTOREI</div>
        ${(rh.data || []).length ? rh.data.map((h) => `<div class="cv-hist"><span class="peq apagado">${esc(dataBR(h.quando))}</span> ${esc(R.cortar(h.texto, 110))}</div>`).join('') : '<p class="peq apagado">Nada registrado ainda.</p>'}</div>`;
    box.querySelector('#cv-ligar').addEventListener('click', () => ligarCliente(ctx, c, canal, equipe, async () => { await carregarLista(); const n = st.lista.find((x) => x.id === c.id); if (n) Object.assign(c, n); else { const { data } = await sb.from('conversas').select(CAMPOS).eq('id', c.id).maybeSingle(); if (data) Object.assign(c, data); } if (c.empresa_id && !empresas.has(c.empresa_id)) { const { data: em } = await sb.from('empresas').select('id, nome, razao_social, sistema, cidade, uf').eq('id', c.empresa_id).maybeSingle(); if (em) empresas.set(em.id, em); } desenharLista(); desenharCabeca(); carregarMensagens(true); desenharFicha(); }));
    const co = box.querySelector('#cv-criar-op');
    if (co) co.addEventListener('click', async () => {
      const { data, error } = await sb.from('oportunidades').insert({ empresa_id: e.id, titulo: `${R.nomeCanal(canal.tipo)} · ${c.nome || 'contato'}`, etapa: 'novo', origem: R.nomeCanal(canal.tipo), responsavel_id: c.responsavel_id || ctx.perfil.id, contato_id: c.contato_id || null, criado_por: ctx.perfil.id }).select('id').single();
      if (error) { avisar(explicarErro(error), true); return; }
      await sb.from('conversas').update({ oportunidade_id: data.id }).eq('id', c.id);
      c.oportunidade_id = data.id; avisar('Oportunidade criada em Contato novo.'); desenharFicha();
    });
    box.querySelector('#cv-reuniao').addEventListener('click', async () => {
      const { carregarAgenda } = await import('./agenda-dados.js');
      const { abrirFormReuniao } = await import('./agenda-semana.js');
      abrirFormReuniao(ctx, await carregarAgenda(ctx), { titulo: `${e ? `${e.nome} · ` : ''}${c.nome || 'Conversa'}`, convidados: contato && contato.email ? [contato.email] : [] }, async (r) => {
        if (r && op) await sb.from('interacoes').insert({ oportunidade_id: op.id, contato_id: c.contato_id || null, tipo: 'reuniao', por: ctx.perfil.id, texto: `Reunião marcada: ${r.titulo} · ${dataBR(r.dia)} ${String(r.hora_inicio).slice(0, 5)}${r.meet_link ? ` · ${r.meet_link}` : ''}` });
        if (r && r.meet_link) {
          const t = $('#cv-texto');
          if (t && !t.disabled) { t.value = st.rascunho = `Combinado! Nossa conversa fica para ${dataBR(r.dia)} às ${String(r.hora_inicio).slice(0, 5)}. O link da sala: ${r.meet_link}`; t.focus(); avisar('Reunião marcada. Deixei a mensagem com o link pronta para você mandar.'); }
        }
        desenharFicha();
      });
    });
  }

  // ---------- começo e atualização ----------
  await carregarLista();
  if (est.filtro === 'minhas' && !st.lista.some((c) => c.responsavel_id === ctx.perfil.id) && st.lista.length) est.filtro = 'todas';
  desenharLista();
  if (idInicial) await abrirConversa(idInicial);
  else { const primeira = st.lista.find(passa); if (primeira && window.matchMedia('(min-width: 1100px)').matches) { history.replaceState(null, '', `#/conversas/${primeira.id}`); await abrirConversa(primeira.id); } }
  st.timer = setInterval(async () => {
    if (document.hidden) return;
    const antes = JSON.stringify(st.lista.map((c) => [c.id, c.ultima_em, c.nao_lidas, c.responsavel_id]));
    await carregarLista();
    if (JSON.stringify(st.lista.map((c) => [c.id, c.ultima_em, c.nao_lidas, c.responsavel_id])) !== antes) desenharLista();
    if (st.aberta) {
      const n = st.lista.find((x) => x.id === st.aberta.id);
      if (n && n.cliente_em !== st.aberta.cliente_em) { Object.assign(st.aberta, n); desenharCabeca(); }
      await carregarMensagens();
      if (n && n.nao_lidas) { n.nao_lidas = 0; st.aberta.nao_lidas = 0; api('/api/conversa', { acao: 'lida', conversa_id: n.id }); desenharLista(); }
    }
  }, 7000);
  return { sair: () => clearInterval(st.timer) };
}

// ---------- modelos de mensagem da plataforma (Vendas › Modelos de mensagem, canal WhatsApp) ----------
async function modelosProntos(ctx, c, e, usar) {
  const { data } = await sb.from('modelos_mensagem').select('id, nome, texto, publico').eq('canal', 'whatsapp').order('ordem').order('nome');
  const lista = data || [];
  const j = janela('Modelos prontos', lista.length ? `<p class="peq apagado">Clique para pôr na caixa de texto. Dá para mudar antes de mandar. Os modelos ficam em Vendas › Modelos de mensagem.</p>
    <div class="cv-modelos">${lista.map((m) => `<button type="button" class="cv-modelo" data-m="${m.id}"><b>${esc(m.nome)}</b><span class="peq apagado">${esc(R.cortar(m.texto, 140))}</span></button>`).join('')}</div>`
    : '<p>Nenhum modelo de WhatsApp ainda. Crie em <a href="#/vendas/modelos">Vendas › Modelos de mensagem</a>.</p>', { largura: 620 });
  j.corpo.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-m]'); if (!b) return;
    const m = lista.find((x) => x.id === b.dataset.m);
    const texto = String(m.texto || '').replace(/\{contato\}/g, primeiroNome(c.nome || '')).replace(/\{empresa\}/g, e ? e.nome : '').replace(/\{responsavel\}/g, primeiroNome(ctx.perfil.nome)).replace(/\{servico\}|\{valor\}/g, '').replace(/^Olá, !/, 'Olá!');
    usar(texto); j.fechar();
  });
}

// ---------- modelo aprovado pela Meta (fora da janela de 24 horas, só WhatsApp) ----------
async function modeloAprovado(ctx, c, depois) {
  const j = janela('Mandar um modelo aprovado', '<p class="apagado">Buscando os modelos aprovados na Meta…</p>', { largura: 640 });
  const r = await api('/api/conversa', { acao: 'modelos' });
  if (!r.ok) { j.corpo.innerHTML = `<div class="aviso erro">${esc(r.mensagem || 'Não consegui buscar os modelos.')}</div>`; return; }
  const modelos = (r.modelos || []).filter((m) => m.simples);
  if (!modelos.length) { j.corpo.innerHTML = '<p>Nenhum modelo aprovado que a plataforma consiga mandar ainda. Os modelos são criados no WhatsApp Manager da Meta (categoria Marketing ou Utilidade) e a Meta aprova em algumas horas.</p>'; return; }
  j.corpo.innerHTML = `<p class="peq apagado">Fora da janela de 24 horas, o WhatsApp só deixa a empresa mandar um modelo aprovado pela Meta. Modelo de marketing custa por mensagem entregue.</p>
    <div class="campo"><label for="cv-mod">Modelo</label><select id="cv-mod" data-busca="nao">${modelos.map((m, i) => `<option value="${i}">${esc(m.nome)} (${esc(m.categoria === 'MARKETING' ? 'marketing' : m.categoria === 'UTILITY' ? 'utilidade' : m.categoria.toLowerCase())})</option>`).join('')}</select></div>
    <div id="cv-mod-campos"></div><div class="cv-previa" id="cv-mod-previa"></div>
    <div class="linha mt"><button class="btn pri" type="button" id="cv-mod-mandar">Mandar</button><button class="btn" type="button" data-fechar>Cancelar</button></div>`;
  const sel = j.corpo.querySelector('#cv-mod');
  const montar = () => {
    const m = modelos[Number(sel.value)];
    j.corpo.querySelector('#cv-mod-campos').innerHTML = Array.from({ length: m.variaveis }, (_, i) => `<div class="campo"><label for="cv-v${i}">Campo {{${i + 1}}}</label><input type="text" id="cv-v${i}" value="${i === 0 ? esc(primeiroNome(c.nome || '')) : ''}"></div>`).join('');
    const previa = () => { let t = m.texto; for (let i = 0; i < m.variaveis; i += 1) t = t.split(`{{${i + 1}}}`).join(j.corpo.querySelector(`#cv-v${i}`).value || `{{${i + 1}}}`); j.corpo.querySelector('#cv-mod-previa').textContent = t; return t; };
    j.corpo.querySelectorAll('#cv-mod-campos input').forEach((x) => x.addEventListener('input', previa));
    previa();
    return previa;
  };
  let previa = montar();
  sel.addEventListener('change', () => { previa = montar(); });
  j.corpo.querySelector('#cv-mod-mandar').addEventListener('click', async (ev) => {
    const m = modelos[Number(sel.value)];
    const variaveis = Array.from({ length: m.variaveis }, (_, i) => j.corpo.querySelector(`#cv-v${i}`).value.trim());
    if (variaveis.some((v) => !v)) { avisar('Preencha todos os campos do modelo.', true); return; }
    ev.currentTarget.disabled = true;
    const s = await api('/api/conversa', { acao: 'modelo', conversa_id: c.id, nome: m.nome, idioma: m.idioma, variaveis, texto: previa() });
    if (!s.ok) { avisar(s.mensagem || 'A Meta não aceitou.', true); ev.currentTarget.disabled = false; return; }
    avisar('Modelo enviado. Quando a pessoa responder, a conversa abre de novo por 24 horas.');
    j.fechar(); depois();
  });
}

// ---------- ligar a conversa a um cliente ----------
async function ligarCliente(ctx, c, canal, equipe, depois) {
  const j = janela('Ligar a um cliente', '<p class="apagado">Carregando os clientes…</p>', { largura: 640 });
  const re = await lerTudo(() => sb.from('empresas').select('id, nome, razao_social, sistema, cidade, uf').order('nome'));
  const todas = re.data || [];
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  let escolhida = null;
  j.corpo.innerHTML = `
    <div class="campo"><label for="cv-lc-busca">Procure a empresa</label><input type="search" id="cv-lc-busca" placeholder="Nome, razão social ou cidade" autocomplete="off"></div>
    <div id="cv-lc-lista" class="cv-lc-lista"></div>
    <details class="mt"><summary>É uma empresa nova</summary><div class="campo mt"><label for="cv-lc-nova">Nome da empresa nova</label><input type="text" id="cv-lc-nova" placeholder="Ex.: Cooperativa Exemplo"></div></details>
    <div class="grade mt" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="campo"><label for="cv-lc-nome">Nome da pessoa</label><input type="text" id="cv-lc-nome" value="${esc(c.nome || '')}"></div>
      <div class="campo"><label for="cv-lc-cargo">Cargo (se souber)</label><input type="text" id="cv-lc-cargo"></div></div>
    <label class="peq mt" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cv-lc-op" checked> Criar oportunidade em <b>Contato novo</b> se a empresa não tiver nenhuma aberta</label>
    <div class="linha mt"><button class="btn pri" type="button" id="cv-lc-salvar">Ligar</button><button class="btn" type="button" data-fechar>Cancelar</button></div>`;
  const lista = j.corpo.querySelector('#cv-lc-lista');
  const desenhar = () => {
    const t = norm(j.corpo.querySelector('#cv-lc-busca').value);
    const achadas = t.length < 2 ? [] : todas.filter((e) => norm(`${e.nome} ${e.razao_social || ''} ${e.cidade || ''}`).includes(t)).slice(0, 12);
    lista.innerHTML = achadas.map((e) => `<button type="button" class="cv-lc-item${escolhida && escolhida.id === e.id ? ' atual' : ''}" data-e="${e.id}"><b>${esc(e.nome)}</b> <span class="peq apagado">${[e.sistema, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).map(esc).join(' · ')}</span></button>`).join('')
      || (t.length >= 2 ? '<p class="peq apagado">Nenhuma empresa com esse nome. Se for nova, abra "É uma empresa nova".</p>' : '');
  };
  j.corpo.querySelector('#cv-lc-busca').addEventListener('input', desenhar);
  lista.addEventListener('click', (ev) => { const b = ev.target.closest('[data-e]'); if (!b) return; escolhida = todas.find((e) => e.id === b.dataset.e); desenhar(); });
  j.corpo.querySelector('#cv-lc-salvar').addEventListener('click', async (ev) => {
    const nova = j.corpo.querySelector('#cv-lc-nova').value.trim();
    if (!escolhida && !nova) { avisar('Escolha a empresa na lista ou escreva o nome da empresa nova.', true); return; }
    const botao = ev.currentTarget; botao.disabled = true;
    try {
      let empresa = escolhida;
      if (!empresa) {
        const { data, error } = await sb.from('empresas').insert({ nome: nova, origem: R.nomeCanal(canal.tipo) }).select('id, nome, sistema').single();
        if (error) throw /duplicate|unique/i.test(error.message || '') ? new Error('Já existe uma empresa com esse nome: procure na lista.') : error;
        empresa = data;
      }
      // contato: o do número, se já existe nesta empresa; senão um novo com o WhatsApp da conversa
      let contatoId = null;
      const nomePessoa = j.corpo.querySelector('#cv-lc-nome').value.trim() || c.nome || 'Contato';
      const { data: cs } = await sb.from('contatos').select('id, whatsapp').eq('empresa_id', empresa.id);
      const igual = c.telefone ? (cs || []).find((x) => R.chaveFone(x.whatsapp) === R.chaveFone(c.telefone)) : null;
      if (igual) contatoId = igual.id;
      else {
        const { data: novo, error } = await sb.from('contatos').insert({ empresa_id: empresa.id, nome: nomePessoa, cargo: j.corpo.querySelector('#cv-lc-cargo').value.trim() || null, whatsapp: c.telefone ? R.foneBonito(c.telefone) : null, observacoes: `Veio pelo ${R.nomeCanal(canal.tipo)}${canal.tipo !== 'whatsapp' && c.nome ? ` (${c.nome})` : ''}`, criado_por: ctx.perfil.id }).select('id').single();
        if (error) throw error;
        contatoId = novo.id;
      }
      // oportunidade e dono do cliente (mesma regra do servidor)
      const [{ data: ops }, { data: cfg }] = await Promise.all([
        sb.from('oportunidades').select('id, etapa, responsavel_id, criado_em, fechado_em, perdido_em').eq('empresa_id', empresa.id),
        sb.from('configuracoes').select('valor').eq('chave', 'prospeccao').maybeSingle(),
      ]);
      const dono = R.escolherDono({ oportunidades: ops || [], empresa, responsaveisPorSistema: (cfg && cfg.valor && cfg.valor.responsaveis) || {} });
      let op = R.oportunidadeDaConversa(ops || []);
      if (!op && j.corpo.querySelector('#cv-lc-op').checked) {
        const { data, error } = await sb.from('oportunidades').insert({ empresa_id: empresa.id, titulo: `${R.nomeCanal(canal.tipo)} · ${nomePessoa}`, etapa: 'novo', origem: R.nomeCanal(canal.tipo), responsavel_id: c.responsavel_id || dono || ctx.perfil.id, contato_id: contatoId, criado_por: ctx.perfil.id }).select('id').single();
        if (error) throw error;
        op = data;
      }
      const resp = c.responsavel_id || dono || null;
      const { error } = await sb.from('conversas').update({ empresa_id: empresa.id, contato_id: contatoId, oportunidade_id: op ? op.id : null, responsavel_id: resp }).eq('id', c.id);
      if (error) throw error;
      await sb.from('mensagens').insert({ conversa_id: c.id, direcao: 'sistema', texto: `Ligada a ${empresa.nome}${resp && resp !== c.responsavel_id ? ` · quem atende: ${primeiroNome((equipe.find((p) => p.id === resp) || {}).nome || '')}` : ''} (por ${primeiroNome(ctx.perfil.nome)})`, por: ctx.perfil.id, por_nome: ctx.perfil.nome });
      avisar(`Pronto: a conversa ficou ligada a ${empresa.nome}.`);
      j.fechar(); depois();
    } catch (e) {
      avisar(explicarErro(e), true); botao.disabled = false;
    }
  });
}

// =====================================================================================================================
// Canais e como ligar
async function telaCanais(ctx, el) {
  el.innerHTML = '<p class="carregando">Conferindo o que está ligado…</p>';
  const [s, rc] = await Promise.all([api('/api/conversa', { acao: 'situacao' }), sb.from('canais_mensagem').select('*').order('criado_em')]);
  const canais = rc.data || [];
  const est2 = (s && s.estado) || {};
  const ok = (v) => (v ? '<span class="selo ok">ligado</span>' : '<span class="selo alerta">falta</span>');
  const copiar = (id, valor) => `<div class="cv-copiar"><code id="${id}">${esc(valor || '')}</code><button class="btn peq" type="button" data-copiar="${id}">Copiar</button></div>`;
  el.innerHTML = `
    <div class="cab"><div><p class="peq"><a href="#/conversas">‹ Conversas</a></p><h1>Canais e como ligar</h1>
      <p class="sub">WhatsApp pela API oficial da Meta, Instagram Direct e Messenger. Tudo chega em Comercial › Conversas.</p></div></div>
    ${!s.ok ? `<div class="aviso erro">${esc(s.mensagem || 'Não consegui falar com o servidor.')}</div>` : ''}
    <div class="grade" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
      <div class="cartao"><h3>Situação</h3>
        <div class="cv-sit"><span>Token da Meta (WHATSAPP_TOKEN)</span>${ok(s.whatsapp)}</div>
        <div class="cv-sit"><span>Chave secreta do app (META_APP_SECRET)</span>${ok(s.segredo)}</div>
        <div class="cv-sit"><span>ID da conta do WhatsApp (WHATSAPP_CONTA_ID)</span>${ok(s.conta)}</div>
        <div class="cv-sit"><span>Transcrição dos áudios (OPENAI_API_KEY)</span>${s.transcricao ? '<span class="selo ok">ligada</span>' : '<span class="selo neutro">desligada</span>'}</div>
        <p class="peq apagado mt">${est2.ultima_chegada_em ? `Última mensagem recebida: ${esc(dataBR(est2.ultima_chegada_em))} ${esc(horaBR(est2.ultima_chegada_em))}.` : 'Nenhuma mensagem recebida ainda.'}
          ${est2.verificado_em ? ` A Meta conferiu o endereço em ${esc(dataBR(est2.verificado_em))}.` : ''}</p>
        ${est2.ignorado_em && !s.segredo ? `<div class="aviso erro peq">A Meta mandou mensagens em ${esc(dataBR(est2.ignorado_em))}, mas a plataforma não guardou: ${esc(est2.motivo || '')}</div>` : ''}
        ${est2.ultimo_erro ? `<div class="aviso erro peq">Último erro (${esc(dataBR(est2.ultimo_erro_em))}): ${esc(est2.ultimo_erro)}</div>` : ''}
      </div>
      <div class="cartao"><h3>Para colar no app da Meta</h3>
        <p class="peq apagado">Em Webhooks do app (WhatsApp e Página/Instagram):</p>
        <div class="campo"><label>URL de retorno de chamada (Callback URL)</label>${copiar('cv-url', s.webhook)}</div>
        <div class="campo"><label>Verificar token (Verify token)</label>${copiar('cv-tok', s.verificacao)}</div>
        <p class="peq apagado">Campos para assinar: <b>messages</b> (WhatsApp) e <b>messages, message_echoes, messaging_referrals</b> (Página e Instagram).</p>
      </div>
    </div>

    <div class="cartao mt"><div class="linha"><h3 style="flex:1">Canais ligados</h3></div>
      ${canais.length ? `<div class="tabela"><table><thead><tr><th>Canal</th><th>Nome</th><th>Número ou perfil</th><th>Recebendo</th></tr></thead><tbody>${canais.map((c) => `<tr>
        <td>${seloCanal(c.tipo)}</td><td><input type="text" class="cv-nome-canal" data-canal="${c.id}" value="${esc(c.nome)}" aria-label="Nome do canal"></td><td>${esc(c.tipo === 'whatsapp' ? R.foneBonito(c.exibicao) || c.externo_id : c.exibicao || c.externo_id)}</td>
        <td><label class="peq"><input type="checkbox" data-ativo="${c.id}"${c.ativo ? ' checked' : ''}> ${c.ativo ? 'sim' : 'parado'}</label></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="apagado">Nenhum canal ainda. O número do WhatsApp entra sozinho na primeira mensagem que chegar, ou pelo botão abaixo.</p>'}
      <div class="linha mt">
        <button class="btn" type="button" id="cv-add-num">+ Número do WhatsApp</button>
        <button class="btn" type="button" id="cv-paginas">Procurar páginas do Facebook e Instagram</button>
        ${s.conta ? '<button class="btn" type="button" id="cv-assinar">Ligar os avisos da conta do WhatsApp</button>' : ''}
        <button class="btn" type="button" id="cv-processar">Baixar de novo arquivos que falharam</button>
      </div>
      <div id="cv-paginas-lista" class="mt"></div>
    </div>

    <div class="cartao mt cv-passos"><h3>Como ligar, passo a passo</h3>
      <ol>
        <li><b>Conta de empresa da Meta verificada.</b> Em business.facebook.com → Configurações → Central de segurança → Verificação da empresa, com um dos CNPJs da Mentorei. A mesma das Aprovações.</li>
        <li><b>O número do WhatsApp.</b> Um número que NÃO esteja com o aplicativo do WhatsApp instalado (pode ser o chip novo da plataforma). No WhatsApp Manager → Números de telefone → Adicionar número. Ele recebe um código por SMS ou ligação.</li>
        <li><b>O app da Meta.</b> Em developers.facebook.com → Meus apps, o app da Mentorei → Adicionar produto → WhatsApp (e Messenger, para Página e Instagram).</li>
        <li><b>Webhooks.</b> No app → WhatsApp → Configuração → Webhook → Editar: cole a URL e o token do quadro "Para colar no app da Meta" → Verificar e salvar → em Campos do webhook, assine <b>messages</b>. Faça o mesmo em Messenger → Configurações (Página e Instagram).</li>
        <li><b>Chaves na Netlify</b> (o Claude abre a tela para você colar): WHATSAPP_TOKEN (token permanente do usuário do sistema, com as permissões whatsapp_business_messaging, whatsapp_business_management, pages_messaging, instagram_manage_messages e pages_manage_metadata), META_APP_SECRET (no app → Configurações → Básico → Chave secreta do aplicativo) e WHATSAPP_CONTA_ID (WhatsApp Manager → ID da conta).</li>
        <li><b>Aqui na plataforma:</b> "Ligar os avisos da conta do WhatsApp", depois "Procurar páginas do Facebook e Instagram" → Ligar. Mande um "oi" do seu celular para o número: ele aparece em Conversas.</li>
      </ol>
      <p class="peq apagado">Custos da Meta: responder dentro de 24 horas, 1.000 respostas grátis por mês em cada número; depois cerca de R$ 0,035 por resposta. Mensagem de campanha (modelo de marketing) cerca de R$ 0,32. Conversa que começa por um anúncio "clique para o WhatsApp" fica grátis por 7 dias. Transcrever áudio (opcional) custa poucos centavos por minuto.</p>
    </div>`;
  el.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(el.querySelector(`#${b.dataset.copiar}`).textContent); avisar('Copiado.'); } catch (_) { avisar('Não consegui copiar: selecione e copie à mão.', true); } }));
  el.querySelectorAll('[data-canal]').forEach((i) => i.addEventListener('change', async () => { const { error } = await sb.from('canais_mensagem').update({ nome: i.value.trim() || 'Canal' }).eq('id', i.dataset.canal); avisar(error ? explicarErro(error) : 'Nome guardado.', !!error); }));
  el.querySelectorAll('[data-ativo]').forEach((i) => i.addEventListener('change', async () => { const { error } = await sb.from('canais_mensagem').update({ ativo: i.checked }).eq('id', i.dataset.ativo); avisar(error ? explicarErro(error) : i.checked ? 'Canal recebendo de novo.' : 'Canal parado: as mensagens dele não entram.', !!error); }));
  el.querySelector('#cv-add-num').addEventListener('click', () => {
    const j = janela('Número do WhatsApp', `<p class="peq apagado">No WhatsApp Manager → Números de telefone, clique no número e copie o "ID do número de telefone" (só números).</p>
      <div class="campo"><label for="cv-num-id">ID do número de telefone</label><input type="text" id="cv-num-id" inputmode="numeric" placeholder="ex.: 123456789012345"></div>
      <div class="campo"><label for="cv-num-nome">Nome para a equipe</label><input type="text" id="cv-num-nome" placeholder="ex.: Mentorei Vendas"></div>
      <div class="linha mt"><button class="btn pri" type="button" id="cv-num-ok">Ligar</button><button class="btn" type="button" data-fechar>Cancelar</button></div>`, { largura: 520 });
    j.corpo.querySelector('#cv-num-ok').addEventListener('click', async () => {
      const r = await api('/api/conversa', { acao: 'numero', numero_id: j.corpo.querySelector('#cv-num-id').value.replace(/\D/g, ''), nome: j.corpo.querySelector('#cv-num-nome').value.trim() });
      avisar(r.mensagem || (r.ok ? 'Pronto.' : 'Não deu certo.'), !r.ok);
      if (r.ok) { j.fechar(); telaCanais(ctx, el); }
    });
  });
  el.querySelector('#cv-paginas').addEventListener('click', async () => {
    const alvo = el.querySelector('#cv-paginas-lista');
    alvo.innerHTML = '<p class="apagado">Procurando…</p>';
    const r = await api('/api/conversa', { acao: 'paginas' });
    if (!r.ok) { alvo.innerHTML = `<div class="aviso erro">${esc(r.mensagem || 'Não deu certo.')}</div>`; return; }
    alvo.innerHTML = (r.paginas || []).length ? r.paginas.map((p) => `<div class="cv-sit"><span><b>${esc(p.nome)}</b>${p.instagram ? ` · Instagram @${esc(p.instagram)}` : ' · sem Instagram ligado'}</span>${p.ligada ? '<span class="selo ok">ligada</span>' : `<button class="btn peq pri" type="button" data-pagina="${esc(p.id)}">Ligar</button>`}</div>`).join('')
      : '<p class="apagado">O token não enxerga nenhuma página. No Gerenciador de Negócios, dê ao usuário do sistema acesso à página do Facebook da Mentorei (e ao Instagram ligado a ela).</p>';
    alvo.querySelectorAll('[data-pagina]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const x = await api('/api/conversa', { acao: 'ligar_pagina', id: b.dataset.pagina });
      avisar(x.mensagem || (x.ok ? 'Pronto.' : 'Não deu certo.'), !x.ok);
      if (x.ok) telaCanais(ctx, el); else b.disabled = false;
    }));
  });
  const ass = el.querySelector('#cv-assinar');
  if (ass) ass.addEventListener('click', async () => { const r = await api('/api/conversa', { acao: 'assinar' }); avisar(r.mensagem || (r.ok ? 'Pronto.' : 'Não deu certo.'), !r.ok); });
  el.querySelector('#cv-processar').addEventListener('click', async () => { await api('/api/conversa', { acao: 'processar' }); avisar('Pedi para baixar de novo. Em alguns minutos os arquivos aparecem nas conversas.'); });
  return null;
}
