// Dados do ROI dos treinamentos (script 89): leitura e gravação usadas pelas telas #/roi. As contas ficam em roi-regras.js.
// O RH só lê o que a RLS deixa (acordos da empresa dele, sem simulações); empresas, trilhas e números das avaliações chegam
// pelas funções do banco (roi_minhas_empresas, roi_treinamentos_da_empresa, roi_dados_treinamento, roi_pesquisas_resumo).
import { sb, esc, explicarErro } from '../base.js';
import { configDe } from '../roi-regras.js';

export const faltaScript = (e) => /roi_|schema cache|42P01|42883|PGRST20/.test(`${e && e.code} ${e && e.message}`);
export const avisoScript = (ctx) => `<div class="aviso">${ctx.ehAdmin
  ? 'O ROI dos treinamentos ainda está sendo preparado no banco: falta rodar o script <b>89-roi-dos-treinamentos.sql</b> no Supabase.'
  : 'Esta parte ainda está sendo preparada pela Mentorei. Volte daqui a pouco.'}</div>`;
export const erroHtml = (ctx, e) => (faltaScript(e) ? avisoScript(ctx) : `<div class="aviso erro">${esc(explicarErro(e))}</div>`);

let cacheEmpresas = null;
export async function minhasEmpresas(recarregar = false) {
  if (cacheEmpresas && !recarregar) return cacheEmpresas;
  const { data, error } = await sb.rpc('roi_minhas_empresas');
  if (error) throw error;
  cacheEmpresas = Array.isArray(data) ? data : [];
  return cacheEmpresas;
}
export const nomeEmpresa = (acordo, empresas) => (acordo && acordo.exibir_como) || ((empresas || []).find((e) => e.id === (acordo && acordo.empresa_id)) || {}).nome || 'Empresa';

export async function listarAcordos() {
  const { data, error } = await sb.from('roi_acordos').select('*').order('criado_em', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function carregarAcordo(id) {
  const [a, m, p, d] = await Promise.all([
    sb.from('roi_acordos').select('*').eq('id', id).maybeSingle(),
    sb.from('roi_medicoes').select('*').eq('acordo_id', id),
    sb.rpc('roi_pesquisas_resumo', { p_acordo: id }),
    sb.rpc('roi_dados_treinamento', { p_acordo: id }),
  ]);
  for (const r of [a, m, p, d]) if (r.error) throw r.error;
  if (!a.data) return null;
  const empresas = await minhasEmpresas().catch(() => []);
  return { acordo: a.data, cfg: configDe(a.data), medicoes: m.data || [], pesquisas: p.data || [], treinamento: d.data || { tipo: 'externo' }, empresas,
    empresa: empresas.find((e) => e.id === a.data.empresa_id) || { id: a.data.empresa_id, nome: 'Empresa' } };
}

export async function salvarAcordo(id, campos) {
  const { error } = await sb.from('roi_acordos').update(campos).eq('id', id);
  if (error) throw error;
}

// grava (ou apaga, se vazio) o número de um recorte num momento
export async function lancarNumero(acordoId, indicadorId, recorteId, momento, valor, obs) {
  if (valor === null || valor === undefined || valor === '') {
    const { error } = await sb.from('roi_medicoes').delete().eq('acordo_id', acordoId).eq('recorte_id', recorteId).eq('momento', momento);
    if (error) throw error;
    return null;
  }
  const linha = { acordo_id: acordoId, indicador_id: indicadorId, recorte_id: recorteId, momento, valor: Number(valor) };
  if (obs !== undefined) linha.obs = obs || null;
  const { data, error } = await sb.from('roi_medicoes').upsert(linha, { onConflict: 'acordo_id,recorte_id,momento' }).select().single();
  if (error) throw error;
  return data;
}

export const linkPesquisa = (token) => `${location.origin}/pesquisa.html?t=${encodeURIComponent(token)}`;

// lê um número digitado em português ("1.234,5", "12,5%", "R$ 18.000") como número; vazio = null
export function lerNumero(txt) {
  let s = String(txt == null ? '' : txt).trim().replace(/[R$\s%]/g, '').replace(/[−–]/g, '-');
  if (!s) return null;
  if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const v = Number(s);
  return Number.isFinite(v) ? v : NaN;
}
// número para mostrar num campo: 40000 → "40.000", 12.5 → "12,5" (lerNumero lê de volta)
export const paraCampo = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 4 }));
