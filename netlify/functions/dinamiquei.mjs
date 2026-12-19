// Dinamiquei grátis (script 109): conta do educador de fora da Mentorei, com e-mail e senha próprios
// (não é o login da plataforma). O site do Ao Vivo repassa /api/dinamiquei para cá.
// POST /api/dinamiquei {acao, ...}
//   cadastrar {nome, email, whatsapp, senha, atuacao, area, onde, turma, conteudos, termos, origem, utm, bot}
//   entrar {email, senha} · sair {token} · eu {token}
//   nova_aula {token, titulo} · duplicar {token, sessao} · apagar {token, sessao}
//   esqueci {email} · nova_senha {codigo, senha} · interesse {token, onde}
// Cada aula grátis só conta quando acontece (gatilhos do script 109); aqui é só a conta e a lista de aulas.
import { json, supa, env, SUPABASE_URL } from '../lib/google.mjs';
import { enviarEmail, modeloEmail, emailReal } from '../lib/email.mjs';
import { hashSenha, conferirSenha, fingirSenha, novoToken, hashToken, emailValido, problemaDaSenha, texto, soDigitos, ATUACOES, ONDE, TURMAS } from '../lib/dinamiquei.mjs';

export const config = { path: '/api/dinamiquei', method: ['POST'], rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] } };

const SITE_AOVIVO = () => env('AOVIVO_SITE') || 'https://mentorei-aovivo.netlify.app';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIAS_SESSAO = 60;
const enc = encodeURIComponent;
const erro = (mensagem, status = 400, extra = {}) => json({ ok: false, mensagem, ...extra }, status);
const lista = (r) => (r && r.ok && Array.isArray(r.dados) ? r.dados : []);

// mensagem do banco (raise exception) para mostrar na tela
const doBanco = (r, padrao) => (r && r.dados && (r.dados.message || r.dados.mensagem)) || padrao;

export default async (req) => {
  if (!env('SUPABASE_SECRET_KEY')) return erro('O servidor está sem a chave do banco.', 500);
  let b = {};
  try { b = await req.json(); } catch (_) { return erro('Pedido inválido.'); }
  const acao = String(b.acao || '');
  try {
    if (acao === 'cadastrar') return await cadastrar(b);
    if (acao === 'entrar') return await entrar(b);
    if (acao === 'esqueci') return await esqueci(b);
    if (acao === 'nova_senha') return await novaSenha(b);
    const quem = await pelaSessao(b.token);
    if (!quem) return erro('Sua entrada venceu. Entre de novo com o seu e-mail e a sua senha.', 401, { sair: true });
    if (acao === 'eu') return await eu(quem);
    if (acao === 'sair') { await supa(`/rest/v1/dinamiquei_tokens?hash=eq.${hashToken(b.token)}`, { metodo: 'DELETE' }); return json({ ok: true }); }
    if (acao === 'nova_aula') return await novaAula(quem, b);
    if (acao === 'duplicar') return await duplicar(quem, b);
    if (acao === 'apagar') return await apagar(quem, b);
    if (acao === 'interesse') return await interesse(quem, b);
    return erro('Ação desconhecida.');
  } catch (e) {
    console.error('dinamiquei', acao, e && e.message);
    return erro('Não conseguimos fazer isso agora. Tente de novo em instantes.', 500);
  }
};

/* ---------- sessão ---------- */
async function criarSessao(educadorId) {
  const token = novoToken();
  const expira = new Date(Date.now() + DIAS_SESSAO * 864e5).toISOString();
  const r = await supa('/rest/v1/dinamiquei_tokens', { metodo: 'POST', corpo: { hash: hashToken(token), educador_id: educadorId, tipo: 'sessao', expira_em: expira } });
  if (!r.ok) throw new Error(`token: ${r.status}`);
  return token;
}

async function pelaSessao(token) {
  if (!token || String(token).length < 30 || String(token).length > 100) return null;
  const h = hashToken(token);
  const t = lista(await supa(`/rest/v1/dinamiquei_tokens?hash=eq.${h}&tipo=eq.sessao&select=educador_id,expira_em`))[0];
  if (!t || Date.parse(t.expira_em) < Date.now()) return null;
  const e = lista(await supa(`/rest/v1/dinamiquei_educadores?id=eq.${t.educador_id}&ativo=eq.true&select=id,nome,email,whatsapp,atuacao,area,onde,turma,plano,quer_conteudos,ultimo_acesso_em,interesse_em`))[0];
  if (!e) return null;
  // renova a entrada e marca o acesso, no máximo uma vez por hora
  if (!e.ultimo_acesso_em || Date.now() - Date.parse(e.ultimo_acesso_em) > 3600e3) {
    await Promise.all([
      supa(`/rest/v1/dinamiquei_educadores?id=eq.${e.id}`, { metodo: 'PATCH', corpo: { ultimo_acesso_em: new Date().toISOString() } }),
      supa(`/rest/v1/dinamiquei_tokens?hash=eq.${h}`, { metodo: 'PATCH', corpo: { expira_em: new Date(Date.now() + DIAS_SESSAO * 864e5).toISOString() } }),
    ]);
  }
  return e;
}

const publico = (e) => ({ nome: e.nome, email: e.email, whatsapp: e.whatsapp, atuacao: e.atuacao, area: e.area, plano: e.plano, interesse: !!e.interesse_em });

/* ---------- cadastrar ---------- */
async function cadastrar(b) {
  if (b.bot) return json({ ok: true, token: null }); // campo invisível preenchido = robô
  const nome = texto(b.nome, 80), email = texto(b.email, 160).toLowerCase(), whatsapp = soDigitos(b.whatsapp);
  const atuacao = ATUACOES[b.atuacao] ? b.atuacao : null, onde = ONDE[b.onde] ? b.onde : null, turma = TURMAS[b.turma] ? b.turma : null;
  const area = texto(b.area, 120) || null;
  if (nome.length < 2) return erro('Escreva o seu nome.');
  if (!emailValido(email)) return erro('Confira o e-mail.');
  if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 13)) return erro('Confira o WhatsApp, com o DDD.');
  const p = problemaDaSenha(b.senha, email);
  if (p) return erro(p);
  if (!b.termos) return erro('Para criar a conta, marque que leu e aceita os termos de uso.');

  const ja = lista(await supa(`/rest/v1/dinamiquei_educadores?email=ilike.${enc(email.replace(/[%_\\]/g, (c) => `\\${c}`))}&select=id`));
  if (ja.length) return erro('Este e-mail já tem conta no Dinamiquei. Entre com a sua senha ou use "Esqueci a senha".', 409, { existe: true });

  const agora = new Date().toISOString();
  const utm = b.utm && typeof b.utm === 'object' ? Object.fromEntries(Object.entries(b.utm).slice(0, 8).map(([k, v]) => [texto(k, 30), texto(v, 120)])) : null;
  const r = await supa('/rest/v1/dinamiquei_educadores', {
    metodo: 'POST', prefer: 'return=representation',
    corpo: {
      nome, email, whatsapp: whatsapp || null, atuacao, area, onde, turma,
      quer_conteudos: !!b.conteudos, consentiu_em: b.conteudos ? agora : null, aceitou_termos_em: agora,
      senha_hash: await hashSenha(b.senha), origem: texto(b.origem, 80) || 'pagina-presente', utm, ultimo_acesso_em: agora,
    },
  });
  if (!r.ok) {
    if (r.status === 409) return erro('Este e-mail já tem conta no Dinamiquei. Entre com a sua senha ou use "Esqueci a senha".', 409, { existe: true });
    throw new Error(`cadastro: ${r.status} ${JSON.stringify(r.dados).slice(0, 200)}`);
  }
  const e = r.dados[0];
  const token = await criarSessao(e.id);

  // aula de exemplo, Vendas › Pessoa física, funil (só com a autorização) e e-mail de boas-vindas; nada disso impede a conta
  await Promise.allSettled([
    supa('/rest/v1/rpc/dinamiquei_nova_aula', { metodo: 'POST', corpo: { p_educador: e.id, p_titulo: 'Minha primeira aula (exemplo)', p_exemplo: true } }),
    supa('/rest/v1/rpc/registrar_pessoa_fisica', { metodo: 'POST', corpo: {
      p_nome: nome, p_email: email, p_whatsapp: whatsapp || '', p_cargo: [ATUACOES[atuacao], area].filter(Boolean).join(' · '),
      p_ferramenta: 'Dinamiquei grátis', p_conteudos: b.conteudos ? true : null } }),
    b.conteudos ? noFunil(e) : null,
    boasVindas(e),
  ]);
  return json({ ok: true, token, educador: publico(e) });
}

async function noFunil(e) {
  const cfg = lista(await supa('/rest/v1/configuracoes?chave=eq.dinamiquei&select=valor'))[0];
  const funil = cfg && cfg.valor && cfg.valor.funil;
  if (!funil || !UUID.test(funil)) return;
  const f = lista(await supa(`/rest/v1/funis?id=eq.${funil}&arquivado=eq.false&select=id`))[0];
  if (!f) return;
  const fora = lista(await supa(`/rest/v1/descadastros?email=ilike.${enc(e.email)}&select=email&limit=1`));
  if (fora.length) return;
  await supa('/rest/v1/funil_membros?on_conflict=funil_id,email', {
    metodo: 'POST', prefer: 'resolution=ignore-duplicates',
    corpo: { funil_id: funil, email: e.email.toLowerCase(), nome: e.nome, origem: 'Dinamiquei grátis · cadastro', status: 'ativo', proximo_envio_em: new Date().toISOString() },
  });
}

async function boasVindas(e) {
  const site = SITE_AOVIVO();
  const primeiro = e.nome.split(' ')[0];
  const m = modeloEmail({
    assunto: 'Seu Dinamiquei está pronto',
    titulo: `${primeiro}, seu Dinamiquei está pronto`,
    blocos: [
      { p: 'Que bom ter você com a gente. A sua conta já está criada e deixamos uma aula de exemplo pronta, com nuvem de palavras, quiz, votação e escala, para você ver como funciona.' },
      { botao: { texto: 'Abrir Minhas aulas', link: `${site}/minhas-aulas.html` } },
      { titulo: 'Seu primeiro teste, em 5 minutos' },
      { lista: [
        'Abra a aula de exemplo e clique em "Projetar os slides".',
        'Entre com o seu celular pelo QR code, como a turma vai entrar.',
        'Avance pelas atividades e veja as respostas aparecerem na tela.',
      ] },
      { p: 'No plano grátis você tem 2 aulas ao vivo por mês, com até 30 pessoas em cada, e todas as atividades. Ensaiar não gasta: a aula só conta quando 3 pessoas ou mais entram.' },
      { nota: 'Para entrar de novo, use este e-mail e a senha que você criou. Se esquecer a senha, é só clicar em "Esqueci a senha" na página de entrada.' },
    ],
    rodape: 'Você recebeu este e-mail porque criou a sua conta no Dinamiquei, da Mentorei.',
  });
  const r = await enviarEmail({ para: [{ email: e.email, name: e.nome }], assunto: m.assunto, html: m.html, texto: m.texto });
  if (!r.enviado) console.error('dinamiquei boas-vindas', r.mensagem);
}

/* ---------- entrar ---------- */
async function entrar(b) {
  const email = texto(b.email, 160).toLowerCase(), senha = String(b.senha || '');
  if (!emailValido(email) || !senha) return erro('Confira o e-mail e a senha.');
  const e = lista(await supa(`/rest/v1/dinamiquei_educadores?email=ilike.${enc(email.replace(/[%_\\]/g, (c) => `\\${c}`))}&select=id,nome,email,whatsapp,atuacao,area,plano,interesse_em,senha_hash,tentativas,bloqueado_ate,ativo`))[0];
  if (!e || !e.ativo) { await fingirSenha(senha); return erro('E-mail ou senha não conferem.', 401); }
  if (e.bloqueado_ate && Date.parse(e.bloqueado_ate) > Date.now()) {
    const min = Math.ceil((Date.parse(e.bloqueado_ate) - Date.now()) / 60000);
    return erro(`Muitas tentativas com a senha errada. Espere ${min} minuto${min > 1 ? 's' : ''} ou use "Esqueci a senha".`, 429);
  }
  if (!(await conferirSenha(senha, e.senha_hash))) {
    const t = (e.tentativas || 0) + 1;
    const corpo = t >= 8 ? { tentativas: 0, bloqueado_ate: new Date(Date.now() + 15 * 60000).toISOString() } : { tentativas: t };
    await supa(`/rest/v1/dinamiquei_educadores?id=eq.${e.id}`, { metodo: 'PATCH', corpo });
    return erro('E-mail ou senha não conferem.', 401);
  }
  await supa(`/rest/v1/dinamiquei_educadores?id=eq.${e.id}`, { metodo: 'PATCH', corpo: { tentativas: 0, bloqueado_ate: null, ultimo_acesso_em: new Date().toISOString() } });
  // limpa entradas vencidas da pessoa
  await supa(`/rest/v1/dinamiquei_tokens?educador_id=eq.${e.id}&expira_em=lt.${enc(new Date().toISOString())}`, { metodo: 'DELETE' });
  return json({ ok: true, token: await criarSessao(e.id), educador: publico(e) });
}

/* ---------- esqueci a senha ---------- */
async function esqueci(b) {
  const email = texto(b.email, 160).toLowerCase();
  const pronto = json({ ok: true, mensagem: 'Se este e-mail tiver conta, chega em instantes um link para criar uma senha nova. Confira também o spam.' });
  if (!emailValido(email)) return erro('Confira o e-mail.');
  const e = lista(await supa(`/rest/v1/dinamiquei_educadores?email=ilike.${enc(email.replace(/[%_\\]/g, (c) => `\\${c}`))}&ativo=eq.true&select=id,nome,email`))[0];
  if (!e) return pronto;
  // no máximo um e-mail a cada 2 minutos por pessoa
  const recente = lista(await supa(`/rest/v1/dinamiquei_tokens?educador_id=eq.${e.id}&tipo=eq.senha&criado_em=gt.${enc(new Date(Date.now() - 120e3).toISOString())}&select=hash&limit=1`));
  if (recente.length) return pronto;
  const codigo = novoToken();
  await supa('/rest/v1/dinamiquei_tokens', { metodo: 'POST', corpo: { hash: hashToken(codigo), educador_id: e.id, tipo: 'senha', expira_em: new Date(Date.now() + 2 * 3600e3).toISOString() } });
  const link = `${SITE_AOVIVO()}/minhas-aulas.html#senha=${codigo}`;
  const m = modeloEmail({
    assunto: 'Criar uma senha nova no Dinamiquei',
    titulo: 'Vamos criar uma senha nova',
    blocos: [
      { p: `Oi, ${e.nome.split(' ')[0]}! Recebemos um pedido para trocar a senha da sua conta do Dinamiquei.` },
      { botao: { texto: 'Criar a senha nova', link } },
      { nota: 'O link vale por 2 horas e funciona uma vez só. Se não foi você que pediu, pode ignorar este e-mail: a sua senha continua a mesma.' },
    ],
    rodape: 'Mensagem automática do Dinamiquei, da Mentorei.',
  });
  const r = await enviarEmail({ para: [{ email: e.email, name: e.nome }], assunto: m.assunto, html: m.html, texto: m.texto });
  if (!r.enviado) console.error('dinamiquei esqueci', r.mensagem);
  return pronto;
}

async function novaSenha(b) {
  const codigo = String(b.codigo || '');
  if (codigo.length < 30 || codigo.length > 100) return erro('Este link não vale mais. Peça outro em "Esqueci a senha".', 400);
  const t = lista(await supa(`/rest/v1/dinamiquei_tokens?hash=eq.${hashToken(codigo)}&tipo=eq.senha&select=educador_id,expira_em,usado_em`))[0];
  if (!t || t.usado_em || Date.parse(t.expira_em) < Date.now()) return erro('Este link não vale mais. Peça outro em "Esqueci a senha".', 400);
  const e = lista(await supa(`/rest/v1/dinamiquei_educadores?id=eq.${t.educador_id}&ativo=eq.true&select=id,nome,email,whatsapp,atuacao,area,plano,interesse_em`))[0];
  if (!e) return erro('Conta não encontrada.', 404);
  const p = problemaDaSenha(b.senha, e.email);
  if (p) return erro(p);
  const agora = new Date().toISOString();
  await supa(`/rest/v1/dinamiquei_tokens?hash=eq.${hashToken(codigo)}`, { metodo: 'PATCH', corpo: { usado_em: agora } });
  await supa(`/rest/v1/dinamiquei_educadores?id=eq.${e.id}`, { metodo: 'PATCH', corpo: { senha_hash: await hashSenha(b.senha), senha_trocada_em: agora, tentativas: 0, bloqueado_ate: null, ultimo_acesso_em: agora } });
  // quem estava com a senha antiga sai de todos os aparelhos
  await supa(`/rest/v1/dinamiquei_tokens?educador_id=eq.${e.id}&tipo=eq.sessao`, { metodo: 'DELETE' });
  return json({ ok: true, token: await criarSessao(e.id), educador: publico(e) });
}

/* ---------- minhas aulas ---------- */
async function eu(e) {
  const r = await supa('/rest/v1/rpc/dinamiquei_minhas_aulas', { metodo: 'POST', corpo: { p_educador: e.id } });
  if (!r.ok) throw new Error(`minhas aulas: ${r.status}`);
  return json({ ok: true, educador: publico(e), ...r.dados });
}

async function novaAula(e, b) {
  const r = await supa('/rest/v1/rpc/dinamiquei_nova_aula', { metodo: 'POST', corpo: { p_educador: e.id, p_titulo: texto(b.titulo, 80) || 'Minha aula', p_exemplo: !!b.exemplo } });
  if (!r.ok) return erro(doBanco(r, 'Não consegui criar a aula.'));
  return json({ ok: true, aula: r.dados });
}

async function duplicar(e, b) {
  if (!UUID.test(String(b.sessao || ''))) return erro('Aula não encontrada.');
  const r = await supa('/rest/v1/rpc/dinamiquei_duplicar', { metodo: 'POST', corpo: { p_educador: e.id, p_sessao: b.sessao } });
  if (!r.ok) return erro(doBanco(r, 'Não consegui fazer a cópia.'));
  return json({ ok: true, aula: r.dados });
}

async function apagar(e, b) {
  if (!UUID.test(String(b.sessao || ''))) return erro('Aula não encontrada.');
  const r = await supa('/rest/v1/rpc/dinamiquei_apagar_aula', { metodo: 'POST', corpo: { p_educador: e.id, p_sessao: b.sessao } });
  if (!r.ok) return erro(doBanco(r, 'Não consegui apagar a aula.'));
  const d = await supa(`/rest/v1/aovivo_sessoes?id=eq.${b.sessao}&educador_id=eq.${e.id}`, { metodo: 'DELETE', prefer: 'return=representation' });
  if (!d.ok || !lista(d).length) return erro('Não consegui apagar a aula.');
  if (r.dados && r.dados.apagar_pasta) await apagarPasta(`${b.sessao}/`).catch((x) => console.error('dinamiquei pasta', x && x.message));
  return json({ ok: true });
}

// os slides ficam em aovivo-slides/<aula>/<lote>/<n>.jpg
async function apagarPasta(prefixo) {
  const chave = env('SUPABASE_SECRET_KEY');
  const h = { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' };
  const caminhos = [];
  const pastas = [prefixo];
  while (pastas.length && caminhos.length < 3000) {
    const p = pastas.shift();
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/list/aovivo-slides`, { method: 'POST', headers: h, body: JSON.stringify({ prefix: p, limit: 1000, offset: 0 }) });
    if (!r.ok) break;
    for (const it of await r.json()) {
      if (it.id) caminhos.push(p + it.name);
      else pastas.push(`${p}${it.name}/`);
    }
  }
  for (let i = 0; i < caminhos.length; i += 500) {
    await fetch(`${SUPABASE_URL}/storage/v1/object/aovivo-slides`, { method: 'DELETE', headers: h, body: JSON.stringify({ prefixes: caminhos.slice(i, i + 500) }) });
  }
}

/* ---------- quero o plano completo ---------- */
const ONDES = ['ia', 'pessoas', 'aulas', 'materiais', 'pagina', 'minhas_aulas'];
async function interesse(e, b) {
  const onde = ONDES.includes(b.onde) ? b.onde : 'minhas_aulas';
  const atual = lista(await supa(`/rest/v1/dinamiquei_educadores?id=eq.${e.id}&select=interesse_vezes,interesse_onde,interesse_avisado_em`))[0] || {};
  const lugares = Array.from(new Set([...(atual.interesse_onde || []), onde]));
  const agora = new Date().toISOString();
  await supa(`/rest/v1/dinamiquei_educadores?id=eq.${e.id}`, { metodo: 'PATCH', corpo: {
    interesse_em: agora, interesse_vezes: (atual.interesse_vezes || 0) + 1, interesse_onde: lugares,
    interesse_avisado_em: atual.interesse_avisado_em || agora } });
  if (!atual.interesse_avisado_em) await avisarInteresse(e, onde).catch((x) => console.error('dinamiquei interesse', x && x.message));
  return json({ ok: true });
}

const LUGAR = { ia: 'no botão da IA "Deixar do jeito Mentorei"', pessoas: 'no limite de 30 pessoas', aulas: 'no limite de 2 aulas por mês', materiais: 'nos materiais por e-mail', pagina: 'na página do presente', minhas_aulas: 'em Minhas aulas' };
async function avisarInteresse(e, onde) {
  const cfg = lista(await supa('/rest/v1/configuracoes?chave=eq.dinamiquei&select=valor'))[0];
  const ids = ((cfg && cfg.valor && cfg.valor.avisar) || []).filter((x) => UUID.test(x));
  let para = [];
  if (ids.length) para = lista(await supa(`/rest/v1/perfis?select=nome,email&ativo=eq.true&id=in.(${ids.join(',')})`)).filter((x) => emailReal(x.email)).map((x) => ({ email: x.email, name: x.nome }));
  if (!para.length) para = [{ email: 'contato@mentorei.com.br', name: 'Mentorei' }];
  const zap = e.whatsapp ? `https://wa.me/${e.whatsapp.length <= 11 ? '55' : ''}${e.whatsapp}` : null;
  const m = modeloEmail({
    assunto: `Dinamiquei: ${e.nome} quer o plano completo`,
    titulo: 'Interesse no plano completo do Dinamiquei',
    blocos: [
      { p: `${e.nome} clicou ${LUGAR[onde] || 'em Minhas aulas'} para saber do plano completo.` },
      { lista: [`E-mail: ${e.email}`, e.whatsapp && `WhatsApp: ${e.whatsapp}`, e.atuacao && `Atua como: ${ATUACOES[e.atuacao] || e.atuacao}`, e.area && `Tema: ${e.area}`].filter(Boolean) },
      zap ? { botao: { texto: 'Chamar no WhatsApp', link: zap } } : { botao: { texto: 'Responder por e-mail', link: `mailto:${e.email}` } },
      { nota: 'Avisamos uma vez por pessoa. A lista completa fica na plataforma, em Gestão › Aulas ao vivo › Dinamiquei grátis.' },
    ],
  });
  const r = await enviarEmail({ para, assunto: m.assunto, html: m.html, texto: m.texto });
  if (!r.enviado) console.error('dinamiquei aviso interesse', r.mensagem);
}
