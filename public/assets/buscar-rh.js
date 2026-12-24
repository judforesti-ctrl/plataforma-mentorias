// "Achar no LinkedIn" (pedido da Juliana, 16/12/2026; refeito em 24/12/2026: "procurar a pessoa certa dentro daquela empresa").
// O botão abre uma janela com quem procurar (RH, diretoria, comercial, todos): cada opção abre em outra aba a busca de PESSOAS do
// LinkedIn com o nome da empresa entre aspas e os cargos. Na volta, a mesma janela guarda quem ela achou nos contatos da empresa
// (o link do perfil vai para as observações do contato). Nada é lido do LinkedIn (os termos dele proíbem coleta automática).
// Vale para qualquer empresa (Prospecção, Meu dia, ficha da empresa, oportunidade e Rotas de visita).
import { sb, avisar, explicarErro } from './base.js';
import { janela } from './telas/agenda-dados.js';

export const QUEM_PROCURAR = [
  ['rh', 'RH e treinamento', 'Quem cuida de pessoas e contrata treinamentos', '(RH OR "recursos humanos" OR "gestão de pessoas" OR "desenvolvimento humano" OR "treinamento e desenvolvimento")'],
  ['diretoria', 'Diretoria e presidência', 'Quem costuma decidir em empresa menor', '(diretor OR diretora OR presidente OR CEO OR superintendente)'],
  ['comercial', 'Comercial e expansão', 'Bom para redes de franquia', '(comercial OR expansão OR franquias OR operações OR vendas)'],
  ['todos', 'Todos da empresa', 'Se as outras buscas não acharem ninguém', ''],
];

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

export function linkPessoas(e, quem = 'rh') {
  const n = nomeParaBusca(e);
  if (!n) return '';
  const cargos = (QUEM_PROCURAR.find(([k]) => k === quem) || QUEM_PROCURAR[0])[3];
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`"${n}"${cargos ? ` ${cargos}` : ''}`)}`;
}

export function linkEmpresaLinkedin(e) {
  const n = nomeParaBusca(e);
  return n ? `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(n)}` : '';
}

// Link de perfil como a pessoa cola (com ou sem https, com o rastreio no fim) → endereço limpo; '' se não for perfil do LinkedIn.
export function limparPerfil(t) {
  const m = String(t || '').trim().match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)/i);
  return m ? `https://www.linkedin.com/in/${m[1]}` : '';
}
// O perfil guardado nas observações do contato (para o link "LinkedIn" na lista de contatos).
export const perfilDoContato = (c) => limparPerfil((String((c && c.observacoes) || '').match(/\S*linkedin\.com\/in\/\S+/i) || [''])[0]);

// O botão pronto. classe: a do botão da tela. O clique é ouvido uma vez só, no documento (as telas não precisam ligar nada).
export function botaoBuscarRh(e, classe = 'btn peq', texto = '🔎 Achar no LinkedIn') {
  if (!e || !e.id || !nomeParaBusca(e)) return '';
  return `<button class="${escAttr(classe)}" type="button" data-achar-pessoa="${escAttr(e.id)}" data-nome="${escAttr(e.nome || '')}" data-razao="${escAttr(e.razao_social || '')}" title="Procurar a pessoa certa em ${escAttr(nomeParaBusca(e))} no LinkedIn e guardar o contato">${texto}</button>`;
}

// Os contatos que a tela de Vendas já leu: o contato novo entra ali também, sem recarregar a lista.
let contatosDaTela = null;
export function usarContatos(lista) { contatosDaTela = lista; }

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function janelaAcharPessoa(e) {
  let guardou = false;
  const html = `<div class="grade" style="gap:14px">
    <div><b>1. Quem você quer procurar?</b><p class="peq apagado">Abre o LinkedIn em outra aba. É preciso estar logada lá.</p>
      <div class="mt" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">${QUEM_PROCURAR.map(([k, nome, dica]) => `<a class="btn" style="display:block;text-align:left;height:auto;white-space:normal;border-radius:12px" href="${escAttr(linkPessoas(e, k))}" target="_blank" rel="noopener" data-procurar="${k}"><b>${nome}</b><br><span class="peq" style="font-weight:400">${dica}</span></a>`).join('')}</div></div>
    <form id="f-ap" class="grade" style="gap:10px;border-top:1px solid var(--linha);padding-top:14px" novalidate>
      <div><b>2. Achou? Guarde aqui</b><p class="peq apagado">Confira no perfil se a pessoa ainda trabalha na empresa.</p></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px"><div class="campo"><label for="ap-nome">Nome *</label><input type="text" id="ap-nome" maxlength="120" autocomplete="off"></div>
        <div class="campo"><label for="ap-cargo">Cargo</label><input type="text" id="ap-cargo" maxlength="160" placeholder="Ex.: Gerente de RH" autocomplete="off"></div></div>
      <div class="campo"><label for="ap-link">Link do perfil no LinkedIn</label><input type="text" id="ap-link" placeholder="linkedin.com/in/nome-da-pessoa" autocomplete="off"></div>
      <label class="check"><input type="checkbox" id="ap-decisor"><span>É quem decide a contratação</span></label>
      <div class="linha"><button class="btn pri" type="submit">+ Guardar contato</button><span class="peq" id="ap-ok" role="status"></span></div></form></div>`;
  const j = janela(`Achar a pessoa certa · ${nomeParaBusca(e)}`, html, { largura: 620,
    // na ficha e na oportunidade a lista de contatos está à vista: redesenha ao fechar
    aoFechar: () => { if (guardou && /^#\/vendas\/(empresa|oportunidade)\//.test(location.hash)) window.dispatchEvent(new Event('hashchange')); } });
  const f = j.corpo.querySelector('#f-ap');
  const campo = (id) => f.querySelector(id);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nome = campo('#ap-nome').value.trim();
    const colado = campo('#ap-link').value.trim();
    const perfil = limparPerfil(colado);
    if (!nome) { avisar('Escreva o nome da pessoa.', true); campo('#ap-nome').focus(); return; }
    if (colado && !perfil) { avisar('Esse link não é de um perfil. Abra a página da pessoa no LinkedIn e copie o endereço de lá (tem linkedin.com/in/).', true); campo('#ap-link').focus(); return; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const ja = await sb.from('contatos').select('nome, observacoes').eq('empresa_id', e.id).eq('ativo', true);
      if (ja.error) throw ja.error;
      const igual = (ja.data || []).find((c) => semAcento(c.nome) === semAcento(nome) || (perfil && perfilDoContato(c).toLowerCase() === perfil.toLowerCase()));
      if (igual) { avisar(`${igual.nome} já está nos contatos desta empresa.`, true); return; }
      const r = await sb.from('contatos').insert({ empresa_id: e.id, nome, cargo: campo('#ap-cargo').value.trim() || null, decisor: campo('#ap-decisor').checked,
        observacoes: perfil ? `LinkedIn: ${perfil}` : 'Achado pelo LinkedIn' }).select('*').single();
      if (r.error) throw r.error;
      guardou = true;
      if (contatosDaTela) contatosDaTela.push(r.data);
      f.reset(); campo('#ap-nome').focus();
      campo('#ap-ok').textContent = `✓ ${nome} está nos contatos. Pode guardar outra pessoa ou fechar.`;
    } catch (err) { avisar(explicarErro(err), true); } finally { btn.disabled = false; }
  });
  return j;
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-achar-pessoa]');
  if (b) janelaAcharPessoa({ id: b.dataset.acharPessoa, nome: b.dataset.nome, razao_social: b.dataset.razao });
});
