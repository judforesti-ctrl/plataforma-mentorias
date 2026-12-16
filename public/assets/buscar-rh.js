// "Buscar RH" (pedido da Juliana, 16/12/2026): abre a busca de PESSOAS do LinkedIn com o nome da empresa entre aspas e as
// palavras de quem cuida de gente (RH, recursos humanos, gestão de pessoas, desenvolvimento humano, treinamento e
// desenvolvimento). É só um link: nada é guardado nem enviado. Vale para qualquer empresa (Prospecção, Meu dia, ficha da
// empresa, oportunidade e Rotas de visita). Quem a pessoa achar entra pelo "+ Contato" da ficha ou pelo "📞 Liguei".
const PALAVRAS_RH = '(RH OR "recursos humanos" OR "gestão de pessoas" OR "desenvolvimento humano" OR "treinamento e desenvolvimento")';

const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|[\s(/.-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
  .replace(/\s(De|Da|Do|Das|Dos|E)(?=\s)/g, (m) => m.toLowerCase());

// Razão social sem LTDA, S/A e o que vem depois do " - " (ex.: "LAR COOPERATIVA AGROINDUSTRIAL" → "Lar Cooperativa Agroindustrial").
function limparRazao(r) {
  let s = String(r || '').split(/\s[-–]\s/)[0];
  s = s.replace(/\b(LTDA|LIMITADA|S\.?\s?\/?\s?A|EIRELI|ME|EPP)\b\.?/gi, ' ').replace(/[.,;]+\s*$/, '').replace(/\s+/g, ' ').trim();
  return titulo(s);
}

// O nome como as pessoas escrevem no perfil. O nome da plataforma às vezes ganha "(Cidade/UF)" ou "· CNPJ" para não repetir:
// isso sai. Nome muito curto (Lar, Camp) acharia gente de tudo: aí vai a razão social.
export function nomeParaBusca(e) {
  const emp = e || {};
  let n = String(emp.nome || '').replace(/\s*·\s*[\d./-]+\s*$/, '').replace(/\s*\([^)]*\/[A-Z]{2}\)\s*$/, '').trim();
  const letras = n.replace(/[^\p{L}\p{N}]/gu, '').length;
  if ((letras <= 4 || !n) && emp.razao_social) n = limparRazao(emp.razao_social);
  return n;
}

export function linkBuscarRh(e) {
  const n = nomeParaBusca(e);
  if (!n) return '';
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`"${n}" ${PALAVRAS_RH}`)}`;
}

export function linkEmpresaLinkedin(e) {
  const n = nomeParaBusca(e);
  return n ? `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(n)}` : '';
}

// O botão pronto (link que abre em outra aba). classe: a do botão da tela.
export function botaoBuscarRh(e, classe = 'btn peq', texto = '🔎 Buscar RH') {
  const url = linkBuscarRh(e);
  if (!url) return '';
  return `<a class="${escAttr(classe)}" href="${escAttr(url)}" target="_blank" rel="noopener" title="Abre o LinkedIn com as pessoas de RH e de desenvolvimento de ${escAttr(nomeParaBusca(e))}. Achou quem decide? Guarde em + Contato ou no 📞 Liguei.">${texto}</a>`;
}
