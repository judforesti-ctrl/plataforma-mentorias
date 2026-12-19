// Peças do servidor para Gestão › Lançamentos (script 108): pastas do Google Drive do lançamento e números da Meta.
// O Drive é o da conta Google conectada no Painel (a mesma das cópias de segurança e das gravações). Com a permissão "drive.file"
// a plataforma cria as pastas, dá acesso às sócias, sobe arquivos e vê o que ela mesma subiu; para ver também o que as sócias sobem
// direto no Drive, a conta precisa ter dado a permissão completa do Drive (conectar o Google de novo no Painel, uma vez).
// Meta (Instagram e anúncios): só lê, e só quando existirem o token e os ids nas variáveis da Netlify (ver `situacaoMeta`).

export const PASTAS = [
  ['reels', 'Reels'], ['videos', 'Vídeos'], ['artes', 'Artes'], ['materiais', 'Materiais de marketing'],
];
const PASTA_MIME = 'application/vnd.google-apps.folder';

// ---------- Google Drive ----------
export async function drive(token, caminho, { metodo = 'GET', corpo, headers = {} } = {}) {
  const r = await fetch(`https://www.googleapis.com${caminho}`, { method: metodo, headers: { Authorization: `Bearer ${token}`, ...headers }, body: corpo });
  const t = await r.text();
  let dados = null; try { dados = t ? JSON.parse(t) : null; } catch (_) { dados = t; }
  return { ok: r.ok, status: r.status, dados };
}
// permissão completa do Drive (lê o que outras pessoas sobem nas pastas); "drive.file" só vê o que a plataforma criou
export const driveCompleto = (conta) => /\/auth\/drive(\s|$)/.test(String((conta && conta.scope) || ''));
export const temDrive = (conta) => /\/auth\/drive(\.file)?(\s|$)/.test(String((conta && conta.scope) || ''));

const nomeRaiz = (l) => `Lançamento · ${String(l.nome || 'sem nome').replace(/[\\/]/g, '-').slice(0, 120)}`;

async function pastaValida(token, id) {
  if (!id) return null;
  const g = await drive(token, `/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,trashed,webViewLink&supportsAllDrives=true`);
  return g.ok && g.dados && !g.dados.trashed ? { id: g.dados.id, link: g.dados.webViewLink } : null;
}
async function criarPasta(token, nome, pai) {
  const c = await drive(token, '/drive/v3/files?fields=id,webViewLink&supportsAllDrives=true', {
    metodo: 'POST', headers: { 'Content-Type': 'application/json' },
    corpo: JSON.stringify({ name: nome, mimeType: PASTA_MIME, ...(pai ? { parents: [pai] } : {}) }),
  });
  if (!c.ok) throw new Error(c.status === 403 ? 'O Google não deu permissão de Drive: no Painel, conecte o Google de novo e aceite o Drive.' : `O Google Drive não deixou criar a pasta (${c.status}).`);
  return { id: c.dados.id, link: c.dados.webViewLink };
}

// Cria (ou acha de novo) a pasta do lançamento e as quatro de dentro. Não mexe no que já existe.
export async function garantirPastas(token, l) {
  const atual = (l.drive && typeof l.drive === 'object') ? l.drive : {};
  const novo = { ...atual };
  novo.pasta = (await pastaValida(token, atual.pasta && atual.pasta.id)) || await criarPasta(token, nomeRaiz(l));
  for (const [k, nome] of PASTAS) {
    novo[k] = (await pastaValida(token, atual[k] && atual[k].id)) || await criarPasta(token, nome, novo.pasta.id);
  }
  novo.criado_em = atual.criado_em || new Date().toISOString();
  return novo;
}

// Dá acesso de edição a uma pessoa (pasta de cima; as de dentro herdam). Sem e-mail do Google, a não ser que `avisar`.
export async function darAcesso(token, pastaId, email, { avisar = false } = {}) {
  const r = await drive(token, `/drive/v3/files/${encodeURIComponent(pastaId)}/permissions?sendNotificationEmail=${avisar ? 'true' : 'false'}&supportsAllDrives=true&fields=id`, {
    metodo: 'POST', headers: { 'Content-Type': 'application/json' },
    corpo: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
  });
  if (r.ok) return { email, ok: true, avisado: avisar, em: new Date().toISOString() };
  const msg = String((r.dados && r.dados.error && r.dados.error.message) || '');
  let erro = `O Google não deixou dar acesso (${r.status}).`;
  if (/notif|non-google|not.*google account|sem conta/i.test(msg)) erro = 'Este e-mail não tem conta Google: só dá para dar acesso mandando o convite do Google por e-mail.';
  else if (/outside|domain|organiza/i.test(msg) || r.status === 403) erro = 'O Google da Mentorei não deixa compartilhar com este e-mail (fora da organização).';
  return { email, ok: false, erro, precisaAvisar: /conta Google/.test(erro), em: new Date().toISOString() };
}

// Arquivos de uma pasta (os mais novos primeiro).
export async function listarPasta(token, pastaId) {
  const campos = 'nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,thumbnailLink,webViewLink,webContentLink,exportLinks,iconLink,videoMediaMetadata(durationMillis),owners(displayName,emailAddress),lastModifyingUser(displayName,emailAddress))';
  const q = encodeURIComponent(`'${pastaId}' in parents and trashed=false`);
  const out = [];
  let pagina = '';
  for (let i = 0; i < 10; i++) {
    const r = await drive(token, `/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=200&fields=${encodeURIComponent(campos)}&supportsAllDrives=true&includeItemsFromAllDrives=true${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`);
    if (!r.ok) throw new Error(r.status === 404 ? 'A pasta não foi achada no Drive (foi apagada?).' : `O Google Drive não deixou ler a pasta (${r.status}).`);
    out.push(...((r.dados && r.dados.files) || []));
    pagina = r.dados && r.dados.nextPageToken;
    if (!pagina) break;
  }
  return out.filter((f) => f.mimeType !== PASTA_MIME).map((f) => ({
    id: f.id, nome: f.name, mime: f.mimeType, tamanho: f.size ? Number(f.size) : null, criado: f.createdTime, mudado: f.modifiedTime,
    miniatura: f.thumbnailLink || null, link: f.webViewLink, baixar: linkBaixar(f), icone: f.iconLink || null,
    duracao: f.videoMediaMetadata && f.videoMediaMetadata.durationMillis ? Math.round(Number(f.videoMediaMetadata.durationMillis) / 1000) : null,
    quem: (f.lastModifyingUser && (f.lastModifyingUser.displayName || f.lastModifyingUser.emailAddress)) || (f.owners && f.owners[0] && (f.owners[0].displayName || f.owners[0].emailAddress)) || null,
  }));
}

// ---------- envio em partes (qualquer tamanho, vídeos inclusive) ----------
// O navegador manda o arquivo em pedaços de 3 MB para /api/lancamento e o servidor repassa cada pedaço para o Google
// ("upload retomável" do Drive). Assim nada passa do limite de 6 MB por pedido da Netlify e nada vai para o Supabase.
export const PARTE = 3 * 1024 * 1024; // múltiplo de 256 KB, como o Google pede
export const ehSessaoDoDrive = (u) => {
  try {
    const x = new URL(String(u || ''));
    return x.protocol === 'https:' && x.hostname === 'www.googleapis.com' && x.pathname === '/upload/drive/v3/files' && !!x.searchParams.get('upload_id');
  } catch (_) { return false; }
};
const CAMPOS_ARQUIVO = 'id,name,mimeType,size,createdTime,thumbnailLink,webViewLink,webContentLink,parents';

// abre o envio no Google e devolve o endereço da sessão (onde vão as partes)
export async function iniciarEnvio(token, pastaId, nome, mime, tamanho) {
  const r = await fetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=${encodeURIComponent(CAMPOS_ARQUIVO)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime || 'application/octet-stream', 'X-Upload-Content-Length': String(tamanho) },
    body: JSON.stringify({ name: nome, parents: [pastaId] }),
  });
  const sessao = r.headers.get('location');
  if (!r.ok || !sessao) throw new Error(r.status === 403 ? 'O Google não deu permissão de Drive: no Painel, conecte o Google de novo e aceite o Drive.' : `O Google Drive não deixou começar o envio (${r.status}).`);
  return sessao;
}

// manda uma parte; devolve { proximo } enquanto falta, ou { arquivo } quando o Google termina de receber
export async function enviarParte(token, sessao, buffer, inicio, total) {
  const fim = inicio + buffer.length - 1;
  const r = await fetch(sessao, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Range': `bytes ${inicio}-${fim}/${total}` },
    body: buffer,
  });
  if (r.status === 308) {
    const faixa = r.headers.get('range'); // "bytes=0-3145727"
    const m = faixa && faixa.match(/-(\d+)$/);
    return { proximo: m ? Number(m[1]) + 1 : 0 };
  }
  const t = await r.text();
  let f = null; try { f = t ? JSON.parse(t) : null; } catch (_) { f = null; }
  if (!r.ok || !f || !f.id) throw new Error(r.status === 404 || r.status === 410 ? 'O envio expirou no Google. Tente subir de novo.' : `O Google Drive recusou o arquivo (${r.status}).`);
  return { arquivo: formatarArquivo(f) };
}

// dados de um arquivo do Drive (para anotar a peça depois do envio)
export async function lerArquivo(token, id) {
  const r = await drive(token, `/drive/v3/files/${encodeURIComponent(id)}?fields=${encodeURIComponent(CAMPOS_ARQUIVO + ',exportLinks')}&supportsAllDrives=true`);
  return r.ok && r.dados ? { ...formatarArquivo(r.dados), parents: r.dados.parents || [] } : null;
}

// link para baixar: arquivo comum baixa direto; documento do Google sai em PDF (ou Excel, para planilha)
export function linkBaixar(f) {
  const mime = String(f.mimeType || f.mime || '');
  const id = encodeURIComponent(f.id);
  if (!mime.startsWith('application/vnd.google-apps')) return f.webContentLink || `https://drive.google.com/uc?export=download&id=${id}`;
  const ex = f.exportLinks || {};
  if (/spreadsheet/.test(mime)) return ex['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] || `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
  if (/presentation/.test(mime)) return ex['application/pdf'] || `https://docs.google.com/presentation/d/${id}/export/pdf`;
  if (/document/.test(mime)) return ex['application/pdf'] || `https://docs.google.com/document/d/${id}/export?format=pdf`;
  return ex['application/pdf'] || Object.values(ex)[0] || null;
}
const formatarArquivo = (f) => ({
  id: f.id, nome: f.name, mime: f.mimeType, tamanho: f.size ? Number(f.size) : null, criado: f.createdTime,
  miniatura: f.thumbnailLink || null, link: f.webViewLink, baixar: linkBaixar(f),
});

export async function subirArquivo(token, pastaId, nome, mime, buffer) {
  const limite = `mentorei${Date.now()}`;
  const meta = JSON.stringify({ name: nome, parents: [pastaId] });
  const corpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`),
    buffer, Buffer.from(`\r\n--${limite}--`),
  ]);
  const r = await drive(token, `/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=${encodeURIComponent(CAMPOS_ARQUIVO)}`, {
    metodo: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${limite}` }, corpo,
  });
  if (!r.ok) throw new Error(`O Google Drive recusou o arquivo (${r.status}).`);
  const f = formatarArquivo(r.dados);
  return { ...f, tamanho: f.tamanho == null ? buffer.length : f.tamanho };
}

// ---------- Meta (Instagram e anúncios) ----------
export function situacaoMeta(env) {
  const token = env('META_TOKEN') || env('WHATSAPP_TOKEN');
  const falta = [];
  if (!token) falta.push('META_TOKEN');
  if (!env('META_ADS_CONTA')) falta.push('META_ADS_CONTA');
  if (!env('META_IG_ID')) falta.push('META_IG_ID');
  return { token, conta: String(env('META_ADS_CONTA') || '').replace(/^act_/, ''), ig: env('META_IG_ID'),
    versao: env('META_API_VERSAO') || env('WHATSAPP_API_VERSAO') || 'v26.0', falta, ligada: !!token && (!!env('META_ADS_CONTA') || !!env('META_IG_ID')) };
}

async function grafo(m, caminho, params = {}) {
  const u = new URL(/^https?:/.test(caminho) ? caminho : `https://graph.facebook.com/${m.versao}/${caminho.replace(/^\//, '')}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  if (!u.searchParams.has('access_token')) u.searchParams.set('access_token', m.token);
  const r = await fetch(u.toString());
  const t = await r.text();
  let dados = null; try { dados = t ? JSON.parse(t) : null; } catch (_) { dados = t; }
  return { ok: r.ok, status: r.status, dados };
}
const erroMeta = (r) => String((r.dados && r.dados.error && r.dados.error.message) || `erro ${r.status}`);

// cadastros que a Meta conta como "lead" ou "cadastro completo"
const ACOES_CADASTRO = ['lead', 'offsite_conversion.fb_pixel_lead', 'onsite_conversion.lead_grouped', 'complete_registration', 'offsite_conversion.fb_pixel_complete_registration'];
export function numerosDoAnuncio(linha) {
  const acoes = Array.isArray(linha.actions) ? linha.actions : [];
  // a mesma pessoa pode aparecer em mais de um tipo de ação de cadastro: vale o maior
  const cadastros = Math.max(0, ...acoes.filter((a) => ACOES_CADASTRO.includes(a.action_type)).map((a) => Number(a.value) || 0));
  return {
    gasto: Math.round((Number(linha.spend) || 0) * 100) / 100,
    alcance: Number(linha.reach) || 0,
    visualizacoes: Number(linha.impressions) || 0,
    cliques: Number(linha.inline_link_clicks || linha.clicks) || 0,
    cadastros,
  };
}

// Anúncios das campanhas cujo nome tem o prefixo do lançamento (ex.: "FM"), de `desde` até `ate`.
export async function anunciosMeta(m, { prefixo, desde, ate }) {
  if (!m.conta) return { anuncios: [], aviso: 'Falta o número da conta de anúncios (META_ADS_CONTA).' };
  const out = [];
  let r = await grafo(m, `act_${m.conta}/insights`, {
    level: 'ad', fields: 'ad_id,ad_name,adset_name,campaign_name,spend,reach,impressions,clicks,inline_link_clicks,actions',
    time_range: { since: desde, until: ate }, limit: '500',
    ...(prefixo ? { filtering: [{ field: 'campaign.name', operator: 'CONTAIN', value: prefixo }] } : {}),
  });
  for (let i = 0; i < 20; i++) {
    if (!r.ok) throw new Error(`Meta (anúncios): ${erroMeta(r)}`);
    out.push(...((r.dados && r.dados.data) || []));
    const prox = r.dados && r.dados.paging && r.dados.paging.next;
    if (!prox) break;
    r = await grafo(m, prox);
  }
  return { anuncios: out.map((x) => ({ externo_id: `ad:${x.ad_id}`, titulo: x.ad_name, campanha: x.campaign_name, numeros: numerosDoAnuncio(x) })) };
}

// código curto do post do Instagram a partir do link (instagram.com/p/<código>/, /reel/<código>/)
export const codigoInstagram = (link) => (String(link || '').match(/instagram\.com\/(?:[^/?#]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/i) || [])[1] || null;

async function insightsDoPost(m, id) {
  for (const metricas of ['reach,views,saved,shares,total_interactions', 'reach,saved,shares', 'reach']) {
    const r = await grafo(m, `${id}/insights`, { metric: metricas });
    if (r.ok) return Object.fromEntries(((r.dados && r.dados.data) || []).map((x) => [x.name, Number(x.values && x.values[0] && x.values[0].value) || Number(x.total_value && x.total_value.value) || 0]));
  }
  return {};
}

// Posts do Instagram desde `desde`: os que já estão cadastrados (pelo link) e os que têm a hashtag do lançamento.
export async function postsInstagram(m, { desde, hashtag, links = [] }) {
  if (!m.ig) return { posts: [], aviso: 'Falta o id da conta do Instagram (META_IG_ID).' };
  const codigos = new Set(links.map(codigoInstagram).filter(Boolean));
  const tag = String(hashtag || '').trim().toLowerCase();
  const desdeSeg = Math.floor(new Date(`${desde}T00:00:00-03:00`).getTime() / 1000);
  const midias = [];
  let r = await grafo(m, `${m.ig}/media`, { fields: 'id,caption,permalink,timestamp,media_type,media_product_type,like_count,comments_count', since: String(desdeSeg), limit: '100' });
  for (let i = 0; i < 10; i++) {
    if (!r.ok) throw new Error(`Meta (Instagram): ${erroMeta(r)}`);
    const lote = (r.dados && r.dados.data) || [];
    midias.push(...lote);
    const prox = r.dados && r.dados.paging && r.dados.paging.next;
    if (!prox || lote.some((x) => Date.parse(x.timestamp) / 1000 < desdeSeg)) break;
    r = await grafo(m, prox);
  }
  const nossas = midias.filter((x) => Date.parse(x.timestamp) / 1000 >= desdeSeg
    && (codigos.has(codigoInstagram(x.permalink)) || (tag && String(x.caption || '').toLowerCase().includes(tag))));
  const posts = [];
  for (const x of nossas) {
    const ins = await insightsDoPost(m, x.id);
    posts.push({
      externo_id: `ig:${x.id}`, link: x.permalink, codigo: codigoInstagram(x.permalink),
      titulo: String(x.caption || '').split('\n')[0].slice(0, 120) || (x.media_product_type === 'REELS' ? 'Reel' : 'Post'),
      publicado_em: String(x.timestamp || '').slice(0, 10) || null,
      numeros: {
        alcance: ins.reach || 0, visualizacoes: ins.views || 0, salvos: ins.saved || 0, compartilhamentos: ins.shares || 0,
        curtidas: Number(x.like_count) || 0, comentarios: Number(x.comments_count) || 0,
      },
    });
  }
  return { posts };
}

// Liga o anúncio à peça pelo código no nome do anúncio (ex.: anúncio "FM-R03 · Os erros" → peça com código FM-R03)
export function pecaDoAnuncio(titulo, pecas) {
  const t = String(titulo || '').toLowerCase();
  const comCodigo = (pecas || []).filter((p) => p.codigo && t.includes(String(p.codigo).toLowerCase()));
  return comCodigo.sort((a, b) => String(b.codigo).length - String(a.codigo).length)[0] || null;
}
