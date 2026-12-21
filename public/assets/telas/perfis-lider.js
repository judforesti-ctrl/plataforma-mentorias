// Gestão › Perfis de liderança (script 111, 20/12/2026): resultados do "Qual é o seu perfil de líder?" (MNT-LID-11) que chegaram
// para a Mentorei, num lugar só:
// - cópias mandadas pelo link aberto (perfis_lider com copia_mentorei: só quem marcou a caixinha no fim);
// - alunos das trilhas que fizeram pela área deles (testes_alunos) e mentorados (testes).
// No alto, o link e o QR code de cada turma (?t=<turma>: o aluno vê a turma e pode mandar a cópia ao RH da empresa).
// Mapa da turma (4 grupos, 16 perfis, média de cada letra), "Dividir a turma pelas letras" (E de um lado, I do outro...) e
// "Montar grupos misturados" para as dinâmicas. Só a administração.
import { sb, esc, dataBR, avisar, explicarErro } from '../base.js';
import { desenharQr } from './avaliacao-modulo.js';
import { EIXOS, PERFIS, FAMILIAS, ORDEM_FAMILIAS, ORDEM_TIPOS, laudo, lerCodigo, linhaEixo, chaveDoTipo, familiaKDe, imagem } from '../perfil-lider-regras.js';

const SITE = 'https://plataforma.mentorei.com.br';
const CAMINHO = '/ferramentas/perfil-de-lider/';
const FERRAMENTA = 'MNT-LID-11';
const est = { turma: '', texto: '', grupos: 4 };
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const linkTurma = (id) => `${SITE}${CAMINHO}${id ? `?t=${id}` : ''}`;
const laudoDe = (codigo) => `${CAMINHO}?r=${codigo}`;

const ESTILO = `<style>
.pl-fam { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.pl-fam > div { border-radius: 14px; padding: 14px 16px; background: color-mix(in srgb, var(--c) 14%, #fff); border: 1px solid color-mix(in srgb, var(--c) 40%, #fff); }
.pl-fam b { display: block; font-family: Manrope, Inter, sans-serif; font-size: 26px; line-height: 1.1; color: var(--c); }
.pl-fam span { font-size: 13px; color: var(--apagado); }
.pl-grade { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 14px; }
.pl-grade > div { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; border: 1px solid var(--linha); background: #fff; }
.pl-grade > div.zero { opacity: .45; }
.pl-ic { flex-shrink: 0; width: 42px; height: 42px; border-radius: 12px; background: #F4ECE2; box-shadow: 0 0 0 2px var(--c); }
.pl-grade strong { font-size: 14px; display: block; line-height: 1.2; }
.pl-grade small { color: var(--apagado); font-size: 12px; }
.pl-grade em { margin-left: auto; font-style: normal; font-weight: 800; font-size: 18px; font-family: Manrope, Inter, sans-serif; }
.pl-eixos { display: grid; gap: 12px; margin-top: 10px; }
.pl-eixo .ln { display: flex; justify-content: space-between; font-size: 13px; }
.pl-eixo .trk { position: relative; height: 10px; border-radius: 99px; background: color-mix(in srgb, var(--c) 20%, #fff); margin-top: 5px; }
.pl-eixo .trk i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: var(--c); }
.pl-link { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-top: 10px; }
.pl-link input { flex: 1; min-width: 260px; }
.pl-gr { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 12px; }
.pl-gr > div { border: 1px solid var(--linha); border-radius: 12px; padding: 10px 12px; background: #fff; }
.pl-gr ol { margin: 6px 0 0; padding-left: 18px; font-size: 13.5px; }
.pl-mini { width: 34px; height: 34px; border-radius: 10px; background: #F4ECE2; box-shadow: 0 0 0 2px var(--c); vertical-align: middle; margin-right: 8px; }
.pl-letras { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.pl-par { border: 1px solid var(--linha); border-radius: 12px; padding: 12px 14px; background: #fff; }
.pl-par > div { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
.pl-par h4 { margin: 0; font-size: 15px; }
.pl-par b.l { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: var(--c); color: #091216; font-family: Manrope, Inter, sans-serif; margin-right: 6px; }
.pl-par ol { margin: 6px 0 0; padding-left: 18px; font-size: 13.5px; }
@media (max-width: 760px) { .pl-fam, .pl-grade, .pl-letras { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { .pl-letras { grid-template-columns: 1fr; } }
</style>`;

// PNG para o slide: título, nome da turma, QR code grande e o link (1200 x 1500, fundo branco)
async function imagemQr(titulo, subtitulo, link) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 1500;
  const g = c.getContext('2d');
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#091216'; g.textAlign = 'center';
  g.font = '800 66px Manrope, Poppins, Arial, sans-serif'; g.fillText(titulo, 600, 120, 1100);
  g.fillStyle = '#5F686D'; g.font = '500 38px Inter, Arial, sans-serif'; g.fillText(subtitulo || 'Aponte a câmera do celular para começar', 600, 190, 1100);
  await desenharQr(c, link, 1000, 100, 240);
  g.fillStyle = '#091216'; g.font = '600 30px Inter, Arial, sans-serif'; g.fillText(link.replace('https://', ''), 600, 1320, 1150);
  g.fillStyle = '#9C7D4C'; g.font = '800 34px Manrope, Arial, sans-serif'; g.fillText('MENTOREI', 600, 1440);
  return new Promise((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error('Não consegui montar a imagem.'))), 'image/png'));
}

async function carregar() {
  const [tu, co, ta, te] = await Promise.all([
    sb.from('turmas').select('id, nome, status, inicio, empresa:empresas(nome)').order('inicio', { ascending: false, nullsFirst: false }).limit(2000),
    sb.from('perfis_lider').select('*').order('criado_em', { ascending: false }).limit(5000),
    sb.from('testes_alunos').select('id, turma_id, perfil_id, feito_em, resultado').eq('ferramenta_id', FERRAMENTA).limit(5000),
    sb.from('testes').select('id, feito_em, resultado, mentorado:mentorados(nome, cargo, programa:programas(empresa:empresas(nome)))').eq('ferramenta_id', FERRAMENTA).limit(5000),
  ]);
  if (tu.error) throw tu.error;
  const turmas = (tu.data || []).map((t) => ({ id: t.id, nome: t.nome, status: t.status, empresa: (t.empresa && t.empresa.nome) || '' }));
  const porTurma = Object.fromEntries(turmas.map((t) => [t.id, t]));
  const semScript = !!(co.error && /perfis_lider|does not exist|schema cache/i.test(co.error.message || ''));
  if (co.error && !semScript) throw co.error;
  const pessoas = [];
  (co.data || []).forEach((p) => {
    const t = porTurma[p.turma_id];
    pessoas.push({ fonte: 'copia', id: p.id, nome: p.nome, cargo: p.cargo, email: p.email, empresa: (t && t.empresa) || p.empresa_texto || '',
      turma_id: p.turma_id, turma: t ? t.nome : '', data: p.criado_em, codigo: p.codigo, rh: p.copia_rh, genero: p.genero });
  });
  (ta.data || []).forEach((x) => {
    const pac = (x.resultado && x.resultado.pacote) || {};
    const t = porTurma[x.turma_id];
    pessoas.push({ fonte: 'trilha', id: x.id, nome: pac.nome || 'Aluno', cargo: '', email: pac.email || '', empresa: (t && t.empresa) || '',
      turma_id: x.turma_id, turma: t ? t.nome : '', data: x.feito_em, codigo: pac.codigo, genero: pac.genero });
  });
  (te.data || []).forEach((x) => {
    const pac = (x.resultado && x.resultado.pacote) || {};
    const m = x.mentorado || {};
    pessoas.push({ fonte: 'mentoria', id: x.id, nome: m.nome || pac.nome || 'Mentorado', cargo: m.cargo || '', email: pac.email || '',
      empresa: (m.programa && m.programa.empresa && m.programa.empresa.nome) || '', turma_id: null, turma: 'Mentoria individual', data: x.feito_em, codigo: pac.codigo, genero: pac.genero });
  });
  pessoas.forEach((p) => { const pcts = lerCodigo(p.codigo); p.L = pcts ? laudo(pcts, { genero: p.genero }) : null; });
  return { turmas, porTurma, pessoas: pessoas.filter((p) => p.L), semScript };
}

const filtrar = (pessoas) => pessoas.filter((p) => {
  if (est.turma === 'sem' && p.turma_id) return false;
  if (est.turma === 'mentoria' && p.fonte !== 'mentoria') return false;
  if (est.turma && !['sem', 'mentoria'].includes(est.turma) && p.turma_id !== est.turma) return false;
  if (est.texto) { const q = norm(est.texto); if (![p.nome, p.cargo, p.empresa, p.turma, p.L.tipo, p.L.nome, p.L.perfil.nome, p.L.familia.nome].some((v) => norm(v).includes(q))) return false; }
  return true;
});

function htmlMapa(lista) {
  const n = lista.length;
  if (!n) return '<p class="apagado">Ninguém com este filtro ainda.</p>';
  const fam = Object.fromEntries(ORDEM_FAMILIAS.map((k) => [k, 0]));
  const per = Object.fromEntries(ORDEM_TIPOS.map((k) => [k, 0]));
  lista.forEach((p) => { fam[p.L.familiaK] += 1; per[p.L.tipo] += 1; });
  const pct = (x) => `${Math.round((x / n) * 100)}%`;
  const medias = EIXOS.map((e, i) => Math.round(lista.reduce((s, p) => s + p.L.eixos[i].pctA, 0) / n));
  const nomeLado = (e, lado) => (e[lado].letra ? `${e[lado].letra} ${e[lado].termo}` : e[lado].nome);
  return `<div class="pl-fam">${ORDEM_FAMILIAS.map((k) => `<div style="--c:${FAMILIAS[k].corImpressa}"><b>${fam[k]}</b><span>${esc(FAMILIAS[k].nome)} (${FAMILIAS[k].letras}) · ${pct(fam[k])}</span></div>`).join('')}</div>
    <div class="pl-grade">${ORDEM_TIPOS.map((t) => { const P = PERFIS[chaveDoTipo(t)], f = FAMILIAS[familiaKDe(chaveDoTipo(t))]; return `<div class="${per[t] ? '' : 'zero'}"><img class="pl-ic" style="--c:${f.cor}" src="${imagem(t, undefined, true)}" alt="" loading="lazy">
      <span><strong>${t} · ${esc(P.nome)}</strong><small>${esc(f.nome)}</small></span><em>${per[t]}</em></div>`; }).join('')}</div>
    <h4 class="mt">Média da ${n === 1 ? 'pessoa' : 'turma'} em cada letra</h4>
    <div class="pl-eixos">${EIXOS.map((e, i) => `<div class="pl-eixo" style="--c:${e.corImpressa}"><div class="ln"><span><b>${esc(nomeLado(e, 'a'))}</b></span>
      <span>${medias[i] >= 55 ? `${medias[i]}% ${esc(nomeLado(e, 'a'))}` : medias[i] <= 45 ? `${100 - medias[i]}% ${esc(nomeLado(e, 'b'))}` : 'no meio'}</span><span><b>${esc(nomeLado(e, 'b'))}</b></span></div>
      <div class="trk"><i style="width:${medias[i]}%"></i></div></div>`).join('')}</div>`;
}

// para a dinâmica da aula: quem saiu com cada letra, do mais marcado para o menos marcado ("no meio" = até 5 pontos do centro)
function htmlLetras(lista) {
  return `<div class="pl-letras">${EIXOS.slice(0, 4).map((e, i) => {
    const lado = (l) => lista.filter((p) => p.L.eixos[i].lado === l).sort((x, y) => y.L.eixos[i].pct - x.L.eixos[i].pct);
    const col = (l) => { const xs = lado(l); return `<div><h4><b class="l">${e[l].letra}</b>${esc(e[l].termo)} (${xs.length})</h4>
      <ol>${xs.map((p) => `<li>${esc(p.nome)} <span class="peq apagado">${p.L.eixos[i].pct}%${p.L.eixos[i].nivel === 'equilibrado' ? ', no meio' : ''}</span></li>`).join('') || '<li class="apagado">ninguém</li>'}</ol></div>`; };
    return `<div class="pl-par" style="--c:${e.cor}"><h4>${e.a.letra} ou ${e.b.letra}</h4><div>${col('a')}${col('b')}</div></div>`; }).join('')}</div>`;
}

// grupos misturados: ordena por grupo (NT, NF, SJ, SP) e perfil e distribui um de cada vez, para cada grupo ter jeitos diferentes
function montarGrupos(lista, qtd) {
  const ord = [...lista].sort((a, b) => ORDEM_FAMILIAS.indexOf(a.L.familiaK) - ORDEM_FAMILIAS.indexOf(b.L.familiaK) || ORDEM_TIPOS.indexOf(a.L.tipo) - ORDEM_TIPOS.indexOf(b.L.tipo));
  const g = Array.from({ length: qtd }, () => []);
  ord.forEach((p, i) => g[i % qtd].push(p));
  return g;
}

export async function render(ctx, el, [turmaParam]) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="vazio">Esta página é só da administração.</div>'; return; }
  if (turmaParam) est.turma = turmaParam;
  el.innerHTML = '<p class="apagado">Carregando…</p>';
  let d;
  try { d = await carregar(); } catch (e) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(e))}</div>`; return; }
  const comTurma = (id) => d.pessoas.filter((p) => p.turma_id === id).length;
  const opcoesTurma = d.turmas.filter((t) => t.status !== 'concluida' || comTurma(t.id));

  const desenhar = () => {
    const lista = filtrar(d.pessoas);
    const t = d.porTurma[est.turma];
    el.innerHTML = `${ESTILO}
      <div class="cab"><div><h1>Perfis de liderança</h1>
        <p class="sub">Resultados do "Qual é o seu perfil de líder?": as cópias que as pessoas mandaram pelo link (só quem marcou a caixinha), os alunos das trilhas e os mentorados.</p></div>
        <div class="acoes"><a class="btn" href="${CAMINHO}" target="_blank" rel="noopener">Ver a ferramenta</a><button class="btn pri" type="button" id="pl-excel">Baixar em Excel</button></div></div>
      ${d.semScript ? '<div class="aviso erro">Para as cópias chegarem aqui, falta rodar o script <b>111-perfil-de-lider.sql</b> no Supabase.</div>' : ''}
      <div class="cartao">
        <h3>Link e QR code para uma turma</h3>
        <p class="peq apagado">Com o link da turma, o aluno vê o nome da turma e pode mandar a cópia também para o RH da empresa (o RH vê no painel da empresa). Sem turma, o link serve para palestras e redes sociais.</p>
        <div class="campo mt"><label for="pl-link-turma">Turma</label>
          <select id="pl-link-turma"><option value="">Sem turma (link geral)</option>${opcoesTurma.map((x) => `<option value="${x.id}"${x.id === est.turma ? ' selected' : ''}>${esc([x.empresa, x.nome].filter(Boolean).join(' · '))}</option>`).join('')}</select></div>
        <div class="pl-link"><input type="text" id="pl-link" readonly value="${esc(linkTurma(t ? t.id : ''))}"><button class="btn" type="button" id="pl-copiar">Copiar o link</button><button class="btn" type="button" id="pl-qr">Baixar o QR code</button></div>
      </div>
      <div class="cartao">
        <div class="linha" style="gap:12px;flex-wrap:wrap;align-items:flex-end">
          <div class="campo" style="flex:1;min-width:240px"><label for="pl-turma">Mostrar</label>
            <select id="pl-turma"><option value="">Todos (${d.pessoas.length})</option><option value="sem"${est.turma === 'sem' ? ' selected' : ''}>Sem turma</option>
              <option value="mentoria"${est.turma === 'mentoria' ? ' selected' : ''}>Mentorias individuais</option>
              ${d.turmas.filter((x) => comTurma(x.id)).map((x) => `<option value="${x.id}"${x.id === est.turma ? ' selected' : ''}>${esc([x.empresa, x.nome].filter(Boolean).join(' · '))} (${comTurma(x.id)})</option>`).join('')}</select></div>
          <div class="campo" style="flex:1;min-width:200px"><label for="pl-busca">Procurar</label><input type="search" id="pl-busca" placeholder="Nome, cargo, empresa ou perfil" value="${esc(est.texto)}"></div>
        </div>
      </div>
      <div class="cartao"><h3>Mapa ${t ? `da turma ${esc(t.nome)}` : est.turma ? 'do filtro' : 'de todos'} (${lista.length} ${lista.length === 1 ? 'pessoa' : 'pessoas'})</h3>${htmlMapa(lista)}</div>
      ${lista.length ? `<div class="cartao"><h3>Dividir a turma pelas letras</h3>
        <p class="peq apagado">Para a dinâmica da aula: quem saiu com cada letra, do mais marcado para o menos marcado. "No meio" é quem ficou a até 5 pontos do centro e pode escolher o lado.</p>${htmlLetras(lista)}</div>` : ''}
      ${lista.length >= 4 ? `<div class="cartao"><h3>Montar grupos misturados</h3>
        <p class="peq apagado">Para as dinâmicas: cada grupo fica com perfis de jeitos diferentes (Estrategistas, Idealistas, Guardiões e Artesãos misturados).</p>
        <div class="linha mt" style="gap:10px;align-items:flex-end"><div class="campo"><label for="pl-ng">Quantos grupos?</label><input id="pl-ng" type="number" min="2" max="${Math.min(12, lista.length)}" value="${Math.min(est.grupos, lista.length)}" style="width:100px"></div>
          <button class="btn" type="button" id="pl-montar">Montar</button><button class="btn" type="button" id="pl-copiar-grupos" hidden>Copiar os grupos</button></div>
        <div id="pl-grupos"></div></div>` : ''}
      <div class="cartao"><h3>Pessoas</h3>
        ${lista.length ? `<div class="tabela"><table><thead><tr><th>Nome</th><th>Empresa e turma</th><th>Perfil</th><th>Letras</th><th>Data</th><th>Veio de</th><th></th></tr></thead><tbody>
          ${lista.map((p) => `<tr><td><b>${esc(p.nome)}</b>${p.cargo ? `<br><span class="peq apagado">${esc(p.cargo)}</span>` : ''}</td>
            <td>${esc(p.empresa || '—')}${p.turma ? `<br><span class="peq apagado">${esc(p.turma)}</span>` : ''}</td>
            <td style="white-space:nowrap"><img class="pl-mini" style="--c:${p.L.familia.cor}" src="${p.L.mini}" alt=""><b>${esc(p.L.tipo)} · ${esc(p.L.nome)}</b><br><span class="peq apagado" style="margin-left:42px">${esc(p.L.familia.nome)}</span></td>
            <td class="peq">${p.L.eixos.map((x) => esc(linhaEixo(x))).join('<br>')}</td>
            <td class="peq">${p.data ? dataBR(p.data) : '—'}</td>
            <td>${p.fonte === 'copia' ? `<span class="selo">Cópia pelo link</span>${p.rh ? '<br><span class="selo neutro mt">também para o RH</span>' : ''}` : p.fonte === 'trilha' ? '<span class="selo ok">Trilha</span>' : '<span class="selo escuro">Mentoria</span>'}</td>
            <td style="white-space:nowrap"><a class="btn peq" href="${laudoDe(p.L.eixos.map((x) => x.pctA).join('-'))}${p.L.genero !== 'n' ? `&g=${p.L.genero}` : ''}" target="_blank" rel="noopener">Ver o laudo</a>
              ${p.fonte === 'copia' ? `<button class="btn peq" type="button" data-apagar="${p.id}" title="Apagar a cópia">✕</button>` : ''}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="apagado">Ninguém ainda. Quando alguém mandar a cópia pelo link, ou um aluno ou mentorado fizer pela área dele, aparece aqui.</p>'}
        <p class="peq apagado mt">O laudo abre sem o nome da pessoa no endereço. As respostas de cada frase não ficam guardadas: só o resultado.</p>
      </div>`;

    el.querySelector('#pl-link-turma').onchange = (e) => { el.querySelector('#pl-link').value = linkTurma(e.target.value); };
    el.querySelector('#pl-copiar').onclick = async () => {
      const v = el.querySelector('#pl-link').value;
      try { await navigator.clipboard.writeText(v); avisar('Link copiado.'); } catch (_) { el.querySelector('#pl-link').select(); avisar('Selecionei o link: aperte Ctrl + C para copiar.'); }
    };
    el.querySelector('#pl-qr').onclick = async () => {
      const id = el.querySelector('#pl-link-turma').value, tt = d.porTurma[id];
      try {
        const b = await imagemQr('Qual é o seu perfil de líder?', tt ? [tt.empresa, tt.nome].filter(Boolean).join(' · ') : '', linkTurma(id));
        const a = document.createElement('a'); a.href = URL.createObjectURL(b);
        a.download = `QR perfil de lider${tt ? ` ${tt.nome}` : ''}.png`.replace(/[\\/:*?"<>|]+/g, ' '); a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (e) { avisar(explicarErro(e), true); }
    };
    el.querySelector('#pl-turma').onchange = (e) => { est.turma = e.target.value; desenhar(); };
    const busca = el.querySelector('#pl-busca');
    busca.oninput = () => { est.texto = busca.value; clearTimeout(busca.t); busca.t = setTimeout(() => { desenhar(); const b = el.querySelector('#pl-busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 300); };
    const mont = el.querySelector('#pl-montar');
    if (mont) mont.onclick = () => {
      const q = Math.max(2, Math.min(12, lista.length, Number(el.querySelector('#pl-ng').value) || 4)); est.grupos = q;
      const g = montarGrupos(lista, q);
      el.querySelector('#pl-grupos').innerHTML = `<div class="pl-gr">${g.map((x, i) => `<div><b>Grupo ${i + 1}</b><ol>${x.map((p) => `<li>${esc(p.nome)} <span class="peq apagado">(${esc(p.L.tipo)} · ${esc(p.L.nome)})</span></li>`).join('')}</ol></div>`).join('')}</div>`;
      const cp = el.querySelector('#pl-copiar-grupos'); cp.hidden = false;
      cp.onclick = async () => {
        const txt = g.map((x, i) => `Grupo ${i + 1}\n${x.map((p) => `${p.nome} (${p.L.tipo} · ${p.L.nome})`).join('\n')}`).join('\n\n');
        try { await navigator.clipboard.writeText(txt); avisar('Grupos copiados.'); } catch (_) { window.prompt('Copie os grupos:', txt); }
      };
    };
    el.querySelectorAll('[data-apagar]').forEach((b) => { b.onclick = async () => {
      const p = d.pessoas.find((x) => x.id === b.dataset.apagar);
      if (!p || !window.confirm(`Apagar a cópia do resultado de ${p.nome}? Ela some daqui e do painel do RH. Não dá para desfazer.`)) return;
      const { error } = await sb.from('perfis_lider').delete().eq('id', p.id);
      if (error) { avisar(explicarErro(error), true); return; }
      d.pessoas = d.pessoas.filter((x) => x !== p); avisar('Cópia apagada.'); desenhar();
    }; });
    el.querySelector('#pl-excel').onclick = async () => {
      let XLSX;
      try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
      const linhas = filtrar(d.pessoas).map((p) => ({ Nome: p.nome, Cargo: p.cargo || '', 'E-mail': p.email || '', Empresa: p.empresa || '', Turma: p.turma || '',
        Letras: p.L.tipo, Perfil: p.L.nome, Grupo: p.L.familia.nome,
        ...Object.fromEntries(p.L.eixos.map((x) => [x.letra ? `${x.a.letra} ou ${x.b.letra}` : 'Termômetro da pressão', x.letra ? linhaEixo(x) : linhaEixo(x).split(': ')[1]])),
        Data: p.data ? dataBR(p.data) : '', 'Veio de': p.fonte === 'copia' ? `Cópia pelo link${p.rh ? ' (também para o RH)' : ''}` : p.fonte === 'trilha' ? 'Trilha' : 'Mentoria' }));
      const ws = XLSX.utils.json_to_sheet(linhas); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Perfis');
      XLSX.writeFile(wb, `Perfis de liderança${t ? ` ${t.nome}` : ''}.xlsx`.replace(/[\\/:*?"<>|]+/g, ' '));
    };
  };
  desenhar();
}
