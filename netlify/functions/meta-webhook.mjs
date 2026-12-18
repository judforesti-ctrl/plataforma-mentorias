// Avisos da Meta (script 101): mensagens do WhatsApp, do Instagram Direct e do Messenger que chegam para a Mentorei, e a situação
// das que a equipe mandou (entregue, lida, erro). Endereço que vai no app da Meta: https://plataforma.mentorei.com.br/api/meta-webhook
// GET  = a Meta confere o endereço (hub.verify_token = tokenVerificacao(), mostrado em Conversas → Canais).
// POST = os avisos, assinados com a chave secreta do app (META_APP_SECRET). Sem a chave, nada é guardado (a tela de Canais avisa).
// Responde rápido: fotos, áudios e nomes são buscados depois, pela função de fundo /api/conversas-fundo.
import * as R from '../../public/assets/conversas-regras.js';
import { assinaturaValida, tokenVerificacao, canalDe, guardarMensagem, aplicarStatus, chamarFundo, estado, paginasGuardadas } from '../lib/conversas.mjs';
import { env } from '../lib/google.mjs';

export const config = { path: '/api/meta-webhook' };

export default async (req) => {
  if (req.method === 'GET') {
    const u = new URL(req.url);
    if (u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === tokenVerificacao()) {
      await estado({ verificado_em: new Date().toISOString() });
      return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
    }
    return new Response('endereço da Mentorei', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const corpo = await req.text();
  if (!env('META_APP_SECRET')) {
    // sem a chave não dá para saber se veio da Meta: não guarda nada, mas responde 200 para a Meta não desligar o endereço
    await estado({ ignorado_em: new Date().toISOString(), motivo: 'Falta a chave secreta do aplicativo (META_APP_SECRET) na Netlify.' });
    return new Response('ok', { status: 200 });
  }
  if (!assinaturaValida(corpo, req.headers.get('x-hub-signature-256'))) return new Response('assinatura', { status: 401 });

  let b = {};
  try { b = JSON.parse(corpo); } catch (_) { return new Response('ok', { status: 200 }); }
  let chegaram = 0, midia = false, nomes = false, erro = null;
  try {
    if (b.object === 'whatsapp_business_account') {
      for (const ent of b.entry || []) for (const ch of ent.changes || []) {
        if (ch.field !== 'messages') continue;
        const w = R.lerWhatsapp(ch.value);
        if (!w.numero_id) continue;
        const canal = await canalDe('whatsapp', w.numero_id, { criar: true, nome: 'WhatsApp da Mentorei', exibicao: w.exibicao });
        if (!canal || canal.ativo === false) continue;
        for (const m of w.mensagens) {
          const g = await guardarMensagem(canal, m);
          if (g.mensagem) chegaram += 1;
          if (g.midia) midia = true;
          if (g.erro) erro = g.erro;
        }
        for (const s of w.status) await aplicarStatus(s);
      }
    } else if (b.object === 'page' || b.object === 'instagram') {
      const tipo = b.object === 'page' ? 'messenger' : 'instagram';
      const paginas = await paginasGuardadas();
      for (const ent of b.entry || []) {
        const lido = R.lerMessaging(ent, tipo);
        let canal = await canalDe(tipo, lido.conta_id);
        if (!canal && tipo === 'instagram') {   // perfil do Instagram de uma página já ligada
          const pag = Object.entries(paginas).find(([, p]) => String(p.instagram_id) === lido.conta_id);
          if (pag) canal = await canalDe('instagram', lido.conta_id, { criar: true, nome: pag[1].instagram_usuario ? `@${pag[1].instagram_usuario}` : 'Instagram da Mentorei', exibicao: pag[1].instagram_usuario ? `@${pag[1].instagram_usuario}` : null, pagina_id: pag[0] });
        }
        if (!canal || canal.ativo === false) continue;
        for (const m of lido.mensagens) {
          const g = await guardarMensagem(canal, m);
          if (g.mensagem) chegaram += 1;
          if (g.midia) midia = true;
          if (g.conversa && !g.conversa.nome) nomes = true;
          if (g.erro) erro = g.erro;
        }
      }
    }
  } catch (e) {
    erro = String((e && e.message) || e).slice(0, 200);
  }
  if (chegaram || erro) await estado({ ultima_chegada_em: chegaram ? new Date().toISOString() : undefined, ultimo_erro: erro || null, ultimo_erro_em: erro ? new Date().toISOString() : null });
  if (midia || nomes) await chamarFundo();
  return new Response('ok', { status: 200 });
};
