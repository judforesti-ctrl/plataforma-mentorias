// Reuniões marcadas pela plataforma (com clientes, fornecedores ou entre a equipe):
//  equipe    lista quem da equipe pode ser chamado (nome e se tem e-mail)
//  criar     guarda a reunião e cria o convite na Google Agenda conectada, com link do Meet; o Google avisa todos os envolvidos
//  mudar     muda a reunião e o mesmo convite (sem duplicar)
//  enviar    cria o convite de uma reunião que ficou sem ele (Google desconectado na hora)
//  cancelar  cancela a reunião e o convite (o Google avisa os convidados); na que se repete, cancela todas as vezes
//  parar     reunião que se repete: para de repetir daqui para a frente (as que já passaram continuam na agenda)
// O convite fica guardado na própria reunião (google_evento_id), fora da sincronização automática: ela nunca mexe nele.
// Reunião que se repete (script 92, pedido da Cintia, 16/12/2026): recorrencia {freq, ate, vezes}; o convite leva a regra (RRULE).
// Os e-mails de fora usados ficam em convidados_salvos (script 92, pedido da Cintia): viram sugestão na próxima reunião.
import { json, supa, quemPede, acessoGoogle, agenda, FUSO, SITE } from '../lib/google.mjs';
import { emailReal } from '../lib/email.mjs';
import { REPETICOES, rruleDaReuniao, temRepeticao, somarDias, hoje } from '../../public/assets/agenda-regras.js';

export const config = { path: '/api/reuniao', method: 'POST' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/, HORA = /^\d{2}:\d{2}$/;

const ehEquipe = (p) => p.papel === 'admin' || p.papel === 'mentor' || p.tambem_mentor;
const minutos = (h) => { const [a, b] = String(h).slice(0, 5).split(':').map(Number); return a * 60 + b; };

async function lerEquipe() {
  const r = await supa('/rest/v1/perfis?ativo=eq.true&or=(papel.eq.admin,papel.eq.mentor,tambem_mentor.eq.true)&select=id,nome,email,papel,tambem_mentor,foto_url&order=nome');
  return (r.ok && Array.isArray(r.dados)) ? r.dados : [];
}
async function lerReuniao(id) {
  const r = await supa(`/rest/v1/agenda_reunioes?id=eq.${id}&select=*`);
  return (r.ok && r.dados && r.dados[0]) || null;
}
async function gravar(id, corpo) {
  const r = await supa(`/rest/v1/agenda_reunioes?id=eq.${id}`, { metodo: 'PATCH', corpo, prefer: 'return=representation' });
  return r.ok && r.dados && r.dados[0];
}

// Confere o que veio da tela. Devolve { erro } ou os campos limpos.
function limpar(b, equipe) {
  const titulo = String(b.titulo || '').trim().slice(0, 200);
  if (titulo.length < 2) return { erro: 'Escreva o assunto da reunião.' };
  const dia = String(b.dia || ''), hi = String(b.hora_inicio || '').slice(0, 5), hf = String(b.hora_fim || '').slice(0, 5);
  if (!DIA.test(dia) || !HORA.test(hi) || !HORA.test(hf)) return { erro: 'Dia ou horário inválido.' };
  if (minutos(hf) <= minutos(hi)) return { erro: 'O fim precisa ser depois do início.' };
  const ids = [...new Set((Array.isArray(b.participantes) ? b.participantes : []).map(String).filter((x) => UUID.test(x)))];
  const pessoas = ids.map((id) => equipe.find((p) => p.id === id)).filter(Boolean);
  const convidados = [...new Set((Array.isArray(b.convidados) ? b.convidados : []).map((x) => String(x).trim().toLowerCase()).filter((x) => EMAIL.test(x)))].slice(0, 50);
  if (!pessoas.length && !convidados.length) return { erro: 'Marque pelo menos uma pessoa da equipe ou um e-mail de fora.' };
  const pauta = String(b.pauta || '').trim().slice(0, 4000) || null;
  const rec = limparRepeticao(b.recorrencia, dia);
  if (rec && rec.erro) return rec;
  return { titulo, dia, hora_inicio: hi, hora_fim: hf, participantes: pessoas.map((p) => p.id), participantes_nomes: pessoas.map((p) => p.nome), convidados, pauta, recorrencia: rec };
}
// {freq, ate, vezes} → limpo, ou null (não repete)
function limparRepeticao(x, dia) {
  if (!x || typeof x !== 'object' || !x.freq) return null;
  if (!REPETICOES.some(([k]) => k && k === x.freq)) return { erro: 'Repetição inválida.' };
  const vezes = Number(x.vezes) > 0 ? Math.min(400, Math.round(Number(x.vezes))) : null;
  const ate = !vezes && DIA.test(String(x.ate || '')) ? String(x.ate) : null;
  if (vezes != null && vezes < 2) return { erro: 'Para repetir, escolha pelo menos 2 vezes.' };
  if (ate && ate <= dia) return { erro: 'O último dia da repetição precisa ser depois do primeiro.' };
  return { freq: x.freq, ate, vezes };
}
// sem o script 92 a coluna "recorrencia" não existe: grava sem ela (e a tela avisa)
const semColuna = (r) => r && r.status === 400 && /recorrencia/i.test(JSON.stringify(r.dados || ''));

// Guarda os e-mails de fora (clientes, fornecedores) usados no convite: a próxima reunião sugere. Sem o script 92, não faz nada.
async function guardarConvidados(emails, equipe) {
  const daEquipe = new Set(equipe.map((p) => String(p.email || '').toLowerCase()));
  const lista = [...new Set((emails || []).map((e) => String(e).toLowerCase()))].filter((e) => e && !daEquipe.has(e));
  if (!lista.length) return;
  const ja = await supa(`/rest/v1/convidados_salvos?email=in.(${lista.map((e) => `"${encodeURIComponent(e)}"`).join(',')})&select=email,vezes`);
  if (!ja.ok || !Array.isArray(ja.dados)) return;
  const agora = new Date().toISOString();
  for (const e of lista) {
    const x = ja.dados.find((y) => y.email === e);
    if (x) await supa(`/rest/v1/convidados_salvos?email=eq.${encodeURIComponent(e)}`, { metodo: 'PATCH', prefer: 'return=minimal', corpo: { vezes: (x.vezes || 0) + 1, ultimo_em: agora } });
    else await supa('/rest/v1/convidados_salvos', { metodo: 'POST', prefer: 'return=minimal', corpo: { email: e, vezes: 1, ultimo_em: agora } });
  }
}

// Cria ou muda o convite na Google Agenda (com o Meet). Devolve { google, mensagem?, reuniao, semEmail }.
async function convidar(r, equipe, opcoes = {}) {
  const acesso = await acessoGoogle();
  if (!acesso) return { google: 'desconectada', reuniao: r };
  if (acesso.erro) return { google: 'erro', mensagem: acesso.erro, reuniao: r };
  const conta = String(acesso.email || '').toLowerCase();
  const semEmail = [];
  const emails = [];
  for (const id of r.participantes || []) {
    const p = equipe.find((x) => x.id === id);
    if (!p) continue;
    if (emailReal(p.email)) emails.push(p.email.toLowerCase()); else semEmail.push(p.nome);
  }
  const attendees = [...new Set([...emails, ...(r.convidados || [])])].filter((e) => e !== conta).map((email) => ({ email }));
  const ini = new Date(`${r.dia}T${String(r.hora_inicio).slice(0, 5)}:00-03:00`), fim = new Date(`${r.dia}T${String(r.hora_fim).slice(0, 5)}:00-03:00`);
  const corpo = {
    summary: `${r.titulo} · Mentorei`,
    description: [r.pauta ? `Pauta:\n${r.pauta}` : '', `Reunião marcada pela plataforma de mentorias da Mentorei (${SITE}).`].filter(Boolean).join('\n\n'),
    start: { dateTime: ini.toISOString(), timeZone: FUSO }, end: { dateTime: fim.toISOString(), timeZone: FUSO },
    attendees, guestsCanInviteOthers: true, guestsCanModify: false, reminders: { useDefault: true }, status: 'confirmed',
  };
  const regra = rruleDaReuniao(r);
  if (regra) corpo.recurrence = [regra];
  let res = null, criado = false;
  // deixou de repetir (ou passou a repetir): o convite antigo sai e entra um novo (o Google não troca bem a série no mesmo convite)
  if (r.google_evento_id && opcoes.trocarSerie) {
    await agenda(acesso.token, `/calendars/primary/events/${encodeURIComponent(r.google_evento_id)}?sendUpdates=all`, { metodo: 'DELETE' });
    r = { ...r, google_evento_id: null };
  }
  if (r.google_evento_id) {
    res = await agenda(acesso.token, `/calendars/primary/events/${encodeURIComponent(r.google_evento_id)}?conferenceDataVersion=1&sendUpdates=all`, { metodo: 'PATCH', corpo });
    if (res.status === 404 || res.status === 410) res = null;              // o convite foi apagado à mão: cria outro
  }
  if (!res) {
    criado = true;
    res = await agenda(acesso.token, '/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all', { metodo: 'POST',
      corpo: { ...corpo, conferenceData: { createRequest: { requestId: `mnt-reuniao-${r.id}-${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } });
  }
  if (!res.ok) return { google: 'erro', mensagem: `A Google Agenda recusou o convite (erro ${res.status}).`, reuniao: r, semEmail };
  const ev = res.dados || {};
  const video = ((ev.conferenceData && ev.conferenceData.entryPoints) || []).find((e) => e.entryPointType === 'video');
  const meet = ev.hangoutLink || (video && video.uri) || r.meet_link || null;
  const novo = await gravar(r.id, { google_evento_id: ev.id || r.google_evento_id, meet_link: meet, convites_enviados_em: new Date().toISOString() });
  return { google: criado ? 'criada' : 'atualizada', reuniao: novo || { ...r, google_evento_id: ev.id, meet_link: meet }, link: ev.htmlLink, semEmail };
}

export default async (req) => {
  const eu = await quemPede(req);
  if (!eu) return json({ mensagem: 'Faça login de novo.' }, 401);
  if (!ehEquipe(eu)) return json({ mensagem: 'Só a equipe marca reuniões.' }, 403);
  let b; try { b = await req.json(); } catch (_) { return json({ mensagem: 'Pedido inválido.' }, 400); }
  const equipe = await lerEquipe();

  if (b.acao === 'equipe') {
    const sv = await supa('/rest/v1/convidados_salvos?select=email,nome,organizacao,vezes,ultimo_em&order=ultimo_em.desc&limit=500');
    return json({ ok: true, equipe: equipe.map((p) => ({ id: p.id, nome: p.nome, papel: p.papel, socia: p.papel === 'admin' && !!p.tambem_mentor, foto_url: p.foto_url, temEmail: emailReal(p.email) })),
      salvos: sv.ok && Array.isArray(sv.dados) ? sv.dados : null });
  }

  if (b.acao === 'criar') {
    const dados = limpar(b, equipe);
    if (dados.erro) return json({ mensagem: dados.erro }, 400);
    const { recorrencia, ...semRep } = dados;
    let ins = await supa('/rest/v1/agenda_reunioes', { metodo: 'POST', corpo: { ...semRep, ...(recorrencia ? { recorrencia } : {}), criado_por: eu.id }, prefer: 'return=representation' });
    let faltou92 = false;
    if (!ins.ok && recorrencia && semColuna(ins)) {
      faltou92 = true;
      ins = await supa('/rest/v1/agenda_reunioes', { metodo: 'POST', corpo: { ...semRep, criado_por: eu.id }, prefer: 'return=representation' });
    }
    if (!ins.ok) return json({ mensagem: ins.status === 404 ? 'Falta rodar o script 18-reunioes.sql no Supabase.' : `Não consegui guardar a reunião (${ins.status}).` }, 500);
    const r = ins.dados[0];
    const res = await convidar(r, equipe);
    await guardarConvidados(r.convidados, equipe).catch(() => null);
    return json({ ok: true, ...res, ...(faltou92 ? { aviso: 'A reunião foi marcada só para este dia: para repetir, falta rodar o script 92 no Supabase.' } : {}) });
  }

  if (!UUID.test(String(b.id || ''))) return json({ mensagem: 'Reunião inválida.' }, 400);
  const r = await lerReuniao(b.id);
  if (!r) return json({ mensagem: 'Reunião não encontrada.' }, 404);
  if (eu.papel !== 'admin' && r.criado_por !== eu.id) return json({ mensagem: 'Só quem marcou a reunião (ou a administração) pode mudar ou cancelar.' }, 403);

  if (b.acao === 'mudar') {
    if (r.situacao === 'cancelada') return json({ mensagem: 'Esta reunião foi cancelada.' }, 400);
    const dados = limpar(b, equipe);
    if (dados.erro) return json({ mensagem: dados.erro }, 400);
    const temColuna = 'recorrencia' in r;
    const repetiaAntes = temRepeticao(r);
    const { recorrencia, ...semRep } = dados;
    const novo = await gravar(r.id, temColuna ? dados : semRep);
    if (!novo) return json({ mensagem: 'Não consegui guardar a mudança.' }, 500);
    const trocarSerie = temColuna && repetiaAntes !== temRepeticao(novo);
    const res = await convidar(novo, equipe, { trocarSerie });
    await guardarConvidados((novo.convidados || []).filter((e) => !(r.convidados || []).includes(e)), equipe).catch(() => null);
    return json({ ok: true, ...res, ...(!temColuna && recorrencia ? { aviso: 'A mudança foi guardada, mas sem repetir: falta rodar o script 92 no Supabase.' } : {}) });
  }
  if (b.acao === 'enviar') {
    if (r.situacao === 'cancelada') return json({ mensagem: 'Esta reunião foi cancelada.' }, 400);
    const res = await convidar(r, equipe);
    return json({ ok: true, ...res });
  }
  if (b.acao === 'parar') {
    if (!temRepeticao(r)) return json({ mensagem: 'Esta reunião não se repete.' }, 400);
    const ontem = somarDias(hoje(), -1);
    if (ontem < r.dia) return json({ mensagem: 'A primeira vez ainda não aconteceu: para tirar todas, use "Cancelar reunião".' }, 400);
    const novo = await gravar(r.id, { recorrencia: { ...r.recorrencia, ate: ontem, vezes: null } });
    if (!novo) return json({ mensagem: 'Não consegui guardar agora.' }, 500);
    const res = novo.google_evento_id ? await convidar(novo, equipe) : { google: 'sem_convite', reuniao: novo };
    return json({ ok: true, ...res });
  }
  if (b.acao === 'cancelar') {
    let google = 'sem_convite';
    if (r.google_evento_id) {
      const acesso = await acessoGoogle();
      if (acesso && !acesso.erro) {
        const del = await agenda(acesso.token, `/calendars/primary/events/${encodeURIComponent(r.google_evento_id)}?sendUpdates=all`, { metodo: 'DELETE' });
        google = del.ok || del.status === 404 || del.status === 410 ? 'cancelada' : 'erro';
      } else google = 'desconectada';
    }
    const novo = await gravar(r.id, { situacao: 'cancelada' });
    if (!novo) return json({ mensagem: 'Não consegui cancelar agora.' }, 500);
    return json({ ok: true, google, reuniao: novo });
  }
  return json({ mensagem: 'Ação desconhecida.' }, 400);
};
