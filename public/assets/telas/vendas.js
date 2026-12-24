// Vendas (Fase 4): pipeline de oportunidades em colunas por etapa, ficha da oportunidade (contatos, próximo contato,
// propostas, histórico, e-mail, WhatsApp e reunião dali mesmo), prospecção (listas de cooperativas, em telas/prospeccao.js),
// clientes (empresas e contatos), pessoa física (contatos das ferramentas abertas por QR code, telas/pessoa-fisica.js), funis de e-mail (telas/funis.js, script 34), relatórios e modelos de mensagem. Só a administração entra (scripts 19 e 23).
import { sb, esc, avatar, dataBR, dataHoraBR, hojeISO, avisar, explicarErro, localParaISO, isoParaLocal } from '../base.js';
import { janela, api, primeiroNome, faltaScript } from './agenda-dados.js';
import { opcoesModelos, escolherModelo, modelosDoCanal, janelaRoteiro, PUBLICOS, CANAIS, ROTEIROS_PADRAO, salvarModelo } from './vendas-roteiros.js';
import { botaoBuscarRh, linkEmpresaLinkedin, usarContatos, perfilDoContato } from '../buscar-rh.js';
import { corteAtivo, TEXTO_ATIVO } from '../cliente-ativo.js';
import { lerRepasses, seloRepasse, faixaOportunidade, ligarBlocoRepasses, janelaPassar } from '../repasses.js';

// "A prospectar" = lista de prospecção, ainda sem conversa (fica na aba Prospecção, fora das colunas e das contas do pipeline).
// "Contato novo" (script 70): quem pediu os 20 minutos pelo formulário do site (/api/contato-site) cai aqui.
// O funil anda sozinho pelo histórico (script 23): ligação, e-mail ou WhatsApp → Primeiro contato; reunião → Reunião marcada;
// apresentação → Apresentação feita; proposta → Proposta enviada. Nunca volta sozinho.
export const ETAPAS = [['prospectar', 'A prospectar', 0], ['novo', 'Contato novo', 5], ['contato', 'Primeiro contato feito', 10], ['reuniao', 'Reunião marcada', 20], ['apresentacao', 'Apresentação feita', 30],
  ['proposta', 'Proposta enviada', 40], ['negociacao', 'Negociação', 70], ['fechado', 'Fechado', 100], ['perdido', 'Perdido', 0]];
export const NOME_ETAPA = Object.fromEntries(ETAPAS.map(([k, n]) => [k, n]));
// etapas antes da proposta: mandar uma proposta leva direto para "Proposta enviada"
export const ANTES_DA_PROPOSTA = ['prospectar', 'novo', 'contato', 'reuniao', 'apresentacao'];
const CHANCE = Object.fromEntries(ETAPAS.map(([k, , c]) => [k, c]));
export const SERVICOS = { palestra: 'Palestra', treinamento: 'Treinamento', workshop: 'Workshop', mentoria_grupo: 'Mentoria em grupo', mentoria_individual: 'Mentoria individual', diagnostico: 'Diagnóstico', outro: 'Outro' };
// Motivo da perda: obrigatório desde o script 85 (27/11/2026). Antes de o banco aceitar os motivos novos, a perda é gravada como
// "Outro" com o nome do motivo no começo do texto; motivoDe() lê de volta o motivo certo (relatório de conversão).
export const MOTIVOS = { preco: 'Preço acima do orçamento', momento: 'Não é o momento (sem verba agora)', concorrente: 'Fechou com outra empresa', interno: 'Vão fazer com a equipe interna',
  escopo: 'A proposta não era o que precisavam', decisor: 'Não chegamos em quem decide', sem_resposta: 'Parou de responder', cancelado: 'O projeto foi cancelado', sem_perfil: 'Sem perfil para a Mentorei', outro: 'Outro motivo' };
export function motivoDe(o) {
  if (!o || !o.motivo_perda) return null;
  if (o.motivo_perda !== 'outro') return o.motivo_perda;
  const t = String(o.motivo_perda_texto || '');
  const k = Object.keys(MOTIVOS).find((x) => x !== 'outro' && (t === MOTIVOS[x] || t.startsWith(`${MOTIVOS[x]}: `)));
  return k || 'outro';
}
export const textoPerda = (o) => {
  const k = motivoDe(o); if (!k) return '';
  const t = String(o.motivo_perda_texto || ''), rotulo = MOTIVOS[k];
  const resto = o.motivo_perda === 'outro' && k !== 'outro' ? t.slice(rotulo.length).replace(/^:\s*/, '') : t;
  return `${rotulo}${resto ? `: ${resto}` : ''}`;
};
// campos "motivo + detalhe" (janela de perdida e formulário da oportunidade)
export const camposMotivo = (p, inicial = '') => `<div class="campo"><label for="${p}-motivo">Motivo da perda *</label><select id="${p}-motivo"><option value="">Escolha o motivo…</option>${Object.entries(MOTIVOS).map(([k, n]) => `<option value="${k}"${k === inicial ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="campo"><label for="${p}-mtexto">Detalhes <span id="${p}-mobrig">(opcional)</span></label><textarea id="${p}-mtexto" placeholder="O que o cliente disse. Ex.: orçamento de 2027 já fechado, voltar em março"></textarea></div>`;
export function lerMotivo(raiz, p) {
  const motivo = raiz.querySelector(`#${p}-motivo`).value, texto = raiz.querySelector(`#${p}-mtexto`).value.trim();
  if (!motivo) throw new Error('Escolha o motivo da perda: é ele que mostra no relatório de conversão por que as vendas não fecham.');
  if (motivo === 'outro' && !texto) throw new Error('Em "Outro motivo", escreva qual foi.');
  return { motivo_perda: motivo, motivo_perda_texto: texto || null };
}
export function ligarMotivo(raiz, p) {
  const s = raiz.querySelector(`#${p}-motivo`);
  s.addEventListener('input', () => { raiz.querySelector(`#${p}-mobrig`).textContent = s.value === 'outro' ? '*' : '(opcional)'; });
}
// Grava na oportunidade; se o banco ainda não conhece o motivo novo, guarda como "Outro" com o nome do motivo no texto.
export async function gravarOportunidade(id, corpo) {
  const q = (c) => (id ? sb.from('oportunidades').update(c).eq('id', id).select('id').single() : sb.from('oportunidades').insert(c).select('id').single());
  let r = await q(corpo);
  if (r.error && corpo.motivo_perda && /motivo_perda_check/.test(r.error.message || '')) {
    r = await q({ ...corpo, motivo_perda: 'outro', motivo_perda_texto: [MOTIVOS[corpo.motivo_perda], corpo.motivo_perda_texto].filter(Boolean).join(': ') });
  }
  if (r.error && /escolha o motivo/i.test(r.error.message || '')) r.error = new Error('Para marcar como perdida, escolha o motivo da perda.');
  return r;
}
const ORIGENS = ['Indicação', 'LinkedIn', 'Instagram', 'Evento', 'Radar da Liderança', 'Cliente antigo', 'Site', 'Lista de prospecção', 'Outro'];
const TIPOS_INTERACAO = { email: 'E-mail', whatsapp: 'WhatsApp', mensagem: 'Instagram / Messenger', reuniao: 'Reunião marcada', apresentacao: 'Apresentação feita', ligacao: 'Ligação', nota: 'Anotação', proposta: 'Proposta', etapa: 'Etapa', sistema: 'Sistema' };
const ICONE = { email: '✉', whatsapp: '💬', mensagem: '💬', reuniao: '📅', apresentacao: '🎯', ligacao: '📞', nota: '📝', proposta: '📄', etapa: '➜', sistema: '⚙' };
// registro trazido de planilha só tem o dia (gravado à meia-noite em UTC): mostra o dia certo, sem hora
const soDia = (d) => !d.getUTCHours() && !d.getUTCMinutes() && !d.getUTCSeconds();
export function quandoConversa(q) {
  const d = new Date(q);
  if (Number.isNaN(d.getTime())) return '';
  return soDia(d) ? d.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : dataHoraBR(q);
}
export function diaConversa(q) {
  const d = new Date(q);
  if (Number.isNaN(d.getTime())) return '';
  return soDia(d) ? d.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : dataBR(q);
}
const ABAS = [['hoje', 'Meu dia'], ['pipeline', 'Pipeline'], ['metas', 'Metas do mês'], ['prospeccao', 'Prospecção'], ['rotas', 'Rotas de visita'], ['clientes', 'Clientes'], ['pessoa-fisica', 'Pessoa física'], ['funis', 'Funis de e-mail'], ['relatorios', 'Relatórios'], ['modelos', 'Modelos de mensagem']];
// empresas(*): os campos do script 23 (sistema, central, telefone, e-mail, situação) vêm junto quando existem
const SEL_OP = '*, empresa:empresas(*), contato:contatos(id, nome, email, whatsapp), responsavel:perfis!oportunidades_responsavel_id_fkey(id, nome, foto_url)';

export const dinheiro = (v) => (v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : 9999);
export const aberta = (o) => o.etapa !== 'fechado' && o.etapa !== 'perdido';
// no funil = em aberto e já com alguma conversa ("A prospectar" fica fora das contas do pipeline)
export const noFunil = (o) => aberta(o) && o.etapa !== 'prospectar';
// quente = interação há menos de 20 dias; esfriando = mais de 3 meses sem interação
export const temperatura = (o) => { if (!noFunil(o)) return null; const d = diasDesde(o.ultima_interacao_em); return d < 20 ? 'quente' : d > 90 ? 'esfriando' : 'morno'; };
const TEMP = { quente: ['Quente', 'selo', '🔥'], morno: ['Morno', 'selo neutro', ''], esfriando: ['Esfriando', 'selo alerta', '❄'] };
const seloTemp = (o) => { const t = temperatura(o); return t ? `<span class="${TEMP[t][1]}" title="Última interação há ${diasDesde(o.ultima_interacao_em)} dias">${TEMP[t][2]} ${TEMP[t][0]}</span>` : ''; };
const chanceDe = (o) => (o.chance == null ? CHANCE[o.etapa] : o.chance);
export const atrasado = (o) => aberta(o) && o.proximo_contato_em && new Date(o.proximo_contato_em).getTime() < Date.now();
// Situação da empresa: a escolhida à mão na ficha vale; sem escolha, a plataforma decide. Desde o script 84 (27/11/2026) a conta
// é do banco (rpc situacao_clientes, em empresa.situacao_auto): comprou nos últimos 6 meses (desde 18/12/2026; antes 90 dias) (nota fiscal, nota emitida no
// Financeiro, aula de turma, venda fechada) ou tem programa em andamento = cliente ativo; já comprou = cliente inativo (no banco
// continua 'ex_cliente'); senão, nunca foi. Sem o script 84, a mesma ideia com o que a tela tem.
export const SITUACOES = { ativa: ['Cliente ativo', 'selo ok'], ex_cliente: ['Cliente inativo', 'selo alerta'], nunca: ['Nunca foi cliente', 'selo neutro'] };
const PLURAL_SITUACAO = { ativa: 'Clientes ativos', ex_cliente: 'Clientes inativos', nunca: 'Nunca foram clientes' };
export function situacaoAuto(empresaId, d) {
  const emp = d.empresas.find((e) => e.id === empresaId);
  if (emp && emp.situacao_auto) return emp.situacao_auto;
  const progs = d.programas.filter((p) => p.empresa_id === empresaId), turms = d.turmas.filter((t) => t.empresa_id === empresaId);
  const fechadas = d.oportunidades.filter((o) => o.empresa_id === empresaId && o.etapa === 'fechado');
  const ultNota = (emp || {}).ultima_nota_em;
  const corte = corteAtivo(hojeISO());
  if (progs.some((p) => p.status !== 'concluido') || turms.some((t) => t.status !== 'concluida') || fechadas.some((o) => o.fechado_em && String(o.fechado_em).slice(0, 10) >= corte)
    || (ultNota && String(ultNota).slice(0, 10) >= corte)) return 'ativa';
  return progs.length || turms.length || fechadas.length || ultNota ? 'ex_cliente' : 'nunca';
}
export const situacaoDe = (e, d) => (e && e.situacao) || situacaoAuto(e.id, d);
export const seloSituacao = (s) => `<span class="${SITUACOES[s][1]}">${SITUACOES[s][0]}</span>`;
export const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const limparFone = (t) => String(t || '').replace(/\D/g, '');
export const linkWhats = (fone, texto) => { let n = limparFone(fone); if (n.length <= 11) n = `55${n}`; return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`; };
// Retorno depois de mandar uma proposta: 4 dias, pulando o fim de semana, às 9h de Brasília (12h UTC).
export const retornoEm4Dias = () => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + 4); d.setUTCHours(12, 0, 0, 0);
  if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 2); else if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
};
const OBS_RETORNO = (versao) => `Confirmar se recebeu a proposta${versao ? ` (versão ${versao})` : ''} e tirar dúvidas`;
const SELO_PROPOSTA = { gerando: ['gerando…', 'selo neutro'], rascunho: ['rascunho', 'selo alerta'], aprovada: ['pronta para enviar', 'selo'], enviada: ['enviada', 'selo escuro'], erro: ['erro', 'selo erro'] };
const seloProposta = (p) => (p.status && SELO_PROPOSTA[p.status] ? `<span class="${SELO_PROPOSTA[p.status][1]}">${SELO_PROPOSTA[p.status][0]}</span>` : '');

// filtros do pipeline (continuam ao voltar)
const est = { texto: '', responsavel: '', servico: '', soAbertas: true };

// ---------- dados ----------
// O Supabase entrega no máximo 1000 linhas por pedido: com as listas de prospecção, lê em páginas.
export async function lerTudo(consulta) {
  const todas = [];
  for (let de = 0; ; de += 1000) {
    const r = await consulta().range(de, de + 999);
    if (r.error) return r;
    todas.push(...(r.data || []));
    if ((r.data || []).length < 1000) return { data: todas, error: null };
  }
}
// Resumo das notas fiscais de cada cliente (quantas, total, primeira e última). Desde o script 62 fica em empresa_notas, que só a
// administração lê (antes ficava na própria empresa, que o mentor e o mentorado também leem); sem o 62, continua vindo da empresa.
async function juntarNotas(empresas) {
  const r = await lerTudo(() => sb.from('empresa_notas').select('*').order('empresa_id'));
  if (r.error) return;
  const por = new Map((r.data || []).map((n) => [n.empresa_id, n]));
  for (const e of empresas) {
    if (!e) continue;
    const n = por.get(e.id) || {};
    Object.assign(e, { qtd_notas: n.qtd_notas || 0, total_notas: n.total_notas || 0, primeira_nota_em: n.primeira_nota_em || null, ultima_nota_em: n.ultima_nota_em || null });
  }
}
export async function carregar() {
  const [emp, con, ops, eq, prog, turm, s23, repasses] = await Promise.all([
    lerTudo(() => sb.from('empresas').select('*').order('nome')),
    lerTudo(() => sb.from('contatos').select('*').order('nome')),
    lerTudo(() => sb.from('oportunidades').select(SEL_OP).order('criado_em', { ascending: false })),
    sb.from('perfis').select('id, nome, foto_url, papel, tambem_mentor').eq('ativo', true).or('papel.eq.admin,papel.eq.mentor,tambem_mentor.eq.true').order('nome'),
    sb.from('programas').select('id, empresa_id, status'),
    sb.from('turmas').select('id, empresa_id, status'),
    sb.from('empresas').select('sistema').limit(1),
    lerRepasses(),   // clientes passados para outra pessoa do time (script 103; sem ele, lista vazia)
  ]);
  if (con.error && faltaScript(con.error)) return { falta: true };
  // conversas registradas direto na empresa, sem oportunidade (histórico de reuniões da planilha da equipe, 27/11/2026,
  // e o "+ Registrar conversa" da ficha): a mais recente de cada empresa entra em "Último contato" e no Meu dia
  const conv = await lerTudo(() => sb.from('interacoes').select('empresa_id, tipo, texto, quando').is('oportunidade_id', null).not('tipo', 'in', '(sistema,etapa)').order('quando', { ascending: false }));
  const conversas = new Map();
  for (const i of (conv.error ? [] : conv.data || [])) if (i.empresa_id && (!conversas.has(i.empresa_id) || i.quando > conversas.get(i.empresa_id).quando)) conversas.set(i.empresa_id, i);
  for (const r of [emp, con, ops, eq]) if (r.error) throw r.error;
  await juntarNotas([...(emp.data || []), ...(ops.data || []).map((o) => o.empresa)]);
  // situação automática calculada no banco (script 84); sem ele, a tela calcula (situacaoAuto)
  const sit = await sb.rpc('situacao_clientes');
  if (!sit.error) {
    const por = new Map((sit.data || []).map((x) => [x.empresa_id, x]));
    for (const e of [...(emp.data || []), ...(ops.data || []).map((o) => o.empresa)]) {
      const x = e && por.get(e.id);
      if (x) { e.situacao_auto = x.situacao; e.ultima_compra_em = x.ultima_compra; }
    }
  }
  usarContatos(con.data || []);
  return { falta: false, falta23: !!(s23.error && faltaScript(s23.error)), empresas: emp.data || [], contatos: con.data || [], oportunidades: ops.data || [], equipe: eq.data || [],
    programas: prog.data || [], turmas: turm.data || [], conversas, repasses };
}
const AVISO_SCRIPT = `<div class="aviso erro">Para o pipeline de vendas funcionar, falta rodar o script <b>19-vendas.sql</b> no Supabase (SQL Editor → New query → colar → Run).</div>`;

export async function render(ctx, el, params) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso">Só a administração vê as vendas.</div>'; return; }
  if (params[0] === 'oportunidade' && params[1]) return paginaOportunidade(ctx, el, params[1]);
  // histórico completo do cliente (notas, pagamentos, conversas, propostas, encontros), pedido da Juliana em 19/12/2026
  if (params[0] === 'empresa' && params[1] && params[2] === 'historico') return (await import('./cliente-historico.js')).render(ctx, el, params[1]);
  if (params[0] === 'empresa' && params[1]) return paginaEmpresa(ctx, el, params[1]);
  if (params[0] === 'proposta' && params[1]) return (await import('./proposta.js')).paginaProposta(ctx, el, params[1]);
  const aba = ABAS.some(([k]) => k === params[0]) ? params[0] : 'hoje';
  const d = await carregar();
  const recarregar = () => ctx.irPara(`#/vendas/${aba}`);
  el.innerHTML = `
    <div class="cab"><div><h1>Vendas</h1><p class="sub">Sua lista do dia, propostas, clientes, próximos contatos e resultados.</p></div>
      <div class="acoes"><button class="btn" type="button" id="subir-enviadas" title="Guardar no pipeline propostas que já foram mandadas ao cliente e estão em análise. Não cria turma.">📄 Subir propostas enviadas</button><button class="btn escuro" type="button" id="enviar-pdf">✉ Enviar proposta (PDF)</button><button class="btn pri" type="button" id="nova-op">+ Nova oportunidade</button></div></div>
    ${d.falta ? AVISO_SCRIPT : ''}
    <nav class="abas" aria-label="Partes de vendas">${ABAS.map(([k, t]) => `<button type="button" data-aba="${k}" class="${k === aba ? 'atual' : ''}">${t}</button>`).join('')}</nav>
    <div id="conteudo"></div>`;
  el.querySelector('.abas').addEventListener('click', (ev) => { const b = ev.target.closest('[data-aba]'); if (b) location.hash = `#/vendas/${b.dataset.aba}`; });
  el.querySelector('#nova-op').addEventListener('click', () => { if (d.falta) { avisar('Rode o script 19 no Supabase primeiro.', true); return; } formOportunidade(ctx, d, {}, (o) => ctx.irPara(`#/vendas/oportunidade/${o.id}`)); });
  el.querySelector('#enviar-pdf').addEventListener('click', () => { if (d.falta) { avisar('Rode o script 19 no Supabase primeiro.', true); return; } janelaPropostaPdf(ctx, d); });
  el.querySelector('#subir-enviadas').addEventListener('click', async () => { if (d.falta) { avisar('Rode o script 19 no Supabase primeiro.', true); return; } (await import('./propostas-enviadas.js')).janelaPropostasEnviadas(ctx, d, {}, recarregar); });
  if (d.falta) return;
  if (params[0] === 'enviar-proposta') janelaPropostaPdf(ctx, d);   // atalho da tela de Turmas
  if (params[0] === 'subir-propostas') (await import('./propostas-enviadas.js')).janelaPropostasEnviadas(ctx, d, {}, () => ctx.irPara('#/vendas/pipeline'));   // atalho de Importar proposta
  const alvo = el.querySelector('#conteudo');
  if (aba === 'hoje') return (await import('./vendas-dia.js')).abaMeuDia(ctx, alvo, d, recarregar);
  if (aba === 'prospeccao') return (await import('./prospeccao.js')).abaProspeccao(ctx, alvo, d, recarregar, params[1] ? decodeURIComponent(params[1]) : null);
  if (aba === 'rotas') return (await import('./rotas.js')).abaRotas(ctx, alvo, d, params);
  if (aba === 'clientes') return abaClientes(ctx, alvo, d, recarregar);
  if (aba === 'pessoa-fisica') return (await import('./pessoa-fisica.js')).abaPessoaFisica(ctx, alvo, recarregar);
  if (aba === 'funis') return (await import('./funis.js')).abaFunis(ctx, alvo, d, params.slice(1));
  if (aba === 'relatorios') return abaRelatorios(ctx, alvo, d, params[1] || 'conversao');
  if (aba === 'metas') return (await import('./vendas-metas.js')).abaMetas(ctx, alvo, d, params[1] || null);
  if (aba === 'modelos') return abaModelos(ctx, alvo, recarregar);
  return abaPipeline(ctx, alvo, d, recarregar);
}

// ---------- pipeline em colunas ----------
function abaPipeline(ctx, el, d, recarregar) {
  const contatosDe = (empId) => d.contatos.filter((c) => c.empresa_id === empId);
  el.innerHTML = `
    <div class="linha ag-filtros">
      <input type="search" id="f-texto" placeholder="Empresa ou contato…" value="${esc(est.texto)}" style="width:auto;min-width:220px" aria-label="Procurar por empresa ou contato">
      <select id="f-resp" aria-label="Responsável"><option value="">Qualquer responsável</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === est.responsavel ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
      <select id="f-serv" aria-label="Serviço"><option value="">Todos os serviços</option>${Object.entries(SERVICOS).map(([k, n]) => `<option value="${k}"${k === est.servico ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <label class="check" style="align-items:center"><input type="checkbox" id="f-abertas"${est.soAbertas ? ' checked' : ''}><span>Esconder fechados e perdidos com mais de 60 dias</span></label>
    </div>
    <div id="resumo" class="linha peq apagado" style="margin-bottom:10px"></div>
    ${d.oportunidades.some((o) => o.etapa === 'prospectar') ? `<a class="aviso" href="#/vendas/prospeccao" style="display:block;margin-bottom:10px;text-decoration:none">🎯 <b>${d.oportunidades.filter((o) => o.etapa === 'prospectar').length}</b> empresas em <b>A prospectar</b> (ainda sem conversa). Elas ficam na aba <b>Prospecção</b> e entram nestas colunas no primeiro contato →</a>` : ''}
    <div id="kanban" class="kb"></div>
    <p class="peq apagado mt">Clique no cartão para abrir a oportunidade. Para mudar de etapa, use a caixinha no fim do cartão. 🔥 quente = interação há menos de 20 dias · ❄ esfriando = mais de 3 meses sem interação.</p>`;
  const desenhar = () => {
    const t = norm(est.texto);
    const lista = d.oportunidades.filter((o) => {
      if (o.etapa === 'prospectar') return false;
      if (est.responsavel && o.responsavel_id !== est.responsavel && o.repasse_para !== est.responsavel) return false;
      if (est.servico && o.servico !== est.servico) return false;
      if (est.soAbertas && !aberta(o) && diasDesde(o.fechado_em || o.perdido_em || o.atualizado_em) > 60) return false;
      if (t) {
        const nomes = [o.titulo, o.empresa && o.empresa.nome, ...contatosDe(o.empresa_id).map((c) => c.nome)].map(norm).join(' ');
        if (!nomes.includes(t)) return false;
      }
      return true;
    });
    const abertas = lista.filter(aberta);
    el.querySelector('#resumo').innerHTML = `<span><b>${abertas.length}</b> em aberto · <b>${dinheiro(abertas.reduce((a, o) => a + Number(o.valor || 0), 0))}</b> no pipeline</span>
      <span>· projeção ponderada <b>${dinheiro(abertas.reduce((a, o) => a + Number(o.valor || 0) * chanceDe(o) / 100, 0))}</b></span>
      <span>· 🔥 ${abertas.filter((o) => temperatura(o) === 'quente').length} quentes · ❄ ${abertas.filter((o) => temperatura(o) === 'esfriando').length} esfriando</span>`;
    el.querySelector('#kanban').innerHTML = ETAPAS.filter(([k]) => k !== 'prospectar').map(([k, nome]) => {
      const col = lista.filter((o) => o.etapa === k).sort((a, b) => (a.proximo_contato_em || '9').localeCompare(b.proximo_contato_em || '9'));
      return `<div class="kb-col kb-${k}"><div class="kb-topo"><b>${nome}</b><span class="peq apagado">${col.length} · ${dinheiro(col.reduce((a, o) => a + Number(o.valor || 0), 0))}</span></div>
        ${col.map((o) => cartao(o, d)).join('') || '<div class="kb-vazio">—</div>'}</div>`;
    }).join('');
  };
  const cartao = (o, dd) => `<div class="kb-card${atrasado(o) ? ' atrasado' : ''}" data-id="${o.id}">
    <a href="#/vendas/oportunidade/${o.id}" class="kb-link"><b>${esc((o.empresa && o.empresa.nome) || 'Empresa')}</b><span>${esc(o.titulo)}</span></a>
    <div class="kb-meta"><span class="kb-valor">${dinheiro(o.valor)}</span>${seloTemp(o)}</div>
    <div class="kb-meta peq apagado">${o.responsavel ? `${avatar(o.responsavel)} ${esc(primeiroNome(o.responsavel.nome))}` : '<span class="selo erro">sem responsável</span>'}
      ${aberta(o) ? (o.proximo_contato_em ? `<span class="${atrasado(o) ? 'kb-atraso' : ''}">${atrasado(o) ? '⚠ ' : '📅 '}${dataBR(o.proximo_contato_em)}</span>` : '<span class="kb-atraso">sem próximo contato</span>') : `<span>${dataBR(o.fechado_em || o.perdido_em)}</span>`}</div>
    ${o.repasse_para ? `<div class="kb-meta">${seloRepasse(o, ctx.perfil.id, (pid) => (dd.equipe.find((p) => p.id === pid) || {}).nome || '')}</div>` : ''}
    <select class="kb-mover peq" data-mover="${o.id}" aria-label="Mover de etapa">${ETAPAS.map(([k, n]) => `<option value="${k}"${k === o.etapa ? ' selected' : ''}>${k === o.etapa ? n : `Mover para: ${n}`}</option>`).join('')}</select>
  </div>`;
  el.querySelector('#f-texto').addEventListener('input', (ev) => { est.texto = ev.target.value; desenhar(); });
  el.querySelector('#f-resp').addEventListener('input', (ev) => { est.responsavel = ev.target.value; desenhar(); });
  el.querySelector('#f-serv').addEventListener('input', (ev) => { est.servico = ev.target.value; desenhar(); });
  el.querySelector('#f-abertas').addEventListener('change', (ev) => { est.soAbertas = ev.target.checked; desenhar(); });
  el.querySelector('#kanban').addEventListener('change', (ev) => {
    const s = ev.target.closest('[data-mover]'); if (!s) return;
    const o = d.oportunidades.find((x) => x.id === s.dataset.mover);
    if (o && s.value !== o.etapa) mudarEtapa(ctx, o, s.value, recarregar); else if (o) s.value = o.etapa;
  });
  desenhar();
}

// Muda a etapa (perdido pede o motivo; fechado marca a data e oferece criar turma ou programa).
export async function mudarEtapa(ctx, o, etapa, recarregar) {
  const gravar = async (extra = {}, textoHist = '') => {
    const corpo = { etapa, chance: null, ...extra };
    if (etapa === 'fechado') { corpo.fechado_em = new Date().toISOString(); corpo.chance = 100; }
    if (etapa === 'perdido') corpo.perdido_em = new Date().toISOString();
    if (etapa !== 'fechado' && etapa !== 'perdido') { corpo.fechado_em = null; corpo.perdido_em = null; corpo.motivo_perda = null; corpo.motivo_perda_texto = null; }
    const { error } = await gravarOportunidade(o.id, corpo);
    if (error) { avisar(explicarErro(error), true); return false; }
    await sb.from('interacoes').insert({ oportunidade_id: o.id, tipo: 'etapa', texto: `${NOME_ETAPA[o.etapa]} → ${NOME_ETAPA[etapa]}${textoHist ? ` · ${textoHist}` : ''}` });
    return true;
  };
  if (etapa === 'perdido') {
    const j = janela('Não fechou: por quê?', `<div class="grade" style="gap:12px">${camposMotivo('p')}</div>
      <p class="peq apagado mt">O motivo é obrigatório: é ele que mostra, no relatório de conversão, por que as vendas não fecham.</p>
      <div class="linha mt2"><button class="btn pri" type="button" id="p-ok">Marcar como perdida</button><button class="btn" type="button" data-fechar>Desistir</button></div>`, { largura: 560, aoFechar: recarregar });
    ligarMotivo(j.corpo, 'p');
    j.corpo.querySelector('#p-ok').addEventListener('click', async () => {
      let m; try { m = lerMotivo(j.corpo, 'p'); } catch (e) { avisar(e.message, true); return; }
      if (await gravar(m, `${MOTIVOS[m.motivo_perda]}${m.motivo_perda_texto ? `: ${m.motivo_perda_texto}` : ''}`)) { avisar('Oportunidade marcada como perdida.'); j.fechar(); }
    });
    return;
  }
  if (etapa === 'fechado') {
    if (!(await gravar())) { recarregar(); return; }
    const j = janela('Fechou! 🎉', `<p>A oportunidade <b>${esc(o.titulo)}</b> foi marcada como fechada${o.valor ? ` (${dinheiro(o.valor)})` : ''}.</p>
      <p class="mt">Agora é hora de colocar na operação:</p>
      <div class="linha mt"><a class="btn pri" href="#/importar-proposta/${o.id}">Criar turma a partir da proposta</a><a class="btn" href="#/painel/novo-programa/${o.empresa_id}">Criar programa de mentoria individual</a><button class="btn" type="button" data-fechar>Depois</button></div>
      <p class="peq apagado mt">A turma é criada com a proposta que foi enviada ao cliente: perfil da turma, metodologia e, em cada módulo, o objetivo, a entrega prática e os tópicos. Ela fica ligada a esta oportunidade sozinha.</p>`, { largura: 560, aoFechar: recarregar });
    void j;
    return;
  }
  if (await gravar()) { avisar(`Movida para ${NOME_ETAPA[etapa]}.`); recarregar(); }
}

// ---------- nova oportunidade / editar ----------
export function formOportunidade(ctx, d, { oportunidade = null, empresaId = null } = {}, aoSalvar) {
  const o = oportunidade || {};
  const empSel = o.empresa_id || empresaId || '';
  const html = `<form id="f-op" class="grade" style="gap:12px" novalidate>
    <div class="campo"><label for="o-emp">Empresa *</label><select id="o-emp"><option value="">Escolha…</option>${d.empresas.map((e) => `<option value="${e.id}"${e.id === empSel ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}<option value="nova">+ Nova empresa…</option></select>
      <input type="text" id="o-emp-nome" placeholder="Nome da nova empresa" hidden></div>
    <div class="campo"><label for="o-titulo">O que está sendo vendido *</label><input type="text" id="o-titulo" maxlength="200" placeholder="Ex.: Trilha de líderes · gerentes" value="${esc(o.titulo || '')}"></div>
    <div class="grade g3" style="gap:10px">
      <div class="campo"><label for="o-serv">Serviço</label><select id="o-serv">${Object.entries(SERVICOS).map(([k, n]) => `<option value="${k}"${k === (o.servico || 'treinamento') ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="campo"><label for="o-valor">Valor total (R$)</label><input type="number" id="o-valor" min="0" step="0.01" value="${o.valor == null ? '' : o.valor}"></div>
      <div class="campo"><label for="o-etapa">Etapa</label><select id="o-etapa">${ETAPAS.map(([k, n]) => `<option value="${k}"${k === (o.etapa || 'contato') ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
    <div class="grade g3" style="gap:10px">
      <div class="campo"><label for="o-resp">Responsável</label><select id="o-resp"><option value="">—</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === (o.responsavel_id || (oportunidade ? '' : ctx.perfil.id)) ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label for="o-origem">Como chegou</label><select id="o-origem"><option value="">—</option>${ORIGENS.map((x) => `<option${x === o.origem ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="campo"><label for="o-prev">Previsão de fechar</label><input type="date" id="o-prev" value="${o.fechamento_previsto || ''}"></div></div>
    <div class="grade g2" id="o-perda" style="gap:10px" hidden>${camposMotivo('o', o.motivo_perda || '')}</div>
    <div class="campo"><label for="o-obs">Observações</label><textarea id="o-obs" placeholder="Condições, contexto, o que o cliente pediu">${esc(o.observacoes || '')}</textarea></div>
    <div class="linha"><button class="btn pri" type="submit">${oportunidade ? 'Salvar' : 'Criar oportunidade'}</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(oportunidade ? 'Editar oportunidade' : 'Nova oportunidade', html, { largura: 640 });
  const f = j.corpo.querySelector('#f-op');
  f.querySelector('#o-emp').addEventListener('input', (ev) => { f.querySelector('#o-emp-nome').hidden = ev.target.value !== 'nova'; });
  // perder pelo formulário também pede o motivo (obrigatório)
  const pedeMotivo = () => f.querySelector('#o-etapa').value === 'perdido' && (o.etapa !== 'perdido' || !o.motivo_perda);
  const mostrarMotivo = () => { f.querySelector('#o-perda').hidden = !pedeMotivo(); };
  f.querySelector('#o-etapa').addEventListener('input', mostrarMotivo); ligarMotivo(f, 'o'); mostrarMotivo();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      let empresa_id = f.querySelector('#o-emp').value;
      if (empresa_id === 'nova') {
        const nome = f.querySelector('#o-emp-nome').value.trim();
        if (!nome) throw new Error('Escreva o nome da empresa.');
        const { data, error } = await sb.from('empresas').insert({ nome }).select('id').single(); if (error) throw error; empresa_id = data.id;
      }
      if (!empresa_id) throw new Error('Escolha a empresa.');
      const titulo = f.querySelector('#o-titulo').value.trim();
      if (!titulo) throw new Error('Escreva o que está sendo vendido.');
      const v = f.querySelector('#o-valor').value;
      const corpo = { empresa_id, titulo, servico: f.querySelector('#o-serv').value, valor: v === '' ? null : Number(v), etapa: f.querySelector('#o-etapa').value,
        responsavel_id: f.querySelector('#o-resp').value || null, origem: f.querySelector('#o-origem').value || null, fechamento_previsto: f.querySelector('#o-prev').value || null, observacoes: f.querySelector('#o-obs').value.trim() || null };
      if (corpo.etapa === 'fechado' && !o.fechado_em) corpo.fechado_em = new Date().toISOString();
      if (corpo.etapa === 'perdido' && !o.perdido_em) corpo.perdido_em = new Date().toISOString();
      if (pedeMotivo()) Object.assign(corpo, lerMotivo(f, 'o'));
      let salvo;
      if (oportunidade) { const r = await gravarOportunidade(o.id, corpo); if (r.error) throw r.error; salvo = r.data; }
      else {
        const r = await gravarOportunidade(null, { ...corpo, proximo_contato_por: corpo.responsavel_id }); if (r.error) throw r.error; salvo = r.data;
        await sb.from('interacoes').insert({ oportunidade_id: salvo.id, tipo: 'sistema', texto: 'Oportunidade criada.' });
      }
      avisar(oportunidade ? 'Salvo.' : 'Oportunidade criada.'); j.fechar(); if (aoSalvar) aoSalvar(salvo);
    } catch (e) { avisar(explicarErro(e), true); }
  });
}

// ---------- enviar só o PDF da proposta, sem criar turma ----------
// Pedido da Cintia (2026-10-20): mandar a proposta pronta a um cliente novo sem passar pela importação (que monta a turma).
// Cliente (da lista ou novo) + contato + arquivo → oportunidade em Vendas (reaproveita a aberta mais adiantada da empresa) e
// proposta "pronta para enviar" com o arquivo guardado; depois abre a janela de envio de sempre (e-mail ou WhatsApp; ao enviar,
// etapa "Proposta enviada" e retorno na agenda em 4 dias). A turma é criada só quando o cliente aprovar.
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIPO_ARQ = { pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const nomeArquivo = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-90);
const nomeDoEmail = (e) => e.split('@')[0].split(/[._-]+/).filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ') || e;

export function janelaPropostaPdf(ctx, d) {
  const html = `<form id="f-pp" class="grade" style="gap:12px" novalidate>
    <p class="peq">Para mandar o arquivo de uma proposta pronta. A turma você cria depois, quando o cliente aprovar.</p>
    <div class="campo"><label for="pp-emp">Cliente *</label><input type="text" id="pp-emp" list="pp-emps" autocomplete="off" placeholder="Comece a escrever o nome da empresa">
      <datalist id="pp-emps">${d.empresas.map((e) => `<option value="${esc(e.nome)}"></option>`).join('')}</datalist>
      <small id="pp-emp-info">Se o cliente ainda não estiver cadastrado, a plataforma cadastra.</small></div>
    <div class="grade g3" style="gap:10px">
      <div class="campo"><label for="pp-cnome">Nome do contato</label><input type="text" id="pp-cnome" maxlength="120"></div>
      <div class="campo"><label for="pp-cemail">E-mail do contato</label><input type="email" id="pp-cemail"></div>
      <div class="campo"><label for="pp-cwhats">WhatsApp do contato</label><input type="tel" id="pp-cwhats" placeholder="(54) 99999-0000"></div></div>
    <div class="grade g2" style="gap:10px">
      <div class="campo"><label for="pp-titulo">O que está sendo proposto</label><input type="text" id="pp-titulo" maxlength="200" placeholder="Ex.: Trilha de líderes · gerentes"></div>
      <div class="campo"><label for="pp-serv">Serviço</label><select id="pp-serv">${Object.entries(SERVICOS).map(([k, n]) => `<option value="${k}"${k === 'treinamento' ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="campo"><label for="pp-valor">Valor total (R$, opcional)</label><input type="number" id="pp-valor" min="0" step="0.01"></div>
      <div class="campo"><label for="pp-arq">Arquivo da proposta (PDF ou PowerPoint) *</label><input type="file" id="pp-arq" accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"></div></div>
    <div class="linha"><button class="btn pri" type="submit" id="pp-ok">Continuar: escolher para quem enviar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela('Enviar proposta (PDF)', html, { largura: 720 });
  const f = j.corpo.querySelector('#f-pp');
  const v = (s) => f.querySelector(s).value.trim();
  const empresaDe = (nome) => d.empresas.find((e) => norm(e.nome).trim() === norm(nome).trim()) || null;
  f.querySelector('#pp-emp').addEventListener('input', () => {
    const e = empresaDe(v('#pp-emp'));
    const n = e ? d.contatos.filter((c) => c.empresa_id === e.id && c.ativo !== false && c.email).length : 0;
    f.querySelector('#pp-emp-info').textContent = !v('#pp-emp') ? 'Se o cliente ainda não estiver cadastrado, a plataforma cadastra.'
      : e ? `Cliente já cadastrado${n ? `: ${n === 1 ? 'o contato com e-mail aparece' : `os ${n} contatos com e-mail aparecem`} no próximo passo` : ''}.` : 'Cliente novo: vai ser cadastrado.';
  });
  setTimeout(() => f.querySelector('#pp-emp').focus(), 50);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const b = f.querySelector('#pp-ok');
    try {
      const nome = v('#pp-emp');
      if (!nome) throw new Error('Escreva o nome do cliente.');
      const email = v('#pp-cemail').toLowerCase(), cnome = v('#pp-cnome'), whats = v('#pp-cwhats');
      if (email && !EMAIL_OK.test(email)) throw new Error('Confira o e-mail do contato.');
      const arq = f.querySelector('#pp-arq').files[0];
      if (!arq) throw new Error('Escolha o arquivo da proposta (PDF ou PowerPoint).');
      const ext = (arq.name.split('.').pop() || '').toLowerCase();
      if (!TIPO_ARQ[ext]) throw new Error('O arquivo precisa ser PDF ou PowerPoint (.pptx).');
      if (arq.size > 26214400) throw new Error('O arquivo passa de 25 MB. Salve uma versão menor (PDF) e tente de novo.');
      const valorTxt = v('#pp-valor'), valor = valorTxt === '' ? null : Number(valorTxt);
      const titulo = v('#pp-titulo'), servico = f.querySelector('#pp-serv').value;
      b.disabled = true; b.textContent = 'Preparando…';
      // 1. cliente
      let emp = empresaDe(nome);
      if (!emp) { const r = await sb.from('empresas').insert({ nome }).select('*').single(); if (r.error) throw r.error; emp = r.data; d.empresas.push(emp); }   // na lista: tentar de novo não duplica
      // 2. contato (o mesmo e-mail na empresa não duplica)
      let contato = null;
      if (email || cnome || whats) {
        const daEmpresa = d.contatos.filter((c) => c.empresa_id === emp.id && c.ativo !== false);
        contato = daEmpresa.find((c) => (email ? norm(c.email) === email : cnome && norm(c.nome) === norm(cnome))) || null;
        if (!contato) {
          const r = await sb.from('contatos').insert({ empresa_id: emp.id, nome: cnome || (email ? nomeDoEmail(email) : 'Contato'), email: email || null, whatsapp: whats || null,
            observacoes: cnome ? null : 'Adicionado no envio da proposta. Confirmar nome e cargo.' }).select('*').single();
          if (r.error) throw r.error;
          contato = r.data; d.contatos.push(contato);
        }
      }
      // 3. oportunidade: a aberta mais adiantada da empresa, ou uma nova
      const ordem = (o) => ETAPAS.findIndex(([k]) => k === o.etapa);
      let o = d.oportunidades.filter((x) => x.empresa_id === emp.id && aberta(x)).sort((a, c) => ordem(c) - ordem(a))[0] || null;
      if (!o) {
        const r = await sb.from('oportunidades').insert({ empresa_id: emp.id, titulo: titulo || `Proposta · ${emp.nome}`, servico, valor, etapa: 'contato',
          responsavel_id: ctx.perfil.id, proximo_contato_por: ctx.perfil.id, contato_id: contato ? contato.id : null }).select(SEL_OP).single();
        if (r.error) throw r.error;
        o = { ...r.data, empresa: r.data.empresa || emp }; d.oportunidades.unshift(o);
        await sb.from('interacoes').insert({ oportunidade_id: o.id, tipo: 'sistema', texto: 'Oportunidade criada no envio da proposta em PDF.' });
      } else if (!o.contato_id && contato) {
        await sb.from('oportunidades').update({ contato_id: contato.id }).eq('id', o.id);
        o = { ...o, contato_id: contato.id };
      }
      // 4. proposta pronta para enviar, com o arquivo guardado
      const { count } = await sb.from('propostas').select('id', { count: 'exact', head: true }).eq('oportunidade_id', o.id);
      const versao = (count || 0) + 1;
      const rp = await sb.from('propostas').insert({ oportunidade_id: o.id, versao, valor, status: 'aprovada', resumo: titulo || null }).select('*').single();
      if (rp.error) throw rp.error;
      let p = rp.data;
      b.textContent = 'Guardando o arquivo…';
      const caminho = `${o.id}/${p.id}/${Date.now()}-${nomeArquivo(arq.name)}`;
      const up = await sb.storage.from('propostas').upload(caminho, arq, { contentType: TIPO_ARQ[ext] });
      if (up.error) throw up.error;
      const ra = await sb.from('propostas').update({ arquivo_storage: caminho, arquivo: arq.name }).eq('id', p.id);
      if (ra.error) throw ra.error;
      p = { ...p, arquivo_storage: caminho, arquivo: arq.name };
      await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: contato ? contato.id : null, tipo: 'sistema', texto: `Proposta em PDF (versão ${versao}) pronta para enviar: ${arq.name}` });
      // 5. a janela de envio de sempre, com o contato digitado já marcado
      j.fechar();
      const irOp = () => ctx.irPara(`#/vendas/oportunidade/${o.id}`);
      const { janelaEnviar } = await import('./proposta.js');
      janelaEnviar(ctx, p, contato ? { ...o, contato_id: contato.id } : o, irOp, irOp);
    } catch (e) { avisar(explicarErro(e), true); b.disabled = false; b.textContent = 'Continuar: escolher para quem enviar'; }
  });
}

// ---------- página da oportunidade ----------
async function paginaOportunidade(ctx, el, id) {
  const [op, d] = await Promise.all([sb.from('oportunidades').select(SEL_OP).eq('id', id).single(), carregar()]);
  if (op.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(op.error))}</div>`; return; }
  const o = op.data;
  const [props, hist, prog, turm, histEmp] = await Promise.all([
    sb.from('propostas').select('*').eq('oportunidade_id', id).order('versao', { ascending: false }),
    sb.from('interacoes').select('*, por_perfil:perfis!interacoes_por_fkey(nome)').eq('oportunidade_id', id).order('quando', { ascending: false }),
    sb.from('programas').select('id, nome, status').eq('empresa_id', o.empresa_id),
    sb.from('turmas').select('id, nome, status').eq('empresa_id', o.empresa_id),
    sb.from('interacoes').select('*, por_perfil:perfis!interacoes_por_fkey(nome)').eq('empresa_id', o.empresa_id).is('oportunidade_id', null).order('quando', { ascending: false }),
  ]);
  if (!histEmp.error && (histEmp.data || []).length) {
    hist.data = [...(hist.data || []), ...histEmp.data.map((h) => ({ ...h, daEmpresa: true }))].sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
  }
  const contatos = d.contatos.filter((c) => c.empresa_id === o.empresa_id && c.ativo !== false);
  const recarregar = () => ctx.irPara(`#/vendas/oportunidade/${id}`);
  const nomeDe = (pid) => (d.equipe.find((p) => p.id === pid) || {}).nome || '';
  const prox = o.proximo_contato_em;
  el.innerHTML = `
    <div class="cab"><div><a class="peq" href="#/vendas">← Vendas</a><h1>${esc(o.titulo)}</h1>
      <p class="sub"><a href="#/vendas/empresa/${o.empresa_id}"><b>${esc(o.empresa ? o.empresa.nome : '')}</b></a> · ${SERVICOS[o.servico] || o.servico} · <b>${dinheiro(o.valor)}</b>
        ${o.fechamento_previsto ? ` · previsão ${dataBR(o.fechamento_previsto)}` : ''} · ${o.responsavel ? `na carteira de <b>${esc(primeiroNome(o.responsavel.nome))}</b>` : '<span class="apagado">sem responsável</span>'}</p></div>
      <div class="acoes"><span class="selo ${o.etapa === 'fechado' ? '' : o.etapa === 'perdido' ? 'erro' : 'escuro'}">${NOME_ETAPA[o.etapa]} · ${chanceDe(o)}%</span>${seloTemp(o)}
        <button class="btn" type="button" id="editar">Editar</button></div></div>
    ${faixaOportunidade(o, d.repasses || [], ctx.perfil.id, nomeDe)}
    ${o.etapa === 'perdido' ? `<div class="aviso erro" style="margin-bottom:14px">Perdida em ${dataBR(o.perdido_em)}${o.motivo_perda ? ` · ${esc(textoPerda(o))}` : `${o.motivo_perda_texto ? ` · ${esc(o.motivo_perda_texto)}` : ''} · <b>sem motivo registrado</b> <button class="btn peq" type="button" id="dar-motivo">Escolher o motivo</button>`}. <button class="btn peq" type="button" data-etapa="negociacao">Reabrir</button></div>` : ''}
    ${o.etapa === 'fechado' ? `<div class="aviso ok" style="margin-bottom:14px">Fechada em ${dataBR(o.fechado_em)}${o.turma_id ? ` · <a href="#/turma/${o.turma_id}">ver a turma</a>` : o.programa_id ? ` · <a href="#/painel/programa/${o.programa_id}">ver o programa</a>` : ` · <a href="#/importar-proposta/${o.id}">criar a turma pela proposta</a>`}.</div>` : ''}
    <div class="linha" style="margin-bottom:14px;gap:8px">
      <span class="peq apagado">Etapa:</span>${ETAPAS.map(([k, n]) => `<button class="btn peq${k === o.etapa ? ' pri' : ''}" type="button" data-etapa="${k}"${k === o.etapa ? ' disabled' : ''}>${n}</button>`).join('')}</div>
    <div class="linha" style="margin-bottom:18px;gap:8px">
      <button class="btn escuro" type="button" data-acao="email">✉ E-mail</button><button class="btn escuro" type="button" data-acao="whats">💬 WhatsApp</button>
      <button class="btn escuro" type="button" data-acao="reuniao">📅 Agendar reunião</button><button class="btn" type="button" data-acao="roteiro">📋 Roteiro da ligação</button><button class="btn" type="button" data-acao="registrar">📝 Registrar ligação, reunião ou anotação</button>
      ${aberta(o) && !o.repasse_para ? '<button class="btn" type="button" id="passar" title="Passar este cliente para outra pessoa do time. Ele entra na agenda dela na hora e sai da sua quando ela aceitar.">🔁 Passar para outra pessoa</button>' : ''}</div>
    ${ANTES_DA_PROPOSTA.includes(o.etapa) ? '<p class="peq apagado" style="margin:-8px 0 16px">O funil anda sozinho: ligação, e-mail ou WhatsApp → Primeiro contato · reunião agendada → Reunião marcada · reunião registrada como feita → Apresentação feita.</p>' : ''}
    <div class="grade g2" style="align-items:start">
      <div class="grade" style="gap:14px">
        <div class="cartao${atrasado(o) ? ' pend-bloco urgente' : ''}"><h3>Próximo contato ${atrasado(o) ? '<span class="selo erro">atrasado</span>' : ''}</h3>
          ${aberta(o) ? `<div class="grade g2 mt" style="gap:10px"><div class="campo"><label for="pc-quando">Quando</label><input type="datetime-local" id="pc-quando" value="${isoParaLocal(prox)}"></div>
            <div class="campo"><label for="pc-quem">Quem faz</label><select id="pc-quem"><option value="">—</option>${d.equipe.map((p) => `<option value="${p.id}"${p.id === (o.proximo_contato_por || o.responsavel_id) ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div></div>
            <div class="campo mt"><label for="pc-obs">O que fazer</label><input type="text" id="pc-obs" placeholder="Ex.: ligar para saber se aprovaram a proposta" value="${esc(o.proximo_contato_obs || '')}"></div>
            <div class="linha mt"><button class="btn pri" type="button" id="pc-salvar">Salvar</button><span class="peq apagado">Entra na agenda de quem faz e no Painel do dia.</span></div>` : '<p class="peq apagado mt">Oportunidade encerrada.</p>'}</div>
        <div class="cartao"><div class="linha"><h3 style="flex:1">Contatos na ${esc(o.empresa ? o.empresa.nome : 'empresa')}</h3><button class="btn peq" type="button" id="novo-contato">+ Contato</button></div>
          <div class="lista mt" id="lista-contatos">${contatos.length ? contatos.map((c) => htmlContato(c, o)).join('') : '<p class="apagado">Nenhum contato cadastrado. Adicione quem decide e quem acompanha.</p>'}</div></div>
        <div class="cartao"><div class="linha"><h3 style="flex:1">Dados da empresa</h3>${o.empresa ? seloSituacao(situacaoDe(o.empresa, d)) : ''}</div>
          <p class="peq mt">${[o.empresa && o.empresa.tipo, o.empresa && o.empresa.sistema && [o.empresa.sistema, o.empresa.central].filter(Boolean).join(' · central '), o.empresa && [o.empresa.cidade, o.empresa.uf].filter(Boolean).join('/'), o.empresa && o.empresa.porte, o.empresa && o.empresa.origem && `veio por ${o.empresa.origem}`].filter(Boolean).map(esc).join(' · ') || 'Sem dados ainda.'}</p>
          ${o.empresa && (o.empresa.telefone || o.empresa.email) ? `<p class="peq mt">${o.empresa.telefone ? `📞 <a href="tel:${esc(limparFone(o.empresa.telefone))}">${esc(o.empresa.telefone)}</a>` : ''}${o.empresa.telefone && o.empresa.email ? ' · ' : ''}${o.empresa.email ? `✉ ${esc(o.empresa.email)}` : ''}</p>` : ''}
          ${(prog.data || []).length || (turm.data || []).length ? `<p class="peq mt"><b>Já é cliente:</b> ${(prog.data || []).map((p) => `<a href="#/painel/programa/${p.id}">${esc(p.nome)}</a>`).concat((turm.data || []).map((t) => `<a href="#/turma/${t.id}">${esc(t.nome)}</a>`)).join(', ')}</p>` : ''}
          <div class="linha mt" style="gap:6px;flex-wrap:wrap"><a class="btn peq" href="#/vendas/empresa/${o.empresa_id}">Abrir ficha da empresa</a>${o.empresa ? botaoBuscarRh(o.empresa) : ''}</div></div>
      </div>
      <div class="grade" style="gap:14px">
        <div class="cartao"><div class="linha" style="flex-wrap:wrap"><h3 style="flex:1">Propostas</h3>${aberta(o) ? '<button class="btn peq pri" type="button" id="gerar-prop">✨ Gerar com a IA</button>' : ''}<button class="btn peq" type="button" id="nova-prop">+ Registrar proposta</button><button class="btn peq" type="button" id="subir-prop" title="Guardar o PDF de uma proposta que já foi mandada ao cliente">📄 Subir a proposta enviada</button></div>
          <div class="lista mt">${(props.data || []).length ? props.data.map((p) => `<div class="ag-bloco"><div class="linha" style="justify-content:space-between"><div><b>Versão ${p.versao}</b> · ${dinheiro(p.valor)}${p.enviada_em ? ` · enviada ${dataBR(p.enviada_em)}` : ''}${p.validade ? ` · vale até ${dataBR(p.validade)}` : ''} ${seloProposta(p)}</div>
            ${p.status ? `<a class="btn peq${p.status === 'aprovada' ? ' pri' : ''}" href="#/vendas/proposta/${p.id}">${p.status === 'rascunho' ? 'Revisar e enviar' : p.status === 'aprovada' ? '✉ Enviar' : p.status === 'gerando' ? 'Acompanhar' : 'Abrir'}</a>` : ''}</div>
            ${p.arquivo ? `<span class="peq apagado">${esc(p.arquivo)}</span>` : ''}${p.resumo ? `<p class="peq mt" style="white-space:pre-wrap">${esc(p.resumo)}</p>` : ''}</div>`).join('') : '<p class="apagado">Nenhuma proposta ainda. Clique em <b>Gerar com a IA</b> e cole o pedido: a proposta sai nos moldes do PowerPoint da Mentorei.</p>'}</div></div>
        ${o.observacoes ? `<div class="cartao"><h3>Observações</h3><p class="peq mt" style="white-space:pre-wrap">${esc(o.observacoes)}</p></div>` : ''}
        <div class="cartao"><h3>Histórico</h3><div class="hist mt">${(hist.data || []).length ? hist.data.map((h) => `<div class="hist-item"><span class="hist-icone">${ICONE[h.tipo] || '•'}</span>
          <div><div class="peq apagado">${quandoConversa(h.quando)} · ${TIPOS_INTERACAO[h.tipo] || h.tipo}${h.por_perfil ? ` · ${esc(primeiroNome(h.por_perfil.nome))}` : ''}${h.daEmpresa ? ' · <span class="selo neutro">conversa com a empresa</span>' : ''}</div><div style="white-space:pre-wrap">${esc(h.texto || '')}</div></div></div>`).join('') : '<p class="apagado">Nada registrado ainda.</p>'}</div></div>
      </div>
    </div>`;

  el.querySelector('#editar').addEventListener('click', () => formOportunidade(ctx, d, { oportunidade: o }, recarregar));
  el.querySelector('#passar')?.addEventListener('click', () => janelaPassar(ctx, { oportunidades: [o], d, aoTerminar: recarregar }));
  el.querySelectorAll('.rp-faixa').forEach((f) => ligarBlocoRepasses(f, recarregar));
  el.querySelectorAll('[data-etapa]').forEach((b) => b.addEventListener('click', () => mudarEtapa(ctx, o, b.dataset.etapa, recarregar)));
  el.querySelector('#dar-motivo')?.addEventListener('click', async () => (await import('./vendas-conversao.js')).janelaCompletarMotivos(ctx, [o], recarregar));
  el.querySelector('#pc-salvar')?.addEventListener('click', async () => {
    const quando = el.querySelector('#pc-quando').value, quem = el.querySelector('#pc-quem').value, obs = el.querySelector('#pc-obs').value.trim();
    const { error } = await sb.from('oportunidades').update({ proximo_contato_em: localParaISO(quando), proximo_contato_por: quem || null, proximo_contato_obs: obs || null }).eq('id', id);
    if (error) { avisar(explicarErro(error), true); return; }
    avisar(quando ? `Próximo contato marcado para ${dataHoraBR(localParaISO(quando))}${quem ? ` com ${primeiroNome(nomeDe(quem))}` : ''}.` : 'Próximo contato removido.');
    import('./agenda-dados.js').then(({ limparCache, avisarGoogle }) => { limparCache(); avisarGoogle(); });
    recarregar();
  });
  el.querySelector('#novo-contato').addEventListener('click', () => formContato(ctx, { empresaId: o.empresa_id }, recarregar));
  el.querySelector('#nova-prop').addEventListener('click', () => formProposta(ctx, o, (props.data || []).length, recarregar));
  el.querySelector('#subir-prop').addEventListener('click', async () => (await import('./propostas-enviadas.js')).janelaPropostasEnviadas(ctx, d, { oportunidade: o }, recarregar));
  el.querySelector('#gerar-prop')?.addEventListener('click', async () => {
    const { janelaGerar } = await import('./proposta.js');
    janelaGerar(ctx, o, (props.data || []).length, (pid) => ctx.irPara(`#/vendas/proposta/${pid}`));
  });
  el.querySelector('#lista-contatos').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-c-acao]'); if (!b) return;
    const c = contatos.find((x) => x.id === b.dataset.c);
    if (b.dataset.cAcao === 'editar') formContato(ctx, { contato: c }, recarregar);
    if (b.dataset.cAcao === 'email') janelaEmail(ctx, o, contatos, c, recarregar);
    if (b.dataset.cAcao === 'whats') janelaWhats(ctx, o, contatos, c, recarregar);
    if (b.dataset.cAcao === 'principal') sb.from('oportunidades').update({ contato_id: c.id }).eq('id', id).then(() => { avisar(`${c.nome} é o contato principal.`); recarregar(); });
  });
  el.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', async () => {
    const principal = contatos.find((c) => c.id === o.contato_id) || contatos[0] || null;
    if (b.dataset.acao === 'email') return janelaEmail(ctx, o, contatos, principal, recarregar);
    if (b.dataset.acao === 'whats') return janelaWhats(ctx, o, contatos, principal, recarregar);
    if (b.dataset.acao === 'registrar') return janelaRegistrar(ctx, o, contatos, recarregar);
    if (b.dataset.acao === 'roteiro') return janelaRoteiro(ctx, o, contatos, () => janelaRegistrar(ctx, o, contatos, recarregar, 'ligacao'));
    if (b.dataset.acao === 'reuniao') {
      const { carregarAgenda } = await import('./agenda-dados.js');
      const { abrirFormReuniao } = await import('./agenda-semana.js');
      const ag = await carregarAgenda(ctx);
      abrirFormReuniao(ctx, ag, { titulo: `${o.empresa ? o.empresa.nome : ''} · ${o.titulo}`, convidados: contatos.map((c) => c.email).filter(Boolean) }, async (r) => {
        if (r) await sb.from('interacoes').insert({ oportunidade_id: id, contato_id: principal ? principal.id : null, tipo: 'reuniao', texto: `Reunião marcada: ${r.titulo} · ${dataBR(r.dia)} ${String(r.hora_inicio).slice(0, 5)}${r.meet_link ? ` · ${r.meet_link}` : ''}` });
        recarregar();
      });
    }
  }));
}

function htmlContato(c, o) {
  return `<div class="ag-bloco"><div class="linha" style="justify-content:space-between"><div><b>${esc(c.nome)}</b>${c.cargo ? ` · ${esc(c.cargo)}` : ''}${o && o.contato_id === c.id ? ' <span class="selo">principal</span>' : ''}${c.decisor ? ' <span class="selo escuro">decide</span>' : ''}${c.marketing ? ' <span class="selo neutro">recebe marketing</span>' : ''}
      <div class="peq apagado">${[c.email, c.whatsapp].filter(Boolean).map(esc).join(' · ') || 'sem e-mail nem WhatsApp'}${perfilDoContato(c) ? ` · <a href="${esc(perfilDoContato(c))}" target="_blank" rel="noopener">LinkedIn</a>` : ''}</div></div>
    <div class="linha" style="gap:6px">${c.email ? `<button class="btn peq" type="button" data-c="${c.id}" data-c-acao="email">✉</button>` : ''}${c.whatsapp ? `<button class="btn peq" type="button" data-c="${c.id}" data-c-acao="whats">💬</button>` : ''}
      ${o && o.contato_id !== c.id ? `<button class="btn peq" type="button" data-c="${c.id}" data-c-acao="principal" title="Tornar contato principal">★</button>` : ''}<button class="btn peq" type="button" data-c="${c.id}" data-c-acao="editar">Editar</button></div></div></div>`;
}

export function formContato(ctx, { contato = null, empresaId = null }, aoSalvar) {
  const c = contato || {};
  const html = `<form id="f-c" class="grade" style="gap:12px" novalidate>
    <div class="campo"><label for="c-nome">Nome *</label><input type="text" id="c-nome" value="${esc(c.nome || '')}" maxlength="120"></div>
    <div class="grade g2" style="gap:10px"><div class="campo"><label for="c-cargo">Cargo</label><input type="text" id="c-cargo" value="${esc(c.cargo || '')}" placeholder="Ex.: Gerente de RH"></div>
      <div class="campo"><label for="c-email">E-mail</label><input type="email" id="c-email" value="${esc(c.email || '')}"></div></div>
    <div class="campo"><label for="c-whats">WhatsApp</label><input type="tel" id="c-whats" value="${esc(c.whatsapp || '')}" placeholder="(54) 99999-0000"></div>
    <label class="check"><input type="checkbox" id="c-decisor"${c.decisor ? ' checked' : ''}><span>É quem decide a contratação</span></label>
    <label class="check"><input type="checkbox" id="c-mkt"${c.marketing ? ' checked' : ''}><span>Aceita receber e-mails de relacionamento da Mentorei (vai para a lista de marketing)</span></label>
    <div class="campo"><label for="c-obs">Observações</label><textarea id="c-obs" placeholder="Como prefere ser contatado, horários, contexto">${esc(c.observacoes || '')}</textarea></div>
    <div class="linha"><button class="btn pri" type="submit">${contato ? 'Salvar' : 'Adicionar contato'}</button>${contato ? '<button class="btn perigo" type="button" id="c-apagar">Remover</button>' : ''}<button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(contato ? `Contato · ${c.nome}` : 'Novo contato', html, { largura: 600 });
  const f = j.corpo.querySelector('#f-c');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nome = f.querySelector('#c-nome').value.trim();
    if (!nome) { avisar('Escreva o nome.', true); return; }
    const mkt = f.querySelector('#c-mkt').checked;
    const corpo = { nome, cargo: f.querySelector('#c-cargo').value.trim() || null, email: f.querySelector('#c-email').value.trim().toLowerCase() || null, whatsapp: f.querySelector('#c-whats').value.trim() || null,
      decisor: f.querySelector('#c-decisor').checked, marketing: mkt, observacoes: f.querySelector('#c-obs').value.trim() || null };
    if (mkt && !c.marketing) { corpo.marketing_em = new Date().toISOString(); corpo.marketing_por = ctx.perfil.id; }
    if (!mkt) { corpo.marketing_em = null; corpo.marketing_por = null; }
    const r = contato ? await sb.from('contatos').update(corpo).eq('id', c.id) : await sb.from('contatos').insert({ ...corpo, empresa_id: empresaId });
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    avisar(contato ? 'Contato salvo.' : 'Contato adicionado.'); j.fechar(); if (aoSalvar) aoSalvar();
  });
  f.querySelector('#c-apagar')?.addEventListener('click', async () => {
    if (!window.confirm(`Remover ${c.nome} dos contatos?`)) return;
    const { error } = await sb.from('contatos').update({ ativo: false }).eq('id', c.id);
    if (error) { avisar(explicarErro(error), true); return; }
    j.fechar(); if (aoSalvar) aoSalvar();
  });
}

function formProposta(ctx, o, quantas, aoSalvar) {
  const html = `<form id="f-p" class="grade" style="gap:12px" novalidate>
    <div class="grade g3" style="gap:10px"><div class="campo"><label for="p-valor">Valor (R$)</label><input type="number" id="p-valor" min="0" step="0.01" value="${o.valor == null ? '' : o.valor}"></div>
      <div class="campo"><label for="p-env">Enviada em</label><input type="date" id="p-env" value="${hojeISO()}"></div>
      <div class="campo"><label for="p-val">Vale até</label><input type="date" id="p-val"></div></div>
    <div class="campo"><label for="p-arq">Nome do arquivo (opcional)</label><input type="text" id="p-arq" placeholder="Proposta-Empresa-v2.pdf"></div>
    <div class="campo"><label for="p-res">Resumo do que foi proposto</label><textarea id="p-res" placeholder="Carga horária, formato, condições de pagamento"></textarea></div>
    <div class="linha"><button class="btn pri" type="submit">Registrar versão ${quantas + 1}</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela('Registrar proposta enviada', html, { largura: 600 });
  j.corpo.querySelector('#f-p').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const v = f.querySelector('#p-valor').value;
    const corpo = { oportunidade_id: o.id, versao: quantas + 1, valor: v === '' ? null : Number(v), enviada_em: f.querySelector('#p-env').value || null, validade: f.querySelector('#p-val').value || null, arquivo: f.querySelector('#p-arq').value.trim() || null, resumo: f.querySelector('#p-res').value.trim() || null };
    const { error } = await sb.from('propostas').insert(corpo);
    if (error) { avisar(explicarErro(error), true); return; }
    const mud = { ...(corpo.valor != null ? { valor: corpo.valor } : {}) };
    if (ANTES_DA_PROPOSTA.includes(o.etapa)) mud.etapa = 'proposta';
    // proposta enviada: o retorno entra na agenda para 4 dias depois
    if (aberta(o)) { mud.proximo_contato_em = retornoEm4Dias(); mud.proximo_contato_por = o.responsavel_id || ctx.perfil.id; mud.proximo_contato_obs = OBS_RETORNO(quantas + 1); }
    if (Object.keys(mud).length) await sb.from('oportunidades').update(mud).eq('id', o.id);
    await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: o.contato_id, tipo: 'proposta', texto: `Proposta enviada (versão ${quantas + 1})${corpo.valor != null ? ` · ${dinheiro(corpo.valor)}` : ''}` });
    if (aberta(o)) import('./agenda-dados.js').then(({ limparCache, avisarGoogle }) => { limparCache(); avisarGoogle(); });
    avisar(aberta(o) ? 'Proposta registrada. Retorno marcado para daqui a 4 dias.' : 'Proposta registrada.'); j.fechar(); if (aoSalvar) aoSalvar();
  });
}

// ---------- e-mail, WhatsApp e registro ----------
const modelos = (canal) => modelosDoCanal(canal);
// Sem pessoa (e-mail geral da empresa), "Olá, {contato}!" vira "Olá!".
export const preencher = (texto, o, c, ctx) => {
  const nome = c && !c.geral ? primeiroNome(c.nome) : '';
  return String(texto || '').replace(/,\s*\{contato\}/g, nome ? `, ${nome}` : '').replace(/\{contato\}/g, nome).replace(/\{empresa\}/g, (o.empresa && o.empresa.nome) || '')
    .replace(/\{responsavel\}/g, primeiroNome((o.responsavel && o.responsavel.nome) || ctx.perfil.nome)).replace(/\{servico\}/g, (SERVICOS[o.servico] || '').toLowerCase()).replace(/\{valor\}/g, dinheiro(o.valor));
};

export async function janelaEmail(ctx, o, contatos, inicial, aoEnviar) {
  const comEmail = contatos.filter((c) => c.email);
  // e-mail geral da empresa (listas de prospecção) entra como opção quando nenhuma pessoa usa esse endereço
  const geral = o.empresa && o.empresa.email && !comEmail.some((c) => norm(c.email) === norm(o.empresa.email));
  if (geral) comEmail.push({ id: 'geral', geral: true, nome: `${o.empresa.nome} (e-mail geral)`, email: o.empresa.email });
  if (!comEmail.length) { avisar('Nenhum contato com e-mail. Adicione o e-mail no contato.', true); return; }
  if (!inicial || !inicial.email) inicial = comEmail[0];
  const ms = await modelos('email');
  const indicado = escolherModelo(ms, o);
  const html = `<form id="f-e" class="grade" style="gap:12px" novalidate>
    <div class="grade g2" style="gap:10px"><div class="campo"><label for="e-para">Para</label><select id="e-para">${comEmail.map((c) => `<option value="${c.id}"${inicial && c.id === inicial.id ? ' selected' : ''}>${esc(c.nome)} · ${esc(c.email)}</option>`).join('')}</select></div>
      <div class="campo"><label for="e-modelo">Modelo</label><select id="e-modelo">${opcoesModelos(ms, o, indicado ? indicado.id : '')}</select></div></div>
    <div class="campo"><label for="e-assunto">Assunto *</label><input type="text" id="e-assunto" maxlength="200"></div>
    <div class="campo"><label for="e-texto">Mensagem *</label><textarea id="e-texto" style="min-height:200px"></textarea><small>Sai de contato@mentorei.com.br, com o visual da Mentorei. As respostas chegam nessa caixa.</small></div>
    <div class="linha"><button class="btn pri" type="submit">Enviar e-mail</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela('E-mail para o cliente', html, { largura: 680 });
  const f = j.corpo.querySelector('#f-e');
  const contatoSel = () => comEmail.find((c) => c.id === f.querySelector('#e-para').value);
  const aplicar = () => { const m = ms.find((x) => x.id === f.querySelector('#e-modelo').value); if (!m) return; f.querySelector('#e-assunto').value = preencher(m.assunto, o, contatoSel(), ctx); f.querySelector('#e-texto').value = preencher(m.texto, o, contatoSel(), ctx); };
  f.querySelector('#e-modelo').addEventListener('input', aplicar);
  f.querySelector('#e-para').addEventListener('input', () => { if (f.querySelector('#e-modelo').value) aplicar(); });
  if (indicado) aplicar();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const c = contatoSel(), assunto = f.querySelector('#e-assunto').value.trim(), texto = f.querySelector('#e-texto').value.trim();
    if (!assunto || !texto) { avisar('Preencha assunto e mensagem.', true); return; }
    const b = f.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Enviando…';
    const r = await api('/api/vendas-email', { oportunidade_id: o.id, contato_id: c.geral ? null : c.id, para: c.email, nome: c.geral ? o.empresa.nome : c.nome, assunto, texto });
    if (!r.ok) { avisar(r.mensagem || 'Não consegui enviar.', true); b.disabled = false; b.textContent = 'Enviar e-mail'; return; }
    await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: c.geral ? null : c.id, tipo: 'email', texto: `E-mail para ${c.nome}: ${assunto}\n\n${texto}` });
    avisar(`E-mail enviado para ${c.nome}.`); j.fechar(); if (aoEnviar) aoEnviar();
  });
}

export async function janelaWhats(ctx, o, contatos, inicial, aoEnviar) {
  const comFone = contatos.filter((c) => limparFone(c.whatsapp).length >= 10);
  if (!comFone.length) { avisar('Nenhum contato com WhatsApp. Adicione o número no contato.', true); return; }
  const ms = await modelos('whatsapp');
  const indicado = escolherModelo(ms, o);
  const html = `<form id="f-w" class="grade" style="gap:12px" novalidate>
    <div class="grade g2" style="gap:10px"><div class="campo"><label for="w-para">Para</label><select id="w-para">${comFone.map((c) => `<option value="${c.id}"${inicial && c.id === inicial.id ? ' selected' : ''}>${esc(c.nome)} · ${esc(c.whatsapp)}</option>`).join('')}</select></div>
      <div class="campo"><label for="w-modelo">Modelo</label><select id="w-modelo">${opcoesModelos(ms, o, indicado ? indicado.id : '')}</select></div></div>
    <div class="campo"><label for="w-texto">Mensagem *</label><textarea id="w-texto" style="min-height:140px"></textarea><small>Abre o WhatsApp com a mensagem pronta; você confere e aperta enviar lá.</small></div>
    <div class="linha"><button class="btn pri" type="submit">Abrir no WhatsApp</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela('WhatsApp para o cliente', html, { largura: 620 });
  const f = j.corpo.querySelector('#f-w');
  const contatoSel = () => comFone.find((c) => c.id === f.querySelector('#w-para').value);
  const aplicar = () => { const m = ms.find((x) => x.id === f.querySelector('#w-modelo').value); if (m) f.querySelector('#w-texto').value = preencher(m.texto, o, contatoSel(), ctx); };
  f.querySelector('#w-modelo').addEventListener('input', aplicar);
  f.querySelector('#w-para').addEventListener('input', () => { if (f.querySelector('#w-modelo').value) aplicar(); });
  if (indicado) aplicar();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const c = contatoSel(), texto = f.querySelector('#w-texto').value.trim();
    if (!texto) { avisar('Escreva a mensagem.', true); return; }
    window.open(linkWhats(c.whatsapp, texto), '_blank', 'noopener');
    await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: c.id, tipo: 'whatsapp', texto: `WhatsApp para ${c.nome}: ${texto}` });
    j.fechar(); if (aoEnviar) aoEnviar();
  });
}

const OPCOES_REGISTRO = [['ligacao', 'Ligação'], ['reuniao', 'Reunião marcada'], ['apresentacao', 'Reunião / apresentação feita'], ['nota', 'Anotação (não muda a etapa)'], ['email', 'E-mail mandado por fora'], ['whatsapp', 'WhatsApp mandado por fora']];
export function janelaRegistrar(ctx, o, contatos, aoSalvar, tipoInicial = 'ligacao') {
  const html = `<form id="f-r" class="grade" style="gap:12px" novalidate>
    <div class="grade g3" style="gap:10px"><div class="campo"><label for="r-tipo">O que foi</label><select id="r-tipo">${OPCOES_REGISTRO.map(([k, n]) => `<option value="${k}"${k === tipoInicial ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="campo"><label for="r-com">Com quem</label><select id="r-com"><option value="">—</option>${contatos.map((c) => `<option value="${c.id}"${c.id === o.contato_id ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label for="r-quando">Quando</label><input type="datetime-local" id="r-quando" value="${isoParaLocal(new Date().toISOString())}"></div></div>
    <div class="campo"><label for="r-texto">O que aconteceu *</label><textarea id="r-texto" placeholder="Resumo da conversa, o que o cliente pediu, próximos passos"></textarea></div>
    <p class="peq apagado">O funil anda sozinho: ligação, e-mail ou WhatsApp → Primeiro contato · reunião marcada → Reunião marcada · reunião feita → Apresentação feita. Nunca volta para trás.</p>
    <div class="linha"><button class="btn pri" type="submit">Registrar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela('Registrar no histórico', html, { largura: 600 });
  j.corpo.querySelector('#f-r').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget, texto = f.querySelector('#r-texto').value.trim();
    if (!texto) { avisar('Escreva o que aconteceu.', true); return; }
    const { error } = await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: f.querySelector('#r-com').value || null, tipo: f.querySelector('#r-tipo').value, texto, quando: localParaISO(f.querySelector('#r-quando').value) || new Date().toISOString() });
    if (error && /tipo_check/.test(error.message || '')) { avisar('Para registrar "apresentação feita", falta rodar o script 23-prospeccao.sql no Supabase.', true); return; }
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Registrado.'); j.fechar(); if (aoSalvar) aoSalvar();
  });
}

// Registrar uma conversa na ficha da empresa: liga a uma oportunidade em aberto (o funil anda sozinho) ou fica só no histórico.
function janelaConversaEmpresa(ctx, e, contatos, abertas, aoSalvar) {
  const ordem = (o) => ETAPAS.findIndex(([k]) => k === o.etapa);
  const ops = [...abertas].sort((a, b) => ordem(b) - ordem(a));
  const html = `<form id="f-ce" class="grade" style="gap:12px" novalidate>
    <div class="grade g3" style="gap:10px"><div class="campo"><label for="ce-tipo">O que foi</label><select id="ce-tipo">${OPCOES_REGISTRO.map(([k, n]) => `<option value="${k}"${k === 'reuniao' ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="campo"><label for="ce-com">Com quem</label><select id="ce-com"><option value="">—</option>${contatos.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label for="ce-quando">Quando</label><input type="datetime-local" id="ce-quando" value="${isoParaLocal(new Date().toISOString())}"></div></div>
    <div class="campo"><label for="ce-op">Em qual oportunidade</label><select id="ce-op" data-busca="nao"><option value="">Só no histórico da empresa</option>${ops.map((o, i) => `<option value="${o.id}"${i === 0 ? ' selected' : ''}>${esc(o.titulo)} · ${NOME_ETAPA[o.etapa]}</option>`).join('')}</select>
      <small>Ligada a uma oportunidade, a conversa faz o funil andar (ligação, e-mail ou WhatsApp → Primeiro contato; reunião → Reunião marcada).</small></div>
    <div class="campo"><label for="ce-texto">O que conversaram *</label><textarea id="ce-texto" placeholder="Resumo da conversa, o que o cliente pediu, próximos passos"></textarea></div>
    <div class="linha"><button class="btn pri" type="submit">Registrar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
  const j = janela(`Registrar conversa · ${e.nome}`, html, { largura: 620 });
  j.corpo.querySelector('#f-ce').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget, texto = f.querySelector('#ce-texto').value.trim();
    if (!texto) { avisar('Escreva o que conversaram.', true); return; }
    const corpo = { empresa_id: e.id, oportunidade_id: f.querySelector('#ce-op').value || null, contato_id: f.querySelector('#ce-com').value || null,
      tipo: f.querySelector('#ce-tipo').value, texto, quando: localParaISO(f.querySelector('#ce-quando').value) || new Date().toISOString() };
    let { error } = await sb.from('interacoes').insert(corpo);
    if (error && /empresa_id/.test(error.message || '') && corpo.oportunidade_id) ({ error } = await sb.from('interacoes').insert({ ...corpo, empresa_id: undefined }));
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Conversa registrada.'); j.fechar(); if (aoSalvar) aoSalvar();
  });
}

// ---------- empresa (ficha do cliente) ----------
async function paginaEmpresa(ctx, el, id) {
  const SEL_H = '*, por_perfil:perfis!interacoes_por_fkey(nome)';
  const [emp, d, prog, turm, hEmp] = await Promise.all([sb.from('empresas').select('*').eq('id', id).single(), carregar(),
    sb.from('programas').select('id, nome, status, inicio, fim_previsto').eq('empresa_id', id), sb.from('turmas').select('id, nome, status, inicio, fim_previsto').eq('empresa_id', id),
    sb.from('interacoes').select(SEL_H).eq('empresa_id', id).order('quando', { ascending: false })]);
  if (emp.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(emp.error))}</div>`; return; }
  const e = emp.data;
  const daLista = d.empresas.find((x) => x.id === id);                            // o resumo das notas já veio junto (script 62)
  if (daLista) for (const k of ['qtd_notas', 'total_notas', 'primeira_nota_em', 'ultima_nota_em']) if (k in daLista) e[k] = daLista[k];
  const contatos = d.contatos.filter((c) => c.empresa_id === id && c.ativo !== false);
  const ops = d.oportunidades.filter((o) => o.empresa_id === id);
  // conversas com a empresa: as registradas direto nela + as das oportunidades (sem as mudanças automáticas)
  const hOps = ops.length ? await sb.from('interacoes').select(SEL_H).in('oportunidade_id', ops.map((o) => o.id)).order('quando', { ascending: false }) : { data: [] };
  const vistos = new Set();
  const conversas = [...(hEmp.error ? [] : hEmp.data || []), ...(hOps.error ? [] : hOps.data || [])]
    .filter((h) => !vistos.has(h.id) && vistos.add(h.id) && h.tipo !== 'sistema' && h.tipo !== 'etapa')
    .sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
  const nomeContato = (cid) => (cid && (d.contatos.find((c) => c.id === cid) || {}).nome) || '';
  const recarregar = () => ctx.irPara(`#/vendas/empresa/${id}`);
  const com23 = 'sistema' in e;                                                     // campos do script 23 já existem
  const auto = situacaoAuto(id, d);
  const comNotas = 'endereco' in e;                                                 // campos do script 32 já existem
  el.innerHTML = `
    <div class="cab"><div><a class="peq" href="#/vendas/clientes">← Clientes</a><h1>${esc(e.nome)}</h1><p class="sub">${seloSituacao(situacaoDe(e, d))} ${ops.filter(aberta).length} oportunidade(s) em aberto · ${ops.filter((o) => o.etapa === 'fechado').length} fechada(s)</p></div>
      <div class="acoes"><a class="btn pri" href="#/vendas/empresa/${id}/historico" title="Notas fiscais, pagamentos, conversas, propostas, encontros e sessões, do mais novo para o mais antigo">📜 Histórico completo</a>${botaoBuscarRh(e, 'btn')}<a class="btn" href="#/clientes/${id}" title="Formulário completo do cliente (pode mandar o link para o cliente preencher)">📋 Cadastro completo</a><button class="btn" type="button" id="nova-op">+ Nova oportunidade</button></div></div>
    <div class="grade g2" style="align-items:start">
      <div class="grade" style="gap:14px">
        <div class="cartao"><h3>Dados da empresa</h3><form id="f-emp" class="grade mt" style="gap:10px" novalidate>
          <div class="grade g2" style="gap:10px">
            <div class="campo"><label for="em-nome">Nome fantasia <small class="apagado">(o nome nas listas e relatórios)</small></label><input type="text" id="em-nome" value="${esc(e.nome)}"></div>
            <div class="campo"><label for="em-razao">Razão social <small class="apagado">(como sai na nota fiscal)</small></label><input type="text" id="em-razao" value="${esc(e.razao_social || '')}"${e.razao_social ? '' : ' placeholder="Ex.: Cooperativa de Crédito … Ltda."'}></div></div>
          <div class="grade g3" style="gap:10px">
            <div class="campo"><label for="em-tipo">Tipo</label><select id="em-tipo"><option value="">—</option><option value="cooperativa"${e.tipo === 'cooperativa' ? ' selected' : ''}>Cooperativa</option><option value="empresa"${e.tipo === 'empresa' ? ' selected' : ''}>Empresa</option><option value="outro"${e.tipo === 'outro' ? ' selected' : ''}>Outro</option></select></div>
            <div class="campo"><label for="em-cidade">Cidade</label><input type="text" id="em-cidade" value="${esc(e.cidade || '')}"></div>
            <div class="campo"><label for="em-uf">UF</label><input type="text" id="em-uf" maxlength="2" value="${esc(e.uf || '')}"></div></div>
          <div class="grade g3" style="gap:10px">
            <div class="campo"><label for="em-porte">Porte</label><input type="text" id="em-porte" placeholder="Ex.: 200 pessoas" value="${esc(e.porte || '')}"></div>
            <div class="campo"><label for="em-origem">Como chegou</label><select id="em-origem"><option value="">—</option>${ORIGENS.map((x) => `<option${x === e.origem ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
            <div class="campo"><label for="em-site">Site</label><input type="text" id="em-site" value="${esc(e.site || '')}"></div></div>
          ${com23 ? `<div class="grade g3" style="gap:10px">
            <div class="campo"><label for="em-telefone">Telefone</label><input type="tel" id="em-telefone" value="${esc(e.telefone || '')}"></div>
            <div class="campo"><label for="em-email">E-mail geral</label><input type="email" id="em-email" value="${esc(e.email || '')}"></div>
            <div class="campo"><label for="em-cnpj">CNPJ</label><input type="text" id="em-cnpj" value="${esc(e.cnpj || '')}"></div></div>
          <div class="grade g3" style="gap:10px">
            <div class="campo"><label for="em-sistema">Sistema</label><input type="text" id="em-sistema" placeholder="Ex.: Sicoob" value="${esc(e.sistema || '')}"></div>
            <div class="campo"><label for="em-central">Central</label><input type="text" id="em-central" value="${esc(e.central || '')}"></div>
            <div class="campo"><label for="em-situacao">Situação</label><select id="em-situacao">
              <option value="">Automática: ${SITUACOES[auto][0].toLowerCase()}</option>${Object.entries(SITUACOES).map(([k, [n]]) => `<option value="${k}"${k === e.situacao ? ' selected' : ''}>${n}</option>`).join('')}</select>
              <small>Automática = ${TEXTO_ATIVO} (nota fiscal, turma, programa em andamento ou venda fechada) = ativo; já comprou antes = inativo.</small></div></div>
          ${'carteira_id' in e ? `<div class="grade g2" style="gap:10px">
            <div class="campo"><label for="em-segmento">Segmento</label><input type="text" id="em-segmento" placeholder="Ex.: Cooperativa de crédito" value="${esc(e.segmento || '')}"></div>
            <div class="campo"><label for="em-carteira">Carteira de</label><select id="em-carteira"><option value="">Sem carteira</option>${d.equipe.filter((p) => p.papel === 'admin' || p.id === e.carteira_id).map((p) => `<option value="${p.id}"${p.id === e.carteira_id ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
              <small>Quem cuida deste cliente (script 106). Aparece no filtro "Carteira" dos Melhores clientes, no Financeiro.</small></div></div>` : ''}
          ${comNotas ? `<div class="grade" style="gap:10px;grid-template-columns:3fr 1fr">
            <div class="campo"><label for="em-endereco">Endereço</label><input type="text" id="em-endereco" value="${esc(e.endereco || '')}"></div>
            <div class="campo"><label for="em-cep">CEP</label><input type="text" id="em-cep" value="${esc(e.cep || '')}"></div></div>` : ''}
` : ''}
          <div class="campo"><label for="em-obs">Observações</label><textarea id="em-obs">${esc(e.observacoes || '')}</textarea></div>
          <div class="linha"><button class="btn pri" type="submit">Salvar</button></div></form></div>
        <div class="cartao"><div class="linha" style="flex-wrap:wrap"><h3 style="flex:1">Contatos</h3><a class="btn peq" href="${esc(linkEmpresaLinkedin(e))}" target="_blank" rel="noopener" title="Procura a página da empresa no LinkedIn">LinkedIn da empresa</a><button class="btn peq" type="button" id="novo-contato">+ Contato</button></div>
          <div class="lista mt" id="lista-contatos">${contatos.length ? contatos.map((c) => htmlContato(c, null)).join('') : '<p class="apagado">Nenhum contato.</p>'}</div></div>
      </div>
      <div class="grade" style="gap:14px">
        <div class="cartao"><h3>Oportunidades</h3><div class="lista mt">${ops.length ? ops.map((o) => `<a class="item" href="#/vendas/oportunidade/${o.id}" style="grid-template-columns:1fr auto"><span><span class="nome">${esc(o.titulo)}</span><br><span class="info">${SERVICOS[o.servico] || ''} · ${dinheiro(o.valor)} · ${NOME_ETAPA[o.etapa]}${o.responsavel ? ` · ${esc(primeiroNome(o.responsavel.nome))}` : ''}</span></span>${seloTemp(o) || `<span class="selo ${o.etapa === 'fechado' ? '' : 'erro'}">${NOME_ETAPA[o.etapa]}</span>`}</a>`).join('') : '<p class="apagado">Nenhuma oportunidade ainda.</p>'}</div></div>
        <div class="cartao"><h3>Programas e turmas na plataforma</h3><div class="lista mt">${[...(prog.data || []).map((p) => `<a class="item" href="#/painel/programa/${p.id}" style="grid-template-columns:1fr auto"><span><span class="nome">${esc(p.nome)}</span><br><span class="info">Mentoria individual · ${dataBR(p.inicio)} a ${dataBR(p.fim_previsto)}</span></span><span class="selo neutro">${esc(p.status)}</span></a>`),
          ...(turm.data || []).map((t) => `<a class="item" href="#/turma/${t.id}" style="grid-template-columns:1fr auto"><span><span class="nome">${esc(t.nome)}</span><br><span class="info">Turma · ${dataBR(t.inicio)} a ${dataBR(t.fim_previsto)}</span></span><span class="selo neutro">${esc(t.status)}</span></a>`)].join('') || '<p class="apagado">Nenhum programa nem turma na plataforma.</p>'}</div></div>
        <div class="cartao"><div class="linha"><h3 style="flex:1">Conversas com a empresa</h3><button class="btn peq pri" type="button" id="nova-conversa">+ Registrar conversa</button></div>
          ${conversas.length ? `<p class="peq apagado">${conversas.length} ${conversas.length === 1 ? 'registro' : 'registros'} · última em ${quandoConversa(conversas[0].quando)}</p>` : ''}
          <div class="hist mt" id="conversas">${conversas.length ? conversas.map((h, i) => {
            const op = h.oportunidade_id ? ops.find((o) => o.id === h.oportunidade_id) : null;
            return `<div class="hist-item"${i >= 12 ? ' data-mais hidden' : ''}><span class="hist-icone">${ICONE[h.tipo] || '•'}</span><div>
              <div class="peq apagado">${quandoConversa(h.quando)} · ${h.tipo === 'reuniao' ? 'Reunião' : TIPOS_INTERACAO[h.tipo] || h.tipo}${nomeContato(h.contato_id) ? ` · com ${esc(nomeContato(h.contato_id))}` : ''}${h.por_perfil ? ` · ${esc(primeiroNome(h.por_perfil.nome))}` : ''}${op ? ` · <a href="#/vendas/oportunidade/${op.id}">${esc(op.titulo)}</a>` : ''}</div>
              <div style="white-space:pre-wrap">${esc(String(h.texto || '').replace(/\s*\(planilha de controle\)\s*$/, ''))}</div></div></div>`;
          }).join('') : '<p class="apagado">Nenhuma conversa registrada ainda.</p>'}</div>
          ${conversas.length > 12 ? `<button class="btn peq mt" type="button" id="ver-conversas">Ver todas (${conversas.length})</button>` : ''}</div>
        ${e.qtd_notas ? '<div class="cartao" id="notas-fiscais"><p class="apagado">Carregando as notas fiscais…</p></div>' : ''}
      </div></div>`;
  el.querySelector('#ver-conversas')?.addEventListener('click', (ev) => { el.querySelectorAll('#conversas [data-mais]').forEach((x) => { x.hidden = false; }); ev.currentTarget.remove(); });
  el.querySelector('#nova-conversa').addEventListener('click', () => janelaConversaEmpresa(ctx, e, contatos, ops.filter(aberta), recarregar));
  if (e.qtd_notas) import('./notas-fiscais.js').then(({ cartaoNotas }) => cartaoNotas(el.querySelector('#notas-fiscais'), id));
  el.querySelector('#f-emp').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = (k) => el.querySelector(`#em-${k}`).value.trim();
    const corpo = { nome: v('nome') || e.nome, razao_social: v('razao') || null, tipo: v('tipo') || null, cidade: v('cidade') || null, uf: v('uf').toUpperCase() || null, porte: v('porte') || null, origem: v('origem') || null, site: v('site') || null, observacoes: v('obs') || null };
    if (com23) Object.assign(corpo, { telefone: v('telefone') || null, email: v('email').toLowerCase() || null, cnpj: v('cnpj') || null, sistema: v('sistema') || null, central: v('central') || null, situacao: v('situacao') || null });
    if (comNotas) Object.assign(corpo, { endereco: v('endereco') || null, cep: v('cep') || null });
    if ('carteira_id' in e) Object.assign(corpo, { segmento: v('segmento') || null, carteira_id: v('carteira') || null });
    const { error } = await sb.from('empresas').update(corpo).eq('id', id);
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Dados da empresa salvos.'); recarregar();
  });
  el.querySelector('#nova-op').addEventListener('click', () => formOportunidade(ctx, d, { empresaId: id }, (o) => ctx.irPara(`#/vendas/oportunidade/${o.id}`)));
  el.querySelector('#novo-contato').addEventListener('click', () => formContato(ctx, { empresaId: id }, recarregar));
  el.querySelector('#lista-contatos').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-c-acao]'); if (!b) return;
    const c = contatos.find((x) => x.id === b.dataset.c);
    if (b.dataset.cAcao === 'editar') formContato(ctx, { contato: c }, recarregar);
    else if (b.dataset.cAcao === 'whats') window.open(linkWhats(c.whatsapp, `Olá, ${primeiroNome(c.nome)}! Aqui é ${primeiroNome(ctx.perfil.nome)}, da Mentorei.`), '_blank', 'noopener');
    else if (b.dataset.cAcao === 'email') { const op = ops.find(aberta) || ops[0]; if (op) janelaEmail(ctx, { ...op, empresa: e }, contatos, c, recarregar); else window.location.href = `mailto:${c.email}`; }
  });
}

// ---------- clientes ----------
// filtros dos clientes (continuam ao voltar)
const estC = { texto: '', situacao: '', sistema: '', limite: 200 };
function abaClientes(ctx, el, d, recarregar) {
  const sit = new Map(d.empresas.map((e) => [e.id, situacaoDe(e, d)]));
  const conta = (s) => d.empresas.filter((e) => sit.get(e.id) === s).length;
  const sistemas = [...new Set(d.empresas.map((e) => e.sistema).filter(Boolean))].sort();
  el.innerHTML = `<div class="linha ag-filtros"><input type="search" id="c-texto" placeholder="Empresa, contato, cidade…" value="${esc(estC.texto)}" style="width:auto;min-width:240px" aria-label="Procurar">
      ${sistemas.length ? `<select id="c-sistema" aria-label="Sistema"><option value="">Todos os sistemas</option>${sistemas.map((s) => `<option${s === estC.sistema ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
      <button class="btn peq" type="button" id="nova-emp">+ Nova empresa</button><button class="btn peq" type="button" id="importar-notas">Importar notas fiscais</button><a class="btn peq" href="#/clientes" title="O que falta no cadastro de cada cliente">📋 Cadastro dos clientes</a>
      <span class="peq apagado">${d.empresas.length} empresas · ${d.contatos.filter((c) => c.ativo !== false).length} contatos · ${d.contatos.filter((c) => c.marketing && c.ativo !== false).length} na lista de marketing</span></div>
    <div class="chips" id="c-sit" style="margin-bottom:10px">${[['', 'Todas', d.empresas.length], ...Object.keys(SITUACOES).map((k) => [k, PLURAL_SITUACAO[k], conta(k)])]
      .map(([k, n, q]) => `<button type="button" class="btn peq${k === estC.situacao ? ' escuro' : ''}" data-sit="${k}">${n}<span class="n">${q}</span></button>`).join('')}</div>
    <div class="tabela cartao" style="padding:0"><table id="tab"><thead><tr><th>Empresa</th><th>Situação</th><th>Tipo · cidade</th><th>Contatos</th><th>No funil</th><th>Fechado</th><th>Notas fiscais</th><th>Último contato</th></tr></thead><tbody></tbody></table></div>
    <div class="linha mt" id="c-mais"></div>`;
  const desenhar = () => {
    const t = norm(estC.texto);
    const filtradas = d.empresas.filter((e) => {
      if (estC.situacao && sit.get(e.id) !== estC.situacao) return false;
      if (estC.sistema && e.sistema !== estC.sistema) return false;
      if (!t) return true;
      const cs = d.contatos.filter((c) => c.empresa_id === e.id).map((c) => c.nome);
      return norm([e.nome, e.razao_social, e.cnpj, e.cidade, e.uf, e.sistema, e.central, ...cs].join(' ')).includes(t);
    });
    const linhas = filtradas.slice(0, estC.limite).map((e) => {
      const cs = d.contatos.filter((c) => c.empresa_id === e.id && c.ativo !== false);
      const ops = d.oportunidades.filter((o) => o.empresa_id === e.id);
      const ab = ops.filter(aberta), fe = ops.filter((o) => o.etapa === 'fechado');
      // etapa mais adiantada entre as abertas
      const etapa = ab.map((o) => o.etapa).sort((a, b) => ETAPAS.findIndex(([k]) => k === b) - ETAPAS.findIndex(([k]) => k === a))[0];
      const conv = d.conversas && d.conversas.get(e.id);
      const ult = ops.filter(noFunil).concat(fe).map((o) => o.ultima_interacao_em).concat(conv ? [conv.quando] : []).filter(Boolean).sort().pop();
      return `<tr class="clicavel" data-ir="#/vendas/empresa/${e.id}"><td><b>${esc(e.nome)}</b></td><td>${seloSituacao(sit.get(e.id))}</td>
        <td class="peq">${[e.sistema || e.tipo, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).map(esc).join(' · ') || '—'}</td>
        <td class="peq">${cs.map((c) => esc(c.nome)).join(', ') || '—'}</td>
        <td class="peq">${etapa ? `${NOME_ETAPA[etapa]}${ab.some(noFunil) ? ` · ${dinheiro(ab.filter(noFunil).reduce((a, o) => a + Number(o.valor || 0), 0))}` : ''}` : '—'}</td>
        <td>${fe.length ? `${fe.length} · ${dinheiro(fe.reduce((a, o) => a + Number(o.valor || 0), 0))}` : '—'}</td>
        <td class="peq">${e.qtd_notas ? `${dinheiro(e.total_notas)}<div class="apagado">${e.qtd_notas} · última ${dataBR(e.ultima_nota_em)}</div>` : '—'}</td><td class="peq">${ult ? `${diaConversa(ult)}${diasDesde(ult) > 90 ? ' ❄' : ''}` : '—'}</td></tr>`;
    });
    el.querySelector('tbody').innerHTML = linhas.join('') || `<tr><td colspan="8" class="apagado">Nenhuma empresa${t ? ' com esse nome' : ''}.</td></tr>`;
    el.querySelector('#c-mais').innerHTML = filtradas.length > estC.limite ? `<span class="peq apagado">Mostrando ${estC.limite} de ${filtradas.length}.</span><button class="btn peq" type="button" id="c-mais-btn">Mostrar mais</button>` : '';
  };
  el.querySelector('#c-texto').addEventListener('input', (ev) => { estC.texto = ev.target.value; desenhar(); });
  el.querySelector('#c-sistema')?.addEventListener('input', (ev) => { estC.sistema = ev.target.value; desenhar(); });
  el.querySelector('#c-sit').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-sit]'); if (!b) return;
    estC.situacao = b.dataset.sit; el.querySelectorAll('#c-sit [data-sit]').forEach((x) => x.classList.toggle('escuro', x === b)); desenhar();
  });
  el.querySelector('#c-mais').addEventListener('click', (ev) => { if (ev.target.closest('#c-mais-btn')) { estC.limite += 200; desenhar(); } });
  el.querySelector('#tab').addEventListener('click', (ev) => { const tr = ev.target.closest('[data-ir]'); if (tr) location.hash = tr.dataset.ir; });
  el.querySelector('#importar-notas').addEventListener('click', async () => (await import('./notas-fiscais.js')).janelaImportarNotas(ctx, d, recarregar));
  el.querySelector('#nova-emp').addEventListener('click', async () => {
    const nome = window.prompt('Nome fantasia do cliente (o nome curto; a razão social da nota você completa na ficha):'); if (!nome || !nome.trim()) return;
    const { data, error } = await sb.from('empresas').insert({ nome: nome.trim() }).select('id').single();
    if (error) avisar(explicarErro(error), true); else ctx.irPara(`#/vendas/empresa/${data.id}`);
  });
  desenhar();
}

// ---------- relatórios ----------
async function abaRelatorios(ctx, raiz, d, sub = 'conversao') {
  raiz.innerHTML = `<div class="chips" style="margin-bottom:14px">${[['conversao', 'Conversão de vendas'], ['geral', 'Pipeline e resultados'], ['propostas-2025', 'Propostas de 2025']].map(([k, n]) => `<a class="btn peq${k === sub ? ' escuro' : ''}" href="#/vendas/relatorios/${k}">${n}</a>`).join('')}</div><div id="rel-aviso"></div><div id="rel-corpo"></div>`;
  const el = raiz.querySelector('#rel-corpo');
  // propostas antigas da planilha (script 107): marcar o que aconteceu com cada uma
  if (sub === 'propostas-2025') return (await import('./propostas-planilha.js')).secaoPropostasPlanilha(ctx, el, d);
  if (sub === 'conversao') { import('./propostas-planilha.js').then((m) => m.avisoPendentes(raiz.querySelector('#rel-aviso'))).catch(() => {}); return (await import('./vendas-conversao.js')).secaoConversao(ctx, el, d); }
  const ops = d.oportunidades;
  const h = hojeISO(), mes = h.slice(0, 7), ano = h.slice(0, 4);
  const soma = (l) => l.reduce((a, o) => a + Number(o.valor || 0), 0);
  const abertas = ops.filter(noFunil), fechadas = ops.filter((o) => o.etapa === 'fechado'), perdidas = ops.filter((o) => o.etapa === 'perdido');
  // funil por sistema (cooperativas das listas de prospecção): quantas em cada etapa
  const comSistema = ops.filter((o) => o.empresa && o.empresa.sistema);
  const sistemas = [...new Set(comSistema.map((o) => o.empresa.sistema))].sort((a, b) => comSistema.filter((o) => o.empresa.sistema === b).length - comSistema.filter((o) => o.empresa.sistema === a).length);
  const funilSistemas = sistemas.length ? `<div class="cartao mt"><h3>Prospecção: funil por sistema</h3><p class="peq apagado">Quantas cooperativas de cada sistema estão em cada etapa.</p>
    <div class="tabela mt"><table><tr><th>Sistema</th>${ETAPAS.map(([, n]) => `<th class="peq">${n}</th>`).join('')}<th>Total</th></tr>
    ${sistemas.map((s) => { const l = comSistema.filter((o) => o.empresa.sistema === s); return `<tr><td><a href="#/vendas/prospeccao/${encodeURIComponent(s)}"><b>${esc(s)}</b></a></td>${ETAPAS.map(([k]) => { const q = l.filter((o) => o.etapa === k).length; return `<td${q ? '' : ' class="apagado"'}>${q || '—'}</td>`; }).join('')}<td><b>${l.length}</b></td></tr>`; }).join('')}
    </table></div></div>` : '';
  const fechMes = fechadas.filter((o) => (o.fechado_em || '').slice(0, 7) === mes), fechAno = fechadas.filter((o) => (o.fechado_em || '').slice(0, 4) === ano);
  const { data: metas } = await sb.from('metas_vendas').select('*');
  const meta = (metas || []).find((m) => String(m.mes).slice(0, 7) === mes);
  const ticket = fechadas.length ? soma(fechadas) / fechadas.length : null;
  const tempo = fechadas.filter((o) => o.fechado_em).map((o) => (new Date(o.fechado_em) - new Date(o.criado_em)) / 86400000);
  const tempoMedio = tempo.length ? Math.round(tempo.reduce((a, b) => a + b, 0) / tempo.length) : null;
  const agrupar = (lista, chave) => { const m = new Map(); for (const o of lista) { const k = chave(o) || '—'; if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return [...m.entries()].sort((a, b) => soma(b[1]) - soma(a[1])); };
  const tabela = (titulo, grupos, extra = '') => `<div class="cartao"><h3>${titulo}</h3>${extra}<div class="tabela mt"><table><tr><th></th><th>Quantas</th><th>Valor</th></tr>${grupos.map(([k, l]) => `<tr><td>${esc(k)}</td><td>${l.length}</td><td>${dinheiro(soma(l))}</td></tr>`).join('') || '<tr><td colspan="3" class="apagado">Nada ainda.</td></tr>'}</table></div></div>`;
  const meses = []; for (let i = 11; i >= 0; i--) { const dt = new Date(Date.UTC(Number(ano), Number(h.slice(5, 7)) - 1 - i, 1)); meses.push(dt.toISOString().slice(0, 7)); }
  const nomeMes = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  el.innerHTML = `
    <div class="grade g4">
      <div class="cartao numero"><b>${dinheiro(soma(abertas))}</b><span>pipeline em aberto (${abertas.length})</span></div>
      <div class="cartao numero"><b>${dinheiro(abertas.reduce((a, o) => a + Number(o.valor || 0) * chanceDe(o) / 100, 0))}</b><span>projeção ponderada pela chance</span></div>
      <div class="cartao numero"><b>${dinheiro(soma(fechMes))}</b><span>fechado neste mês (${fechMes.length})${meta ? ` · meta ${dinheiro(meta.valor)} · ${Math.round(soma(fechMes) / Number(meta.valor) * 100)}%` : ''}</span></div>
      <div class="cartao numero"><b>${dinheiro(soma(fechAno))}</b><span>fechado no ano (${fechAno.length})</span></div></div>
    <div class="grade g4 mt">
      <div class="cartao numero"><b>${abertas.filter((o) => temperatura(o) === 'quente').length}</b><span>🔥 quentes (interação há menos de 20 dias) · ${dinheiro(soma(abertas.filter((o) => temperatura(o) === 'quente')))}</span></div>
      <div class="cartao numero"><b>${abertas.filter((o) => temperatura(o) === 'esfriando').length}</b><span>❄ esfriando (mais de 3 meses sem interação) · ${dinheiro(soma(abertas.filter((o) => temperatura(o) === 'esfriando')))}</span></div>
      <div class="cartao numero"><b>${ticket == null ? '—' : dinheiro(ticket)}</b><span>ticket médio das fechadas</span></div>
      <div class="cartao numero"><b>${tempoMedio == null ? '—' : `${tempoMedio} dias`}</b><span>tempo médio para fechar</span></div></div>
    <div class="cartao mt"><div class="linha"><h3 style="flex:1">Meta da Mentorei no mês</h3><input type="number" id="meta-valor" min="0" step="100" placeholder="R$" value="${meta ? meta.valor : ''}" style="width:160px"><button class="btn peq" type="button" id="meta-salvar">Salvar meta de ${nomeMes(mes)}</button><a class="btn peq" href="#/vendas/metas">Metas por pessoa e comissão →</a></div></div>
    ${funilSistemas}
    <div class="grade g2 mt" style="align-items:start">
      ${tabela('Por etapa (em aberto)', ETAPAS.filter(([k]) => noFunil({ etapa: k })).map(([k, n]) => [n, abertas.filter((o) => o.etapa === k)]))}
      ${tabela('Perdidas: por que não fechou', agrupar(perdidas, (o) => MOTIVOS[motivoDe(o)] || 'Sem motivo registrado'))}
      ${tabela('Por responsável (em aberto)', agrupar(abertas, (o) => (o.responsavel && o.responsavel.nome) || 'Sem responsável'))}
      ${tabela('Fechadas no ano, por responsável', agrupar(fechAno, (o) => (o.responsavel && o.responsavel.nome) || 'Sem responsável'))}
      ${tabela('Por serviço (em aberto)', agrupar(abertas, (o) => SERVICOS[o.servico]))}
      ${tabela('Fechadas no ano, por serviço', agrupar(fechAno, (o) => SERVICOS[o.servico]))}
      ${tabela('De onde vêm (todas)', agrupar(ops, (o) => o.origem || (o.empresa && o.empresa.origem)))}
      <div class="cartao"><h3>Fechado por mês (12 meses)</h3><div class="tabela mt"><table><tr><th>Mês</th><th>Quantas</th><th>Valor</th><th>Meta</th></tr>${meses.map((m) => { const l = fechadas.filter((o) => (o.fechado_em || '').slice(0, 7) === m); const mt = (metas || []).find((x) => String(x.mes).slice(0, 7) === m); return `<tr><td>${nomeMes(m)}</td><td>${l.length}</td><td>${dinheiro(soma(l))}</td><td class="peq apagado">${mt ? dinheiro(mt.valor) : '—'}</td></tr>`; }).join('')}</table></div></div>
    </div>`;
  el.querySelector('#meta-salvar').addEventListener('click', async () => {
    const v = el.querySelector('#meta-valor').value;
    if (v === '') { avisar('Escreva o valor da meta.', true); return; }
    const { error } = await sb.from('metas_vendas').upsert({ mes: `${mes}-01`, valor: Number(v), atualizado_em: new Date().toISOString() });
    if (error) { avisar(explicarErro(error), true); return; }
    avisar('Meta salva.'); ctx.irPara('#/vendas/relatorios/geral');
  });
}

// ---------- modelos de mensagem ----------
// E-mail, WhatsApp e roteiros de ligação (script 85). Cada modelo diz para quem é (público): nas janelas de e-mail, WhatsApp e
// roteiro, os do mesmo tipo do contato aparecem primeiro e o primeiro deles já vem escolhido.
async function abaModelos(ctx, el, recarregar) {
  const { data, error } = await sb.from('modelos_mensagem').select('*').order('ordem');
  if (error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(error))}</div>`; return; }
  const ms = [...(data || []), ...ROTEIROS_PADRAO.filter((p) => !(data || []).some((m) => m.canal === 'ligacao' && m.nome === p.nome))];
  const seloPub = (m) => (m.publico && m.publico !== 'geral' ? ` <span class="selo">${PUBLICOS[m.publico]}</span>` : '');
  const bloco = (canal, titulo, ajuda) => `<div class="cartao"><div class="linha"><h3 style="flex:1">${titulo}</h3><button class="btn peq" type="button" data-novo="${canal}">+ ${canal === 'ligacao' ? 'Roteiro' : 'Modelo'}</button></div>
    <p class="peq apagado">${ajuda}</p>
    <div class="lista mt">${ms.filter((m) => m.canal === canal).sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map((m) => `<button type="button" class="item" data-editar="${m.id}" style="grid-template-columns:1fr auto;text-align:left;font:inherit;cursor:pointer"><span><span class="nome">${esc(m.nome)}</span>${seloPub(m)}${m.etapa ? ` <span class="selo neutro">${NOME_ETAPA[m.etapa] || m.etapa}</span>` : ''}<br><span class="info">${esc((m.assunto ? `${m.assunto} · ` : '') + String(m.texto || '').replace(/\s+/g, ' ').slice(0, 110))}…</span></span><span class="peq apagado">Editar</span></button>`).join('') || '<p class="apagado">Nenhum modelo.</p>'}</div></div>`;
  el.innerHTML = `<p class="peq apagado" style="margin-bottom:12px">Use {contato}, {empresa}, {responsavel}, {servico} e {valor}: a plataforma troca pelos dados da oportunidade na hora de usar. Os modelos marcados como <b>Cliente inativo</b>, <b>Cooperativa (prospecção)</b> ou <b>Retorno de proposta</b> já vêm escolhidos quando o contato é desse tipo.</p>
    <div class="grade g2" style="align-items:start">${bloco('email', 'E-mail', 'Sai de contato@mentorei.com.br com o visual da Mentorei.')}${bloco('whatsapp', 'WhatsApp', 'Abre o WhatsApp com a mensagem pronta.')}</div>
    <div class="mt">${bloco('ligacao', '📋 Roteiros de ligação', 'Aparecem no botão "📋 Roteiro" do Meu dia e da oportunidade, com os nomes já trocados.')}</div>`;
  const form = (m) => {
    const html = `<form id="f-m" class="grade" style="gap:12px" novalidate>
      <div class="grade g2" style="gap:10px"><div class="campo"><label for="m-nome">Nome *</label><input type="text" id="m-nome" value="${esc(m.nome || '')}"></div>
        <div class="campo"><label for="m-canal">Tipo</label><select id="m-canal">${Object.entries(CANAIS).map(([k, n]) => `<option value="${k}"${m.canal === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="grade g2" style="gap:10px"><div class="campo"><label for="m-publico">Para quem</label><select id="m-publico">${Object.entries(PUBLICOS).map(([k, n]) => `<option value="${k}"${k === (m.publico || 'geral') ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="campo"><label for="m-etapa">Etapa (opcional)</label><select id="m-etapa"><option value="">—</option>${ETAPAS.map(([k, n]) => `<option value="${k}"${k === m.etapa ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="campo" id="m-assunto-c"><label for="m-assunto">Assunto (e-mail)</label><input type="text" id="m-assunto" value="${esc(m.assunto || '')}"></div>
      <div class="campo"><label for="m-texto">Texto *</label><textarea id="m-texto" style="min-height:${m.canal === 'ligacao' ? 340 : 180}px">${esc(m.texto || '')}</textarea></div>
      ${m.padrao ? '<p class="peq apagado">Este é um roteiro padrão da plataforma. Ao salvar, ele passa a ser o seu, do jeito que você deixar.</p>' : ''}
      <div class="linha"><button class="btn pri" type="submit">Salvar</button>${m.id && !m.padrao ? '<button class="btn perigo" type="button" id="m-apagar">Apagar</button>' : ''}<button class="btn" type="button" data-fechar>Desistir</button></div></form>`;
    const j = janela(m.id ? (m.canal === 'ligacao' ? 'Editar roteiro' : 'Editar modelo') : (m.canal === 'ligacao' ? 'Novo roteiro de ligação' : 'Novo modelo'), html, { largura: 720 });
    const f = j.corpo.querySelector('#f-m');
    const mostrarAssunto = () => { f.querySelector('#m-assunto-c').hidden = f.querySelector('#m-canal').value !== 'email'; };
    f.querySelector('#m-canal').addEventListener('input', mostrarAssunto); mostrarAssunto();
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const canal = f.querySelector('#m-canal').value;
      const corpo = { nome: f.querySelector('#m-nome').value.trim(), canal, publico: f.querySelector('#m-publico').value, etapa: f.querySelector('#m-etapa').value || null,
        assunto: canal === 'email' ? (f.querySelector('#m-assunto').value.trim() || null) : null, texto: f.querySelector('#m-texto').value.trim() };
      if (!corpo.nome || !corpo.texto) { avisar('Preencha nome e texto.', true); return; }
      if (await salvarModelo(m.id, corpo, m.ordem || ms.length + 1)) { avisar('Salvo.'); j.fechar(); recarregar(); }
    });
    f.querySelector('#m-apagar')?.addEventListener('click', async () => { if (!window.confirm('Apagar este modelo?')) return; await sb.from('modelos_mensagem').delete().eq('id', m.id); j.fechar(); recarregar(); });
  };
  el.addEventListener('click', (ev) => {
    const n = ev.target.closest('[data-novo]'); if (n) { form({ canal: n.dataset.novo, publico: 'geral' }); return; }
    const e = ev.target.closest('[data-editar]'); if (e) form(ms.find((m) => m.id === e.dataset.editar));
  });
}

// ---------- cartão do Painel ----------
export async function cartaoVendas(ctx, el) {
  // "A prospectar" fica fora das contas; só entra aqui quem já tem próximo contato marcado (ex.: ligar de novo)
  const SEL = 'id, titulo, etapa, valor, proximo_contato_em, proximo_contato_obs, ultima_interacao_em, empresa:empresas(nome), quem:perfis!oportunidades_proximo_contato_por_fkey(nome)';
  const [r, rp] = await Promise.all([sb.from('oportunidades').select(SEL).not('etapa', 'in', '(fechado,perdido,prospectar)'),
    sb.from('oportunidades').select(SEL).eq('etapa', 'prospectar').not('proximo_contato_em', 'is', null)]);
  const { data, error } = r;
  if (error) { el.innerHTML = ''; return; }
  const ops = data || [];
  const fimHoje = new Date(`${hojeISO()}T23:59:59-03:00`).getTime();
  const pend = ops.concat(rp.data || []).filter((o) => o.proximo_contato_em && new Date(o.proximo_contato_em).getTime() <= fimHoje).sort((a, b) => a.proximo_contato_em.localeCompare(b.proximo_contato_em));
  const sem = ops.filter((o) => !o.proximo_contato_em);
  const soma = ops.reduce((a, o) => a + Number(o.valor || 0), 0);
  el.innerHTML = `<div class="cartao destaque"><div class="linha"><h3 style="flex:1">Vendas: contatos para fazer ${pend.length ? `<span class="selo ${pend.some(atrasado) ? 'erro' : 'neutro'}">${pend.length}</span>` : ''}</h3><a class="btn peq" href="#/vendas/hoje">Abrir meu dia de vendas</a></div>
    <p class="peq apagado">${ops.length} oportunidade(s) em aberto · ${dinheiro(soma)} · 🔥 ${ops.filter((o) => temperatura(o) === 'quente').length} quentes · ❄ ${ops.filter((o) => temperatura(o) === 'esfriando').length} esfriando${sem.length ? ` · <span style="color:var(--erro)">${sem.length} sem próximo contato marcado</span>` : ''}</p>
    ${pend.length ? `<div class="lista mt">${pend.slice(0, 8).map((o) => `<a class="pend" href="#/vendas/oportunidade/${o.id}"><b style="${atrasado(o) ? 'color:var(--erro)' : ''}">${dataBR(o.proximo_contato_em)}</b><span>${esc(o.empresa ? o.empresa.nome : '')} · ${esc(o.proximo_contato_obs || o.titulo)}${o.quem ? ` · ${esc(primeiroNome(o.quem.nome))}` : ''}</span></a>`).join('')}${pend.length > 8 ? `<p class="peq apagado">e mais ${pend.length - 8}.</p>` : ''}</div>` : '<p class="peq apagado mt">Nenhum contato de venda para hoje.</p>'}</div>`;
}
