// Vendas → "Meu dia" (pedido da Juliana, 27/11/2026, para a pessoa nova de vendas): ao abrir a plataforma, a lista do dia
// em três partes: 1) retornos do pipeline (próximo contato vencido ou de hoje, e o que está sem próximo passo); 2) clientes
// inativos para reativar (sem compra nos últimos 6 meses; quem mais comprou primeiro); 3) prospecção de cooperativas que
// nunca compraram (as maiores e as dos estados onde a Mentorei já tem clientes primeiro). As partes 2 e 3 têm uma META POR
// DIA (configuracoes 'vendas_dia', script 84): a lista do dia fica parada (o que já foi feito hoje continua aparecendo com ✓ e
// conta na meta). "Feito" = qualquer registro no histórico hoje (ligação, tentativa, e-mail, WhatsApp, reunião, adiar).
// A situação de cada empresa vem do banco (rpc situacao_clientes, script 84) e a lista de inativos é atualizada no banco
// (rpc atualizar_clientes_inativos) uma vez por dia ao abrir esta tela, além das 8h (vendas-lembrete).
import { sb, esc, dataBR, dataHoraBR, hojeISO, avisar, explicarErro, localParaISO, isoParaLocal } from '../base.js';
import { janela, primeiroNome } from './agenda-dados.js';
import { NOME_ETAPA, noFunil, dinheiro, norm, limparFone, lerTudo, janelaEmail, janelaWhats, linkWhats, situacaoAuto, carregar, gravarOportunidade, quandoConversa } from './vendas.js';
import { janelaRoteiro } from './vendas-roteiros.js';
import { botaoBuscarRh } from '../buscar-rh.js';
import { blocoRepasses, ligarBlocoRepasses, seloRepasse, janelaPassar } from '../repasses.js';

export const LISTA_INATIVOS = 'Clientes inativos';
export const PADRAO_METAS = { inativos: 5, prospeccao: 10 };
const TZ = 'America/Sao_Paulo';
const diaDe = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ }) : '');
const somarDias = (dia, n) => { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// próximo dia útil às 9h de Brasília depois de N dias
export const diaUtilAs9 = (n) => {
  let dia = somarDias(hojeISO(), n);
  const sem = new Date(`${dia}T12:00:00Z`).getUTCDay();
  if (sem === 6) dia = somarDias(dia, 2); else if (sem === 0) dia = somarDias(dia, 1);
  return new Date(`${dia}T09:00:00-03:00`).toISOString();
};
const NAO_CONTA = new Set(['sistema', 'etapa']);
const PORTE = { 'Grande (Plena)': 2, Grande: 2, Central: 1 };       // Grande = bases do Agro e das franqueadoras

// ---------- regras puras (testáveis no Node) ----------
// Classifica as oportunidades e monta a lista do dia de uma pessoa (vazio = toda a equipe).
export function montarDia({ oportunidades, empresas, situacao, interacoes, metas, pessoa, hoje }) {
  const porOp = new Map();
  for (const i of interacoes) { if (!porOp.has(i.oportunidade_id)) porOp.set(i.oportunidade_id, []); porOp.get(i.oportunidade_id).push(i); }
  const contam = (o) => (porOp.get(o.id) || []).filter((i) => !NAO_CONTA.has(i.tipo));
  const feitoHoje = (o) => contam(o).filter((i) => diaDe(i.quando) === hoje);
  const tocadoDesde = (o, dia) => contam(o).some((i) => diaDe(i.quando) >= dia);
  // cliente passado para a pessoa (script 103) entra na lista dela na hora e continua na de quem passou até ela aceitar
  const minha = (o) => !pessoa || (o.proximo_contato_por || o.responsavel_id) === pessoa || o.repasse_para === pessoa;
  const daLista = (o) => !pessoa || !o.responsavel_id || o.responsavel_id === pessoa || o.repasse_para === pessoa;
  const vence = (o) => o.proximo_contato_em && diaDe(o.proximo_contato_em) <= hoje;
  const futuro = (o) => o.proximo_contato_em && diaDe(o.proximo_contato_em) > hoje;
  const sit = (o) => situacao.get(o.empresa_id) || 'nunca';
  const empresa = (o) => o.empresa || empresas.get(o.empresa_id) || {};

  // 1. pipeline
  const doFunil = oportunidades.filter((o) => noFunil(o) && minha(o));
  const pipeline = {
    vencidos: doFunil.filter((o) => vence(o) && !feitoHoje(o).length).sort((a, b) => a.proximo_contato_em.localeCompare(b.proximo_contato_em)),
    feitos: doFunil.filter((o) => feitoHoje(o).length),
    semPasso: doFunil.filter((o) => !o.proximo_contato_em && !feitoHoje(o).length),
  };
  // 2 e 3: listas com meta por dia
  const umaLista = (filtro, meta, ordem) => {
    const base = oportunidades.filter((o) => o.etapa === 'prospectar' && filtro(o) && daLista(o));
    const feitos = base.filter((o) => feitoHoje(o).length);
    const retornos = base.filter((o) => vence(o) && !feitoHoje(o).length).sort((a, b) => a.proximo_contato_em.localeCompare(b.proximo_contato_em));
    const semana = somarDias(hoje, -7);
    const novos = base.filter((o) => !feitoHoje(o).length && !vence(o) && !futuro(o) && !tocadoDesde(o, semana)).sort(ordem);
    const vagas = Math.max(0, meta - feitos.length - retornos.length);
    return { feitos, retornos, novos: novos.slice(0, vagas), total: base.length, restantes: novos.length, meta };
  };
  const totalNotas = (o) => Number(empresa(o).total_notas || 0);
  const inativos = umaLista((o) => o.lista === LISTA_INATIVOS && sit(o) !== 'ativa', metas.inativos,
    (a, b) => totalNotas(b) - totalNotas(a) || String(empresa(b).ultima_nota_em || '').localeCompare(String(empresa(a).ultima_nota_em || '')));
  // estados onde a Mentorei já tem ou teve clientes: as cooperativas de lá vêm primeiro
  const ufsClientes = new Set([...empresas.values()].filter((e) => e.uf && (situacao.get(e.id) || 'nunca') !== 'nunca').map((e) => e.uf));
  const nota = (o) => { const e = empresa(o); return (ufsClientes.has(e.uf) ? 2 : 0) + (PORTE[e.porte] || 0) + (e.email ? 0.5 : 0) + (e.telefone ? 0.5 : 0); };
  const prospeccao = umaLista((o) => !o.lista && sit(o) === 'nunca', metas.prospeccao,
    (a, b) => nota(b) - nota(a) || norm(empresa(a).nome).localeCompare(norm(empresa(b).nome)));
  return { pipeline, inativos, prospeccao, feitoHoje, ultimaConversa: (o) => contam(o).sort((a, b) => b.quando.localeCompare(a.quando))[0] || null, ufsClientes };
}

// Números da semana (segunda a hoje) de uma pessoa (vazio = equipe)
export function numerosDaSemana({ interacoes, oportunidades, pessoa, hoje }) {
  const d = new Date(`${hoje}T12:00:00Z`); const seg = somarDias(hoje, -((d.getUTCDay() + 6) % 7));
  const daSemana = interacoes.filter((i) => diaDe(i.quando) >= seg && !NAO_CONTA.has(i.tipo) && (!pessoa || i.por === pessoa));
  return {
    contatos: new Set(daSemana.map((i) => i.oportunidade_id)).size,
    conversas: daSemana.filter((i) => ['ligacao', 'reuniao', 'apresentacao'].includes(i.tipo)).length,
    reunioes: daSemana.filter((i) => i.tipo === 'reuniao').length,
    propostas: daSemana.filter((i) => i.tipo === 'proposta').length,
    fechadas: oportunidades.filter((o) => o.etapa === 'fechado' && diaDe(o.fechado_em) >= seg && (!pessoa || o.responsavel_id === pessoa)),
  };
}

// ---------- dados ----------
async function lerConfig() {
  const { data } = await sb.from('configuracoes').select('valor').eq('chave', 'vendas_dia').maybeSingle();
  return (data && data.valor) || { padrao: PADRAO_METAS, pessoas: {} };
}
export const metasDe = (cfg, pessoa) => ({ ...PADRAO_METAS, ...(cfg.padrao || {}), ...((cfg.pessoas || {})[pessoa] || {}) });
// a lista de clientes inativos é conferida no banco uma vez por dia por aparelho (e todo dia às 8h pelo servidor)
async function atualizarInativos() {
  const chave = 'mentorei.inativosEm';
  try { if (localStorage.getItem(chave) === hojeISO()) return null; } catch (_) { /* sem armazenamento: confere de novo */ }
  const { data, error } = await sb.rpc('atualizar_clientes_inativos');
  if (error) return null;
  try { localStorage.setItem(chave, hojeISO()); } catch (_) { /* tudo bem */ }
  return data;
}

// ---------- tela ----------
const est = { pessoa: null };
export async function abaMeuDia(ctx, el, d, recarregar) {
  el.innerHTML = '<p class="apagado">Montando a sua lista de hoje…</p>';
  const novos = await atualizarInativos();
  if (novos && (novos.novos || novos.mudaram)) Object.assign(d, await carregar());
  const desde = new Date(Date.now() - 35 * 86400e3).toISOString();
  const [rs, ri, cfg] = await Promise.all([
    sb.rpc('situacao_clientes'),
    lerTudo(() => sb.from('interacoes').select('id, oportunidade_id, tipo, texto, quando, por').gte('quando', desde).order('quando')),
    lerConfig(),
  ]);
  const situacao = new Map(((rs.error ? [] : rs.data) || []).map((s) => [s.empresa_id, s.situacao]));
  const empresas = new Map(d.empresas.map((e) => [e.id, e]));
  if (rs.error) for (const e of d.empresas) situacao.set(e.id, situacaoAuto(e.id, d));   // sem o script 84: a regra da tela
  const interacoes = ri.error ? [] : ri.data;
  if (est.pessoa === null) est.pessoa = d.equipe.some((p) => p.id === ctx.perfil.id) ? ctx.perfil.id : '';
  const hoje = hojeISO();
  const metas = metasDe(cfg, est.pessoa || 'equipe');
  const dia = montarDia({ oportunidades: d.oportunidades, empresas, situacao, interacoes, metas, pessoa: est.pessoa, hoje });
  const sem = numerosDaSemana({ interacoes, oportunidades: d.oportunidades, pessoa: est.pessoa, hoje });
  const contatosDe = (empId) => d.contatos.filter((c) => c.empresa_id === empId && c.ativo !== false);
  const nomeP = (id) => (d.equipe.find((p) => p.id === id) || {}).nome || '';

  // últimas notas dos inativos da lista (o que compraram)
  const idsInativos = [...dia.inativos.retornos, ...dia.inativos.novos, ...dia.inativos.feitos].map((o) => o.empresa_id);
  const notasDe = new Map();
  if (idsInativos.length) {
    const { data: ns } = await sb.from('notas_fiscais').select('empresa_id, emissao, valor, descricao').in('empresa_id', idsInativos).order('emissao', { ascending: false });
    for (const n of ns || []) { if (!notasDe.has(n.empresa_id)) notasDe.set(n.empresa_id, []); notasDe.get(n.empresa_id).push(n); }
  }

  const listaDoDia = [...dia.pipeline.vencidos, ...dia.inativos.retornos, ...dia.inativos.novos, ...dia.prospeccao.retornos, ...dia.prospeccao.novos];
  const feitos = dia.pipeline.feitos.length + dia.inativos.feitos.length + dia.prospeccao.feitos.length;
  const total = listaDoDia.length + feitos;
  const pct = total ? Math.round((feitos / total) * 100) : 100;
  const saudacao = new Date().toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit' }) < '12' ? 'Bom dia' : new Date().toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit' }) < '18' ? 'Boa tarde' : 'Boa noite';
  const quem = est.pessoa ? primeiroNome(nomeP(est.pessoa)) : 'equipe';
  const dataLonga = new Date(`${hoje}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  el.innerHTML = `
    <div class="cartao destaque vd-topo">
      <div class="linha" style="align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div style="flex:1;min-width:240px"><h2 style="margin:0">${saudacao}, ${esc(est.pessoa === ctx.perfil.id ? primeiroNome(ctx.perfil.nome) : quem)}!</h2>
          <p class="peq" style="margin:4px 0 0;opacity:.85">${esc(dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1))} · ${total ? `${total} ${total === 1 ? 'contato' : 'contatos'} na lista de hoje` : 'nada marcado para hoje'}</p></div>
        <div class="linha" style="gap:8px;flex-wrap:wrap"><label class="peq" for="vd-pessoa" style="opacity:.85">Lista de</label>
          <select id="vd-pessoa" aria-label="Lista de quem" style="width:auto"><option value="">Toda a equipe</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === est.pessoa ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
          <button class="btn peq" type="button" id="vd-metas">Metas do dia</button></div></div>
      <div class="vd-progresso mt"><div class="vd-trilho" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Contatos feitos hoje"><i style="width:${pct}%"></i></div>
        <span><b>${feitos}</b> de ${total} feitos${total && feitos >= total ? ' · lista do dia concluída 🎉' : ''}</span></div>
      <div class="vd-semana mt">${[[sem.contatos, 'empresas contatadas na semana'], [sem.conversas, 'conversas'], [sem.reunioes, 'reuniões marcadas'], [sem.propostas, 'propostas'], [sem.fechadas.length, `vendas fechadas${sem.fechadas.length ? ` · ${dinheiro(sem.fechadas.reduce((a, o) => a + Number(o.valor || 0), 0))}` : ''}`]]
        .map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    </div>
    ${blocoRepasses({ repasses: d.repasses || [], eu: ctx.perfil.id, ops: d.oportunidades, nomeDe: nomeP })}
    ${secao('pipeline', '1. Retornos do pipeline', 'Clientes em conversa com o próximo contato marcado para hoje ou atrasado.', dia.pipeline.vencidos, dia.pipeline.feitos,
      dia.pipeline.vencidos.length ? '' : 'Nenhum retorno marcado para hoje.')}
    ${dia.pipeline.semPasso.length ? `<div class="cartao vd-secao"><div class="linha"><h3 style="flex:1">Sem próximo passo marcado <span class="selo alerta">${dia.pipeline.semPasso.length}</span></h3></div>
      <p class="peq apagado">Oportunidades em conversa que não têm data para o próximo contato. Marque um passo para cada uma não esfriar.</p>
      <div class="lista mt">${dia.pipeline.semPasso.slice(0, 12).map((o) => `<div class="vd-mini"><a href="#/vendas/oportunidade/${o.id}"><b>${esc((o.empresa && o.empresa.nome) || '')}</b> · ${esc(o.titulo)}</a>
        <span class="peq apagado">${NOME_ETAPA[o.etapa]}${o.valor ? ` · ${dinheiro(o.valor)}` : ''}</span><button class="btn peq" type="button" data-acao="proximo" data-op="${o.id}">📅 Marcar próximo passo</button></div>`).join('')}
      ${dia.pipeline.semPasso.length > 12 ? `<p class="peq apagado">e mais ${dia.pipeline.semPasso.length - 12} no <a href="#/vendas/pipeline">pipeline</a>.</p>` : ''}</div></div>` : ''}
    ${secao('inativos', `2. Clientes inativos para reativar <span class="peq apagado" style="font-weight:400">· meta ${metas.inativos} por dia</span>`,
      'Já compraram da Mentorei e estão sem compra há mais de 6 meses. Quem mais comprou aparece primeiro. Converse sobre o que fizeram com a gente e o que vem pela frente.',
      [...dia.inativos.retornos, ...dia.inativos.novos], dia.inativos.feitos,
      dia.inativos.total ? `Meta de hoje cumprida. Ainda há ${dia.inativos.restantes} na lista para os próximos dias.` : 'Nenhum cliente inativo na lista.', dia.inativos)}
    ${secao('prospeccao', `3. Prospecção <span class="peq apagado" style="font-weight:400">· meta ${metas.prospeccao} por dia</span>`,
      'Cooperativas e redes de franquia que nunca compraram (listas do Banco Central, do Agro e das franqueadoras). Primeiro as maiores e as dos estados onde a Mentorei já tem clientes. Peça para falar com o RH, a universidade corporativa ou a diretoria.',
      [...dia.prospeccao.retornos, ...dia.prospeccao.novos], dia.prospeccao.feitos,
      dia.prospeccao.total ? `Meta de hoje cumprida. Ainda há ${dia.prospeccao.restantes} empresas na lista.` : 'A lista de prospecção está vazia. Importe a lista em Vendas → Prospecção.', dia.prospeccao)}
    <p class="peq apagado mt">"Feito" = qualquer registro hoje no histórico (📞 Liguei, tentativa sem resposta, e-mail, WhatsApp ou ⏭ Adiar). A lista do dia não muda enquanto você trabalha: o que você fez continua aqui com ✓.</p>`;

  function secao(tipo, titulo, texto, aFazer, feitosL, vazio, info = null) {
    return `<div class="cartao vd-secao" data-secao="${tipo}"><div class="linha"><h3 style="flex:1">${titulo}</h3>
        ${info ? `<span class="peq apagado">${info.total} na lista${info.feitos.length ? ` · ${info.feitos.length} ${info.feitos.length === 1 ? 'feito' : 'feitos'} hoje` : ''}</span>` : ''}
        ${tipo === 'inativos' ? `<a class="btn peq" href="#/vendas/prospeccao" data-lista="${LISTA_INATIVOS}">Ver a lista toda</a>` : tipo === 'prospeccao' ? '<a class="btn peq" href="#/vendas/prospeccao">Ver a lista toda</a>' : '<a class="btn peq" href="#/vendas/pipeline">Abrir o pipeline</a>'}</div>
      <p class="peq apagado">${texto}</p>
      <div class="lista mt">${aFazer.map((o) => item(o, tipo)).join('') || `<p class="peq apagado">${vazio}</p>`}</div>
      ${feitosL.length ? `<details class="mt"${aFazer.length ? '' : ' open'}><summary class="peq"><b>✓ ${feitosL.length} ${feitosL.length === 1 ? 'feito' : 'feitos'} hoje</b></summary><div class="lista mt">${feitosL.map((o) => item(o, tipo, true)).join('')}</div></details>` : ''}</div>`;
  }
  function item(o, tipo, feito = false) {
    const e = o.empresa || empresas.get(o.empresa_id) || {};
    const cs = contatosDe(o.empresa_id);
    const ult = dia.ultimaConversa(o);
    const conv = !ult && d.conversas ? d.conversas.get(o.empresa_id) : null;   // conversa registrada direto na empresa (histórico)
    const fone = e.telefone ? `📞 <a href="tel:${esc(limparFone(e.telefone))}">${esc(e.telefone)}</a>` : '';
    const zap = cs.find((c) => limparFone(c.whatsapp).length >= 10);
    const pessoas = cs.slice(0, 3).map((c) => `${esc(c.nome)}${c.cargo ? ` <span class="apagado">(${esc(c.cargo)})</span>` : ''}${c.whatsapp ? ` · <a href="${linkWhats(c.whatsapp, '')}" target="_blank" rel="noopener">${esc(c.whatsapp)}</a>` : ''}`).join(' · ');
    const selo = feito ? '<span class="selo ok">✓ feito hoje</span>'
      : o.proximo_contato_em && diaDe(o.proximo_contato_em) < hoje ? `<span class="selo erro">atrasado · ${dataBR(o.proximo_contato_em)}</span>`
        : o.proximo_contato_em && diaDe(o.proximo_contato_em) === hoje ? `<span class="selo alerta">hoje · ${new Date(o.proximo_contato_em).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })}</span>`
          : tipo === 'pipeline' ? '' : (ult ? '<span class="selo neutro">tentar de novo</span>' : '<span class="selo neutro">primeiro contato</span>');
    const ns = notasDe.get(o.empresa_id) || [];
    const contexto = tipo === 'pipeline'
      ? `<div class="peq">${NOME_ETAPA[o.etapa]} · ${esc(o.titulo)}${o.valor ? ` · <b>${dinheiro(o.valor)}</b>` : ''}${o.proximo_contato_obs ? `<br>👉 <b>${esc(o.proximo_contato_obs)}</b>` : ''}</div>`
      : tipo === 'inativos'
        ? `<div class="peq">🧾 Comprou <b>${dinheiro(e.total_notas)}</b> em ${e.qtd_notas || 0} ${e.qtd_notas === 1 ? 'nota' : 'notas'} · última em ${dataBR(e.ultima_nota_em)}${ns.find((n) => n.descricao) ? `<br><span class="apagado">O que comprou por último: ${esc(ns.find((n) => n.descricao).descricao)}</span>` : ''}${o.proximo_contato_obs ? `<br>👉 <b>${esc(o.proximo_contato_obs)}</b>` : ''}</div>`
        : `<div class="peq">${esc([e.porte, e.central && `central ${e.central}`].filter(Boolean).join(' · '))}${dia.ufsClientes.has(e.uf) ? ' · <span class="selo neutro">estado com clientes da Mentorei</span>' : ''}${o.proximo_contato_obs ? `<br>👉 <b>${esc(o.proximo_contato_obs)}</b>` : ''}</div>`;
    return `<div class="vd-item${feito ? ' feito' : ''}" data-op="${o.id}">
      <div class="vd-cab"><a href="#/vendas/oportunidade/${o.id}"><b>${esc(e.nome || 'Empresa')}</b></a> ${selo}
        <span class="peq apagado">${esc([e.sistema, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).join(' · '))}</span>
        ${!est.pessoa && (o.proximo_contato_por || o.responsavel_id) ? `<span class="peq apagado">· ${esc(primeiroNome(nomeP(o.proximo_contato_por || o.responsavel_id)))}</span>` : ''}
        ${seloRepasse(o, ctx.perfil.id, nomeP)}</div>
      ${contexto}
      ${fone || e.email || pessoas ? `<div class="peq mt">${[fone, e.email ? `✉ ${esc(e.email)}` : '', pessoas ? `👤 ${pessoas}` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      ${ult ? `<div class="peq apagado mt">Último registro (${dataBR(ult.quando)}): ${esc(String(ult.texto || '').replace(/\s+/g, ' ').slice(0, 160))}</div>`
        : conv ? `<div class="peq apagado mt">💬 Última conversa registrada (${quandoConversa(conv.quando)}): ${esc(String(conv.texto || '').replace(/\s*\(planilha de controle\)\s*$/, '').replace(/\s+/g, ' ').slice(0, 160))}</div>` : ''}
      ${feito && o.proximo_contato_em && diaDe(o.proximo_contato_em) <= hoje && tipo === 'pipeline' ? '<div class="peq kb-atraso mt">⚠ Falta marcar o próximo passo.</div>' : ''}
      <div class="linha vd-acoes">
        <button class="btn peq" type="button" data-acao="roteiro" data-op="${o.id}" title="O que falar na ligação, com o nome da empresa e do contato">📋 Roteiro</button>
        <button class="btn peq${feito ? '' : ' pri'}" type="button" data-acao="liguei" data-op="${o.id}">📞 Liguei</button>
        ${zap ? `<button class="btn peq" type="button" data-acao="whats" data-op="${o.id}">💬 WhatsApp</button>` : ''}
        <button class="btn peq" type="button" data-acao="email" data-op="${o.id}">✉ E-mail</button>
        ${botaoBuscarRh(e)}
        <button class="btn peq" type="button" data-acao="proximo" data-op="${o.id}">📅 Próximo passo</button>
        ${feito ? '' : `<button class="btn peq" type="button" data-acao="adiar" data-op="${o.id}">⏭ Adiar</button>`}
        ${o.repasse_para ? '' : `<button class="btn peq" type="button" data-acao="passar" data-op="${o.id}" title="Passar este cliente para outra pessoa do time">🔁 Passar</button>`}</div></div>`;
  }

  el.querySelector('#vd-pessoa').addEventListener('change', (ev) => { est.pessoa = ev.target.value; recarregar(); });
  el.querySelector('#vd-metas').addEventListener('click', () => janelaMetas(d, cfg, est.pessoa, recarregar));
  el.querySelector('[data-lista]')?.addEventListener('click', async () => (await import('./prospeccao.js')).abrirLista(LISTA_INATIVOS));
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-acao]'); if (!b) return;
    const o = d.oportunidades.find((x) => x.id === b.dataset.op); if (!o) return;
    const cs = contatosDe(o.empresa_id);
    if (b.dataset.acao === 'liguei') return (await import('./prospeccao.js')).janelaLiguei(ctx, o, d, recarregar);
    if (b.dataset.acao === 'roteiro') return janelaRoteiro(ctx, o, cs, async () => (await import('./prospeccao.js')).janelaLiguei(ctx, o, d, recarregar));
    if (b.dataset.acao === 'whats') return janelaWhats(ctx, o, cs, cs.find((c) => c.id === o.contato_id) || null, recarregar);
    if (b.dataset.acao === 'email') {
      if (!(o.empresa && o.empresa.email) && !cs.some((c) => c.email)) { avisar('Sem e-mail cadastrado. Ligue, peça o e-mail da pessoa certa (RH ou diretoria) e registre no 📞 Liguei.', true); return; }
      return janelaEmail(ctx, o, cs, cs.find((c) => c.id === o.contato_id) || null, recarregar);
    }
    if (b.dataset.acao === 'proximo') return janelaProximo(ctx, o, recarregar);
    if (b.dataset.acao === 'adiar') return janelaAdiar(ctx, o, recarregar);
    if (b.dataset.acao === 'passar') return janelaPassar(ctx, { oportunidades: [o], d, aoTerminar: recarregar });
  });
  const blocoRp = el.querySelector('.rp-bloco');
  if (blocoRp) ligarBlocoRepasses(blocoRp, recarregar);
}

// ---------- próximo passo (atalhos de data) ----------
const ATALHOS = [['Amanhã', 1], ['Em 3 dias', 3], ['Em 1 semana', 7], ['Em 15 dias', 15], ['Em 1 mês', 30]];
export function janelaProximo(ctx, o, aoSalvar) {
  const html = `<form id="f-px" class="grade" style="gap:12px" novalidate>
    <div class="chips" id="px-atalhos">${ATALHOS.map(([t, n]) => `<button type="button" class="btn peq" data-dias="${n}">${t}</button>`).join('')}</div>
    <div class="grade g2" style="gap:10px"><div class="campo"><label for="px-quando">Quando</label><input type="datetime-local" id="px-quando" value="${isoParaLocal(o.proximo_contato_em && new Date(o.proximo_contato_em) > new Date() ? o.proximo_contato_em : diaUtilAs9(1))}"></div>
      <div class="campo"><label for="px-obs">O que fazer</label><input type="text" id="px-obs" maxlength="200" placeholder="Ex.: ligar para saber se aprovaram a proposta" value="${esc(o.proximo_contato_obs || '')}"></div></div>
    <div class="linha"><button class="btn pri" type="submit">Salvar o próximo passo</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(`Próximo passo · ${(o.empresa && o.empresa.nome) || ''}`, html, { largura: 600 });
  const f = j.corpo.querySelector('#f-px');
  f.querySelector('#px-atalhos').addEventListener('click', (ev) => { const b = ev.target.closest('[data-dias]'); if (b) f.querySelector('#px-quando').value = isoParaLocal(diaUtilAs9(Number(b.dataset.dias))); });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const quando = localParaISO(f.querySelector('#px-quando').value);
    if (!quando) { avisar('Escolha quando.', true); return; }
    const obs = f.querySelector('#px-obs').value.trim();
    const mud = { proximo_contato_em: quando, proximo_contato_obs: obs || null, proximo_contato_por: o.proximo_contato_por || o.responsavel_id || ctx.perfil.id };
    if (!o.responsavel_id) mud.responsavel_id = ctx.perfil.id;
    const { error } = await sb.from('oportunidades').update(mud).eq('id', o.id);
    if (error) { avisar(explicarErro(error), true); return; }
    import('./agenda-dados.js').then(({ limparCache, avisarGoogle }) => { limparCache(); avisarGoogle(); });
    avisar(`Próximo passo em ${dataHoraBR(quando)}.`); j.fechar(); if (aoSalvar) aoSalvar();
  });
}

// ---------- adiar (conta como feito hoje) ----------
const MOTIVOS_ADIAR = ['Pediram para falar depois', 'Pessoa certa de férias ou fora', 'Sem telefone ou e-mail que funcione', 'Época ruim para eles', 'Outro'];
function janelaAdiar(ctx, o, aoSalvar) {
  const naProspeccao = o.etapa === 'prospectar';
  const html = `<form id="f-ad" class="grade" style="gap:12px" novalidate>
    <div class="campo"><label for="ad-quando">Volta para a lista em</label><select id="ad-quando">${[['7', '1 semana'], ['15', '15 dias'], ['30', '1 mês'], ['90', '3 meses']].map(([n, t]) => `<option value="${n}">${t}</option>`).join('')}</select></div>
    <div class="campo"><label for="ad-motivo">Por quê</label><select id="ad-motivo">${MOTIVOS_ADIAR.map((m) => `<option>${m}</option>`).join('')}</select></div>
    <div class="campo"><label for="ad-texto">Detalhe (opcional)</label><input type="text" id="ad-texto" maxlength="200"></div>
    ${naProspeccao ? '<label class="check"><input type="checkbox" id="ad-tirar"><span>Não tem perfil para a Mentorei: tirar da lista (vai para Perdido)</span></label>' : ''}
    <div class="linha"><button class="btn pri" type="submit">Adiar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(`Adiar · ${(o.empresa && o.empresa.nome) || ''}`, html, { largura: 520 });
  const f = j.corpo.querySelector('#f-ad');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const dias = Number(f.querySelector('#ad-quando').value), motivo = f.querySelector('#ad-motivo').value, texto = f.querySelector('#ad-texto').value.trim();
    const tirar = f.querySelector('#ad-tirar') && f.querySelector('#ad-tirar').checked;
    try {
      if (tirar) {
        const r = await gravarOportunidade(o.id, { etapa: 'perdido', perdido_em: new Date().toISOString(), motivo_perda: 'sem_perfil', motivo_perda_texto: texto || null });
        if (r.error) throw r.error;
        await sb.from('interacoes').insert({ oportunidade_id: o.id, tipo: 'nota', texto: `Tirada da lista: sem perfil para a Mentorei.${texto ? ` ${texto}` : ''}` });
        avisar('Tirada da lista.'); j.fechar(); if (aoSalvar) aoSalvar(); return;
      }
      const quando = diaUtilAs9(dias);
      const r = await sb.from('oportunidades').update({ proximo_contato_em: quando, proximo_contato_obs: `Tentar de novo (${motivo.toLowerCase()})`, proximo_contato_por: o.proximo_contato_por || o.responsavel_id || ctx.perfil.id,
        ...(o.responsavel_id ? {} : { responsavel_id: ctx.perfil.id }) }).eq('id', o.id);
      if (r.error) throw r.error;
      const ri = await sb.from('interacoes').insert({ oportunidade_id: o.id, tipo: 'nota', texto: `⏭ Adiado para ${dataBR(quando)}: ${motivo}.${texto ? ` ${texto}` : ''}` });
      if (ri.error) throw ri.error;
      avisar(`Volta para a lista em ${dataBR(quando)}.`); j.fechar(); if (aoSalvar) aoSalvar();
    } catch (err) { avisar(explicarErro(err), true); }
  });
}

// ---------- metas do dia ----------
function janelaMetas(d, cfg, pessoa, aoSalvar) {
  const atual = metasDe(cfg, pessoa || 'equipe');
  const nome = pessoa ? (d.equipe.find((p) => p.id === pessoa) || {}).nome : 'toda a equipe (padrão)';
  const html = `<form id="f-mt" class="grade" style="gap:12px" novalidate>
    <p class="peq">Metas de <b>${esc(nome)}</b>: quantos contatos novos entram por dia na lista de cada parte (os retornos marcados entram sempre).</p>
    <div class="grade g2" style="gap:10px"><div class="campo"><label for="mt-ina">Clientes inativos por dia</label><input type="number" id="mt-ina" min="0" max="50" value="${atual.inativos}"></div>
      <div class="campo"><label for="mt-pro">Prospecção por dia</label><input type="number" id="mt-pro" min="0" max="100" value="${atual.prospeccao}"></div></div>
    <div class="campo"><label for="mt-resp">Quem cuida dos clientes que ficarem inativos daqui para a frente</label><select id="mt-resp"><option value="">Ninguém fixo (aparece para toda a equipe)</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === cfg.responsavel_inativos ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div>
    <div class="linha"><button class="btn pri" type="submit">Salvar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela('Metas do dia', html, { largura: 560 });
  j.corpo.querySelector('#f-mt').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const m = { inativos: Math.max(0, Number(f.querySelector('#mt-ina').value) || 0), prospeccao: Math.max(0, Number(f.querySelector('#mt-pro').value) || 0) };
    const novo = { ...cfg, padrao: cfg.padrao || PADRAO_METAS, pessoas: { ...(cfg.pessoas || {}) }, responsavel_inativos: f.querySelector('#mt-resp').value || null };
    if (pessoa) novo.pessoas[pessoa] = m; else novo.padrao = m;
    const { error } = await sb.from('configuracoes').upsert({ chave: 'vendas_dia', valor: novo, atualizado_em: new Date().toISOString() });
    if (error) { avisar(explicarErro(error), true); return; }
    // quem cuida dos inativos: os que ainda estão sem responsável passam para ela
    if (novo.responsavel_inativos && novo.responsavel_inativos !== cfg.responsavel_inativos) {
      await sb.from('oportunidades').update({ responsavel_id: novo.responsavel_inativos }).eq('etapa', 'prospectar').eq('lista', LISTA_INATIVOS).is('responsavel_id', null);
    }
    avisar('Metas salvas.'); j.fechar(); if (aoSalvar) aoSalvar();
  });
}
