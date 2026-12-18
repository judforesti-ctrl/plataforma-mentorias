// Negócio → Cadastro dos clientes (script 92, pedidos da Viviane pelo WhatsApp, 16/12/2026):
//  "criar um formulário de cadastro do cliente para preenchermos ou para solicitarmos o preenchimento por parte do cliente, a fim
//   de termos base de dados para análises posteriormente" e "listar todos os clientes da base e atualizar os cadastros".
// #/clientes        todos os clientes (quem já comprou: nota fiscal, faturamento, turma, mentoria ou venda fechada), com quanto do
//                   cadastro está completo, o que falta e se o cliente respondeu o link; "Mostrar também quem nunca comprou".
// #/clientes/<id>   o formulário completo (campos em ../cadastro-cliente-regras.js). Salvar grava as colunas da empresa, o resto em
//                   empresa_cadastro.dados, os contatos (RH, financeiro, quem decide) na lista de contatos da empresa e completa o
//                   que falta dos dados da nota (fin_tomadores, só o vazio). "Preencher pelo CNPJ" busca na Receita (BrasilAPI) e
//                   só completa o vazio. O cliente responde pelo link cadastro.html?t=<token> (sem login): a resposta fica guardada
//                   e só entra no cadastro quando a equipe confere e salva.
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { lerTudo, norm, linkWhats, SITUACOES } from './vendas.js';
import { faltaScript } from './agenda-dados.js';
import * as C from '../cadastro-cliente-regras.js';

const CNPJS_MENTOREI = ['30589703000168', '61077391000137'];
const soNumeros = (t) => String(t || '').replace(/\D/g, '');
const est = { texto: '', filtro: '', todos: false, limite: 150 };
const AVISO_92 = '<div class="aviso">Para guardar o cadastro completo e o link do cliente, falta rodar o script <b>92</b> no Supabase. Até lá dá para ver a lista e completar os dados básicos.</div>';

export async function render(ctx, el, params) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso">Só a administração vê o cadastro dos clientes.</div>'; return; }
  if (params[0]) return formulario(ctx, el, params[0]);
  return lista(ctx, el);
}

// ---------- lista ----------
async function lista(ctx, el) {
  el.innerHTML = '<p class="carregando">Carregando os clientes…</p>';
  const [emp, notas, planos, receber, turmas, programas, ops, cads, sit] = await Promise.all([
    lerTudo(() => sb.from('empresas').select('*').order('nome')),
    lerTudo(() => sb.from('empresa_notas').select('empresa_id, qtd_notas, total_notas, ultima_nota_em')),
    sb.from('fin_planos').select('empresa_id'), sb.from('fin_receber').select('empresa_id, valor, situacao'),
    sb.from('turmas').select('empresa_id'), sb.from('programas').select('empresa_id'),
    lerTudo(() => sb.from('oportunidades').select('empresa_id, etapa').eq('etapa', 'fechado')),
    sb.from('empresa_cadastro').select('*'), sb.rpc('situacao_clientes'),
  ]);
  if (emp.error) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(emp.error))}</div>`; return; }
  const falta92 = !!(cads.error && faltaScript(cads.error));
  const cadastro = new Map((cads.data || []).map((c) => [c.empresa_id, c]));
  const nota = new Map((notas.data || []).map((n) => [n.empresa_id, n]));
  const situacao = new Map((sit.error ? [] : sit.data || []).map((x) => [x.empresa_id, x.situacao]));
  const comprou = new Set([...(notas.data || []).filter((n) => n.qtd_notas > 0), ...(planos.data || []), ...(receber.data || []), ...(turmas.data || []), ...(programas.data || []), ...(ops.data || [])]
    .map((x) => x.empresa_id).filter(Boolean));
  const linhas = emp.data.map((e) => {
    const c = cadastro.get(e.id) || null;
    const v = C.valoresAtuais(e, c);
    const comp = C.completude(v);
    const respondeu = c && c.cliente_respondeu_em && !c.conferido_em;
    const alerta = CNPJS_MENTOREI.includes(soNumeros(e.cnpj)) ? 'O CNPJ guardado é o da própria Mentorei: corrija.' : '';
    return { e, c, v, comp, respondeu, alerta, cliente: comprou.has(e.id), sit: e.situacao || situacao.get(e.id) || 'nunca', n: nota.get(e.id) };
  });
  const clientes = linhas.filter((l) => l.cliente);
  const media = clientes.length ? Math.round(clientes.reduce((a, l) => a + l.comp.pct, 0) / clientes.length) : 0;
  const contar = (f) => clientes.filter(f).length;
  const FILTROS = [['', 'Todos'], ['incompletos', 'Incompletos'], ['completos', 'Completos'], ['respondeu', 'Cliente respondeu: conferir'], ['esperando', 'Link enviado, sem resposta'], ['alerta', 'Com alerta']];
  const passa = (l) => ({ incompletos: l.comp.pct < 100, completos: l.comp.pct === 100, respondeu: !!l.respondeu, esperando: !!(l.c && l.c.link_enviado_em && !l.c.cliente_respondeu_em), alerta: !!l.alerta }[est.filtro] ?? true);
  el.innerHTML = `
    <div class="cab"><div><h1>Cadastro dos clientes</h1><p class="sub">Todos os clientes da base, o que falta em cada cadastro e o formulário para a equipe ou o próprio cliente preencher.</p></div>
      <div class="acoes"><button class="btn" type="button" id="cl-excel">Baixar em Excel</button></div></div>
    ${falta92 ? AVISO_92 : ''}
    <div class="grade g4">
      <div class="cartao numero destaque"><b>${clientes.length}</b><span>clientes (já compraram)</span></div>
      <div class="cartao numero"><b>${contar((l) => l.comp.pct === 100)}</b><span>com o cadastro completo</span></div>
      <div class="cartao numero"><b>${media}%</b><span>preenchido, em média</span></div>
      <div class="cartao numero"><b>${contar((l) => l.respondeu)}</b><span>respostas de clientes para conferir</span></div></div>
    <div class="linha ag-filtros mt"><input type="search" id="cl-texto" placeholder="Cliente, CNPJ, cidade…" value="${esc(est.texto)}" style="width:auto;min-width:240px" aria-label="Procurar">
      <label class="check"><input type="checkbox" id="cl-todos"${est.todos ? ' checked' : ''}> Mostrar também quem nunca comprou (${linhas.length - clientes.length})</label></div>
    <div class="chips" id="cl-filtros" style="margin:10px 0">${FILTROS.map(([k, n]) => `<button type="button" class="btn peq${k === est.filtro ? ' escuro' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
    <div class="tabela cartao" style="padding:0"><table id="cl-tab"><thead><tr><th>Cliente</th><th>Situação</th><th>Sistema · segmento</th><th>Cidade</th><th>CNPJ</th><th>Cadastro</th><th>Formulário do cliente</th></tr></thead><tbody></tbody></table></div>
    <div class="linha mt" id="cl-mais"></div>`;
  const desenhar = () => {
    const t = norm(est.texto);
    const filtradas = (est.todos ? linhas : clientes).filter((l) => passa(l) && (!t || norm([l.e.nome, l.e.razao_social, l.e.cnpj, l.e.cidade, l.e.uf, l.e.sistema, l.v.segmento].join(' ')).includes(t)))
      .sort((a, b) => Number(!!b.respondeu) - Number(!!a.respondeu) || Number(b.cliente) - Number(a.cliente) || a.comp.pct - b.comp.pct || a.e.nome.localeCompare(b.e.nome));
    el.querySelector('tbody').innerHTML = filtradas.slice(0, est.limite).map((l) => `<tr class="clicavel" data-ir="#/clientes/${l.e.id}">
      <td><b>${esc(l.e.nome)}</b>${l.e.razao_social ? `<br><small class="apagado">${esc(l.e.razao_social)}</small>` : ''}${l.alerta ? `<br><small style="color:var(--erro)">⚠ ${esc(l.alerta)}</small>` : ''}</td>
      <td>${l.cliente ? (SITUACOES[l.sit] && l.sit !== 'nunca' ? `<span class="${SITUACOES[l.sit][1]}">${SITUACOES[l.sit][0]}</span>` : '<span class="selo neutro">Cliente</span>') : '<span class="selo neutro">Nunca comprou</span>'}</td>
      <td class="peq">${esc([l.v.sistema, l.v.segmento].filter(Boolean).join(' · ') || '—')}</td>
      <td class="peq">${esc([l.v.cidade, l.v.uf].filter(Boolean).join('/') || '—')}</td>
      <td class="peq" style="white-space:nowrap">${esc(l.e.cnpj || '—')}</td>
      <td style="min-width:170px"><div class="cl-barra" title="${l.comp.pct}%"><i style="width:${l.comp.pct}%"></i></div><small class="${l.comp.pct === 100 ? '' : 'apagado'}">${l.comp.pct === 100 ? 'Completo ✓' : `${l.comp.pct}% · falta: ${esc(l.comp.faltam.slice(0, 3).join(', '))}${l.comp.faltam.length > 3 ? '…' : ''}`}</small></td>
      <td class="peq">${l.respondeu ? `<span class="selo alerta">Respondeu em ${dataBR(l.c.cliente_respondeu_em)} · conferir</span>` : l.c && l.c.cliente_respondeu_em ? `Respondeu em ${dataBR(l.c.cliente_respondeu_em)}` : l.c && l.c.link_enviado_em ? `Link enviado em ${dataBR(l.c.link_enviado_em)}` : '—'}</td></tr>`).join('')
      || `<tr><td colspan="7" class="apagado">Nenhum cliente${t ? ' com esse nome' : ''} neste filtro.</td></tr>`;
    el.querySelector('#cl-mais').innerHTML = filtradas.length > est.limite ? `<span class="peq apagado">Mostrando ${est.limite} de ${filtradas.length}.</span><button class="btn peq" type="button" id="cl-mais-btn">Mostrar mais</button>` : `<span class="peq apagado">${filtradas.length} na lista.</span>`;
  };
  el.querySelector('#cl-texto').addEventListener('input', (ev) => { est.texto = ev.target.value; desenhar(); });
  el.querySelector('#cl-todos').addEventListener('change', (ev) => { est.todos = ev.target.checked; desenhar(); });
  el.querySelector('#cl-filtros').addEventListener('click', (ev) => { const b = ev.target.closest('[data-f]'); if (!b) return; est.filtro = b.dataset.f; el.querySelectorAll('#cl-filtros [data-f]').forEach((x) => x.classList.toggle('escuro', x === b)); desenhar(); });
  el.querySelector('#cl-mais').addEventListener('click', (ev) => { if (ev.target.closest('#cl-mais-btn')) { est.limite += 150; desenhar(); } });
  el.querySelector('#cl-tab').addEventListener('click', (ev) => { const tr = ev.target.closest('[data-ir]'); if (tr) location.hash = tr.dataset.ir; });
  el.querySelector('#cl-excel').addEventListener('click', () => baixarExcel(est.todos ? linhas : clientes));
  desenhar();
}

async function baixarExcel(linhas) {
  let XLSX;
  try { XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs'); } catch (e) { avisar(explicarErro(e), true); return; }
  const cab = ['Cliente', 'Situação', '% do cadastro', 'O que falta', ...C.CAMPOS.map((c) => c.rotulo), 'Notas fiscais', 'Total em notas', 'Última nota', 'Cliente respondeu em', 'Alerta'];
  const ws = XLSX.utils.aoa_to_sheet([cab, ...linhas.map((l) => [l.e.nome, l.cliente ? (SITUACOES[l.sit] || SITUACOES.nunca)[0] : 'Nunca comprou', l.comp.pct / 100, l.comp.faltam.join(', '),
    ...C.CAMPOS.map((c) => l.v[c.k] || ''), l.n ? l.n.qtd_notas : 0, l.n ? Number(l.n.total_notas || 0) : 0, l.n ? l.n.ultima_nota_em || '' : '', l.c && l.c.cliente_respondeu_em ? dataBR(l.c.cliente_respondeu_em) : '', l.alerta])]);
  ws['!cols'] = cab.map((t, i) => ({ wch: i === 0 ? 32 : Math.min(30, Math.max(10, t.length)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Clientes');
  XLSX.writeFile(wb, `Cadastro dos clientes Mentorei ${hojeISO()}.xlsx`);
}

// ---------- formulário ----------
async function formulario(ctx, el, id) {
  el.innerHTML = '<p class="carregando">Carregando o cadastro…</p>';
  const [emp, cad, cons] = await Promise.all([
    sb.from('empresas').select('*').eq('id', id).maybeSingle(),
    sb.from('empresa_cadastro').select('*').eq('empresa_id', id).maybeSingle(),
    sb.from('contatos').select('*').eq('empresa_id', id).neq('ativo', false),
  ]);
  if (emp.error || !emp.data) { el.innerHTML = `<div class="aviso erro">${emp.error ? esc(explicarErro(emp.error)) : 'Cliente não encontrado.'}</div>`; return; }
  const e = emp.data;
  const falta92 = !!(cad.error && faltaScript(cad.error));
  const temSegmento = 'segmento' in e;
  let c = cad.data || null;
  const atuais = C.valoresAtuais(e, c);
  // contatos que já existem e ainda não estão no cadastro: o primeiro de cada papel vira sugestão (só se o campo está vazio)
  for (const x of cons.data || []) {
    const cargo = norm(`${x.cargo || ''} ${x.observacoes || ''}`);
    const papel = /financ|contab|fatur|pagar|compras/.test(cargo) ? 'fin' : /rh|recursos humanos|pessoas|t&d|treinamento|desenvolvimento|gente/.test(cargo) ? 'rh' : x.decisor ? 'dec' : null;
    if (papel && !atuais[`${papel}_nome`]) Object.assign(atuais, { [`${papel}_nome`]: x.nome || '', [`${papel}_cargo`]: x.cargo || '', [`${papel}_email`]: x.email || '', [`${papel}_whatsapp`]: x.whatsapp || '' });
  }
  const dif = c && c.cliente_respondeu_em && !c.conferido_em ? C.diferencasDoCliente(atuais, c.cliente_dados) : {};
  const valores = { ...atuais, ...Object.fromEntries(Object.entries(dif).map(([k, x]) => [k, x.cliente])) };
  const comp = C.completude(valores);
  const alerta = CNPJS_MENTOREI.includes(soNumeros(e.cnpj));
  const campo = (f) => {
    const v = valores[f.k] || '';
    const d = dif[f.k];
    const id2 = `cc-${f.k}`;
    const entrada = f.opcoes ? `<select id="${id2}" data-k="${f.k}" data-busca="nao"><option value="">—</option>${f.opcoes.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}${v && !f.opcoes.some(([k]) => k === v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : ''}</select>`
      : f.area ? `<textarea id="${id2}" data-k="${f.k}" rows="3">${esc(v)}</textarea>`
      : `<input type="${f.tipo === 'email' ? 'email' : f.tipo === 'tel' ? 'tel' : f.tipo === 'numero' ? 'number' : 'text'}" id="${id2}" data-k="${f.k}" value="${esc(v)}"${f.tipo === 'numero' ? ' min="0"' : ''}>`;
    return `<div class="campo${d ? ' cc-mudou' : ''}" data-campo="${f.k}" style="${f.largo ? 'grid-column:1/-1' : ''}"><label for="${id2}">${esc(f.rotulo)}${f.essencial ? ' <span class="apagado" title="Entra na conta do cadastro completo">•</span>' : ''}</label>${entrada}
      ${d ? `<small>O cliente mudou${d.antes ? `: antes era "${esc(d.antes)}"` : ' (estava vazio)'} · <button type="button" class="btn-link" data-voltar="${f.k}" data-antes="${esc(d.antes)}">usar o anterior</button></small>` : ''}</div>`;
  };
  el.innerHTML = `
    <div class="cab"><div><a class="peq" href="#/clientes">← Cadastro dos clientes</a><h1>${esc(e.nome)}</h1>
      <p class="sub">Cadastro ${comp.pct}% completo${comp.faltam.length ? ` · falta: ${esc(comp.faltam.join(', '))}` : ' ✓'}</p></div>
      <div class="acoes"><a class="btn" href="#/vendas/empresa/${e.id}">Ficha em Vendas</a></div></div>
    ${falta92 ? AVISO_92 : ''}
    ${alerta ? '<div class="aviso erro"><b>Atenção:</b> o CNPJ guardado neste cliente é o da própria Mentorei. Troque pelo CNPJ do cliente (ou "Preencher pelo CNPJ" depois de corrigir).</div>' : ''}
    ${Object.keys(dif).length ? `<div class="aviso"><b>O cliente respondeu o formulário em ${dataBR(c.cliente_respondeu_em)}.</b> ${Object.keys(dif).length} ${Object.keys(dif).length === 1 ? 'campo mudou e está' : 'campos mudaram e estão'} marcados em amarelo. Confira e clique em <b>Salvar o cadastro</b> para valer.</div>`
      : c && c.cliente_respondeu_em ? `<p class="peq apagado">O cliente respondeu o formulário em ${dataBR(c.cliente_respondeu_em)}${c.conferido_em ? ` · conferido em ${dataBR(c.conferido_em)}` : ''}.</p>` : ''}
    <div class="grade" style="grid-template-columns:minmax(0,2.2fr) minmax(260px,1fr);gap:14px;align-items:start" id="cc-colunas">
      <form id="cc-form" class="grade" style="gap:14px" novalidate>
        ${C.GRUPOS.map((g) => `<div class="cartao"><div class="linha"><h3 style="flex:1">${esc(g.titulo)}</h3>${g.id === 'empresa' ? '<button class="btn peq" type="button" id="cc-cnpj" title="Busca razão social, endereço e telefone na Receita Federal (só completa o que está vazio)">Preencher pelo CNPJ</button>' : g.id === 'endereco' ? '<button class="btn peq" type="button" id="cc-cep">Buscar pelo CEP</button>' : ''}</div>
          <div class="grade g2 mt" style="gap:10px">${g.campos.filter((f) => f.k !== 'segmento' || temSegmento).map(campo).join('')}</div>${g.id === 'contatos' ? '<p class="peq apagado mt">Ao salvar, cada pessoa entra (ou é atualizada) na lista de contatos da empresa em Vendas.</p>' : ''}</div>`).join('')}
        <div class="linha" style="position:sticky;bottom:0;background:var(--bg);padding:10px 0"><button class="btn pri" type="submit" id="cc-salvar">Salvar o cadastro</button><span class="peq apagado" id="cc-estado"></span></div>
      </form>
      <div class="grade" style="gap:14px">
        <div class="cartao destaque"><h3>Pedir ao cliente para preencher</h3>
          <p class="peq">O cliente abre o link no celular ou no computador, sem senha, confere o que já sabemos e completa o resto. A resposta fica guardada aqui para você conferir e salvar.</p>
          ${falta92 ? '<p class="peq">Depende do script 92.</p>' : `<div class="linha mt" style="gap:6px"><button class="btn" type="button" id="cc-copiar">Copiar o link</button><button class="btn" type="button" id="cc-whats">Mandar pelo WhatsApp</button><button class="btn" type="button" id="cc-email">Mandar por e-mail</button></div>
          ${c && c.link_enviado_em ? `<p class="peq mt">Link enviado em ${dataBR(c.link_enviado_em)}${c.cliente_respondeu_em ? ` · respondido em ${dataBR(c.cliente_respondeu_em)}` : ' · ainda sem resposta'}.</p>` : ''}
          <p class="peq mt">Nada sai sozinho: o WhatsApp e o e-mail abrem com a mensagem pronta para você mandar.</p>`}</div>
        <div class="cartao"><h3>O que falta</h3>${comp.faltam.length ? `<ul class="peq" style="margin:8px 0 0 18px">${comp.faltam.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p class="apagado">Nada: cadastro completo. 🎉</p>'}
          <p class="peq apagado mt">Os campos com • entram na conta do cadastro completo. Os dados alimentam os relatórios do Financeiro (sistema, segmento, estado).</p></div>
      </div></div>`;

  const form = el.querySelector('#cc-form');
  const ler = () => Object.fromEntries([...form.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value.trim()]));
  const visiveis = () => { const v = ler(); for (const f of C.CAMPOS) { const box = form.querySelector(`[data-campo="${f.k}"]`); if (box) box.hidden = !C.mostra(f, v); } };
  form.addEventListener('change', visiveis);
  visiveis();
  form.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-voltar]'); if (!b) return;
    const i = form.querySelector(`[data-k="${b.dataset.voltar}"]`); if (i) i.value = b.dataset.antes;
    b.closest('.campo').classList.remove('cc-mudou'); b.closest('small').remove();
  });
  const completar = (achado, fonte) => {
    const preenchidos = [];
    for (const [k, v] of Object.entries(achado)) {
      const i = form.querySelector(`[data-k="${k}"]`);
      if (!i || !v || i.value.trim()) continue;
      if (i.tagName === 'SELECT' && ![...i.options].some((o) => o.value === v)) i.insertAdjacentHTML('beforeend', `<option value="${esc(v)}">${esc(v)}</option>`);
      i.value = v; i.closest('.campo').classList.add('cc-novo'); preenchidos.push(C.nomeCampo(k));
    }
    visiveis();
    avisar(preenchidos.length ? `${fonte}: completei ${preenchidos.length} ${preenchidos.length === 1 ? 'campo' : 'campos'} (${preenchidos.join(', ')}). Confira e salve.` : `${fonte}: nada novo para completar.`);
  };
  el.querySelector('#cc-cnpj').addEventListener('click', async (ev) => {
    const n = soNumeros(form.querySelector('[data-k="cnpj"]').value);
    if (n.length !== 14) { avisar('Coloque o CNPJ (14 números) primeiro.', true); return; }
    if (CNPJS_MENTOREI.includes(n)) { avisar('Esse é o CNPJ da própria Mentorei.', true); return; }
    const b = ev.currentTarget; b.disabled = true;
    try { completar(await buscarCnpj(n), 'Receita Federal'); } catch (e) { avisar(`Não consegui buscar o CNPJ agora (${e.message}).`, true); }
    b.disabled = false;
  });
  el.querySelector('#cc-cep').addEventListener('click', async (ev) => {
    const n = soNumeros(form.querySelector('[data-k="cep"]').value);
    if (n.length !== 8) { avisar('Coloque o CEP (8 números) primeiro.', true); return; }
    const b = ev.currentTarget; b.disabled = true;
    try { completar(await buscarCep(n), 'Correios'); } catch (e) { avisar(`Não consegui buscar o CEP agora (${e.message}).`, true); }
    b.disabled = false;
  });

  // link do cliente: cria a linha do cadastro (com o código secreto) na primeira vez
  const garantirLink = async () => {
    if (!c) {
      const r = await sb.from('empresa_cadastro').upsert({ empresa_id: e.id, link_criado_em: new Date().toISOString() }, { onConflict: 'empresa_id' }).select('*').single();
      if (r.error) throw r.error;
      c = r.data;
    }
    return `${location.origin}/cadastro.html?t=${c.token}`;
  };
  const marcarEnviado = async () => { await sb.from('empresa_cadastro').update({ link_enviado_em: new Date().toISOString() }).eq('empresa_id', e.id); };
  const contatoDoLink = () => { const v = ler(); return { nome: v.rh_nome || v.fin_nome || '', whats: v.rh_whatsapp || v.fin_whatsapp || v.telefone || '', email: v.rh_email || v.fin_email || v.email || '' }; };
  el.querySelector('#cc-copiar')?.addEventListener('click', async () => {
    try { const link = await garantirLink(); try { await navigator.clipboard.writeText(link); avisar('Link copiado. Cole no WhatsApp ou no e-mail do cliente.'); } catch (_) { window.prompt('Copie o link:', link); } await marcarEnviado(); } catch (er) { avisar(explicarErro(er), true); }
  });
  el.querySelector('#cc-whats')?.addEventListener('click', async () => {
    const janelaW = window.open('about:blank', '_blank');
    try {
      const link = await garantirLink(); const ct = contatoDoLink();
      const msg = C.mensagemDoLink({ empresa: e.nome, link, contato: ct.nome });
      const url = ct.whats ? linkWhats(ct.whats, msg) : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      if (janelaW) janelaW.location = url; else window.open(url, '_blank', 'noopener');
      await marcarEnviado();
    } catch (er) { if (janelaW) janelaW.close(); avisar(explicarErro(er), true); }
  });
  el.querySelector('#cc-email')?.addEventListener('click', async () => {
    try {
      const link = await garantirLink(); const ct = contatoDoLink();
      location.href = `mailto:${encodeURIComponent(ct.email)}?subject=${encodeURIComponent(`Cadastro da ${e.nome} na Mentorei`)}&body=${encodeURIComponent(C.mensagemDoLink({ empresa: e.nome, link, contato: ct.nome }))}`;
      await marcarEnviado();
    } catch (er) { avisar(explicarErro(er), true); }
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = ler();
    if (!String(v.nome_fantasia || '').trim()) { avisar('Escreva o nome fantasia: é o nome que aparece nas listas e relatórios.', true); return; }
    if (v.cnpj && ![11, 14].includes(soNumeros(v.cnpj).length)) { avisar('O CNPJ precisa ter 14 números (ou o CPF, 11).', true); return; }
    for (const f of C.CAMPOS.filter((x) => x.tipo === 'email')) if (v[f.k] && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v[f.k])) { avisar(`"${v[f.k]}" não parece um e-mail (${f.rotulo}).`, true); return; }
    const btn = el.querySelector('#cc-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      const { empresa, dados } = C.separar(v);
      if (!temSegmento) delete empresa.segmento;
      if (!empresa.endereco) delete empresa.endereco;
      const u = await sb.from('empresas').update(empresa).eq('id', e.id);
      if (u.error) throw u.error;
      if (!falta92) {
        const agora = new Date().toISOString();
        const r = await sb.from('empresa_cadastro').upsert({ empresa_id: e.id, dados, atualizado_em: agora, atualizado_por: ctx.perfil.id,
          ...(c && c.cliente_respondeu_em && !c.conferido_em ? { conferido_em: agora, conferido_por: ctx.perfil.id } : {}) }, { onConflict: 'empresa_id' });
        if (r.error) throw r.error;
      }
      const extras = await Promise.allSettled([salvarContatos(e.id, v, cons.data || [], ctx), completarTomador(v)]);
      const falhou = extras.filter((x) => x.status === 'rejected');
      avisar(falhou.length ? 'Cadastro salvo (os contatos ou os dados da nota não foram atualizados agora).' : 'Cadastro salvo.');
      ctx.irPara(`#/clientes/${e.id}`);
    } catch (er) { avisar(explicarErro(er), true); btn.disabled = false; btn.textContent = 'Salvar o cadastro'; }
  });
}

// RH, financeiro e quem decide entram na lista de contatos da empresa (mesmo e-mail = atualiza o que estiver vazio)
async function salvarContatos(empresaId, v, existentes, ctx) {
  const PAPEIS = [['rh', 'RH / T&D'], ['fin', 'Financeiro'], ['dec', 'Quem decide']];
  for (const [p, nome] of PAPEIS) {
    const pessoa = { nome: v[`${p}_nome`], cargo: v[`${p}_cargo`], email: (v[`${p}_email`] || '').toLowerCase(), whatsapp: v[`${p}_whatsapp`] };
    if (!pessoa.nome && !pessoa.email) continue;
    const ja = existentes.find((x) => (pessoa.email && String(x.email || '').toLowerCase() === pessoa.email) || (pessoa.nome && norm(x.nome) === norm(pessoa.nome)));
    if (ja) {
      const muda = {};
      for (const k of ['nome', 'cargo', 'email', 'whatsapp']) if (pessoa[k] && !ja[k]) muda[k] = pessoa[k];
      if (p === 'dec' && !ja.decisor) muda.decisor = true;
      if (Object.keys(muda).length) { const r = await sb.from('contatos').update(muda).eq('id', ja.id); if (r.error) throw r.error; }
    } else {
      const r = await sb.from('contatos').insert({ empresa_id: empresaId, nome: pessoa.nome || pessoa.email, cargo: pessoa.cargo || null, email: pessoa.email || null,
        whatsapp: pessoa.whatsapp || null, decisor: p === 'dec', observacoes: `Cadastro do cliente: ${nome}`, criado_por: ctx.perfil.id });
      if (r.error) throw r.error;
    }
  }
}
// dados de quem recebe a nota (fin_tomadores): só completa o que está vazio, nunca troca o que a Cintia já pôs
async function completarTomador(v) {
  const doc = soNumeros(v.cnpj);
  if (doc.length !== 14 || CNPJS_MENTOREI.includes(doc) || (v.quem_paga && v.quem_paga !== 'empresa')) return;
  const novo = { razao_social: v.razao_social, logradouro: v.logradouro, numero: v.numero, complemento: v.complemento, bairro: v.bairro, cidade: v.cidade,
    uf: (v.uf || '').toUpperCase() || null, cep: soNumeros(v.cep) || null, telefone: v.telefone, email: v.email_nota || v.email };
  const ja = await sb.from('fin_tomadores').select('*').eq('documento', doc).maybeSingle();
  if (ja.error) throw ja.error;
  if (!ja.data) { const r = await sb.from('fin_tomadores').insert({ documento: doc, ...Object.fromEntries(Object.entries(novo).filter(([, x]) => x)) }); if (r.error) throw r.error; return; }
  const muda = Object.fromEntries(Object.entries(novo).filter(([k, x]) => x && !ja.data[k]));
  if (Object.keys(muda).length) { const r = await sb.from('fin_tomadores').update(muda).eq('documento', doc); if (r.error) throw r.error; }
}

// Receita Federal pela BrasilAPI (pública, sem chave); se ela não responder (às vezes recusa
// várias consultas seguidas), tenta a consulta aberta do CNPJá.
const nomeDeCidade = (s) => s ? s.toLowerCase().replace(/(^|\s|-)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase()) : '';
const foneBonito = (f) => { f = String(f || '').replace(/\D/g, ''); return f ? f.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : ''; };
const cepBonito = (c) => c ? String(c).replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2') : '';
export async function buscarCnpj(n) {
  let erro;
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${n}`);
    if (r.status === 404) throw new Error('CNPJ não encontrado');
    if (r.ok) {
      const x = await r.json();
      return { razao_social: x.razao_social || '', nome_fantasia: x.nome_fantasia || '', cep: cepBonito(x.cep),
        logradouro: [x.descricao_tipo_de_logradouro, x.logradouro].filter(Boolean).join(' ').trim(), numero: x.numero || '', complemento: x.complemento || '',
        bairro: x.bairro || '', cidade: nomeDeCidade(x.municipio), uf: x.uf || '', telefone: foneBonito(x.ddd_telefone_1), email: (x.email || '').toLowerCase(),
        tipo: /cooperativa/i.test(x.razao_social || '') ? 'cooperativa' : '' };
    }
    erro = new Error(`erro ${r.status}`);
  } catch (e) { if (e.message === 'CNPJ não encontrado') throw e; erro = e; }
  try {
    const r = await fetch(`https://open.cnpja.com/office/${n}`);
    if (r.status === 404) throw new Error('CNPJ não encontrado');
    if (!r.ok) throw new Error(`erro ${r.status}`);
    const x = await r.json(); const a = x.address || {}; const f = (x.phones || [])[0];
    const razao = x.company?.name || '';
    return { razao_social: razao, nome_fantasia: x.alias || '', cep: cepBonito(a.zip), logradouro: a.street || '', numero: a.number || '',
      complemento: a.details || '', bairro: a.district || '', cidade: a.city || '', uf: a.state || '',
      telefone: f ? foneBonito(`${f.area}${f.number}`) : '', email: ((x.emails || [])[0]?.address || '').toLowerCase(),
      tipo: /cooperativa/i.test(razao) ? 'cooperativa' : '' };
  } catch (e) { throw e.message === 'CNPJ não encontrado' ? e : (erro || e); }
}
export async function buscarCep(n) {
  const r = await fetch(`https://brasilapi.com.br/api/cep/v1/${n}`);
  if (!r.ok) throw new Error(r.status === 404 ? 'CEP não encontrado' : `erro ${r.status}`);
  const x = await r.json();
  return { logradouro: x.street || '', bairro: x.neighborhood || '', cidade: x.city || '', uf: x.state || '' };
}
