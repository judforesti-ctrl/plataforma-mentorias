// Gestão › Aulas ao vivo › Dinamiquei grátis (script 109, 19/12/2026). Só a administração.
// Quem criou conta na página do presente (professores, mentores, consultores, treinadores), o uso de cada um, quem pediu o plano
// completo e o uso do banco do Supabase (plano grátis: 1 GB de arquivos, 500 MB de banco, 200 conexões ao vivo).
// Dá para liberar o plano completo ou mudar os limites de uma pessoa (dinamiquei_mudar_plano, fica no histórico).
import { sb, esc, avisar, explicarErro, dataBR } from '../base.js';
import { janela } from './agenda-dados.js';

const ATUACOES = { professor: 'Professor(a)', consultor: 'Consultor(a)', mentor: 'Mentor(a)', treinador: 'Treinador(a)', lider: 'Líder de equipe', rh: 'RH ou T&D', palestrante: 'Palestrante', outro: 'Outro' };
const ONDE = { online: 'On-line', presencial: 'Presencial', ambos: 'On-line e presencial' };
const TURMAS = { ate10: 'até 10', ate30: '10 a 30', ate100: '30 a 100', mais: 'mais de 100' };
const LUGAR = { ia: 'IA', pessoas: 'limite de pessoas', aulas: 'limite de aulas', materiais: 'materiais', pagina: 'página', minhas_aulas: 'Minhas aulas' };
const MB = 1024 ** 2;
const sem = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const zap = (n) => (n ? `https://wa.me/${String(n).length <= 11 ? '55' : ''}${n}` : '');

function barra(rotulo, valor, limite, texto) {
  const p = Math.min(100, Math.round((valor / limite) * 100));
  const cor = p >= 90 ? 'var(--erro, #c0392b)' : p >= 75 ? '#d68910' : 'var(--ok, #1baf7a)';
  return `<div class="dg-uso"><div class="linha"><b style="flex:1">${rotulo}</b><span>${texto} · ${p}%</span></div>
    <div class="dg-barra"><i style="width:${p}%;background:${cor}"></i></div></div>`;
}

export async function renderGratis(ctx, el) {
  el.innerHTML = '<p class="carregando">Carregando os educadores…</p>';
  const { data, error } = await sb.rpc('dinamiquei_gestao');
  if (error) {
    el.innerHTML = /dinamiquei_gestao|schema cache|PGRST20/.test(`${error.message}`)
      ? '<div class="aviso erro">Falta um passo no banco (script 109). Avise o Claude.</div>'
      : `<div class="aviso erro">${esc(explicarErro(error))}</div>`;
    return;
  }
  const lista = data.educadores || [], u = data.uso || {};
  const mes = lista.reduce((s, e) => s + (e.aulas_mes || 0), 0);
  const interessados = lista.filter((e) => e.interesse_em);
  const novos7 = lista.filter((e) => Date.now() - new Date(e.criado_em).getTime() < 7 * 864e5).length;
  const est = { busca: '', so: '' };

  el.innerHTML = `
    <p class="sub">Contas criadas na página do presente (<a href="https://mentorei-aovivo.netlify.app/presente/" target="_blank" rel="noopener">mentorei-aovivo.netlify.app/presente</a>). Plano grátis: 2 aulas ao vivo por mês, até 30 pessoas em cada. Os contatos também ficam em Vendas › Pessoa física, e quem pediu conteúdos entra no funil "Educadores · Dinamiquei grátis".</p>
    <div class="grade g4 mt">
      <div class="cartao numero"><b>${lista.length}</b><span>educador${lista.length === 1 ? '' : 'es'} com conta</span></div>
      <div class="cartao numero"><b>${novos7}</b><span>novos nos últimos 7 dias</span></div>
      <div class="cartao numero"><b>${mes}</b><span>aula${mes === 1 ? '' : 's'} grátis que contaram neste mês</span></div>
      <div class="cartao numero"><b>${interessados.length}</b><span>pediram o plano completo</span></div>
    </div>
    <div class="cartao mt">
      <h3>Uso do banco (Supabase, plano grátis)</h3>
      <p class="peq apagado">Conferido todo dia às 7h. Quando chegar perto do limite, a Juliana recebe um e-mail com o passo a passo do plano pago (US$ 25 por mês).</p>
      ${barra('Arquivos (slides, fotos, PDFs)', u.arquivos_bytes || 0, 1024 * MB, `${Math.round((u.arquivos_bytes || 0) / MB)} MB de 1 GB`)}
      ${barra('Banco de dados', u.banco_bytes || 0, 500 * MB, `${Math.round((u.banco_bytes || 0) / MB)} MB de 500 MB`)}
      ${barra('Celulares ao mesmo tempo (pico das últimas 24 h)', u.pico_24h || 0, 200, `${u.pico_24h || 0} de 200`)}
      <p class="peq apagado mt">Slides das aulas ao vivo: ${Math.round(((u.por_pasta || {})['aovivo-slides'] || 0) / MB)} MB.</p>
    </div>
    <div class="aav-filtros mt">
      <div class="campo" style="flex:2;min-width:220px"><label for="dg-busca">Procurar</label><input id="dg-busca" type="search" placeholder="Nome, e-mail, tema"></div>
      <div class="campo"><label for="dg-so">Mostrar</label><select id="dg-so"><option value="">Todos</option><option value="interesse">Pediram o plano completo</option><option value="usaram">Já deram aula</option><option value="conteudos">Querem conteúdos</option><option value="completo">Plano completo</option></select></div>
    </div>
    <div id="dg-lista" class="mt"></div>`;

  const desenhar = () => {
    const palavras = sem(est.busca).split(/\s+/).filter(Boolean);
    const vis = lista.filter((e) => {
      if (est.so === 'interesse' && !e.interesse_em) return false;
      if (est.so === 'usaram' && !e.aulas_dadas) return false;
      if (est.so === 'conteudos' && !e.quer_conteudos) return false;
      if (est.so === 'completo' && e.plano !== 'completo') return false;
      const t = sem([e.nome, e.email, e.area, ATUACOES[e.atuacao], e.whatsapp].join(' '));
      return palavras.every((p) => t.includes(p));
    });
    const alvo = el.querySelector('#dg-lista');
    if (!vis.length) { alvo.innerHTML = `<div class="vazio">${lista.length ? 'Ninguém com estes filtros.' : 'Ainda ninguém criou conta. A página do presente está em mentorei-aovivo.netlify.app/presente.'}</div>`; return; }
    alvo.innerHTML = `<div class="cartao tabela" style="padding:0"><table class="aav-tabela">
      <thead><tr><th>Desde</th><th>Educador</th><th>Atua como</th><th>Aulas</th><th>Pessoas</th><th>Plano</th><th></th></tr></thead>
      <tbody>${vis.map((e) => `<tr data-id="${e.id}">
        <td data-rotulo="Desde">${dataBR(e.criado_em)}${e.ultimo_acesso_em ? `<br><span class="peq apagado">entrou ${dataBR(e.ultimo_acesso_em)}</span>` : ''}</td>
        <td data-rotulo="Educador"><b>${esc(e.nome)}</b><br><span class="peq">${esc(e.email)}${e.whatsapp ? ` · ${esc(e.whatsapp)}` : ''}</span>${e.quer_conteudos ? '<br><span class="selo ok" style="margin-top:4px">quer conteúdos</span>' : ''}</td>
        <td data-rotulo="Atua como">${esc(ATUACOES[e.atuacao] || '')}${e.area ? `<br><span class="peq apagado">${esc(e.area)}</span>` : ''}${e.onde || e.turma ? `<br><span class="peq apagado">${esc([ONDE[e.onde], e.turma && `turmas de ${TURMAS[e.turma]}`].filter(Boolean).join(' · '))}</span>` : ''}</td>
        <td data-rotulo="Aulas">${e.aulas_dadas || 0} dada${e.aulas_dadas === 1 ? '' : 's'}<br><span class="peq apagado">${e.aulas_mes || 0} neste mês · ${e.aulas_salvas || 0} guardada${e.aulas_salvas === 1 ? '' : 's'}</span></td>
        <td data-rotulo="Pessoas">${e.pessoas || 0}</td>
        <td data-rotulo="Plano">${e.plano === 'completo' ? '<span class="selo ok">Completo</span>' : `<span class="selo neutro">Grátis</span>`}${e.interesse_em ? `<br><span class="selo alerta" style="margin-top:4px">pediu o completo (${(e.interesse_onde || []).map((x) => LUGAR[x] || x).join(', ')})</span>` : ''}${e.ativo ? '' : '<br><span class="selo">conta desligada</span>'}</td>
        <td class="aav-botoes">${e.whatsapp ? `<a class="btn peq" href="${zap(e.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<a class="btn peq" href="mailto:${esc(e.email)}">E-mail</a><button class="btn peq" type="button" data-plano>Plano…</button></td></tr>`).join('')}</tbody></table></div>`;
  };
  desenhar();
  let espera = null;
  el.querySelector('#dg-busca').addEventListener('input', (ev) => { clearTimeout(espera); espera = setTimeout(() => { est.busca = ev.target.value; desenhar(); }, 200); });
  el.querySelector('#dg-so').addEventListener('change', (ev) => { est.so = ev.target.value; desenhar(); });
  el.querySelector('#dg-lista').addEventListener('click', (ev) => {
    const tr = ev.target.closest('tr[data-id]');
    if (!tr || !ev.target.closest('[data-plano]')) return;
    mudarPlano(lista.find((x) => x.id === tr.dataset.id), () => renderGratis(ctx, el));
  });
}

function mudarPlano(e, depois) {
  const j = janela(`Plano de ${e.nome}`, `
    <p class="peq">Hoje: ${e.plano === 'completo' ? 'plano completo' : `plano grátis, ${e.limite_aulas} aulas por mês e até ${e.limite_pessoas} pessoas por aula`}.</p>
    <div class="campo mt"><label for="dg-plano">Plano</label><select id="dg-plano"><option value="gratis"${e.plano === 'gratis' ? ' selected' : ''}>Grátis (com limites)</option><option value="completo"${e.plano === 'completo' ? ' selected' : ''}>Completo (sem limites e com a IA)</option></select></div>
    <div class="grade g2 mt"><div class="campo"><label for="dg-aulas">Aulas por mês (no grátis)</label><input id="dg-aulas" type="number" min="0" max="1000" value="${e.limite_aulas}"></div>
      <div class="campo"><label for="dg-pessoas">Pessoas por aula (no grátis)</label><input id="dg-pessoas" type="number" min="1" max="5000" value="${e.limite_pessoas}"></div></div>
    <label class="check mt"><input type="checkbox" id="dg-ativo"${e.ativo ? ' checked' : ''}> Conta ligada (desmarque para a pessoa não entrar mais)</label>
    <p class="peq apagado mt">Fica no histórico quem mudou e quando.</p>
    <div class="acoes mt"><button class="btn" type="button" data-fechar>Cancelar</button><button class="btn pri" type="button" id="dg-salvar">Salvar</button></div>`, { largura: 520 });
  j.corpo.querySelector('#dg-salvar').addEventListener('click', async (ev) => {
    ev.currentTarget.disabled = true;
    const n = (id) => { const v = Number(j.corpo.querySelector(id).value); return Number.isFinite(v) ? Math.round(v) : null; };
    const { error } = await sb.rpc('dinamiquei_mudar_plano', { p_educador: e.id, p_plano: j.corpo.querySelector('#dg-plano').value,
      p_limite_aulas: n('#dg-aulas'), p_limite_pessoas: n('#dg-pessoas'), p_ativo: j.corpo.querySelector('#dg-ativo').checked });
    if (error) { avisar(explicarErro(error), true); ev.currentTarget.disabled = false; return; }
    j.fechar(); avisar('Plano salvo.'); depois();
  });
}
