// Vendas → Rotas de visita (pedido da Juliana, 16/12/2026; script 94): prospecção presencial das cooperativas que ainda não
// são clientes. Mostra os aeroportos com mais cooperativas por perto, monta a rota de 1 a 7 dias a partir de um aeroporto ou
// de uma cidade (raio, horários, tempo de cada visita, visitas por dia, almoço, onde dormir), desenha no mapa (Leaflet com
// mapa da CARTO/OpenStreetMap), abre cada visita no Google Maps ou no Waze, ajuda a marcar a visita (telefone e WhatsApp com
// mensagem pronta; marcada = próximo contato da oportunidade, que entra no Meu dia e na agenda) e guarda a rota.
// Tempos de carro: tabela das ruas do OSRM (router.project-osrm.org, gratuito; uma consulta por rota), senão estimativa.
// Endereço e ponto de cada cooperativa: empresas_local (endereço da Receita pelo CNPJ e latitude/longitude pelo CEP);
// "Completar endereços" busca o que falta (minhareceita.org, CNPJá e cep.awesomeapi.com.br, pelo navegador).
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela, primeiroNome, faltaScript } from './agenda-dados.js';
import { NOME_ETAPA, lerTudo, situacaoDe, seloSituacao, limparFone, linkWhats, janelaRegistrar } from './vendas.js';
import { feriadoDe } from '../agenda-regras.js';
import * as R from '../rotas-regras.js';
import { botaoBuscarRh } from '../buscar-rh.js';

const GUARDA = 'mentorei.rotas';
const CORES = ['#2a78d6', '#eb6834', '#1baf7a', '#8e44ad', '#c0392b', '#0e8a8a', '#b8860b'];
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const STATUS = { a_marcar: ['A marcar', 'neutro'], aguardando: ['Esperando resposta', 'alerta'], marcada: ['Visita marcada', 'ok'], recusou: ['Não deu', 'erro'], visitada: ['Visitada', 'escuro'] };
const OSRM = 'https://router.project-osrm.org';
const AVISO_94 = '<div class="aviso erro">Para guardar a localização das cooperativas e as rotas, falta rodar o script <b>94-rotas-de-visita.sql</b> no Supabase. A rota já pode ser montada (pelo centro de cada cidade), mas ainda não dá para salvar.</div>';

const lerGuardado = () => { try { return JSON.parse(localStorage.getItem(GUARDA) || 'null'); } catch (_) { return null; } };
const estInicial = () => {
  const g = lerGuardado() || {};
  return { filtros: { ...R.FILTROS_PADRAO, ...(g.filtros || {}) }, opcoes: { ...R.OPCOES_PADRAO, ...(g.opcoes || {}), ...(g.opcoes && !R.PRIORIDADES[g.opcoes.prioridade] ? { prioridade: 'perto' } : {}) }, partida: g.partida || null,
    termino: g.termino || 'mesmo', terminoPonto: g.terminoPonto || null, ida: '', fixas: Array.isArray(g.fixas) ? g.fixas : [], tirar: [], quemVai: [],
    busca: g.busca || null, soEscolhidas: !!g.soEscolhidas };
};
let est = null;
// a busca e as escolhidas de uma rota salva não vão para a rota nova
const guardar = () => {
  const antes = lerGuardado() || {};
  const meu = est.rotaId ? { fixas: antes.fixas, busca: antes.busca, soEscolhidas: antes.soEscolhidas } : { fixas: est.fixas, busca: est.busca, soEscolhidas: est.soEscolhidas };
  try { localStorage.setItem(GUARDA, JSON.stringify({ filtros: est.filtros, opcoes: est.opcoes, partida: est.partida, termino: est.termino, terminoPonto: est.terminoPonto, ...meu })); } catch (_) { /* sem espaço */ }
};

// ---------- mapa (Leaflet pelo cdnjs) ----------
let leafletP = null;
function carregarLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletP) leafletP = new Promise((ok, falha) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js';
    s.onload = () => ok(window.L); s.onerror = () => { leafletP = null; falha(new Error('Não deu para carregar o mapa agora. A rota continua valendo; tente abrir de novo daqui a pouco.')); };
    document.head.appendChild(s);
  });
  return leafletP;
}
// ---------- tempos de carro pelas ruas (OSRM) ----------
const cacheMatriz = new Map();
async function comTempo(url, ms = 15000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); } finally { clearTimeout(t); }
}
async function matrizRuas(pontos) {
  const unicos = [...new Map(pontos.map((p) => [R.chave(p), p])).values()].slice(0, 90);
  if (unicos.length < 2) return null;
  const k = unicos.map(R.chave).sort().join(';');
  if (cacheMatriz.has(k)) return cacheMatriz.get(k);
  try {
    const j = await comTempo(`${OSRM}/table/v1/driving/${unicos.map((p) => `${(+p.lng).toFixed(5)},${(+p.lat).toFixed(5)}`).join(';')}?annotations=duration,distance`);
    if (j.code !== 'Ok') return null;
    const m = { pontos: unicos.map(R.chave), seg: j.durations, metros: j.distances };
    cacheMatriz.set(k, m);
    return m;
  } catch (_) { return null; }
}
const cacheCaminho = new Map();
async function caminho(pontos) {
  const coords = pontos.map((p) => `${(+p.lng).toFixed(5)},${(+p.lat).toFixed(5)}`).join(';');
  if (cacheCaminho.has(coords)) return cacheCaminho.get(coords);
  try {
    const j = await comTempo(`${OSRM}/route/v1/driving/${coords}?overview=simplified&geometries=geojson`, 12000);
    if (j.code !== 'Ok' || !j.routes || !j.routes[0]) return null;
    const r = { linha: j.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]) };
    cacheCaminho.set(coords, r);
    return r;
  } catch (_) { return null; }
}

// ---------- completar endereços pelo CNPJ (navegador) ----------
async function pegar(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (r.status === 429 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 4000 * (i + 1))); continue; }
      if (!r.ok) return null;
      return await r.json();
    } catch (_) { await new Promise((ok) => setTimeout(ok, 2000)); }
  }
  return null;
}
async function localPeloCnpj(e) {
  const cnpj = String(e.cnpj || '').replace(/\D/g, '');
  const g = {};
  if (cnpj.length === 14) {
    const j = await pegar(`https://minhareceita.org/${cnpj}`);
    if (j && j.cnpj) Object.assign(g, { rua: [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' '), numero: j.numero, complemento: j.complemento, bairro: j.bairro, cep: j.cep, cidade: j.municipio, uf: j.uf, ibge: j.codigo_municipio_ibge, fonte: 'minhareceita', situacao: j.descricao_situacao_cadastral });
    else {
      const c = await pegar(`https://open.cnpja.com/office/${cnpj}`);
      if (c && c.address) { const a = c.address; Object.assign(g, { rua: a.street, numero: a.number, complemento: a.details, bairro: a.district, cep: a.zip, cidade: a.city, uf: a.state, ibge: a.municipality, fonte: 'cnpja', situacao: c.status && c.status.text }); }
    }
  }
  const cep = String(g.cep || e.cep || '').replace(/\D/g, '');
  if (cep.length === 8) {
    const c = await pegar(`https://cep.awesomeapi.com.br/json/${cep}`);
    if (c && c.lat) Object.assign(g, { lat: +c.lat, lng: +c.lng, cepIbge: c.city_ibge });
  }
  return g;
}
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());
export function enderecoDaReceita(g) {
  const rua = [titulo(g.rua), g.numero && g.numero !== 'S/N' ? g.numero : (g.numero ? 's/n' : '')].filter(Boolean).join(', ');
  return [rua, titulo(g.complemento), titulo(g.bairro)].filter(Boolean).join(' - ');
}
async function gravarLocal(e, g, mun) {
  const cepLimpo = String(g.cep || '').replace(/\D/g, '');
  let lat = g.lat, lng = g.lng, precisao = 'cep';
  if (lat == null) { const m = (g.ibge && mun.porIbge.get(String(g.ibge))) || mun.achar(g.cidade || e.cidade, g.uf || e.uf); if (m) { lat = m.lat; lng = m.lng; precisao = 'cidade'; } }
  if (lat == null) return false;
  const r = await sb.from('empresas_local').upsert({ empresa_id: e.id, lat, lng, precisao, fonte: g.fonte || null, cep: cepLimpo || null, ibge: g.ibge ? String(g.ibge) : null, situacao_receita: g.situacao || null, atualizado_em: new Date().toISOString() });
  if (r.error) throw r.error;
  // completa só o que está vazio no cadastro da empresa
  const mud = {};
  if (!e.endereco && g.rua) mud.endereco = enderecoDaReceita(g);
  if (!e.cep && cepLimpo) mud.cep = cepLimpo;
  if (!e.cidade && g.cidade) mud.cidade = titulo(g.cidade);
  if (!e.uf && g.uf) mud.uf = g.uf;
  if (Object.keys(mud).length) { const u = await sb.from('empresas').update(mud).eq('id', e.id); if (!u.error) Object.assign(e, mud); }
  return { lat, lng, precisao, situacao_receita: g.situacao || null };
}

// ---------- tela ----------
export async function abaRotas(ctx, el, d, params) {
  el.innerHTML = '<p class="apagado">Abrindo o mapa das cooperativas…</p>';
  if (!est) est = estInicial();
  const [{ MUNICIPIOS }, { AEROPORTOS }, loc, rts] = await Promise.all([import('../dados/municipios.js'), import('../dados/aeroportos.js'),
    lerTudo(() => sb.from('empresas_local').select('*')), sb.from('rotas_visita').select('*').order('criado_em', { ascending: false }).limit(50)]);
  const mun = R.indiceMunicipios(MUNICIPIOS);
  const falta94 = !!(loc.error && faltaScript(loc.error));
  if (loc.error && !falta94) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(loc.error))}</div>`; return; }
  const locais = new Map((loc.data || []).map((l) => [l.empresa_id, l]));
  const rotas = rts.error ? [] : rts.data || [];
  const situacao = new Map(d.empresas.map((e) => [e.id, situacaoDe(e, d)]));
  const empresaPorId = new Map(d.empresas.map((e) => [e.id, e]));
  const aeroPorIata = new Map(AEROPORTOS.map((a) => [a[0], a]));
  const nomeAero = (a) => `${a[1]} (${a[0]})`;
  const pontoAero = (a) => ({ tipo: 'aeroporto', iata: a[0], nome: `Aeroporto de ${nomeAero(a)}`, curto: nomeAero(a), uf: a[2], lat: a[3], lng: a[4] });
  const textoAeroPerto = (p) => R.aeroportosPerto(p, AEROPORTOS, 1)
    .map((x) => `✈ ${x.maiorPerto ? 'Aeroporto grande mais perto' : 'Aeroporto mais perto'}: <b>${esc(x.nome)} (${x.iata})</b>, ${Math.round(x.km)} km`).join(' · ');

  // rota salva aberta (#/vendas/rotas/<id>)
  let rota = params[1] ? rotas.find((r) => r.id === params[1]) || null : null;
  if (params[1] && !rota) { const r = await sb.from('rotas_visita').select('*').eq('id', params[1]).maybeSingle(); rota = r.data || null; }
  let plano = null;          // o plano na tela (do planejador ou da rota salva)
  let mapa = null;
  if (rota && est.rotaId !== rota.id) {
    const o = rota.opcoes || {};
    Object.assign(est, { filtros: { ...R.FILTROS_PADRAO, ...(o.filtros || {}) }, opcoes: { ...R.OPCOES_PADRAO, ...(o.opcoes || {}) }, partida: rota.partida, termino: o.termino || (rota.termino ? 'outro' : 'nenhum'),
      terminoPonto: rota.termino, ida: rota.ida || '', fixas: o.fixas || [], tirar: o.tirar || [], quemVai: rota.quem_vai || [], rotaId: rota.id, nome: rota.nome,
      busca: o.busca || null, soEscolhidas: !!o.soEscolhidas });
  }
  if (!rota && est.rotaId) est = { ...estInicial(), rotaId: null, nome: '' };

  const candidatosAgora = () => R.candidatosDe({ empresas: d.empresas, oportunidades: d.oportunidades, situacao, locais, mun, filtros: est.filtros });
  let base = candidatosAgora();
  // todas as empresas com ponto no mapa (para procurar e para as escolhidas, mesmo fora do filtro)
  const todosAgora = () => R.candidatosDe({ empresas: d.empresas, oportunidades: d.oportunidades, situacao, locais, mun, filtros: { quem: ['nunca', 'ex_cliente', 'ativa'], soCoop: false, sistemas: [] } }).candidatos;
  let todos = todosAgora();
  let mapaIds = null;
  const porId = () => { if (!mapaIds) { mapaIds = new Map(todos.map((c) => [c.id, c])); for (const c of base.candidatos) mapaIds.set(c.id, c); } return mapaIds; };
  const terminoAgora = () => (est.termino === 'nenhum' ? null : est.termino === 'outro' && est.terminoPonto ? est.terminoPonto : est.partida);
  const sistemas = [...new Set(d.empresas.filter((e) => e.tipo === 'cooperativa' && e.sistema).map((e) => e.sistema))].sort();

  el.innerHTML = `
    <div class="linha" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <p class="peq apagado" style="flex:1;min-width:260px">Escolha onde a viagem começa, o raio e quantos dias. A plataforma monta a rota com o horário de cada visita, o almoço e onde dormir, e mostra tudo no mapa. Cada visita abre no Google Maps ou no Waze.</p>
      ${rota ? `<a class="btn" href="#/vendas/rotas">+ Nova rota</a>` : ''}</div>
    ${falta94 ? AVISO_94 : ''}
    <div id="rt-salvas"></div>
    <div class="cartao"><h3>1. Quem entra</h3>
      <div class="chips mt" id="rt-quem" style="align-items:center">${Object.entries(R.QUEM).map(([k, n]) => `<label class="check" style="margin-right:10px"><input type="checkbox" value="${k}"${est.filtros.quem.includes(k) ? ' checked' : ''}><span>${n}</span></label>`).join('')}
        <label class="check"><input type="checkbox" id="rt-coop"${est.filtros.soCoop ? ' checked' : ''}><span>Só cooperativas</span></label></div>
      <div class="chips mt" id="rt-sist" style="align-items:center"><b class="peq" style="margin-right:4px">Sistema:</b><button type="button" class="btn peq${est.filtros.sistemas.length ? '' : ' escuro'}" data-sist="">Todos</button>${sistemas.map((s) => `<button type="button" class="btn peq${est.filtros.sistemas.includes(s) ? ' escuro' : ''}" data-sist="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <p class="peq mt" id="rt-base"></p></div>
    <div class="cartao" id="rt-busca"><h3>Procurar uma cooperativa, cidade ou estado</h3>
      <p class="peq apagado">Escolha e a plataforma mostra o aeroporto mais perto e as outras empresas em volta, da mais perto para a mais longe. Marque as que vocês querem visitar: elas entram na rota.</p>
      <div class="mt" style="position:relative;max-width:620px"><input type="search" id="rt-q" placeholder="Ex.: Credicitrus, Cascavel, Santa Catarina" autocomplete="off" aria-label="Procurar uma cooperativa, cidade ou estado"><div class="rt-sug" id="rt-q-sug" hidden></div></div>
      <div id="rt-perto"></div></div>
    <div class="cartao"><div class="linha" style="flex-wrap:wrap;gap:8px"><h3 style="flex:1">Onde vale a pena pousar</h3>
      <label class="peq" for="rt-raio-r">Raio</label><select id="rt-raio-r" style="width:auto">${[80, 100, 150, 200, 250, 300].map((r) => `<option value="${r}"${Number(est.opcoes.raio) === r ? ' selected' : ''}>${r} km</option>`).join('')}</select></div>
      <p class="peq apagado">Aeroportos com voo regular e quantas cooperativas de quem entra ficam até essa distância (em linha reta). As de maior nota pesam mais.</p>
      <div id="rt-ranking" class="rt-lista mt"></div></div>
    <div class="cartao" id="rt-viagem"><h3>2. A viagem</h3><form id="rt-form" class="grade mt" style="gap:12px" novalidate></form></div>
    <div id="rt-resultado"></div>`;

  // ---- rotas salvas ----
  function desenharSalvas() {
    const alvo = el.querySelector('#rt-salvas');
    if (!rotas.length) { alvo.innerHTML = ''; return; }
    const linha = (r) => {
      const ps = Object.values(r.paradas || {});
      const conta = (s) => ps.filter((p) => p.status === s).length;
      const pl = r.plano || {};
      return `<tr${rota && rota.id === r.id ? ' style="background:var(--bege-claro)"' : ''}><td><a href="#/vendas/rotas/${r.id}"><b>${esc(r.nome)}</b></a><div class="peq apagado">${esc((r.partida && (r.partida.curto || r.partida.nome)) || '')}</div></td>
        <td>${r.ida ? dataBR(r.ida) : '<span class="apagado">sem data</span>'}</td><td>${(pl.dias || []).length || '—'}</td><td>${pl.visitas || 0}</td>
        <td class="peq">${conta('marcada') ? `<span class="selo ok">${conta('marcada')} marcada${conta('marcada') > 1 ? 's' : ''}</span> ` : ''}${conta('visitada') ? `<span class="selo escuro">${conta('visitada')} visitada${conta('visitada') > 1 ? 's' : ''}</span> ` : ''}${conta('aguardando') ? `<span class="selo alerta">${conta('aguardando')} esperando</span>` : ''}</td>
        <td><button class="btn peq" type="button" data-apagar="${r.id}" title="Apagar esta rota">✕</button></td></tr>`;
    };
    alvo.innerHTML = `<div class="cartao"><h3>Rotas salvas</h3><div class="tabela"><table><thead><tr><th>Rota</th><th>Ida</th><th>Dias</th><th>Visitas</th><th>Situação</th><th></th></tr></thead><tbody>${rotas.map(linha).join('')}</tbody></table></div></div>`;
    alvo.querySelectorAll('[data-apagar]').forEach((b) => b.addEventListener('click', async () => {
      const r = rotas.find((x) => x.id === b.dataset.apagar);
      if (!r || !confirm(`Apagar a rota "${r.nome}"? As visitas marcadas continuam nas oportunidades e na agenda.`)) return;
      const x = await sb.from('rotas_visita').delete().eq('id', r.id);
      if (x.error) { avisar(explicarErro(x.error), true); return; }
      avisar('Rota apagada.');
      ctx.irPara('#/vendas/rotas');
    }));
  }

  // ---- quem entra + ranking ----
  function desenharBase() {
    base = candidatosAgora(); mapaIds = null;
    const exatas = base.candidatos.filter((c) => c.precisao !== 'cidade').length;
    const pelaCidade = base.candidatos.length - exatas;
    const temCnpj = base.candidatos.filter((c) => c.precisao === 'cidade' && String((empresaPorId.get(c.id) || {}).cnpj || '').replace(/\D/g, '').length === 14);
    el.querySelector('#rt-base').innerHTML = `<b>${base.candidatos.length}</b> ${base.candidatos.length === 1 ? 'empresa entra' : 'empresas entram'}: ${exatas} com o endereço da sede${pelaCidade ? `, ${pelaCidade} pelo centro da cidade` : ''}.`
      + `${base.semLocal.length ? ` <span class="apagado">${base.semLocal.length} sem cidade no cadastro ficam de fora.</span>` : ''}`
      + `${base.foraReceita.length ? ` <span class="apagado">${base.foraReceita.length} fechada${base.foraReceita.length > 1 ? 's' : ''} na Receita (${esc(base.foraReceita.map((e) => e.nome).slice(0, 3).join(', '))}) não entram.</span>` : ''}`
      + `${temCnpj.length && !falta94 ? ` <button class="btn peq" type="button" id="rt-completar">Buscar o endereço de ${temCnpj.length} pelo CNPJ</button>` : ''}`;
    const bc = el.querySelector('#rt-completar');
    if (bc) bc.addEventListener('click', () => completar(temCnpj.map((c) => empresaPorId.get(c.id)), bc));
    const raio = Number(el.querySelector('#rt-raio-r').value) || 150;
    const rk = R.rankingAeroportos(AEROPORTOS, base.candidatos, raio).slice(0, 8);
    const palavra = (n) => (est.filtros.soCoop ? (n === 1 ? 'cooperativa' : 'cooperativas') : (n === 1 ? 'empresa' : 'empresas'));
    el.querySelector('#rt-ranking').innerHTML = rk.length ? rk.map((a) => `<div class="rt-item"><div style="flex:1;min-width:0"><b>${esc(a.nome)}</b> <span class="apagado">(${a.iata}) · ${a.uf}</span>
        <div class="peq apagado"><b>${a.qtd}</b> ${palavra(a.qtd)} em ${a.cidades} ${a.cidades === 1 ? 'cidade' : 'cidades'} · ${esc(a.ufs.join(', '))}</div></div>
        <button class="btn peq" type="button" data-daqui="${a.iata}">Planejar daqui</button></div>`).join('')
      : '<p class="apagado">Nenhuma cooperativa com esse filtro.</p>';
    desenharPerto();
  }
  async function completar(lista, botao) {
    botao.disabled = true;
    let feitos = 0, erros = 0;
    for (const e of lista) {
      botao.textContent = `Buscando… ${feitos} de ${lista.length}`;
      try { const g = await localPeloCnpj(e); const l = await gravarLocal(e, g, mun); if (l) locais.set(e.id, l); else erros++; } catch (_) { erros++; }
      feitos++;
    }
    todos = todosAgora();
    avisar(`Endereços completados: ${feitos - erros} de ${lista.length}.`);
    desenharBase();
  }
  el.querySelector('#rt-quem').addEventListener('change', () => {
    est.filtros.quem = [...el.querySelectorAll('#rt-quem input[value]:checked')].map((i) => i.value);
    est.filtros.soCoop = el.querySelector('#rt-coop').checked;
    guardar(); desenharBase(); desenharMapa();
  });
  el.querySelector('#rt-sist').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-sist]'); if (!b) return;
    const s = b.dataset.sist;
    est.filtros.sistemas = !s ? [] : est.filtros.sistemas.includes(s) ? est.filtros.sistemas.filter((x) => x !== s) : [...est.filtros.sistemas, s];
    el.querySelectorAll('#rt-sist [data-sist]').forEach((x) => x.classList.toggle('escuro', x.dataset.sist ? est.filtros.sistemas.includes(x.dataset.sist) : !est.filtros.sistemas.length));
    guardar(); desenharBase(); desenharMapa();
  });
  el.querySelector('#rt-raio-r').addEventListener('change', (ev) => { est.opcoes.raio = Number(ev.target.value); const f = el.querySelector('#rt-raio'); if (f) f.value = est.opcoes.raio; guardar(); desenharBase(); desenharMapa(); });
  el.querySelector('#rt-ranking').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-daqui]'); if (!b) return;
    est.partida = pontoAero(aeroPorIata.get(b.dataset.daqui)); est.tirar = []; guardar();
    desenharForm(); desenharMapa();
    el.querySelector('#rt-viagem').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ---- procurar: cooperativa, cidade ou estado, e o que fica em volta ----
  const pontoDaBusca = () => {
    const b = est.busca; if (!b) return null;
    if (b.tipo === 'empresa') { const c = porId().get(b.id); return c ? { ...c } : null; }
    if (b.tipo === 'cidade') { const m = mun.porIbge.get(String(b.ibge)); return m ? { lat: m.lat, lng: m.lng, nome: m.nome, cidade: m.nome, uf: m.uf, tipo: 'cidade' } : null; }
    return null;                                    // estado: não tem um ponto só
  };
  const LIMITE_PERTO = 20;
  let mostrarTodasPerto = false;
  function listaPerto() {
    const b = est.busca; if (!b) return [];
    const raio = Number(est.opcoes.raio) || 150;
    if (b.tipo === 'uf') return base.candidatos.filter((c) => c.uf === b.uf).map((c) => ({ c, km: null }))
      .sort((x, y) => (x.c.cidade || '').localeCompare(y.c.cidade || '') || (Number(y.c.nota) || 0) - (Number(x.c.nota) || 0));
    const p = pontoDaBusca(); if (!p) return [];
    return R.emVolta(p, base.candidatos.filter((c) => c.id !== p.id), raio);
  }
  function desenharPerto() {
    const alvo = el.querySelector('#rt-perto');
    if (!alvo) return;
    const b = est.busca;
    if (!b) { alvo.innerHTML = ''; return; }
    const p = pontoDaBusca();
    if (b.tipo !== 'uf' && !p) { alvo.innerHTML = '<p class="apagado mt">Não achei esse lugar no mapa. Procure de novo.</p>'; return; }
    const raio = Number(est.opcoes.raio) || 150;
    const lista = listaPerto();
    const esc1 = (id) => est.fixas.includes(id);
    const titulo = b.tipo === 'uf' ? `${R.ESTADOS[b.uf]} (${b.uf})` : b.tipo === 'empresa' ? `${p.nome} · ${p.cidade || ''}/${p.uf || ''}` : `${p.nome} · ${p.uf}`;
    // aeroportos: o mais perto (cidade ou empresa) ou os do estado com mais empresas
    let aeros;
    if (b.tipo === 'uf') {
      const doEstado = lista.map((x) => x.c);
      aeros = R.rankingAeroportos(AEROPORTOS.filter((a) => a[2] === b.uf), doEstado, raio).slice(0, 4)
        .map((a) => ({ ...a, texto: `${a.qtd} ${a.qtd === 1 ? 'empresa' : 'empresas'} do estado a até ${raio} km` }));
    } else {
      aeros = R.aeroportosPerto(p, AEROPORTOS).map((a) => ({ ...a, texto: `${Math.round(a.km)} km em linha reta · <span data-tempo-aero="${a.iata}">cerca de ${R.duracao(R.estimar(p, a).min)} de carro</span> · ${R.porteAeroporto(a.porte)}${a.maiorPerto ? ' (o grande mais perto)' : ''}` }));
    }
    const linha = ({ c, km }) => `<tr><td><input type="checkbox" data-esc="${c.id}"${esc1(c.id) ? ' checked' : ''} aria-label="Visitar ${esc(c.nome)}"></td>
      <td><a href="#/vendas/empresa/${c.id}">${esc(c.nome)}</a><div class="peq apagado">${esc([c.sistema, c.porte].filter(Boolean).join(' · '))}</div></td>
      <td>${esc(c.cidade || '')}/${esc(c.uf || '')}</td>
      ${km == null ? '' : `<td class="peq">${km < 2 ? 'na mesma cidade' : `${Math.round(km)} km · ~${R.duracao(R.estimar(p, c).min)}`}</td>`}
      <td>${seloSituacao(c.situacao)}</td><td>${c.nota}</td></tr>`;
    const visiveis = mostrarTodasPerto ? lista : lista.slice(0, LIMITE_PERTO);
    const nEsc = est.fixas.length;
    alvo.innerHTML = `<div class="rt-perto mt">
      <div class="linha" style="gap:8px;flex-wrap:wrap"><h3 style="flex:1">📍 ${esc(titulo)}</h3><button class="btn peq" type="button" id="rt-q-limpar">Fechar a busca</button></div>
      ${b.tipo === 'empresa' ? `<label class="check mt"><input type="checkbox" data-esc="${p.id}"${esc1(p.id) ? ' checked' : ''}><span>Visitar <b>${esc(p.nome)}</b> ${seloSituacao(p.situacao || 'nunca')}</span></label>` : ''}
      <h4 class="mt">${b.tipo === 'uf' ? 'Aeroportos do estado com mais empresas por perto' : 'Aeroporto mais perto'}</h4>
      <div class="rt-lista">${aeros.length ? aeros.map((a) => `<div class="rt-item"><div style="flex:1;min-width:0">✈ <b>${esc(a.nome)}</b> <span class="apagado">(${a.iata}) · ${a.uf}</span><div class="peq apagado">${a.texto}</div></div>
        <button class="btn peq" type="button" data-daqui="${a.iata}">Planejar daqui</button></div>`).join('') : '<p class="apagado">Nenhum aeroporto com voo regular neste estado.</p>'}</div>
      <div class="linha mt" style="gap:8px;flex-wrap:wrap;align-items:center"><h4 style="flex:1;margin:0">${b.tipo === 'uf' ? `${lista.length} ${lista.length === 1 ? 'empresa' : 'empresas'} no estado, por cidade` : `${lista.length} ${lista.length === 1 ? 'empresa' : 'empresas'} a até ${raio} km, da mais perto para a mais longe`}</h4>
        ${lista.length ? `<button class="btn peq" type="button" data-marcar-n="5">Marcar as 5 ${b.tipo === 'uf' ? 'primeiras' : 'mais perto'}</button><button class="btn peq" type="button" id="rt-desmarcar">Desmarcar todas</button>` : ''}</div>
      ${lista.length ? `<div class="tabela"><table><thead><tr><th></th><th>Empresa</th><th>Cidade</th>${b.tipo === 'uf' ? '' : '<th>Distância</th>'}<th>Situação</th><th>Nota</th></tr></thead><tbody>${visiveis.map(linha).join('')}</tbody></table></div>
        ${lista.length > visiveis.length ? `<button class="btn peq mt" type="button" id="rt-perto-todas">Ver todas as ${lista.length}</button>` : ''}`
        : `<p class="apagado">Nenhuma empresa de quem entra até ${raio} km. Aumente o raio lá em "Onde vale a pena pousar" ou mude o filtro.</p>`}
      <div class="rt-barra-esc mt"><span><b id="rt-n-esc">${nEsc}</b> <span id="rt-n-esc-t">${nEsc === 1 ? 'escolhida' : 'escolhidas'}</span></span>
        <label class="check"><input type="checkbox" id="rt-so-perto"${est.soEscolhidas ? ' checked' : ''}><span>Só as escolhidas</span></label>
        <button class="btn pri" type="button" id="rt-montar-esc">Montar a rota com as escolhidas</button></div>
      ${!plano ? '<div class="rt-mapa-caixa"><div id="rt-mapa"></div></div><p class="peq apagado" style="margin-top:6px">No mapa: ⭐ as escolhidas, os pontos cinza são as outras, ✈ os aeroportos. Clique num ponto para escolher.</p>' : ''}
    </div>`;
    if (!plano) { const r = el.querySelector('#rt-resultado'); if (r && r.querySelector('#rt-mapa')) r.innerHTML = ''; }
    // tempo de carro de verdade até os aeroportos (uma consulta)
    if (b.tipo !== 'uf') matrizRuas([p, ...aeros]).then((m) => {
      if (!m) return;
      const v = R.fazerViagem(m);
      for (const a of aeros) { const s2 = alvo.querySelector(`[data-tempo-aero="${a.iata}"]`); if (s2) s2.textContent = `${v(a, p).km} km e ${R.duracao(v(a, p).min)} de carro`; }
    });
  }
  function marcar(id, sim) {
    est.fixas = sim ? [...new Set([...est.fixas, id])] : est.fixas.filter((x) => x !== id);
    if (sim) est.tirar = est.tirar.filter((x) => x !== id);
    guardar();
    el.querySelectorAll(`#rt-perto [data-esc="${id}"]`).forEach((x) => { x.checked = sim; });
    const n = el.querySelector('#rt-n-esc'); if (n) { n.textContent = est.fixas.length; el.querySelector('#rt-n-esc-t').textContent = est.fixas.length === 1 ? 'escolhida' : 'escolhidas'; }
    lerForm(); desenharForm();                                          // o aviso das escolhidas no formulário
    redesenharMapaLogo();
  }
  let esperaMapa = null;
  const redesenharMapaLogo = () => { clearTimeout(esperaMapa); esperaMapa = setTimeout(() => { if (!plano) desenharMapa(); }, 350); };
  // a partida da rota das escolhidas: o aeroporto mais perto delas (ou do lugar procurado)
  function montarComEscolhidas() {
    const ids = porId();
    const escolhidas = est.fixas.map((id) => ids.get(id)).filter(Boolean);
    if (!escolhidas.length) { avisar('Marque pelo menos uma empresa para visitar.', true); return; }
    const meio = R.centro(escolhidas);
    const raio = Number(est.opcoes.raio) || 150;
    if (!est.partida || R.distKm(est.partida, meio) > raio) {
      // perto do lugar procurado (se ele está no meio delas); senão do centro das escolhidas; aeroporto pequeno (poucos voos) só se valer muito a pena
      const pb = pontoDaBusca();
      const ref = pb && R.distKm(pb, meio) <= raio ? pb : meio;
      const a = R.aeroportosPerto(ref, AEROPORTOS, 4).sort((x, y) => (x.km + (x.porte === 'p' ? 50 : 0)) - (y.km + (y.porte === 'p' ? 50 : 0)))[0];
      est.partida = pontoAero(aeroPorIata.get(a.iata));
      avisar(`A viagem começa no aeroporto mais perto das escolhidas: ${a.nome} (${a.iata}). Dá para trocar em "2. A viagem".`);
    }
    const so = el.querySelector('#rt-so-perto'); est.soEscolhidas = !!(so && so.checked);
    guardar(); desenharForm(); lerForm(); montar();
  }
  // caixa de procurar
  const q = el.querySelector('#rt-q'), qSug = el.querySelector('#rt-q-sug');
  let sugestoes = [];
  q.addEventListener('input', () => {
    sugestoes = R.procurar(q.value, { empresas: todos, municipios: MUNICIPIOS });
    if (!sugestoes.length) { qSug.hidden = q.value.trim().length < 2; qSug.innerHTML = '<p class="peq apagado" style="padding:6px 10px">Nada com esse nome.</p>'; return; }
    const icone = { empresa: '🏢', cidade: '📍', uf: '🗺' };
    qSug.innerHTML = sugestoes.map((x, i) => `<button type="button" data-i="${i}">${icone[x.tipo]} ${esc(x.nome)} <span class="apagado">· ${esc(x.detalhe)}</span></button>`).join('');
    qSug.hidden = false;
  });
  q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && sugestoes.length) { ev.preventDefault(); escolherBusca(sugestoes[0]); } if (ev.key === 'Escape') qSug.hidden = true; });
  qSug.addEventListener('click', (ev) => { const b = ev.target.closest('[data-i]'); if (b) escolherBusca(sugestoes[Number(b.dataset.i)]); });
  function escolherBusca(x) {
    est.busca = x.tipo === 'empresa' ? { tipo: 'empresa', id: x.id, nome: x.nome } : x.tipo === 'cidade' ? { tipo: 'cidade', ibge: x.ibge, nome: x.nome, uf: x.uf } : { tipo: 'uf', uf: x.uf, nome: x.nome };
    if (x.tipo === 'empresa' && !est.fixas.includes(x.id)) est.fixas = [...est.fixas, x.id];   // a empresa procurada já fica escolhida
    q.value = ''; qSug.hidden = true; mostrarTodasPerto = false; guardar();
    desenharPerto(); desenharMapa(); desenharForm();
  }
  el.querySelector('#rt-perto').addEventListener('change', (ev) => {
    const c = ev.target.closest('[data-esc]'); if (c) marcar(c.dataset.esc, c.checked);
    if (ev.target.id === 'rt-so-perto') { est.soEscolhidas = ev.target.checked; const fso = el.querySelector('#rt-so'); if (fso) fso.checked = est.soEscolhidas; guardar(); }
  });
  el.querySelector('#rt-perto').addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.id === 'rt-q-limpar') { est.busca = null; guardar(); desenharPerto(); if (!plano) { el.querySelector('#rt-resultado').innerHTML = '<div class="rt-mapa-caixa mt2"><div id="rt-mapa"></div></div>'; } desenharMapa(); return; }
    if (b.id === 'rt-perto-todas') { mostrarTodasPerto = true; desenharPerto(); if (!plano) desenharMapa(); return; }
    if (b.id === 'rt-desmarcar') { for (const { c } of listaPerto()) if (est.fixas.includes(c.id)) marcar(c.id, false); return; }
    if (b.dataset.marcarN) { for (const { c } of listaPerto().slice(0, Number(b.dataset.marcarN))) marcar(c.id, true); return; }
    if (b.id === 'rt-montar-esc') { montarComEscolhidas(); return; }
    if (b.dataset.daqui) { est.partida = pontoAero(aeroPorIata.get(b.dataset.daqui)); est.tirar = []; guardar(); desenharForm(); if (!plano) desenharMapa(); el.querySelector('#rt-viagem').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });

  // ---- formulário da viagem ----
  function desenharForm() {
    const o = est.opcoes, p = est.partida;
    const ehCidade = p && p.tipo === 'cidade';
    const opAero = (sel) => `<option value="">Escolha o aeroporto…</option>${AEROPORTOS.map((a) => `<option value="${a[0]}"${sel === a[0] ? ' selected' : ''}>${esc(a[1])} (${a[0]}) · ${a[2]}</option>`).join('')}`;
    const f = el.querySelector('#rt-form');
    f.innerHTML = `
      <div class="grade g2" style="gap:12px">
        <div class="campo"><label>Onde a viagem começa</label>
          <div class="chips" id="rt-modo"><button type="button" class="btn peq${ehCidade ? '' : ' escuro'}" data-modo="aeroporto">✈ Aeroporto</button><button type="button" class="btn peq${ehCidade ? ' escuro' : ''}" data-modo="cidade">🚗 Cidade (de carro)</button></div>
          <div class="mt" id="rt-p-aero"${ehCidade ? ' hidden' : ''}><select id="rt-aero" aria-label="Aeroporto">${opAero(p && p.tipo === 'aeroporto' ? p.iata : '')}</select></div>
          <div class="mt" id="rt-p-cid"${ehCidade ? '' : ' hidden'} style="position:relative"><input type="text" id="rt-cid" placeholder="Digite a cidade, ex.: Campinas" autocomplete="off" value="${ehCidade ? esc(`${p.nome} - ${p.uf}`) : ''}" aria-label="Cidade de partida"><div class="rt-sug" id="rt-sug" hidden></div><p class="peq apagado" id="rt-cid-aero" style="margin-top:6px">${ehCidade ? textoAeroPerto(p) : ''}</p></div></div>
        <div class="campo"><label for="rt-term">Onde termina</label><select id="rt-term"><option value="mesmo"${est.termino === 'mesmo' ? ' selected' : ''}>Volta para o mesmo lugar</option><option value="outro"${est.termino === 'outro' ? ' selected' : ''}>Em outro aeroporto</option><option value="nenhum"${est.termino === 'nenhum' ? ' selected' : ''}>Não precisa voltar</option></select>
          <div class="mt" id="rt-t-aero"${est.termino === 'outro' ? '' : ' hidden'}><select id="rt-aero2" aria-label="Aeroporto da volta">${opAero(est.terminoPonto && est.terminoPonto.iata)}</select></div></div></div>
      <div class="grade g4" style="gap:12px">
        <div class="campo"><label for="rt-raio">Raio (km)</label><input type="number" id="rt-raio" min="20" max="600" step="10" value="${esc(o.raio)}"></div>
        <div class="campo"><label for="rt-ida">Dia da ida</label><input type="date" id="rt-ida" value="${esc(est.ida || '')}"><small>Opcional.</small></div>
        <div class="campo"><label for="rt-dias">Quantos dias</label><select id="rt-dias">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}"${Number(o.dias) === n ? ' selected' : ''}>${n} ${n === 1 ? 'dia' : 'dias'}</option>`).join('')}</select></div>
        <div class="campo"><label for="rt-saida">1º dia: saio às</label><input type="time" id="rt-saida" value="${esc(o.saida)}"><small>Do aeroporto, já com o carro; ou de casa.</small></div>
        <div class="campo"><label for="rt-volta">Último dia: estar de volta às</label><input type="time" id="rt-volta" value="${esc(o.voltaAte)}"><small>No aeroporto (para o voo) ou em casa.</small></div>
        <div class="campo"><label for="rt-ini">Outros dias: saio às</label><input type="time" id="rt-ini" value="${esc(o.inicioDia)}"></div>
        <div class="campo"><label for="rt-fim">Última visita termina até</label><input type="time" id="rt-fim" value="${esc(o.fimDia)}"></div>
        <div class="campo"><label for="rt-visita">Cada visita dura</label><select id="rt-visita">${[30, 45, 60, 75, 90, 120].map((n) => `<option value="${n}"${Number(o.visita) === n ? ' selected' : ''}>${R.duracao(n)}</option>`).join('')}</select></div>
        <div class="campo"><label for="rt-max">Visitas por dia (no máximo)</label><select id="rt-max">${[1, 2, 3, 4, 5, 6, 8].map((n) => `<option value="${n}"${Number(o.maxDia) === n ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="campo"><label for="rt-almoco">Almoço</label><select id="rt-almoco">${[[0, 'Sem parar para almoçar'], [45, '45 min'], [60, '1 hora'], [90, '1 h 30']].map(([n, t]) => `<option value="${n}"${Number(o.almoco) === n ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="campo"><label for="rt-dormir">Onde dormir</label><select id="rt-dormir"><option value="parar"${o.dormir !== 'base' ? ' selected' : ''}>Na cidade da última visita do dia</option><option value="base"${o.dormir === 'base' ? ' selected' : ''}>Sempre na cidade onde a viagem começa</option></select></div>
        <div class="campo"><label for="rt-prio">Escolher primeiro</label><select id="rt-prio">${Object.entries(R.PRIORIDADES).map(([k, [n]]) => `<option value="${k}"${o.prioridade === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="campo"><label for="rt-estrada">Dirigir no máximo até</label><input type="time" id="rt-estrada" value="${esc(o.limiteEstrada)}"><small>Para voltar à base à noite.</small></div>
      </div>
      <div class="campo"><label>Quem vai</label><div class="chips" id="rt-quemvai">${d.equipe.filter((p) => p.papel === 'admin').map((p) => `<label class="check" style="margin-right:10px"><input type="checkbox" value="${p.id}"${(est.quemVai.length ? est.quemVai : [ctx.perfil.id]).includes(p.id) ? ' checked' : ''}><span>${esc(primeiroNome(p.nome))}</span></label>`).join('')}</div></div>
      ${est.fixas.length ? `<div class="aviso">⭐ <b>${est.fixas.length} ${est.fixas.length === 1 ? 'escolhida' : 'escolhidas'}</b> por vocês ${est.fixas.length === 1 ? 'entra' : 'entram'} na rota: ${esc(est.fixas.map((id) => (porId().get(id) || {}).nome).filter(Boolean).slice(0, 6).join(', '))}${est.fixas.length > 6 ? '…' : ''}.
        <div class="linha mt" style="gap:10px;flex-wrap:wrap"><label class="check"><input type="checkbox" id="rt-so"${est.soEscolhidas ? ' checked' : ''}><span>Só as escolhidas (não completar com outras perto)</span></label>
        <button class="btn peq" type="button" id="rt-esc-limpar">Limpar as escolhidas</button></div></div>` : ''}
      <div class="linha"><button class="btn pri" type="submit">${plano ? 'Montar a rota de novo' : 'Montar a rota'}</button><span class="peq apagado" id="rt-msg"></span></div>`;
    const fso = f.querySelector('#rt-so');
    if (fso) fso.addEventListener('change', () => { est.soEscolhidas = fso.checked; const pso = el.querySelector('#rt-so-perto'); if (pso) pso.checked = fso.checked; guardar(); });
    const limparEsc = f.querySelector('#rt-esc-limpar');
    if (limparEsc) limparEsc.addEventListener('click', () => { est.fixas = []; est.soEscolhidas = false; guardar(); desenharForm(); desenharPerto(); desenharMapa(); });
    const modo = f.querySelector('#rt-modo');
    modo.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-modo]'); if (!b) return;
      modo.querySelectorAll('[data-modo]').forEach((x) => x.classList.toggle('escuro', x === b));
      f.querySelector('#rt-p-aero').hidden = b.dataset.modo !== 'aeroporto';
      f.querySelector('#rt-p-cid').hidden = b.dataset.modo !== 'cidade';
      if (b.dataset.modo === 'cidade') f.querySelector('#rt-cid').focus();
    });
    f.querySelector('#rt-aero').addEventListener('change', (ev) => { const a = aeroPorIata.get(ev.target.value); if (a) { est.partida = pontoAero(a); est.tirar = []; guardar(); desenharMapa(); } });
    f.querySelector('#rt-term').addEventListener('change', (ev) => { f.querySelector('#rt-t-aero').hidden = ev.target.value !== 'outro'; });
    // cidade: sugestões enquanto digita
    const inp = f.querySelector('#rt-cid'), sug = f.querySelector('#rt-sug');
    inp.addEventListener('input', () => {
      const q = R.normal(inp.value.replace(/\s-\s*[A-Za-z]{0,2}$/, ''));
      if (q.length < 2) { sug.hidden = true; return; }
      // igual primeiro, depois as que começam assim (nome mais curto antes), depois as que têm o texto no meio
      const nivel = (m) => { const n = R.normal(m[1]); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9; };
      const lista = MUNICIPIOS.filter((m) => nivel(m) < 9).sort((a, b) => nivel(a) - nivel(b) || a[1].length - b[1].length || a[1].localeCompare(b[1])).slice(0, 8);
      sug.innerHTML = lista.map((m) => `<button type="button" data-ibge="${m[0]}">${esc(m[1])} <span class="apagado">· ${m[2]}</span></button>`).join('') || '<p class="peq apagado" style="padding:6px 10px">Nenhuma cidade com esse nome.</p>';
      sug.hidden = false;
    });
    sug.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ibge]'); if (!b) return;
      const m = mun.porIbge.get(b.dataset.ibge);
      est.partida = { tipo: 'cidade', nome: m.nome, curto: `${m.nome} - ${m.uf}`, uf: m.uf, lat: m.lat, lng: m.lng, ibge: m.ibge };
      est.tirar = [];
      inp.value = `${m.nome} - ${m.uf}`; sug.hidden = true; f.querySelector('#rt-cid-aero').innerHTML = textoAeroPerto(m); guardar(); desenharMapa();
    });
    f.addEventListener('submit', (ev) => { ev.preventDefault(); lerForm(); montar(); });
  }
  function lerForm() {
    const f = el.querySelector('#rt-form');
    const v = (id) => f.querySelector(id).value;
    const modoCidade = !f.querySelector('#rt-p-cid').hidden;
    if (!modoCidade) { const a = aeroPorIata.get(v('#rt-aero')); if (a) est.partida = pontoAero(a); else if (est.partida && est.partida.tipo !== 'aeroporto') est.partida = null; }
    else if (est.partida && est.partida.tipo !== 'cidade') est.partida = null;
    est.termino = v('#rt-term');
    if (est.termino === 'outro') { const a = aeroPorIata.get(v('#rt-aero2')); est.terminoPonto = a ? pontoAero(a) : null; }
    est.ida = v('#rt-ida');
    Object.assign(est.opcoes, { raio: Number(v('#rt-raio')) || 150, dias: Number(v('#rt-dias')), saida: v('#rt-saida') || '09:30', voltaAte: v('#rt-volta') || '17:00', inicioDia: v('#rt-ini') || '08:30',
      fimDia: v('#rt-fim') || '18:00', visita: Number(v('#rt-visita')), maxDia: Number(v('#rt-max')), almoco: Number(v('#rt-almoco')), dormir: v('#rt-dormir'), prioridade: v('#rt-prio'), limiteEstrada: v('#rt-estrada') || '20:00' });
    est.quemVai = [...f.querySelectorAll('#rt-quemvai input:checked')].map((i) => i.value);
    const so = f.querySelector('#rt-so'); if (so) est.soEscolhidas = so.checked;
    el.querySelector('#rt-raio-r').value = [80, 100, 150, 200, 250, 300].includes(est.opcoes.raio) ? est.opcoes.raio : el.querySelector('#rt-raio-r').value;
    guardar();
  }

  // ---- montar a rota ----
  async function montar() {
    const msg = el.querySelector('#rt-msg');
    if (!est.partida) { avisar('Escolha o aeroporto ou a cidade onde a viagem começa.', true); return; }
    if (est.termino === 'outro' && !est.terminoPonto) { avisar('Escolha o aeroporto da volta.', true); return; }
    const raio = est.opcoes.raio;
    const ids = porId();
    const fixasC = est.fixas.map((id) => ids.get(id)).filter(Boolean);
    // "só as escolhidas": a rota usa só o que vocês marcaram; senão completa com as mais perto
    const noRaio = est.soEscolhidas && fixasC.length ? [] : R.dentroDoRaio(base.candidatos, est.partida, raio);
    for (const c of fixasC) if (!noRaio.includes(c)) noRaio.push(c);
    if (!noRaio.length) { avisar(`Nenhuma empresa de quem entra fica a até ${raio} km. Aumente o raio ou mude o filtro.`, true); return; }
    msg.textContent = 'Calculando os caminhos pelas estradas…';
    const termino = terminoAgora();
    const escolhidos = [...noRaio].sort((a, b) => (1 + b.nota) / (1 + R.distKm(est.partida, b) / 40) - (1 + a.nota) / (1 + R.distKm(est.partida, a) / 40));
    const pontos = [est.partida, ...(termino ? [termino] : []), ...escolhidos.filter((c) => est.fixas.includes(c.id)), ...escolhidos];
    const matriz = await matrizRuas(pontos);
    const fator = R.calibrar(matriz, pontos);
    const viagem = R.fazerViagem(matriz, fator);
    const p = R.planejar({ partida: est.partida, termino, base: est.partida, candidatos: noRaio, opcoes: est.opcoes, viagem, fixas: est.fixas, tirar: est.tirar });
    msg.textContent = '';
    if (p.erro) { avisar(p.erro, true); return; }
    plano = { ...p, noRaio, porRuas: !!matriz, criadoAgora: true };
    desenharResultado();
    el.querySelector('#rt-resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- resultado ----
  const datas = () => R.datasDaViagem(est.ida, Number(est.opcoes.dias) || 1, feriadoDe);
  const dataDoDia = (i) => (datas()[i] || null);
  const statusDe = (id) => ((rota && rota.paradas && rota.paradas[id]) || { status: 'a_marcar' });
  const fichaDe = (pp) => { const c = porId().get(pp.id); if (c) return c; const e = empresaPorId.get(pp.id) || {}; return { ...pp, ...e, nome: e.nome || pp.nome, cidade: e.cidade || pp.cidade, uf: e.uf || pp.uf, situacao: situacao.get(pp.id) || 'nunca', nota: 0, precisao: 'cidade' }; };
  const nomeLugar = (p) => (!p ? '' : p.tipo === 'aeroporto' || p.tipo === 'cidade' || p.tipo === 'lugar' ? (p.curto || p.nome) : `${p.cidade || p.nome}${p.uf ? `/${p.uf}` : ''}`);
  const cidadeDe = (p) => (!p ? '' : p.id ? `${p.cidade || ''}` : (p.tipo === 'aeroporto' ? (p.curto || p.nome).replace(/ \(.*$/, '') : p.nome));

  function desenharResultado() {
    const caixaRes = el.querySelector('#rt-resultado');
    if (!plano) { caixaRes.innerHTML = ''; desenharMapa(); return; }
    if (el.querySelector('#rt-perto #rt-mapa')) desenharPerto();          // com rota, o mapa fica só no resultado
    // um elemento novo a cada desenho: os cliques não se acumulam
    const alvo = document.createElement('div');
    caixaRes.replaceChildren(alvo);
    const pl = plano;
    const ds = datas();
    const avisosData = ds.filter((x) => x.aviso).map((x) => `${SEMANA[x.sem]} ${dataBR(x.dia).slice(0, 5)} é ${x.aviso}`);
    const fora = (pl.foraDoPlano || []).map((x) => (typeof x === 'string' ? porId().get(x) : x)).filter(Boolean);
    const naoCouberam = (pl.naoCouberam || []).map((x) => (typeof x === 'string' ? porId().get(x) : x)).filter(Boolean);
    const pontosDoDia = (dia) => [dia.de, ...dia.itens.filter((i) => i.tipo === 'visita').map((i) => i.parada), ...(dia.pernoite ? [dia.pernoite] : dia.chegou ? [terminoAgora() || dia.de] : [])];
    const gm = (p) => (p.id ? R.enderecoDe(fichaDe(p)) : `${p.lat},${p.lng}`);
    const salvo = !!rota && !pl.criadoAgora;
    alvo.innerHTML = `
      <div class="grade g4 mt2">
        <div class="cartao numero destaque"><b>${pl.visitas}</b><span>${pl.visitas === 1 ? 'visita' : 'visitas'}</span></div>
        <div class="cartao numero"><b>${pl.dias.length}</b><span>${pl.dias.length === 1 ? 'dia' : 'dias'}</span></div>
        <div class="cartao numero"><b>${Math.round(pl.km).toLocaleString('pt-BR')} km</b><span>de carro</span></div>
        <div class="cartao numero"><b>${R.duracao(pl.minCarro)}</b><span>dirigindo</span></div></div>
      <div class="cartao">
        <div class="linha" style="flex-wrap:wrap;gap:8px"><div style="flex:1;min-width:240px">
          ${rota ? `<h3>${esc(rota.nome)}</h3>` : '<h3>A rota</h3>'}
          <p class="peq apagado">Saindo de <b>${esc(nomeLugar(est.partida))}</b>${est.ida ? ` em ${dataBR(est.ida)}` : ''}, raio de ${est.opcoes.raio} km: ${(pl.noRaio || []).length || '—'} empresas no raio, ${pl.visitas} na rota.
          ${pl.porRuas === false ? ' Tempos de carro estimados (o mapa das estradas não respondeu agora).' : ' Tempos de carro pelas estradas, com uma folga para estacionar.'}</p></div>
          <div class="linha" style="gap:6px;flex-wrap:wrap">${falta94 ? '' : `<button class="btn pri" type="button" id="rt-salvar">${rota ? 'Salvar as mudanças' : 'Salvar a rota'}</button>`}
            <button class="btn" type="button" id="rt-excel">Baixar em Excel</button><button class="btn" type="button" id="rt-imprimir">Imprimir</button></div></div>
        ${avisosData.length ? `<div class="aviso mt">Atenção: ${esc(avisosData.join('; '))}. Muitas cooperativas não abrem nesses dias.</div>` : ''}
        ${naoCouberam.length ? `<div class="aviso mt">Não couberam nos dias e horários: ${esc(naoCouberam.map((c) => c.nome).join(', '))}. Aumente os dias, tire outra visita ou mude os horários.</div>` : ''}
        ${salvo ? '<p class="peq mt">Esta é a rota salva. Para refazer com as mesmas opções (as visitas marcadas continuam), aperte <b>Montar a rota de novo</b> lá em cima.</p>' : ''}</div>
      <div class="rt-mapa-caixa"><div id="rt-mapa"></div></div>
      ${pl.dias.map((dia, i) => {
        const dt = ds[i];
        const cor = CORES[i % CORES.length];
        const vis = dia.itens.filter((it) => it.tipo === 'visita');
        const linhas = [`<li class="rt-ponto"><b class="rt-hora">${R.hhmm(dia.inicio)}</b><span>${i === 0 ? '🛫' : '🏨'} Saída ${i === 0 ? `de ${esc(nomeLugar(dia.de))}` : `do hotel em ${esc(cidadeDe(dia.de))}`}</span></li>`];
        let n = 0;
        for (const it of dia.itens) {
          if (it.tipo === 'viagem') linhas.push(`<li class="rt-carro"><span>🚗 ${it.km} km · ${R.duracao(it.min)}</span></li>`);
          else if (it.tipo === 'almoco') linhas.push(`<li class="rt-ponto"><b class="rt-hora">${R.hhmm(it.hora)}</b><span>🍽 Almoço ${it.naEstrada || !it.onde ? 'no caminho' : `em ${esc(cidadeDe(it.onde))}`} (${R.duracao(it.min)})</span></li>`);
          else if (it.tipo === 'visita') { n++; linhas.push(htmlVisita(it, fichaDe(it.parada), n, dt, cor)); }
        }
        if (dia.pernoite) linhas.push(`<li class="rt-ponto"><b class="rt-hora">${R.hhmm(dia.fim)}</b><span>🛏 Dormir em <b>${esc(cidadeDe(dia.pernoite))}</b></span></li>`);
        else if (dia.chegou) linhas.push(`<li class="rt-ponto"><b class="rt-hora">${R.hhmm(dia.fim)}</b><span>🛬 Chegada em ${esc(nomeLugar(terminoAgora() || est.partida))}</span></li>`);
        else linhas.push(`<li class="rt-ponto"><b class="rt-hora">${R.hhmm(dia.fim)}</b><span>Fim do dia</span></li>`);
        return `<div class="cartao rt-dia" style="border-left:6px solid ${cor}">
          <div class="linha" style="flex-wrap:wrap;gap:8px"><h3 style="flex:1">Dia ${i + 1}${dt ? ` · ${SEMANA[dt.sem]} ${dataBR(dt.dia).slice(0, 5)}` : ''}</h3>
            <span class="peq apagado">${vis.length} ${vis.length === 1 ? 'visita' : 'visitas'} · ${Math.round(dia.km)} km · ${R.duracao(dia.minCarro)} de carro</span>
            <a class="btn peq" target="_blank" rel="noopener" href="${esc(R.linkGoogleDia(pontosDoDia(dia).map(gm)))}">Abrir o dia no Google Maps</a></div>
          ${dt && dt.aviso ? `<div class="aviso mt">${esc(SEMANA[dt.sem])} ${dataBR(dt.dia).slice(0, 5)} é ${esc(dt.aviso)}.</div>` : ''}
          <ol class="rt-linha">${linhas.join('')}</ol></div>`;
      }).join('')}
      ${fora.length ? `<div class="cartao"><h3>Ficaram de fora (${fora.length})</h3><p class="peq apagado">Dentro do raio, mas não couberam nos dias e horários. As de maior nota primeiro. <b>Incluir</b> põe na rota e refaz.</p>
        <div class="tabela"><table><thead><tr><th>Empresa</th><th>Cidade</th><th>Distância</th><th>Nota</th><th>Situação</th><th></th></tr></thead><tbody>
        ${fora.map((c, i) => `<tr${i >= 12 ? ' hidden data-mais' : ''}><td><a href="#/vendas/empresa/${c.id}">${esc(c.nome)}</a><div class="peq apagado">${esc([c.sistema, c.porte].filter(Boolean).join(' · '))}</div></td><td>${esc(c.cidade || '')}/${esc(c.uf || '')}</td>
          <td>${Math.round(R.distKm(est.partida, c))} km</td><td>${c.nota}</td><td>${seloSituacao(c.situacao)}</td><td><button class="btn peq" type="button" data-incluir="${c.id}">Incluir</button></td></tr>`).join('')}</tbody></table></div>
        ${fora.length > 12 ? `<button class="btn peq mt" type="button" id="rt-ver-fora">Ver todas as ${fora.length}</button>` : ''}</div>` : ''}
      ${est.tirar.length ? `<p class="peq apagado mt">Tiradas desta rota: ${esc(est.tirar.map((id) => (porId().get(id) || empresaPorId.get(id) || {}).nome).filter(Boolean).join(', '))}. <button class="btn peq" type="button" id="rt-devolver">Devolver todas</button></p>` : ''}`;
    ligarResultado(alvo);
    desenharMapa();
  }
  function htmlVisita(it, c, n, dt, cor) {
    const st = statusDe(c.id);
    const dest = R.enderecoDe(c);
    const op = c.op;
    const fone = c.telefone ? `📞 <a href="tel:${esc(limparFone(c.telefone))}">${esc(c.telefone)}</a>` : '<span class="apagado">sem telefone no cadastro</span>';
    return `<li class="rt-visita"><b class="rt-hora">${R.hhmm(it.chegada)}<br><span class="apagado">${R.hhmm(it.saida)}</span></b>
      <div><div class="linha" style="gap:6px;flex-wrap:wrap"><span class="rt-num" style="background:${cor}">${n}</span><a href="#/vendas/empresa/${c.id}"><b>${esc(c.nome)}</b></a>${est.fixas.includes(c.id) ? ' <span class="selo">⭐ escolhida</span>' : ''}
        ${rota ? `<span class="selo ${STATUS[st.status][1]}">${STATUS[st.status][0]}${st.quando ? ` · ${dataBR(st.quando).slice(0, 5)} ${new Date(st.quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}` : ''}</span>` : ''}</div>
        <div class="peq apagado">${esc([`${c.cidade || ''}/${c.uf || ''}`, c.sistema, c.porte].filter(Boolean).join(' · '))} · ${seloSituacao(c.situacao || 'nunca')}${op && op.etapa ? ` · ${esc(NOME_ETAPA[op.etapa] || op.etapa)}` : ''}${c.nota ? ` · nota ${c.nota}` : ''}</div>
        <div class="peq">${c.endereco ? esc(`${c.endereco}${c.cep ? ` · CEP ${c.cep}` : ''}`) : '<span class="apagado">Sem o endereço da sede no cadastro: o ponto no mapa é o centro da cidade.</span>'} · ${fone}</div>
        <div class="linha mt" style="gap:6px;flex-wrap:wrap">
          <a class="btn peq" target="_blank" rel="noopener" href="${esc(R.linkGoogle(dest))}">Google Maps</a><a class="btn peq" target="_blank" rel="noopener" href="${esc(R.linkWaze(c.endereco ? dest : null, c))}">Waze</a>
          ${falta94 ? '' : `<button class="btn peq pri" type="button" data-marcar="${c.id}" data-dia="${dt ? dt.dia : ''}" data-hora="${R.hhmm(it.chegada)}">${st.status === 'marcada' || st.status === 'aguardando' ? 'Mudar a marcação' : 'Marcar a visita'}</button>
          <button class="btn peq" type="button" data-foi="${c.id}">Como foi a visita</button>`}
          ${botaoBuscarRh(empresaPorId.get(c.id) || c)}
          <button class="btn peq" type="button" data-tirar="${c.id}" title="Tirar da rota e refazer">Tirar</button></div></div></li>`;
  }
  function ligarResultado(alvo) {
    alvo.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.incluir) { est.fixas = [...new Set([...est.fixas, b.dataset.incluir])]; est.tirar = est.tirar.filter((x) => x !== b.dataset.incluir); lerForm(); return montar(); }
      if (b.dataset.tirar) {
        const st = statusDe(b.dataset.tirar).status;
        if ((st === 'marcada' || st === 'visitada') && !confirm('Esta visita já está marcada. Tirar da rota mesmo assim? (A marcação continua na oportunidade.)')) return;
        est.tirar = [...new Set([...est.tirar, b.dataset.tirar])]; est.fixas = est.fixas.filter((x) => x !== b.dataset.tirar); lerForm(); return montar();
      }
      if (b.id === 'rt-ver-fora') { alvo.querySelectorAll('[data-mais]').forEach((x) => { x.hidden = false; }); b.remove(); return; }
      if (b.id === 'rt-devolver') { est.tirar = []; lerForm(); return montar(); }
      if (b.id === 'rt-salvar') return salvar();
      if (b.id === 'rt-excel') return excel();
      if (b.id === 'rt-imprimir') return imprimir();
      if (b.dataset.marcar) { const id = await garantirSalva(); if (id) janelaMarcar(fichaDe({ id: b.dataset.marcar }), b.dataset.dia, b.dataset.hora); return; }
      if (b.dataset.foi) { const id = await garantirSalva(); if (id) comoFoi(fichaDe({ id: b.dataset.foi })); }
    });
  }

  // ---- mapa ----
  // Sem rota: mostra a busca (o lugar, as empresas em volta, os aeroportos perto) ou o raio da partida. Com rota: os dias.
  // As escolhidas aparecem sempre com estrela.
  async function desenharMapa() {
    const caixa = el.querySelector('#rt-mapa');
    if (!caixa) { if (mapa) { mapa.remove(); mapa = null; } return; }
    let L;
    try { L = await carregarLeaflet(); } catch (e) { caixa.innerHTML = `<p class="apagado" style="padding:14px">${esc(e.message)}</p>`; return; }
    if (mapa) { mapa.remove(); mapa = null; }
    if (!el.isConnected || !caixa.isConnected) return;
    mapa = L.map(caixa, { scrollWheelZoom: false });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { attribution: '© OpenStreetMap · © CARTO', subdomains: 'abcd', maxZoom: 18 }).addTo(mapa);
    const limites = [];
    const pl = plano;
    const naRota = new Set(pl ? pl.dias.flatMap((dd) => dd.itens.filter((i) => i.tipo === 'visita').map((i) => i.parada.id)) : []);
    const escolhidas = new Set(est.fixas);
    const raio = Number(est.opcoes.raio) || 150;
    const pb = !pl && est.busca ? pontoDaBusca() : null;
    const popup = (c) => `<b>${esc(c.nome)}</b><br>${esc(c.cidade || '')}/${esc(c.uf || '')}${c.sistema ? ` · ${esc(c.sistema)}` : ''}<br>Nota ${c.nota}`
      + (pl ? `<br><button type="button" class="btn peq" data-incluir="${c.id}" style="margin-top:6px">Incluir na rota</button>`
        : `<br><button type="button" class="btn peq" data-escolher="${c.id}" style="margin-top:6px">${escolhidas.has(c.id) ? 'Tirar das escolhidas' : '⭐ Escolher para visitar'}</button>`);
    const pinoAero = (a) => L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'rt-pino', html: '<span class="rt-aero">✈</span>', iconSize: [24, 24] }) })
      .bindPopup(`<b>✈ ${esc(a.nome)} (${a.iata})</b>${a.km != null ? `<br>${Math.round(a.km)} km do lugar procurado` : ''}`).addTo(mapa);
    // partida e raio (com rota, ou sem busca)
    if (est.partida && (pl || !est.busca)) {
      L.circle([est.partida.lat, est.partida.lng], { radius: raio * 1000, color: '#0E3B44', weight: 1, fillOpacity: 0.04, dashArray: '5 5' }).addTo(mapa);
      L.marker([est.partida.lat, est.partida.lng], { icon: L.divIcon({ className: 'rt-pino', html: `<span class="rt-base">${est.partida.tipo === 'aeroporto' ? '✈' : '★'}</span>`, iconSize: [30, 30] }) })
        .bindPopup(`<b>${esc(nomeLugar(est.partida))}</b>`).addTo(mapa);
      limites.push([est.partida.lat, est.partida.lng]);
    }
    // o lugar procurado: ponto, raio e aeroportos perto
    let emVolta = null;
    if (!pl && est.busca) {
      if (pb) {
        L.circle([pb.lat, pb.lng], { radius: raio * 1000, color: '#9C7D4C', weight: 1, fillOpacity: 0.04, dashArray: '5 5' }).addTo(mapa);
        if (est.busca.tipo === 'cidade') L.marker([pb.lat, pb.lng], { icon: L.divIcon({ className: 'rt-pino', html: '<span class="rt-base">📍</span>', iconSize: [30, 30] }) }).bindPopup(`<b>${esc(pb.nome)}</b>`).addTo(mapa);
        limites.push([pb.lat, pb.lng]);
        const aeros = R.aeroportosPerto(pb, AEROPORTOS);
        aeros.forEach((a) => pinoAero(a));
        limites.push([aeros[0].lat, aeros[0].lng]);
        emVolta = listaPerto().map((x) => x.c);
        if (est.busca.tipo === 'empresa') emVolta.push(pb);
      } else if (est.busca.tipo === 'uf') {
        emVolta = listaPerto().map((x) => x.c);
        AEROPORTOS.filter((a) => a[2] === est.busca.uf).forEach((a) => pinoAero({ iata: a[0], nome: a[1], lat: a[3], lng: a[4] }));
      }
    }
    const lista = emVolta || (est.partida ? R.dentroDoRaio(base.candidatos, est.partida, raio * 1.4) : base.candidatos);
    // escolhidas que não estão na lista (outro filtro, longe) também aparecem
    const ids = porId();
    const todasNoMapa = [...lista, ...est.fixas.map((id) => ids.get(id)).filter((c) => c && !lista.includes(c))];
    for (const c of todasNoMapa) {
      if (naRota.has(c.id)) continue;
      if (escolhidas.has(c.id)) {
        L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'rt-pino', html: `<span class="rt-esc${pl ? ' fora' : ''}">⭐</span>`, iconSize: [26, 26] }), zIndexOffset: 500 })
          .bindPopup(`${pl ? '<b>⭐ Escolhida, mas não coube na rota</b><br>' : '<b>⭐ Escolhida</b><br>'}${popup(c)}`).addTo(mapa);
        if (!pl) limites.push([c.lat, c.lng]);
      } else {
        L.circleMarker([c.lat, c.lng], { radius: 5, color: '#6b7a80', weight: 1, fillColor: '#9aa7ac', fillOpacity: 0.8 }).bindPopup(popup(c)).addTo(mapa);
        if (!pl && (est.busca || est.partida)) limites.push([c.lat, c.lng]);
      }
    }
    if (!est.partida && !pl && !est.busca) for (const c of lista) limites.push([c.lat, c.lng]);
    if (pl) {
      pl.dias.forEach((dia, i) => {
        const cor = CORES[i % CORES.length];
        let n = 0;
        const pts = [dia.de, ...dia.itens.filter((it) => it.tipo === 'visita').map((it) => it.parada)];
        if (dia.pernoite) pts.push(dia.pernoite); else if (dia.chegou) pts.push(terminoAgora() || est.partida);
        const tracejado = L.polyline(pts.map((p) => [p.lat, p.lng]), { color: cor, weight: 3, opacity: 0.55, dashArray: '6 6' }).addTo(mapa);
        caminho(pts).then((r) => { if (r && mapa) { tracejado.remove(); L.polyline(r.linha, { color: cor, weight: 4, opacity: 0.85 }).addTo(mapa); } });
        for (const it of dia.itens.filter((x) => x.tipo === 'visita')) {
          n++;
          const c = fichaDe(it.parada);
          const esc1 = escolhidas.has(c.id);
          L.marker([it.parada.lat, it.parada.lng], { icon: L.divIcon({ className: 'rt-pino', html: `<span class="${esc1 ? 'rt-escolhida' : ''}" style="background:${cor}">${n}</span>`, iconSize: [26, 26] }) })
            .bindPopup(`<b>Dia ${i + 1} · ${R.hhmm(it.chegada)}</b>${esc1 ? ' ⭐ escolhida' : ''}<br>${esc(c.nome)}<br>${esc(c.cidade || '')}/${esc(c.uf || '')}`).addTo(mapa);
          limites.push([it.parada.lat, it.parada.lng]);
        }
      });
    }
    if (limites.length > 1) mapa.fitBounds(limites, { padding: [30, 30], maxZoom: 11 });
    else if (limites.length === 1) mapa.setView(limites[0], 9);
    else mapa.setView([-15.8, -50], 4);
    caixa.onclick = (ev) => {
      const b = ev.target.closest('[data-incluir], [data-escolher]'); if (!b) return;
      if (b.dataset.escolher) { mapa.closePopup(); marcar(b.dataset.escolher, !est.fixas.includes(b.dataset.escolher)); return; }
      est.fixas = [...new Set([...est.fixas, b.dataset.incluir])]; est.tirar = est.tirar.filter((x) => x !== b.dataset.incluir); lerForm(); montar();
    };
  }

  // ---- salvar ----
  const nomePadrao = () => `${(est.partida && (est.partida.tipo === 'aeroporto' ? est.partida.curto.replace(/ \(.*$/, '') : est.partida.nome)) || 'Rota'}${est.ida ? ` · ${dataBR(est.ida).slice(0, 5)}` : ''} (${plano.dias.length} ${plano.dias.length === 1 ? 'dia' : 'dias'})`;
  function corpoDaRota(nome) {
    const guardado = plano.criadoAgora ? R.planoParaGuardar(plano) : rota.plano;
    return { nome, ida: est.ida || null, partida: est.partida, termino: terminoAgora(), quem_vai: est.quemVai.length ? est.quemVai : [ctx.perfil.id],
      opcoes: { opcoes: est.opcoes, filtros: est.filtros, termino: est.termino, fixas: est.fixas, tirar: est.tirar, busca: est.busca, soEscolhidas: est.soEscolhidas }, plano: guardado, atualizado_em: new Date().toISOString() };
  }
  async function salvar(semPerguntar = false) {
    if (!plano) return null;
    let nome = rota ? rota.nome : nomePadrao();
    if (!semPerguntar) { const n = prompt('Nome da rota:', nome); if (n === null) return null; nome = n.trim() || nome; }
    const corpo = corpoDaRota(nome);
    const r = rota ? await sb.from('rotas_visita').update(corpo).eq('id', rota.id).select('*').single() : await sb.from('rotas_visita').insert(corpo).select('*').single();
    if (r.error) { avisar(faltaScript(r.error) ? 'Falta rodar o script 94 no Supabase para salvar as rotas.' : explicarErro(r.error), true); return null; }
    const novo = !rota;
    rota = r.data; est.rotaId = rota.id; est.nome = rota.nome;
    plano = { ...plano, criadoAgora: false };
    const i = rotas.findIndex((x) => x.id === rota.id); if (i >= 0) rotas[i] = rota; else rotas.unshift(rota);
    avisar(novo ? 'Rota salva.' : 'Mudanças salvas.');
    if (novo) history.replaceState(null, '', `#/vendas/rotas/${rota.id}`);
    desenharSalvas(); desenharResultado();
    return rota.id;
  }
  async function garantirSalva() {
    if (rota && !plano.criadoAgora) return rota.id;
    return salvar(true);
  }
  async function gravarParada(id, dados) {
    const paradas = { ...(rota.paradas || {}), [id]: { ...dados, por: ctx.perfil.id, em: new Date().toISOString() } };
    const r = await sb.from('rotas_visita').update({ paradas, atualizado_em: new Date().toISOString() }).eq('id', rota.id);
    if (r.error) { avisar(explicarErro(r.error), true); return false; }
    rota.paradas = paradas;
    return true;
  }

  // ---- marcar a visita ----
  async function garantirOportunidade(c) {
    if (c.op) return c.op;
    const corpo = { empresa_id: c.id, titulo: 'Prospecção presencial', etapa: 'prospectar', origem: 'Lista de prospecção', responsavel_id: ctx.perfil.id, lista: c.situacao === 'ex_cliente' ? 'Clientes inativos' : null };
    const r = await sb.from('oportunidades').insert(corpo).select('*').single();
    if (r.error) throw r.error;
    c.op = r.data; d.oportunidades.push(r.data);
    return r.data;
  }
  function janelaMarcar(c, dia, hora) {
    const st = statusDe(c.id);
    const contatos = d.contatos.filter((x) => x.empresa_id === c.id && x.ativo !== false);
    const fones = [...(c.telefone ? [{ nome: 'Telefone da cooperativa', fone: c.telefone }] : []), ...contatos.filter((x) => limparFone(x.whatsapp).length >= 10).map((x) => ({ nome: `${x.nome}${x.cargo ? ` (${x.cargo})` : ''}`, fone: x.whatsapp }))];
    const quandoPadrao = st.quando ? new Date(st.quando).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T') : dia ? `${dia}T${hora || '09:00'}` : '';
    const texto = R.mensagemVisita({ quem: primeiroNome(ctx.perfil.nome), empresa: c.nome, cidade: c.cidade || 'sua cidade', dia: dia || null, hora });
    const html = `<form id="f-mv" class="grade" style="gap:12px" novalidate>
      <p><b>${esc(c.nome)}</b> · ${esc(c.cidade || '')}/${esc(c.uf || '')}<br><span class="peq apagado">${esc(c.endereco || 'Endereço da sede ainda não está no cadastro')}</span></p>
      <div class="campo"><label for="mv-texto">Mensagem para marcar</label><textarea id="mv-texto" style="min-height:130px">${esc(texto)}</textarea><small>Confira e ajuste antes de mandar. O WhatsApp abre com o texto pronto; quem aperta enviar é você.</small></div>
      <div class="grade" style="gap:6px">${fones.length ? fones.map((x, i) => `<div class="linha" style="gap:6px;flex-wrap:wrap"><span class="peq" style="flex:1;min-width:180px">${esc(x.nome)}: <b>${esc(x.fone)}</b></span>
        <a class="btn peq" href="tel:${esc(limparFone(x.fone))}">📞 Ligar</a><button class="btn peq" type="button" data-zap="${i}">WhatsApp</button></div>`).join('') : '<p class="peq apagado">Nenhum telefone no cadastro. Coloque o telefone na ficha da empresa ou num contato.</p>'}
        <button class="btn peq" type="button" id="mv-copiar" style="justify-self:start">Copiar a mensagem</button></div>
      <fieldset class="grade" style="gap:6px;border:0;padding:0;margin:0"><legend class="peq" style="margin-bottom:6px"><b>Como ficou?</b></legend>
        <label class="check"><input type="radio" name="mv-res" value="marcada"${st.status === 'marcada' ? ' checked' : ''}><span>Visita marcada <span class="apagado">→ entra no Meu dia e na agenda</span></span></label>
        <label class="check"><input type="radio" name="mv-res" value="aguardando"${st.status !== 'marcada' && st.status !== 'recusou' ? ' checked' : ''}><span>Pedi, estou esperando a resposta</span></label>
        <label class="check"><input type="radio" name="mv-res" value="recusou"${st.status === 'recusou' ? ' checked' : ''}><span>Não deu (não quiseram ou não podem nesse dia)</span></label></fieldset>
      <div class="grade g2" style="gap:10px" id="mv-marcada"><div class="campo"><label for="mv-quando">Dia e hora da visita</label><input type="datetime-local" id="mv-quando" value="${esc(quandoPadrao)}"></div>
        <div class="campo"><label for="mv-com">Com quem</label><select id="mv-com"><option value="">—</option>${contatos.map((x) => `<option value="${x.id}">${esc(x.nome)}${x.cargo ? ` (${esc(x.cargo)})` : ''}</option>`).join('')}</select></div></div>
      <div class="campo"><label for="mv-obs">Observação</label><input type="text" id="mv-obs" maxlength="300" placeholder="Ex.: falar com a Ana do RH; levar material impresso" value="${esc(st.obs || '')}"></div>
      <div class="linha"><button class="btn pri" type="submit">Salvar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
    const j = janela(`Marcar a visita · ${c.nome}`, html, { largura: 640 });
    const f = j.corpo.querySelector('#f-mv');
    const res = () => (f.querySelector('input[name="mv-res"]:checked') || {}).value;
    const mostrar = () => { f.querySelector('#mv-marcada').hidden = res() !== 'marcada'; };
    f.addEventListener('change', mostrar); mostrar();
    f.querySelectorAll('[data-zap]').forEach((b) => b.addEventListener('click', () => window.open(linkWhats(fones[Number(b.dataset.zap)].fone, f.querySelector('#mv-texto').value), '_blank', 'noopener')));
    f.querySelector('#mv-copiar').addEventListener('click', async () => { try { await navigator.clipboard.writeText(f.querySelector('#mv-texto').value); avisar('Mensagem copiada.'); } catch (_) { avisar('Não deu para copiar. Selecione o texto e copie.', true); } });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const r = res(), obs = f.querySelector('#mv-obs').value.trim();
      const valor = f.querySelector('#mv-quando').value;
      const quando = r === 'marcada' && valor ? new Date(`${valor}:00-03:00`).toISOString() : null;
      if (r === 'marcada' && !quando) { avisar('Escolha o dia e a hora da visita.', true); return; }
      try {
        const o = await garantirOportunidade(c);
        const contato = f.querySelector('#mv-com').value || null;
        const com = contato ? (contatos.find((x) => x.id === contato) || {}).nome : '';
        const quandoTxt = quando ? `${dataBR(quando)} às ${new Date(quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}` : '';
        const texto = r === 'marcada' ? `Visita presencial marcada para ${quandoTxt}${com ? ` com ${com}` : ''} (rota "${rota.nome}").${obs ? ` ${obs}` : ''}`
          : r === 'aguardando' ? `Pedido de visita presencial${dia ? ` para ${dataBR(dia)}` : ''} (rota "${rota.nome}"): esperando a resposta.${obs ? ` ${obs}` : ''}`
            : `Visita presencial${dia ? ` de ${dataBR(dia)}` : ''} não deu (rota "${rota.nome}").${obs ? ` ${obs}` : ''}`;
        const i = await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: contato, tipo: r === 'marcada' ? 'reuniao' : 'nota', texto, quando: new Date().toISOString() });
        if (i.error) throw i.error;
        if (r === 'marcada') {
          const mud = { proximo_contato_em: quando, proximo_contato_obs: `Visita presencial em ${c.cidade || c.nome}`, proximo_contato_por: ctx.perfil.id };
          if (!o.responsavel_id) mud.responsavel_id = ctx.perfil.id;
          const u = await sb.from('oportunidades').update(mud).eq('id', o.id);
          if (u.error) throw u.error;
          Object.assign(o, mud);
          import('./agenda-dados.js').then(({ limparCache, avisarGoogle }) => { limparCache(); avisarGoogle(); });
        }
        if (!(await gravarParada(c.id, { status: r, quando, obs: obs || null }))) return;
        avisar(r === 'marcada' ? `Visita marcada para ${quandoTxt}. Já está no Meu dia e na agenda.` : 'Anotado.');
        j.fechar(); desenharSalvas(); desenharResultado();
      } catch (e) { avisar(explicarErro(e), true); }
    });
  }
  async function comoFoi(c) {
    try {
      const o = await garantirOportunidade(c);
      const contatos = d.contatos.filter((x) => x.empresa_id === c.id && x.ativo !== false);
      janelaRegistrar(ctx, o, contatos, async () => {
        if (await gravarParada(c.id, { ...statusDe(c.id), status: 'visitada' })) { desenharSalvas(); desenharResultado(); }
      }, 'apresentacao');
    } catch (e) { avisar(explicarErro(e), true); }
  }

  // ---- Excel e impressão ----
  function linhasDaRota() {
    const ds = datas(), out = [];
    plano.dias.forEach((dia, i) => {
      let n = 0;
      for (const it of dia.itens.filter((x) => x.tipo === 'visita')) {
        n++;
        const c = fichaDe(it.parada), st = statusDe(c.id);
        out.push({ Dia: i + 1, Data: ds[i] ? dataBR(ds[i].dia) : '', Ordem: n, Chegada: R.hhmm(it.chegada), 'Saída': R.hhmm(it.saida), Empresa: c.nome, Cidade: c.cidade || '', UF: c.uf || '',
          Sistema: c.sistema || '', Porte: c.porte || '', 'Situação': (c.situacao === 'ex_cliente' ? 'Cliente inativo' : c.situacao === 'ativa' ? 'Cliente ativo' : 'Nunca foi cliente'),
          Etapa: c.op ? NOME_ETAPA[c.op.etapa] || c.op.etapa : '', 'Endereço': c.endereco || '', CEP: c.cep || '', Telefone: c.telefone || '', 'E-mail': c.email || '', Nota: c.nota || 0,
          Visita: STATUS[st.status][0], 'Google Maps': R.linkGoogle(R.enderecoDe(c)) });
      }
    });
    return out;
  }
  async function excel() {
    let XLSX;
    try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhasDaRota()), 'Rota');
    const resumo = plano.dias.map((dia, i) => ({ Dia: i + 1, Data: datas()[i] ? dataBR(datas()[i].dia) : '', 'Sai de': nomeLugar(dia.de), 'Saída': R.hhmm(dia.inicio), Visitas: dia.visitas,
      'Km de carro': Math.round(dia.km), 'Horas de carro': R.duracao(dia.minCarro), 'Termina': R.hhmm(dia.fim), 'Dorme em': dia.pernoite ? cidadeDe(dia.pernoite) : '' }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumo), 'Dias');
    const fora = (plano.foraDoPlano || []).map((x) => (typeof x === 'string' ? porId().get(x) : x)).filter(Boolean);
    if (fora.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fora.map((c) => ({ Empresa: c.nome, Cidade: c.cidade, UF: c.uf, Sistema: c.sistema || '', 'Distância (km)': Math.round(R.distKm(est.partida, c)), Nota: c.nota, Telefone: c.telefone || '' }))), 'Ficaram de fora');
    XLSX.writeFile(wb, `Rota de visitas ${(rota ? rota.nome : nomePadrao()).replace(/[^\p{L}\p{N} .-]/gu, '')}.xlsx`);
  }
  function imprimir() {
    const w = window.open('', '_blank');
    if (!w) { avisar('O navegador bloqueou a janela. Libere as janelas deste site e tente de novo.', true); return; }
    const ds = datas();
    const corpo = plano.dias.map((dia, i) => {
      const itens = dia.itens.map((it) => {
        if (it.tipo === 'viagem') return `<li class="c">🚗 ${it.km} km · ${R.duracao(it.min)}</li>`;
        if (it.tipo === 'almoco') return `<li><b>${R.hhmm(it.hora)}</b> Almoço ${it.naEstrada || !it.onde ? 'no caminho' : `em ${esc(cidadeDe(it.onde))}`}</li>`;
        const c = fichaDe(it.parada);
        return `<li class="v"><b>${R.hhmm(it.chegada)} a ${R.hhmm(it.saida)}</b> <b>${esc(c.nome)}</b> · ${esc(c.cidade || '')}/${esc(c.uf || '')}<br><span>${esc(c.endereco || '')}${c.telefone ? ` · ${esc(c.telefone)}` : ''}</span></li>`;
      }).join('');
      return `<h2>Dia ${i + 1}${ds[i] ? ` · ${SEMANA[ds[i].sem]} ${dataBR(ds[i].dia)}` : ''}</h2><p>Saída às ${R.hhmm(dia.inicio)} de ${esc(nomeLugar(dia.de))} · ${Math.round(dia.km)} km · ${R.duracao(dia.minCarro)} de carro</p><ol>${itens}</ol>
        <p>${dia.pernoite ? `Dormir em <b>${esc(cidadeDe(dia.pernoite))}</b>` : dia.chegou ? `Chegada às ${R.hhmm(dia.fim)} em ${esc(nomeLugar(terminoAgora() || est.partida))}` : ''}</p>`;
    }).join('');
    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(rota ? rota.nome : nomePadrao())}</title>
      <style>body{font:13px/1.45 Inter,Arial,sans-serif;color:#0A1A1F;margin:24px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 4px;border-bottom:2px solid #0E3B44;padding-bottom:3px}ol{padding-left:18px;margin:6px 0}li{margin:4px 0}li.c{list-style:none;color:#667;font-size:12px}li.v span{color:#556}p{margin:4px 0}@media print{h2{break-after:avoid}li{break-inside:avoid}}</style></head>
      <body><h1>${esc(rota ? rota.nome : nomePadrao())}</h1><p>${plano.visitas} visitas · ${Math.round(plano.km)} km · ${R.duracao(plano.minCarro)} de carro</p>${corpo}<script>window.print()<\/script></body></html>`);
    w.document.close();
  }

  // ---- começo ----
  desenharSalvas();
  desenharBase();
  desenharForm();
  if (rota && rota.plano && rota.plano.dias) {
    plano = { ...rota.plano, criadoAgora: false, noRaio: R.dentroDoRaio(base.candidatos, est.partida, est.opcoes.raio), porRuas: true };
    desenharResultado();
  } else {
    if (!est.busca) el.querySelector('#rt-resultado').innerHTML = '<div class="rt-mapa-caixa mt2"><div id="rt-mapa"></div></div>';
    desenharMapa();
  }
}
