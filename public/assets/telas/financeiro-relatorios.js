// Financeiro → Relatórios (pedido da Viviane pelo WhatsApp, 16/12/2026: "relatórios para criarmos na visão financeira da
// plataforma"). Os 9 relatórios que ela pediu, com período e CNPJ escolhidos no alto (decisão da Juliana: tudo separado por CNPJ):
//  1) 10 maiores clientes por faturamento · 2) top 10 por encontros realizados · 3) top 10 por horas contratadas ·
//  4) ticket médio por cliente · 5) faturamento por sistema cooperativo · 6) por segmento de mercado · 7) por estado ·
//  8) clientes novos, recorrentes e inativos · 9) concentração nos 5 e 10 maiores.
// 17/12/2026 (Viviane): cliente = quem foi ATENDIDO (não quem recebeu a nota), com a razão social embaixo, e 10) faturamento por
// programa. Cliente e programa de cada nota em Financeiro → Notas fiscais (nota_alocacoes, script 98).
// Contas em ../relatorios-financeiros.js (testadas no Node). Faturamento = notas fiscais emitidas, a conta única faturamentoNF
// (desde 19/12/2026; antes os relatórios também contavam módulos dados ainda sem nota).
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { dinheiro, norm } from './vendas.js';
import * as R from '../relatorios-financeiros.js';

const CHAVE = 'mentorei.relFin';
const PERIODOS = [['ano', 'Este ano'], ['12m', 'Últimos 12 meses'], ['ano_passado', 'Ano passado'], ['tudo', 'Desde 2019 (tudo)'], ['datas', 'Escolher as datas']];
let verTodosMaiores = false;   // a lista dos maiores clientes mostra todos (só nesta visita)
const est = (() => { try { return { periodo: 'ano', cnpj: 'todos', de: '', ate: '', ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch (_) { return { periodo: 'ano', cnpj: 'todos', de: '', ate: '' }; } })();
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(est)); } catch (_) { /* sem armazenamento */ } };
const SECOES = [['maiores', 'Maiores clientes'], ['encontros', 'Encontros'], ['horas', 'Horas contratadas'], ['ticket', 'Ticket médio'], ['sistema', 'Por sistema'],
  ['segmento', 'Por segmento'], ['estado', 'Por estado'], ['situacao', 'Novos, recorrentes e inativos'], ['concentracao', 'Concentração'], ['programas', 'Por programa']];

export function faixa(hoje = hojeISO()) {
  const a = hoje.slice(0, 4);
  if (est.periodo === 'ano_passado') return { de: `${Number(a) - 1}-01-01`, ate: `${Number(a) - 1}-12-31`, nome: `Ano de ${Number(a) - 1}` };
  if (est.periodo === '12m') return { de: R.somarDias(hoje, -364), ate: hoje, nome: 'Últimos 12 meses' };
  if (est.periodo === 'tudo') return { de: '2019-01-01', ate: hoje, nome: 'Desde 2019' };
  if (est.periodo === 'datas' && est.de && est.ate) return { de: est.de, ate: est.ate < hoje ? est.ate : hoje, nome: `${dataBR(est.de)} a ${dataBR(est.ate)}` };
  return { de: `${a}-01-01`, ate: hoje, nome: `Ano de ${a} até hoje` };
}

async function lerTodas(t, sel) {
  const out = [];
  for (let de = 0; de < 50000; de += 1000) {
    const r = await sb.from(t).select(sel).order('id').range(de, de + 999);
    if (r.error) return { error: r.error, data: out };
    out.push(...(r.data || []));
    if ((r.data || []).length < 1000) break;
  }
  return { data: out, error: null };
}

async function carregarExtras() {
  let emp = await lerTodas('empresas', 'id, nome, razao_social, cnpj, sistema, tipo, uf, cidade, segmento');
  if (emp.error) emp = await lerTodas('empresas', 'id, nome, razao_social, cnpj, sistema, tipo, uf, cidade');   // sem o script 92
  let notas = await lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, uf, cancelada_em');
  if (notas.error) notas = await lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, uf');   // sem o script 98
  const alocs = await lerTodas('nota_alocacoes', 'nota_id, empresa_id, programa_nome, valor');
  const [sessoes, mentorados, programas] = await Promise.all([
    lerTodas('sessoes', 'id, mentorado_id, data_hora, situacao, duracao_min'),
    lerTodas('mentorados', 'id, programa_id, nome, status'),
    lerTodas('programas', 'id, nome, empresa_id, inicio, fim_previsto, sessoes_por_mentorado, duracao_min, status'),
  ]);
  for (const r of [emp, notas, sessoes, mentorados, programas]) if (r.error) throw r.error;
  return { empresas: emp.data, notas: notas.data, alocacoes: alocs.error ? [] : alocs.data, sessoes: sessoes.data, mentorados: mentorados.data, programas: programas.data };
}

export async function abaRelatorios(ctx, d, el) {
  el.innerHTML = '<p class="carregando">Somando o faturamento de todos os clientes…</p>';
  let x;
  try { x = await carregarExtras(); } catch (e) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(e))}</div>`; return; }
  const emp = new Map(x.empresas.map((e) => [e.id, e]));
  const ufNota = new Map();
  for (const n of x.notas.slice().sort((a, b) => String(a.emissao).localeCompare(String(b.emissao)))) if (n.empresa_id && n.uf) ufNota.set(n.empresa_id, n.uf);
  // plano lançado duas vezes (mesmas parcelas) conta uma vez só
  const repetidos = R.planosRepetidos(d.planos, d.receber);
  const base = R.baseFaturamento({ notas: x.notas, linhas: d.receber.filter((l) => !repetidos.has(l.plano_id)), cnpjDe: d.cnpjDe, alocacoes: x.alocacoes, programaDe: d.programaDe });
  const vendas = R.vendasDe(base.itens);
  const nome = (id) => (emp.get(id) || {}).nome || '—';
  const razao = (id) => (emp.get(id) || {}).razao_social || '';
  // nome fantasia + razão social embaixo (como sai na nota; pedido da Viviane, 17/12/2026)
  const link = (id) => `<a href="#/vendas/empresa/${id}/historico" title="Ver todo o histórico do cliente">${esc(nome(id))}</a>${razao(id) && norm(razao(id)) !== norm(nome(id)) ? `<br><small class="apagado">${esc(razao(id))}</small>` : ''}`;
  const cnpjNome = (k) => (k === 'todos' ? 'Os dois CNPJs' : esc(d.cnpjs[k].apelido || d.cnpjs[k].nome));

  const desenhar = () => {
    const hoje = hojeISO();
    const fx = faixa(hoje);
    const filtro = { de: fx.de, ate: fx.ate, cnpj: est.cnpj };
    const clientes = R.porCliente(base.itens, filtro);
    const total = R.soma(clientes, (c) => c.faturado);
    const qtd = clientes.reduce((a, c) => a + c.qtd, 0);
    const porCnpj = Object.fromEntries(['principal', 'outro'].map((k) => [k, R.soma(R.porCliente(base.itens, { ...filtro, cnpj: k }), (c) => c.faturado)]));
    const enc = R.encontrosPorCliente({ modulos: d.modulos, turmas: d.turmas, sessoes: x.sessoes, mentorados: x.mentorados, programas: x.programas, de: fx.de, ate: fx.ate, hoje });
    const horas = R.horasContratadas({ modulos: d.modulos, turmas: d.turmas, sessoes: x.sessoes, mentorados: x.mentorados, programas: x.programas, de: fx.de, ate: fx.ate });
    const sistema = R.agrupar(clientes, (id) => R.sistemaDe(emp.get(id)));
    const segmento = R.agrupar(clientes, (id) => R.segmentoDe(emp.get(id)));
    const estado = R.agrupar(clientes, (id) => R.ufDe(emp.get(id), ufNota.get(id)));
    const nri = R.novosRecorrentesInativos(base.itens, { ...filtro, hoje });
    const conc = R.concentracao(clientes);
    const top = R.ranking(clientes);
    const maiores = verTodosMaiores ? R.ranking(clientes, undefined, clientes.length) : top;   // "Ver todos" (pedido da Juliana, 19/12/2026)
    const semSegmento = clientes.filter((c) => !(emp.get(c.empresa_id) || {}).segmento).length;
    const programas = R.porPrograma(base.itens, filtro);
    const horasCli = new Map(enc.map((c) => [c.empresa_id, c.horas]));
    const tk = R.ticketMedio({ itens: base.itens, vendas, filtro, emp: (id) => emp.get(id), horasDoCliente: (id) => horasCli.get(id) || 0 });
    // clientes de cada grupo (sistema, segmento, estado): clicar no grupo abre a lista
    const clientesDe = (chave) => { const m = new Map(); for (const c of clientes) { const g = chave(c.empresa_id) || '—'; (m.get(g) || m.set(g, []).get(g)).push(c); } return m; };
    const listas = { sistema: clientesDe((id) => R.sistemaDe(emp.get(id))), segmento: clientesDe((id) => R.segmentoDe(emp.get(id))), estado: clientesDe((id) => R.ufDe(emp.get(id), ufNota.get(id))) };
    const atual = { fx, clientes, total, qtd, enc, horas, sistema, segmento, estado, nri, conc, top, porCnpj, programas, tk };
    el._atual = atual;

    el.innerHTML = `
      <div class="linha ag-filtros" style="margin-bottom:12px">
        <select id="rf-periodo" aria-label="Período" data-busca="nao">${PERIODOS.map(([k, n]) => `<option value="${k}"${k === est.periodo ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <span id="rf-datas" ${est.periodo === 'datas' ? '' : 'hidden'}><input type="date" id="rf-de" value="${esc(est.de)}" aria-label="De" style="width:auto"> a <input type="date" id="rf-ate" value="${esc(est.ate)}" aria-label="Até" style="width:auto"></span>
        <select id="rf-cnpj" aria-label="CNPJ" data-busca="nao"><option value="todos">Os dois CNPJs</option>${['principal', 'outro'].map((k) => `<option value="${k}"${k === est.cnpj ? ' selected' : ''}>${esc(d.cnpjs[k].apelido || d.cnpjs[k].nome)}</option>`).join('')}</select>
        <span style="flex:1"></span><button class="btn peq" type="button" id="rf-excel">Baixar em Excel</button></div>
      <nav class="chips" aria-label="Ir para o relatório" style="margin-bottom:12px">${SECOES.map(([k, n]) => `<a class="btn peq" href="#rf-${k}" data-pular="${k}">${n}</a>`).join('')}</nav>
      <p class="peq apagado" style="margin:-4px 0 12px">${esc(fx.nome)} · ${cnpjNome(est.cnpj)}. Faturamento = notas fiscais emitidas, pela data da nota, com o cliente atendido (até ${dataBR(base.corte)}, as notas importadas; depois, as notas marcadas no Financeiro). A mesma conta da Visão geral e do Desempenho.</p>
      <div class="grade g4">
        <div class="cartao numero destaque"><b>${dinheiro(total)}</b><span>faturado no período</span></div>
        <div class="cartao numero"><b>${clientes.length}</b><span>clientes que compraram</span></div>
        <div class="cartao numero"><b>${dinheiro(tk.porVenda)}</b><span>ticket médio por venda · ${tk.nVendas} venda${tk.nVendas === 1 ? '' : 's'} começaram no período</span></div>
        <div class="cartao numero"><b>${dinheiro(tk.porEmpresa)}</b><span>faturado por empresa cliente (${tk.nEmpresas})</span></div>
      </div>
      ${est.cnpj === 'todos' ? `<div class="cartao mt"><h3>Separado por CNPJ</h3><div class="tabela mt"><table><thead><tr><th>CNPJ</th><th style="text-align:right">Faturado</th><th style="text-align:right">% do total</th></tr></thead><tbody>
        ${['principal', 'outro'].map((k) => `<tr><td><b>${esc(d.cnpjs[k].apelido || d.cnpjs[k].nome)}</b><br><small class="apagado">${esc(d.cnpjs[k].cnpj || '')}</small></td><td class="fn-num" style="text-align:right">${dinheiro(porCnpj[k])}</td><td style="text-align:right">${fmtP(total ? porCnpj[k] / total * 100 : 0)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}

      <div class="cartao mt" id="rf-maiores"><h3>1. ${verTodosMaiores ? `Todos os ${clientes.length} clientes` : 'Os 10 maiores clientes'} por faturamento</h3>
        ${tabela(['#', 'Cliente', 'Faturado', '% do total', '% acumulado', 'Notas e parcelas', ...(est.cnpj === 'todos' ? ['Por CNPJ'] : [])],
          maiores.map((c) => [c.posicao, link(c.empresa_id), dinheiro(c.faturado), fmtP(c.pct), fmtP(c.pct_acumulado), c.qtd,
            ...(est.cnpj === 'todos' ? [`<small>${c.principal ? `${esc(d.cnpjs.principal.apelido || 'FSK')}: ${dinheiro(c.principal)}` : ''}${c.principal && c.outro ? '<br>' : ''}${c.outro ? `${esc(d.cnpjs.outro.apelido || 'Mentorei')}: ${dinheiro(c.outro)}` : ''}</small>`] : [])]), [2, 3, 4, 5])}${clientes.length > 10 ? `<button class="btn peq mt" type="button" id="rf-todos-maiores">${verTodosMaiores ? 'Mostrar só os 10 maiores' : `Ver todos os ${clientes.length} clientes`}</button>` : ''}</div>

      <div class="grade g2 mt" style="align-items:start">
        <div class="cartao" id="rf-encontros"><h3>2. Top 10 por encontros realizados</h3>
          <p class="peq apagado">Módulos das turmas e sessões individuais realizadas no período (o que está na plataforma). Não depende do CNPJ.</p>
          ${tabela(['#', 'Cliente', 'Encontros', 'Módulos', 'Sessões', 'Horas'], enc.slice(0, 10).map((c, i) => [i + 1, link(c.empresa_id), `<b>${c.encontros}</b>`, c.modulos, c.sessoes, `${fmtH(c.horas)}`]), [2, 3, 4, 5])}</div>
        <div class="cartao" id="rf-horas"><h3>3. Top 10 por volume de horas contratadas</h3>
          <p class="peq apagado">Cada turma ou mentoria com atividade no período entra com o contrato inteiro: todos os módulos; na mentoria individual, as sessões previstas.</p>
          ${tabela(['#', 'Cliente', 'Horas', 'Contratos', 'Quais'], horas.slice(0, 10).map((c, i) => [i + 1, link(c.empresa_id), `<b>${fmtH(c.horas)}</b>`, c.contratos,
            `<small>${c.itens.map((t) => `${esc(t.nome)} (${fmtH(t.horas)})`).join('<br>')}</small>`]), [2, 3])}</div>
      </div>

      <div class="cartao mt" id="rf-ticket"><h3>4. Ticket médio</h3>
        <p class="peq apagado">Ticket médio = <b>valor vendido ÷ quantidade de vendas</b>. Uma venda é um contrato: o plano de faturamento da turma ou da mentoria, com todas as parcelas e módulos (nas notas antigas: o mesmo cliente e o mesmo programa, com notas a menos de 6 meses uma da outra). Conta a venda que <b>começou no período</b>, pelo valor inteiro do contrato. Reembolso de despesas não é venda.</p>
        <div class="grade g4 mt">
          <div class="cartao numero destaque"><b>${dinheiro(tk.porVenda)}</b><span>por venda (contrato) · ${tk.nVendas} venda${tk.nVendas === 1 ? '' : 's'} · ${dinheiro(tk.valorVendas)}</span></div>
          <div class="cartao numero"><b>${dinheiro(tk.porEmpresa)}</b><span>por empresa cliente · faturado no período ÷ ${tk.nEmpresas} empresa${tk.nEmpresas === 1 ? '' : 's'}</span></div>
          <div class="cartao numero"><b>${tk.nPessoasFisicas ? dinheiro(tk.porPessoaFisica) : '—'}</b><span>por pessoa física${tk.nPessoasFisicas ? ` · ${tk.nPessoasFisicas} pessoa${tk.nPessoasFisicas === 1 ? '' : 's'}` : ' · nenhuma no período (cliente com CPF ou segmento "Pessoa física")'}</span></div>
          <div class="cartao numero"><b>${tk.horas ? dinheiro(tk.porHora) : '—'}</b><span>por hora entregue · ${String(tk.horas).replace('.', ',')} h de aulas e sessões dos clientes que faturaram</span></div>
        </div>
        <div class="grade g2 mt" style="align-items:start">
          <div><h4>Por tipo de serviço</h4>${tabela(['Tipo', 'Vendas', 'Valor vendido', 'Ticket médio'], tk.porTipo.map((g) => [esc(g.grupo), g.vendas, dinheiro(g.valor), `<b>${dinheiro(g.ticket)}</b>`]), [1, 2, 3])}</div>
          <div><h4>Por sistema</h4>${tabela(['Sistema', 'Vendas', 'Valor vendido', 'Ticket médio'], tk.porSistema.map((g) => [esc(g.grupo), g.vendas, dinheiro(g.valor), `<b>${dinheiro(g.ticket)}</b>`]), [1, 2, 3])}</div>
        </div>
        <h4 class="mt">Por cliente</h4>
        ${tabela(['Cliente', 'Vendas', 'Valor vendido', 'Ticket médio', 'Programas'],
          tk.porCliente.map((c) => [link(c.empresa_id), c.vendas, dinheiro(c.valor), `<b>${dinheiro(c.ticket)}</b>`, `<small>${c.programas.map(esc).join(', ')}</small>`]), [1, 2, 3], 15)}
        <p class="peq apagado mt">Valor médio por nota fiscal (para a contabilidade, não é ticket): ${dinheiro(tk.porNota)} (${tk.notas} notas).</p></div>

      <div class="grade mt" style="align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))">
        <div class="cartao" id="rf-sistema"><h3>5. Faturamento por sistema cooperativo</h3>${barras(sistema, 'sistema', listas.sistema, link)}
          <p class="peq apagado mt">O Sescoop aparece à parte: nas notas antigas ele é quem pagou pelas cooperativas. Desde nov/2026 a plataforma registra a cooperativa atendida.</p></div>
        <div class="cartao" id="rf-segmento"><h3>6. Faturamento por segmento de mercado</h3>${barras(segmento, 'segmento', listas.segmento, link)}
          ${semSegmento ? `<p class="peq apagado mt">${semSegmento} ${semSegmento === 1 ? 'cliente está' : 'clientes estão'} sem segmento no cadastro (a cooperativa de crédito é reconhecida pelo sistema). <a href="#/clientes">Completar em Cadastro dos clientes</a>.</p>` : ''}</div>
        <div class="cartao" id="rf-estado"><h3>7. Faturamento por estado</h3>${barras(estado, 'estado', listas.estado, link)}<p class="peq apagado mt">Clique no estado para ver as empresas.</p></div>
        <div class="cartao" id="rf-concentracao"><h3>9. Concentração do faturamento</h3>
          <div class="grade g2" style="gap:10px">
            <div class="cartao numero"><b>${fmtP(conc.pct5)}</b><span>do faturamento nos 5 maiores clientes · ${dinheiro(conc.top5)}</span></div>
            <div class="cartao numero"><b>${fmtP(conc.pct10)}</b><span>do faturamento nos 10 maiores clientes · ${dinheiro(conc.top10)}</span></div></div>
          <p class="peq mt"><b>Os 5 maiores clientes:</b> ${top.slice(0, 5).map((c) => `${esc(nome(c.empresa_id))} (${fmtP(c.pct)})`).join(', ')}. Do 6º ao 10º: ${top.slice(5, 10).map((c) => esc(nome(c.empresa_id))).join(', ') || 'nenhum'}.</p>
          <div class="rf-pilha mt" aria-label="Divisão do faturamento"><i style="width:${conc.pct5}%" title="5 maiores"></i><i style="width:${Math.max(0, conc.pct10 - conc.pct5)}%" title="6º ao 10º"></i></div>
          <p class="peq apagado mt">${conc.clientes} clientes no período. Os outros ${conc.clientesResto} somam ${dinheiro(conc.resto)} (${fmtP(100 - conc.pct10)}). ${conc.pct10 >= 80 ? 'Atenção: muito dependente de poucos clientes.' : conc.pct5 >= 50 ? 'Metade ou mais vem de 5 clientes.' : ''}</p></div>
      </div>

      <div class="cartao mt" id="rf-situacao"><h3>8. Clientes novos, recorrentes e inativos</h3>
        <div class="grade g4">
          <div class="cartao numero"><b>${nri.novos.length}</b><span>novos · primeira compra no período · ${dinheiro(R.soma(nri.novos, (c) => c.faturado))}</span></div>
          <div class="cartao numero"><b>${nri.recorrentes.length}</b><span>recorrentes · já compravam e compraram de novo · ${dinheiro(R.soma(nri.recorrentes, (c) => c.faturado))}</span></div>
          <div class="cartao numero"><b>${nri.inativos.length}</b><span>inativos · já compraram, nada no período</span></div>
          <div class="cartao numero"><b>${nri.hoje90.length}</b><span>sem compra há mais de 6 meses (regra de cliente ativo)</span></div></div>
        <div class="grade g3 mt" style="align-items:start">
          ${listaClientes('Novos', nri.novos, (c) => `${dinheiro(c.faturado)} · desde ${dataBR(c.primeira)}`, link)}
          ${listaClientes('Recorrentes', nri.recorrentes, (c) => `${dinheiro(c.faturado)} no período · cliente desde ${c.primeira.slice(0, 4)}`, link)}
          ${listaClientes('Inativos no período', nri.inativos, (c) => `última compra ${dataBR(c.ultima)} · ${dinheiro(c.total)} no total`, link)}</div>
        <p class="peq apagado mt">Para chamar de volta quem está inativo: <a href="#/vendas/hoje">Vendas › Meu dia</a> (lista "Clientes inativos").</p></div>

      <div class="cartao mt" id="rf-programas"><h3>10. Faturamento por programa</h3>
        <p class="peq apagado">O programa de cada nota (Ativa Idade, Potencializa Elas, mentoria individual…), escolhido na emissão da nota ou no plano da turma; nas notas antigas, o que a descrição da nota diz. Para mudar: <a href="#/financeiro/notas">Notas fiscais</a> → Alocar.</p>
        ${tabela(['Programa', 'Faturado', '% do total', 'Clientes', 'Notas e parcelas'],
          programas.map((p) => [p.programa === 'Programa não informado' ? `<span class="apagado">${esc(p.programa)}</span> <a class="peq" href="#/financeiro/notas/semprograma">completar</a>` : `<b>${esc(p.programa)}</b>`, dinheiro(p.faturado), fmtP(p.pct), p.nClientes, p.qtd]), [1, 2, 3, 4], 15)}</div>

      <details class="cartao mt"><summary><b>Como os números são feitos</b></summary><ul class="peq" style="margin:8px 0 0 18px">
        <li>Cliente = quem foi atendido, mesmo quando a nota saiu para outro (o Sescoop ou o Instituto Cresol, que pagam pelas cooperativas). Nota dividida entre várias cooperativas conta a parte de cada uma.</li>
        <li>Faturamento = nota fiscal emitida, pela data da nota: as notas importadas (CNPJ ${esc(d.cnpjs.principal.apelido || 'principal')}, até ${dataBR(base.corte)}) e, depois, as notas marcadas no Financeiro (os dois CNPJs). Cada nota fica com o cliente atendido e o programa (Financeiro → Notas fiscais). Módulo dado e ainda sem nota não conta; permuta (plano sem nota fiscal) e nota cancelada também não. A mesma conta da Visão geral, da Visão da direção e do Desempenho.</li>
        <li>Encontros e horas: só o que está na plataforma (turmas e mentorias cadastradas). Módulo sem duração: presencial 8 h, online 3 h. Sessão sem duração: a do programa, senão 60 min.</li>
        <li>Sistema e segmento vêm do cadastro do cliente; sem segmento, cooperativa de crédito é reconhecida pelo sistema. Estado: o do cadastro, senão o da última nota.</li>
        <li>Novo = primeira compra da história dentro do período. Recorrente = comprou no período e já tinha comprado antes. Inativo = comprou antes e nada no período.</li></ul></details>`;

    el.querySelector('#rf-periodo').addEventListener('change', (ev) => { est.periodo = ev.target.value; if (est.periodo === 'datas' && !est.de) { est.de = `${hoje.slice(0, 4)}-01-01`; est.ate = hoje; } guardar(); desenhar(); });
    el.querySelector('#rf-de')?.addEventListener('change', (ev) => { est.de = ev.target.value; guardar(); if (est.de && est.ate) desenhar(); });
    el.querySelector('#rf-ate')?.addEventListener('change', (ev) => { est.ate = ev.target.value; guardar(); if (est.de && est.ate) desenhar(); });
    el.querySelector('#rf-cnpj').addEventListener('change', (ev) => { est.cnpj = ev.target.value; guardar(); desenhar(); });
    el.querySelectorAll('[data-pular]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); el.querySelector(`#rf-${a.dataset.pular}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    el.querySelectorAll('[data-grupo]').forEach((b) => b.addEventListener('click', () => { const alvo = el.querySelector(`[data-lista="${CSS.escape(b.dataset.grupo)}"]`); if (alvo) { alvo.hidden = !alvo.hidden; b.setAttribute('aria-expanded', String(!alvo.hidden)); } }));
    el.querySelectorAll('[data-mais]').forEach((b) => b.addEventListener('click', () => { b.closest('.tabela, .rf-lista').querySelectorAll('[data-escondido]').forEach((tr) => { tr.hidden = false; }); b.remove(); }));
    el.querySelector('#rf-excel').addEventListener('click', () => baixarExcel(d, atual, nome, emp, ufNota));
    el.querySelector('#rf-todos-maiores')?.addEventListener('click', () => { verTodosMaiores = !verTodosMaiores; desenhar(); el.querySelector('#rf-maiores')?.scrollIntoView({ block: 'start' }); });
  };
  desenhar();
}

const fmtH = (h) => `${String(h).replace('.', ',')} h`;
const fmtP = (v) => `${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
function tabela(cabeca, linhas, direita = [], limite = 0) {
  if (!linhas.length) return '<p class="apagado mt">Nada no período.</p>';
  return `<div class="tabela mt"><table><thead><tr>${cabeca.map((c, i) => `<th${direita.includes(i) ? ' style="text-align:right"' : ''}>${c}</th>`).join('')}</tr></thead><tbody>
    ${linhas.map((l, n) => `<tr${limite && n >= limite ? ' data-escondido hidden' : ''}>${l.map((v, i) => `<td${direita.includes(i) ? ' class="fn-num" style="text-align:right"' : ''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${limite && linhas.length > limite ? `<button class="btn peq mt" type="button" data-mais>Ver todos (${linhas.length})</button>` : ''}</div>`;
}
// Barras por grupo (sistema, segmento, estado). Clicar no grupo abre as empresas dele com o faturado (pedido da Viviane, 18/12/2026:
// "clicar no (13) ao lado do PR e abrir o analítico de quais são as empresas do PR")
function barras(grupos, tipo = '', listas = null, link = (id) => esc(id)) {
  if (!grupos.length) return '<p class="apagado mt">Nada no período.</p>';
  const maior = Math.max(1, ...grupos.map((g) => g.faturado));
  return `<div class="fn-barras mt">${grupos.map((g) => { const k = `${tipo}:${g.grupo}`; const cl = listas ? (listas.get(g.grupo) || []) : [];
    return `<${listas ? `button type="button" data-grupo="${esc(k)}" aria-expanded="false"` : 'div'} class="fn-barra" title="${esc(g.grupo)}: ${dinheiro(g.faturado)} · ${g.clientes} cliente(s)${listas ? ' · clique para ver as empresas' : ''}">
    <span>${esc(g.grupo)} <small class="apagado" style="${listas ? 'text-decoration:underline' : ''}">(${g.clientes})</small></span><span class="fn-trilho"><i style="width:${Math.round(g.faturado / maior * 100)}%"></i></span>
    <span class="fn-v">${dinheiro(g.faturado)} · ${fmtP(g.pct)}</span></${listas ? 'button' : 'div'}>
    ${listas ? `<div data-lista="${esc(k)}" hidden class="rf-grupo-lista"><div class="tabela"><table><tbody>${cl.slice().sort((a, b) => b.faturado - a.faturado).map((c) => `<tr><td>${link(c.empresa_id)}</td><td class="fn-num" style="text-align:right">${dinheiro(c.faturado)}</td><td class="fn-num" style="text-align:right">${fmtP(g.faturado ? c.faturado / g.faturado * 100 : 0)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`; }).join('')}</div>`;
}
function listaClientes(titulo, lista, info, link) {
  return `<div class="rf-lista"><h4>${titulo} (${lista.length})</h4><div class="lista mt">${lista.map((c, i) => `<div class="item" style="grid-template-columns:1fr"${i >= 8 ? ' data-escondido hidden' : ''}><span><span class="nome">${link(c.empresa_id)}</span><br><span class="info">${info(c)}</span></span></div>`).join('') || '<p class="apagado">Nenhum.</p>'}</div>
    ${lista.length > 8 ? `<button class="btn peq mt" type="button" data-mais>Ver todos (${lista.length})</button>` : ''}</div>`;
}

async function baixarExcel(d, a, nome, emp, ufNota) {
  let XLSX;
  try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
  const wb = XLSX.utils.book_new();
  const cab = [['Relatórios financeiros · Mentorei'], [`Período: ${a.fx.nome} · ${est.cnpj === 'todos' ? 'os dois CNPJs' : (d.cnpjs[est.cnpj].apelido || d.cnpjs[est.cnpj].nome)}`], [`Gerado em ${dataBR(hojeISO())}`], []];
  const folha = (titulo, linhas, larguras) => {
    const ws = XLSX.utils.aoa_to_sheet([...cab, ...linhas]);
    ws['!cols'] = larguras.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31));
  };
  const e = (id) => emp.get(id) || {};
  folha('Clientes', [['Cliente', 'Razão social', 'CNPJ', 'Sistema', 'Segmento', 'UF', 'Faturado', 'FSK', 'Mentorei (CNPJ novo)', 'Notas e parcelas', 'Ticket médio', 'Primeira no período', 'Última no período'],
    ...a.clientes.map((c) => [nome(c.empresa_id), e(c.empresa_id).razao_social || '', e(c.empresa_id).cnpj || '', R.sistemaDe(e(c.empresa_id)), R.segmentoDe(e(c.empresa_id)), R.ufDe(e(c.empresa_id), ufNota.get(c.empresa_id)),
      c.faturado, c.principal, c.outro, c.qtd, c.ticket, c.primeira, c.ultima])], [30, 40, 20, 22, 26, 6, 14, 14, 14, 10, 14, 12, 12]);
  folha('Ticket médio', [['Jeito de medir', 'Valor', 'Base'], ['Por venda (contrato)', a.tk.porVenda, `${a.tk.nVendas} vendas, ${a.tk.valorVendas}`], ['Por empresa cliente', a.tk.porEmpresa, `${a.tk.nEmpresas} empresas`],
    ['Por pessoa física', a.tk.porPessoaFisica, `${a.tk.nPessoasFisicas} pessoas`], ['Por hora entregue', a.tk.porHora, `${a.tk.horas} horas`], ['Valor médio por nota fiscal', a.tk.porNota, `${a.tk.notas} notas`], [],
    ['Tipo de serviço', 'Vendas', 'Valor vendido', 'Ticket médio'], ...a.tk.porTipo.map((g) => [g.grupo, g.vendas, g.valor, g.ticket]), [],
    ['Cliente', 'Vendas', 'Valor vendido', 'Ticket médio', 'Programas'], ...a.tk.porCliente.map((c) => [nome(c.empresa_id), c.vendas, c.valor, c.ticket, c.programas.join(', ')])], [34, 14, 16, 14, 50]);
  folha('10 maiores', [['#', 'Cliente', 'Faturado', '% do total', '% acumulado'], ...a.top.map((c) => [c.posicao, nome(c.empresa_id), c.faturado, c.pct / 100, c.pct_acumulado / 100])], [5, 34, 14, 10, 12]);
  folha('Encontros', [['Cliente', 'Encontros', 'Módulos', 'Sessões', 'Horas'], ...a.enc.map((c) => [nome(c.empresa_id), c.encontros, c.modulos, c.sessoes, c.horas])], [34, 10, 10, 10, 10]);
  folha('Horas contratadas', [['Cliente', 'Horas', 'Contratos', 'Quais'], ...a.horas.map((c) => [nome(c.empresa_id), c.horas, c.contratos, c.itens.map((t) => `${t.nome} (${t.horas} h)`).join('; ')])], [34, 10, 10, 60]);
  folha('Por programa', [['Programa', 'Faturado', '% do total', 'Clientes', 'Notas e parcelas'], ...a.programas.map((p) => [p.programa, p.faturado, p.pct / 100, p.nClientes, p.qtd])], [44, 14, 10, 10, 12]);
  for (const [t, g] of [['Por sistema', a.sistema], ['Por segmento', a.segmento], ['Por estado', a.estado]]) folha(t, [['Grupo', 'Faturado', '% do total', 'Clientes', 'Faturado por cliente'], ...g.map((x) => [x.grupo, x.faturado, x.pct / 100, x.clientes, x.ticket])], [34, 14, 10, 10, 16]);
  folha('Novos recorrentes inativos', [['Situação', 'Cliente', 'Faturado no período', 'Primeira compra', 'Última compra'],
    ...a.nri.novos.map((c) => ['Novo', nome(c.empresa_id), c.faturado, c.primeira, c.ultima]), ...a.nri.recorrentes.map((c) => ['Recorrente', nome(c.empresa_id), c.faturado, c.primeira, c.ultima]),
    ...a.nri.inativos.map((c) => ['Inativo no período', nome(c.empresa_id), 0, c.primeira, c.ultima])], [20, 34, 16, 14, 14]);
  folha('Concentração', [['', 'Valor', '% do total'], ['5 maiores', a.conc.top5, a.conc.pct5 / 100], ['10 maiores', a.conc.top10, a.conc.pct10 / 100], ['Os outros', a.conc.resto, (100 - a.conc.pct10) / 100], ['Total', a.conc.total, 1]], [16, 14, 10]);
  XLSX.writeFile(wb, `Relatorios financeiros Mentorei ${hojeISO()}.xlsx`);
}
