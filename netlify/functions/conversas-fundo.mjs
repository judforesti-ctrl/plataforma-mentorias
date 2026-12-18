// Conversas (script 101), em segundo plano: baixa da Meta as fotos, áudios, vídeos e documentos que chegaram, guarda na pasta
// privada "conversas", transcreve os áudios (se houver OPENAI_API_KEY) e busca o nome de quem escreveu no Instagram e no Messenger.
// Só aceita pedidos da própria plataforma (chave do webhook e da tela de Conversas).
import { timingSafeEqual } from 'node:crypto';
import { supa } from '../lib/google.mjs';
import { chaveFundo, processarMidia, completarNome } from '../lib/conversas.mjs';

export const config = { path: '/api/conversas-fundo', method: 'POST', background: true };

export default async (req) => {
  const veio = Buffer.from(String(req.headers.get('x-mentorei-sync') || ''));
  const certo = Buffer.from(chaveFundo());
  if (veio.length !== certo.length || !timingSafeEqual(veio, certo)) return;
  const fim = Date.now() + 12 * 60 * 1000;
  const canais = new Map(((await supa('/rest/v1/canais_mensagem?select=*')).dados || []).map((c) => [c.id, c]));
  // arquivos
  for (let rodada = 0; rodada < 20 && Date.now() < fim; rodada += 1) {
    const q = await supa('/rest/v1/mensagens?midia->>pendente=eq.true&select=id,conversa_id,tipo,midia,em,conversa:conversas(canal_id)&order=em&limit=10');
    const lista = (q.ok && q.dados) || [];
    if (!lista.length) break;
    for (const m of lista) await processarMidia(m, canais.get(m.conversa && m.conversa.canal_id));
  }
  // nomes do Instagram e do Messenger
  const sem = await supa('/rest/v1/conversas?nome=is.null&select=id,externo,canal_id&order=criado_em.desc&limit=30');
  for (const c of (sem.ok && sem.dados) || []) {
    const canal = canais.get(c.canal_id);
    if (canal && canal.tipo !== 'whatsapp' && Date.now() < fim) await completarNome(c, canal);
  }
};
