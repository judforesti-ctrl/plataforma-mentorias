// Perguntas para a Vivi (17/12/2026). A Viviane pediu pelo WhatsApp: "o DRE deverá considerar os números de competência e não
// de caixa: fevereiro o faturamento foi zero, o valor de impostos tem que ser zero". A Juliana não sabia responder algumas coisas
// e pediu: "pergunta pra Vivi na lista de conferências que você vai criar pra ela dentro da plataforma".
// As perguntas ficam no alto de Financeiro → Conferir (contam no número da aba) e, para a Vivi, numa faixa no alto do Financeiro:
//  1) no DRE, o imposto de cada mês é a guia paga (padrão) ou o faturado × a alíquota efetiva → configuracoes.financeiro.dre.imposto
//  2) a guia fixa de R$ 534,93 é parcelamento de imposto antigo? → configuracoes.financeiro.dre.parcelamento
//  3) cada guia de imposto que não cabe em nenhum mês (mês anterior sem nota, ou segunda guia do mesmo mês) → fin_despesas.competencia_imposto
//  4) notas fiscais antigas com dúvida sobre o cliente atendido ou o programa → Financeiro → Notas fiscais → Para conferir
//  5) clientes que faturaram e não têm razão social no cadastro → Cadastro dos clientes
// Quem responde (a Vivi ou outra sócia) fica guardado em configuracoes 'perguntas_vivi' {respostas: {id: {valor, texto, por, nome, em}}}.
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { dinheiro } from './vendas.js';
import * as F from '../financeiro-regras.js';
import * as D from '../desempenho-regras.js';
import * as R from '../relatorios-financeiros.js';
import { lerTodas } from './financeiro-notas.js';

export const ehVivi = (perfil) => /^vivi/i.test(String((perfil && perfil.nome) || '').trim());
const mesNome = (m) => { const t = F.nomeMes(m); return t.charAt(0).toUpperCase() + t.slice(1); };

// Monta as perguntas (abertas e respondidas). Lê as notas e as alocações (só aqui e no Desempenho).
export async function perguntasVivi(d) {
  const [notas, alocs, cfg] = await Promise.all([
    lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, cancelada_em'),
    lerTodas('nota_alocacoes', 'id, nota_id, empresa_id, programa_nome, valor, conferir'),
    sb.from('configuracoes').select('valor').eq('chave', 'perguntas_vivi').maybeSingle(),
  ]);
  if (notas.error) throw notas.error;
  const respostas = ((cfg.data && cfg.data.valor) || {}).respostas || {};
  const dre = d.config.dre || {};
  const parcelamento = { ...D.PARCELAMENTO_PADRAO, ...(dre.parcelamento || {}) };
  const repetidos = R.planosRepetidos(d.planos, d.receber);
  const nf = D.faturamentoNF({ notas: notas.data, linhas: d.receber, cnpjDe: d.cnpjDe, ignorarPlanos: repetidos, alocacoes: alocs.error ? [] : alocs.data, programaDe: d.programaDe });
  const pm = D.porMes(nf.itens, 'todos');
  const fat = (m) => pm.get(m) || 0;
  const out = [];

  // 1) jeito de contar o imposto no DRE
  out.push({ id: 'dre_imposto', icone: '🧾', aberta: !dre.imposto, resposta: dre.imposto ? { valor: dre.imposto, ...(respostas.dre_imposto || {}) } : null,
    titulo: 'No DRE, o imposto de cada mês deve ser…',
    texto: `O DRE já está por competência: o Simples pago num mês entra no mês do faturamento a que se refere, e mês sem nota não tem imposto (fevereiro de 2026 ficou com imposto zero, como a Vivi pediu). Falta só escolher qual número usar em cada mês.`,
    opcoes: [['guia', 'A guia do Simples daquele faturamento (o valor que foi pago de verdade, no mês seguinte)'],
      ['aliquota', `O faturado do mês × a alíquota efetiva do Simples (hoje ${String(D.aliquotaEfetiva({ despesas: d.despesas, fat, hoje: hojeISO(), pctImposto: d.aliquota.pct, parcelamento }).pct).replace('.', ',')}%, a média das guias dos últimos 12 meses)`],
      ['fixo', 'Um percentual fixo do faturado: 15%, como na sua planilha de distribuição de outubro (Simples 27.444,05 = 15% de 182.960,36). Se for outro número, escreva abaixo']],
    rotulo: (v) => (v === 'aliquota' ? 'faturado × alíquota efetiva' : v === 'fixo' ? 'percentual fixo do faturado' : 'a guia paga daquele faturamento') });

  // 2) guia fixa de R$ 534,93
  const fixas = d.despesas.filter((x) => x.categoria === 'impostos' && x.pago_em && D.ehParcelamentoPorValor(x, { ...parcelamento, ligado: true })).sort((a, b) => a.pago_em.localeCompare(b.pago_em));
  if (fixas.length) {
    const r = respostas.parcelamento;
    out.push({ id: 'parcelamento', icone: '🔁', aberta: !(dre.parcelamento && dre.parcelamento.resposta_em), resposta: r || null,
      titulo: `A guia de ${dinheiro(fixas[fixas.length - 1].valor)} que sai todo mês é parcelamento de imposto antigo?`,
      texto: `Ela aparece ${fixas.length} vez${fixas.length === 1 ? '' : 'es'} (${fixas.slice(-6).map((x) => `${dataBR(x.pago_em)}: ${dinheiro(x.valor)}`).join(' · ')}${fixas.length > 6 ? ' …' : ''}), às vezes num mês sem faturamento, como fevereiro. Até a resposta, ela fica numa linha à parte do DRE ("Parcelamento de impostos antigos e taxas"), fora do imposto do mês.`,
      opcoes: [['sim', 'Sim, é parcelamento de imposto antigo (fica na linha à parte)'], ['nao', 'Não, é imposto do faturamento do mês anterior (soma com o Simples)'], ['outro', 'É outra coisa (escrevo abaixo; fica na linha à parte)']],
      rotulo: (v) => ({ sim: 'é parcelamento', nao: 'é imposto do mês anterior', outro: 'outra coisa' }[v] || v) });
  }

  // 3) guias de imposto sem mês certo
  const guias = D.classificarGuias({ despesas: d.despesas, fat, pctImposto: d.aliquota.pct, parcelamento });
  for (const x of d.despesas.filter((y) => (guias.get(y.id) || {}).tipo === 'confirmar').sort((a, b) => a.pago_em.localeCompare(b.pago_em))) {
    const c = guias.get(x.id);
    out.push({ id: `guia:${x.id}`, icone: '❓', aberta: true, despesa: x,
      titulo: `Guia de ${dinheiro(x.valor)} paga em ${dataBR(x.pago_em)}: é imposto de que mês?`,
      texto: `${esc(x.descricao || 'Imposto')}. ${c.motivo === 'sem_nota' ? `O mês anterior (${F.nomeMes(c.sugerido)}) não teve nota emitida, então não sei a que faturamento ela pertence.` : `${mesNome(c.sugerido)} já tem outra guia do Simples, então esta deve ser de outro mês (atrasada?), parcelamento ou outra taxa.`} Até a resposta, ela fica na linha "Guias de imposto para conferir" do DRE, no mês em que foi paga.` });
  }
  // guias já respondidas (para mostrar embaixo e poder mudar)
  for (const x of d.despesas.filter((y) => y.categoria === 'impostos' && y.competencia_imposto && respostas[`guia:${y.id}`])) {
    out.push({ id: `guia:${x.id}`, icone: '❓', aberta: false, despesa: x, resposta: respostas[`guia:${x.id}`], titulo: `Guia de ${dinheiro(x.valor)} paga em ${dataBR(x.pago_em)}` });
  }

  // 3b) dúvidas que apareceram na análise dos custos fixos e nos pedidos de 18/12/2026 (todas as dúvidas na lista da Vivi, pedido
  // da Juliana). Cada uma fica guardada; as que mudam a conta (fluxo, margem, cadastro repetido) mudam na hora.
  const simples = (id, icone, titulo, texto, opcoes, rotulo) => out.push({ id, icone, titulo, texto, opcoes, rotulo, aberta: !respostas[id], resposta: respostas[id] || null });
  const rot = (m) => (v) => m[v] || v;
  simples('inss', '🧾', 'O INSS do pró-labore deixou de ser pago em 2026?', 'Nos extratos e na planilha, a última guia de INSS das sócias é de dezembro/2025 (R$ 500,94 por mês). Em 2026 não aparece nenhuma.',
    [['parou', 'Parou de ser pago (explico abaixo)'], ['outro_lugar', 'É pago por outra conta ou cartão: falta lançar'], ['nao_sei', 'Não sei: vou ver com a Contabilizei']], rot({ parou: 'parou de ser pago', outro_lugar: 'pago por outro lugar, falta lançar', nao_sei: 'vai ver com a Contabilizei' }));
  simples('zoom', '🎥', 'A assinatura do Zoom é anual?', 'O Zoom cobrou R$ 1.718,86 em outubro e não aparece nos outros meses. Se for anual, dá uns R$ 143 por mês.',
    [['anual', 'Sim, é anual (renova todo outubro)'], ['mensal', 'Não, foi uma cobrança avulsa']], rot({ anual: 'anual', mensal: 'avulsa' }));
  simples('rd_station', '📧', 'O RD Station (R$ 868 por mês no cartão PJ) vai ser cancelado?', 'Desde 17/12 os e-mails de marketing saem pela própria plataforma (Funis de e-mail). Se cancelar, o custo fixo cai de uns R$ 6.100 para uns R$ 5.300 por mês.',
    [['cancelar', 'Sim, vamos cancelar'], ['manter', 'Não, vamos manter por enquanto']], rot({ cancelar: 'vai cancelar', manter: 'vai manter' }));
  simples('contabilizei', '📑', 'A Contabilizei cobrou R$ 809,55 a mais em novembro. O que foi?', 'O normal é uns R$ 200 por mês.',
    [['avulso', 'Um serviço avulso (escrevo qual abaixo)'], ['erro', 'Cobrança errada: vamos pedir de volta']], rot({ avulso: 'serviço avulso', erro: 'cobrança errada' }));
  simples('retiradas', '💸', 'As retiradas de cada mês estão no mês certo?', 'Na distribuição do DRE, a retirada feita até o dia 20 conta para o mês anterior (como as de 09/10, que pagaram setembro) e a feita depois do dia 20 é a retirada parcial do próprio mês (como as de R$ 8.000 de 30/10, de outubro). É assim?',
    [['sim', 'Sim, é assim'], ['nao', 'Não (explico abaixo como é)']], rot({ sim: 'sim', nao: 'não' }));
  simples('fluxo_possiveis', '📈', 'No fluxo de caixa, as possíveis receitas aparecem sempre?', 'Possíveis receitas = propostas em aberto × a chance de fechar. Hoje elas aparecem à parte, só quando alguém marca, e nunca entram no saldo.',
    [['sempre', 'Mostrar sempre (fora do saldo)'], ['marcar', 'Só quando alguém marcar']], rot({ sempre: 'mostrar sempre', marcar: 'só quando marcar' }));
  simples('margem_receita', '📊', 'Na margem de cada programa, vale o valor da proposta ou o das parcelas?', 'A receita da margem é o total da proposta do programa (como você pediu). Em alguns programas as parcelas lançadas somam diferente da proposta (aparece embaixo do valor). Qual deve valer?',
    [['proposta', 'O total da proposta'], ['parcelas', 'O que está lançado nas parcelas']], rot({ proposta: 'o total da proposta', parcelas: 'as parcelas lançadas' }));
  if ((d.empresas || []).some((e) => /cadastro repetido/i.test(e.nome || '') && /sicoob empresarial/i.test(e.nome || ''))) {
    simples('empresarial_repetido', '🗂️', 'Posso apagar o cadastro repetido do Sicoob Empresarial?', 'O Sicoob Empresarial estava cadastrado duas vezes. Passei contatos, conversas e notas para o cadastro certo (o de Rio Verde, GO, CNPJ 09.033.698/0001-16). O outro ficou vazio, com o nome "Sicoob Empresarial (cadastro repetido…)".',
      [['apagar', 'Pode apagar o vazio'], ['manter', 'Deixe como está']], rot({ apagar: 'pode apagar', manter: 'deixar como está' }));
  }

  // 4) notas com dúvida sobre cliente ou programa
  const nConf = alocs.error ? 0 : new Set((alocs.data || []).filter((a) => a.conferir).map((a) => a.nota_id)).size;
  if (nConf) out.push({ id: 'notas', icone: '🧩', aberta: true, href: '#/financeiro/notas/conferir', botao: 'Conferir as notas',
    titulo: `${nConf} ${nConf === 1 ? 'nota fiscal antiga' : 'notas fiscais antigas'} com dúvida sobre o cliente atendido ou o programa`,
    texto: 'Eu li a descrição de todas as notas desde 2019 e dividi cada uma entre a cooperativa atendida e o programa (o Instituto Cresol pagando o Ativa Idade de 3 cooperativas, o Sescoop pagando por várias…). Nestas eu fiquei em dúvida: cada uma diz qual é a dúvida. Se estiver certo, clique em "Está certo"; se não, em "Alocar".' });

  // 5) clientes que faturaram sem razão social
  const comFat = new Map();
  for (const x of nf.itens) if (x.empresa_id) comFat.set(x.empresa_id, (comFat.get(x.empresa_id) || 0) + x.valor);
  const semRazao = [...comFat].filter(([id]) => !String(d.empresa(id).razao_social || '').trim()).sort((a, b) => b[1] - a[1]);
  if (semRazao.length) out.push({ id: 'razao', icone: '🏢', aberta: true,
    titulo: `${semRazao.length} cliente${semRazao.length === 1 ? '' : 's'} com faturamento e sem razão social no cadastro`,
    texto: 'Como a Vivi pediu, agora cada cliente tem a razão social (exatamente como sai na nota) e o nome fantasia (o nome curto que aparece nas listas). Já completei os que eu achei na Receita e nas notas; faltam estes. Quem souber pode abrir o cadastro e completar, ou escrever aqui.',
    linhas: semRazao.map(([id, v]) => ({ id, texto: `<b>${esc(d.empresa(id).nome)}</b> · ${dinheiro(v)} faturados`, href: `#/clientes/${id}` })) });

  return { lista: out, abertas: out.filter((x) => x.aberta).length, respostas };
}

// Desenha no alto do Conferir
export function desenharVivi(el, pv, { d, perfil, depois }) {
  if (!el || !pv || !pv.lista.length) return;
  const abertas = pv.lista.filter((x) => x.aberta), feitas = pv.lista.filter((x) => !x.aberta && (x.resposta || x.despesa));
  const vivi = ehVivi(perfil);
  const meses = (x) => { const fim = x.pago_em.slice(0, 7); const l = []; for (let i = 1; i <= 14; i++) l.push(F.somarMeses(fim, -i)); return l; };
  const formulario = (x) => {
    if (x.href) return `<div class="mt"><a class="btn peq pri" href="${x.href}">${esc(x.botao)}</a></div>`;
    if (x.linhas) return `<ul class="fn-pend-linhas">${x.linhas.map((l) => `<li><span>${l.texto}</span><span class="fn-pend-botoes"><a class="btn peq pri" href="${l.href}">Abrir o cadastro</a></span></li>`).join('')}</ul>
      <div class="mt"><label class="peq">Ou escreva aqui o que você sabe (a razão social, o CNPJ…)<textarea data-texto="${esc(x.id)}" rows="2" maxlength="1000"></textarea></label>
      <button class="btn peq mt" type="button" data-responder="${esc(x.id)}">Mandar</button></div>`;
    if (x.despesa) return `<div class="linha mt" style="gap:8px;flex-wrap:wrap;align-items:center">
      <select data-mes="${esc(x.id)}" aria-label="De que mês é" data-busca="nao" style="width:auto"><option value="">Escolha…</option>
        ${meses(x.despesa).map((m) => `<option value="${m}">Imposto do faturamento de ${F.nomeMes(m)}</option>`).join('')}
        <option value="parcelamento">Parcelamento de imposto antigo</option><option value="outro">Outra taxa ou imposto (não é do Simples do mês)</option></select>
      <button class="btn peq pri" type="button" data-responder="${esc(x.id)}">Responder</button></div>`;
    return `<div class="grade mt" style="gap:6px">${x.opcoes.map(([v, t]) => `<label class="check"><input type="radio" name="pv-${esc(x.id)}" value="${v}"${x.resposta && x.resposta.valor === v ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>
      <label class="peq mt">Quer explicar? (opcional)<textarea data-texto="${esc(x.id)}" rows="2" maxlength="1000">${esc((x.resposta && x.resposta.texto) || '')}</textarea></label>
      <button class="btn peq pri mt" type="button" data-responder="${esc(x.id)}">Responder</button>`;
  };
  const quem = (r) => (r && r.nome ? ` · ${esc(r.nome.split(' ')[0])} em ${dataBR(String(r.em || '').slice(0, 10))}` : '');
  el.innerHTML = `<div class="cartao fn-pend" style="border-left:4px solid var(--bege)">
    <div class="fn-pend-cab"><span class="fn-pend-ic" aria-hidden="true">💬</span><div>
      <h3>${vivi ? `Vivi, ${abertas.length ? `${abertas.length === 1 ? 'tem 1 pergunta' : `tem ${abertas.length} perguntas`} só suas aqui` : 'você respondeu tudo, obrigada!'} 💛` : `Perguntas para a Vivi${abertas.length ? ` (${abertas.length})` : ': todas respondidas'}`}</h3>
      <p class="apagado">${vivi ? 'Arrumei o que você pediu no Financeiro (notas com o cliente atendido e o programa, a tabela do mês a mês, razão social e nome fantasia, DRE por competência). Estas coisas eu não sei sozinha: cada resposta já muda os números na hora.' : 'Coisas do Financeiro que só a Vivi sabe. Se você souber a resposta, também pode responder: fica guardado quem respondeu.'}</p></div></div>
    ${abertas.map((x) => `<div class="cartao mt" data-p="${esc(x.id)}" style="background:var(--fundo,#fff)"><h4 style="margin:0 0 4px">${x.icone} ${x.titulo}</h4><p class="peq" style="margin:0">${x.texto}</p>${formulario(x)}</div>`).join('')}
    ${feitas.length ? `<details class="mt"><summary class="peq"><b>Já respondidas (${feitas.length})</b></summary><ul class="peq" style="margin:8px 0 0 18px">
      ${feitas.map((x) => `<li>${x.despesa ? `${x.titulo}: <b>${x.despesa.competencia_imposto === 'parcelamento' ? 'parcelamento' : x.despesa.competencia_imposto === 'outro' ? 'outra taxa' : `imposto de ${F.nomeMes(x.despesa.competencia_imposto)}`}</b>${quem(x.resposta)} <button class="btn peq" type="button" data-refazer="${esc(x.id)}">Mudar</button>`
        : `${x.titulo} <b>${esc(x.rotulo ? x.rotulo(x.resposta.valor) : x.resposta.valor)}</b>${x.resposta.texto ? ` (“${esc(x.resposta.texto)}”)` : ''}${quem(x.resposta)} <button class="btn peq" type="button" data-refazer="${esc(x.id)}">Mudar</button>`}</li>`).join('')}</ul></details>` : ''}
    <p class="fn-feliz">Cada resposta deixa o DRE e os relatórios do jeito que vocês enxergam o negócio. 📊</p></div>`;

  el.addEventListener('click', async (ev) => {
    const ref = ev.target.closest('[data-refazer]');
    if (ref) { const x = pv.lista.find((y) => y.id === ref.dataset.refazer); x.aberta = true; desenharVivi(el, pv, { d, perfil, depois }); el.querySelector(`[data-p="${CSS.escape(x.id)}"]`)?.scrollIntoView({ block: 'center' }); return; }
    const b = ev.target.closest('[data-responder]');
    if (!b) return;
    const x = pv.lista.find((y) => y.id === b.dataset.responder);
    const texto = (el.querySelector(`[data-texto="${CSS.escape(x.id)}"]`) || {}).value || '';
    let valor;
    if (x.despesa) valor = el.querySelector(`[data-mes="${CSS.escape(x.id)}"]`).value;
    else if (x.opcoes) valor = (el.querySelector(`input[name="pv-${CSS.escape(x.id)}"]:checked`) || {}).value;
    else valor = 'texto';
    if (!valor) { avisar('Escolha uma resposta.', true); return; }
    if (x.linhas && !texto.trim()) { avisar('Escreva o que você sabe, ou abra o cadastro do cliente.', true); return; }
    if (x.opcoes && valor === 'outro' && !texto.trim()) { avisar('Escreva o que é, para eu saber.', true); return; }
    b.disabled = true;
    try {
      await responder(d, x, valor, texto.trim(), perfil);
      avisar('Obrigada! Já mudei os números.');
      depois();
    } catch (e) { avisar(explicarErro(e), true); b.disabled = false; }
  });
}

async function responder(d, x, valor, texto, perfil) {
  const agora = new Date().toISOString();
  const r = { valor, texto: texto || null, por: perfil.id, nome: perfil.nome, em: agora };
  if (x.despesa) {
    const { error } = await sb.from('fin_despesas').update({ competencia_imposto: valor }).eq('id', x.despesa.id);
    if (error) throw error;
  }
  if (['dre_imposto', 'parcelamento', 'fluxo_possiveis', 'margem_receita'].includes(x.id)) {
    const { data, error: e0 } = await sb.from('configuracoes').select('valor').eq('chave', 'financeiro').maybeSingle();
    if (e0) throw e0;
    const atual = (data && data.valor) || {};
    const dre = { ...(atual.dre || {}) };
    const extra = {};
    if (x.id === 'dre_imposto') {
      const pctTexto = Number(String(texto || '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0]);
      Object.assign(dre, { imposto: valor, imposto_em: agora, imposto_por: perfil.id }, valor === 'fixo' ? { imposto_pct: pctTexto > 0 && pctTexto < 40 ? pctTexto : 15 } : {});
    } else if (x.id === 'parcelamento') dre.parcelamento = { ...(dre.parcelamento || {}), ligado: valor !== 'nao', resposta: valor, resposta_texto: texto || null, resposta_em: agora, resposta_por: perfil.id };
    else if (x.id === 'fluxo_possiveis') extra.fluxo = { ...(atual.fluxo || {}), possiveis: valor === 'sempre' };
    else if (x.id === 'margem_receita') extra.margem = { ...(atual.margem || {}), receita: valor };
    const { error } = await sb.from('configuracoes').upsert({ chave: 'financeiro', valor: { ...atual, dre, ...extra } });
    if (error) throw error;
    d.config.dre = dre; Object.assign(d.config, extra);
  }
  if (x.id === 'empresarial_repetido' && valor === 'apagar') {
    const e = (d.empresas || []).find((y) => /cadastro repetido/i.test(y.nome || '') && /sicoob empresarial/i.test(y.nome || ''));
    if (e) {
      const { error } = await sb.from('empresas').delete().eq('id', e.id);
      if (error) throw new Error(`Não consegui apagar: o cadastro ainda está ligado a alguma coisa (${error.message}). Ele fica como está.`);
      await sb.from('historico').insert({ perfil_id: perfil.id, acao: 'cadastro_vazio_apagado', tabela: 'empresas', registro_id: e.id, antes: e, depois: null });
    }
  }
  // guarda quem respondeu (leitura fresca para não apagar outra resposta dada ao mesmo tempo)
  const { data, error: e1 } = await sb.from('configuracoes').select('valor').eq('chave', 'perguntas_vivi').maybeSingle();
  if (e1) throw e1;
  const v = (data && data.valor) || {};
  const respostas = { ...(v.respostas || {}), [x.id]: r };
  const historico = [...(v.historico || []), { id: x.id, ...r }].slice(-200);
  const { error } = await sb.from('configuracoes').upsert({ chave: 'perguntas_vivi', valor: { ...v, respostas, historico } });
  if (error) throw error;
}
