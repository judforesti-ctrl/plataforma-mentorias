// Minerador de mentores (administração; aba de Mentores, #/mentores/minerador). Pedido da Juliana, 17/12/2026: achar
// profissionais muito bons (que não buscam fama) para mentorar e dar aulas, e "minerar" por cidade, especialidade,
// universidade, estado e gênero. Tabela `mentores_candidatos` (script 95, só administração pela RLS).
// Regras da mineração (playbook): só dado profissional público; gênero só se a pessoa declarou ou é público (senão vazio);
// quem pede para sair fica "Não contatar"; perfil ideal = excelência ≥ 8 (de 14) e fama ≤ 3 (de 10).
// "Buscar na web" (script 96): a janela cria a linha em mentores_buscas e chama /api/minerar-mentores (segundo plano);
// a tela acompanha a busca e mostra os achados dela com o filtro "achados" (busca_id).
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela, api } from './agenda-dados.js';
import { abasMentores, ligarAbas } from './mentores.js';

export const SITUACOES = [
  ['a_verificar', 'A verificar'], ['a_contatar', 'A contatar'], ['contatado', 'Contatado'], ['interessado', 'Interessado'],
  ['aula_piloto', 'Aula-piloto'], ['aprovado', 'Aprovado'], ['cadastrado', 'Cadastrado como mentor'], ['recusou', 'Não quis'],
  ['nao_contatar', 'Pediu para não ser contatado'],
];
const NOME_SIT = Object.fromEntries(SITUACOES);
const SELO_SIT = { aprovado: 'ok', cadastrado: 'ok', interessado: 'escuro', aula_piloto: 'escuro', recusou: 'neutro', nao_contatar: 'erro' };
const GENEROS = [['feminino', 'Feminino'], ['masculino', 'Masculino'], ['outro', 'Outro']];
const NOME_GEN = Object.fromEntries(GENEROS);
const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ');
const CHAVE_FILTROS = 'mentorei.minerador';
const CUSTO_MEDIO = 'de US$ 1 a US$ 3'; // por busca (pesquisas + leitura da IA), cobrado na conta do Claude
const VAZIO = '__vazio';

const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
export const chaveDe = (nome, org) => semAcento(`${nome}|${org || ''}`);
export const perfilIdeal = (c) => c.nota_excelencia != null && c.nota_fama != null && c.nota_excelencia >= 8 && c.nota_fama <= 3;
const linkLinkedin = (c) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent([c.nome, c.organizacao].filter(Boolean).join(' '))}`;
const url = (u) => (/^https?:\/\//i.test(String(u || '')) ? u : '');
const lugar = (c) => [c.cidade, c.uf].filter(Boolean).join('/');

// quantos candidatos há (para o número na aba); 0 se a tabela ainda não existe
export async function contarCandidatos() {
  const { count, error } = await sb.from('mentores_candidatos').select('id', { count: 'exact', head: true });
  return error ? 0 : count || 0;
}

function lerFiltros() {
  const base = { busca: '', area: '', cidade: '', uf: '', universidade: '', genero: '', status: '', ideal: false, achados: '' };
  try { return { ...base, ...JSON.parse(localStorage.getItem(CHAVE_FILTROS) || '{}') }; } catch (_) { return base; }
}
const ABERTOS = new Set();

export async function render(ctx, el) {
  const [rc, rp, rb] = await Promise.all([
    sb.from('mentores_candidatos').select('*').order('nome'),
    sb.from('perfis').select('id, nome').eq('papel', 'admin').eq('ativo', true).order('nome'),
    sb.from('mentores_buscas').select('*').order('criado_em', { ascending: false }).limit(8),
  ]);
  const buscas = rb.error ? null : rb.data || []; // null = falta o script 96
  const cab = (n) => `<div class="cab"><div><h1>Mentores</h1>
      <p class="sub">Minerador: profissionais muito bons, achados em fontes públicas, para mentorar e dar aulas na Mentorei.</p></div>
      <div class="acoes"><button class="btn" id="importar" type="button">Importar planilha</button><button class="btn" id="baixar" type="button">Baixar (Excel)</button>
      <button class="btn" id="novo" type="button">+ Novo candidato</button><button class="btn escuro" id="buscar-web" type="button">🔎 Buscar na web</button></div></div>${abasMentores('minerador', n)}`;
  if (rc.error) {
    const falta = /mentores_candidatos|does not exist|schema cache/i.test(rc.error.message || '');
    el.innerHTML = `${cab(0)}<div class="aviso">${falta ? 'O minerador ainda não está ligado no banco: falta rodar o script 95 (supabase/95-minerador-de-mentores.sql).' : esc(explicarErro(rc.error))}</div>`;
    ligarAbas(el);
    return;
  }
  const todos = rc.data || [];
  const admins = rp.data || [];
  const nomeAdmin = Object.fromEntries(admins.map((p) => [p.id, p.nome]));
  const f = lerFiltros();

  const valores = (campo) => [...new Set(todos.map((c) => (c[campo] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const opcoes = (lista, atual, vazio = 'Todas') => `<option value="">${vazio}</option>${lista.map(([v, t]) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(t)}</option>`).join('')}`;
  const par = (l) => l.map((v) => [v, v]);
  const cidades = () => todos.filter((c) => c.cidade && (!f.uf || c.uf === f.uf)).map((c) => [`${c.cidade}/${c.uf || ''}`, lugar(c)])
    .filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));

  el.innerHTML = `${cab(todos.length)}
    <div class="cartao" style="margin-bottom:14px">
      <div class="mn-filtros">
        <label style="grid-column:1/-1">Procurar (nome, especialidade, instituição, prêmio…)
          <input type="text" id="f-busca" value="${esc(f.busca)}" placeholder="Ex.: lean, robótica, UFSM, liderança…"></label>
        <label>Especialidade (área)<select id="f-area">${opcoes(par(valores('area')), f.area)}</select></label>
        <label>Estado<select id="f-uf" data-busca="nao">${opcoes([...UFS.filter((u) => todos.some((c) => c.uf === u)).map((u) => [u, u]), [VAZIO, 'Sem estado informado']], f.uf, 'Todos')}</select></label>
        <label>Cidade<select id="f-cidade">${opcoes([...cidades(), [VAZIO, 'Sem cidade informada']], f.cidade)}</select></label>
        <label>Universidade<select id="f-universidade">${opcoes([['__com', 'Qualquer universidade'], ...par(valores('universidade')), [VAZIO, 'Sem universidade informada']], f.universidade)}</select></label>
        <label>Gênero<select id="f-genero" data-busca="nao">${opcoes([...GENEROS, [VAZIO, 'Não informado']], f.genero, 'Todos')}</select></label>
        <label>Situação<select id="f-status">${opcoes(SITUACOES, f.status)}</select></label>
      </div>
      <div class="linha" style="gap:10px">
        <label class="linha peq" style="gap:6px"><input type="checkbox" id="f-ideal"${f.ideal ? ' checked' : ''}> Só o perfil ideal (excelência 8+ e fama até 3)</label>
        <span style="flex:1"></span><button class="btn peq" type="button" id="limpar">Limpar filtros</button>
      </div>
      <p class="peq apagado mt">Gênero só aparece quando a própria pessoa declarou ou é público (ex.: prêmio só para mulheres). Os outros ficam como "não informado".</p>
    </div>
    <div id="buscas"></div>
    <div class="aviso" id="so-achados" hidden></div>
    <div class="linha" style="margin-bottom:10px;gap:8px"><span class="peq apagado" id="contagem" style="flex:1"></span>
      <button class="btn peq" type="button" id="abrir-todos">Abrir todos</button><button class="btn peq" type="button" id="fechar-todos">Fechar todos</button></div>
    <div class="chips" id="resumo-uf" style="margin-bottom:10px"></div>
    <div class="lista" id="lista"></div>`;
  ligarAbas(el);

  const $ = (s) => el.querySelector(s);
  const casa = (valor, filtro) => (!filtro ? true : filtro === VAZIO ? !valor : valor === filtro);
  const filtrados = () => {
    const palavras = semAcento(f.busca).split(/\s+/).filter(Boolean);
    return todos.filter((c) => {
      const texto = semAcento([c.nome, c.area, c.especialidade, c.organizacao, c.universidade, c.sinal_excelencia, c.canal, c.cidade, c.observacoes].join(' '));
      return palavras.every((w) => texto.includes(w))
        && casa(c.area, f.area) && casa(c.uf, f.uf) && casa(c.genero, f.genero) && casa(c.status, f.status)
        && (!f.cidade || (f.cidade === VAZIO ? !c.cidade : `${c.cidade}/${c.uf || ''}` === f.cidade))
        && (!f.universidade || (f.universidade === '__com' ? !!c.universidade : casa(c.universidade, f.universidade)))
        && (!f.ideal || perfilIdeal(c)) && (!f.achados || c.busca_id === f.achados);
    });
  };

  const linha = (rot, v) => (v ? `<div><dt>${rot}</dt><dd>${v}</dd></div>` : '');
  const cartao = (c) => {
    const notas = c.nota_excelencia != null || c.nota_fama != null
      ? `Excelência ${c.nota_excelencia ?? '—'}/14 · fama ${c.nota_fama ?? '—'}/10` : '';
    return `<details class="cartao mt-perfil" data-cand="${c.id}"${ABERTOS.has(c.id) ? ' open' : ''}>
      <summary class="linha" style="align-items:flex-start;gap:14px">
        <div style="flex:1;min-width:200px">
          <h3>${esc(c.nome)}</h3>
          <p class="peq apagado" style="margin-top:2px">${esc([c.especialidade || c.area, c.organizacao].filter(Boolean).join(' · '))}</p>
          <div class="linha mt" style="gap:6px">
            <span class="selo ${SELO_SIT[c.status] || ''}">${esc(NOME_SIT[c.status] || c.status)}</span>
            ${c.area ? `<span class="selo neutro">${esc(c.area)}</span>` : ''}
            ${lugar(c) ? `<span class="selo neutro">📍 ${esc(lugar(c))}</span>` : ''}
            ${c.universidade ? `<span class="selo neutro">🎓 ${esc(c.universidade)}</span>` : ''}
            ${c.genero ? `<span class="selo neutro">${esc(NOME_GEN[c.genero])}</span>` : ''}
            ${perfilIdeal(c) ? '<span class="selo ok">Perfil ideal</span>' : ''}
            ${c.busca_id ? '<span class="selo neutro">🔎 Achado na web</span>' : ''}
          </div>
        </div>
        <span class="mt-seta" aria-hidden="true"></span>
      </summary>
      <dl class="mn-dados mt">
        ${linha('Por que é bom (sinal de excelência)', esc(c.sinal_excelencia))}
        ${linha('Onde achamos', [esc(c.canal), url(c.fonte_link) ? `<a href="${esc(c.fonte_link)}" target="_blank" rel="noopener">abrir a fonte</a>` : ''].filter(Boolean).join(' · '))}
        ${linha('E-mail profissional', c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '')}
        ${linha('Telefone comercial', esc(c.telefone))}
        ${linha('Site', url(c.site) ? `<a href="${esc(c.site)}" target="_blank" rel="noopener">${esc(c.site)}</a>` : esc(c.site))}
        ${linha('Lattes', url(c.lattes) ? `<a href="${esc(c.lattes)}" target="_blank" rel="noopener">abrir o Lattes</a>` : '')}
        ${linha('LinkedIn', url(c.linkedin) ? `<a href="${esc(c.linkedin)}" target="_blank" rel="noopener">abrir o perfil</a>`
          : `<a href="${esc(linkLinkedin(c))}" target="_blank" rel="noopener">procurar no LinkedIn</a> <span class="apagado">(abre com o seu login)</span>`)}
        ${linha('Fonte do contato', esc(c.fonte_contato))}
        ${linha('Notas', esc(notas))}
        ${linha('Gênero', c.genero ? `${esc(NOME_GEN[c.genero])}${c.genero_fonte ? ` <span class="apagado">(${esc(c.genero_fonte)})</span>` : ''}` : '')}
        ${linha('Contato feito em', c.contato_em ? dataBR(`${c.contato_em}T12:00:00`) : '')}
        ${linha('Quem cuida', esc(nomeAdmin[c.responsavel_id]))}
        ${linha('Valor/hora proposto', c.valor_hora != null ? `R$ ${Number(c.valor_hora).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '')}
        ${linha('Nota da aula-piloto', c.nota_piloto ? `${c.nota_piloto} de 5` : '')}
        ${linha('Indicado por', esc(c.indicado_por))}
        ${linha('Observações', esc(c.observacoes))}
      </dl>
      <div class="linha mt" style="gap:8px">
        <label class="linha peq" style="gap:6px">Situação <select data-status="${c.id}" data-busca="nao" style="width:auto">${SITUACOES.map(([v, t]) => `<option value="${v}"${v === c.status ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <span style="flex:1"></span>
        <button class="btn peq" type="button" data-editar="${c.id}">Editar dados</button>
        <button class="btn peq" type="button" data-apagar="${c.id}">Apagar</button>
      </div>
    </details>`;
  };

  const desenhar = () => {
    localStorage.setItem(CHAVE_FILTROS, JSON.stringify(f));
    const lista = filtrados();
    const bAchados = f.achados && (buscas || []).find((x) => x.id === f.achados);
    $('#so-achados').hidden = !f.achados;
    if (f.achados) $('#so-achados').innerHTML = `Mostrando só os achados da busca ${bAchados ? `"${esc(tituloBusca(bAchados.pedido))}"` : 'escolhida'}.
      <button class="btn peq" type="button" id="ver-todos">Ver todos os candidatos</button>`;
    $('#contagem').textContent = `${lista.length} de ${todos.length} candidato${todos.length === 1 ? '' : 's'} · clique no nome para abrir ou fechar`;
    const porUf = {};
    lista.forEach((c) => { const k = c.uf || '—'; porUf[k] = (porUf[k] || 0) + 1; });
    $('#resumo-uf').innerHTML = Object.keys(porUf).length > 1 ? `<span class="peq apagado" style="margin-right:4px">Por estado:</span>${Object.entries(porUf)
      .sort((a, b) => b[1] - a[1]).map(([uf, n]) => `<button type="button" class="chip" data-uf="${uf === '—' ? VAZIO : uf}">${uf === '—' ? 'Sem estado' : uf} ${n}</button>`).join('')}` : '';
    $('#lista').innerHTML = lista.length ? lista.map(cartao).join('')
      : `<div class="vazio">${todos.length ? 'Nenhum candidato com esses filtros.' : 'Ainda não há candidatos. Use "+ Novo candidato" ou "Importar planilha".'}</div>`;
  };

  const ids = { '#f-busca': 'busca', '#f-area': 'area', '#f-uf': 'uf', '#f-cidade': 'cidade', '#f-universidade': 'universidade', '#f-genero': 'genero', '#f-status': 'status' };
  Object.entries(ids).forEach(([sel, k]) => $(sel).addEventListener('input', () => {
    f[k] = $(sel).value;
    if (k === 'uf') { // a lista de cidades acompanha o estado
      f.cidade = '';
      $('#f-cidade').innerHTML = opcoes([...cidades(), [VAZIO, 'Sem cidade informada']], '');
      $('#f-cidade').dispatchEvent(new Event('change'));
    }
    desenhar();
  }));
  $('#f-ideal').addEventListener('change', () => { f.ideal = $('#f-ideal').checked; desenhar(); });
  $('#so-achados').addEventListener('click', (ev) => { if (ev.target.closest('#ver-todos')) { f.achados = ''; desenhar(); } });
  $('#buscas').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-achados]'); if (!b) return;
    f.achados = b.dataset.achados; desenhar(); $('#contagem').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#buscar-web').addEventListener('click', () => {
    if (buscas === null) { avisar('Falta rodar o script 96 no Supabase para ligar a busca na web.', true); return; }
    janelaBusca(f, todos, () => render(ctx, el));
  });
  $('#limpar').addEventListener('click', () => { localStorage.removeItem(CHAVE_FILTROS); ctx.irPara ? ctx.irPara('#/mentores/minerador') : render(ctx, el); });
  $('#resumo-uf').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-uf]'); if (!b) return;
    $('#f-uf').value = b.dataset.uf; $('#f-uf').dispatchEvent(new Event('input')); $('#f-uf').dispatchEvent(new Event('change'));
  });
  $('#lista').addEventListener('toggle', (ev) => {
    const d = ev.target.closest && ev.target.closest('details[data-cand]'); if (!d) return;
    if (d.open) ABERTOS.add(d.dataset.cand); else ABERTOS.delete(d.dataset.cand);
  }, true);
  const abrirTodos = (abrir) => el.querySelectorAll('#lista details[data-cand]').forEach((d) => { d.open = abrir; });
  $('#abrir-todos').addEventListener('click', () => abrirTodos(true));
  $('#fechar-todos').addEventListener('click', () => abrirTodos(false));

  const recarregar = () => render(ctx, el);
  $('#lista').addEventListener('change', async (ev) => {
    const s = ev.target.closest('[data-status]'); if (!s) return;
    const c = todos.find((x) => x.id === s.dataset.status);
    const mud = { status: s.value };
    if (s.value === 'contatado' && !c.contato_em) mud.contato_em = hojeISO();
    const { error } = await sb.from('mentores_candidatos').update(mud).eq('id', c.id);
    if (error) { avisar(explicarErro(error), true); s.value = c.status; return; }
    Object.assign(c, mud); avisar(`${c.nome.split(' ')[0]}: ${NOME_SIT[s.value]}.`); desenhar();
  });
  $('#lista').addEventListener('click', async (ev) => {
    const ed = ev.target.closest('[data-editar]');
    if (ed) { formulario(todos.find((x) => x.id === ed.dataset.editar), admins, recarregar); return; }
    const ap = ev.target.closest('[data-apagar]');
    if (ap) {
      const c = todos.find((x) => x.id === ap.dataset.apagar);
      if (!window.confirm(`Apagar ${c.nome} do minerador? Não dá para desfazer. (Se a pessoa só pediu para não ser contatada, prefira a situação "Pediu para não ser contatado".)`)) return;
      const { error } = await sb.from('mentores_candidatos').delete().eq('id', c.id);
      if (error) { avisar(explicarErro(error), true); return; }
      avisar(`${c.nome} saiu do minerador.`); recarregar();
    }
  });
  $('#novo').addEventListener('click', () => formulario(null, admins, recarregar));
  $('#importar').addEventListener('click', () => importar(todos, recarregar));
  $('#baixar').addEventListener('click', () => baixar(filtrados(), nomeAdmin));
  desenhar();
  acompanharBuscas(el, buscas, () => render(ctx, el));
}

// ---------- buscar na web (script 96) ----------
const NOME_BUSCA = { processando: 'Pesquisando…', pronto: 'Pronta', erro: 'Não deu certo' };
export function tituloBusca(p = {}) {
  const lugarB = p.cidade ? `${p.cidade}${p.uf ? `/${p.uf}` : ''}` : p.uf || 'Brasil';
  return [p.especialidade || p.area || 'Mentores', lugarB, p.universidade, p.genero === 'feminino' ? 'mulheres' : p.genero === 'masculino' ? 'homens' : '']
    .filter(Boolean).join(' · ');
}
const custoTexto = (c) => (c && c.usd != null ? `custou cerca de US$ ${Number(c.usd).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${c.pesquisas ? ` (${c.pesquisas} pesquisas)` : ''}` : '');
const emAndamento = (b) => b.status === 'processando' && Date.now() - new Date(b.criado_em).getTime() < 20 * 60 * 1000;

function desenharBuscas(buscas) {
  if (!buscas || !buscas.length) return '';
  return `<div class="cartao" style="margin-bottom:14px"><h3>Buscas na web</h3>
    <div class="lista mt" style="gap:8px">${buscas.slice(0, 5).map((b) => {
      const r = b.resultado || {};
      const quando = new Date(b.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const andando = emAndamento(b);
      const sit = andando ? '<span class="selo escuro">⏳ Pesquisando… (de 3 a 10 minutos)</span>'
        : b.status === 'processando' ? '<span class="selo erro">Parou no meio</span>'
        : `<span class="selo ${b.status === 'pronto' ? 'ok' : 'erro'}">${NOME_BUSCA[b.status]}</span>`;
      const detalhe = b.status === 'pronto'
        ? `${r.novos ? `<b>${r.novos} ${r.novos === 1 ? 'pessoa nova entrou' : 'pessoas novas entraram'}</b> na lista` : 'Nenhuma pessoa nova'}${r.repetidos ? ` · ${r.repetidos} já estava${r.repetidos === 1 ? '' : 'm'} no minerador` : ''}${custoTexto(r.custo) ? ` · ${custoTexto(r.custo)}` : ''}`
        : b.status === 'erro' ? `${esc(b.erro || '')}${custoTexto(r.custo) ? ` · ${custoTexto(r.custo)}` : ''}` : '';
      return `<div style="border-top:1px solid var(--linha,#e3e3e3);padding-top:8px">
        <div class="linha" style="gap:8px"><b style="flex:1">${esc(tituloBusca(b.pedido))}</b><span class="peq apagado">${quando}</span>${sit}</div>
        ${detalhe ? `<p class="peq mt">${detalhe}</p>` : ''}
        ${r.resumo ? `<p class="peq apagado" style="margin-top:4px">${esc(r.resumo)}</p>` : ''}
        ${r.novos ? `<button class="btn peq mt" type="button" data-achados="${b.id}">Ver os achados desta busca</button>` : ''}
      </div>`;
    }).join('')}</div></div>`;
}

let timerBuscas = null;
function acompanharBuscas(el, buscas, recarregar) {
  clearTimeout(timerBuscas);
  const caixa = el.querySelector('#buscas');
  if (!caixa || buscas === null) return;
  caixa.innerHTML = desenharBuscas(buscas);
  const abertas = buscas.filter(emAndamento).map((b) => b.id);
  if (!abertas.length) return;
  const olhar = async () => {
    if (!caixa.isConnected) return; // saiu da tela
    const { data } = await sb.from('mentores_buscas').select('id, status').in('id', abertas);
    if ((data || []).some((b) => b.status !== 'processando')) {
      const pronta = (data || []).find((b) => b.status === 'pronto');
      if (pronta) avisar('A busca na web terminou. Os achados já estão na lista.');
      recarregar(); return;
    }
    timerBuscas = setTimeout(olhar, 8000);
  };
  timerBuscas = setTimeout(olhar, 8000);
}

function janelaBusca(f, todos, depois) {
  const areas = [...new Set(todos.map((c) => (c.area || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const ufAtual = f.uf && f.uf !== VAZIO ? f.uf : '';
  const cidadeAtual = f.cidade && f.cidade !== VAZIO ? f.cidade.split('/')[0] : '';
  const rot = 'display:grid;gap:4px;font-size:13px;font-weight:700';
  const j = janela('Buscar mentores na web', `<form id="bw" class="grade" style="grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:10px">
    <p class="peq" style="grid-column:1/-1">A IA pesquisa em fontes públicas (Lattes, universidades, projetos de extensão, prêmios, eventos técnicos,
      fundações e associações), segue as regras do playbook (deixa de fora famosos e influenciadores, dá as notas de excelência e fama,
      só guarda contato profissional público com a fonte) e põe cada pessoa nova na lista como "A verificar". Quem já está no minerador não entra de novo.</p>
    <label style="${rot};grid-column:1/-1">Especialidade ou tema *<input type="text" name="especialidade" required list="bw-areas"
      value="${esc(f.area || '')}" placeholder="Ex.: lean na indústria, liderança de equipes de vendas, educação financeira…"></label>
    <datalist id="bw-areas">${areas.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
    <label style="${rot}">Estado<select name="uf" data-busca="nao"><option value="">Brasil todo</option>${UFS.map((u) => `<option${u === ufAtual ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
    <label style="${rot}">Cidade<input type="text" name="cidade" value="${esc(cidadeAtual)}" placeholder="Opcional"></label>
    <label style="${rot}">Universidade ou instituição<input type="text" name="universidade" value="${f.universidade && !f.universidade.startsWith('__') ? esc(f.universidade) : ''}" placeholder="Opcional (ex.: UFSM, USP)"></label>
    <label style="${rot}">Gênero<select name="genero" data-busca="nao"><option value="">Todos</option><option value="feminino"${f.genero === 'feminino' ? ' selected' : ''}>Só mulheres</option><option value="masculino"${f.genero === 'masculino' ? ' selected' : ''}>Só homens</option></select></label>
    <label style="${rot}">Quantas pessoas<select name="quantos" data-busca="nao"><option value="5">Até 5</option><option value="10" selected>Até 10</option><option value="15">Até 15</option></select></label>
    <label style="${rot};grid-column:1/-1">Algo mais que a IA deve saber<textarea name="extra" rows="2" placeholder="Opcional. Ex.: gente que já trabalhou com cooperativas; que dê aula online."></textarea></label>
    <p class="peq apagado" style="grid-column:1/-1">Gênero: só entra quem tem o gênero público e claro na fonte (ex.: prêmio só para mulheres). A busca leva de 3 a 10 minutos
      e custa em média ${CUSTO_MEDIO}, cobrados na conta do Claude da plataforma (o custo de verdade aparece quando ela terminar). Pode sair desta tela: a busca continua.</p>
    <div class="linha" style="grid-column:1/-1;justify-content:flex-end;gap:8px"><button class="btn" type="button" data-fechar>Cancelar</button>
      <button class="btn pri" type="submit">🔎 Começar a busca</button></div></form>`, { largura: 720 });
  j.corpo.querySelector('#bw').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const pedido = {};
    ['especialidade', 'uf', 'cidade', 'universidade', 'genero', 'extra'].forEach((k) => { const v = String(fd.get(k) || '').trim(); if (v) pedido[k] = v; });
    pedido.quantos = Number(fd.get('quantos')) || 10;
    if (!pedido.especialidade) { avisar('Escreva a especialidade ou o tema.', true); return; }
    const btn = ev.target.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Começando…';
    const ins = await sb.from('mentores_buscas').insert({ pedido }).select('id').single();
    if (ins.error) { btn.disabled = false; btn.textContent = '🔎 Começar a busca'; avisar(explicarErro(ins.error), true); return; }
    const r = await api('/api/minerar-mentores', { busca_id: ins.data.id });
    if (!r.ok && r.mensagem) {
      await sb.from('mentores_buscas').update({ status: 'erro', erro: r.mensagem }).eq('id', ins.data.id);
      btn.disabled = false; btn.textContent = '🔎 Começar a busca'; avisar(r.mensagem, true); return;
    }
    j.fechar();
    avisar('Busca começou. Leva de 3 a 10 minutos; os achados aparecem aqui sozinhos.');
    depois();
  });
}

// ---------- incluir e editar ----------
const CAMPOS = [
  ['nome', 'Nome completo', 'text', true], ['area', 'Especialidade (área)', 'text'], ['especialidade', 'O que faz de diferente', 'text'],
  ['organizacao', 'Instituição ou empresa', 'text'], ['cidade', 'Cidade', 'text'], ['uf', 'Estado', 'uf'],
  ['universidade', 'Universidade (onde atua ou se formou)', 'text'], ['genero', 'Gênero', 'genero'], ['genero_fonte', 'De onde veio o gênero', 'text'],
  ['sinal_excelencia', 'Por que é bom (sinal de excelência)', 'area'], ['canal', 'Onde achamos', 'text'], ['fonte_link', 'Link da fonte', 'url'],
  ['email', 'E-mail profissional público', 'email'], ['telefone', 'Telefone comercial público', 'text'], ['linkedin', 'LinkedIn (link)', 'url'],
  ['lattes', 'Lattes (link)', 'url'], ['site', 'Site profissional', 'url'], ['fonte_contato', 'Onde o contato foi publicado', 'text'],
  ['nota_excelencia', 'Nota de excelência (0 a 14)', 'num14'], ['nota_fama', 'Nota de fama (0 a 10)', 'num10'], ['status', 'Situação', 'status'],
  ['contato_em', 'Contato feito em', 'date'], ['responsavel_id', 'Quem cuida', 'resp'], ['valor_hora', 'Valor/hora proposto (R$)', 'dinheiro'],
  ['nota_piloto', 'Nota da aula-piloto (1 a 5)', 'num5'], ['indicado_por', 'Indicado por', 'text'], ['observacoes', 'Observações', 'area'],
];

function formulario(c, admins, depois) {
  const v = c || { status: 'a_verificar' };
  const campo = ([k, rot, tipo, obrig]) => {
    const val = v[k] == null ? '' : v[k];
    const a = `name="${k}" id="cf-${k}"${obrig ? ' required' : ''}`;
    const input = tipo === 'area' ? `<textarea ${a} rows="2">${esc(val)}</textarea>`
      : tipo === 'uf' ? `<select ${a} data-busca="nao"><option value="">—</option>${UFS.map((u) => `<option${u === val ? ' selected' : ''}>${u}</option>`).join('')}</select>`
      : tipo === 'genero' ? `<select ${a} data-busca="nao"><option value="">Não informado</option>${GENEROS.map(([g, t]) => `<option value="${g}"${g === val ? ' selected' : ''}>${t}</option>`).join('')}</select>`
      : tipo === 'status' ? `<select ${a} data-busca="nao">${SITUACOES.map(([s, t]) => `<option value="${s}"${s === val ? ' selected' : ''}>${t}</option>`).join('')}</select>`
      : tipo === 'resp' ? `<select ${a} data-busca="nao"><option value="">—</option>${admins.map((p) => `<option value="${p.id}"${p.id === val ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`
      : /^num/.test(tipo) ? `<input type="number" ${a} min="${tipo === 'num5' ? 1 : 0}" max="${tipo.slice(3)}" step="1" value="${esc(val)}">`
      : tipo === 'dinheiro' ? `<input type="number" ${a} min="0" step="0.01" value="${esc(val)}">`
      : `<input type="${tipo === 'url' ? 'url' : tipo === 'email' ? 'email' : tipo === 'date' ? 'date' : 'text'}" ${a} value="${esc(val)}">`;
    return `<label style="display:grid;gap:4px;font-size:13px;font-weight:700${tipo === 'area' ? ';grid-column:1/-1' : ''}">${rot}${input}</label>`;
  };
  const j = janela(c ? `Editar · ${c.nome}` : 'Novo candidato', `<form id="cf" class="grade" style="grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px">
    ${CAMPOS.map(campo).join('')}
    <p class="peq apagado" style="grid-column:1/-1">Só dados profissionais públicos. Gênero só se a pessoa declarou ou é público; senão deixe "Não informado".</p>
    <div class="linha" style="grid-column:1/-1;justify-content:flex-end;gap:8px"><button class="btn" type="button" data-fechar>Cancelar</button>
      <button class="btn pri" type="submit">Salvar</button></div></form>`, { largura: 760 });
  j.corpo.querySelector('#cf').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const dados = {};
    CAMPOS.forEach(([k, , tipo]) => {
      let x = String(fd.get(k) ?? '').trim();
      dados[k] = x === '' ? null : /^num/.test(tipo) ? parseInt(x, 10) : tipo === 'dinheiro' ? Number(x) : x;
    });
    if (!dados.nome) { avisar('Escreva o nome.', true); return; }
    dados.status = dados.status || 'a_verificar';
    if (!dados.genero) dados.genero_fonte = null;
    if (!c) dados.chave = chaveDe(dados.nome, dados.organizacao);
    const btn = ev.target.querySelector('[type=submit]'); btn.disabled = true;
    const r = c ? await sb.from('mentores_candidatos').update(dados).eq('id', c.id) : await sb.from('mentores_candidatos').insert(dados);
    if (r.error) {
      btn.disabled = false;
      avisar(/duplicate|chave/i.test(r.error.message || '') ? 'Essa pessoa (mesmo nome e instituição) já está no minerador.' : explicarErro(r.error), true);
      return;
    }
    j.fechar(); avisar(c ? 'Dados salvos.' : `${dados.nome} entrou no minerador.`); depois();
  });
}

// ---------- importar a planilha da mineração (.xlsx/.csv) ----------
const COLUNAS = [ // [campo, pedaços do título da coluna (sem acento)]
  ['nome', ['nome']], ['area', ['area']], ['especialidade', ['especialidade']], ['organizacao', ['instituicao', 'empresa', 'organizacao']],
  ['cidade_uf', ['cidade/uf']], ['cidade', ['cidade']], ['uf', ['uf', 'estado']], ['universidade', ['universidade']], ['genero', ['genero', 'sexo']],
  ['sinal_excelencia', ['sinal de excelencia']], ['canal', ['canal']], ['fonte_link', ['fonte (link)', 'link da fonte']],
  ['linkedin', ['linkedin verificado', 'linkedin']], ['lattes', ['lattes']], ['email', ['e-mail', 'email']], ['telefone', ['telefone']],
  ['site', ['site']], ['fonte_contato', ['fonte do contato']], ['nota_excelencia', ['nota excelencia']], ['nota_fama', ['nota fama']],
  ['status', ['status', 'situacao']], ['valor_hora', ['valor/hora']], ['nota_piloto', ['aula-piloto', 'aula piloto']],
  ['indicado_por', ['indicado por']], ['observacoes', ['observacoes']],
];
export function lerLinhas(linhas) {
  const iCab = linhas.slice(0, 10).findIndex((l) => l.some((x) => semAcento(x) === 'nome'));
  if (iCab < 0) return { erro: 'Não achei a coluna "Nome" nas primeiras linhas da planilha.' };
  const cab = linhas[iCab].map(semAcento);
  const usados = new Set();
  const col = {};
  for (const [k, nomes] of COLUNAS) {
    const i = cab.findIndex((t, j) => !usados.has(j) && t && nomes.some((n) => (n === 'uf' || n === 'nome' ? t === n : t.includes(n)))
      && !(k === 'linkedin' && t.includes('busca')));
    if (i >= 0) { col[k] = i; usados.add(i); }
  }
  const sit = Object.fromEntries(SITUACOES.map(([v, t]) => [semAcento(t), v]));
  const gen = { feminino: 'feminino', f: 'feminino', mulher: 'feminino', masculino: 'masculino', m: 'masculino', homem: 'masculino', outro: 'outro' };
  const num = (x, max) => { const n = parseInt(String(x ?? '').replace(',', '.'), 10); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };
  const out = [];
  for (const l of linhas.slice(iCab + 1)) {
    const g = (k) => (col[k] == null ? '' : String(l[col[k]] ?? '').trim());
    const nome = g('nome'); if (!nome) continue;
    let cidade = g('cidade') || null, uf = (g('uf') || '').toUpperCase() || null;
    const cu = g('cidade_uf');
    if (cu) { const m = cu.match(/^(.*?)\s*[/-]\s*([A-Za-z]{2})$/); if (m) { cidade = m[1] || null; uf = m[2].toUpperCase(); } else if (/^[A-Za-z]{2}$/.test(cu)) uf = cu.toUpperCase(); else cidade = cu; }
    if (uf && !UFS.includes(uf)) uf = null;
    const link = (k) => (/^https?:\/\//i.test(g(k)) ? g(k) : null);
    const vh = Number(String(g('valor_hora')).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.'));
    out.push({
      nome, area: g('area') || null, especialidade: g('especialidade') || null, organizacao: g('organizacao') || null, cidade, uf,
      universidade: g('universidade') || null, genero: gen[semAcento(g('genero'))] || null, sinal_excelencia: g('sinal_excelencia') || null,
      canal: g('canal') || null, fonte_link: link('fonte_link'), linkedin: link('linkedin'), lattes: link('lattes'),
      email: /@/.test(g('email')) ? g('email') : null, telefone: g('telefone') || null, site: g('site') || null,
      fonte_contato: g('fonte_contato') || null, nota_excelencia: num(g('nota_excelencia'), 14), nota_fama: num(g('nota_fama'), 10),
      status: sit[semAcento(g('status'))] || 'a_verificar', valor_hora: g('valor_hora') && Number.isFinite(vh) ? vh : null,
      nota_piloto: num(g('nota_piloto'), 5) || null, indicado_por: g('indicado_por') || null, observacoes: g('observacoes') || null,
      chave: chaveDe(nome, g('organizacao')),
    });
  }
  return { linhas: out };
}

function importar(todos, depois) {
  const j = janela('Importar candidatos da planilha', `<p class="peq">Escolha a planilha da mineração (Excel ou CSV). A plataforma acha as colunas pelo título
    (Nome, Área, Especialidade, Instituição/empresa, Cidade/UF, Universidade, Gênero, Sinal de excelência, Fonte, E-mail, Notas, Status…).
    Quem já está no minerador (mesmo nome e instituição) não é repetido.</p>
    <input type="file" id="arq" accept=".xlsx,.xls,.csv,.ods" class="mt"><div id="previa" class="mt"></div>`, { largura: 640 });
  let prontos = [];
  j.corpo.querySelector('#arq').addEventListener('change', async (ev) => {
    const arq = ev.target.files[0]; if (!arq) return;
    const previa = j.corpo.querySelector('#previa');
    previa.innerHTML = '<p class="peq apagado">Lendo…</p>';
    try {
      const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
      const wb = XLSX.read(await arq.arrayBuffer());
      const ws = wb.Sheets[wb.SheetNames.find((n) => /candidat/i.test(n)) || wb.SheetNames[0]];
      const r = lerLinhas(XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }));
      if (r.erro) { previa.innerHTML = `<div class="aviso">${esc(r.erro)}</div>`; return; }
      const ja = new Set(todos.map((c) => c.chave || chaveDe(c.nome, c.organizacao)));
      const vistos = new Set();
      prontos = r.linhas.filter((c) => !ja.has(c.chave) && !vistos.has(c.chave) && vistos.add(c.chave));
      const repetidos = r.linhas.length - prontos.length;
      previa.innerHTML = `<p><b>${prontos.length}</b> candidato${prontos.length === 1 ? '' : 's'} novo${prontos.length === 1 ? '' : 's'}${repetidos ? ` · ${repetidos} já estava${repetidos === 1 ? '' : 'm'} no minerador (fica${repetidos === 1 ? '' : 'm'} como está)` : ''}.</p>
        ${prontos.length ? `<p class="peq apagado">${prontos.slice(0, 8).map((c) => esc(c.nome)).join(', ')}${prontos.length > 8 ? '…' : ''}</p>
        <div class="linha mt" style="justify-content:flex-end"><button class="btn pri" type="button" id="gravar">Colocar ${prontos.length} no minerador</button></div>` : ''}`;
      previa.querySelector('#gravar')?.addEventListener('click', async (e2) => {
        e2.target.disabled = true; e2.target.textContent = 'Gravando…';
        for (let i = 0; i < prontos.length; i += 100) {
          const { error } = await sb.from('mentores_candidatos').upsert(prontos.slice(i, i + 100), { onConflict: 'chave', ignoreDuplicates: true });
          if (error) { avisar(explicarErro(error), true); e2.target.disabled = false; e2.target.textContent = 'Tentar de novo'; return; }
        }
        j.fechar(); avisar(`${prontos.length} candidato(s) entraram no minerador.`); depois();
      });
    } catch (e) { previa.innerHTML = `<div class="aviso">${esc(explicarErro(e))}</div>`; }
  });
}

async function baixar(lista, nomeAdmin) {
  if (!lista.length) { avisar('Nenhum candidato neste filtro.', true); return; }
  let XLSX;
  try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
  const linhas = [['Nome', 'Área', 'Especialidade', 'Instituição/empresa', 'Cidade', 'UF', 'Universidade', 'Gênero', 'Sinal de excelência',
    'Canal de origem', 'Fonte (link)', 'LinkedIn', 'Lattes', 'E-mail profissional público', 'Telefone comercial público', 'Site profissional',
    'Fonte do contato', 'Nota excelência (0-14)', 'Nota fama (0-10)', 'Perfil ideal?', 'Status', 'Data do contato', 'Responsável',
    'Valor/hora proposto (R$)', 'Nota aula-piloto (1-5)', 'Indicado por', 'Observações'],
  ...lista.map((c) => [c.nome, c.area, c.especialidade, c.organizacao, c.cidade, c.uf, c.universidade, NOME_GEN[c.genero] || '', c.sinal_excelencia,
    c.canal, c.fonte_link, c.linkedin, c.lattes, c.email, c.telefone, c.site, c.fonte_contato, c.nota_excelencia, c.nota_fama,
    perfilIdeal(c) ? 'Sim' : (c.nota_excelencia != null && c.nota_fama != null ? 'Não' : ''), NOME_SIT[c.status] || c.status,
    c.contato_em || '', nomeAdmin[c.responsavel_id] || '', c.valor_hora, c.nota_piloto, c.indicado_por, c.observacoes].map((x) => (x == null ? '' : x)))];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(linhas);
  ws['!cols'] = linhas[0].map((t) => ({ wch: Math.max(12, Math.min(40, t.length + 4)) }));
  ws['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(linhas[0].length - 1)}${linhas.length}` };
  XLSX.utils.book_append_sheet(wb, ws, 'Candidatos');
  XLSX.writeFile(wb, `Mentorei - Minerador de mentores - ${hojeISO()}.xlsx`);
}
