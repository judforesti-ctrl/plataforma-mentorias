// Gestão › Lançamentos (script 108): leitura do banco e peças comuns das telas do lançamento.
import { sb, esc, hojeISO, explicarErro } from '../base.js';
import { faltaScript } from './agenda-dados.js';
import { ehExemplo, respostaExemplo, faixaExemplo, ligarBotoesExemplo } from './lancamento-exemplo.js';

export const reais = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }));
export const centavos = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
// porcentagem: com uma casa quando é pequena (0,4% de visitas que viram cadastro não pode aparecer como 0%)
export const pct = (v) => (v == null || !Number.isFinite(v) ? '—' : v > 0 && v < 0.1 ? `${(Math.round(v * 1000) / 10).toLocaleString('pt-BR')}%` : `${Math.round(v * 100)}%`);
export const num = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR'));
export const AVISO_108 = '<div class="aviso">Falta rodar o script <b>108-lancamentos.sql</b> no Supabase. Até lá os lançamentos não aparecem.</div>';

// lançamentos de exemplo abertos nesta visita: o servidor nunca é chamado por eles (nada vai para o Drive nem para a Meta)
const EXEMPLOS = new Set();

export async function api(corpo) {
  if (corpo && EXEMPLOS.has(corpo.lancamento_id)) { await new Promise((ok) => setTimeout(ok, 250)); return respostaExemplo(corpo); }
  const { data: { session } } = await sb.auth.getSession();
  try {
    const r = await fetch('/api/lancamento', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session ? session.access_token : ''}` }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, ...j };
  } catch (_) { return { ok: false, mensagem: 'Sem conexão com o servidor da plataforma.' }; }
}

// Sobe um arquivo de qualquer tamanho (vídeo inclusive) para a pasta do lançamento no Drive: abre o envio no Google,
// manda em partes de 3 MB (cada parte tenta 3 vezes) e anota a peça no painel. `aoAndar(feito, total)` mostra o progresso.
export async function subirParaPasta(lancamentoId, pasta, arquivo, { titulo = '', codigo = '', situacao = 'pronto' } = {}, aoAndar = () => {}) {
  if (EXEMPLOS.has(lancamentoId)) { await new Promise((ok) => setTimeout(ok, 250)); return respostaExemplo({ acao: 'subir' }); }
  const ini = await api({ acao: 'subir-inicio', lancamento_id: lancamentoId, pasta, nome: arquivo.name, mime: arquivo.type, tamanho: arquivo.size });
  if (!ini.ok) return ini;
  const parte = ini.parte || 3 * 1024 * 1024;
  let inicio = 0;
  let arq = null;
  let parado = 0;
  aoAndar(0, arquivo.size);
  while (!arq) {
    const pedaco = arquivo.slice(inicio, Math.min(arquivo.size, inicio + parte));
    let r = null;
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const { data: { session } } = await sb.auth.getSession();
      try {
        const resp = await fetch('/api/lancamento', { method: 'POST', body: pedaco, headers: {
          'Content-Type': 'application/octet-stream', Authorization: `Bearer ${session ? session.access_token : ''}`,
          'X-Lancamento': lancamentoId, 'X-Sessao': ini.sessao, 'X-Inicio': String(inicio), 'X-Total': String(arquivo.size) } });
        r = { status: resp.status, ...(await resp.json().catch(() => ({}))) };
        if (resp.ok) break;
        if (resp.status < 500) break; // pedido recusado: não adianta tentar de novo
      } catch (_) { r = { mensagem: 'A conexão caiu no meio do envio.' }; }
      await new Promise((ok) => setTimeout(ok, 1500 * (tentativa + 1)));
    }
    if (!r || !(r.proximo != null || r.arquivo)) return { ok: false, mensagem: (r && r.mensagem) || 'Não consegui mandar o arquivo para o Drive.' };
    if (r.arquivo) arq = r.arquivo;
    else if (r.proximo > inicio) { inicio = r.proximo; parado = 0; }
    else if (++parado >= 3) return { ok: false, mensagem: 'O Google parou de receber o arquivo. Tente subir de novo.' };
    aoAndar(arq ? arquivo.size : inicio, arquivo.size);
  }
  const a = await api({ acao: 'anotar', lancamento_id: lancamentoId, pasta, drive_id: arq.id, titulo: titulo || arquivo.name, codigo, situacao });
  return a.ok ? a : { ok: true, arquivo: arq, aviso: a.mensagem || 'O arquivo subiu, mas não deu para anotar no painel.' };
}

// Tudo o que o painel usa de um lançamento. Cada parte que falhar fica vazia (o painel mostra o resto).
export async function carregar(id) {
  const lr = await sb.from('lancamentos').select('*').eq('id', id).maybeSingle();
  if (lr.error) return { erro: lr.error, falta: faltaScript(lr.error) };
  if (!lr.data) return { naoAchou: true };
  const l = lr.data;
  const hoje = hojeISO();
  const exemplo = ehExemplo(l);
  if (exemplo) { EXEMPLOS.add(l.id); ligarBotoesExemplo(); }
  const desdeVisitas = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
  const [pes, pec, pos, dec, vis, desp, eq, tar] = await Promise.all([
    sb.from('lancamento_pessoas').select('*').eq('lancamento_id', id).order('criado_em'),
    sb.from('lancamento_pecas').select('*').eq('lancamento_id', id).order('criado_em', { ascending: false }),
    sb.from('lancamento_posts').select('*').eq('lancamento_id', id).order('publicado_em', { ascending: false }),
    sb.from('lancamento_decisoes').select('*').eq('lancamento_id', id).order('ordem'),
    sb.from('lancamento_visitas').select('*').eq('lancamento_id', id).gte('dia', desdeVisitas),
    exemplo ? Promise.resolve({ data: [...(l.config.exemplo.despesas || [])].sort((a, b) => String(b.data).localeCompare(String(a.data))) })
      : sb.from('fin_despesas').select('id, data, descricao, valor, categoria, pago_em, criado_em').eq('lancamento_id', id).order('data', { ascending: false }),
    sb.from('perfis').select('id, nome, email, foto_url, papel, tambem_mentor, ativo').eq('papel', 'admin').eq('ativo', true).order('nome'),
    exemplo ? Promise.resolve({ data: [...(l.config.exemplo.tarefas || [])] })
      : l.grupo_checklist ? sb.from('atividades').select('id, titulo, prazo, situacao, responsaveis, responsaveis_nomes, feita_em').eq('grupo', l.grupo_checklist).order('prazo') : Promise.resolve({ data: [] }),
  ]);
  const equipe = eq.data || [];
  return {
    l, hoje, exemplo,
    pessoas: pes.data || [], pecas: pec.data || [], posts: pos.data || [], decisoes: dec.data || [], visitas: vis.data || [],
    despesas: desp.data || [], equipe, socias: equipe.filter((p) => p.tambem_mentor), tarefas: tar.data || [],
    erros: [pes, pec, pos, dec, vis, desp, tar].filter((x) => x.error).map((x) => explicarErro(x.error)),
  };
}

export const nomeDe = (equipe, id) => { const p = (equipe || []).find((x) => x.id === id); return p ? p.nome : ''; };

// faixa clara do alto das páginas de dentro do lançamento
export function cabecalho(l, titulo, { sub = '', acoes = '' } = {}) {
  return `<div class="cab"><div><p class="peq"><a href="#/lancamentos/${l.id}">‹ ${esc(l.nome)}</a></p><h1>${esc(titulo)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
    ${acoes ? `<div class="acoes">${acoes}</div>` : ''}</div>${ehExemplo(l) ? faixaExemplo() : ''}`;
}

// lê um arquivo do computador como base64 (sem o "data:...;base64,")
export const base64 = (arquivo) => new Promise((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => erro(new Error('Não consegui ler o arquivo.'));
  r.readAsDataURL(arquivo);
});

// diminui foto grande antes de subir (até 2400 px; o servidor aceita até 4 MB)
export async function reduzirImagem(arquivo, max = 2400) {
  if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type) || arquivo.size < 1.5 * 1024 * 1024) return arquivo;
  try {
    const bmp = await createImageBitmap(arquivo);
    const f = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const tipo = arquivo.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((ok) => c.toBlob(ok, tipo, 0.88));
    return blob && blob.size < arquivo.size ? new File([blob], arquivo.name.replace(/\.\w+$/, tipo === 'image/png' ? '.png' : '.jpg'), { type: tipo }) : arquivo;
  } catch (_) { return arquivo; }
}

export const tamanhoTexto = (b) => (b == null ? '' : b >= 1024 * 1024 * 1024 ? `${(b / 1024 / 1024 / 1024).toFixed(1).replace('.', ',')} GB` : b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// parâmetros depois do "?" no fim do endereço (#/lancamentos/<id>/comercial/pessoas?f=paradas)
export function lerQuery(params) {
  const ult = String(params[params.length - 1] || '');
  const i = ult.indexOf('?');
  if (i < 0) return { params, q: {} };
  const limpos = [...params.slice(0, -1), ult.slice(0, i)].filter((x) => x !== '');
  return { params: limpos, q: Object.fromEntries(new URLSearchParams(ult.slice(i + 1))) };
}
