// Conversas do Comercial (script 101): o que a tela pede ao servidor. Só a administração (sócias e Cintia), como Vendas.
//  situacao        o que está ligado (WhatsApp, chave do app, páginas, transcrição) + endereço e palavra para o webhook
//  enviar          {conversa_id, texto?, arquivo?: {caminho, nome, mime}}: manda pelo canal da conversa e guarda
//  modelos         modelos aprovados do WhatsApp (precisa de WHATSAPP_CONTA_ID)
//  modelo          {conversa_id, nome, idioma, variaveis[], texto}: manda um modelo (fora da janela de 24 horas)
//  lida            {conversa_id}: zera as não lidas e avisa o WhatsApp (os dois risquinhos azuis)
//  paginas         páginas do Facebook (e o Instagram de cada uma) que o token enxerga
//  ligar_pagina    {id}: assina os avisos da página e cria os canais Messenger e Instagram
//  numero          {numero_id, nome}: acrescenta um número do WhatsApp
//  assinar         liga os avisos da conta do WhatsApp para este app (POST /{conta}/subscribed_apps)
//  processar       chama de novo a função de fundo (arquivos que não baixaram)
import { json, supa, quemPede, env } from '../lib/google.mjs';
import * as C from '../lib/conversas.mjs';
import * as R from '../../public/assets/conversas-regras.js';

export const config = { path: '/api/conversa', method: 'POST' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function abrirConversa(id) {
  if (!UUID.test(String(id || ''))) return {};
  const [c] = (await supa(`/rest/v1/conversas?id=eq.${id}&select=*`)).dados || [];
  if (!c) return {};
  const [canal] = (await supa(`/rest/v1/canais_mensagem?id=eq.${c.canal_id}&select=*`)).dados || [];
  return { c, canal };
}
const caminhoValido = (conversaId, caminho) => new RegExp(`^${conversaId}/saida/[^/]+$`).test(String(caminho || '')) && !String(caminho).includes('..');

export default async (req) => {
  const eu = await quemPede(req);
  if (!eu || eu.papel !== 'admin') return json({ ok: false, mensagem: 'Só a administração usa as Conversas.' }, 403);
  let b = {};
  try { b = await req.json(); } catch (_) { b = {}; }

  if (b.acao === 'situacao') {
    const est = ((await supa('/rest/v1/configuracoes?chave=eq.conversas_estado&select=valor')).dados || [])[0];
    const pag = await C.paginasGuardadas();
    return json({ ok: true, whatsapp: !!C.tokenWhats(), segredo: !!env('META_APP_SECRET'), conta: !!env('WHATSAPP_CONTA_ID'), meta: !!C.tokenMeta(),
      transcricao: !!env('OPENAI_API_KEY'), webhook: C.URL_WEBHOOK, verificacao: C.tokenVerificacao(), numero_plataforma: env('WHATSAPP_NUMERO_ID') || null,
      paginas: Object.entries(pag).map(([id, p]) => ({ id, nome: p.nome, instagram: p.instagram_usuario || null })), estado: (est && est.valor) || {} });
  }

  if (b.acao === 'enviar' || b.acao === 'modelo') {
    const { c, canal } = await abrirConversa(b.conversa_id);
    if (!c || !canal) return json({ ok: false, mensagem: 'Conversa não encontrada.' }, 404);
    const texto = String(b.texto || '').trim().slice(0, 4000);
    let arquivo = null;
    if (b.acao === 'enviar' && b.arquivo) {
      if (!caminhoValido(c.id, b.arquivo.caminho)) return json({ ok: false, mensagem: 'Arquivo inválido.' }, 400);
      arquivo = { caminho: b.arquivo.caminho, nome: String(b.arquivo.nome || 'arquivo').slice(0, 120), mime: String(b.arquivo.mime || '') };
    }
    if (b.acao === 'enviar' && !texto && !arquivo) return json({ ok: false, mensagem: 'Escreva a mensagem.' }, 400);
    let r;
    if (b.acao === 'modelo') {
      if (!/^[a-z0-9_]{1,512}$/.test(String(b.nome || ''))) return json({ ok: false, mensagem: 'Escolha o modelo.' }, 400);
      r = await C.mandarModelo(canal, c, { nome: b.nome, idioma: String(b.idioma || 'pt_BR').slice(0, 10), variaveis: (Array.isArray(b.variaveis) ? b.variaveis : []).slice(0, 20) });
    } else {
      if (!R.janelaAberta(c.cliente_em)) return json({ ok: false, janela: true, mensagem: C.explicarErroMeta({ error: { code: 131047 } }) });
      r = await C.mandarParaMeta(canal, c, { texto, arquivo });
    }
    const agora = new Date().toISOString();
    const msg = { conversa_id: c.id, direcao: 'saida', tipo: b.acao === 'modelo' ? 'modelo' : arquivo ? r.tipo || C.tipoDoArquivo(arquivo.mime) : 'texto',
      texto: (b.acao === 'modelo' ? String(b.texto || `Modelo ${b.nome}`) : texto) || null,
      midia: arquivo ? { caminho: arquivo.caminho, nome: arquivo.nome, mime: arquivo.mime } : b.acao === 'modelo' ? { modelo: b.nome } : null,
      externo_id: r.ok ? r.id || null : null, status: r.ok ? 'enviada' : 'erro', erro: r.ok ? null : r.mensagem, por: eu.id, por_nome: eu.nome, em: agora };
    const g = await supa('/rest/v1/mensagens', { metodo: 'POST', corpo: msg, prefer: 'return=representation' });
    if (r.ok) {
      await supa(`/rest/v1/conversas?id=eq.${c.id}`, { metodo: 'PATCH', corpo: {
        ultima_em: agora, ultima_previa: R.cortar(R.previaDe(msg), 160), ultima_direcao: 'saida', esperando: false, nao_lidas: 0,
        situacao: 'aberta', responsavel_id: c.responsavel_id || eu.id } });
      await C.registrarNoHistorico(c, canal, eu, msg.texto || R.previaDe(msg));
    }
    return json({ ok: r.ok, mensagem: r.ok ? null : r.mensagem, guardada: g.ok ? g.dados[0] : null });
  }

  if (b.acao === 'modelos') {
    if (!env('WHATSAPP_CONTA_ID')) return json({ ok: false, mensagem: 'Falta o ID da conta do WhatsApp (WHATSAPP_CONTA_ID) na Netlify para listar os modelos.' });
    const r = await C.graph(`${env('WHATSAPP_CONTA_ID')}/message_templates?fields=name,status,language,category,components&limit=200`);
    if (!r.ok) return json({ ok: false, mensagem: C.explicarErroMeta(r.dados) });
    const modelos = (r.dados.data || []).filter((m) => m.status === 'APPROVED').map((m) => {
      const corpo = (m.components || []).find((x) => x.type === 'BODY') || {};
      const temCabecalhoMidia = (m.components || []).some((x) => x.type === 'HEADER' && x.format && x.format !== 'TEXT');
      const temBotaoVariavel = (m.components || []).some((x) => x.type === 'BUTTONS' && (x.buttons || []).some((bt) => /\{\{\d+\}\}/.test(bt.url || '')));
      return { nome: m.name, idioma: m.language, categoria: m.category, texto: corpo.text || '', variaveis: ((corpo.text || '').match(/\{\{\d+\}\}/g) || []).length, simples: !temCabecalhoMidia && !temBotaoVariavel };
    });
    return json({ ok: true, modelos });
  }

  if (b.acao === 'lida') {
    const { c, canal } = await abrirConversa(b.conversa_id);
    if (!c) return json({ ok: false }, 404);
    await supa(`/rest/v1/conversas?id=eq.${c.id}`, { metodo: 'PATCH', corpo: { nao_lidas: 0 } });
    if (canal && canal.tipo === 'whatsapp' && c.nao_lidas > 0 && C.tokenWhats()) {
      const [ult] = (await supa(`/rest/v1/mensagens?conversa_id=eq.${c.id}&direcao=eq.entrada&externo_id=not.is.null&select=externo_id&order=em.desc&limit=1`)).dados || [];
      if (ult) await C.graph(`${canal.externo_id}/messages`, { metodo: 'POST', corpo: { messaging_product: 'whatsapp', status: 'read', message_id: ult.externo_id } });
    }
    return json({ ok: true });
  }

  if (b.acao === 'paginas') {
    if (!C.tokenMeta()) return json({ ok: false, mensagem: 'Falta o token da Meta na Netlify (WHATSAPP_TOKEN ou META_TOKEN).' });
    const r = await C.graph('me/accounts?fields=id,name,instagram_business_account{id,username}&limit=50', { token: C.tokenMeta() });
    if (!r.ok) return json({ ok: false, mensagem: C.explicarErroMeta(r.dados) });
    const ligadas = await C.paginasGuardadas();
    return json({ ok: true, paginas: (r.dados.data || []).map((p) => ({ id: p.id, nome: p.name, instagram: p.instagram_business_account ? p.instagram_business_account.username || p.instagram_business_account.id : null, ligada: !!ligadas[p.id] })) });
  }

  if (b.acao === 'ligar_pagina') {
    const id = String(b.id || '');
    if (!/^\d{5,25}$/.test(id)) return json({ ok: false, mensagem: 'Página inválida.' }, 400);
    const r = await C.graph(`${id}?fields=id,name,access_token,instagram_business_account{id,username}`, { token: C.tokenMeta() });
    if (!r.ok || !r.dados.access_token) return json({ ok: false, mensagem: r.ok ? 'O token não tem acesso a esta página (dê a permissão da página ao usuário do sistema).' : C.explicarErroMeta(r.dados) });
    const p = r.dados;
    const ass = await C.graph(`${id}/subscribed_apps?subscribed_fields=messages,message_echoes,messaging_referrals,messaging_postbacks`, { metodo: 'POST', token: p.access_token });
    if (!ass.ok) return json({ ok: false, mensagem: `A página não aceitou mandar as mensagens para a plataforma: ${C.explicarErroMeta(ass.dados)}` });
    const ig = p.instagram_business_account || null;
    const todas = await C.paginasGuardadas();
    todas[id] = { nome: p.name, token: p.access_token, instagram_id: ig ? ig.id : null, instagram_usuario: ig ? ig.username || null : null, ligada_em: new Date().toISOString(), por: eu.id };
    await C.guardarPaginas(todas);
    await C.canalDe('messenger', id, { criar: true, nome: `Messenger · ${p.name}`, exibicao: p.name });
    if (ig) await C.canalDe('instagram', ig.id, { criar: true, nome: ig.username ? `@${ig.username}` : 'Instagram da Mentorei', exibicao: ig.username ? `@${ig.username}` : null, pagina_id: id });
    return json({ ok: true, mensagem: `Pronto: ${p.name}${ig ? ` e o Instagram${ig.username ? ` @${ig.username}` : ''}` : ''} ligados.` });
  }

  if (b.acao === 'numero') {
    const id = String(b.numero_id || '').trim();
    if (!/^\d{6,25}$/.test(id)) return json({ ok: false, mensagem: 'O ID do número tem só números (WhatsApp Manager → Números de telefone).' }, 400);
    if (!C.tokenWhats()) return json({ ok: false, mensagem: 'Falta o WHATSAPP_TOKEN na Netlify.' });
    const r = await C.graph(`${id}?fields=display_phone_number,verified_name`);
    if (!r.ok) return json({ ok: false, mensagem: C.explicarErroMeta(r.dados) });
    const canal = await C.canalDe('whatsapp', id, { criar: true, nome: String(b.nome || r.dados.verified_name || 'WhatsApp da Mentorei').slice(0, 80), exibicao: r.dados.display_phone_number || null });
    return json({ ok: !!canal, mensagem: canal ? `Número ${r.dados.display_phone_number || id} ligado.` : 'Não consegui guardar o número.' });
  }

  if (b.acao === 'assinar') {
    if (!env('WHATSAPP_CONTA_ID')) return json({ ok: false, mensagem: 'Falta o ID da conta do WhatsApp (WHATSAPP_CONTA_ID) na Netlify.' });
    const r = await C.graph(`${env('WHATSAPP_CONTA_ID')}/subscribed_apps`, { metodo: 'POST' });
    return json({ ok: r.ok, mensagem: r.ok ? 'Pronto: as mensagens do WhatsApp vão chegar na plataforma.' : C.explicarErroMeta(r.dados) });
  }

  if (b.acao === 'processar') {
    // arquivos que não baixaram nos últimos 7 dias voltam para a fila (a Meta guarda o arquivo por alguns dias)
    const desde = new Date(Date.now() - 7 * 86400e3).toISOString();
    const q = await supa(`/rest/v1/mensagens?midia->>falhou=eq.true&em=gte.${encodeURIComponent(desde)}&select=id,midia&limit=50`);
    for (const m of (q.ok && q.dados) || []) if (m.midia && (m.midia.media_id || m.midia.url)) await supa(`/rest/v1/mensagens?id=eq.${m.id}`, { metodo: 'PATCH', corpo: { midia: { ...m.midia, pendente: true, falhou: false } } });
    await C.chamarFundo();
    return json({ ok: true });
  }

  return json({ ok: false, mensagem: 'Pedido desconhecido.' }, 400);
};
