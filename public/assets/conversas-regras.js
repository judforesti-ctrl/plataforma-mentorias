// Regras das Conversas do Comercial (script 101; pedido da Juliana, 18/12/2026). Puras (sem banco nem tela): usadas pelas telas
// (telas/conversas.js, telas/comercial.js) e pelo servidor (netlify/lib/conversas.mjs). Testadas no Node.

export const CANAIS = {
  whatsapp: { nome: 'WhatsApp', cor: '#11613A', fundo: '#DDF2E4' },
  instagram: { nome: 'Instagram', cor: '#8A2E62', fundo: '#F6DDEB' },
  messenger: { nome: 'Messenger', cor: '#1C4F8A', fundo: '#DCE8F6' },
};
export const nomeCanal = (tipo) => (CANAIS[tipo] || { nome: tipo || 'Canal' }).nome;

// ---------- telefone ----------
// Chave para comparar números: DDD + os 8 últimos dígitos. O WhatsApp às vezes manda o celular do Brasil sem o 9 da frente
// ("551999990000" em vez de "5519999990000") e o cadastro pode ter "(19) 9 9999-0000": os dois viram "1999990000".
export function chaveFone(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.length < 10 || d.length > 11) return null;
  return `${d.slice(0, 2)}${d.slice(-8)}`;
}
// "5519999990000" → "(19) 99999-0000" (só para mostrar)
export function foneBonito(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t ? `+${String(t).replace(/\D/g, '')}` : '';
}

// Acha o contato do cadastro pelo número. Prefere quem está ativo e tem empresa. ambiguo = o número aparece em empresas diferentes.
export function acharContatoPorFone(contatos, fone) {
  const chave = chaveFone(fone);
  if (!chave) return { contato: null, ambiguo: false };
  const iguais = (contatos || []).filter((c) => c && chaveFone(c.whatsapp) === chave);
  if (!iguais.length) return { contato: null, ambiguo: false };
  iguais.sort((a, b) => (b.ativo !== false) - (a.ativo !== false) || (!!b.empresa_id) - (!!a.empresa_id));
  const empresas = new Set(iguais.map((c) => c.empresa_id).filter(Boolean));
  return { contato: iguais[0], ambiguo: empresas.size > 1 };
}

// ---------- quem atende ----------
export const ORDEM_ETAPAS = ['prospectar', 'novo', 'contato', 'reuniao', 'apresentacao', 'proposta', 'negociacao'];
const abertaOp = (o) => o && o.etapa !== 'fechado' && o.etapa !== 'perdido';
const posicao = (o) => ORDEM_ETAPAS.indexOf(o.etapa);
// A oportunidade aberta mais adiantada da empresa (a mesma regra da proposta importada); empate = a mais nova.
export function oportunidadeDaConversa(oportunidades) {
  const abertas = (oportunidades || []).filter(abertaOp);
  abertas.sort((a, b) => posicao(b) - posicao(a) || String(b.criado_em || '').localeCompare(String(a.criado_em || '')));
  return abertas[0] || null;
}
// Decisão da Juliana (18/12/2026): a conversa vai para o DONO DO CLIENTE. Dono = o responsável da oportunidade aberta mais
// adiantada; senão o de outra aberta; senão o da última venda (fechada ou perdida); senão o responsável do sistema na
// Prospecção (Sicoob, Agro…). Sem nada disso, fica "Sem dono" e qualquer pessoa da equipe pega.
export function escolherDono({ oportunidades = [], empresa = null, responsaveisPorSistema = {} } = {}) {
  const principal = oportunidadeDaConversa(oportunidades);
  if (principal && principal.responsavel_id) return principal.responsavel_id;
  const aberta = (oportunidades || []).filter(abertaOp).find((o) => o.responsavel_id);
  if (aberta) return aberta.responsavel_id;
  const antigas = (oportunidades || []).filter((o) => o && o.responsavel_id)
    .sort((a, b) => String(b.fechado_em || b.perdido_em || b.criado_em || '').localeCompare(String(a.fechado_em || a.perdido_em || a.criado_em || '')));
  if (antigas[0]) return antigas[0].responsavel_id;
  const sistema = empresa && empresa.sistema;
  return (sistema && responsaveisPorSistema && responsaveisPorSistema[sistema]) || null;
}

// ---------- janela de 24 horas ----------
// A Meta só deixa mandar texto livre até 24 horas depois da última mensagem do cliente. Depois disso: no WhatsApp, só modelo
// aprovado; no Instagram e no Messenger, só quando a pessoa escrever de novo.
export const HORAS_JANELA = 24;
export const fimDaJanela = (clienteEm) => (clienteEm ? new Date(new Date(clienteEm).getTime() + HORAS_JANELA * 3600e3).toISOString() : null);
export const janelaAberta = (clienteEm, agora = Date.now()) => !!clienteEm && new Date(clienteEm).getTime() + HORAS_JANELA * 3600e3 > agora;

// ---------- textos ----------
export function previaDe(m) {
  if (!m) return '';
  const t = String(m.texto || '').trim();
  const com = (rotulo) => (t ? `${rotulo} · ${t}` : rotulo);
  switch (m.tipo) {
    case 'imagem': return com('📷 Foto');
    case 'audio': return m.transcricao ? `🎤 ${m.transcricao}` : '🎤 Áudio';
    case 'video': return com('🎬 Vídeo');
    case 'documento': return `📄 ${(m.midia && m.midia.nome) || t || 'Documento'}`;
    case 'figurinha': return 'Figurinha';
    case 'localizacao': return com('📍 Localização');
    case 'contato': return com('👤 Contato');
    case 'reacao': return `Reagiu ${t}`.trim();
    case 'modelo': return t || `Modelo ${(m.midia && m.midia.modelo) || ''}`.trim();
    default: return t || 'Mensagem';
  }
}
export const cortar = (t, n = 140) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

// "agora", "8 min", "2 h 10 min", "ontem", "3 dias"
export function esperaTexto(iso, agora = Date.now()) {
  if (!iso) return '';
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ontem' : `${d} dias`;
}

// ---------- leitura do que a Meta manda (webhook) ----------
const tipoWhats = { text: 'texto', image: 'imagem', audio: 'audio', voice: 'audio', video: 'video', document: 'documento', sticker: 'figurinha',
  location: 'localizacao', contacts: 'contato', reaction: 'reacao', button: 'texto', interactive: 'texto', order: 'outro', system: 'outro', unsupported: 'outro' };
const quandoDe = (ts) => (ts ? new Date(Number(ts) * (String(ts).length > 11 ? 1 : 1000)).toISOString() : new Date().toISOString());

// value de um "change" do WhatsApp (object = whatsapp_business_account)
export function lerWhatsapp(value) {
  const v = value || {};
  const meta = v.metadata || {};
  const nomes = new Map((v.contacts || []).map((c) => [c.wa_id, (c.profile && c.profile.name) || '']));
  const mensagens = (v.messages || []).map((m) => {
    const tipo = tipoWhats[m.type] || 'outro';
    const corpo = m[m.type] || {};
    let texto = '';
    if (m.type === 'text') texto = (m.text && m.text.body) || '';
    else if (m.type === 'button') texto = (m.button && m.button.text) || '';
    else if (m.type === 'interactive') texto = (corpo.button_reply && corpo.button_reply.title) || (corpo.list_reply && corpo.list_reply.title) || '';
    else if (m.type === 'reaction') texto = (m.reaction && m.reaction.emoji) || '';
    else if (m.type === 'location') texto = [corpo.name, corpo.address, corpo.latitude != null ? `${corpo.latitude}, ${corpo.longitude}` : ''].filter(Boolean).join(' · ');
    else if (m.type === 'contacts') texto = (m.contacts || []).map((c) => [(c.name && c.name.formatted_name) || '', ...((c.phones || []).map((p) => p.phone))].filter(Boolean).join(' ')).join(' · ');
    else texto = corpo.caption || '';
    const midia = ['imagem', 'audio', 'video', 'documento', 'figurinha'].includes(tipo) && corpo.id
      ? { pendente: true, media_id: corpo.id, mime: corpo.mime_type || null, nome: corpo.filename || null } : null;
    return {
      externo: m.from, nome: nomes.get(m.from) || '', telefone: m.from, externo_id: m.id, tipo, texto,
      midia, em: quandoDe(m.timestamp), responde_a: (m.context && m.context.id) || (m.reaction && m.reaction.message_id) || null,
      origem: m.referral ? { tipo: 'anuncio', link: m.referral.source_url || null, id: m.referral.source_id || null, titulo: m.referral.headline || null, texto: m.referral.body || null, canal: m.referral.source_type || null } : null,
    };
  });
  const status = (v.statuses || []).map((s) => ({
    externo_id: s.id, status: { sent: 'enviada', delivered: 'entregue', read: 'lida', failed: 'erro' }[s.status] || s.status,
    erro: s.errors && s.errors[0] ? (s.errors[0].error_data && s.errors[0].error_data.details) || s.errors[0].message || s.errors[0].title || 'erro' : null,
    codigo: s.errors && s.errors[0] ? s.errors[0].code : null,
  }));
  return { numero_id: meta.phone_number_id || null, exibicao: meta.display_phone_number || null, mensagens, status };
}

// uma "entry" do Messenger (object = page) ou do Instagram (object = instagram)
const tipoAnexo = { image: 'imagem', audio: 'audio', video: 'video', file: 'documento', sticker: 'figurinha', location: 'localizacao' };
export function lerMessaging(entry, tipoCanal) {
  const e = entry || {};
  const contaId = String(e.id || '');
  const mensagens = [];
  for (const ev of e.messaging || []) {
    const m = ev.message;
    if (!m || m.is_deleted) continue;
    const eco = !!m.is_echo;
    const externo = String(eco ? (ev.recipient && ev.recipient.id) : (ev.sender && ev.sender.id) || '');
    if (!externo || externo === contaId) continue;
    const anexos = m.attachments || [];
    const a = anexos[0];
    const tipo = a ? (tipoAnexo[a.type] || (a.type === 'share' || a.type === 'story_mention' || a.type === 'ig_reel' ? 'texto' : 'outro')) : 'texto';
    let texto = m.text || '';
    if (a && !texto && (a.type === 'share' || a.type === 'ig_reel' || a.type === 'story_mention')) texto = `${a.type === 'story_mention' ? 'Mencionou você nos stories' : 'Compartilhou uma publicação'}${a.payload && a.payload.url ? `: ${a.payload.url}` : ''}`;
    const midia = a && tipoAnexo[a.type] && a.payload && a.payload.url ? { pendente: true, url: a.payload.url, mime: null, nome: null } : null;
    mensagens.push({
      externo, direcao: eco ? 'saida' : 'entrada', externo_id: m.mid || null, tipo, texto, midia,
      em: quandoDe(ev.timestamp), responde_a: (m.reply_to && m.reply_to.mid) || null,
      origem: ev.referral || (m.referral) ? { tipo: 'anuncio', id: ((ev.referral || m.referral).ad_id) || null, titulo: ((ev.referral || m.referral).ads_context_data && (ev.referral || m.referral).ads_context_data.ad_title) || null, canal: tipoCanal } : null,
    });
  }
  return { conta_id: contaId, mensagens };
}
