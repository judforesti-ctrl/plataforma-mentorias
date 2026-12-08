// Lançar números (aba do painel do ROI, script 89). O RH escolhe o momento (antes, fim, 30/60/90 dias, 6 e 12 meses); cada indicador
// mostra uma linha por recorte, as colunas dos momentos já lançados e a coluna de agora para digitar. A plataforma calcula sozinha o
// crescimento (pontos e, nas contagens, %), respeitando "melhor quando cai/sobe", e a situação contra a meta. Cada número guarda quem
// lançou e quando (e o valor anterior, se mudou). Também dá para baixar o modelo em Excel, preencher e importar de volta.
import { esc, dataBR, dataHoraBR, avisar, explicarErro } from '../base.js';
import * as R from '../roi-regras.js';
import { lancarNumero, salvarAcordo, lerNumero, paraCampo } from './roi-dados.js';

export async function render(ctx, el, d, recarregar) {
  const A = d.acordo, cfg = d.cfg;
  const nums = cfg.indicadores.filter((i) => i.tipo === 'numero');
  const horas = cfg.indicadores.filter((i) => i.tipo === 'horas');
  const lista = R.MOMENTOS.filter((m) => cfg.momentos.includes(m.id));
  const hoje = new Date().toISOString().slice(0, 10);
  const linhas = new Map(d.medicoes.map((m) => [`${m.recorte_id}|${m.momento}`, m]));
  const tem = (rid, m) => linhas.has(`${rid}|${m}`);
  const faltaEm = (m) => nums.filter((i) => (i.recortes || []).some((r) => !tem(r.id, m))).length;
  // momento sugerido: o primeiro que já chegou e ainda tem número faltando; senão o último que já chegou
  const chegou = lista.filter((m) => m.id === 'antes' || !R.dataDoMomento(A, m.id) || R.dataDoMomento(A, m.id) <= hoje);
  let momento = (() => { try { const s = sessionStorage.getItem(`mentorei.roiMomento.${A.id}`); if (s && cfg.momentos.includes(s)) return s; } catch (_) {} return ((chegou.find((m) => faltaEm(m.id)) || chegou[chegou.length - 1] || lista[0] || {}).id) || 'antes'; })();

  if (!nums.length && !horas.length) { el.innerHTML = `<div class="vazio">O acordo ainda não tem números para medir. <a href="#/roi/${A.id}/acordo/1">Escolher o que medir</a></div>`; return; }

  function desenhar() {
    try { sessionStorage.setItem(`mentorei.roiMomento.${A.id}`, momento); } catch (_) {}
    const anteriores = anterioresDe();
    el.innerHTML = `<div class="cartao"><div class="linha"><h3 style="flex:1">Qual momento você vai lançar?</h3>
        <button class="btn peq" type="button" id="xl-modelo">Baixar modelo em Excel</button>
        <label class="btn peq" for="xl-arq" style="cursor:pointer">Importar planilha</label><input id="xl-arq" type="file" accept=".xlsx,.xls,.csv,.ods" hidden></div>
      <div class="chips mt" role="radiogroup" aria-label="Momento" id="roi-chips">${chips()}</div>
      <p class="peq apagado mt">Digite e saia do campo: grava na hora. Use os números do mesmo período em todos os momentos (ex.: sempre o trimestre). Campo vazio apaga o número.</p></div>
      ${nums.map((i) => cartao(i, anteriores)).join('')}
      ${horas.map((i) => cartaoHoras(i)).join('')}
      ${historico()}`;
  }
  const anterioresDe = () => lista.filter((m) => R.ORDEM_MOMENTO[m.id] < R.ORDEM_MOMENTO[momento]);
  function linhaRec(i, r) {
    const casas = R.numero(i.casas) ?? 0, anteriores = anterioresDe();
    const valores = Object.fromEntries(R.MOMENTOS.map((m) => [m.id, linhas.has(`${r.id}|${m.id}`) ? Number(linhas.get(`${r.id}|${m.id}`).valor) : null]));
    const base = valores.antes, agora = momento === 'antes' ? null : valores[momento];
    const cr = R.crescimento(i, base, agora);
    const sit = momento === 'antes' ? null : R.situacaoMeta(i, base, agora, R.numero(r.meta));
    const reg = linhas.get(`${r.id}|${momento}`);
    return `<tr data-row="${r.id}">
        <td><b>${esc(r.nome || R.TIPOS_RECORTE[r.tipo])}</b><br><span class="peq apagado">${esc(R.PAPEIS_RECORTE[r.papel].nome)}</span></td>
        ${anteriores.map((m) => `<td>${valores[m.id] != null ? R.fmt(valores[m.id], casas) : '<span class="apagado">—</span>'}</td>`).join('')}
        <td class="roi-agora"><input type="text" inputmode="decimal" data-lanca="${r.id}" data-ind="${i.id}" value="${esc(paraCampo(valores[momento]))}" aria-label="${esc(`${i.nome}, ${r.nome || ''}, ${R.MOMENTO[momento].nome}`)}">
          ${reg ? `<span class="peq apagado" title="${esc(`Lançado por ${reg.lancado_por_nome || 'alguém'} em ${dataHoraBR(reg.lancado_em)}`)}">${esc((reg.lancado_por_nome || '').split(' ')[0])} · ${dataBR(reg.lancado_em)}</span>` : ''}</td>
        <td>${cr ? `<b class="${cr.melhorou ? 'roi-bom' : cr.piorou ? 'roi-ruim' : ''}">${R.comSinal(cr.dif, casas)}</b>${cr.pct != null ? `<br><span class="peq apagado">${R.comSinal(cr.pct, 0)}%</span>` : ''}` : '—'}</td>
        <td>${r.meta != null ? R.fmt(r.meta, casas) : '—'}</td>
        <td>${sit ? `<span class="selo ${sit.chave === 'atingiu' ? 'ok' : sit.chave === 'piorou' ? 'erro' : sit.chave === 'melhorou' ? '' : 'neutro'}">${esc(sit.texto)}</span>` : ''}</td></tr>`;
  }
  function cartao(i, anteriores) {
    return `<div class="cartao mt"><div class="linha"><h3 style="flex:1">${esc(i.nome)}</h3><span class="peq apagado">${esc(i.unidade)} · melhor quando ${i.sentido === 'cai' ? 'cai' : 'sobe'}${i.periodo ? ` · ${esc(i.periodo)}` : ''}</span></div>
      <div class="tabela mt"><table class="roi-lancar"><tr><th>Recorte</th>${anteriores.map((m) => `<th>${esc(m.curto)}</th>`).join('')}<th>${esc(R.MOMENTO[momento].curto)} (agora)</th><th>Crescimento</th><th>Meta</th><th>Situação</th></tr>${(i.recortes || []).map((r) => linhaRec(i, r)).join('')}</table></div>
      <div class="linha mt"><button class="btn peq" type="button" data-add="${i.id}" data-papel="participantes">+ Recorte dos participantes</button><button class="btn peq" type="button" data-add="${i.id}" data-papel="comparacao">+ Grupo de comparação</button><button class="btn peq" type="button" data-add="${i.id}" data-papel="referencia">+ Recorte só para acompanhar</button></div></div>`;
  }
  const chips = () => lista.map((m) => { const dt = R.dataDoMomento(A, m.id); const f = faltaEm(m.id);
    return `<button type="button" class="btn peq${m.id === momento ? ' escuro' : ''}" data-m="${m.id}" role="radio" aria-checked="${m.id === momento}">${esc(m.nome)}${dt ? ` · ${dataBR(dt)}` : ''}${f ? ` <span class="selo alerta">${f} a lançar</span>` : ' ✓'}</button>`; }).join('');
  function cartaoHoras(i) {
    const rid = `${i.id}:media`;
    const reg = linhas.get(`${rid}|${momento}`);
    const temPesquisa = d.pesquisas.some((p) => p.publico === 'participante');
    return `<div class="cartao mt"><h3>${esc(i.nome)}</h3>
      <p class="peq apagado">${temPesquisa ? 'As horas vêm da pesquisa com os participantes (aba Pesquisas). Só use o campo abaixo se não houver pesquisa.' : 'O jeito recomendado é a pesquisa com os participantes (aba Pesquisas). Sem pesquisa, informe aqui a média de horas ganhas por semana por participante.'}</p>
      ${momento === 'antes' ? '' : `<div class="campo mt" style="max-width:320px"><label>Média de horas ganhas por semana, por participante (${esc(R.MOMENTO[momento].curto)})</label>
        <input type="text" inputmode="decimal" data-lanca="${rid}" data-ind="${i.id}" value="${esc(paraCampo(reg ? Number(reg.valor) : null))}"></div>`}</div>`;
  }
  function historico() {
    const mud = d.medicoes.filter((m) => Array.isArray(m.historico) && m.historico.length);
    const recNome = new Map(cfg.indicadores.flatMap((i) => (i.recortes || []).map((r) => [r.id, `${i.nome} · ${r.nome || ''}`])));
    const ultimos = [...d.medicoes].sort((a, b) => String(b.lancado_em).localeCompare(String(a.lancado_em))).slice(0, 12);
    if (!ultimos.length) return '';
    return `<details class="cartao mt"><summary><b>Registro de lançamentos</b> <span class="peq apagado">(${d.medicoes.length} ${d.medicoes.length === 1 ? 'número' : 'números'}${mud.length ? `, ${mud.length} ${mud.length === 1 ? 'corrigido' : 'corrigidos'}` : ''})</span></summary>
      <div class="tabela mt"><table><tr><th>Número</th><th>Momento</th><th>Valor</th><th>Quem e quando</th></tr>
      ${ultimos.map((m) => `<tr><td class="peq">${esc(recNome.get(m.recorte_id) || 'Horas ganhas')}</td><td>${esc(R.MOMENTO[m.momento].curto)}</td><td><b>${R.fmt(Number(m.valor), 2)}</b>${(m.historico || []).length ? `<br><span class="peq apagado">antes: ${m.historico.map((h) => R.fmt(Number(h.valor), 2)).join(', ')}</span>` : ''}</td><td class="peq">${esc(m.lancado_por_nome || '')} · ${dataHoraBR(m.lancado_em)}</td></tr>`).join('')}</table></div></details>`;
  }

  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.m) { momento = b.dataset.m; desenhar(); return; }
    if (b.dataset.add) {
      const i = cfg.indicadores.find((x) => x.id === b.dataset.add);
      const nome = prompt(b.dataset.papel === 'comparacao' ? 'Nome do grupo de comparação (não fez o treinamento):' : 'Nome do recorte (ex.: Agência Norte, Área Comercial, Empresa toda):');
      if (!nome || !nome.trim()) return;
      (i.recortes || (i.recortes = [])).push({ id: R.novoId(), papel: b.dataset.papel, tipo: b.dataset.papel === 'referencia' ? 'empresa' : 'outro', nome: nome.trim(), meta: null });
      try { await salvarAcordo(A.id, { config: cfg }); desenhar(); } catch (e) { avisar(explicarErro(e), true); }
      return;
    }
    if (b.id === 'xl-modelo') baixarModelo().catch((e) => avisar(explicarErro(e), true));
  });
  el.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.id === 'xl-arq' && t.files[0]) { importar(t.files[0]).catch((e) => avisar(explicarErro(e), true)); t.value = ''; return; }
    if (!t.dataset.lanca) return;
    const v = lerNumero(t.value);
    if (Number.isNaN(v)) { avisar('Use só números, por exemplo 1.234 ou 12,5.', true); return; }
    try {
      const reg = await lancarNumero(A.id, t.dataset.ind, t.dataset.lanca, momento, v);
      const k = `${t.dataset.lanca}|${momento}`;
      d.medicoes = d.medicoes.filter((m) => `${m.recorte_id}|${m.momento}` !== k);
      if (reg) { d.medicoes.push(reg); linhas.set(k, reg); } else linhas.delete(k);
      if (A.status === 'combinado' && reg && momento !== 'antes') { await salvarAcordo(A.id, { status: 'medindo' }).catch(() => null); A.status = 'medindo'; }
      // só a linha mudada e os contadores são redesenhados (o foco já está no próximo campo)
      const i = cfg.indicadores.find((x) => x.id === t.dataset.ind), r = i && (i.recortes || []).find((x) => x.id === t.dataset.lanca);
      const tr = el.querySelector(`tr[data-row="${t.dataset.lanca}"]`);
      if (i && r && tr) tr.outerHTML = linhaRec(i, r);
      const c = el.querySelector('#roi-chips'); if (c) c.innerHTML = chips();
      t.classList.add('roi-ok');
    } catch (e) { avisar(explicarErro(e), true); }
  });

  // ---------- Excel: modelo e importação ----------
  const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
  async function baixarModelo() {
    const XLSX = await import(SHEETJS);
    const cab = ['Código (não mude)', 'Indicador', 'Recorte', 'Entra como', 'Unidade', ...lista.map((m) => m.nome)];
    const dados = nums.flatMap((i) => (i.recortes || []).map((r) => [r.id, i.nome, r.nome || R.TIPOS_RECORTE[r.tipo], R.PAPEIS_RECORTE[r.papel].nome, i.unidade,
      ...lista.map((m) => (linhas.has(`${r.id}|${m.id}`) ? Number(linhas.get(`${r.id}|${m.id}`).valor) : ''))]));
    const aba = XLSX.utils.aoa_to_sheet([cab, ...dados]);
    aba['!cols'] = [{ wch: 14 }, { wch: 36 }, { wch: 30 }, { wch: 22 }, { wch: 14 }, ...lista.map(() => ({ wch: 16 }))];
    const livro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(livro, aba, 'Números');
    XLSX.writeFile(livro, `ROI - ${A.titulo} - números.xlsx`.replace(/[\\/:*?"<>|]+/g, ' '));
  }
  async function importar(arquivo) {
    const XLSX = await import(SHEETJS);
    const livro = XLSX.read(await arquivo.arrayBuffer());
    const linhasPl = XLSX.utils.sheet_to_json(livro.Sheets[livro.SheetNames[0]], { header: 1, raw: true });
    const cab = (linhasPl[0] || []).map((x) => String(x || '').trim());
    const col = Object.fromEntries(lista.map((m) => [m.id, cab.findIndex((c) => c === m.nome || c === m.curto)]));
    const recortes = new Map(nums.flatMap((i) => (i.recortes || []).map((r) => [r.id, i])));
    let n = 0, erros = 0;
    for (const l of linhasPl.slice(1)) {
      const i = recortes.get(String(l[0] || '').trim());
      if (!i) continue;
      for (const m of lista) {
        if (col[m.id] < 0) continue;
        const bruto = l[col[m.id]];
        if (bruto === undefined || bruto === null || bruto === '') continue;
        const v = typeof bruto === 'number' ? bruto : lerNumero(bruto);
        if (v === null || Number.isNaN(v)) { erros++; continue; }
        const atual = linhas.get(`${l[0]}|${m.id}`);
        if (atual && Number(atual.valor) === v) continue;
        try { const reg = await lancarNumero(A.id, i.id, String(l[0]).trim(), m.id, v); linhas.set(`${l[0]}|${m.id}`, reg); n++; } catch (_) { erros++; }
      }
    }
    avisar(n ? `${n} número${n > 1 ? 's' : ''} importado${n > 1 ? 's' : ''}${erros ? ` (${erros} com problema)` : ''}.` : erros ? 'Nada importado: confira os números da planilha.' : 'A planilha não trouxe números novos.', !n && erros > 0);
    if (n) recarregar();
  }

  desenhar();
}
