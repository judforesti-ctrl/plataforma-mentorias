// WhatsApp pela API oficial da Meta (Cloud API), com o número novo só da plataforma (decisão da Juliana, 17/12/2026).
// Desligado enquanto faltarem as variáveis na Netlify: WHATSAPP_TOKEN (token permanente de um usuário do sistema da conta de
// empresa da Meta) e WHATSAPP_NUMERO_ID (o "ID do número de telefone" do WhatsApp Manager). WHATSAPP_API_VERSAO é opcional.
// Sem elas nada quebra: enviarModelo devolve { enviado: false, motivo: 'desligado' } e o aviso sai por e-mail.
// Só mensagens de MODELO aprovado pela Meta (categoria Utilidade), em português do Brasil. Os modelos e os textos estão em
// MODELOS_WHATSAPP (netlify/lib/aprovacoes.mjs) e no passo a passo do CLAUDE.md.
import { env } from './google.mjs';

export const whatsappLigado = () => !!(env('WHATSAPP_TOKEN') && env('WHATSAPP_NUMERO_ID'));

// Número do cadastro → só dígitos com o 55 do Brasil ("(19) 99999-0000" → "5519999990000"). Sem número válido = null.
export function telefoneWhats(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return /^\d{12,15}$/.test(d) ? d : null;
}

// A Meta recusa variável com quebra de linha, tabulação ou mais de 4 espaços seguidos.
export const textoDeVariavel = (v) => String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim().slice(0, 500) || '-';

// Manda um modelo aprovado. variaveis = textos do corpo ({{1}}, {{2}}…); sufixoLink = o pedaço variável do botão de link.
export async function enviarModelo({ telefone, modelo, variaveis = [], sufixoLink = null, idioma = 'pt_BR' }) {
  if (!whatsappLigado()) return { enviado: false, motivo: 'desligado' };
  const para = telefoneWhats(telefone);
  if (!para) return { enviado: false, motivo: 'sem_numero' };
  const components = [{ type: 'body', parameters: variaveis.map((v) => ({ type: 'text', text: textoDeVariavel(v) })) }];
  if (sufixoLink) components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: String(sufixoLink) }] });
  const versao = env('WHATSAPP_API_VERSAO') || 'v26.0';
  try {
    const r = await fetch(`https://graph.facebook.com/${versao}/${env('WHATSAPP_NUMERO_ID')}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: para, type: 'template',
        template: { name: modelo, language: { code: idioma }, components } }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.messages && j.messages[0]) return { enviado: true, id: j.messages[0].id };
    return { enviado: false, motivo: (j.error && (j.error.error_user_msg || j.error.message)) || `erro ${r.status}` };
  } catch (_) {
    return { enviado: false, motivo: 'sem conexão com a Meta' };
  }
}
