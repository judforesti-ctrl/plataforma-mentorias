// Rodada dos funis de e-mail em segundo plano (chamada de hora em hora, pelo botão "Rodar agora" e pelo LIGAR). Só aceita pedidos da plataforma.
import { timingSafeEqual } from 'node:crypto';
import { rodarFunis, chaveFundoFunis } from '../lib/funis.mjs';

export const config = { path: '/api/funis-fundo', method: 'POST', background: true };

export default async (req) => {
  const veio = Buffer.from(String(req.headers.get('x-mentorei-sync') || ''));
  const certo = Buffer.from(chaveFundoFunis());
  if (veio.length !== certo.length || !timingSafeEqual(veio, certo)) return;
  // o LIGAR manda os funis recém-ligados: o primeiro e-mail deles sai já (16/12/2026)
  let forcar = [];
  try { const b = await req.json(); forcar = (Array.isArray(b && b.forcar) ? b.forcar : []).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))).slice(0, 50); } catch (_) { /* sem corpo */ }
  await rodarFunis({ forcar });
};
