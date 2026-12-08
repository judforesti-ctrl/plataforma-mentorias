// ROI dos treinamentos (script 89, pedido da Juliana em 08/12/2026), no grupo "RH" do menu. Para o RH do cliente e a administração.
// Rotas:
//   #/roi                      → lista dos acordos (com "Como funciona" e o que falta fazer)
//   #/roi/novo[/<empresa>]     → começar um Acordo de Resultados (trilha ou mentoria da Mentorei, ou outro treinamento)
//   #/roi/pesquisas            → todas as pesquisas de resultado, com o número de respostas
//   #/roi/<acordo>[/<aba>]     → painel do ROI (resumo, resultados, evolução, números, pesquisas, acordo)
//   #/roi/<acordo>/acordo/<n>  → Acordo de Resultados, passo 1, 2 ou 3
// O RH vê só os acordos da empresa dele (RLS); simulações (simulacao = true) só a administração.
import { sb, esc, dataBR, avisar, explicarErro } from '../base.js';
import { configDe, configPadrao, pendencias, PUBLICOS, MOMENTO_PESQUISA } from '../roi-regras.js';
import { minhasEmpresas, listarAcordos, erroHtml, nomeEmpresa, linkPesquisa } from './roi-dados.js';

export const STATUS = { rascunho: ['Acordo em preparação', 'alerta'], combinado: ['Acordo combinado', ''], medindo: ['Medindo resultados', 'ok'], concluido: ['Concluído', 'neutro'] };

export async function render(ctx, el, params) {
  const [p0, p1, p2] = params;
  if (!p0) return lista(ctx, el);
  if (p0 === 'novo') return novo(ctx, el, p1);
  if (p0 === 'pesquisas') return todasPesquisas(ctx, el);
  if (p1 === 'acordo') { const m = await import('./roi-acordo.js'); return m.render(ctx, el, p0, Number(p2) || 1); }
  const m = await import('./roi-painel.js');
  return m.render(ctx, el, p0, p1 || 'resumo');
}

const comoFunciona = () => `<div class="cartao roi-como mt">
  <h3>Como funciona</h3>
  <ol class="roi-passos-como">
    <li><b>Combine antes.</b> No Acordo de Resultados o RH escolhe o que medir, o número de hoje, a meta e quanto vale cada melhora em reais.</li>
    <li><b>Lance os números.</b> No fim do treinamento e depois de 90 dias (e de 12 meses, se quiser), o RH coloca os números de cada recorte.</li>
    <li><b>Mande as pesquisas.</b> Participantes, gestores e equipes respondem pelo celular, sem se identificar.</li>
    <li><b>Veja o ROI.</b> A plataforma faz a conta sozinha, sempre pelo número menor, e monta o relatório de 1 página para a diretoria.</li>
  </ol></div>`;

async function lista(ctx, el) {
  let acordos, empresas;
  try { [acordos, empresas] = await Promise.all([listarAcordos(), minhasEmpresas(true)]); } catch (e) { el.innerHTML = erroHtml(ctx, e); return; }
  const filtro = (() => { try { return localStorage.getItem('mentorei.roiEmpresa') || ''; } catch (_) { return ''; } })();
  const visiveis = acordos.filter((a) => !filtro || a.empresa_id === filtro);
  const porEmpresa = new Map();
  for (const a of visiveis) { if (!porEmpresa.has(a.empresa_id)) porEmpresa.set(a.empresa_id, []); porEmpresa.get(a.empresa_id).push(a); }
  const umaEmpresa = !ctx.ehAdmin && empresas.length === 1 ? empresas[0] : null;

  el.innerHTML = `<div class="cab"><div><h1>ROI dos treinamentos</h1>
      <p class="sub">Combine os resultados antes do treinamento e acompanhe, com números, quanto cada treinamento devolveu para a empresa.</p></div>
    <div class="acoes"><a class="btn pri" href="#/roi/novo${umaEmpresa ? `/${umaEmpresa.id}` : ''}">+ Novo Acordo de Resultados</a></div></div>
    ${ctx.ehAdmin && empresas.length ? `<div class="linha"><label class="rotulo" for="roi-f">Empresa</label>
      <select id="roi-f" style="width:auto;min-width:260px"><option value="">Todas as empresas</option>${empresas.map((e) => `<option value="${e.id}"${e.id === filtro ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>` : ''}
    ${!visiveis.length ? `<div class="vazio mt">${acordos.length ? 'Nenhum acordo desta empresa ainda.' : 'Nenhum Acordo de Resultados ainda. Comece pelo botão "+ Novo Acordo de Resultados".'}</div>` : ''}
    ${[...porEmpresa.entries()].map(([emp, lista]) => `<h2 class="mt2">${esc((empresas.find((e) => e.id === emp) || {}).nome || 'Empresa')}</h2>
      <div class="lista mt">${lista.map((a) => itemAcordo(a, empresas)).join('')}</div>`).join('')}
    ${comoFunciona()}`;
  el.querySelector('#roi-f')?.addEventListener('change', (ev) => { try { localStorage.setItem('mentorei.roiEmpresa', ev.target.value); } catch (_) {} lista(ctx, el); });
}

function itemAcordo(a, empresas) {
  const [st, cls] = STATUS[a.status] || STATUS.rascunho;
  const cfg = configDe(a);
  const nInd = cfg.indicadores.length;
  const pend = pendencias(a, [], []).filter((p) => p.tipo === 'acordo');
  const destino = a.status === 'rascunho' ? `#/roi/${a.id}/acordo/1` : `#/roi/${a.id}`;
  return `<a class="item" href="${destino}">
    <span class="avatar" aria-hidden="true">${a.simulacao ? 'S' : 'R'}</span>
    <span><span class="nome">${esc(a.titulo)}</span>${a.simulacao ? ' <span class="selo escuro">Simulação</span>' : ''}
      <span class="info" style="display:block">${a.exibir_como ? `apresentada como "${esc(a.exibir_como)}" · ` : ''}${a.fornecedor ? `${esc(a.fornecedor)} · ` : 'Mentorei · '}${a.inicio ? `${dataBR(a.inicio)}${a.fim ? ` a ${dataBR(a.fim)}` : ''} · ` : ''}${a.participantes ? `${a.participantes} participantes · ` : ''}${nInd} ${nInd === 1 ? 'indicador' : 'indicadores'}${pend.length ? ` · falta: ${esc(pend.map((p) => p.texto.replace(/\s*\(.*\)\.?$/, '').toLowerCase()).join('; '))}` : ''}</span></span>
    <span class="selo ${cls}">${st}</span></a>`;
}

// ---------- começar um acordo ----------
async function novo(ctx, el, empresaInicial) {
  let empresas;
  try { empresas = await minhasEmpresas(true); } catch (e) { el.innerHTML = erroHtml(ctx, e); return; }
  if (!empresas.length) { el.innerHTML = '<div class="vazio">Seu acesso ainda não está ligado a nenhuma empresa. Fale com a Mentorei: contato@mentorei.com.br.</div>'; return; }
  let empresaId = empresaInicial && empresas.some((e) => e.id === empresaInicial) ? empresaInicial : empresas.length === 1 ? empresas[0].id : '';
  let treinos = { trilhas: [], programas: [] };
  el.innerHTML = `<div class="cab"><div><h1>Novo Acordo de Resultados</h1>
      <p class="sub">Primeiro, qual treinamento vamos acompanhar? Depois vêm os 3 passos do acordo.</p></div></div>
    <form id="roi-novo" class="cartao" style="max-width:860px">
      <div class="campo"><label for="n-emp">Empresa</label><select id="n-emp" required><option value="">Escolha…</option>${empresas.map((e) => `<option value="${e.id}"${e.id === empresaId ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>
      <div id="n-treinos" class="mt"></div>
      <div class="grade g2 mt">
        <div class="campo"><label for="n-titulo">Nome do treinamento</label><input id="n-titulo" type="text" required placeholder="Ex.: Trilha de Líderes 2026"></div>
        <div class="campo" id="n-forn-c"><label for="n-forn">Quem dá o treinamento</label><input id="n-forn" type="text" placeholder="Ex.: equipe interna, Universidade Corporativa, outra consultoria"></div>
        <div class="campo"><label for="n-part">Quantos participantes</label><input id="n-part" type="number" min="1" step="1" required><small>Pessoas que fazem o treinamento (entra no custo das horas e na conta das horas ganhas).</small></div>
        <div class="campo"><label for="n-ini">Começo</label><input id="n-ini" type="date"></div>
        <div class="campo"><label for="n-fim">Fim</label><input id="n-fim" type="date"></div>
      </div>
      ${ctx.ehAdmin ? `<div class="aviso mt"><label class="check"><input type="checkbox" id="n-sim"> <span><b>É uma simulação</b> (só a administração vê; o RH do cliente nunca vê simulações). Use para apresentar a máquina rodando.</span></label>
        <div class="campo mt" id="n-exibir-c" hidden><label for="n-exibir">Mostrar a empresa com outro nome (opcional)</label><input id="n-exibir" type="text" placeholder="Ex.: Cooperativa Exemplo"><small>Para apresentar a simulação a outros clientes sem mostrar o nome verdadeiro.</small></div></div>` : ''}
      <div class="linha mt"><button class="btn pri" type="submit">Começar o acordo</button><a class="btn" href="#/roi">Cancelar</a></div>
    </form>`;
  const $ = (s) => el.querySelector(s);
  const desenharTreinos = () => {
    const t = treinos;
    const opc = (tipo, x, texto, info) => `<label class="check roi-opcao"><input type="radio" name="n-t" value="${tipo}:${x.id}"> <span><b>${esc(texto)}</b><br><span class="peq apagado">${esc(info)}</span></span></label>`;
    $('#n-treinos').innerHTML = !empresaId ? '' : `<p class="rotulo">Qual treinamento?</p><div class="grade" style="gap:8px;margin-top:6px">
      ${t.trilhas.map((x) => opc('turma', x, `Trilha da Mentorei: ${x.nome}`, [x.primeiro ? `${dataBR(x.primeiro)} a ${dataBR(x.ultimo)}` : '', `${x.modulos} encontros`, x.horas ? `${String(x.horas).replace('.', ',')} h por pessoa` : ''].filter(Boolean).join(' · '))).join('')}
      ${t.programas.map((x) => opc('programa', x, `Mentoria individual: ${x.nome}`, [x.inicio ? `desde ${dataBR(x.inicio)}` : '', `${x.mentorados} mentorados`].filter(Boolean).join(' · '))).join('')}
      <label class="check roi-opcao"><input type="radio" name="n-t" value="externo:" ${!t.trilhas.length && !t.programas.length ? 'checked' : ''}> <span><b>Outro treinamento</b><br><span class="peq apagado">Interno ou de outro fornecedor: a plataforma calcula o ROI do mesmo jeito.</span></span></label></div>`;
    el.querySelectorAll('[name=n-t]').forEach((r) => r.addEventListener('change', escolher));
    escolher();
  };
  function escolher() {
    const v = (el.querySelector('[name=n-t]:checked') || {}).value || '';
    const [tipo, id] = v.split(':');
    $('#n-forn-c').hidden = tipo !== 'externo';
    const x = tipo === 'turma' ? treinos.trilhas.find((y) => y.id === id) : tipo === 'programa' ? treinos.programas.find((y) => y.id === id) : null;
    if (!x) return;
    $('#n-titulo').value = x.nome;
    const part = tipo === 'turma' ? (x.alunos || x.presentes_max || x.previstos) : x.mentorados;
    if (part) $('#n-part').value = part;
    const ini = tipo === 'turma' ? (x.primeiro || x.inicio) : x.inicio;
    const fim = tipo === 'turma' ? (x.ultimo || x.fim) : x.fim;
    if (ini) $('#n-ini').value = String(ini).slice(0, 10);
    if (fim) $('#n-fim').value = String(fim).slice(0, 10);
  }
  const carregarTreinos = async () => {
    treinos = { trilhas: [], programas: [] };
    if (empresaId) {
      const { data, error } = await sb.rpc('roi_treinamentos_da_empresa', { p_empresa: empresaId });
      if (error) { avisar(explicarErro(error), true); } else treinos = data || treinos;
    }
    desenharTreinos();
  };
  $('#n-emp').addEventListener('change', (ev) => { empresaId = ev.target.value; carregarTreinos(); });
  $('#n-sim')?.addEventListener('change', (ev) => { $('#n-exibir-c').hidden = !ev.target.checked; });
  await carregarTreinos();
  $('#roi-novo').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = (el.querySelector('[name=n-t]:checked') || {}).value || 'externo:';
    const [tipo, id] = v.split(':');
    const titulo = $('#n-titulo').value.trim(), participantes = Number($('#n-part').value) || null;
    if (!empresaId || !titulo) { avisar('Escolha a empresa e dê um nome ao treinamento.', true); return; }
    const cfg = configPadrao();
    const t = tipo === 'turma' ? treinos.trilhas.find((y) => y.id === id) : tipo === 'programa' ? treinos.programas.find((y) => y.id === id) : null;
    if (t && t.horas) cfg.investimento.horas_por_pessoa = Number(t.horas);
    const linha = { empresa_id: empresaId, titulo, participantes, inicio: $('#n-ini').value || null, fim: $('#n-fim').value || null, config: cfg,
      turma_id: tipo === 'turma' ? id : null, programa_id: tipo === 'programa' ? id : null, fornecedor: tipo === 'externo' ? ($('#n-forn').value.trim() || 'Outro fornecedor') : null };
    if ($('#n-sim') && $('#n-sim').checked) { linha.simulacao = true; linha.exibir_como = $('#n-exibir').value.trim() || null; }
    ev.submitter && (ev.submitter.disabled = true);
    const { data, error } = await sb.from('roi_acordos').insert(linha).select('id').single();
    if (error) { avisar(explicarErro(error), true); if (ev.submitter) ev.submitter.disabled = false; return; }
    ctx.irPara(`#/roi/${data.id}/acordo/1`);
  });
}

// ---------- todas as pesquisas ----------
async function todasPesquisas(ctx, el) {
  let acordos, empresas;
  try { [acordos, empresas] = await Promise.all([listarAcordos(), minhasEmpresas()]); } catch (e) { el.innerHTML = erroHtml(ctx, e); return; }
  const resumos = await Promise.all(acordos.map((a) => sb.rpc('roi_pesquisas_resumo', { p_acordo: a.id }).then((r) => r.data || []).catch(() => [])));
  const linhas = acordos.flatMap((a, i) => resumos[i].map((p) => ({ a, p })));
  el.innerHTML = `<div class="cab"><div><h1>Pesquisas de resultado</h1>
      <p class="sub">Pesquisas anônimas com participantes, gestores e equipes. As respostas aparecem a partir de 3 pessoas.</p></div></div>
    ${!linhas.length ? '<div class="vazio">Nenhuma pesquisa ainda. Elas são criadas dentro de cada acordo, na aba "Pesquisas".</div>' : `
    <div class="cartao"><div class="tabela"><table><tr><th>Treinamento</th><th>Para quem</th><th>Momento</th><th>Respostas</th><th>Situação</th><th></th></tr>
      ${linhas.map(({ a, p }) => `<tr><td><b>${esc(a.titulo)}</b><br><span class="peq apagado">${esc(nomeEmpresa(a, empresas))}${a.simulacao ? ' · simulação' : ''}</span></td>
        <td>${esc(PUBLICOS[p.publico].nome)}</td><td>${esc(MOMENTO_PESQUISA[p.momento].nome)}${p.retro ? '<br><span class="peq apagado">pergunta antes e agora</span>' : ''}</td>
        <td><b>${p.n}</b>${p.n < 3 ? '<br><span class="peq apagado">aparece a partir de 3</span>' : ''}</td>
        <td><span class="selo ${p.aberta ? 'ok' : 'neutro'}">${p.aberta ? 'Aberta' : 'Fechada'}</span></td>
        <td style="white-space:nowrap"><button class="btn peq" type="button" data-copiar="${esc(linkPesquisa(p.token))}">Copiar o link</button> <a class="btn peq" href="#/roi/${a.id}/pesquisas">Abrir</a></td></tr>`).join('')}
    </table></div></div>`}`;
  el.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copiar); avisar('Link copiado.'); } catch (_) { prompt('Copie o link:', b.dataset.copiar); }
  }));
}
