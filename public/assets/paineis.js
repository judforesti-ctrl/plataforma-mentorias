// Painéis que cada pessoa arruma do seu jeito (pedido da Juliana, 18/12/2026: "cada pessoa pode escolher as coisas que coloca
// lá no seu painel, tanto no painel de vendas quanto no painel das sócias"). Usado por Comercial › Painel do consultor
// (telas/comercial.js) e Gestão › Painel (telas/admin.js).
//
// CATÁLOGO de um painel: { listas: [{ id, nome, dica, troca }], blocos: [{ id, nome, desc, lista, ver }] }
//   listas = onde os blocos ficam (ex.: os números do alto, a coluna larga, a coluna estreita); `troca` = nome do grupo de listas
//   entre as quais um bloco pode mudar (as duas colunas do painel do consultor têm troca 'colunas').
//   blocos = tudo o que pode aparecer; `lista` = onde nasce; `ver` = se aparece no jeito padrão (os novos e opcionais nascem false).
// ARRANJO guardado: { listas: { <lista>: [{ id, ver }] } }. Bloco que o catálogo ganhar depois entra no fim da lista dele, com o
// `ver` padrão; bloco que sumiu do catálogo é ignorado. Fica em paineis_pessoa (script 102) e, sem a tabela, no navegador.
// As regras (montarArranjo, visiveis, mover…) são puras: testadas no Node.

export function montarArranjo(catalogo, salvo) {
  const listas = {};
  for (const l of catalogo.listas) listas[l.id] = [];
  const porId = new Map(catalogo.blocos.map((b) => [b.id, b]));
  const trocaDe = new Map(catalogo.listas.map((l) => [l.id, l.troca || null]));
  const podeFicar = (bloco, lista) => lista === bloco.lista || (trocaDe.get(lista) && trocaDe.get(lista) === trocaDe.get(bloco.lista));
  const usados = new Set();
  const guardadas = (salvo && salvo.listas) || {};
  for (const l of catalogo.listas) {
    for (const x of Array.isArray(guardadas[l.id]) ? guardadas[l.id] : []) {
      const b = x && porId.get(x.id);
      if (!b || usados.has(b.id) || !podeFicar(b, l.id)) continue;
      usados.add(b.id);
      listas[l.id].push({ id: b.id, ver: x.ver !== false });
    }
  }
  for (const b of catalogo.blocos) if (!usados.has(b.id)) listas[b.lista].push({ id: b.id, ver: b.ver !== false });
  return { listas };
}

export const padraoDe = (catalogo) => montarArranjo(catalogo, null);
export const visiveis = (arranjo, lista) => (arranjo.listas[lista] || []).filter((x) => x.ver).map((x) => x.id);
export const mostra = (arranjo, id) => Object.values(arranjo.listas).some((l) => l.some((x) => x.id === id && x.ver));
export const igualAoPadrao = (catalogo, arranjo) => JSON.stringify(montarArranjo(catalogo, arranjo)) === JSON.stringify(padraoDe(catalogo));

// sobe (passo −1) ou desce (+1) um bloco dentro da lista dele
export function mover(arranjo, id, passo) {
  const novo = copia(arranjo);
  for (const l of Object.values(novo.listas)) {
    const i = l.findIndex((x) => x.id === id); if (i < 0) continue;
    const j = i + passo; if (j < 0 || j >= l.length) return novo;
    [l[i], l[j]] = [l[j], l[i]];
  }
  return novo;
}
// passa o bloco para outra lista (no fim dela)
export function trocarLista(arranjo, id, destino) {
  const novo = copia(arranjo);
  let item = null;
  for (const l of Object.values(novo.listas)) { const i = l.findIndex((x) => x.id === id); if (i >= 0) item = l.splice(i, 1)[0]; }
  if (item && novo.listas[destino]) novo.listas[destino].push(item);
  return novo;
}
export function marcar(arranjo, id, ver) {
  const novo = copia(arranjo);
  for (const l of Object.values(novo.listas)) for (const x of l) if (x.id === id) x.ver = !!ver;
  return novo;
}
const copia = (a) => ({ listas: Object.fromEntries(Object.entries(a.listas).map(([k, l]) => [k, l.map((x) => ({ ...x }))])) });

// ---------- guardar (banco, e o navegador como reserva) ----------
const chaveLocal = (painel, perfilId) => `mentorei.painel.${painel}.${perfilId}`;
function lerLocal(painel, perfilId) { try { return JSON.parse(localStorage.getItem(chaveLocal(painel, perfilId)) || 'null'); } catch { return null; } }
function gravarLocal(painel, perfilId, arranjo) { try { localStorage.setItem(chaveLocal(painel, perfilId), JSON.stringify(arranjo)); } catch { /* navegador sem espaço */ } }

export async function lerArranjo(sb, painel, perfilId, catalogo) {
  let salvo = null;
  try {
    const { data, error } = await sb.from('paineis_pessoa').select('arranjo').eq('perfil_id', perfilId).eq('painel', painel).maybeSingle();
    if (!error && data) { salvo = data.arranjo; gravarLocal(painel, perfilId, salvo); }
    else if (error) salvo = lerLocal(painel, perfilId);
  } catch { salvo = lerLocal(painel, perfilId); }
  return montarArranjo(catalogo, salvo);
}

// devolve true se ficou guardado no banco (vale em qualquer aparelho) e false se só neste navegador
export async function salvarArranjo(sb, painel, perfilId, arranjo) {
  gravarLocal(painel, perfilId, arranjo);
  try {
    const { error } = await sb.from('paineis_pessoa').upsert({ perfil_id: perfilId, painel, arranjo, atualizado_em: new Date().toISOString() });
    return !error;
  } catch { return false; }
}

// ---------- a janela "Arrumar meu painel" ----------
// `janela` vem de telas/agenda-dados.js (passada por quem chama, para este arquivo continuar puro no Node).
export function janelaArrumar({ janela, esc, titulo = 'Arrumar meu painel', catalogo, arranjo, aoSalvar, avisar }) {
  let atual = montarArranjo(catalogo, arranjo);
  const porId = new Map(catalogo.blocos.map((b) => [b.id, b]));
  const j = janela(titulo, '<div id="pn-arrumar"></div>', { largura: 760 });
  const caixa = j.corpo.querySelector('#pn-arrumar');

  function desenhar() {
    caixa.innerHTML = `<p class="peq apagado">Marque o que você quer ver no seu painel e use as setas para mudar a ordem. Só você vê o seu jeito: cada pessoa
        arruma o dela. Dá para voltar ao jeito padrão a qualquer hora.</p>
      ${catalogo.listas.map((l) => {
        const outra = l.troca ? catalogo.listas.find((o) => o.id !== l.id && o.troca === l.troca) : null;
        const itens = atual.listas[l.id] || [];
        return `<section class="pn-lista mt"><h4>${esc(l.nome)}</h4>${l.dica ? `<p class="peq apagado">${esc(l.dica)}</p>` : ''}
          ${itens.length ? itens.map((x, i) => { const b = porId.get(x.id); return `<div class="pn-item${x.ver ? '' : ' pn-oculto'}">
            <label class="pn-check"><input type="checkbox" data-ver="${x.id}"${x.ver ? ' checked' : ''}><span><b>${esc(b.nome)}</b>${b.desc ? `<span class="peq apagado">${esc(b.desc)}</span>` : ''}</span></label>
            <span class="pn-botoes">
              <button type="button" class="btn peq" data-sobe="${x.id}" aria-label="Subir ${esc(b.nome)}"${i === 0 ? ' disabled' : ''}>↑</button>
              <button type="button" class="btn peq" data-desce="${x.id}" aria-label="Descer ${esc(b.nome)}"${i === itens.length - 1 ? ' disabled' : ''}>↓</button>
              ${outra ? `<button type="button" class="btn peq" data-lado="${x.id}" data-para="${outra.id}" title="Passar para: ${esc(outra.nome)}">${outra.seta || '⇄'} ${esc(outra.curto || outra.nome)}</button>` : ''}
            </span></div>`; }).join('') : '<p class="peq apagado">Nada aqui por enquanto.</p>'}</section>`;
      }).join('')}
      <div class="linha mt2"><button type="button" class="btn pri" id="pn-salvar">Salvar o meu painel</button>
        <button type="button" class="btn" id="pn-padrao">Voltar ao jeito padrão</button>
        <button type="button" class="btn" data-fechar>Cancelar</button></div>`;
  }
  desenhar();
  caixa.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.sobe) { atual = mover(atual, b.dataset.sobe, -1); desenhar(); caixa.querySelector(`[data-sobe="${b.dataset.sobe}"]`)?.focus(); }
    else if (b.dataset.desce) { atual = mover(atual, b.dataset.desce, 1); desenhar(); caixa.querySelector(`[data-desce="${b.dataset.desce}"]`)?.focus(); }
    else if (b.dataset.lado) { atual = trocarLista(atual, b.dataset.lado, b.dataset.para); desenhar(); }
    else if (b.id === 'pn-padrao') { atual = padraoDe(catalogo); desenhar(); if (avisar) avisar('Voltou ao jeito padrão. Clique em "Salvar o meu painel" para guardar.'); }
    else if (b.id === 'pn-salvar') {
      b.disabled = true;
      const visivel = Object.values(atual.listas).some((l) => l.some((x) => x.ver));
      if (!visivel) { if (avisar) avisar('Deixe pelo menos um bloco marcado.', true); b.disabled = false; return; }
      await aoSalvar(atual);
      j.fechar();
    }
  });
  caixa.addEventListener('change', (ev) => {
    const c = ev.target.closest('[data-ver]'); if (!c) return;
    atual = marcar(atual, c.dataset.ver, c.checked);
    c.closest('.pn-item').classList.toggle('pn-oculto', !c.checked);
  });
  return j;
}
