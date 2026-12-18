// Financeiro → Notas fiscais (pedido da Viviane pelo WhatsApp, 17/12/2026: "na emissão da NF precisamos já alocar para qual
// programa aquela NF se refere. Exemplo: NF do Instituto Cresol que se refere ao Ativa Idade de 3 cooperativas distintas:
// precisamos enxergar no relatório qual a cooperativa (mesmo que não tenha sido ela quem pagou) e qual o programa").
// Todas as notas, desde a primeira: quem recebeu a nota (o tomador), o cliente atendido e o programa de cada parte.
//  - nota importada (planilha da Contabilizei, até 02/10/2026): partes = as alocações (nota_alocacoes, script 98) > as linhas do
//    Financeiro com o mesmo número > quem recebeu a nota. "Alocar" divide a nota entre clientes e programas.
//  - nota marcada no Financeiro (depois da importação, ou do CNPJ novo): partes = as linhas com aquele número; "Alocar" muda o
//    programa de cada linha (o cliente é o do plano).
// As alocações feitas pela leitura da descrição (origem 'descricao') que deixaram dúvida têm uma pergunta (conferir): filtro
// "Para conferir" e cartão na lista de perguntas da Vivi.
import { sb, esc, dataBR, avisar, explicarErro } from '../base.js';
import { janela } from './agenda-dados.js';
import { dinheiro, norm } from './vendas.js';
import * as PR from '../programas-regras.js';
import { notasPorNumero, notaDaLinha } from '../relatorios-financeiros.js';
import { dataDaNota } from '../desempenho-regras.js';
import { listaProgramasHtml } from './financeiro.js';

const CHAVE = 'mentorei.finNotas';
const FILTROS = [['todas', 'Todas'], ['outro', 'Quem pagou não é o cliente'], ['conferir', 'Para conferir'], ['semprograma', 'Sem programa'], ['canceladas', 'Canceladas']];
const est = (() => { try { return { ano: 'todos', filtro: 'todas', cnpj: 'todos', busca: '', limite: 100, ...JSON.parse(localStorage.getItem(CHAVE) || '{}'), limite: 100 }; } catch (_) { return { ano: 'todos', filtro: 'todas', cnpj: 'todos', busca: '', limite: 100 }; } })();
const guardar = () => { try { const { limite, ...r } = est; localStorage.setItem(CHAVE, JSON.stringify(r)); } catch (_) { /* sem armazenamento */ } };

export async function lerTodas(t, sel, f = (q) => q) {
  const out = [];
  for (let de = 0; de < 50000; de += 1000) {
    const r = await f(sb.from(t).select(sel)).order('id').range(de, de + 999);
    if (r.error) return { error: r.error, data: out };
    out.push(...(r.data || []));
    if ((r.data || []).length < 1000) break;
  }
  return { data: out, error: null };
}

// Monta a lista de notas (importadas + marcadas no Financeiro), cada uma com as partes (cliente atendido, programa, valor)
export function montarNotas(d, { notas, alocacoes }) {
  const aloc = new Map();
  for (const a of alocacoes) (aloc.get(a.nota_id) || aloc.set(a.nota_id, []).get(a.nota_id)).push(a);
  const porNumero = notasPorNumero(notas);
  const corte = notas.reduce((m, n) => (n.emissao && n.emissao > m ? n.emissao : m), '');
  const linhasDaNota = new Map();
  const daPlataforma = new Map();
  for (const l of d.receber) {
    if (l.situacao === 'cancelado' || !l.nota_numero || !(Number(l.valor) > 0) || l.sem_nota) continue;   // permuta (plano sem nota fiscal) não é nota
    const cnpj = d.cnpjDe(l) || 'principal';
    if (cnpj === 'principal' && l.empresa_id) { const n = notaDaLinha(porNumero, l); if (n) { (linhasDaNota.get(n) || linhasDaNota.set(n, []).get(n)).push(l); if ((dataDaNota(l) || '') <= corte) continue; } }
    const dia = dataDaNota(l);
    if (!dia || (cnpj === 'principal' && dia <= corte)) continue;
    const k = `${cnpj}|${l.nota_numero}|${dia}`;
    (daPlataforma.get(k) || daPlataforma.set(k, { cnpj, numero: l.nota_numero, data: dia, linhas: [] }).get(k)).linhas.push(l);
  }
  const out = [];
  for (const n of notas) {
    const al = aloc.get(n.id) || [];
    const ls = linhasDaNota.get(n) || [];
    const partes = al.length ? al.map((a) => ({ empresa_id: a.empresa_id || n.empresa_id, programa: a.programa_nome || null, valor: Number(a.valor) }))
      : ls.length ? PR.repartir(n.valor, ls).map((l) => ({ empresa_id: l.empresa_id, programa: d.programaDe(l), valor: l.valor, linha: l.id }))
        : [{ empresa_id: n.empresa_id, programa: null, valor: Number(n.valor) }];
    out.push({ k: `n:${n.id}`, tipo: 'importada', nota: n, numero: n.numero, data: n.emissao, valor: Number(n.valor), tomador: n.empresa_id, cnpj: 'principal',
      descricao: n.descricao || '', partes, alocacoes: al, linhas: ls, conferir: al.map((a) => a.conferir).filter(Boolean)[0] || null, cancelada: !!n.cancelada_em });
  }
  for (const g of daPlataforma.values()) {
    const l0 = g.linhas[0];
    out.push({ k: `p:${g.cnpj}|${g.numero}|${g.data}`, tipo: 'plataforma', numero: g.numero, data: g.data, valor: g.linhas.reduce((a, l) => a + Number(l.valor), 0), cnpj: g.cnpj,
      tomadorNome: d.nomeTomador(l0), tomador: d.tomadorDe(l0).startsWith('e:') ? l0.empresa_id : null, descricao: g.linhas.map((l) => `${(d.plano(l.plano_id) || {}).titulo || ''} · ${l.descricao}`).join('; '),
      partes: g.linhas.map((l) => ({ empresa_id: l.empresa_id, programa: d.programaDe(l), valor: Number(l.valor), linha: l.id })), linhas: g.linhas, conferir: null, cancelada: false });
  }
  return out.sort((a, b) => (b.data || '').localeCompare(a.data || '') || (Number(b.numero) - Number(a.numero)));
}

// Na lista, partes iguais (mesmo cliente e programa: os 6 módulos da Unicred numa nota) aparecem numa linha só, com a soma
function juntarPartes(partes) {
  const m = new Map();
  for (const p of partes) { const k = `${p.empresa_id}|${p.programa || ''}`; const j = m.get(k); if (j) { j.valor += Number(p.valor) || 0; j.n += 1; } else m.set(k, { ...p, valor: Number(p.valor) || 0, n: 1 }); }
  return [...m.values()];
}

export async function abaNotas(ctx, d, el, recarregar, params = []) {
  el.innerHTML = '<p class="carregando">Lendo todas as notas fiscais…</p>';
  if (params[0] && FILTROS.some(([k]) => k === params[0])) est.filtro = params[0];
  const [notas, alocs, emps] = await Promise.all([
    lerTodas('notas_fiscais', 'id, numero, emissao, empresa_id, valor, descricao, cancelada_em, cancelada_motivo'),
    lerTodas('nota_alocacoes', '*'),
    lerTodas('empresas', 'id, nome, razao_social, cnpj, tipo'),
  ]);
  if (notas.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(notas.error))}</div>`; return; }
  const semScript = !!alocs.error;
  const empresas = new Map((emps.data || []).map((e) => [e.id, e]));
  const nomeE = (id) => (empresas.get(id) || d.empresa(id) || {}).nome || '—';
  const razaoE = (id) => (empresas.get(id) || {}).razao_social || '';
  const lista = montarNotas(d, { notas: notas.data, alocacoes: alocs.data || [] });
  const anos = [...new Set(lista.map((x) => (x.data || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const outroCliente = (x) => x.partes.some((p) => p.empresa_id && x.tomador && p.empresa_id !== x.tomador) || (x.tipo === 'plataforma' && !x.tomador);
  const passa = (x) => (est.ano === 'todos' || (x.data || '').startsWith(est.ano)) && (est.cnpj === 'todos' || x.cnpj === est.cnpj)
    && (est.filtro === 'todas' ? !x.cancelada : est.filtro === 'outro' ? outroCliente(x) && !x.cancelada : est.filtro === 'conferir' ? !!x.conferir : est.filtro === 'semprograma' ? !x.cancelada && x.partes.some((p) => !p.programa) : x.cancelada);
  const busca = (x) => norm([x.numero, x.descricao, x.tomadorNome || nomeE(x.tomador), ...x.partes.map((p) => `${nomeE(p.empresa_id)} ${razaoE(p.empresa_id)} ${p.programa || ''}`)].join(' '));

  const desenhar = () => {
    const q = norm(est.busca);
    const filtradas = lista.filter((x) => passa(x) && (!q || busca(x).includes(q)));
    const contar = (f) => lista.filter((x) => { const a = est.filtro; est.filtro = f; const r = passa(x); est.filtro = a; return r; }).length;
    el.innerHTML = `
      ${semScript ? '<div class="aviso erro">Falta rodar o script 98 no banco: sem ele não dá para dividir as notas entre clientes e programas.</div>' : ''}
      <p class="apagado" style="margin-bottom:10px">Cada nota com <b>quem recebeu a nota</b> (às vezes o Sescoop ou o Instituto Cresol, que pagam pelas cooperativas) e, em cada parte, o <b>cliente atendido</b> e o <b>programa</b>. É isso que os relatórios de faturamento (Desempenho e Relatórios) somam. Para dividir uma nota entre cooperativas ou programas, clique em <b>Alocar</b>.</p>
      <div class="linha ag-filtros" style="margin-bottom:10px;flex-wrap:wrap">
        <select id="nf-ano" aria-label="Ano" data-busca="nao"><option value="todos">Todos os anos</option>${anos.map((a) => `<option value="${a}"${a === est.ano ? ' selected' : ''}>${a}</option>`).join('')}</select>
        <select id="nf-cnpj" aria-label="CNPJ" data-busca="nao">${['todos', 'principal', 'outro'].map((k) => `<option value="${k}"${k === est.cnpj ? ' selected' : ''}>${k === 'todos' ? 'Os dois CNPJs' : esc(d.cnpjs[k].apelido || d.cnpjs[k].nome)}</option>`).join('')}</select>
        <input id="nf-busca" type="search" placeholder="Procurar número, cliente, programa…" value="${esc(est.busca)}" style="max-width:280px"></div>
      <div class="chips" style="margin-bottom:12px">${FILTROS.map(([k, n]) => `<button type="button" class="btn peq${k === est.filtro ? ' escuro' : ''}" data-f="${k}">${n} <span class="apagado">${contar(k)}</span></button>`).join('')}</div>
      <p class="peq">${filtradas.length} nota${filtradas.length === 1 ? '' : 's'} · <b>${dinheiro(filtradas.reduce((a, x) => a + x.valor, 0))}</b></p>
      <div class="tabela cartao" style="padding:0"><table><thead><tr><th>Nota</th><th>Quem recebeu a nota</th><th>Cliente atendido · programa</th><th style="text-align:right">Valor</th><th></th></tr></thead><tbody>
        ${filtradas.slice(0, est.limite).map((x) => `<tr>
          <td style="white-space:nowrap"><b>Nº ${esc(String(x.numero))}</b><br><small>${dataBR(x.data)}</small>${x.cnpj === 'outro' ? `<br><small class="apagado">${esc(d.cnpjs.outro.apelido || 'CNPJ novo')}</small>` : ''}${x.cancelada ? '<br><span class="selo erro">cancelada</span>' : ''}</td>
          <td>${esc(x.tomadorNome || nomeE(x.tomador))}${x.descricao ? `<br><small class="apagado">${esc(x.descricao.slice(0, 140))}${x.descricao.length > 140 ? '…' : ''}</small>` : ''}</td>
          <td>${juntarPartes(x.partes).map((p, _, todas) => `<div style="margin-bottom:4px"><b>${esc(nomeE(p.empresa_id))}</b>${p.empresa_id && x.tomador && p.empresa_id !== x.tomador ? ' <span class="selo ok" title="Cliente atendido diferente de quem recebeu a nota">atendido</span>' : ''} · ${p.programa ? esc(p.programa) : '<span class="selo alerta">sem programa</span>'}${todas.length > 1 || p.n > 1 ? ` · <small>${p.n > 1 ? `${p.n} partes · ` : ''}${dinheiro(p.valor)}</small>` : ''}</div>`).join('')}
            ${x.conferir ? `<div class="aviso" style="margin-top:6px;padding:6px 8px"><small><b>Para conferir:</b> ${esc(x.conferir)}</small></div>` : ''}</td>
          <td class="fn-num" style="text-align:right;white-space:nowrap">${dinheiro(x.valor)}</td>
          <td style="white-space:nowrap">${semScript && x.tipo === 'importada' ? '' : `<button class="btn peq" type="button" data-alocar="${esc(x.k)}">Alocar</button>`}${x.conferir ? ` <button class="btn peq pri" type="button" data-certo="${esc(x.k)}">Está certo</button>` : ''}</td></tr>`).join('')
          || '<tr><td colspan="5" class="apagado">Nenhuma nota neste filtro.</td></tr>'}
      </tbody></table></div>
      ${filtradas.length > est.limite ? `<button class="btn peq mt" type="button" id="nf-mais">Mostrar mais (${filtradas.length - est.limite})</button>` : ''}`;
    el.querySelector('#nf-ano').addEventListener('change', (ev) => { est.ano = ev.target.value; guardar(); desenhar(); });
    el.querySelector('#nf-cnpj').addEventListener('change', (ev) => { est.cnpj = ev.target.value; guardar(); desenhar(); });
    const b = el.querySelector('#nf-busca');
    b.addEventListener('input', () => { est.busca = b.value; clearTimeout(b._t); b._t = setTimeout(() => { desenhar(); const n = el.querySelector('#nf-busca'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
    if (el.querySelector('#nf-mais')) el.querySelector('#nf-mais').addEventListener('click', () => { est.limite += 200; desenhar(); });
  };
  el.addEventListener('click', async (ev) => {
    const f = ev.target.closest('[data-f]');
    if (f) { est.filtro = f.dataset.f; est.limite = 100; guardar(); desenhar(); return; }
    const a = ev.target.closest('[data-alocar]');
    if (a) { const x = lista.find((y) => y.k === a.dataset.alocar); if (x) (x.tipo === 'importada' ? janelaAlocar : janelaProgramas)(d, x, { empresas, nomeE, razaoE }, recarregar); return; }
    const c = ev.target.closest('[data-certo]');
    if (c) {
      const x = lista.find((y) => y.k === c.dataset.certo);
      const { error } = await sb.from('nota_alocacoes').update({ conferir: null, observacao: [x.alocacoes[0] && x.alocacoes[0].observacao, `Conferido: ${x.conferir}`].filter(Boolean).join(' ') }).eq('nota_id', x.nota.id);
      if (error) { avisar(explicarErro(error), true); return; }
      x.conferir = null; avisar('Pronto: saiu da lista para conferir.'); desenhar();
    }
  });
  desenhar();
}

// Dividir uma nota importada entre clientes atendidos e programas (grava em nota_alocacoes)
function janelaAlocar(d, x, { empresas, nomeE }, recarregar) {
  const n = x.nota;
  let partes = x.partes.map((p) => ({ ...p }));
  const ordem = [...empresas.values()].filter((e) => e.nome).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const opcoes = (id) => `<option value="">Escolha o cliente…</option>${ordem.map((e) => `<option value="${e.id}"${e.id === id ? ' selected' : ''}>${esc(e.nome)}${e.razao_social ? ` · ${esc(e.razao_social.slice(0, 60))}` : ''}</option>`).join('')}`;
  const j = janela(`Nota ${n.numero} de ${dataBR(n.emissao)}`, `<form class="grade" style="gap:12px" novalidate>
    <p>Quem recebeu a nota: <b>${esc(nomeE(n.empresa_id))}</b> · <b>${dinheiro(n.valor)}</b></p>
    ${n.descricao ? `<p class="peq apagado">${esc(n.descricao)}</p>` : ''}
    ${x.conferir ? `<div class="aviso"><b>Para conferir:</b> ${esc(x.conferir)}</div>` : ''}
    <p class="peq">Em cada parte: o <b>cliente atendido</b> (a cooperativa ou empresa que contratou, mesmo que não tenha pago) e o <b>programa</b>. A soma das partes tem que dar o valor da nota.</p>
    <div id="al-partes"></div>
    <div class="linha" style="gap:6px;flex-wrap:wrap"><button class="btn peq" type="button" id="al-mais">+ Dividir com outro cliente ou programa</button><button class="btn peq" type="button" id="al-iguais">Dividir em partes iguais</button><span class="peq" id="al-soma"></span></div>
    ${listaProgramasHtml(d, 'al-programas')}
    <label class="check"><input type="checkbox" id="al-cancelada"${n.cancelada_em ? ' checked' : ''}><span>Esta nota foi cancelada (fica guardada, mas não conta no faturamento)</span></label>
    <div id="al-motivo-caixa"${n.cancelada_em ? '' : ' hidden'}><input type="text" id="al-motivo" maxlength="200" placeholder="Por quê? Ex.: emitida de novo na nota 152" value="${esc(n.cancelada_motivo || '')}" aria-label="Motivo do cancelamento"></div>
    <div class="linha"><button class="btn pri" type="submit">Salvar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 860 });
  const $ = (s) => j.corpo.querySelector(s);
  const desenharPartes = () => {
    $('#al-partes').innerHTML = `<div class="tabela"><table><thead><tr><th>Cliente atendido *</th><th>Programa *</th><th style="text-align:right">Valor (R$) *</th><th></th></tr></thead><tbody>
      ${partes.map((p, i) => `<tr><td><select data-i="${i}" data-c="empresa_id" id="al-${i}-cliente" aria-label="Cliente atendido">${opcoes(p.empresa_id)}</select></td>
        <td><input type="text" data-i="${i}" data-c="programa" list="al-programas" maxlength="120" value="${esc(p.programa || '')}" aria-label="Programa" style="min-width:200px"></td>
        <td><input type="number" data-i="${i}" data-c="valor" min="0" step="0.01" value="${Number(p.valor || 0).toFixed(2)}" style="max-width:130px;text-align:right" aria-label="Valor"></td>
        <td>${partes.length > 1 ? `<button class="btn peq" type="button" data-tirar="${i}" aria-label="Tirar esta parte">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    somar();
  };
  const somar = () => {
    const c = PR.conferirAlocacao(n.valor, partes);
    $('#al-soma').innerHTML = `Soma: <b>${dinheiro(c.soma)}</b> de ${dinheiro(n.valor)}${Math.abs(c.diferenca) >= 0.01 ? ` · <span style="color:var(--erro)">${c.diferenca > 0 ? 'faltam' : 'sobram'} ${dinheiro(Math.abs(c.diferenca))}</span>` : ' ✓'}`;
  };
  j.corpo.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset.i == null) return; const p = partes[Number(t.dataset.i)]; p[t.dataset.c] = t.dataset.c === 'valor' ? Number(t.value || 0) : t.value; somar(); });
  j.corpo.addEventListener('change', (ev) => { const t = ev.target; if (t.dataset.i != null && t.dataset.c === 'empresa_id') partes[Number(t.dataset.i)].empresa_id = t.value || null; if (t.id === 'al-cancelada') $('#al-motivo-caixa').hidden = !t.checked; });
  j.corpo.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-tirar]');
    if (t) { partes.splice(Number(t.dataset.tirar), 1); desenharPartes(); }
    if (ev.target.id === 'al-mais') { const c = PR.conferirAlocacao(n.valor, partes); partes.push({ empresa_id: null, programa: partes[partes.length - 1].programa || '', valor: Math.max(0, c.diferenca) }); desenharPartes(); }
    if (ev.target.id === 'al-iguais') { partes = PR.repartir(n.valor, partes.map((p) => ({ ...p, valor: 1 }))); desenharPartes(); }
  });
  desenharPartes();
  $('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const cancelada = $('#al-cancelada').checked;
    const lista = partes.map((p) => ({ ...p, programa_nome: PR.normPrograma(p.programa, d.listaProgramas()) }));
    const c = PR.conferirAlocacao(n.valor, lista);
    if (!cancelada) {
      if (c.faltaCliente) { avisar('Escolha o cliente atendido de cada parte.', true); return; }
      if (c.faltaPrograma) { avisar('Escreva o programa de cada parte.', true); return; }
      if (!c.ok) { avisar(`A soma das partes (${dinheiro(c.soma)}) tem que dar o valor da nota (${dinheiro(n.valor)}).`, true); return; }
    }
    try {
      const del = await sb.from('nota_alocacoes').delete().eq('nota_id', n.id);
      if (del.error) throw del.error;
      if (!cancelada || c.ok) {
        const ins = await sb.from('nota_alocacoes').insert(lista.map((p) => ({ nota_id: n.id, empresa_id: p.empresa_id, programa_nome: p.programa_nome, valor: Number(p.valor) || 0, origem: 'manual',
          observacao: p.empresa_id !== n.empresa_id ? `Quem pagou: ${nomeE(n.empresa_id)}.` : null })));
        if (ins.error) throw ins.error;
      }
      const mud = cancelada ? { cancelada_em: n.cancelada_em || new Date().toISOString().slice(0, 10), cancelada_motivo: $('#al-motivo').value.trim() || null } : { cancelada_em: null, cancelada_motivo: null };
      if (cancelada || n.cancelada_em) { const r = await sb.from('notas_fiscais').update(mud).eq('id', n.id); if (r.error) throw r.error; }
      j.fechar(); avisar(cancelada ? `Nota ${n.numero} marcada como cancelada.` : `Nota ${n.numero} alocada.`); recarregar();
    } catch (e) { avisar(explicarErro(e), true); }
  });
}

// Nota marcada no Financeiro: o cliente é o do plano; aqui muda o programa de cada linha
function janelaProgramas(d, x, { nomeE }, recarregar) {
  const j = janela(`Nota ${x.numero} de ${dataBR(x.data)}`, `<form class="grade" style="gap:12px" novalidate>
    <p>Quem recebeu a nota: <b>${esc(x.tomadorNome || nomeE(x.tomador))}</b> · <b>${dinheiro(x.valor)}</b></p>
    <p class="peq apagado">O cliente atendido de cada linha é o do plano (Turmas e mentorias). Aqui você escolhe o programa de cada linha.</p>
    <div class="tabela"><table><thead><tr><th>Cliente atendido</th><th>O que</th><th>Programa *</th><th style="text-align:right">Valor</th></tr></thead><tbody>
      ${x.linhas.map((l, i) => `<tr><td><b>${esc(nomeE(l.empresa_id))}</b></td><td>${esc((d.plano(l.plano_id) || {}).titulo || '')}<br><small>${esc(l.descricao || '')}</small></td>
        <td><input type="text" data-prog="${i}" list="pg-programas" maxlength="120" value="${esc(d.programaDe(l) || '')}" aria-label="Programa" style="min-width:200px"></td><td class="fn-num" style="text-align:right">${dinheiro(l.valor)}</td></tr>`).join('')}
    </tbody></table></div>${listaProgramasHtml(d, 'pg-programas')}
    <div class="linha"><button class="btn pri" type="submit">Salvar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 820 });
  j.corpo.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const progs = x.linhas.map((_, i) => PR.normPrograma(j.corpo.querySelector(`[data-prog="${i}"]`).value, d.listaProgramas()));
    if (progs.some((p) => !p)) { avisar('Escreva o programa de cada linha.', true); return; }
    try {
      for (const [i, l] of x.linhas.entries()) {
        const pl = d.plano(l.plano_id);
        if (pl && !pl.programa_nome) { const r = await sb.from('fin_planos').update({ programa_nome: progs[i] }).eq('id', pl.id); if (r.error) throw r.error; pl.programa_nome = progs[i]; }
        const novo = pl && pl.programa_nome === progs[i] ? null : progs[i];
        if ((l.programa_nome || null) !== novo) { const r = await sb.from('fin_receber').update({ programa_nome: novo }).eq('id', l.id); if (r.error) throw r.error; l.programa_nome = novo; }
      }
      j.fechar(); avisar('Programas salvos.'); recarregar();
    } catch (e) { avisar(explicarErro(e), true); }
  });
}
