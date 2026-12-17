// Aprovações internas (script 97). A tela grava no banco (as regras ficam nas funções do banco) e depois chama aqui para os avisos:
//  avisar     depois de criar, responder, decidir ou reenviar: manda o que ficou pendente (pedido novo, reunião, resultado,
//             "Discordo" para quem pediu). Quem pede precisa enxergar o pedido.
//  cobrar     quem pediu (ou uma sócia) cobra quem ainda não respondeu: lembrete antes do prazo, "travado" depois.
//  situacao   o WhatsApp oficial está ligado? (para a tela explicar por onde os avisos saem)
//  testar     manda para quem pediu um aviso de teste pelo WhatsApp (só para conferir a ligação com a Meta)
import { json, supa, quemPede } from '../lib/google.mjs';
import { processarAprovacao, cobrar } from '../lib/aprovacoes.mjs';
import { whatsappLigado, enviarModelo } from '../lib/whatsapp.mjs';
import { temChaveEmail } from '../lib/email.mjs';

export const config = { path: '/api/aprovacao', method: 'POST' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function enxerga(eu, id) {
  const [a] = (await supa(`/rest/v1/aprovacoes?id=eq.${id}&select=id,criado_por`)).dados || [];
  if (!a) return { a: null };
  if (eu.socia || a.criado_por === eu.id) return { a, dono: eu.papel === 'admin' };
  const p = await supa(`/rest/v1/aprovacao_pessoas?aprovacao_id=eq.${id}&perfil_id=eq.${eu.id}&select=perfil_id`);
  return { a: p.ok && p.dados && p.dados.length ? a : null, dono: false };
}

export default async (req) => {
  const eu = await quemPede(req);
  if (!eu) return json({ ok: false, mensagem: 'Entre de novo na plataforma.' }, 401);
  const [extra] = (await supa(`/rest/v1/perfis?id=eq.${eu.id}&select=tambem_mentor,whatsapp,autorizacoes,email,termo_aceito_em`)).dados || [];
  Object.assign(eu, extra || {});
  eu.socia = eu.papel === 'admin' && !!eu.tambem_mentor;
  let b = {};
  try { b = await req.json(); } catch (_) { b = {}; }

  if (b.acao === 'situacao') return json({ ok: true, whatsapp: whatsappLigado(), email: temChaveEmail() });

  if (b.acao === 'testar') {
    if (!whatsappLigado()) return json({ ok: false, mensagem: 'O WhatsApp da plataforma ainda não está ligado.' });
    if (!eu.whatsapp) return json({ ok: false, mensagem: 'Seu WhatsApp não está no seu cadastro (Meu perfil).' });
    const w = await enviarModelo({ telefone: eu.whatsapp, modelo: 'aprovacao_novidade', variaveis: [String(eu.nome || '').split(' ')[0], 'Teste da plataforma', 'o WhatsApp da plataforma está funcionando'], sufixoLink: 'teste' });
    return json({ ok: w.enviado, mensagem: w.enviado ? 'Mensagem de teste enviada. Confira o seu WhatsApp.' : `A Meta não aceitou: ${w.motivo}` });
  }

  if (!['avisar', 'cobrar'].includes(b.acao) || !UUID.test(String(b.id || ''))) return json({ ok: false, mensagem: 'Pedido desconhecido.' }, 400);
  const { a, dono } = await enxerga(eu, b.id);
  if (!a) return json({ ok: false, mensagem: 'Pedido não encontrado.' }, 404);

  if (b.acao === 'cobrar') {
    if (!dono && !eu.socia) return json({ ok: false, mensagem: 'Só quem pediu (ou uma sócia) pode cobrar.' }, 403);
    return json(await cobrar(a.id));
  }
  return json(await processarAprovacao(a.id, eu));
};

