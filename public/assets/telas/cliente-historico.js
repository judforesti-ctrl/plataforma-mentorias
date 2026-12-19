// Histórico completo do cliente (pedido da Juliana, 19/12/2026: "quero poder entrar no cliente e ver todo o histórico dele, com
// contatos feitos, notas emitidas etc."). Rota #/vendas/empresa/<id>/historico, só administração (tem faturamento).
// O faturamento sai das notas fiscais emitidas pela mesma conta do Financeiro (carregar() de financeiro.js → d.fat), então o total
// daqui é o mesmo do ranking "Melhores clientes", do Desempenho e dos Relatórios. Contas puras em ../historico-cliente.js.
import { sb, esc, dataBR, horaBR, hojeISO, avisar, explicarErro } from '../base.js';
import * as H from '../historico-cliente.js';
import * as F from '../financeiro-regras.js';
import { carregar as carregarFinanceiro } from './financeiro.js';
import { NOME_ETAPA, SERVICOS, SITUACOES, seloSituacao, dinheiro, textoPerda, norm } from './vendas.js';

const TIPO_CONVERSA = { email: 'E-mail', whatsapp: 'WhatsApp', mensagem: 'Instagram / Messenger', reuniao: 'Reunião', apresentacao: 'Apresentação feita', ligacao: 'Ligação', nota: 'Anotação', proposta: 'Proposta' };
const NOME_TIPO = Object.fromEntries(H.TIPOS.map(([k, , n]) => [k, n]));
const POR_PAGINA = 50;
const mil = (v) => (Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : dinheiro(v));
const seloLinha = (estado) => { const [t, c] = F.ROTULO_ESTADO[estado] || [estado, 'neutro']; return `<span class="selo ${c === 'ruim' ? 'erro' : c}">${t}</span>`; };
const diasDesde = (d) => Math.round((Date.parse(hojeISO()) - Date.parse(String(d).slice(0, 10))) / 864e5);
// dia (AAAA-MM-DD) e hora de Brasília de uma data e hora; registro trazido de planilha (meia-noite em UTC) fica só com o dia
function diaHora(q) {
  const d = new Date(q);
  if (Number.isNaN(d.getTime())) return { data: '', hora: '' };
  if (!d.getUTCHours() && !d.getUTCMinutes() && !d.getUTCSeconds()) return { data: d.toISOString().slice(0, 10), hora: '' };
  return { data: d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), hora: horaBR(q) };
}
// lê em páginas (o Supabase entrega no máximo 1.000 por pedido); lista vazia = nada a pedir
async function emPaginas(montar) {
  const out = [];
  for (let de = 0; de < 20000; de += 1000) { const r = await montar().range(de, de + 999); if (r.error) return r; out.push(...(r.data || [])); if ((r.data || []).length < 1000) break; }
  return { data: out, error: null };
}
const pedirEm = (tabela, sel, coluna, ids) => (ids.length ? emPaginas(() => sb.from(tabela).select(sel).in(coluna, ids).order('id')) : Promise.resolve({ data: [], error: null }));

// o que fica aberto ao voltar para a página (aba, filtros da linha do tempo)
const EST = { aba: 'tempo', tipos: null, ano: '', busca: '', mostrar: POR_PAGINA, anoNotas: '' };

export async function render(ctx, el, id) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso">Só a administração vê o histórico dos clientes.</div>'; return; }
  el.innerHTML = '<p class="apagado">Juntando todo o histórico do cliente…</p>';
  let d;
  try { d = await carregarFinanceiro(); } catch (e) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(e))}</div>`; return; }
  const [emp, contatos, ops, convEmp, turmas, programas, sit] = await Promise.all([
    sb.from('empresas').select('*').eq('id', id).single(),
    sb.from('contatos').select('*').eq('empresa_id', id),
    sb.from('oportunidades').select('id, titulo, servico, valor, etapa, motivo_perda, motivo_perda_texto, responsavel_id, proximo_contato_em, proximo_contato_obs, turma_id, programa_id, fechado_em, perdido_em, criado_em, lista').eq('empresa_id', id),
    emPaginas(() => sb.from('interacoes').select('*').eq('empresa_id', id).order('id')),
    sb.from('turmas').select('id, nome, status, inicio, fim_previsto, formato').eq('empresa_id', id),
    sb.from('programas').select('id, nome, status, inicio, fim_previsto, sessoes_por_mentorado').eq('empresa_id', id),
    sb.rpc('situacao_clientes'),
  ]);
  if (emp.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(emp.error))}</div>`; return; }
  const e = emp.data;
  const opIds = (ops.data || []).map((o) => o.id);
  const turIds = (turmas.data || []).map((t) => t.id);
  const progIds = (programas.data || []).map((p) => p.id);
  const [convOps, propostas, mentorados, avaliacoes] = await Promise.all([
    pedirEm('interacoes', '*', 'oportunidade_id', opIds),
    pedirEm('propostas', 'id, oportunidade_id, versao, valor, status, enviada_em, criado_em', 'oportunidade_id', opIds),
    pedirEm('mentorados', 'id, programa_id, nome, status', 'programa_id', progIds),
    pedirEm('avaliacoes', 'id, turma_id, geral', 'turma_id', turIds),
  ]);
  const sessoes = await pedirEm('sessoes', 'id, mentorado_id, data_hora, situacao', 'mentorado_id', (mentorados.data || []).map((m) => m.id));

  // ---------- dados do cliente ----------
  const hoje = hojeISO(), ano = hoje.slice(0, 4);
  const situacao = e.situacao || ((sit.data || []).find((x) => x.empresa_id === id) || {}).situacao || null;
  const itens = d.fat ? d.fat.itens : [];
  const notas = H.notasDoCliente(itens, id);
  const anos = H.porAno(notas);
  const total = F.soma(notas, (n) => n.valor);
  const doAno = (a) => (anos.find((x) => x.ano === a) || { valor: 0 }).valor;
  const pos = H.posicaoNoRanking(itens, id, `${ano}-01-01`, hoje);
  const pagas = H.linhasPagasPor(e, d.planos, d.receber);
  const porOutros = H.notasPorOutros(itens, id, pagas);
  const linhaPorId = new Map(d.receber.map((l) => [l.id, l]));
  const planos = d.planos.filter((p) => p.empresa_id === id).map((p) => ({ ...H.resumoDoPlano(p, d.receber, hoje), repetido: d.repetidos && d.repetidos.has(p.id) }))
    .sort((a, b) => String(b.ultima || b.plano.criado_em || '').localeCompare(String(a.ultima || a.plano.criado_em || '')));
  const aFaturar = F.soma(planos.filter((r) => !r.repetido), (r) => r.aFaturar);
  const nomePessoa = (pid) => (d.pessoa(pid) || {}).nome || '';
  const primeiro = (t) => String(t || '').split(/\s+/)[0];
  const contatosLista = (contatos.data || []).slice().sort((a, b) => (b.ativo !== false) - (a.ativo !== false) || String(a.nome).localeCompare(String(b.nome)));
  const nomeContato = (cid) => (contatosLista.find((c) => c.id === cid) || {}).nome || '';
  const opsLista = (ops.data || []).slice().sort((a, b) => String(b.fechado_em || b.perdido_em || b.criado_em).localeCompare(String(a.fechado_em || a.perdido_em || a.criado_em)));
  const opPorId = new Map(opsLista.map((o) => [o.id, o]));
  const turmaPorId = new Map((turmas.data || []).map((t) => [t.id, t]));
  const modulos = d.modulos.filter((m) => turmaPorId.has(m.turma_id));
  const quemRecebeu = (n) => {
    if (n.origem === 'nota') return n.tomador && n.tomador !== id ? d.empresa(n.tomador).nome : '';
    const l = linhaPorId.get(n.refs[0]);
    const nome = l ? d.nomeTomador(l) : '';
    return nome && norm(nome) !== norm(e.nome) ? nome : '';
  };
  const situacaoDaNota = (n) => {
    if (n.origem === 'nota') return '<span class="apagado">nota importada</span>';
    const ls = n.refs.map((r) => linhaPorId.get(r)).filter(Boolean);
    if (!ls.length) return '';
    if (ls.every((l) => l.situacao === 'recebido')) return `<span class="selo ok">Recebida</span><br><small>${dataBR(ls.map((l) => l.recebido_em).filter(Boolean).sort().pop())}</small>`;
    const venc = ls.map((l) => l.vencimento).filter(Boolean).sort()[0];
    return `${seloLinha(F.estado(ls[0], hoje))}${venc ? `<br><small>vence ${dataBR(venc)}</small>` : ''}`;
  };
  const apelido = (k) => (d.cnpjs[k] ? d.cnpjs[k].apelido || d.cnpjs[k].nome : k);

  // ---------- linha do tempo ----------
  const vistos = new Set();
  const conversas = [...(convEmp.data || []), ...(convOps.data || [])].filter((h) => !vistos.has(h.id) && vistos.add(h.id) && h.tipo !== 'sistema' && h.tipo !== 'etapa');
  const sessoesFeitas = H.sessoesPorDia(sessoes.data || [], mentorados.data || [], hoje);
  const eventos = H.linhaDoTempo({
    notas: notas.map((n) => ({ data: n.data, numero: n.numero, valor: n.valor,
      texto: [n.programas.join(', '), quemRecebeu(n) && `nota para ${quemRecebeu(n)}`, `emitida pela ${apelido(n.cnpj)}`].filter(Boolean).join(' · ') })),
    recebidos: H.recebimentos(d.receber, id).map((r) => ({ ...r, texto: r.linhas.map((l) => l.descricao).filter(Boolean).join(' · ') })),
    conversas: conversas.map((h) => { const op = h.oportunidade_id && opPorId.get(h.oportunidade_id);
      return { ...diaHora(h.quando), titulo: `${TIPO_CONVERSA[h.tipo] || h.tipo}${nomeContato(h.contato_id) ? ` com ${nomeContato(h.contato_id)}` : ''}${h.por && nomePessoa(h.por) ? ` · ${primeiro(nomePessoa(h.por))}` : ''}`,
        texto: String(h.texto || '').replace(/\s*\(planilha de controle\)\s*$/, ''), link: op ? `#/vendas/oportunidade/${op.id}` : '' }; }),
    propostas: (propostas.data || []).filter((p) => p.enviada_em || p.status === 'rascunho' || p.status === 'aprovada').map((p) => { const op = opPorId.get(p.oportunidade_id) || {};
      return { data: String(p.enviada_em || p.criado_em).slice(0, 10), titulo: p.enviada_em ? `Proposta enviada${p.versao > 1 ? ` (versão ${p.versao})` : ''}` : `Proposta preparada${p.versao > 1 ? ` (versão ${p.versao})` : ''}, ainda não enviada`,
        texto: op.titulo || '', valor: Number(p.valor) || Number(op.valor) || null, link: `#/vendas/proposta/${p.id}` }; }),
    vendas: opsLista.flatMap((o) => [
      !o.lista && { data: String(o.criado_em).slice(0, 10), titulo: `Oportunidade aberta: ${o.titulo}`, texto: [SERVICOS[o.servico], o.etapa !== 'fechado' && o.etapa !== 'perdido' && `hoje em: ${NOME_ETAPA[o.etapa] || o.etapa}`].filter(Boolean).join(' · '), link: `#/vendas/oportunidade/${o.id}` },
      o.etapa === 'fechado' && o.fechado_em && { data: String(o.fechado_em).slice(0, 10), titulo: `Venda fechada: ${o.titulo}`, valor: Number(o.valor) || null, texto: SERVICOS[o.servico] || '', link: `#/vendas/oportunidade/${o.id}` },
      o.etapa === 'perdido' && o.perdido_em && { data: String(o.perdido_em).slice(0, 10), titulo: `Não fechou: ${o.titulo}`, valor: Number(o.valor) || null, texto: textoPerda(o) || o.motivo_perda_texto || '', link: `#/vendas/oportunidade/${o.id}` },
    ].filter(Boolean)),
    aulas: modulos.filter((m) => m.data_hora && diaHora(m.data_hora).data <= hoje).map((m) => { const t = turmaPorId.get(m.turma_id) || {};
      return { ...diaHora(m.data_hora), titulo: `Encontro ${m.numero || ''}${m.titulo ? `: ${m.titulo}` : ''}`, texto: [t.nome, m.formato, m.local].filter(Boolean).join(' · '), link: `#/modulo/${m.id}` }; }),
    sessoes: sessoesFeitas.map((s) => ({ ...s, texto: s.nomes.join(', ') })),
    contatos: contatosLista.filter((c) => c.criado_em).map((c) => ({ data: String(c.criado_em).slice(0, 10), titulo: `${c.nome} entrou nos contatos${c.cargo ? ` (${c.cargo})` : ''}`, texto: c.ativo === false ? 'hoje fora dos contatos ativos' : '' })),
  });
  const contas = H.contarTipos(eventos);
  if (!EST.tipos || EST.cliente !== id) { EST.tipos = new Set(H.TIPOS.map(([k]) => k)); EST.ano = ''; EST.busca = ''; EST.mostrar = POR_PAGINA; EST.anoNotas = ''; if (EST.cliente !== id) EST.aba = 'tempo'; EST.cliente = id; }

  // ---------- vem por aí ----------
  const proximoModulo = modulos.filter((m) => m.data_hora && diaHora(m.data_hora).data > hoje).sort((a, b) => a.data_hora.localeCompare(b.data_hora))[0];
  const proximaSessao = (sessoes.data || []).filter((s) => s.data_hora && diaHora(s.data_hora).data >= hoje && (s.situacao === 'agendada' || s.situacao === 'remarcada')).sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  const proximaParcela = planos.filter((r) => !r.repetido && r.proxima).map((r) => ({ ...r.proxima, plano: r.plano })).sort((a, b) => String(a.data || '9').localeCompare(String(b.data || '9')))[0];
  const proximosContatos = opsLista.filter((o) => o.etapa !== 'fechado' && o.etapa !== 'perdido' && o.proximo_contato_em).sort((a, b) => a.proximo_contato_em.localeCompare(b.proximo_contato_em));
  const vem = [
    proximosContatos[0] && `<li>📅 <b>${proximosContatos[0].proximo_contato_em.slice(0, 10) < hoje ? '<span style="color:var(--erro)">Contato combinado e atrasado</span>' : 'Próximo contato'}:</b> ${dataBR(proximosContatos[0].proximo_contato_em)}${proximosContatos[0].responsavel_id ? ` com ${esc(primeiro(nomePessoa(proximosContatos[0].responsavel_id)))}` : ''} · ${esc(proximosContatos[0].proximo_contato_obs || proximosContatos[0].titulo)} · <a href="#/vendas/oportunidade/${proximosContatos[0].id}">abrir</a>${proximosContatos.length > 1 ? ` <small class="apagado">(+${proximosContatos.length - 1} em outras oportunidades)</small>` : ''}</li>`,
    proximoModulo && `<li>🎓 <b>Próximo encontro:</b> ${dataBR(proximoModulo.data_hora)} às ${horaBR(proximoModulo.data_hora)} · ${esc((turmaPorId.get(proximoModulo.turma_id) || {}).nome || '')}${proximoModulo.titulo ? ` · ${esc(proximoModulo.titulo)}` : ''} · <a href="#/modulo/${proximoModulo.id}">abrir</a></li>`,
    proximaSessao.length && `<li>🧭 <b>Próxima sessão de mentoria:</b> ${dataBR(proximaSessao[0].data_hora)} às ${horaBR(proximaSessao[0].data_hora)}${proximaSessao.length > 1 ? ` <small class="apagado">(${proximaSessao.length} sessões marcadas daqui para a frente)</small>` : ''}</li>`,
    proximaParcela && `<li>🧾 <b>Próxima cobrança:</b> ${proximaParcela.data ? dataBR(proximaParcela.data) : 'sem data'} · ${dinheiro(proximaParcela.valor)} · ${esc(proximaParcela.descricao || proximaParcela.plano.titulo || '')}</li>`,
  ].filter(Boolean);

  // ---------- página ----------
  const sub = [e.razao_social && norm(e.razao_social) !== norm(e.nome) && esc(e.razao_social), e.cnpj && `CNPJ ${esc(e.cnpj)}`, (e.cidade || e.uf) && esc([e.cidade, e.uf].filter(Boolean).join('/'))].filter(Boolean).join(' · ');
  const ultima = notas[0];
  const maiorAno = Math.max(1, ...anos.map((a) => a.valor));
  const anoPassado = String(Number(ano) - 1);
  el.innerHTML = `
    <div class="cab"><div><a class="peq" href="#/vendas/empresa/${id}">← Ficha do cliente</a><h1>${esc(e.nome)} <small class="apagado" style="font-size:16px;font-weight:500">· histórico completo</small></h1>
      <p class="sub">${situacao && SITUACOES[situacao] ? `${seloSituacao(situacao)} ` : ''}${sub}</p></div>
      <div class="acoes"><a class="btn" href="#/vendas/empresa/${id}" title="Dados, contatos e oportunidades para editar">Abrir a ficha</a><a class="btn" href="#/clientes/${id}">📋 Cadastro completo</a><button class="btn" type="button" id="hc-excel">Baixar em Excel</button></div></div>
    ${d.fat ? '' : '<div class="aviso erro">Não consegui ler as notas fiscais agora: os números de faturamento podem estar incompletos. Tente abrir de novo.</div>'}
    <div class="grade g4">
      <div class="cartao numero"><b>${mil(total)}</b><span>faturado no total${notas.length ? `, desde ${H.nomeDoMes(notas[notas.length - 1].data)}` : ''} · ${notas.length} nota${notas.length === 1 ? '' : 's'} fisca${notas.length === 1 ? 'l' : 'is'}</span></div>
      <div class="cartao numero"><b>${mil(doAno(ano))}</b><span>faturado em ${ano} até hoje${doAno(anoPassado) ? ` · em ${anoPassado}: ${mil(doAno(anoPassado))}` : ''}</span></div>
      <div class="cartao numero"><b>${pos.posicao ? `${pos.posicao}º` : '—'}</b><span>${pos.posicao ? `maior cliente de ${ano}, entre ${pos.de} que tiveram nota fiscal` : `sem nota fiscal em ${ano}`} · <a href="#/financeiro/geral">ver o ranking</a></span></div>
      <div class="cartao numero"><b>${ultima ? dataBR(ultima.data) : '—'}</b><span>${ultima ? `última nota fiscal (há ${diasDesde(ultima.data)} dias)` : 'nenhuma nota fiscal ainda'}</span></div>
      <div class="cartao numero"><b>${mil(aFaturar)}</b><span>contratado e ainda sem nota (módulos e parcelas que faltam faturar)</span></div>
    </div>
    <div class="grade g2 mt" style="align-items:start">
      <div class="cartao"><h3>Faturamento ano a ano</h3>
        ${anos.length ? `<div class="fn-barras mt">${anos.map((a) => `<div class="fn-barra${a.ano === ano ? ' atual' : ''}"><span>${a.ano}${a.ano === ano ? '*' : ''}</span><span class="fn-trilho"><i style="width:${Math.round(a.valor / maiorAno * 100)}%"></i></span><span class="fn-v">${mil(a.valor)} · ${a.notas} nota${a.notas === 1 ? '' : 's'}</span></div>`).join('')}</div>
          <p class="peq apagado mt">Faturado = notas fiscais emitidas, com o cliente atendido: a mesma conta do Desempenho, dos Relatórios e dos Melhores clientes.${anos.some((a) => a.ano === ano) ? ` * ${ano} até hoje.` : ''}</p>` : '<p class="apagado mt">Nenhuma nota fiscal para este cliente.</p>'}
        ${porOutros.length ? `<p class="peq mt">🧾 Além disso, <b>${esc(e.nome)}</b> recebeu <b>${porOutros.length} nota${porOutros.length === 1 ? '' : 's'}</b> (${dinheiro(F.soma(porOutros, (n) => n.valor))}) pagando por outros clientes. Elas contam para o cliente atendido: veja na aba Notas fiscais.</p>` : ''}</div>
      <div class="cartao"><h3>Vem por aí</h3>${vem.length ? `<ul class="mt" style="padding-left:18px;display:grid;gap:8px">${vem.join('')}</ul>` : '<p class="apagado mt">Nada marcado daqui para a frente: nenhum encontro, sessão, cobrança ou contato combinado.</p>'}</div>
    </div>
    <nav class="abas mt" aria-label="Partes do histórico" id="hc-abas">
      ${[['tempo', 'Linha do tempo', eventos.length], ['notas', 'Notas fiscais', notas.length], ['contratos', 'Contratos e cobranças', planos.length], ['vendas', 'Propostas e vendas', opsLista.length],
        ['entregas', 'Turmas e mentorias', (turmas.data || []).length + (programas.data || []).length], ['contatos', 'Contatos', contatosLista.length]]
        .map(([k, t, n]) => `<button type="button" data-aba="${k}" class="${EST.aba === k ? 'atual' : ''}">${t} <small class="apagado">(${n})</small></button>`).join('')}</nav>
    <div id="hc-conteudo"></div>`;

  const caixa = el.querySelector('#hc-conteudo');
  const anosDosEventos = [...new Set(eventos.map((x) => x.data.slice(0, 4)))].sort().reverse();

  // --- aba: linha do tempo ---
  const filtrados = () => {
    const q = norm(EST.busca.trim());
    return eventos.filter((x) => EST.tipos.has(x.tipo) && (!EST.ano || x.data.startsWith(EST.ano)) && (!q || norm(`${x.titulo} ${x.texto} ${x.valor ? `${dinheiro(x.valor)} ${x.valor}` : ''} ${dataBR(x.data)}`).includes(q)));
  };
  const itemTempo = (x) => `<div class="hist-item"><span class="hist-icone" aria-hidden="true">${H.ICONE[x.tipo]}</span><div>
      <div class="peq apagado">${dataBR(x.data)}${x.hora ? ` · ${x.hora}` : ''} · ${NOME_TIPO[x.tipo]}${x.valor ? ` · <b style="color:var(--texto)">${dinheiro(x.valor)}</b>` : ''}</div>
      <div><b>${x.link ? `<a href="${x.link}">${esc(x.titulo)}</a>` : esc(x.titulo)}</b></div>
      ${x.texto ? `<div class="peq" style="white-space:pre-wrap">${esc(x.texto.length > 420 ? `${x.texto.slice(0, 420)}…` : x.texto)}</div>` : ''}</div></div>`;
  const desenharTempo = () => {
    const lista = filtrados();
    const mostra = lista.slice(0, EST.mostrar);
    let mes = '';
    const blocos = mostra.map((x) => { const m = x.data.slice(0, 7); const cab = m !== mes ? `<h4 class="hc-mes">${H.nomeDoMes(x.data)}</h4>` : ''; mes = m; return cab + itemTempo(x); }).join('');
    caixa.innerHTML = `
      <div class="chips" id="hc-tipos">${H.TIPOS.filter(([k]) => contas[k]).map(([k, i, n]) => `<button type="button" class="btn peq${EST.tipos.has(k) ? ' pri' : ''}" data-tipo="${k}" aria-pressed="${EST.tipos.has(k)}">${i} ${n}<span class="n">${contas[k]}</span></button>`).join('')}
        <button type="button" class="btn peq" id="hc-todos-tipos">${EST.tipos.size === H.TIPOS.length ? 'Desmarcar todos' : 'Marcar todos'}</button></div>
      <div class="linha mt" style="gap:10px;flex-wrap:wrap">
        <div class="campo" style="margin:0"><label for="hc-ano" class="peq">Ano</label><select id="hc-ano" data-busca="nao"><option value="">Todos os anos</option>${anosDosEventos.map((a) => `<option${a === EST.ano ? ' selected' : ''}>${a}</option>`).join('')}</select></div>
        <div class="campo" style="margin:0;flex:1;min-width:220px"><label for="hc-busca" class="peq">Procurar no histórico</label><input type="search" id="hc-busca" placeholder="Ex.: proposta, Josi, presencial, 8.900…" value="${esc(EST.busca)}"></div>
      </div>
      <p class="peq apagado mt">${lista.length} acontecimento${lista.length === 1 ? '' : 's'}${lista.length !== eventos.length ? ` de ${eventos.length}` : ''}, do mais novo para o mais antigo.</p>
      <div class="cartao mt"><div class="hist">${blocos || '<p class="apagado">Nada com esse filtro.</p>'}</div>
        ${lista.length > mostra.length ? `<button class="btn mt" type="button" id="hc-mais">Mostrar mais ${Math.min(POR_PAGINA, lista.length - mostra.length)} (faltam ${lista.length - mostra.length})</button>` : ''}</div>`;
    caixa.querySelector('#hc-tipos').addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.id === 'hc-todos-tipos') EST.tipos = EST.tipos.size === H.TIPOS.length ? new Set() : new Set(H.TIPOS.map(([k]) => k));
      else if (EST.tipos.has(b.dataset.tipo)) EST.tipos.delete(b.dataset.tipo); else EST.tipos.add(b.dataset.tipo);
      EST.mostrar = POR_PAGINA; desenharTempo();
    });
    caixa.querySelector('#hc-ano').addEventListener('change', (ev) => { EST.ano = ev.target.value; EST.mostrar = POR_PAGINA; desenharTempo(); });
    const busca = caixa.querySelector('#hc-busca');
    let t; busca.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { EST.busca = busca.value; EST.mostrar = POR_PAGINA; desenharTempo(); const b = caixa.querySelector('#hc-busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 250); });
    caixa.querySelector('#hc-mais')?.addEventListener('click', () => { EST.mostrar += POR_PAGINA; desenharTempo(); });
  };

  // --- aba: notas fiscais ---
  const desenharNotas = () => {
    const anosN = [...new Set(notas.map((n) => n.data.slice(0, 4)))];
    const lista = notas.filter((n) => !EST.anoNotas || n.data.startsWith(EST.anoNotas));
    caixa.innerHTML = `
      <div class="linha" style="gap:10px;flex-wrap:wrap;align-items:end"><div class="campo" style="margin:0"><label for="hc-ano-notas" class="peq">Ano</label><select id="hc-ano-notas" data-busca="nao"><option value="">Todos os anos</option>${anosN.map((a) => `<option${a === EST.anoNotas ? ' selected' : ''}>${a}</option>`).join('')}</select></div>
        <p class="peq apagado" style="margin:0 0 6px">${lista.length} nota${lista.length === 1 ? '' : 's'} · ${dinheiro(F.soma(lista, (n) => n.valor))}. Quando uma nota foi dividida entre clientes ou programas, aparece só a parte deste cliente.</p></div>
      ${lista.length ? `<div class="tabela cartao mt" style="padding:0"><table><thead><tr><th>Data</th><th>Nº</th><th>Emitida pela</th><th style="text-align:right">Valor</th><th>Programa</th><th>Quem recebeu a nota</th><th>Situação</th></tr></thead><tbody>
        ${lista.map((n) => `<tr><td style="white-space:nowrap">${dataBR(n.data)}</td><td>${esc(String(n.numero || '—'))}</td><td>${esc(apelido(n.cnpj))}</td><td class="fn-num" style="text-align:right">${dinheiro(n.valor)}</td>
          <td>${esc(n.programas.join(', ')) || '<span class="apagado">—</span>'}</td><td>${esc(quemRecebeu(n)) || '<span class="apagado">o próprio cliente</span>'}</td><td>${situacaoDaNota(n)}</td></tr>`).join('')}
        <tr class="fn-forte"><td colspan="3">Total</td><td class="fn-num" style="text-align:right">${dinheiro(F.soma(lista, (n) => n.valor))}</td><td colspan="3"></td></tr></tbody></table></div>` : '<p class="apagado mt">Nenhuma nota fiscal.</p>'}
      ${porOutros.length ? `<div class="cartao mt"><h3>Notas que ${esc(e.nome)} recebeu pagando por outros clientes</h3>
        <p class="peq apagado">Quem paga (o Sescoop, um instituto, uma central) recebe a nota, mas o faturamento conta para o cliente atendido.</p>
        <div class="tabela mt"><table><thead><tr><th>Data</th><th>Nº</th><th style="text-align:right">Valor</th><th>Para quem foi o trabalho</th></tr></thead><tbody>
        ${porOutros.map((n) => `<tr><td style="white-space:nowrap">${dataBR(n.data)}</td><td>${esc(String(n.numero || '—'))}</td><td class="fn-num" style="text-align:right">${dinheiro(n.valor)}</td>
          <td>${n.clientes.map((c) => `${c.empresa_id ? `<a href="#/vendas/empresa/${c.empresa_id}/historico">${esc(d.empresa(c.empresa_id).nome)}</a>` : 'Sem cliente'}${c.programa ? ` · ${esc(c.programa)}` : ''}${n.clientes.length > 1 ? ` (${dinheiro(c.valor)})` : ''}`).join('<br>')}</td></tr>`).join('')}
        </tbody></table></div></div>` : ''}`;
    caixa.querySelector('#hc-ano-notas').addEventListener('change', (ev) => { EST.anoNotas = ev.target.value; desenharNotas(); });
  };

  // --- aba: contratos e cobranças ---
  const desenharContratos = () => {
    caixa.innerHTML = planos.length ? `<p class="peq apagado">Os planos de faturamento do Financeiro: o valor combinado e como está cada módulo ou parcela.</p>
      ${planos.map((r) => { const p = r.plano;
        const de = p.turma_id ? (turmaPorId.get(p.turma_id) || {}).nome : p.programa_id ? ((programas.data || []).find((x) => x.id === p.programa_id) || {}).nome : '';
        return `<details class="cartao mt"><summary style="cursor:pointer"><b>${esc(p.titulo || de || 'Plano de faturamento')}</b>${r.repetido ? ' <span class="selo alerta">lançado duas vezes: não conta</span>' : ''}${p.modo === 'sem' ? ' <span class="selo neutro">sem faturamento</span>' : ''}${p.sem_nota ? ` <span class="selo neutro">sem nota fiscal · ${esc(p.sem_nota)}</span>` : ''}
          <div class="peq apagado" style="margin-top:4px">${[de && de !== p.titulo && esc(de), p.programa_nome && norm(p.programa_nome) !== norm(de) && norm(p.programa_nome) !== norm(p.titulo) && esc(p.programa_nome), p.pagador_nome && `nota para ${esc(p.pagador_nome)}`, `emitida pela ${esc(apelido(p.emissor || 'principal'))}`, r.primeira && `${dataBR(r.primeira)} a ${dataBR(r.ultima)}`].filter(Boolean).join(' · ')}</div>
          <div class="linha mt" style="gap:16px;flex-wrap:wrap" role="list">${p.modo === 'sem' ? `<span class="peq">${esc(p.sem_motivo || 'Não tem faturamento')}</span>` : `
            <span class="peq" role="listitem">Combinado <b>${dinheiro(r.total)}</b>${r.contrato && Math.abs(r.contrato - r.total) >= 1 ? ` <small class="apagado">(no contrato: ${dinheiro(r.contrato)}; a diferença são reembolsos ou ajustes)</small>` : ''}</span><span class="peq" role="listitem">Com nota <b>${dinheiro(r.faturado)}</b></span><span class="peq" role="listitem">Recebido <b>${dinheiro(r.recebido)}</b></span>
            <span class="peq" role="listitem">Falta faturar <b>${dinheiro(r.aFaturar)}</b></span>${r.proxima ? `<span class="peq" role="listitem">Próxima: <b>${r.proxima.data ? dataBR(r.proxima.data) : 'sem data'}</b></span>` : ''}`}</div></summary>
          ${r.linhas.length ? `<div class="tabela mt"><table><thead><tr><th>Data</th><th>O quê</th><th style="text-align:right">Valor</th><th>Situação</th><th>Nota</th></tr></thead><tbody>
            ${r.linhas.map((l) => `<tr><td style="white-space:nowrap">${l.data ? dataBR(l.data) : '—'}</td><td>${esc(l.descricao || '')}</td><td class="fn-num" style="text-align:right">${dinheiro(l.valor)}</td><td>${seloLinha(F.estado(l, hoje))}${l.recebido_em ? `<br><small>${dataBR(l.recebido_em)}</small>` : ''}</td>
              <td>${l.nota_numero ? `nº ${esc(String(l.nota_numero))}${l.nota_emitida_em ? `<br><small>${dataBR(l.nota_emitida_em)}</small>` : ''}` : '<span class="apagado">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
          <p class="peq mt"><a href="#/financeiro/planos">Abrir no Financeiro</a></p></details>`; }).join('')}`
      : `<p class="apagado">Nenhum plano de faturamento no Financeiro para este cliente.${notas.length ? ' As notas antigas (importadas da contabilidade) estão na aba Notas fiscais.' : ''}</p>`;
  };

  // --- aba: propostas e vendas ---
  const desenharVendas = () => {
    const props = (p) => (propostas.data || []).filter((x) => x.oportunidade_id === p.id).sort((a, b) => b.versao - a.versao);
    caixa.innerHTML = opsLista.length ? `<div class="tabela cartao" style="padding:0"><table><thead><tr><th>Oportunidade</th><th>Etapa</th><th style="text-align:right">Valor</th><th>Datas</th><th>Propostas</th></tr></thead><tbody>
      ${opsLista.map((o) => `<tr class="clicavel" data-ir="#/vendas/oportunidade/${o.id}"><td><b>${esc(o.titulo)}</b><br><small class="apagado">${[SERVICOS[o.servico], o.responsavel_id && primeiro(nomePessoa(o.responsavel_id)), o.lista && `lista ${o.lista}`].filter(Boolean).map(esc).join(' · ')}</small></td>
        <td><span class="selo ${o.etapa === 'fechado' ? 'ok' : o.etapa === 'perdido' ? 'erro' : 'neutro'}">${esc(NOME_ETAPA[o.etapa] || o.etapa)}</span>${o.etapa === 'perdido' && (textoPerda(o) || o.motivo_perda_texto) ? `<br><small>${esc(textoPerda(o) || o.motivo_perda_texto)}</small>` : ''}</td>
        <td class="fn-num" style="text-align:right">${dinheiro(o.valor)}</td>
        <td class="peq" style="white-space:nowrap">aberta ${dataBR(o.criado_em)}${o.fechado_em ? `<br>fechou ${dataBR(o.fechado_em)}` : ''}${o.perdido_em ? `<br>não fechou ${dataBR(o.perdido_em)}` : ''}${o.etapa !== 'fechado' && o.etapa !== 'perdido' && o.proximo_contato_em ? `<br>próximo contato ${dataBR(o.proximo_contato_em)}` : ''}</td>
        <td class="peq">${props(o).map((p) => `<a href="#/vendas/proposta/${p.id}">versão ${p.versao}</a>${p.valor ? ` · ${dinheiro(p.valor)}` : ''} · ${p.enviada_em ? `enviada ${dataBR(p.enviada_em)}` : esc(p.status || '')}`).join('<br>') || '<span class="apagado">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="apagado">Nenhuma oportunidade de venda registrada para este cliente.</p>';
  };

  // --- aba: turmas e mentorias ---
  const desenharEntregas = () => {
    const ts = (turmas.data || []).slice().sort((a, b) => String(b.inicio || '').localeCompare(String(a.inicio || '')));
    const ps = (programas.data || []).slice().sort((a, b) => String(b.inicio || '').localeCompare(String(a.inicio || '')));
    const notaTurma = (tid) => { const av = (avaliacoes.data || []).filter((a) => a.turma_id === tid && a.geral != null); return av.length >= 3 ? `${(av.reduce((s, a) => s + Number(a.geral), 0) / av.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} <small class="apagado">(${av.length} respostas)</small>` : '<span class="apagado">—</span>'; };
    caixa.innerHTML = `
      ${ts.length ? `<h3>Turmas</h3><div class="tabela cartao mt" style="padding:0"><table><thead><tr><th>Turma</th><th>Período</th><th>Encontros</th><th>Próximo</th><th>Nota dos alunos</th><th>Situação</th></tr></thead><tbody>
        ${ts.map((t) => { const ms = modulos.filter((m) => m.turma_id === t.id); const feitos = ms.filter((m) => m.data_hora && diaHora(m.data_hora).data <= hoje).length;
          const prox = ms.filter((m) => m.data_hora && diaHora(m.data_hora).data > hoje).sort((a, b) => a.data_hora.localeCompare(b.data_hora))[0];
          return `<tr class="clicavel" data-ir="#/turma/${t.id}"><td><b>${esc(t.nome)}</b>${t.formato ? `<br><small class="apagado">${esc(t.formato)}</small>` : ''}</td><td class="peq" style="white-space:nowrap">${dataBR(t.inicio)} a ${dataBR(t.fim_previsto)}</td>
            <td>${feitos} de ${ms.length}${ms.some((m) => !m.data_hora) ? ' <small class="apagado">(com data a definir)</small>' : ''}</td><td class="peq">${prox ? dataBR(prox.data_hora) : '—'}</td><td>${notaTurma(t.id)}</td><td><span class="selo neutro">${esc(t.status || '')}</span></td></tr>`; }).join('')}
        </tbody></table></div>` : ''}
      ${ps.length ? `<h3 class="mt">Mentorias individuais</h3><div class="tabela cartao mt" style="padding:0"><table><thead><tr><th>Programa</th><th>Período</th><th>Mentorados</th><th>Sessões feitas</th><th>Situação</th></tr></thead><tbody>
        ${ps.map((p) => { const ms = (mentorados.data || []).filter((m) => m.programa_id === p.id); const ss = (sessoes.data || []).filter((s) => ms.some((m) => m.id === s.mentorado_id));
          const feitas = ss.filter((s) => s.situacao === 'realizada').length; const previstas = ss.filter((s) => s.situacao !== 'cancelada').length;
          return `<tr class="clicavel" data-ir="#/painel/programa/${p.id}"><td><b>${esc(p.nome)}</b></td><td class="peq" style="white-space:nowrap">${dataBR(p.inicio)} a ${dataBR(p.fim_previsto)}</td>
            <td>${ms.length}${ms.length ? `<br><small class="apagado">${esc(ms.slice(0, 4).map((m) => primeiro(m.nome)).join(', '))}${ms.length > 4 ? '…' : ''}</small>` : ''}</td><td>${feitas} de ${previstas}</td><td><span class="selo neutro">${esc(p.status || '')}</span></td></tr>`; }).join('')}
        </tbody></table></div>` : ''}
      ${!ts.length && !ps.length ? '<p class="apagado">Nenhuma turma nem mentoria individual deste cliente na plataforma.</p>' : ''}`;
  };

  // --- aba: contatos ---
  const desenharContatos = () => {
    caixa.innerHTML = contatosLista.length ? `<div class="tabela cartao" style="padding:0"><table><thead><tr><th>Nome</th><th>Cargo</th><th>E-mail</th><th>WhatsApp</th><th>Desde</th></tr></thead><tbody>
      ${contatosLista.map((c) => `<tr${c.ativo === false ? ' class="apagado"' : ''}><td><b>${esc(c.nome)}</b>${c.decisor ? ' <span class="selo ok">decide</span>' : ''}${c.ativo === false ? ' <small>(fora dos ativos)</small>' : ''}</td><td>${esc(c.cargo || '')}</td>
        <td>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}</td><td>${esc(c.whatsapp || '')}</td><td class="peq">${dataBR(c.criado_em)}</td></tr>`).join('')}
      </tbody></table></div><p class="peq mt">Para incluir ou mudar contatos, <a href="#/vendas/empresa/${id}">abra a ficha do cliente</a>.</p>` : `<p class="apagado">Nenhum contato. <a href="#/vendas/empresa/${id}">Incluir na ficha do cliente</a>.</p>`;
  };

  const ABAS = { tempo: desenharTempo, notas: desenharNotas, contratos: desenharContratos, vendas: desenharVendas, entregas: desenharEntregas, contatos: desenharContatos };
  const abrir = (k) => { EST.aba = ABAS[k] ? k : 'tempo'; el.querySelectorAll('#hc-abas button').forEach((b) => b.classList.toggle('atual', b.dataset.aba === EST.aba)); ABAS[EST.aba](); };
  el.querySelector('#hc-abas').addEventListener('click', (ev) => { const b = ev.target.closest('[data-aba]'); if (b) abrir(b.dataset.aba); });
  caixa.addEventListener('click', (ev) => { if (ev.target.closest('a, button, summary')) return; const tr = ev.target.closest('tr[data-ir]'); if (tr) ctx.irPara(tr.dataset.ir); });
  abrir(EST.aba);

  // --- Excel ---
  el.querySelector('#hc-excel').addEventListener('click', async () => {
    let XLSX;
    try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (err) { avisar(explicarErro(err), true); return; }
    const wb = XLSX.utils.book_new();
    const aba = (titulo, linhas, larg) => { const ws = XLSX.utils.aoa_to_sheet(linhas); ws['!cols'] = linhas[0].map((_, i) => ({ wch: (larg && larg[i]) || 16 })); XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31)); };
    aba('Linha do tempo', [['Data', 'Hora', 'Tipo', 'O que aconteceu', 'Detalhe', 'Valor (R$)'], ...eventos.map((x) => [x.data, x.hora, NOME_TIPO[x.tipo], x.titulo, x.texto, x.valor || ''])], [12, 7, 20, 50, 70, 14]);
    aba('Notas fiscais', [['Data', 'Nº', 'Emitida pela', 'Valor (R$)', 'Programa', 'Quem recebeu a nota'], ...notas.map((n) => [n.data, n.numero || '', apelido(n.cnpj), n.valor, n.programas.join(', '), quemRecebeu(n) || 'o próprio cliente'])], [12, 8, 22, 14, 40, 40]);
    if (porOutros.length) aba('Pagou por outros', [['Data', 'Nº', 'Valor (R$)', 'Cliente atendido', 'Programa', 'Valor do cliente (R$)'], ...porOutros.flatMap((n) => n.clientes.map((c) => [n.data, n.numero || '', n.valor, c.empresa_id ? d.empresa(c.empresa_id).nome : 'Sem cliente', c.programa || '', c.valor]))], [12, 8, 14, 40, 40, 16]);
    aba('Contratos', [['Contrato', 'Data', 'O quê', 'Valor (R$)', 'Situação', 'Nota', 'Recebido em'], ...planos.flatMap((r) => r.linhas.map((l) => [r.plano.titulo || '', l.data || '', l.descricao || '', Number(l.valor), (F.ROTULO_ESTADO[F.estado(l, hoje)] || [''])[0], l.nota_numero || '', l.recebido_em || '']))], [36, 12, 44, 14, 18, 8, 12]);
    aba('Ano a ano', [['Ano', 'Faturado (R$)', 'Notas'], ...anos.map((a) => [a.ano, a.valor, a.notas])], [8, 16, 8]);
    XLSX.writeFile(wb, `Histórico ${e.nome.replace(/[^\p{L}\p{N} ._-]/gu, '').trim()} ${hoje}.xlsx`);
  });
}
