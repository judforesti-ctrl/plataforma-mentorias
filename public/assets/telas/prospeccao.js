// Prospecção (Vendas → aba Prospecção, script 23): listas de cooperativas e empresas que ainda não viraram conversa (lista do Banco Central,
// base do Agro, base das franqueadoras) e os clientes para reativar (scripts 32 e 84: já compraram e estão sem compra há mais de 6 meses; até 18/12/2026, 90 dias).
// Importar a lista (.xlsx) conferindo as que já estão cadastradas, responsável por sistema e o dia a dia: "Liguei", e-mail e ficha.
// O funil anda sozinho pelo histórico (trigger do script 23).
// TELA EM GRUPOS (pedido da Juliana, 18/12/2026: "essa parte está muito poluída e meio confusa"): primeiro os 4 grupos em cartões
// (cooperativas de crédito, cooperativas do agro, empresas, franqueadoras) e, dentro do grupo, só os filtros que fazem sentido para ele
// (regras em ../prospeccao-regras.js): quem é (nunca comprou, inativo, ativo), em que pé está (a prospectar, em conversa, fechadas,
// perdidas), sistema (só crédito), central, estado, porte, segmento (empresas) e responsável. A escolha fica guardada no navegador.
// PASSAR PARA OUTRA PESSOA (script 103): caixinhas na lista + "Passar para outra pessoa" (../repasses.js).
import { sb, esc, dataBR, dataHoraBR, avisar, explicarErro, localParaISO, isoParaLocal } from '../base.js';
import { janela, primeiroNome, faltaScript } from './agenda-dados.js';
import { NOME_ETAPA, aberta, atrasado, norm, limparFone, situacaoDe, seloSituacao, janelaEmail, dinheiro } from './vendas.js';
import { botaoBuscarRh } from '../buscar-rh.js';
import { GRUPOS, grupoDe, FASES, QUEM, REPETIDO, ESTADO_INICIAL, contarGrupos, filtrar, opcoesDe, ordenar, linhasSemConversa } from '../prospeccao-regras.js';
import { janelaPassar, seloRepasse } from '../repasses.js';

const GUARDA = 'mentorei.prospeccao';
const guardado = () => { try { return JSON.parse(localStorage.getItem(GUARDA) || '{}'); } catch (_) { return {}; } };
const guardar = () => { try { localStorage.setItem(GUARDA, JSON.stringify({ grupo: est.grupo, quem: est.quem, fase: est.fase })); } catch (_) { /* tudo bem */ } };
// filtros (continuam ao voltar para a aba; grupo, "quem" e etapa ficam guardados no navegador)
const est = { ...ESTADO_INICIAL, ...(() => { const g = guardado(); return { grupo: g.grupo || ESTADO_INICIAL.grupo, quem: g.quem || '', fase: g.fase == null ? ESTADO_INICIAL.fase : g.fase }; })() };
const marcadas = new Set();
const LIMPAR_DO_GRUPO = { sistema: '', central: '', uf: '', porte: '', segmento: '' };
// Atalhos de outras telas (Meu dia, importação de notas): "Clientes inativos" abre todos os grupos só com os inativos.
export function abrirLista(l) {
  Object.assign(est, LIMPAR_DO_GRUPO, { repetidos: l === REPETIDO, fase: 'prospectar', limite: 100, texto: '' });
  if (l === 'Clientes inativos') Object.assign(est, { grupo: 'todas', quem: 'ex_cliente' });
  else if (l === '-' || !l) Object.assign(est, { quem: 'nunca' });
  guardar();
}
const SEM_SISTEMA = 'Sem sistema';
const sistemaDe = (o) => (o.empresa && o.empresa.sistema) || SEM_SISTEMA;
const AVISO_23 = `<div class="aviso erro">Para a Prospecção funcionar, falta rodar o script <b>23-prospeccao.sql</b> no Supabase (SQL Editor → New query → colar → Run).</div>`;
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
// o que aparece embaixo do nome, conforme o grupo
const detalheDe = (e, grupo) => {
  if (grupo === 'credito') return [e.sistema, e.central && (/^central\b/i.test(e.central) ? e.central : `central ${e.central}`), e.porte];
  if (grupo === 'empresas') return [e.segmento, e.porte];
  if (grupo === 'franquias') return [e.porte && `porte ${e.porte}`];
  if (grupo === 'agro') return [e.porte && `porte ${e.porte}`];
  return [e.sistema || e.segmento, e.porte];
};

export async function abaProspeccao(ctx, el, d, recarregar, sistemaInicial = null) {
  if (d.falta23) { el.innerHTML = AVISO_23; return; }
  if (sistemaInicial) { Object.assign(est, LIMPAR_DO_GRUPO, { grupo: grupoDe({ sistema: sistemaInicial, tipo: 'cooperativa' }), fase: '', quem: '', repetidos: false }); if (est.grupo === 'credito') est.sistema = sistemaInicial; }
  // entra aqui: tudo que está "A prospectar", tudo das empresas que vieram de uma lista (com sistema ou da lista de inativos) e,
  // desde 18/12/2026, as conversas de quem já é ou já foi cliente (para "Clientes ativos" e "Clientes inativos" mostrarem todos)
  const ehCliente = (o) => situacaoDe(o.empresa || { id: o.empresa_id }, d) !== 'nunca';
  const conversas = d.oportunidades.filter((o) => o.etapa === 'prospectar' || o.lista || (o.empresa && o.empresa.sistema) || ehCliente(o));
  // + uma linha para cada cliente sem nenhuma conversa na plataforma (ex.: o Centro BR): "Clientes ativos" mostra todos
  const base = [...conversas, ...linhasSemConversa(d.empresas, d.oportunidades, (o) => situacaoDe(o.empresa || { id: o.empresa_id }, d))];
  const importarNotas = async () => (await import('./notas-fiscais.js')).janelaImportarNotas(ctx, d, recarregar);
  if (!base.length) {
    el.innerHTML = `<div class="cartao" style="text-align:center;padding:32px 20px"><h3>Nenhuma lista de prospecção ainda</h3>
      <p class="apagado mt">Importe a planilha das cooperativas: cada uma entra em <b>A prospectar</b> e vai andando no funil conforme vocês ligam, mandam e-mail e marcam reunião.</p>
      <div class="linha mt2" style="justify-content:center"><button class="btn pri" type="button" id="p-importar">Importar lista</button><button class="btn" type="button" id="p-notas">Importar notas fiscais</button></div></div>`;
    el.querySelector('#p-importar').addEventListener('click', () => janelaImportar(ctx, d, recarregar));
    el.querySelector('#p-notas').addEventListener('click', importarNotas);
    return;
  }
  const contatosDe = (empId) => d.contatos.filter((c) => c.empresa_id === empId && c.ativo !== false);
  const situacao = (o) => situacaoDe(o.empresa || { id: o.empresa_id }, d);
  const nomeP = (id) => (d.equipe.find((p) => p.id === id) || {}).nome || '';
  const contasGrupo = contarGrupos(base, { situacao });
  const repetidos = base.filter((o) => o.lista === REPETIDO).length;
  if (!GRUPOS.some((g) => g.id === est.grupo) && est.grupo !== 'todas') est.grupo = 'credito';
  marcadas.clear();

  el.innerHTML = `
    <div class="pp-topo">
      <p class="peq apagado">Quem ainda não virou conversa e os clientes para reativar. Ligou, mandou e-mail ou WhatsApp: vai para <b>Em conversa</b> e aparece no Pipeline.</p>
      <div class="linha" style="gap:8px"><button class="btn pri" type="button" id="p-importar">Importar lista</button>
        <details class="pp-mais"><summary class="btn">Mais opções</summary><div class="pp-menu cartao">
          <button type="button" id="p-resp">Responsáveis por sistema</button><button type="button" id="p-notas">Importar notas fiscais</button></div></details></div>
    </div>
    <div class="pp-grupos" id="p-grupos" role="tablist" aria-label="Grupos de clientes"></div>
    <div class="cartao pp-filtros">
      <div class="pp-linha"><span class="pp-rot">Quem</span><div class="chips" id="p-quem"></div></div>
      <div class="pp-linha"><span class="pp-rot">Etapa</span><div class="chips" id="p-fase"></div></div>
      <div class="pp-linha" id="p-linha-sistema"><span class="pp-rot">Sistema</span><div class="chips" id="p-sistemas"></div></div>
      <div class="linha ag-filtros pp-campos" id="p-campos"></div>
    </div>
    <div class="tabela cartao" style="padding:0"><table id="p-tab"><thead><tr>
      <th style="width:34px"><input type="checkbox" id="p-todas" aria-label="Marcar todas as que estão na tela" title="Marcar todas as que estão na tela"></th>
      <th>Empresa</th><th>Cidade</th><th>Telefone · e-mail</th><th>Responsável</th><th>Etapa</th><th></th></tr></thead><tbody></tbody></table></div>
    <div class="linha mt" id="p-mais"></div>
    <div class="ex-barra" id="p-barra" hidden><span id="p-barra-txt"></span>
      <button class="btn pri" type="button" id="p-passar">🔁 Passar para outra pessoa</button><button class="btn" type="button" id="p-desmarcar">Desmarcar</button></div>
    <p class="peq apagado mt">📞 <b>Liguei</b> registra a ligação (e a pessoa com quem falou). ✉ manda e-mail pela plataforma. Clique no nome para abrir a ficha com o histórico.
      Marque as caixinhas para <b>passar</b> clientes para outra pessoa do time: entram na agenda dela na hora e saem da sua quando ela aceitar.
      ${repetidos ? `<button type="button" class="pp-link" id="p-repetidos">${est.repetidos ? 'Voltar para a lista' : `Ver ${repetidos === 1 ? 'a marcada' : `as ${repetidos} marcadas`} como cadastro repetido`}</button>` : ''}</p>`;

  const grupoAtual = () => GRUPOS.find((g) => g.id === est.grupo) || { id: 'todas', filtros: ['uf', 'porte'] };
  const chip = (attr, k, nome, n, ativo) => `<button type="button" class="btn peq${ativo ? ' escuro' : ''}" data-${attr}="${esc(k)}" aria-pressed="${ativo}">${esc(nome)}${n == null ? '' : `<span class="n">${fmt(n)}</span>`}</button>`;
  const desenharGrupos = () => {
    el.querySelector('#p-grupos').innerHTML = GRUPOS.map((g) => {
      const c = contasGrupo[g.id];
      return `<button type="button" role="tab" class="pp-grupo${est.grupo === g.id ? ' atual' : ''}" data-grupo="${g.id}" aria-selected="${est.grupo === g.id}">
        <span class="pp-g-icone" aria-hidden="true">${g.icone}</span><span class="pp-g-nome">${esc(g.nome)}</span>
        <b class="pp-g-n">${fmt(c.total)}</b><span class="pp-g-sub">${fmt(c.prospectar)} a prospectar · ${fmt(c.conversa)} em conversa</span></button>`;
    }).join('') + `<button type="button" class="pp-todas${est.grupo === 'todas' ? ' atual' : ''}" data-grupo="todas" aria-selected="${est.grupo === 'todas'}">Ver todos juntos<span>${fmt(contasGrupo.todas.total)}</span></button>`;
  };
  // caixas de escolha do grupo (só aparecem quando há pelo menos 2 opções)
  const desenharCampos = (doGrupo) => {
    const g = grupoAtual();
    const caixa = (campo, rotulo, todos, vazio = '') => {
      const ops = opcoesDe(doGrupo, campo, vazio);
      if (ops.length < 2 && !est[campo]) return '';
      return `<select id="p-${campo}" data-campo="${campo}" aria-label="${rotulo}"><option value="">${todos}</option>${ops.map(([v, n]) => `<option value="${esc(v)}"${v === est[campo] ? ' selected' : ''}>${esc(v)} (${fmt(n)})</option>`).join('')}</select>`;
    };
    const ativo = est.texto || est.sistema || est.central || est.uf || est.porte || est.segmento || est.responsavel || est.quem;
    el.querySelector('#p-campos').innerHTML = `<input type="search" id="p-texto" placeholder="Nome, cidade, CNPJ ou contato…" value="${esc(est.texto)}" aria-label="Procurar">
      ${g.filtros.includes('segmento') ? caixa('segmento', 'Segmento', 'Todos os segmentos', 'Sem segmento') : ''}
      ${g.filtros.includes('central') ? caixa('central', 'Central', 'Todas as centrais') : ''}
      ${caixa('uf', 'Estado', 'Todos os estados')}
      ${g.filtros.includes('porte') ? caixa('porte', 'Porte', 'Todos os portes') : ''}
      <select id="p-responsavel" data-campo="responsavel" aria-label="Responsável"><option value="">Qualquer responsável</option><option value="-"${est.responsavel === '-' ? ' selected' : ''}>Sem responsável</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === est.responsavel ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
      ${ativo ? '<button type="button" class="btn peq" id="p-limpar">Limpar filtros</button>' : ''}`;
  };
  const desenhar = (tudo = true) => {
    const { doGrupo, lista, contas } = filtrar(base, est, { situacao, contatosDe });
    const g = grupoAtual();
    if (tudo) {
      desenharGrupos();
      el.querySelector('#p-quem').innerHTML = QUEM.map(([k, n]) => chip('quem', k, n, k ? contas.quem[k] || 0 : Object.values(contas.quem).reduce((a, x) => a + x, 0), est.quem === k)).join('');
      el.querySelector('#p-fase').innerHTML = FASES.filter(([k]) => k !== 'sem' || contas.fase.sem || est.fase === 'sem')
        .map(([k, n]) => chip('fase', k, n, k ? contas.fase[k] || 0 : Object.values(contas.fase).reduce((a, x) => a + x, 0), est.fase === k)).join('');
      const linhaSis = el.querySelector('#p-linha-sistema');
      linhaSis.hidden = !g.filtros.includes('sistema');
      if (!linhaSis.hidden) {
        const sis = Object.entries(contas.sistema).sort((a, b) => b[1] - a[1]);
        el.querySelector('#p-sistemas').innerHTML = chip('sistema', '', 'Todos', sis.reduce((a, [, n]) => a + n, 0), !est.sistema) + sis.map(([k, n]) => chip('sistema', k, k, n, est.sistema === k)).join('');
      }
      desenharCampos(doGrupo);
    }
    const filtradas = ordenar(lista);
    const naTela = filtradas.slice(0, est.limite);
    el.querySelector('#p-tab tbody').innerHTML = naTela.map((o) => linha(o, d, ctx, est.grupo, nomeP)).join('')
      || `<tr><td colspan="7" class="apagado" style="padding:18px">Nenhuma ${est.fase ? `em <b>${esc(FASES.find(([k]) => k === est.fase)[1])}</b>` : 'empresa'} com esses filtros.${est.fase === 'prospectar' ? ' <button type="button" class="pp-link" data-fase="">Ver todas as etapas</button>' : ''}</td></tr>`;
    el.querySelector('#p-todas').checked = naTela.length > 0 && naTela.every((o) => marcadas.has(o.id));
    el.querySelector('#p-mais').innerHTML = filtradas.length > est.limite
      ? `<span class="peq apagado">Mostrando ${fmt(est.limite)} de ${fmt(filtradas.length)}.</span><button class="btn peq" type="button" id="p-mais-btn">Mostrar mais 100</button>`
      : `<span class="peq apagado">${fmt(filtradas.length)} na lista${(() => { const n = new Set(filtradas.map((o) => o.empresa_id)).size; return n !== filtradas.length ? ` (${fmt(n)} ${n === 1 ? 'empresa' : 'empresas'}: algumas têm mais de uma conversa)` : ''; })()}.</span>`;
    barra();
  };
  const barra = () => {
    const b = el.querySelector('#p-barra');
    b.hidden = !marcadas.size;
    el.querySelector('#p-barra-txt').innerHTML = `<b>${fmt(marcadas.size)}</b> ${marcadas.size === 1 ? 'marcada' : 'marcadas'}`;
  };

  el.querySelector('#p-grupos').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-grupo]'); if (!b) return;
    if (b.dataset.grupo !== est.grupo) Object.assign(est, LIMPAR_DO_GRUPO, { grupo: b.dataset.grupo, limite: 100, repetidos: false });
    guardar(); desenhar();
  });
  const chipsClique = (sel, campo) => el.querySelector(sel).addEventListener('click', (ev) => {
    const b = ev.target.closest(`[data-${campo}]`); if (!b) return;
    est[campo] = b.dataset[campo]; est.limite = 100;
    if (campo === 'sistema') est.central = '';
    // cliente ativo não fica "A prospectar": ao escolher "Clientes ativos", mostra todas as etapas; e o mesmo para qualquer escolha
    // que não teria ninguém na etapa marcada
    if (campo === 'quem' && est.quem === 'ativa') est.fase = '';
    if (campo === 'quem' && est.fase && !filtrar(base, est, { situacao, contatosDe }).lista.length
      && filtrar(base, { ...est, fase: '' }, { situacao, contatosDe }).lista.length) est.fase = '';
    guardar(); desenhar();
  });
  chipsClique('#p-quem', 'quem'); chipsClique('#p-fase', 'fase'); chipsClique('#p-sistemas', 'sistema');
  el.querySelector('#p-campos').addEventListener('input', (ev) => {
    if (ev.target.id === 'p-texto') { est.texto = ev.target.value; est.limite = 100; desenhar(false); return; }
    const c = ev.target.dataset.campo; if (!c) return;
    est[c] = ev.target.value; est.limite = 100; desenhar();
  });
  el.querySelector('#p-campos').addEventListener('click', (ev) => {
    if (!ev.target.closest('#p-limpar')) return;
    Object.assign(est, LIMPAR_DO_GRUPO, { texto: '', responsavel: '', quem: '', limite: 100 }); guardar(); desenhar();
  });
  el.querySelector('#p-tab tbody').addEventListener('click', (ev) => { const b = ev.target.closest('[data-fase]'); if (b) { est.fase = ''; guardar(); desenhar(); } });
  el.querySelector('#p-mais').addEventListener('click', (ev) => { if (ev.target.closest('#p-mais-btn')) { est.limite += 100; desenhar(false); } });
  el.querySelector('#p-repetidos')?.addEventListener('click', () => { est.repetidos = !est.repetidos; est.fase = ''; if (est.repetidos) est.grupo = 'todas'; recarregar(); });
  el.querySelector('#p-importar').addEventListener('click', () => janelaImportar(ctx, d, recarregar));
  el.querySelector('#p-notas').addEventListener('click', () => { el.querySelector('.pp-mais').open = false; importarNotas(); });
  el.querySelector('#p-resp').addEventListener('click', () => { el.querySelector('.pp-mais').open = false; janelaResponsaveis(ctx, d, conversas, recarregar); });
  // caixinhas para passar clientes
  el.querySelector('#p-tab').addEventListener('change', (ev) => {
    if (ev.target.id === 'p-todas') {
      const { lista } = filtrar(base, est, { situacao, contatosDe });
      for (const o of ordenar(lista).slice(0, est.limite)) { if (o.semConversa) continue; if (ev.target.checked) marcadas.add(o.id); else marcadas.delete(o.id); }
      el.querySelectorAll('[data-marca]').forEach((c) => { c.checked = marcadas.has(c.dataset.marca); });
      barra(); return;
    }
    const c = ev.target.closest('[data-marca]'); if (!c) return;
    if (c.checked) marcadas.add(c.dataset.marca); else marcadas.delete(c.dataset.marca);
    barra();
  });
  el.querySelector('#p-desmarcar').addEventListener('click', () => { marcadas.clear(); el.querySelectorAll('[data-marca]').forEach((c) => { c.checked = false; }); el.querySelector('#p-todas').checked = false; barra(); });
  el.querySelector('#p-passar').addEventListener('click', () => {
    const escolhidas = base.filter((o) => marcadas.has(o.id));
    janelaPassar(ctx, { oportunidades: escolhidas, d, aoTerminar: () => { marcadas.clear(); recarregar(); } });
  });
  el.querySelector('#p-tab').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-acao]'); if (!b) return;
    const o = base.find((x) => x.id === b.dataset.op); if (!o) return;
    if (b.dataset.acao === 'liguei') janelaLiguei(ctx, o, d, recarregar);
    if (b.dataset.acao === 'email') {
      if (!(o.empresa && o.empresa.email) && !contatosDe(o.empresa_id).some((c) => c.email)) {
        avisar('Esta empresa não tem e-mail cadastrado. Ligue, peça o e-mail da pessoa certa (RH ou diretoria) e registre no 📞 Liguei.', true); return;
      }
      janelaEmail(ctx, o, contatosDe(o.empresa_id), null, recarregar);
    }
  });
  desenhar();
}

function linha(o, d, ctx, grupo, nomeP) {
  const e = o.empresa || {};
  const sit = situacaoDe(e, d);
  const fone = e.telefone ? `<a href="tel:${esc(limparFone(e.telefone))}">${esc(e.telefone)}</a>` : '<span class="apagado">sem telefone</span>';
  // cliente sem nenhuma conversa na plataforma: a linha leva para a ficha da empresa (lá dá para abrir uma oportunidade)
  if (o.semConversa) {
    const gS = grupo === 'todas' ? grupoDe(e) : grupo;
    return `<tr>
    <td></td>
    <td><a href="#/vendas/empresa/${e.id}"><b>${esc(e.nome || 'Empresa')}</b></a> ${seloSituacao(sit)}
      <div class="peq apagado">${detalheDe(e, gS).filter(Boolean).map(esc).join(' · ')}</div>
      ${e.qtd_notas ? `<div class="peq">🧾 comprou ${dinheiro(e.total_notas)} · última nota ${dataBR(e.ultima_nota_em)}</div>` : ''}</td>
    <td class="peq">${esc([e.cidade, e.uf].filter(Boolean).join('/')) || '—'}</td>
    <td class="peq">${fone}${e.email ? `<div class="apagado" style="max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(e.email)}">${esc(e.email)}</div>` : ''}</td>
    <td class="peq"><span class="apagado">—</span></td>
    <td><span class="selo neutro">Sem conversa aberta</span></td>
    <td style="white-space:nowrap"><a class="btn peq" href="#/vendas/empresa/${e.id}">Abrir a ficha</a> ${botaoBuscarRh(e, 'btn peq', '🔎 RH')}</td></tr>`;
  }
  const resp = d.equipe.find((p) => p.id === o.responsavel_id);
  const g = grupo === 'todas' ? grupoDe(e) : grupo;
  return `<tr>
    <td><input type="checkbox" data-marca="${o.id}" aria-label="Marcar ${esc(e.nome || 'empresa')}"${marcadas.has(o.id) ? ' checked' : ''}></td>
    <td><a href="#/vendas/oportunidade/${o.id}"><b>${esc(e.nome || 'Empresa')}</b></a> ${sit !== 'nunca' ? seloSituacao(sit) : ''}
      <div class="peq apagado">${detalheDe(e, g).filter(Boolean).map(esc).join(' · ')}</div>
      ${e.qtd_notas ? `<div class="peq">🧾 comprou ${dinheiro(e.total_notas)} · última nota ${dataBR(e.ultima_nota_em)}</div>` : ''}</td>
    <td class="peq">${esc([e.cidade, e.uf].filter(Boolean).join('/')) || '—'}</td>
    <td class="peq">${fone}${e.email ? `<div class="apagado" style="max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(e.email)}">${esc(e.email)}</div>` : ''}</td>
    <td class="peq">${resp ? esc(primeiroNome(resp.nome)) : '<span class="apagado">—</span>'}${o.repasse_para ? `<div>${seloRepasse(o, ctx.perfil.id, nomeP)}</div>` : ''}</td>
    <td><span class="selo ${o.etapa === 'fechado' ? 'ok' : o.etapa === 'perdido' ? 'erro' : o.etapa === 'prospectar' ? 'neutro' : 'escuro'}">${NOME_ETAPA[o.etapa]}</span>
      ${aberta(o) && o.proximo_contato_em ? `<div class="peq${atrasado(o) ? ' kb-atraso' : ' apagado'}">${atrasado(o) ? '⚠ ' : '📅 '}${dataBR(o.proximo_contato_em)}</div>` : ''}</td>
    <td style="white-space:nowrap"><button class="btn peq" type="button" data-acao="liguei" data-op="${o.id}">📞 Liguei</button> <button class="btn peq" type="button" data-acao="email" data-op="${o.id}" title="Mandar e-mail">✉</button> ${botaoBuscarRh(e, 'btn peq', '🔎 RH')}</td></tr>`;
}


// ---------- "Liguei": registra a ligação, a pessoa com quem falou e o próximo passo ----------
export function janelaLiguei(ctx, o, d, aoSalvar) {
  const e = o.empresa || {};
  const naProspeccao = o.etapa === 'prospectar';
  const html = `<form id="f-l" class="grade" style="gap:12px" novalidate>
    ${e.telefone ? `<p>📞 <a href="tel:${esc(limparFone(e.telefone))}"><b>${esc(e.telefone)}</b></a>${e.cidade ? ` <span class="peq apagado">· ${esc(e.cidade)}/${esc(e.uf || '')}</span>` : ''}</p>` : ''}
    <fieldset class="grade" style="gap:6px;border:0;padding:0;margin:0"><legend class="peq" style="margin-bottom:6px"><b>Como foi?</b></legend>
      <label class="check"><input type="radio" name="l-res" value="falei" checked><span>Conversei com alguém${naProspeccao ? ' <span class="apagado">→ vai para <b>Primeiro contato feito</b></span>' : ''}</span></label>
      <label class="check"><input type="radio" name="l-res" value="nao"><span>Não consegui falar (não atendeu, ocupado, a pessoa certa não estava)${naProspeccao ? ' <span class="apagado">→ continua em A prospectar</span>' : ''}</span></label></fieldset>
    <div class="cartao" style="padding:12px"><b class="peq">Com quem falou (opcional)</b>
      <div class="grade g2 mt" style="gap:10px"><div class="campo"><label for="l-nome">Nome</label><input type="text" id="l-nome" maxlength="120"></div>
        <div class="campo"><label for="l-cargo">Cargo</label><input type="text" id="l-cargo" placeholder="Ex.: Gerente de Gestão de Pessoas"></div>
        <div class="campo"><label for="l-email">E-mail</label><input type="email" id="l-email"></div>
        <div class="campo"><label for="l-whats">WhatsApp</label><input type="tel" id="l-whats" placeholder="(54) 99999-0000"></div></div>
      <label class="check mt"><input type="checkbox" id="l-decisor"><span>É quem decide a contratação</span></label></div>
    <div class="campo"><label for="l-texto">O que conversaram</label><textarea id="l-texto" placeholder="Ex.: pediram para mandar a apresentação por e-mail; o RH volta das férias dia 20"></textarea></div>
    <div class="grade g2" style="gap:10px"><div class="campo"><label for="l-prox">Próximo passo: quando (opcional)</label><input type="datetime-local" id="l-prox" value="${isoParaLocal(o.proximo_contato_em)}"></div>
      <div class="campo"><label for="l-prox-obs">O que fazer</label><input type="text" id="l-prox-obs" placeholder="Ex.: ligar de novo e pedir o RH" value="${esc(o.proximo_contato_obs || '')}"></div></div>
    <div class="linha"><button class="btn pri" type="submit">Registrar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(`Ligação · ${e.nome || ''}`, html, { largura: 640 });
  const f = j.corpo.querySelector('#f-l');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = (id) => f.querySelector(id).value.trim();
    const falei = f.querySelector('input[name=l-res]:checked').value === 'falei';
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      let contatoId = null;
      if (v('#l-nome')) {
        const r = await sb.from('contatos').insert({ empresa_id: o.empresa_id, nome: v('#l-nome'), cargo: v('#l-cargo') || null, email: v('#l-email').toLowerCase() || null,
          whatsapp: v('#l-whats') || null, decisor: f.querySelector('#l-decisor').checked }).select('id').single();
        if (r.error) throw r.error;
        contatoId = r.data.id;
      }
      const quem = v('#l-nome') ? ` com ${v('#l-nome')}${v('#l-cargo') ? ` (${v('#l-cargo')})` : ''}` : '';
      const texto = falei ? `Ligação${quem}.${v('#l-texto') ? `\n${v('#l-texto')}` : ''}` : `📞 Tentei ligar e não consegui falar${quem}.${v('#l-texto') ? `\n${v('#l-texto')}` : ''}`;
      // conversa de verdade = "ligação" (o funil anda sozinho); tentativa sem conversa = anotação (fica na etapa)
      const ri = await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: contatoId, tipo: falei ? 'ligacao' : 'nota', texto });
      if (ri.error) throw ri.error;
      const mud = {};
      if (contatoId && !o.contato_id) mud.contato_id = contatoId;
      if (v('#l-prox')) { mud.proximo_contato_em = localParaISO(v('#l-prox')); mud.proximo_contato_obs = v('#l-prox-obs') || null; mud.proximo_contato_por = o.responsavel_id || ctx.perfil.id; }
      if (!o.responsavel_id) mud.responsavel_id = ctx.perfil.id;
      if (Object.keys(mud).length) { const ru = await sb.from('oportunidades').update(mud).eq('id', o.id); if (ru.error) throw ru.error; }
      if (mud.proximo_contato_em) import('./agenda-dados.js').then(({ limparCache, avisarGoogle }) => { limparCache(); avisarGoogle(); });
      avisar(falei && naProspeccao ? `Registrado. ${e.nome} foi para Primeiro contato feito.` : `Registrado${mud.proximo_contato_em ? `; próximo contato em ${dataHoraBR(mud.proximo_contato_em)}` : ''}.`);
      j.fechar(); if (aoSalvar) aoSalvar();
    } catch (err) { avisar(explicarErro(err), true); btn.disabled = false; }
  });
}

// ---------- responsável de cada sistema ----------
async function lerResponsaveis() {
  const { data } = await sb.from('configuracoes').select('valor').eq('chave', 'prospeccao').maybeSingle();
  return (data && data.valor && data.valor.responsaveis) || {};
}
async function gravarResponsaveis(mapa) {
  await sb.from('configuracoes').upsert({ chave: 'prospeccao', valor: { responsaveis: mapa }, atualizado_em: new Date().toISOString() });
}
const selectEquipe = (d, id, valor) => `<select id="${id}"><option value="">Sem responsável por enquanto</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === valor ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`;

async function janelaResponsaveis(ctx, d, base, aoSalvar) {
  const mapa = await lerResponsaveis();
  const sistemas = [...new Set(base.map(sistemaDe))].filter((s) => s !== SEM_SISTEMA).sort();
  if (!sistemas.length) { avisar('Nenhuma cooperativa com sistema ainda.', true); return; }
  const nome = (id) => (d.equipe.find((p) => p.id === id) || {}).nome;
  const linhaS = (s, i) => {
    const l = base.filter((o) => sistemaDe(o) === s && o.etapa === 'prospectar');
    const atuais = [...new Set(l.map((o) => o.responsavel_id || ''))];
    const atual = atuais.length === 1 ? atuais[0] : (mapa[s] || '');
    const resumo = atuais.length > 1 ? 'responsáveis misturados' : atuais[0] ? `hoje com ${esc(primeiroNome(nome(atuais[0])))}` : 'hoje sem responsável';
    return `<div class="grade g2" style="gap:10px;align-items:center"><div><b>${esc(s)}</b><div class="peq apagado">${l.length} em A prospectar · ${resumo}</div></div>${selectEquipe(d, `r-${i}`, atual)}</div>`;
  };
  const j = janela('Responsáveis por sistema', `<div class="grade" style="gap:12px">
    <p class="peq apagado">A responsável cuida das cooperativas do sistema que ainda estão em <b>A prospectar</b>. As que já estão em conversa continuam com quem está.</p>
    ${sistemas.map(linhaS).join('')}
    <div class="linha"><button class="btn pri" type="button" id="r-ok">Salvar</button><button class="btn" type="button" data-fechar>Desistir</button></div></div>`, { largura: 620 });
  j.corpo.querySelector('#r-ok').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    const novo = { ...mapa };
    try {
      for (const [i, s] of sistemas.entries()) {
        const valor = j.corpo.querySelector(`#r-${i}`).value || null;
        const l = base.filter((o) => sistemaDe(o) === s && o.etapa === 'prospectar');
        if (l.some((o) => (o.responsavel_id || null) !== valor)) {
          const { error } = await sb.rpc('definir_responsavel_sistema', { p_sistema: s, p_responsavel: valor });
          if (error) throw error;
        }
        novo[s] = valor;
      }
      await gravarResponsaveis(novo);
      avisar('Responsáveis salvos.'); j.fechar(); if (aoSalvar) aoSalvar();
    } catch (err) { avisar(explicarErro(err), true); ev.target.disabled = false; }
  });
}

// ---------- importar lista (.xlsx) ----------
// Colunas aceitas (a primeira linha com "Empresa" é o cabeçalho). Mesmo modelo das planilhas "importar no RD" por sistema.
const COLUNAS = {
  nome: ['empresa', 'nome da empresa', 'cooperativa', 'nome instituicao'], titulo: ['nome da negociacao'], cnpj: ['cnpj'],
  telefone: ['telefone da empresa', 'telefone'], email: ['e-mail da empresa', 'email da empresa', 'e-mail', 'email'], site: ['site da empresa', 'site', 'sitio na internet'],
  cidade: ['cidade', 'municipio'], uf: ['uf', 'estado'], sistema: ['sistema'], central: ['central', 'filiacao'], porte: ['porte'],
  observacoes: ['anotacoes', 'observacoes'], fonte: ['fonte'],
};
const limpa = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const paraRegex = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const formataCnpj = (v) => { const n = String(v || '').replace(/\D/g, ''); return n.length === 14 ? `${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-${n.slice(12)}` : limpa(v); };

export function lerLista(XLSX, wb, nomeArquivo) {
  const itens = [];
  for (const aba of wb.SheetNames) {
    const linhas = XLSX.utils.sheet_to_json(wb.Sheets[aba], { header: 1, raw: false, defval: '' });
    const h = linhas.findIndex((l) => l.some((c) => COLUNAS.nome.includes(norm(limpa(c)))));
    if (h < 0) continue;
    const cab = linhas[h].map((c) => norm(limpa(c)));
    const col = Object.fromEntries(Object.entries(COLUNAS).map(([k, nomes]) => [k, cab.findIndex((c) => nomes.includes(c))]));
    for (const l of linhas.slice(h + 1)) {
      const v = (k) => (col[k] >= 0 ? limpa(l[col[k]]) : '');
      const nome = v('nome'); if (!nome) continue;
      const obs = v('observacoes');
      const central = v('central');
      const titulo = v('titulo').replace(new RegExp(`\\s*-\\s*${paraRegex(nome)}$`), '');
      itens.push({
        nome, cnpj: formataCnpj(v('cnpj')) || null, telefone: v('telefone') || null, email: v('email').toLowerCase() || null, site: v('site') || null,
        cidade: v('cidade') || null, uf: v('uf').toUpperCase().slice(0, 2) || null, sistema: v('sistema') || null,
        central: central && !/própria central|propria central/i.test(central) ? central : null, porte: v('porte') || null,
        observacoes: obs || null, razao_social: (obs.match(/Raz[aã]o social:\s*(.+?)\.?\s*$/i) || [])[1] || null,
        titulo: titulo && titulo !== nome ? titulo : 'Treinamento', fonte: v('fonte') || nomeArquivo,
      });
    }
  }
  return itens;
}

// Nomes parecidos entre a lista e as empresas já cadastradas (para não criar a mesma empresa duas vezes).
const PALAVRAS_VAZIAS = new Set(['cooperativa', 'cooperativas', 'coop', 'de', 'do', 'da', 'dos', 'das', 'e', 'credito', 'ltda', 'economia', 'mutuo', 'livre', 'admissao',
  'investimento', 'investimentos', 'poupanca', 'servicos', 'financeiros', 'sa', 'em', 'no', 'na']);
export const MARCAS = new Set(['sicoob', 'sicredi', 'cresol', 'unicred', 'ailos', 'credisis', 'uniprime', 'central']);
// sigla de estado no nome não diferencia ("Sicredi Nossa Terra PR/SP" = "Sicredi Nossa Terra")
const UFS = new Set('ac al am ap ba ce df es go ma mg ms mt pa pb pe pi pr rj rn ro rr rs sc se sp to'.split(' '));
export const palavras = (t) => norm(t).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((p) => p && !PALAVRAS_VAZIAS.has(p) && !UFS.has(p));
const chave = (t) => [...palavras(t)].sort().join(' ');
export function comparar(a, b) {
  const pa = palavras(a), pb = palavras(b);
  if (!pa.length || !pb.length) return null;
  if (chave(a) === chave(b)) return 'igual';
  const marcaA = pa.filter((p) => MARCAS.has(p) && p !== 'central'), marcaB = pb.filter((p) => MARCAS.has(p) && p !== 'central');
  if (marcaA.length && marcaB.length && !marcaA.some((m) => marcaB.includes(m))) return null;   // Sicoob x Sicredi: nunca
  const da = pa.filter((p) => !MARCAS.has(p)), db = pb.filter((p) => !MARCAS.has(p));
  if (!da.length || !db.length) return null;
  const [menor, maior] = da.length <= db.length ? [da, db] : [db, da];
  if (menor.length === 1 && menor[0].length < 4) return null;
  const casa = (p) => maior.some((q) => q === p || (p.length >= 4 && q.startsWith(p)) || (q.length >= 4 && p.startsWith(q)));
  return menor.every(casa) ? 'parecida' : null;
}
export function conferirCadastradas(itens, empresas) {
  const usadas = new Set(), pares = [];
  // empresa com CNPJ já foi conferida numa importação anterior; empresa que não é cooperativa não entra na comparação
  const candidatas = empresas.filter((e) => !e.cnpj && e.tipo !== 'empresa');
  const exato = (a, b) => norm(a).replace(/\s+/g, ' ').trim() === norm(b).replace(/\s+/g, ' ').trim();
  for (const nivel of ['exato', 'igual', 'parecida']) {
    for (const [i, it] of itens.entries()) {
      if (it.repetida || pares.some((p) => p.i === i)) continue;
      const e = nivel === 'exato' ? candidatas.find((x) => !usadas.has(x.id) && exato(x.nome, it.nome))
        : candidatas.find((x) => !usadas.has(x.id) && (comparar(x.nome, it.nome) === nivel || (it.razao_social && comparar(x.nome, it.razao_social) === nivel)));
      if (e && nivel === 'exato') { usadas.add(e.id); pares.push({ i, empresa: e, nivel: 'igual' }); continue; }
      // nome que se repete na lista só com a sigla do estado diferente (ex.: Sicredi Integração PR/SC e RS/MG): a pessoa confere pela cidade
      const unico = norm(e && e.nome) === norm(it.nome) || itens.filter((x) => chave(x.nome) === chave(it.nome)).length === 1;
      if (e) { usadas.add(e.id); pares.push({ i, empresa: e, nivel: nivel === 'igual' && !unico ? 'parecida' : nivel }); }
    }
  }
  return pares;
}

async function janelaImportar(ctx, d, aoTerminar) {
  let importou = false;   // ao fechar depois de importar, a aba recarrega para mostrar o que entrou
  const j = janela('Importar lista de prospecção', `<div class="grade" style="gap:14px" id="imp">
    <div class="campo"><label for="imp-arq">Planilha (.xlsx)</label><input type="file" id="imp-arq" accept=".xlsx,.xls" multiple>
      <small>Pode escolher vários arquivos de uma vez. Precisa ter a coluna <b>Empresa</b>; as outras (CNPJ, telefone, e-mail, site, cidade, UF, sistema, central, porte, anotações) entram se existirem.</small></div>
    <div id="imp-passos"></div></div>`, { largura: 760, aoFechar: () => { if (importou && aoTerminar) aoTerminar(); } });
  const passos = j.corpo.querySelector('#imp-passos');
  j.corpo.querySelector('#imp-arq').addEventListener('change', async (ev) => {
    const arquivos = [...ev.target.files]; if (!arquivos.length) return;
    passos.innerHTML = '<p class="apagado">Lendo a planilha…</p>';
    let itens = [];
    try {
      const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
      for (const a of arquivos) itens.push(...lerLista(XLSX, XLSX.read(await a.arrayBuffer(), { type: 'array' }), a.name.replace(/\.xlsx?$/i, '')));
    } catch (err) { passos.innerHTML = `<div class="aviso erro">Não consegui ler a planilha: ${esc(err.message || err)}</div>`; return; }
    // a mesma cooperativa duas vezes na planilha: fica uma
    const vistos = new Set();
    itens = itens.filter((it) => { const k = it.cnpj ? it.cnpj.replace(/\D/g, '') : norm(it.nome); if (vistos.has(k)) return false; vistos.add(k); return true; });
    if (!itens.length) { passos.innerHTML = '<div class="aviso erro">Não achei nenhuma linha com a coluna <b>Empresa</b> preenchida.</div>'; return; }
    const cnpjs = new Set(d.empresas.map((e) => e.cnpj).filter(Boolean));
    for (const it of itens) it.repetida = !!(it.cnpj && cnpjs.has(it.cnpj));
    const novos = itens.filter((it) => !it.repetida);
    const pares = conferirCadastradas(novos, d.empresas);
    const sistemas = [...new Set(novos.map((it) => it.sistema || SEM_SISTEMA))].sort((a, b) => novos.filter((x) => (x.sistema || SEM_SISTEMA) === b).length - novos.filter((x) => (x.sistema || SEM_SISTEMA) === a).length);
    const mapa = await lerResponsaveis();
    const repetidas = itens.length - novos.length;
    passos.innerHTML = `
      <div class="aviso ok"><b>${itens.length}</b> na planilha${repetidas ? ` · <b>${repetidas}</b> já foram importadas antes (vou pular)` : ''} · ${sistemas.map((s) => `${esc(s)} ${novos.filter((x) => (x.sistema || SEM_SISTEMA) === s).length}`).join(' · ')}</div>
      ${novos.length ? `<div class="cartao" style="padding:12px"><h3>1. Já estão cadastradas na plataforma?</h3>
        ${pares.length ? `<p class="peq apagado mt">Achei estes nomes iguais ou parecidos com empresas que vocês já têm. <b>Marcado = é a mesma</b>: a plataforma completa os dados dela (CNPJ, telefone, sistema) em vez de criar outra, e cliente não entra em "A prospectar".</p>
          <div class="grade mt" style="gap:8px">${pares.map((p, k) => `<label class="check" style="align-items:flex-start"><input type="checkbox" data-par="${k}"${p.nivel === 'igual' ? ' checked' : ''}>
            <span><b>${esc(p.empresa.nome)}</b> <span class="peq apagado">(na plataforma)</span> ${seloSituacao(situacaoDe(p.empresa, d))} = <b>${esc(novos[p.i].nome)}</b> <span class="peq apagado">(da lista · ${esc([novos[p.i].cidade, novos[p.i].uf].filter(Boolean).join('/'))})</span>
            ${p.nivel === 'parecida' ? ' <span class="selo alerta">nome parecido: confira</span>' : ''}</span></label>`).join('')}</div>`
          : '<p class="peq apagado mt">Nenhum nome da lista bate com as empresas que já estão na plataforma: todas entram como novas.</p>'}</div>
      <div class="cartao" style="padding:12px"><h3>2. Quem cuida de cada sistema?</h3>
        <p class="peq apagado mt">A responsável recebe as cooperativas do sistema em "A prospectar". Dá para trocar depois em <b>Responsáveis por sistema</b>.</p>
        <div class="grade mt" style="gap:8px">${sistemas.map((s, k) => `<div class="grade g2" style="gap:10px;align-items:center"><b>${esc(s)} <span class="peq apagado">(${novos.filter((x) => (x.sistema || SEM_SISTEMA) === s).length})</span></b>${selectEquipe(d, `imp-r-${k}`, mapa[s] || '')}</div>`).join('')}</div></div>
      <div class="linha"><button class="btn pri" type="button" id="imp-ok">Importar ${novos.length} ${novos.length === 1 ? 'empresa' : 'empresas'}</button><button class="btn" type="button" data-fechar>Desistir</button></div>
      <div id="imp-prog"></div>` : '<p>Nada novo para importar.</p>'}`;
    passos.querySelector('#imp-ok')?.addEventListener('click', async (ev) => {
      const btn = ev.target; btn.disabled = true;
      const prog = passos.querySelector('#imp-prog');
      const ligar = new Map(pares.filter((p, k) => passos.querySelector(`[data-par="${k}"]`).checked).map((p) => [p.i, p.empresa.id]));
      const resp = Object.fromEntries(sistemas.map((s, k) => [s, passos.querySelector(`#imp-r-${k}`).value || null]));
      const fonte = novos[0].fonte;
      const enviar = novos.map((it, i) => ({ ...it, empresa_id: ligar.get(i) || '', responsavel_id: resp[it.sistema || SEM_SISTEMA] || '', repetida: undefined, fonte: undefined }));
      const total = { novas: 0, ligadas: 0, repetidas: 0, no_funil: 0 };
      try {
        for (let k = 0; k < enviar.length; k += 100) {
          prog.innerHTML = `<p class="apagado">Importando… ${k} de ${enviar.length}</p>`;
          const { data, error } = await sb.rpc('importar_prospeccao', { itens: enviar.slice(k, k + 100), fonte });
          if (error) throw error;
          importou = true;
          for (const c of Object.keys(total)) total[c] += Number((data || {})[c] || 0);
        }
        const mapaNovo = { ...mapa }; for (const s of sistemas) if (s !== SEM_SISTEMA) mapaNovo[s] = resp[s];
        await gravarResponsaveis(mapaNovo);
        passos.innerHTML = `<div class="aviso ok"><b>Pronto!</b> ${total.novas} novas em <b>A prospectar</b>${total.ligadas ? ` · ${total.ligadas} já estavam cadastradas (dados completados${total.ligadas > total.no_funil - total.novas ? '; clientes ficam fora de A prospectar' : ''})` : ''}${total.repetidas + repetidas ? ` · ${total.repetidas + repetidas} já tinham sido importadas` : ''}.</div>
          <div class="linha mt"><button class="btn pri" type="button" data-fechar>Ver a Prospecção</button></div>`;
      } catch (err) {
        const msg = faltaScript(err) ? 'Falta rodar o script 23-prospeccao.sql no Supabase.' : explicarErro(err);
        prog.innerHTML = `<div class="aviso erro">Parou no meio: ${esc(msg)} As que já entraram ficam; pode importar o mesmo arquivo de novo que elas são puladas.</div>`;
        btn.disabled = false;
      }
    });
  });
}
