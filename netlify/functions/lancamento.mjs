// Gestão › Lançamentos (script 108), só a administração.
// acao 'situacao' {lancamento_id}: Google (conectado, conta, permissão do Drive) e Meta (ligada, o que falta).
// acao 'pastas' {lancamento_id}: cria as pastas do Drive (Reels, Vídeos, Artes, Materiais de marketing) e dá acesso de edição às
//   sócias e à equipe da administração, sem e-mail do Google. Chamada sozinha pela tela na primeira vez que o painel abre.
// acao 'acesso' {lancamento_id, email, avisar}: dá acesso a mais alguém (avisar = o Google manda o convite por e-mail).
// acao 'listar' {lancamento_id, pasta}: o que está na pasta do Drive.
// acao 'subir' {lancamento_id, pasta, nome, mime, conteudo (base64, até 4 MB), titulo, codigo}: sobe para o Drive e anota a peça.
// Arquivo de qualquer tamanho (vídeos inclusive, até 5 GB), em 3 passos: acao 'subir-inicio' {lancamento_id, pasta, nome, mime,
//   tamanho} → {sessao, parte}; partes de até 3 MB em POST com Content-Type application/octet-stream e os cabeçalhos X-Lancamento,
//   X-Sessao, X-Inicio, X-Total → {proximo} ou, na última, {arquivo}; acao 'anotar' {lancamento_id, pasta, drive_id, titulo,
//   codigo, situacao} guarda a peça. Nada passa pelo Supabase.
// acao 'meta' {lancamento_id}: puxa os números dos anúncios (campanhas com o prefixo) e dos posts do Instagram.
import { json, quemPede, supa, acessoGoogle, contaGoogle, env } from '../lib/google.mjs';
import { garantirPastas, darAcesso, listarPasta, subirArquivo, driveCompleto, temDrive, situacaoMeta, anunciosMeta, postsInstagram, pecaDoAnuncio, codigoInstagram, PASTAS,
  PARTE, ehSessaoDoDrive, iniciarEnvio, enviarParte, lerArquivo } from '../lib/lancamento.mjs';

export const config = { path: '/api/lancamento', method: 'POST' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

async function lerLancamento(id) {
  const r = await supa(`/rest/v1/lancamentos?id=eq.${id}&select=*`);
  return r.ok && r.dados && r.dados[0] ? r.dados[0] : null;
}
const gravar = (id, corpo) => supa(`/rest/v1/lancamentos?id=eq.${id}`, { metodo: 'PATCH', prefer: 'return=minimal', corpo });

export default async (req) => {
  const eu = await quemPede(req);
  if (!eu) return json({ mensagem: 'Faça login de novo.' }, 401);
  if (eu.papel !== 'admin') return json({ mensagem: 'Só a administração.' }, 403);
  // parte de um arquivo grande (corpo = os bytes; o resto vem nos cabeçalhos): vai direto para a sessão de envio do Google
  if (/application\/octet-stream/i.test(req.headers.get('content-type') || '')) return parteDoEnvio(req);
  let b = {}; try { b = await req.json(); } catch (_) { return json({ mensagem: 'Pedido inválido.' }, 400); }
  if (!UUID.test(String(b.lancamento_id || ''))) return json({ mensagem: 'Lançamento inválido.' }, 400);
  const l = await lerLancamento(b.lancamento_id);
  if (!l) return json({ mensagem: 'Lançamento não encontrado.' }, 404);

  if (b.acao === 'situacao') {
    const conta = await contaGoogle();
    const m = situacaoMeta(env);
    return json({ ok: true,
      google: { conectado: !!(conta && conta.refresh_token), email: conta && conta.email, drive: temDrive(conta), completo: driveCompleto(conta) },
      meta: { ligada: m.ligada, falta: m.falta, ultima: (l.config && l.config.meta) || null } });
  }

  if (b.acao === 'meta') {
    const m = situacaoMeta(env);
    if (!m.ligada) return json({ ok: false, mensagem: 'A ligação com a Meta ainda não foi feita.', falta: m.falta }, 400);
    const desde = String(b.desde || '').match(/^\d{4}-\d{2}-\d{2}$/) ? b.desde
      : ((l.marcos || []).map((x) => x.de).filter(Boolean).sort()[0] || String(l.criado_em).slice(0, 10));
    const [pecasR, postsR] = await Promise.all([
      supa(`/rest/v1/lancamento_pecas?lancamento_id=eq.${l.id}&select=id,codigo`),
      supa(`/rest/v1/lancamento_posts?lancamento_id=eq.${l.id}&select=id,link,externo_id,rede`),
    ]);
    const pecas = pecasR.ok ? pecasR.dados : [];
    const posts = postsR.ok ? postsR.dados : [];
    const res = { ok: true, anuncios: 0, instagram: 0, avisos: [], em: new Date().toISOString() };
    const agora = new Date().toISOString();
    try {
      const a = await anunciosMeta(m, { prefixo: l.prefixo_anuncios, desde, ate: hoje() });
      if (a.aviso) res.avisos.push(a.aviso);
      for (const x of a.anuncios) {
        const ja = posts.find((p) => p.externo_id === x.externo_id);
        if (ja) await supa(`/rest/v1/lancamento_posts?id=eq.${ja.id}`, { metodo: 'PATCH', prefer: 'return=minimal', corpo: { numeros: x.numeros, numeros_em: agora, numeros_origem: 'meta' } });
        else {
          const peca = pecaDoAnuncio(x.titulo, pecas);
          await supa('/rest/v1/lancamento_posts', { metodo: 'POST', prefer: 'return=minimal', corpo: {
            lancamento_id: l.id, rede: 'meta', patrocinado: true, titulo: x.titulo, externo_id: x.externo_id, peca_id: peca ? peca.id : null,
            numeros: x.numeros, numeros_em: agora, numeros_origem: 'meta', criado_por: eu.id } });
        }
        res.anuncios++;
      }
    } catch (e) { res.avisos.push(String(e.message || e)); }
    try {
      const links = posts.filter((p) => p.link && /instagram\.com/i.test(p.link)).map((p) => p.link);
      const ig = await postsInstagram(m, { desde, hashtag: l.config && l.config.hashtag, links });
      if (ig.aviso) res.avisos.push(ig.aviso);
      for (const x of ig.posts) {
        const ja = posts.find((p) => p.externo_id === x.externo_id) || posts.find((p) => p.link && codigoInstagram(p.link) === x.codigo);
        if (ja) await supa(`/rest/v1/lancamento_posts?id=eq.${ja.id}`, { metodo: 'PATCH', prefer: 'return=minimal', corpo: { externo_id: x.externo_id, numeros: x.numeros, numeros_em: agora, numeros_origem: 'meta' } });
        else await supa('/rest/v1/lancamento_posts', { metodo: 'POST', prefer: 'return=minimal', corpo: {
          lancamento_id: l.id, rede: 'instagram', patrocinado: false, titulo: x.titulo, link: x.link, externo_id: x.externo_id, publicado_em: x.publicado_em,
          numeros: x.numeros, numeros_em: agora, numeros_origem: 'meta', criado_por: eu.id } });
        res.instagram++;
      }
    } catch (e) { res.avisos.push(String(e.message || e)); }
    res.ok = res.avisos.length === 0 || res.anuncios + res.instagram > 0;
    await gravar(l.id, { config: { ...(l.config || {}), meta: res } });
    return json(res, res.ok ? 200 : 502);
  }

  // daqui para baixo, Google Drive
  const acesso = await acessoGoogle();
  if (!acesso) return json({ mensagem: 'O Google não está conectado. No Painel, clique em "Conectar Google Agenda".', semGoogle: true }, 400);
  if (acesso.erro) return json({ mensagem: acesso.erro, semGoogle: true }, 400);

  if (b.acao === 'pastas') {
    try {
      const d = await garantirPastas(acesso.token, l);
      // acesso de edição para a administração ativa (sócias e Cintia), menos a dona da conta do Google
      const eq = await supa('/rest/v1/perfis?papel=eq.admin&ativo=is.true&select=id,nome,email');
      const ja = new Map((d.acesso || []).map((x) => [String(x.email).toLowerCase(), x]));
      const dona = String(acesso.email || '').toLowerCase();
      const novos = [];
      for (const p of (eq.ok ? eq.dados : [])) {
        const email = String(p.email || '').toLowerCase();
        if (!EMAIL.test(email) || email === dona || (ja.get(email) && ja.get(email).ok)) continue;
        novos.push({ ...(await darAcesso(acesso.token, d.pasta.id, email)), nome: p.nome });
      }
      d.acesso = [...(d.acesso || []).filter((x) => !novos.some((n) => n.email === String(x.email).toLowerCase())), ...novos];
      d.dona = acesso.email;
      const g = await gravar(l.id, { drive: d });
      if (!g.ok) return json({ mensagem: 'As pastas foram criadas, mas não deu para guardar no lançamento.' }, 500);
      return json({ ok: true, drive: d });
    } catch (e) { return json({ mensagem: String(e.message || e) }, 502); }
  }

  const d = l.drive || {};
  if (b.acao === 'acesso') {
    const email = String(b.email || '').trim().toLowerCase();
    if (!EMAIL.test(email)) return json({ mensagem: 'E-mail inválido.' }, 400);
    if (!d.pasta) return json({ mensagem: 'As pastas do Drive ainda não foram criadas.' }, 400);
    const r = await darAcesso(acesso.token, d.pasta.id, email, { avisar: !!b.avisar });
    const nd = { ...d, acesso: [...(d.acesso || []).filter((x) => String(x.email).toLowerCase() !== email), { ...r, nome: b.nome || null }] };
    await gravar(l.id, { drive: nd });
    return json({ ok: r.ok, drive: nd, mensagem: r.erro }, r.ok ? 200 : 400);
  }

  const pasta = String(b.pasta || '');
  if (!PASTAS.some(([k]) => k === pasta)) return json({ mensagem: 'Pasta inválida.' }, 400);
  if (!d[pasta] || !d[pasta].id) return json({ mensagem: 'As pastas do Drive ainda não foram criadas.', semPasta: true }, 400);

  if (b.acao === 'listar') {
    try {
      const conta = await contaGoogle();
      const arquivos = await listarPasta(acesso.token, d[pasta].id);
      return json({ ok: true, arquivos, completo: driveCompleto(conta), link: d[pasta].link });
    } catch (e) { return json({ mensagem: String(e.message || e) }, 502); }
  }

  // arquivo de qualquer tamanho: 1) 'subir-inicio' abre o envio no Google; 2) o navegador manda as partes (octet-stream, acima);
  // 3) 'anotar' guarda a peça no painel com o arquivo que chegou
  if (b.acao === 'subir-inicio') {
    const nome = String(b.nome || '').trim().slice(0, 200);
    const tamanho = Number(b.tamanho);
    if (!nome || !Number.isFinite(tamanho) || tamanho <= 0) return json({ mensagem: 'Escolha o arquivo.' }, 400);
    if (tamanho > 5 * 1024 * 1024 * 1024) return json({ mensagem: 'Arquivo grande demais (até 5 GB).' }, 413);
    try {
      const sessao = await iniciarEnvio(acesso.token, d[pasta].id, nome, String(b.mime || ''), tamanho);
      return json({ ok: true, sessao, parte: PARTE });
    } catch (e) { return json({ mensagem: String(e.message || e) }, 502); }
  }

  if (b.acao === 'anotar') {
    const id = String(b.drive_id || '');
    if (!/^[\w-]{10,}$/.test(id)) return json({ mensagem: 'Arquivo inválido.' }, 400);
    const f = await lerArquivo(acesso.token, id);
    if (!f || !(f.parents || []).includes(d[pasta].id)) return json({ mensagem: 'O arquivo não está na pasta do lançamento.' }, 400);
    return anotarPeca(l, pasta, f, b, eu);
  }

  if (b.acao === 'subir') {
    const nome = String(b.nome || '').trim().slice(0, 200);
    const conteudo = String(b.conteudo || '');
    if (!nome || !conteudo) return json({ mensagem: 'Escolha o arquivo.' }, 400);
    const buffer = Buffer.from(conteudo, 'base64');
    if (buffer.length > 4.2 * 1024 * 1024) return json({ mensagem: 'Arquivo grande demais para subir por aqui (até 4 MB). Abra a pasta no Drive e suba lá.' }, 413);
    try {
      const f = await subirArquivo(acesso.token, d[pasta].id, nome, String(b.mime || ''), buffer);
      return anotarPeca(l, pasta, f, b, eu);
    } catch (e) { return json({ mensagem: String(e.message || e) }, 502); }
  }

  return json({ mensagem: 'Ação desconhecida.' }, 400);
};

const SITUACOES = ['ideia', 'gravar', 'editar', 'aprovar', 'pronto', 'publicado', 'pausado'];
// guarda (ou atualiza) a peça do painel ligada ao arquivo do Drive
async function anotarPeca(l, pasta, f, b, eu) {
  const r = await supa('/rest/v1/lancamento_pecas?on_conflict=lancamento_id,drive_id', { metodo: 'POST', prefer: 'resolution=merge-duplicates,return=representation', corpo: {
    lancamento_id: l.id, pasta, titulo: String(b.titulo || '').trim().slice(0, 200) || f.nome, drive_id: f.id, link: f.link, mime: f.mime, tamanho: f.tamanho,
    codigo: String(b.codigo || '').trim().slice(0, 40) || null, situacao: SITUACOES.includes(b.situacao) ? b.situacao : 'pronto',
    criado_por: eu.id } });
  const { parents, ...arquivo } = f;
  return json({ ok: true, arquivo, peca: r.ok && r.dados ? r.dados[0] : null });
}

// uma parte do arquivo: cabeçalhos X-Lancamento, X-Sessao (endereço do Google), X-Inicio e X-Total; corpo = até 3 MB
async function parteDoEnvio(req) {
  const h = (k) => req.headers.get(k) || '';
  const id = h('x-lancamento');
  const sessao = h('x-sessao');
  const inicio = Number(h('x-inicio'));
  const total = Number(h('x-total'));
  if (!UUID.test(id) || !(await lerLancamento(id))) return json({ mensagem: 'Lançamento inválido.' }, 400);
  if (!ehSessaoDoDrive(sessao)) return json({ mensagem: 'Envio inválido.' }, 400);
  if (!Number.isInteger(inicio) || inicio < 0 || !Number.isInteger(total) || total <= 0) return json({ mensagem: 'Parte inválida.' }, 400);
  const buffer = Buffer.from(await req.arrayBuffer());
  if (!buffer.length || buffer.length > PARTE || inicio + buffer.length > total) return json({ mensagem: 'Parte inválida.' }, 400);
  if (inicio + buffer.length < total && buffer.length % (256 * 1024) !== 0) return json({ mensagem: 'Parte inválida.' }, 400);
  const acesso = await acessoGoogle();
  if (!acesso || acesso.erro) return json({ mensagem: (acesso && acesso.erro) || 'O Google não está conectado.', semGoogle: true }, 400);
  try {
    const r = await enviarParte(acesso.token, sessao, buffer, inicio, total);
    return json({ ok: true, ...r });
  } catch (e) { return json({ mensagem: String(e.message || e) }, 502); }
}
