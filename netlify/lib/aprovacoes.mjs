// Avisos das aprovações internas (script 97). Cada aviso sai por UM caminho: WhatsApp (número da plataforma, se estiver ligado e
// a pessoa autorizou em Aprovações › "Receber no WhatsApp") ou, senão, e-mail (Brevo). Dentro da plataforma o pedido aparece sempre.
//  processarAprovacao  depois de cada ação na tela (criar, responder, decidir, reenviar): pedido novo para quem ainda não foi avisado,
//                      "foi para a reunião", resultado, e o "Discordo" para quem pediu. Marca o que mandou: nunca repete.
//  cobrar              quem pediu aperta "Cobrar quem falta": lembrete (antes do prazo) ou "travado" (depois do prazo).
//  rodarLembretes      de hora em hora (aprovacoes-lembrete), das 8h às 20h: lembrete 1 dia antes do prazo e "travado" quando o
//                      prazo passa, SÓ para quem ainda não respondeu (decisão da Juliana, 17/12/2026).
import { supa, SITE } from './google.mjs';
import { enviarEmail, modeloEmail, emailReal } from './email.mjs';
import { enviarModelo, whatsappLigado } from './whatsapp.mjs';
import { RESPOSTAS, contagem, textoPrazo, textoResultado, primeiroNome, prazoVencido, precisaLembrete,
  precisaTravado, podeCobrar, dentroDoHorario, juntar } from '../../public/assets/aprovacoes-regras.js';

export const linkPedido = (id) => `${SITE}/app.html#/aprovacoes/${id}`;

// Modelos que precisam ser criados e aprovados na Meta (WhatsApp Manager › Modelos de mensagem), categoria Utilidade,
// idioma Português (BR), com um botão "Acessar o site" de link dinâmico: https://plataforma.mentorei.com.br/aprovacao.html?p={{1}}
export const MODELOS_WHATSAPP = {
  aprovacao_nova: 'Olá, {{1}}! Existe uma aprovação pendente para você na plataforma Mentorei.\n\nPedido: {{2}}\nQuem pediu: {{3}}\nResponder até: {{4}}\n\nToque no botão para ver o pedido e responder.',
  aprovacao_ciencia: 'Olá, {{1}}! {{2}} registrou uma decisão na plataforma Mentorei para você ficar sabendo: {{3}}.\n\nToque no botão para ver os detalhes.',
  aprovacao_lembrete: 'Olá, {{1}}! Lembrete: o pedido {{2}} espera a sua resposta até {{3}}.\n\nToque no botão para responder.',
  aprovacao_travada: 'Olá, {{1}}! O pedido {{2}} passou do prazo e está travado esperando a sua resposta.\n\nToque no botão para responder.',
  aprovacao_novidade: 'Olá, {{1}}! Novidade no pedido {{2}}: {{3}}.\n\nToque no botão para ver os detalhes.',
};

async function ler(caminho) { const r = await supa(caminho); return r.ok && Array.isArray(r.dados) ? r.dados : []; }
const marcarPessoa = (aId, pId, corpo) => supa(`/rest/v1/aprovacao_pessoas?aprovacao_id=eq.${aId}&perfil_id=eq.${pId}`, { metodo: 'PATCH', prefer: 'return=minimal', corpo });
const marcarPedido = (aId, corpo) => supa(`/rest/v1/aprovacoes?id=eq.${aId}`, { metodo: 'PATCH', prefer: 'return=minimal', corpo });

export async function lerPedido(id) {
  const [a] = await ler(`/rest/v1/aprovacoes?id=eq.${id}&select=*`);
  if (!a) return null;
  const pessoas = await ler(`/rest/v1/aprovacao_pessoas?aprovacao_id=eq.${id}&select=*&order=nome`);
  return { a, pessoas };
}
async function lerPerfis(ids) {
  const lista = [...new Set(ids.filter(Boolean))];
  if (!lista.length) return new Map();
  const ps = await ler(`/rest/v1/perfis?id=in.(${lista.join(',')})&select=id,nome,email,whatsapp,autorizacoes,termo_aceito_em,ativo,papel,tambem_mentor`);
  return new Map(ps.map((p) => [p.id, p]));
}

// Um aviso para uma pessoa. msg = { modelo, variaveis, assunto, titulo, blocos }. Devolve 'whatsapp' | 'email' | null.
export async function avisarPessoa(pessoa, a, msg) {
  if (!pessoa || pessoa.ativo === false) return null;
  const quer = !!(pessoa.autorizacoes && pessoa.autorizacoes.avisos_whatsapp);
  if (whatsappLigado() && quer && pessoa.whatsapp) {
    const w = await enviarModelo({ telefone: pessoa.whatsapp, modelo: msg.modelo, variaveis: msg.variaveis, sufixoLink: a.id });
    if (w.enviado) return 'whatsapp';
  }
  if (pessoa.termo_aceito_em && emailReal(pessoa.email)) {
    const e = modeloEmail({ assunto: msg.assunto, titulo: msg.titulo, blocos: [...msg.blocos, { botao: { texto: msg.botao || 'Abrir o pedido', link: linkPedido(a.id) } }] });
    const r = await enviarEmail({ para: [{ email: pessoa.email, name: pessoa.nome }], assunto: e.assunto, html: e.html, texto: e.texto });
    if (r.enviado) return 'email';
  }
  return null;
}

// ---------- as mensagens ----------
function detalhes(a, pessoas, pessoa) {
  const outras = pessoas.filter((p) => p.perfil_id !== pessoa.id).map((p) => primeiroNome(p.nome));
  return [`Pedido: ${a.titulo}`, `Quem pediu: ${a.criado_por_nome || 'equipe'}`, a.area ? `Área: ${a.area}` : '',
    a.custo ? `Quanto custa: ${a.custo}` : '', a.tipo === 'votacao' && a.prazo ? `Responder até: ${textoPrazo(a.prazo)}` : '',
    outras.length ? `Também ${a.tipo === 'votacao' ? 'votam' : 'recebem'}: ${juntar(outras)}` : ''].filter(Boolean);
}
function msgPedido(a, pessoas, pessoa) {
  const nome = primeiroNome(pessoa.nome), quem = primeiroNome(a.criado_por_nome) || 'A equipe';
  const v2 = a.versao > 1 ? ` (versão ${a.versao})` : '';
  const corpo = [...(a.descricao ? [{ p: a.descricao }] : []), ...(a.se_nao ? [{ p: `Se não aprovar: ${a.se_nao}` }] : [])];
  if (a.tipo === 'ciencia') {
    return { modelo: 'aprovacao_ciencia', variaveis: [nome, quem, a.titulo + v2],
      assunto: `Para você saber: ${a.titulo}`, titulo: 'Uma decisão para você ficar sabendo',
      blocos: [{ p: `Olá, ${nome}! ${quem} registrou uma decisão na plataforma Mentorei para você ficar sabendo.` }, { lista: detalhes(a, pessoas, pessoa) }, ...corpo,
        { nota: 'Não é preciso votar: abra o pedido e marque que viu.' }], botao: 'Abrir e marcar que vi' };
  }
  if (a.tipo === 'reuniao' || a.situacao === 'em_reuniao') {
    const txt = `${quem} vai levar este assunto para a reunião das sócias`;
    return { modelo: 'aprovacao_novidade', variaveis: [nome, a.titulo + v2, txt],
      assunto: `Para a reunião das sócias: ${a.titulo}`, titulo: 'Um assunto para a próxima reunião',
      blocos: [{ p: `Olá, ${nome}! ${txt}.` }, { lista: detalhes(a, pessoas, pessoa) }, ...corpo,
        { nota: 'A decisão é tomada na conversa e registrada na plataforma depois da reunião.' }] };
  }
  return { modelo: 'aprovacao_nova', variaveis: [nome, a.titulo + v2, a.criado_por_nome || quem, textoPrazo(a.prazo)],
    assunto: `Aprovação pendente: ${a.titulo}${v2}`, titulo: a.versao > 1 ? 'Uma nova versão espera a sua resposta' : 'Existe uma aprovação esperando você',
    blocos: [{ p: `Olá, ${nome}! ${quem} pediu a sua aprovação na plataforma Mentorei${a.versao > 1 ? ', numa nova versão do pedido' : ''}.` },
      { lista: detalhes(a, pessoas, pessoa) }, ...corpo,
      { nota: 'Para aprovar, todas as pessoas marcadas precisam concordar. Se achar que é preciso conversar, escolha "Precisa de reunião".' }],
    botao: 'Abrir e responder' };
}
function msgNovidade(a, pessoa, texto, extra = []) {
  const nome = primeiroNome(pessoa.nome);
  return { modelo: 'aprovacao_novidade', variaveis: [nome, a.titulo, texto],
    assunto: `${a.titulo}: ${texto.split(':')[0]}`, titulo: 'Novidade num pedido de aprovação',
    blocos: [{ p: `Olá, ${nome}! Novidade no pedido "${a.titulo}": ${texto}.` }, ...extra] };
}
function msgLembrete(a, pessoa, travado) {
  const nome = primeiroNome(pessoa.nome);
  if (travado) {
    return { modelo: 'aprovacao_travada', variaveis: [nome, a.titulo],
      assunto: `Travado esperando você: ${a.titulo}`, titulo: 'Um pedido está travado esperando a sua resposta',
      blocos: [{ p: `Olá, ${nome}! O pedido "${a.titulo}" passou do prazo (${textoPrazo(a.prazo)}) e está travado esperando a sua resposta.` },
        { nota: 'A aprovação só acontece com a resposta de todas as pessoas marcadas.' }], botao: 'Responder agora' };
  }
  return { modelo: 'aprovacao_lembrete', variaveis: [nome, a.titulo, textoPrazo(a.prazo)],
    assunto: `Lembrete: ${a.titulo}`, titulo: 'Um pedido espera a sua resposta',
    blocos: [{ p: `Olá, ${nome}! Lembrete: o pedido "${a.titulo}" espera a sua resposta até ${textoPrazo(a.prazo)}.` }], botao: 'Responder agora' };
}
const respostasEmLista = (pessoas) => pessoas.filter((p) => p.resposta).map((p) => `${p.nome}: ${RESPOSTAS[p.resposta] ? RESPOSTAS[p.resposta].nome : p.resposta}${p.comentario ? ` ("${p.comentario}")` : ''}`);

// ---------- depois de cada ação ----------
// eu = quem fez a ação (não recebe aviso do que ele mesmo fez). Devolve o que saiu: [{ nome, canal, tipo }].
export async function processarAprovacao(id, eu = null) {
  const pedido = await lerPedido(id);
  if (!pedido) return { ok: false, mensagem: 'Pedido não encontrado.' };
  const { a, pessoas } = pedido;
  const perfis = await lerPerfis([...pessoas.map((p) => p.perfil_id), a.criado_por]);
  const saiu = [];
  const agora = new Date().toISOString();
  const euId = eu && eu.id;

  // 1. pedido novo (ou nova versão) para quem ainda não foi avisado
  const recebePedido = a.situacao === 'aberta' || a.situacao === 'informada' || (a.tipo === 'reuniao' && a.situacao === 'em_reuniao');
  if (recebePedido) {
    for (const p of pessoas) {
      if (p.avisado_em || p.resposta) continue;
      const perfil = perfis.get(p.perfil_id);
      const canal = p.perfil_id === a.criado_por || p.perfil_id === euId ? null : await avisarPessoa(perfil, a, msgPedido(a, pessoas, perfil || p));
      await marcarPessoa(a.id, p.perfil_id, { avisado_em: agora, avisado_por: canal });
      if (canal) saiu.push({ nome: p.nome, canal, tipo: 'pedido' });
    }
    if (a.tipo === 'reuniao' && !a.reuniao_avisada_em) await marcarPedido(a.id, { reuniao_avisada_em: agora });
  }

  // todos os envolvidos (quem foi marcado + quem pediu), menos quem fez a ação
  const envolvidos = (excluir = []) => [...new Set([...pessoas.map((p) => p.perfil_id), a.criado_por])]
    .filter((x) => x && !excluir.includes(x)).map((x) => perfis.get(x)).filter(Boolean);

  // 2. alguém pediu reunião (na votação)
  if (a.situacao === 'em_reuniao' && a.tipo === 'votacao' && a.reuniao_pedida_em && !a.reuniao_avisada_em) {
    const texto = textoResultado(a, pessoas);
    for (const perfil of envolvidos([a.reuniao_pedida_por, euId])) {
      const canal = await avisarPessoa(perfil, a, msgNovidade(a, perfil, texto, a.reuniao_motivo ? [{ p: `Por quê: ${a.reuniao_motivo}` }] : []));
      if (canal) saiu.push({ nome: perfil.nome, canal, tipo: 'reuniao' });
    }
    await marcarPedido(a.id, { reuniao_avisada_em: agora });
  }

  // 3. resultado (aprovado, não aprovado, retirado)
  const fechado = ['aprovada', 'nao_aprovada', 'retirada'].includes(a.situacao);
  if (fechado && !a.resultado_avisado_em) {
    const texto = textoResultado(a, pessoas);
    const lista = respostasEmLista(pessoas);
    const extra = [...(lista.length ? [{ titulo: 'Respostas' }, { lista }] : []), ...(a.decisao ? [{ titulo: 'O que ficou decidido' }, { p: a.decisao }] : [])];
    for (const perfil of envolvidos([a.decidido_por, euId])) {
      const canal = await avisarPessoa(perfil, a, msgNovidade(a, perfil, texto, extra));
      if (canal) saiu.push({ nome: perfil.nome, canal, tipo: 'resultado' });
    }
    await marcarPedido(a.id, { resultado_avisado_em: agora });
    for (const p of pessoas.filter((x) => x.resposta === 'discordo' && !x.dono_avisado_em)) await marcarPessoa(a.id, p.perfil_id, { dono_avisado_em: agora });
  }

  // 4. "Discordo" com o pedido ainda aberto: quem pediu fica sabendo na hora (para ajustar, levar para a reunião ou esperar)
  if (!fechado && a.tipo === 'votacao') {
    for (const p of pessoas.filter((x) => x.resposta === 'discordo' && !x.dono_avisado_em)) {
      const dono = perfis.get(a.criado_por);
      if (dono && a.criado_por !== p.perfil_id) {
        const texto = `${primeiroNome(p.nome)} discordou`;
        const canal = await avisarPessoa(dono, a, msgNovidade(a, dono, texto, p.comentario ? [{ p: `Motivo: ${p.comentario}` }, { nota: 'Você pode ajustar e reenviar como nova versão, levar para a reunião ou esperar as outras respostas.' }] : []));
        if (canal) saiu.push({ nome: dono.nome, canal, tipo: 'discordo' });
      }
      await marcarPessoa(a.id, p.perfil_id, { dono_avisado_em: agora });
    }
  }
  return { ok: true, saiu };
}

// ---------- cobrança à mão ----------
export async function cobrar(id) {
  const pedido = await lerPedido(id);
  if (!pedido) return { ok: false, mensagem: 'Pedido não encontrado.' };
  const { a, pessoas } = pedido;
  if (a.tipo !== 'votacao' || a.situacao !== 'aberta') return { ok: false, mensagem: 'Este pedido não está esperando respostas.' };
  const perfis = await lerPerfis(pessoas.map((p) => p.perfil_id));
  const travado = prazoVencido(a);
  const saiu = [], esperar = [];
  for (const p of contagem(pessoas).faltam) {
    if (!podeCobrar(p)) { esperar.push(p.nome); continue; }
    const perfil = perfis.get(p.perfil_id);
    const canal = await avisarPessoa(perfil, a, msgLembrete(a, perfil || p, travado));
    await marcarPessoa(a.id, p.perfil_id, { cobrado_em: new Date().toISOString(), ...(travado ? { travado_em: new Date().toISOString() } : {}) });
    saiu.push({ nome: p.nome, canal });
  }
  return { ok: true, saiu, esperar };
}

// ---------- de hora em hora ----------
export async function rodarLembretes(agora = new Date()) {
  const r = { lembretes: 0, travados: 0, pendentes: 0, fora_do_horario: false };
  // ações cuja chamada da tela falhou (ficaram sem aviso há mais de 10 minutos)
  const dezMin = new Date(agora.getTime() - 10 * 60000).toISOString();
  const tresDias = new Date(agora.getTime() - 3 * 86400000).toISOString();
  const recentes = await ler(`/rest/v1/aprovacoes?atualizado_em=gte.${tresDias}&atualizado_em=lte.${dezMin}&select=id`);
  for (const x of recentes) { const s = await processarAprovacao(x.id); r.pendentes += (s.saiu || []).length; }

  if (!dentroDoHorario(agora)) { r.fora_do_horario = true; return r; }
  const abertas = await ler('/rest/v1/aprovacoes?situacao=eq.aberta&tipo=eq.votacao&prazo=not.is.null&select=*');
  for (const a of abertas) {
    const pessoas = await ler(`/rest/v1/aprovacao_pessoas?aprovacao_id=eq.${a.id}&select=*`);
    const alvo = pessoas.filter((p) => precisaLembrete(a, p, agora) || precisaTravado(a, p, agora));
    if (!alvo.length) continue;
    const perfis = await lerPerfis(alvo.map((p) => p.perfil_id));
    for (const p of alvo) {
      const travado = precisaTravado(a, p, agora);
      const perfil = perfis.get(p.perfil_id);
      await avisarPessoa(perfil, a, msgLembrete(a, perfil || p, travado));
      await marcarPessoa(a.id, p.perfil_id, travado ? { travado_em: agora.toISOString() } : { lembrete_em: agora.toISOString() });
      if (travado) r.travados += 1; else r.lembretes += 1;
    }
  }
  return r;
}

