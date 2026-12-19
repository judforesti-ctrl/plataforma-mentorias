// Todo dia às 7h (Brasília): confere o uso do banco (Supabase, plano grátis) e avisa a Juliana quando estiver perto do limite.
// Pedido dela (19/12/2026), ao abrir o Dinamiquei grátis: "vamos ver como serão os downloads e se precisa fazer upgrade na hora,
// você me avisa quando isso estiver perto de acontecer". Cada aviso sai uma vez a cada 14 dias por nível.
// Limites do plano grátis do Supabase: 1 GB de arquivos, 500 MB de banco, 200 conexões ao vivo ao mesmo tempo.
import { supa } from '../lib/google.mjs';
import { enviarEmail, modeloEmail, emailReal } from '../lib/email.mjs';

export const config = { schedule: '0 10 * * *' }; // 10h no horário universal = 7h em Brasília

const GB = 1024 ** 3, MB = 1024 ** 2;
const LIMITES = { arquivos: 1 * GB, banco: 500 * MB, conexoes: 200 };
const mb = (b) => `${Math.round(b / MB).toLocaleString('pt-BR')} MB`;
const pct = (v, l) => Math.round((v / l) * 100);

export function niveis(u) {
  const n = [];
  const a = u.arquivos_bytes / LIMITES.arquivos, b = u.banco_bytes / LIMITES.banco, c = u.pico_24h / LIMITES.conexoes;
  if (a >= 0.95) n.push({ chave: 'arquivos95', texto: `Arquivos (slides, fotos, PDFs): ${mb(u.arquivos_bytes)} de 1 GB (${pct(u.arquivos_bytes, LIMITES.arquivos)}%). Está quase no limite.` });
  else if (a >= 0.8) n.push({ chave: 'arquivos80', texto: `Arquivos (slides, fotos, PDFs): ${mb(u.arquivos_bytes)} de 1 GB (${pct(u.arquivos_bytes, LIMITES.arquivos)}%).` });
  if (b >= 0.9) n.push({ chave: 'banco90', texto: `Banco de dados: ${mb(u.banco_bytes)} de 500 MB (${pct(u.banco_bytes, LIMITES.banco)}%). Está quase no limite.` });
  else if (b >= 0.7) n.push({ chave: 'banco70', texto: `Banco de dados: ${mb(u.banco_bytes)} de 500 MB (${pct(u.banco_bytes, LIMITES.banco)}%).` });
  if (c >= 0.75) n.push({ chave: 'conexoes150', texto: `Celulares conectados ao mesmo tempo nas últimas 24 horas: ${u.pico_24h} de 200 (${pct(u.pico_24h, LIMITES.conexoes)}%).` });
  return n;
}

export default async () => {
  const r = await supa('/rest/v1/rpc/uso_do_banco', { metodo: 'POST', corpo: {} });
  if (!r.ok) { console.error('uso-banco', r.status, JSON.stringify(r.dados).slice(0, 200)); return new Response('sem o script 109'); }
  const u = r.dados;
  const cfgR = await supa('/rest/v1/configuracoes?chave=eq.uso_banco&select=valor');
  const cfg = (cfgR.ok && cfgR.dados[0] && cfgR.dados[0].valor) || {};
  const avisos = cfg.avisos || {};
  const agora = Date.now();
  const novos = niveis(u).filter((n) => !avisos[n.chave] || agora - Date.parse(avisos[n.chave]) > 14 * 864e5);

  if (novos.length) {
    const dq = await supa('/rest/v1/configuracoes?chave=eq.dinamiquei&select=valor');
    const ids = ((dq.ok && dq.dados[0] && dq.dados[0].valor && dq.dados[0].valor.avisar) || []).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    let para = [];
    if (ids.length) {
      const p = await supa(`/rest/v1/perfis?select=nome,email&ativo=eq.true&id=in.(${ids.join(',')})`);
      if (p.ok) para = p.dados.filter((x) => emailReal(x.email)).map((x) => ({ email: x.email, name: x.nome }));
    }
    if (!para.length) para = [{ email: 'judforesti@gmail.com', name: 'Juliana' }];
    const m = modeloEmail({
      assunto: 'O banco da plataforma está chegando perto do limite',
      titulo: 'Hora de pensar no plano pago do Supabase',
      blocos: [
        { p: 'Como combinamos, aviso quando o banco da plataforma e do Dinamiquei chega perto do limite do plano grátis do Supabase. Hoje está assim:' },
        { lista: novos.map((n) => n.texto) },
        { p: `Educadores no Dinamiquei grátis: ${u.educadores} (${u.educadores_24h} nas últimas 24 horas). Aulas grátis que contaram neste mês: ${u.aulas_gratis_mes}.` },
        { titulo: 'O que fazer' },
        { lista: [
          'Plano Pro do Supabase: US$ 25 por mês (perto de R$ 140), com 100 GB de arquivos, 8 GB de banco, 500 conexões ao vivo e cópia de segurança todo dia.',
          'Para assinar: entre em supabase.com, abra a organização "Mentorei", clique em "Billing" (Cobrança), depois em "Change subscription plan" e escolha "Pro".',
          'Se preferir, me peça na conversa do Dinamiquei que eu abro a tela certa para você e confiro depois.',
        ] },
        { nota: 'Se passar do limite no plano grátis, o Supabase pode deixar o banco mais lento ou travar os envios de arquivos até o mês seguinte. Este aviso volta em 14 dias se continuar assim.' },
      ],
    });
    const env = await enviarEmail({ para, assunto: m.assunto, html: m.html, texto: m.texto });
    if (env.enviado) novos.forEach((n) => { avisos[n.chave] = new Date().toISOString(); });
    else console.error('uso-banco aviso', env.mensagem);
  }

  const valor = { ...cfg, avisos, ultimo: u };
  const g = await supa('/rest/v1/configuracoes?on_conflict=chave', { metodo: 'POST', prefer: 'resolution=merge-duplicates', corpo: { chave: 'uso_banco', valor, atualizado_em: new Date().toISOString() } });
  if (!g.ok) console.error('uso-banco salvar', g.status);
  return new Response(JSON.stringify({ ok: true, avisos: novos.map((n) => n.chave) }));
};
