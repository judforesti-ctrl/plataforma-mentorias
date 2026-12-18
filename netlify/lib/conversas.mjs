// Conversas do Comercial (script 101): o que o servidor faz com a Meta. Receber (webhook), guardar arquivos, mandar mensagens.
// Variáveis na Netlify (nenhuma é obrigatória para a plataforma funcionar; sem elas a tela de Conversas explica o que falta):
//   WHATSAPP_TOKEN      token permanente do usuário do sistema da conta de empresa da Meta (o mesmo das Aprovações)
//   META_APP_SECRET     "Chave secreta do aplicativo" (Configurações do app → Básico): confere que o aviso veio mesmo da Meta
//   WHATSAPP_CONTA_ID   ID da conta do WhatsApp Business (para listar os modelos aprovados e ligar os avisos da conta)
//   META_TOKEN          opcional: token com as páginas do Facebook e o Instagram (sem ele, usa o WHATSAPP_TOKEN)
//   OPENAI_API_KEY      opcional: transcrição dos áudios (gpt-4o-mini-transcribe; TRANSCRICAO_MODELO troca o modelo)
// O token das páginas (Messenger e Instagram) fica na tabela integracoes, chave 'meta_paginas', que só o servidor lê.
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { env, supa, SITE, SUPABASE_URL, FUSO } from './google.mjs';
import * as R from '../../public/assets/conversas-regras.js';

const versao = () => env('WHATSAPP_API_VERSAO') || 'v26.0';
export const tokenWhats = () => env('WHATSAPP_TOKEN');
export const tokenMeta = () => env('META_TOKEN') || env('WHATSAPP_TOKEN');
export const URL_WEBHOOK = `${SITE}/api/meta-webhook`;
// palavra que a Meta pede para conferir o endereço do webhook: sai da chave do banco (não precisa criar variável nova)
export const tokenVerificacao = () => createHmac('sha256', env('SUPABASE_SECRET_KEY')).update('meta-webhook').digest('hex').slice(0, 32);
export const chaveFundo = () => createHmac('sha256', env('SUPABASE_SECRET_KEY')).update('conversas-fundo').digest('hex');
export const hojeBR = () => new Date().toLocaleDateString('sv-SE', { timeZone: FUSO });

export function assinaturaValida(corpo, cabecalho) {
  const segredo = env('META_APP_SECRET');
  if (!segredo) return false;
  const a = Buffer.from(`sha256=${createHmac('sha256', segredo).update(corpo).digest('hex')}`);
  const b = Buffer.from(String(cabecalho || ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- Meta ----------
export async function graph(caminho, { metodo = 'GET', corpo, token = tokenWhats() } = {}) {
  try {
    const r = await fetch(`https://graph.facebook.com/${versao()}/${caminho.replace(/^\//, '')}`, {
      method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const dados = await r.json().catch(() => ({}));
    return { ok: r.ok && !dados.error, status: r.status, dados };
  } catch (_) {
    return { ok: false, status: 0, dados: { error: { message: 'sem conexão com a Meta' } } };
  }
}
// erro da Meta → frase para a equipe
export function explicarErroMeta(d) {
  const e = (d && d.error) || {};
  const c = Number(e.code);
  if (c === 131047 || e.error_subcode === 2018278 || c === 10 && /window|janela/i.test(e.message || '')) return 'Passaram 24 horas desde a última mensagem do cliente. No WhatsApp, só dá para mandar um modelo aprovado pela Meta; no Instagram e no Messenger, só quando a pessoa escrever de novo.';
  if (c === 131026) return 'Este número não recebe mensagens do WhatsApp (pode não ter WhatsApp).';
  if (c === 190) return 'O acesso à Meta venceu ou foi trocado: peça para atualizar o token na Netlify.';
  if (c === 131056) return 'Muitas mensagens seguidas para a mesma pessoa. Espere um pouco e tente de novo.';
  if (c === 132001) return 'Este modelo não existe ou ainda não foi aprovado pela Meta.';
  if (c === 551) return 'Esta pessoa não está disponível para receber mensagens agora.';
  return (e.error_user_msg || e.message || 'A Meta não aceitou a mensagem.').slice(0, 300);
}

// ---------- páginas do Facebook e Instagram (token na tabela integracoes) ----------
export async function paginasGuardadas() {
  const r = await supa('/rest/v1/integracoes?chave=eq.meta_paginas&select=dados');
  return (r.ok && r.dados && r.dados[0] && r.dados[0].dados && r.dados[0].dados.paginas) || {};
}
export async function guardarPaginas(paginas) {
  return supa('/rest/v1/integracoes?on_conflict=chave', { metodo: 'POST', corpo: { chave: 'meta_paginas', dados: { paginas }, atualizado_em: new Date().toISOString() }, prefer: 'resolution=merge-duplicates' });
}
export async function tokenDoCanal(canal) {
  if (canal.tipo === 'whatsapp') return tokenWhats();
  const pag = await paginasGuardadas();
  const id = canal.tipo === 'messenger' ? canal.externo_id : canal.pagina_id;
  return (pag[id] && pag[id].token) || null;
}

// ---------- banco ----------
async function lerTudo(caminho) {
  const todas = [];
  for (let de = 0; ; de += 1000) {
    const r = await supa(`${caminho}${caminho.includes('?') ? '&' : '?'}limit=1000&offset=${de}`);
    if (!r.ok) return todas;
    todas.push(...(r.dados || []));
    if ((r.dados || []).length < 1000) return todas;
  }
}
export async function estado(mudar) {
  const r = await supa('/rest/v1/configuracoes?chave=eq.conversas_estado&select=valor');
  const atual = (r.ok && r.dados && r.dados[0] && r.dados[0].valor) || {};
  const novo = { ...atual, ...mudar };
  await supa('/rest/v1/configuracoes?on_conflict=chave', { metodo: 'POST', corpo: { chave: 'conversas_estado', valor: novo, atualizado_em: new Date().toISOString() }, prefer: 'resolution=merge-duplicates' });
  return novo;
}

export async function canalDe(tipo, externoId, padrao = {}) {
  const q = await supa(`/rest/v1/canais_mensagem?tipo=eq.${tipo}&externo_id=eq.${encodeURIComponent(externoId)}&select=*`);
  if (q.ok && q.dados && q.dados[0]) return q.dados[0];
  if (!padrao.criar) return null;
  const r = await supa('/rest/v1/canais_mensagem', { metodo: 'POST', corpo: { tipo, externo_id: String(externoId), nome: padrao.nome || R.nomeCanal(tipo), exibicao: padrao.exibicao || null, pagina_id: padrao.pagina_id || null }, prefer: 'return=representation' });
  if (r.ok && r.dados && r.dados[0]) return r.dados[0];
  const de2 = await supa(`/rest/v1/canais_mensagem?tipo=eq.${tipo}&externo_id=eq.${encodeURIComponent(externoId)}&select=*`);
  return (de2.dados || [])[0] || null;
}

// Dono do cliente e oportunidade a ligar (regras em conversas-regras.js)
export async function donoDaEmpresa(empresaId) {
  const [ops, emp, cfg] = await Promise.all([
    supa(`/rest/v1/oportunidades?empresa_id=eq.${empresaId}&select=id,etapa,responsavel_id,criado_em,fechado_em,perdido_em`),
    supa(`/rest/v1/empresas?id=eq.${empresaId}&select=id,sistema`),
    supa('/rest/v1/configuracoes?chave=eq.prospeccao&select=valor'),
  ]);
  const oportunidades = ops.dados || [];
  const op = R.oportunidadeDaConversa(oportunidades);
  const resp = ((cfg.dados || [])[0] && cfg.dados[0].valor && cfg.dados[0].valor.responsaveis) || {};
  return { oportunidade_id: op ? op.id : null, responsavel_id: R.escolherDono({ oportunidades, empresa: (emp.dados || [])[0] || null, responsaveisPorSistema: resp }) };
}
let contatosMem = null;
export async function ligarAoCadastro(telefone) {
  if (!contatosMem) contatosMem = await lerTudo('/rest/v1/contatos?select=id,empresa_id,whatsapp,ativo,nome&whatsapp=not.is.null&order=id');
  const { contato } = R.acharContatoPorFone(contatosMem, telefone);
  if (!contato) return {};
  const out = { contato_id: contato.id, empresa_id: contato.empresa_id || null };
  if (contato.empresa_id) Object.assign(out, await donoDaEmpresa(contato.empresa_id));
  return out;
}

async function conversaDe(canal, ent) {
  const filtro = `/rest/v1/conversas?canal_id=eq.${canal.id}&externo=eq.${encodeURIComponent(ent.externo)}&select=*`;
  const q = await supa(filtro);
  if (q.ok && q.dados && q.dados[0]) return q.dados[0];
  const novo = { canal_id: canal.id, externo: String(ent.externo), nome: ent.nome || null, telefone: canal.tipo === 'whatsapp' ? String(ent.telefone || ent.externo) : null };
  if (canal.tipo === 'whatsapp') Object.assign(novo, await ligarAoCadastro(novo.telefone));
  const r = await supa('/rest/v1/conversas', { metodo: 'POST', corpo: novo, prefer: 'return=representation' });
  if (r.ok && r.dados && r.dados[0]) return r.dados[0];
  const de2 = await supa(filtro);   // outra chamada criou ao mesmo tempo
  return (de2.dados || [])[0] || null;
}

// Guarda uma mensagem que chegou (ou que a equipe mandou pelo aplicativo da Meta: direcao 'saida').
export async function guardarMensagem(canal, ent) {
  if (ent.externo_id) {
    const ja = await supa(`/rest/v1/mensagens?externo_id=eq.${encodeURIComponent(ent.externo_id)}&select=id`);
    if (ja.ok && ja.dados && ja.dados.length) return { repetida: true };
  }
  const c = await conversaDe(canal, ent);
  if (!c) return { erro: 'conversa' };
  const entrada = (ent.direcao || 'entrada') === 'entrada';
  const msg = { conversa_id: c.id, direcao: entrada ? 'entrada' : 'saida', tipo: ent.tipo || 'texto', texto: ent.texto || null, midia: ent.midia || null,
    externo_id: ent.externo_id || null, responde_a: ent.responde_a || null, em: ent.em || new Date().toISOString(),
    status: entrada ? null : 'enviada', por_nome: entrada ? null : 'Pelo aplicativo da Meta' };
  const r = await supa('/rest/v1/mensagens', { metodo: 'POST', corpo: msg, prefer: 'return=representation' });
  if (!r.ok) return { erro: 'mensagem', detalhe: r.dados };
  const mudar = { ultima_em: msg.em, ultima_previa: R.cortar(R.previaDe(msg), 160), ultima_direcao: msg.direcao };
  if (entrada) Object.assign(mudar, { cliente_em: msg.em, esperando: ent.tipo !== 'reacao' || c.esperando, nao_lidas: (c.nao_lidas || 0) + 1, situacao: 'aberta', concluida_em: null, concluida_por: null });
  else Object.assign(mudar, { esperando: false });
  if (ent.nome && !c.nome) mudar.nome = ent.nome;
  if (ent.origem && !c.origem) mudar.origem = ent.origem;
  await supa(`/rest/v1/conversas?id=eq.${c.id}`, { metodo: 'PATCH', corpo: mudar });
  return { conversa: c, mensagem: r.dados[0], midia: !!(msg.midia && msg.midia.pendente) };
}

const ORDEM_STATUS = { enviando: 0, enviada: 1, entregue: 2, lida: 3 };
export async function aplicarStatus(s) {
  if (!s.externo_id) return;
  const q = await supa(`/rest/v1/mensagens?externo_id=eq.${encodeURIComponent(s.externo_id)}&select=id,status`);
  const m = (q.dados || [])[0];
  if (!m) return;
  if (s.status !== 'erro' && (ORDEM_STATUS[m.status] || 0) >= (ORDEM_STATUS[s.status] || 0)) return;
  await supa(`/rest/v1/mensagens?id=eq.${m.id}`, { metodo: 'PATCH', corpo: { status: s.status, erro: s.status === 'erro' ? explicarErroMeta({ error: { code: s.codigo, message: s.erro } }) : null } });
}

// ---------- arquivos ----------
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr',
  'video/mp4': 'mp4', 'video/3gpp': '3gp', 'application/pdf': 'pdf' };
export const extensaoDe = (mime, nome) => EXT[String(mime || '').split(';')[0].trim()] || (String(nome || '').match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'bin';
export const caminhoSeguro = (c) => String(c || '').split('/').map(encodeURIComponent).join('/');

export async function guardarArquivo(caminho, buf, mime) {
  const chave = env('SUPABASE_SECRET_KEY');
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/conversas/${caminhoSeguro(caminho)}`, {
    method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': mime || 'application/octet-stream', 'x-upsert': 'true' }, body: buf,
  }).catch(() => null);
  return !!(r && r.ok);
}
export async function lerArquivo(caminho) {
  const chave = env('SUPABASE_SECRET_KEY');
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/conversas/${caminhoSeguro(caminho)}`, { headers: { apikey: chave, Authorization: `Bearer ${chave}` } }).catch(() => null);
  return r && r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
export async function linkTemporario(caminho, segundos = 3600) {
  const chave = env('SUPABASE_SECRET_KEY');
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/conversas/${caminhoSeguro(caminho)}`, {
    method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: segundos }),
  }).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json().catch(() => ({}));
  const rel = j.signedURL || j.signedUrl;
  return rel ? `${SUPABASE_URL}/storage/v1${rel.startsWith('/') ? '' : '/'}${rel}` : null;
}

// Baixa da Meta o arquivo que chegou (foto, áudio, documento), guarda na pasta privada e, se for áudio, transcreve.
export async function processarMidia(m, canal) {
  const midia = m.midia || {};
  let buf = null, mime = midia.mime;
  try {
    if (midia.media_id) {
      const info = await graph(midia.media_id, { token: tokenWhats() });
      if (info.ok && info.dados.url) {
        const r = await fetch(info.dados.url, { headers: { Authorization: `Bearer ${tokenWhats()}` } });
        if (r.ok) { buf = Buffer.from(await r.arrayBuffer()); mime = mime || info.dados.mime_type; }
      }
    } else if (midia.url) {
      const r = await fetch(midia.url);
      if (r.ok) { buf = Buffer.from(await r.arrayBuffer()); mime = mime || (r.headers.get('content-type') || '').split(';')[0]; }
    }
  } catch (_) { buf = null; }
  if (!buf) {
    await supa(`/rest/v1/mensagens?id=eq.${m.id}`, { metodo: 'PATCH', corpo: { midia: { ...midia, pendente: false, falhou: true } } });
    return false;
  }
  const caminho = `${m.conversa_id}/${m.id}.${extensaoDe(mime, midia.nome)}`;
  const ok = await guardarArquivo(caminho, buf, mime);
  const nova = { caminho: ok ? caminho : null, mime: mime || null, nome: midia.nome || null, tamanho: buf.length, pendente: false, falhou: !ok };
  const mudar = { midia: nova };
  if (ok && m.tipo === 'audio' && env('OPENAI_API_KEY')) {
    const t = await transcrever(buf, mime);
    if (t) mudar.transcricao = t;
  }
  await supa(`/rest/v1/mensagens?id=eq.${m.id}`, { metodo: 'PATCH', corpo: mudar });
  if (mudar.transcricao) {   // a prévia da conversa passa a mostrar o que foi falado, se este áudio ainda é a última mensagem
    await supa(`/rest/v1/conversas?id=eq.${m.conversa_id}&ultima_em=eq.${encodeURIComponent(m.em)}`, { metodo: 'PATCH', corpo: { ultima_previa: R.cortar(`🎤 ${mudar.transcricao}`, 160) } });
  }
  return true;
}

export async function transcrever(buf, mime) {
  try {
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: mime || 'audio/ogg' }), `audio.${extensaoDe(mime)}`);
    fd.append('model', env('TRANSCRICAO_MODELO') || 'gpt-4o-mini-transcribe');
    fd.append('language', 'pt');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${env('OPENAI_API_KEY')}` }, body: fd });
    if (!r.ok) return null;
    const j = await r.json().catch(() => ({}));
    return String(j.text || '').trim() || null;
  } catch (_) { return null; }
}

// Nome de quem escreveu no Messenger ou no Instagram (o aviso da Meta só traz o número da pessoa)
export async function completarNome(conversa, canal) {
  const token = await tokenDoCanal(canal);
  if (!token) return;
  const campos = canal.tipo === 'instagram' ? 'name,username' : 'first_name,last_name,name';
  const r = await graph(`${conversa.externo}?fields=${campos}`, { token });
  if (!r.ok) return;
  const d = r.dados || {};
  const nome = d.name || [d.first_name, d.last_name].filter(Boolean).join(' ') || (d.username ? `@${d.username}` : '');
  if (nome) await supa(`/rest/v1/conversas?id=eq.${conversa.id}`, { metodo: 'PATCH', corpo: { nome: d.username && canal.tipo === 'instagram' && d.name ? `${d.name} (@${d.username})` : nome } });
}

// Chama a função de fundo (arquivos e nomes), sem esperar ela terminar.
export async function chamarFundo() {
  await fetch(`${SITE}/api/conversas-fundo`, { method: 'POST', headers: { 'x-mentorei-sync': chaveFundo() } }).catch(() => null);
}

// ---------- mandar ----------
// tipo do WhatsApp pelo arquivo: foto só JPG/PNG (outros vão como documento)
export function tipoDoArquivo(mime) {
  const m = String(mime || '').toLowerCase();
  if (m === 'image/jpeg' || m === 'image/png') return 'imagem';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'video/mp4' || m === 'video/3gpp') return 'video';
  return 'documento';
}
const TIPO_WHATS = { imagem: 'image', audio: 'audio', video: 'video', documento: 'document' };
const TIPO_FB = { imagem: 'image', audio: 'audio', video: 'video', documento: 'file' };

export async function mandarParaMeta(canal, conversa, { texto, arquivo }) {
  const token = await tokenDoCanal(canal);
  if (!token) return { ok: false, mensagem: canal.tipo === 'whatsapp' ? 'O WhatsApp ainda não está ligado (falta o token na Netlify).' : 'Esta página ainda não está ligada. Abra Conversas → Canais e ligue de novo.' };
  let link = null, tipo = 'texto';
  if (arquivo) {
    link = await linkTemporario(arquivo.caminho, 3600);
    if (!link) return { ok: false, mensagem: 'Não consegui abrir o arquivo na pasta da plataforma.' };
    tipo = tipoDoArquivo(arquivo.mime);
  }
  let r;
  if (canal.tipo === 'whatsapp') {
    const corpo = { messaging_product: 'whatsapp', recipient_type: 'individual', to: conversa.externo };
    if (!arquivo) Object.assign(corpo, { type: 'text', text: { body: texto, preview_url: true } });
    else {
      const t = TIPO_WHATS[tipo];
      corpo.type = t;
      corpo[t] = { link };
      if (t === 'document') corpo[t].filename = arquivo.nome || 'arquivo';
      if (texto && t !== 'audio') corpo[t].caption = texto;
    }
    r = await graph(`${canal.externo_id}/messages`, { metodo: 'POST', corpo, token });
    if (r.ok) return { ok: true, id: r.dados.messages && r.dados.messages[0] && r.dados.messages[0].id, tipo };
  } else {
    const msg = arquivo ? { attachment: { type: TIPO_FB[tipo], payload: { url: link, is_reusable: false } } } : { text: texto };
    r = await graph('me/messages', { metodo: 'POST', corpo: { recipient: { id: conversa.externo }, messaging_type: 'RESPONSE', message: msg }, token });
    if (r.ok) {
      // no Messenger, a legenda vai numa segunda mensagem
      if (arquivo && texto) await graph('me/messages', { metodo: 'POST', corpo: { recipient: { id: conversa.externo }, messaging_type: 'RESPONSE', message: { text: texto } }, token });
      return { ok: true, id: r.dados.message_id, tipo };
    }
  }
  return { ok: false, mensagem: explicarErroMeta(r.dados), tipo };
}

export async function mandarModelo(canal, conversa, { nome, idioma = 'pt_BR', variaveis = [] }) {
  const token = await tokenDoCanal(canal);
  if (canal.tipo !== 'whatsapp' || !token) return { ok: false, mensagem: 'Modelos só existem no WhatsApp ligado.' };
  const components = variaveis.length ? [{ type: 'body', parameters: variaveis.map((v) => ({ type: 'text', text: String(v || '-').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').slice(0, 500) || '-' })) }] : [];
  const r = await graph(`${canal.externo_id}/messages`, { metodo: 'POST', token,
    corpo: { messaging_product: 'whatsapp', recipient_type: 'individual', to: conversa.externo, type: 'template', template: { name: nome, language: { code: idioma }, components } } });
  if (r.ok) return { ok: true, id: r.dados.messages && r.dados.messages[0] && r.dados.messages[0].id };
  return { ok: false, mensagem: explicarErroMeta(r.dados) };
}

// A conversa entra no histórico da empresa (e faz o funil andar) uma vez por dia, na primeira resposta da equipe.
export async function registrarNoHistorico(conversa, canal, eu, texto) {
  const hoje = hojeBR();
  if (conversa.registrado_em === hoje || (!conversa.oportunidade_id && !conversa.empresa_id)) return;
  const nome = conversa.nome ? ` com ${conversa.nome}` : '';
  await supa('/rest/v1/interacoes', { metodo: 'POST', corpo: {
    oportunidade_id: conversa.oportunidade_id || null, empresa_id: conversa.oportunidade_id ? null : conversa.empresa_id,
    contato_id: conversa.contato_id || null, tipo: canal.tipo === 'whatsapp' ? 'whatsapp' : 'mensagem', por: eu.id,
    texto: `Conversa pelo ${R.nomeCanal(canal.tipo)}${nome}: ${R.cortar(texto, 220)}`,
  } });
  await supa(`/rest/v1/conversas?id=eq.${conversa.id}`, { metodo: 'PATCH', corpo: { registrado_em: hoje } });
}

export const novoId = () => randomUUID();
