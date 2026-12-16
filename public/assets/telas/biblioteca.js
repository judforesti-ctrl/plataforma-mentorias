// Ferramentas do mentorado: as automatizadas (fazer online; o resultado vai para a ficha e o mentor vê) e todos os PDFs do arsenal.
// As fichas técnicas (material do mentor) não chegam aqui: o banco só entrega nome, resumo, nível e temas.
// 16/12/2026: pedido dela, "as ferramentas automatizadas junto do arsenal, para o mentor e o mentorado".
import { sb, esc, avisar, explicarErro } from '../base.js';
import { norm, tagRotulo, nivelRotulo } from './arsenal.js';
import { ONLINE } from '../ferramentas-online.js';

const dia = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '');

export async function render(ctx, el) {
  const { data, error } = await sb.rpc('catalogo_ferramentas');
  if (error) {
    if (/catalogo_ferramentas/i.test(error.message || '')) { el.innerHTML = '<div class="vazio">A biblioteca de ferramentas ainda não foi ativada.</div>'; return; }
    throw error;
  }
  const todas = (data || []).map((f) => ({ ...f, tags: Array.isArray(f.tags) ? f.tags : [] }));
  // automatizadas: as que rodam aqui primeiro, depois as dos sites antigos; o Radar (pago) fica de fora
  const online = todas.filter((f) => ONLINE[f.id] && !ONLINE[f.id].paga)
    .sort((a, b) => (ONLINE[a.id].interna === ONLINE[b.id].interna ? a.nome.localeCompare(b.nome, 'pt-BR') : ONLINE[a.id].interna ? -1 : 1));
  const pdfs = todas.filter((f) => f.arquivo);
  const temas = [...new Set([...online, ...pdfs].flatMap((f) => f.tags))].sort((a, b) => tagRotulo(a).localeCompare(tagRotulo(b), 'pt-BR'));

  // o que ele já fez (o mesmo registro que o mentor vê na ficha)
  let feitas = {};
  if (ctx.perfil.papel === 'mentorado') {
    const { data: m } = await sb.from('mentorados').select('id').eq('perfil_id', ctx.perfil.id).maybeSingle();
    if (m) {
      const { data: ts } = await sb.from('testes').select('ferramenta_id, feito_em').eq('mentorado_id', m.id).order('feito_em', { ascending: false });
      for (const t of ts || []) if (!feitas[t.ferramenta_id]) feitas[t.ferramenta_id] = t.feito_em;
    }
  }

  el.innerHTML = `
    <div class="cab"><div><h1>Ferramentas</h1><p class="sub">${online.length} ferramentas para fazer online e ${pdfs.length} para baixar em PDF. As que o seu mentor indicar aparecem também em "Minha mentoria".</p></div></div>
    <div class="ars-filtros">
      <input type="search" id="busca" placeholder="Busque um tema, como feedback, delegação ou prioridades…" autocomplete="off">
      <select id="tema" aria-label="Tema"><option value="">Todos os temas</option>${temas.map((t) => `<option value="${esc(t)}">${esc(tagRotulo(t))}</option>`).join('')}</select>
    </div>
    <section class="mt2"><h2>⚡ Para fazer online</h2>
      <p class="peq apagado">Você responde aqui mesmo e vê o resultado na hora. O resultado fica guardado na sua área e o seu mentor também vê.</p>
      <div class="grade g3 mt" id="lista-online"></div></section>
    <section class="mt2"><h2>Para baixar em PDF</h2>
      <p class="peq apagado" id="contagem"></p>
      <div class="grade g3 mt" id="lista"></div></section>`;

  const passa = (f, q, tema) => (!tema || f.tags.includes(tema))
    && (!q || q.split(' ').every((w) => norm(`${f.nome} ${f.resumo || ''} ${f.tags.map(tagRotulo).join(' ')}`).includes(w)));
  const nivel = (f) => `<span class="peq apagado" style="text-transform:uppercase;letter-spacing:.05em;font-weight:600">${esc(nivelRotulo(f.nivel || ''))}</span>`;

  const cartaoOnline = (f) => {
    const o = ONLINE[f.id];
    const feita = feitas[f.id];
    const botao = o.interna
      ? `<a class="btn peq pri" href="#/ferramenta/${esc(f.id)}" data-ir-ferramenta>${feita ? 'Fazer de novo' : 'Fazer agora'}</a>`
      : `<a class="btn peq pri" href="${esc(o.url)}" target="_blank" rel="noopener">Abrir (outra aba)</a>`;
    return `<div class="cartao" style="display:grid;gap:8px">
      ${nivel(f)}
      <h3>${esc(f.nome)}</h3>
      <p class="peq apagado">${esc(f.resumo || '')}</p>
      ${feita ? `<p class="peq"><span class="selo ok">Feita em ${esc(dia(feita))}</span></p>` : ''}
      ${o.interna ? '' : '<p class="peq apagado">Abre no site da ferramenta. O resultado aparece na tela, mas não fica guardado aqui: se quiser, mande para o seu mentor em "Minha mentoria".</p>'}
      <div class="linha" style="margin-top:auto">${botao}</div>
    </div>`;
  };

  const desenhar = () => {
    const q = norm(el.querySelector('#busca').value);
    const tema = el.querySelector('#tema').value;
    const ro = online.filter((f) => passa(f, q, tema));
    el.querySelector('#lista-online').innerHTML = ro.length ? ro.map(cartaoOnline).join('')
      : '<div class="vazio" style="grid-column:1/-1">Nenhuma ferramenta online para essa busca.</div>';
    const r = pdfs.filter((f) => passa(f, q, tema));
    el.querySelector('#contagem').textContent = `${r.length} ${r.length === 1 ? 'ferramenta' : 'ferramentas'}`;
    el.querySelector('#lista').innerHTML = r.length ? r.map((f) => `<div class="cartao" style="display:grid;gap:8px">
        ${nivel(f)}
        <h3>${esc(f.nome)}</h3>
        <p class="peq apagado">${esc(f.resumo || '')}</p>
        <div class="linha" style="margin-top:auto"><button class="btn peq pri" data-baixar="${esc(f.arquivo)}">Baixar PDF</button></div>
      </div>`).join('') : '<div class="vazio" style="grid-column:1/-1">Nenhuma ferramenta para essa busca. Tente outra palavra.</div>';
  };
  desenhar();
  el.querySelector('#busca').addEventListener('input', desenhar);
  el.querySelector('#tema').addEventListener('change', desenhar);
  el.addEventListener('click', async (ev) => {
    // a ferramenta volta para cá quando ele clicar em "Voltar"
    if (ev.target.closest('[data-ir-ferramenta]')) { try { sessionStorage.setItem('mentorei.voltarFerramenta', '#/biblioteca'); } catch (_) { /* sem armazenamento */ } return; }
    const b = ev.target.closest('[data-baixar]'); if (!b) return;
    const aba = window.open('', '_blank'); // abre já no clique, para o navegador não bloquear
    const { data: d, error: e } = await sb.storage.from('arsenal').createSignedUrl(b.dataset.baixar, 120, { download: b.dataset.baixar });
    if (e) { if (aba) aba.close(); avisar(explicarErro(e), true); return; }
    if (aba) aba.location = d.signedUrl; else location.href = d.signedUrl;
  });
}
