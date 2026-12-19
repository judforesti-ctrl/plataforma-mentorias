// Propostas de 2025 da planilha (script 107; pedido da Juliana, 19/12/2026: "traga as propostas todas; as de clientes que já estão
// na plataforma, coloque nos históricos; as que não estão, crie um cadastro e gere uma lista para a gente flegar fechou, não fechou
// e o motivo, assim vamos poder gerar um relatório de conversão bem melhor").
// Comercial › Vendas › Relatórios › "Propostas de 2025" (#/vendas/relatorios/propostas-2025). Só a administração.
// Fechou / Não fechou / Ainda em conversa criam a oportunidade (com a data de 2025) e ligam a ela a proposta do histórico: assim ela
// entra no relatório de conversão. "Já estava na plataforma" liga à oportunidade que já existe. Tudo tem "Desfazer".
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela, faltaScript } from './agenda-dados.js';
import { dinheiro, MOTIVOS, NOME_ETAPA, camposMotivo, lerMotivo, ligarMotivo, gravarOportunidade } from './vendas.js';
import * as P from '../propostas-planilha-regras.js';

const ORIGEM = 'Planilha de propostas 2025';
const est = { filtro: 'falta', busca: '' };
const MEXIDAS = new Set();   // marcadas agora: continuam à vista em "Falta marcar" para dar para desfazer

async function lerLinhas() {
  const r = await sb.from('propostas_planilha').select('*').eq('origem', 'Pipeline de propostas 2025').order('linha');
  return r;
}

// Aviso no alto do relatório de conversão: quantas propostas antigas ainda esperam a resposta
export async function avisoPendentes(el) {
  const r = await sb.from('propostas_planilha').select('id, resultado, empresa_id, repetida_de');
  if (r.error || !(r.data || []).length) return;
  const n = (r.data || []).filter((p) => !p.resultado).length;
  if (!n) return;
  el.innerHTML = `<div class="aviso mt" style="margin-bottom:14px">📄 <b>${n} propostas de 2025</b> da planilha ainda esperam o que aconteceu (fechou, não fechou e o motivo). Cada uma marcada entra nesta conversão. <a class="btn peq" href="#/vendas/relatorios/propostas-2025">Marcar agora</a></div>`;
}

export async function secaoPropostasPlanilha(ctx, el, d) {
  el.innerHTML = '<p class="apagado">Carregando as propostas…</p>';
  const r = await lerLinhas();
  if (r.error) {
    el.innerHTML = faltaScript(r.error) ? '<div class="aviso">Falta rodar o script <b>107-propostas-da-planilha.sql</b> no Supabase.</div>' : `<div class="aviso erro">${esc(explicarErro(r.error))}</div>`;
    return;
  }
  const linhas = r.data || [];
  if (!linhas.length) { el.innerHTML = '<div class="aviso">As propostas da planilha ainda não foram carregadas.</div>'; return; }
  const empresa = (id) => d.empresas.find((e) => e.id === id) || null;
  for (const p of linhas) p.empresa_nome = (empresa(p.empresa_id) || {}).nome || '';
  const porId = new Map(linhas.map((p) => [p.id, p]));
  const recarregar = () => secaoPropostasPlanilha(ctx, el, d);
  const eu = ctx.perfil && ctx.perfil.id;
  const marcar = (id, corpo) => (MEXIDAS.add(id), sb.from('propostas_planilha').update({ ...corpo, revisado_por: eu, revisado_em: new Date().toISOString() }).eq('id', id));

  const desenhar = () => {
    const rs = P.resumo(linhas);
    const lista = P.filtrar(linhas, est.filtro, est.busca, MEXIDAS);
    const gs = P.grupos(lista);
    const chips = [['falta', `Falta marcar (${rs.semResposta})`], ['conferir', `Cliente a conferir (${rs.conferir})`], ['repetida', `Parecem repetidas (${rs.repetida})`], ['marcada', `Já marcadas (${rs.marcada})`], ['todas', `Todas (${rs.total})`]];
    el.innerHTML = `
      <div class="cartao">
        <h3>Propostas de 2025 da planilha</h3>
        <p class="apagado">As ${rs.total} propostas da aba "Pipeline de propostas 2025" já estão no histórico de cada cliente. Marque aqui o que aconteceu com cada uma: <b>Fechou</b>, <b>Não fechou</b> (com o motivo) ou <b>Ainda em conversa</b>. Cada resposta vira uma venda com a data de 2025 e entra no <a href="#/vendas/relatorios/conversao">relatório de conversão</a>. Errou? Tem "Desfazer".</p>
        <div class="grade g4 mt">
          <div class="cartao numero"><b>${rs.semResposta}</b><span>esperando a resposta</span></div>
          <div class="cartao numero"><b>${rs.fechou}</b><span>fecharam${rs.fechouValor ? ` · ${dinheiro(rs.fechouValor)}` : ''}</span></div>
          <div class="cartao numero"><b>${rs.naoFechou}</b><span>não fecharam${rs.emConversa ? ` · ${rs.emConversa} ainda em conversa` : ''}</span></div>
          <div class="cartao numero"><b>${rs.conversao == null ? '—' : `${rs.conversao}%`}</b><span>de conversão das que já têm resposta</span></div>
        </div>
        <div class="linha mt" style="gap:8px;flex-wrap:wrap">
          <div class="chips">${chips.map(([k, n]) => `<button type="button" class="btn peq${k === est.filtro ? ' escuro' : ''}" data-filtro="${k}">${n}</button>`).join('')}</div>
          <input type="search" id="pp-busca" placeholder="Procurar cliente, proposta ou contato" value="${esc(est.busca)}" style="max-width:280px">
        </div>
      </div>
      ${gs.length ? gs.map(desenharGrupo).join('') : '<p class="apagado mt">Nada com esse filtro.</p>'}`;
    el.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => { est.filtro = b.dataset.filtro; desenhar(); }));
    const busca = el.querySelector('#pp-busca');
    busca.addEventListener('input', () => { est.busca = busca.value; clearTimeout(busca._t); busca._t = setTimeout(() => { desenhar(); const b2 = el.querySelector('#pp-busca'); b2.focus(); b2.setSelectionRange(b2.value.length, b2.value.length); }, 300); });
    el.querySelectorAll('[data-confirmar]').forEach((b) => b.addEventListener('click', () => confirmarCliente(b.dataset.confirmar)));
    el.querySelectorAll('[data-trocar]').forEach((b) => b.addEventListener('click', () => { const box = el.querySelector(`[data-troca="${CSS.escape(b.dataset.trocar)}"]`); if (box) box.hidden = !box.hidden; }));
    el.querySelectorAll('[data-res]').forEach((b) => b.addEventListener('click', () => janelaResultado(porId.get(b.dataset.id), b.dataset.res)));
    el.querySelectorAll('[data-desfazer]').forEach((b) => b.addEventListener('click', () => desfazer(porId.get(b.dataset.desfazer))));
    el.querySelectorAll('[data-mesma]').forEach((b) => b.addEventListener('click', () => mesma(porId.get(b.dataset.mesma))));
    el.querySelectorAll('[data-outra]').forEach((b) => b.addEventListener('click', () => outra(porId.get(b.dataset.outra))));
  };

  function opcoesEmpresas(selecionada) {
    const ordenadas = [...d.empresas].sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    return `<option value="">Escolha o cliente…</option>${ordenadas.map((e) => `<option value="${e.id}"${e.id === selecionada ? ' selected' : ''}>${esc(e.nome)}${e.cidade ? ` (${esc(e.cidade)}${e.uf ? `/${esc(e.uf)}` : ''})` : ''}</option>`).join('')}`;
  }

  function desenharGrupo(g) {
    const ls = g.linhas;
    const empId = ls.find((p) => p.empresa_id)?.empresa_id || null;
    const sem = ls.filter((p) => !p.empresa_id);
    const chave = esc(g.cliente);
    const sugestao = (sem[0] || {}).sugestao_id || '';
    const motivo = (sem[0] || ls[0]).sugestao_motivo;
    const escolha = (sel) => `<div class="linha mt" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
        <div class="campo" style="flex:1;min-width:260px;margin:0"><label for="pp-${sel}-empresa" class="peq">É de qual cliente?</label>
          <select id="pp-${sel}-empresa" data-sel="${chave}"><option value="__novo">＋ Cadastrar como empresa nova: ${chave}</option>${opcoesEmpresas(sel === 'conf' ? sugestao : empId)}</select></div>
        <button class="btn pri" type="button" data-confirmar="${chave}">${sel === 'conf' ? 'Confirmar o cliente' : 'Trocar o cliente'}</button></div>`;
    const cab = sem.length
      ? `<div class="aviso" style="margin:8px 0">${motivo ? esc(motivo) : 'Confirme de qual cliente é esta proposta.'}${sugestao ? ` <b>Palpite: ${esc((empresa(sugestao) || {}).nome || '')}</b>.` : ''}</div>${escolha('conf')}`
      : `<p class="peq">No cadastro: <a href="#/vendas/empresa/${empId}"><b>${esc((empresa(empId) || {}).nome || '—')}</b></a>${ls[0].sugestao_motivo ? ` <span class="apagado">(${esc(ls[0].sugestao_motivo)})</span>` : ''} · <button class="btn peq" type="button" data-trocar="${chave}">Não é este cliente</button></p>
         <div data-troca="${chave}" hidden>${escolha('troca')}</div>`;
    return `<div class="cartao mt">
      <h3 style="margin-bottom:4px">${chave}</h3>${cab}
      <div class="tabela mt"><table><thead><tr><th>Enviada</th><th>Proposta</th><th style="text-align:right">Valor</th><th>O que aconteceu?</th></tr></thead><tbody>
        ${ls.map(linhaProposta).join('')}
      </tbody></table></div></div>`;
  }

  function linhaProposta(p) {
    const s = P.situacao(p);
    let acao;
    if (s === 'marcada') {
      const [n, cls] = P.RESULTADOS[p.resultado];
      const extra = p.resultado === 'nao_fechou' ? ` · ${esc(MOTIVOS[p.motivo_perda] || p.motivo_perda || '')}${p.motivo_texto ? `: ${esc(p.motivo_texto)}` : ''}` : '';
      const op = p.oportunidade_id ? ` · <a href="#/vendas/oportunidade/${p.oportunidade_id}">ver a venda</a>` : '';
      acao = `<span class="${cls}">${n}</span>${p.decidido_em ? ` <span class="peq apagado">em ${dataBR(p.decidido_em)}</span>` : ''}<span class="peq">${extra}${op}</span> <button class="btn peq" type="button" data-desfazer="${p.id}">Desfazer</button>`;
    } else if (s === 'conferir') {
      acao = '<span class="peq apagado">Confirme o cliente acima primeiro.</span>';
    } else if (s === 'repetida') {
      const o = porId.get(p.repetida_de) || {};
      acao = `<span class="peq">Parece o mesmo arquivo da proposta de <b>${dataBR(o.enviada_em)}</b> (${esc((o.servico || '').slice(0, 70))}).</span><br>
        <button class="btn peq" type="button" data-mesma="${p.id}">É a mesma: tirar da lista</button> <button class="btn peq" type="button" data-outra="${p.id}">É outra proposta</button>`;
    } else {
      acao = `<div class="linha" style="gap:4px;flex-wrap:wrap">
        <button class="btn peq" type="button" data-res="fechou" data-id="${p.id}">✓ Fechou</button>
        <button class="btn peq" type="button" data-res="nao_fechou" data-id="${p.id}">✕ Não fechou</button>
        <button class="btn peq" type="button" data-res="em_conversa" data-id="${p.id}">… Ainda em conversa</button>
        <button class="btn peq" type="button" data-res="ja_esta" data-id="${p.id}">Já está na plataforma</button></div>`;
    }
    return `<tr>
      <td>${dataBR(p.enviada_em)}${p.data_aproximada ? '<br><small class="apagado">data aproximada</small>' : ''}</td>
      <td><b>${esc(p.servico || 'Proposta sem título')}</b>${p.publico ? `<br><small>para ${esc(p.publico)}</small>` : ''}${p.status_planilha ? `<br><small class="apagado">Na planilha: ${esc(p.status_planilha)}</small>` : ''}</td>
      <td class="fn-num" style="text-align:right">${Number(p.valor) ? dinheiro(p.valor) : '—'}</td>
      <td>${acao}</td></tr>`;
  }

  // ---------- cliente ----------
  async function criarEmpresa(nomeBase, contato) {
    let nome = nomeBase;
    if (d.empresas.some((e) => String(e.nome).toLowerCase() === nome.toLowerCase())) nome = `${nome} (propostas 2025)`;
    const r = await sb.from('empresas').insert({ nome, tipo: P.tipoDe(nome), origem: ORIGEM, observacoes: `Cadastro criado a partir da planilha de propostas de 2025 (${dataBR(hojeISO())}). Completar CNPJ e dados.` }).select('*').single();
    if (r.error) throw r.error;
    d.empresas.push(r.data);
    const c = P.contatoDe(contato);
    if (c.nome || c.whatsapp) await sb.from('contatos').insert({ empresa_id: r.data.id, nome: c.nome || `Contato de ${nome}`, whatsapp: c.whatsapp, observacoes: 'Da planilha de propostas de 2025. Confirmar cargo.' });
    return r.data.id;
  }

  async function confirmarCliente(cliente) {
    const sel = el.querySelector(`[data-sel="${CSS.escape(cliente)}"]`);
    if (!sel || !sel.value) { avisar('Escolha o cliente na lista (ou "Cadastrar como empresa nova").', true); return; }
    const ls = linhas.filter((p) => p.cliente_texto === cliente);
    try {
      const empId = sel.value === '__novo' ? await criarEmpresa(cliente, ls[0].contato) : sel.value;
      for (const p of ls) {
        if (p.empresa_id === empId) continue;
        const corpo = { empresa_id: empId };
        if (p.interacao_id) {
          const r1 = await sb.from('interacoes').update({ empresa_id: empId }).eq('id', p.interacao_id);
          if (r1.error) throw r1.error;
        } else if (!p.repetida_de && p.resultado !== 'repetida') {
          const r2 = await sb.from('interacoes').insert({ empresa_id: empId, tipo: 'proposta', texto: P.textoDaProposta(p), quando: `${p.enviada_em}T00:00:00Z` }).select('id').single();
          if (r2.error) throw r2.error;
          corpo.interacao_id = r2.data.id;
        }
        if (p.oportunidade_id && p.criou_oportunidade) {
          const r3 = await sb.from('oportunidades').update({ empresa_id: empId }).eq('id', p.oportunidade_id);
          if (r3.error) throw r3.error;
        }
        const r4 = await marcar(p.id, corpo);
        if (r4.error) throw r4.error;
      }
      avisar(`Pronto: ${ls.length === 1 ? 'a proposta foi' : `as ${ls.length} propostas foram`} para o histórico de ${(empresa(empId) || {}).nome || 'o cliente'}.`);
      recarregar();
    } catch (e) { avisar(explicarErro(e), true); }
  }

  // ---------- repetidas ----------
  async function mesma(p) {
    const r = await marcar(p.id, { resultado: 'repetida' });
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    recarregar();
  }
  async function outra(p) {
    const corpo = { repetida_de: null };
    if (p.empresa_id && !p.interacao_id) {
      const r = await sb.from('interacoes').insert({ empresa_id: p.empresa_id, tipo: 'proposta', texto: P.textoDaProposta(p), quando: `${p.enviada_em}T00:00:00Z` }).select('id').single();
      if (r.error) { avisar(explicarErro(r.error), true); return; }
      corpo.interacao_id = r.data.id;
    }
    const r = await marcar(p.id, corpo);
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    recarregar();
  }

  // ---------- resultado ----------
  function janelaResultado(p, tipo) {
    const titulos = { fechou: 'Esta proposta fechou', nao_fechou: 'Esta proposta não fechou', em_conversa: 'Ainda em conversa', ja_esta: 'Já está na plataforma' };
    const ops = d.oportunidades.filter((o) => o.empresa_id === p.empresa_id);
    let campos = '';
    if (tipo === 'fechou') campos = `<div class="campo"><label for="pr-quando">Quando fechou? (se não lembrar, deixe a data da proposta)</label><input id="pr-quando" type="date" value="${p.enviada_em}" max="${hojeISO()}"></div>
      <div class="campo"><label for="pr-valor">Valor fechado (R$)</label><input id="pr-valor" inputmode="decimal" value="${Number(p.valor) ? String(p.valor).replace('.', ',') : ''}"></div>`;
    if (tipo === 'nao_fechou') campos = `${camposMotivo('pr')}<div class="campo"><label for="pr-quando">Quando ficou sabendo? (se não lembrar, deixe a data da proposta)</label><input id="pr-quando" type="date" value="${p.enviada_em}" max="${hojeISO()}"></div>`;
    if (tipo === 'em_conversa') campos = '<p class="apagado">A proposta volta para o Pipeline, na etapa "Proposta enviada", e aparece no Meu dia em "Sem próximo passo marcado" para alguém combinar o próximo contato.</p>';
    if (tipo === 'ja_esta') campos = ops.length
      ? `<div class="campo"><label for="pr-op">Qual venda é esta?</label><select id="pr-op"><option value="">Escolha…</option>${ops.map((o) => `<option value="${o.id}">${esc(o.titulo || 'Sem título')} · ${esc(NOME_ETAPA[o.etapa] || o.etapa)} · criada em ${dataBR(o.criado_em)}${o.valor ? ` · ${dinheiro(o.valor)}` : ''}</option>`).join('')}</select></div>`
      : '<div class="aviso">Este cliente ainda não tem nenhuma venda na plataforma. Use Fechou, Não fechou ou Ainda em conversa.</div>';
    const j = janela(titulos[tipo], `<form novalidate>
      <p><b>${esc(p.servico || 'Proposta')}</b> · ${esc(p.empresa_nome || p.cliente_texto)} · enviada em ${dataBR(p.enviada_em)}${Number(p.valor) ? ` · ${dinheiro(p.valor)}` : ''}</p>
      ${campos}
      <div class="linha mt"><button class="btn pri" type="submit"${tipo === 'ja_esta' && !ops.length ? ' disabled' : ''}>Salvar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 560 });
    const f = j.corpo.querySelector('form');
    if (tipo === 'nao_fechou') ligarMotivo(f, 'pr');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const botao = f.querySelector('[type=submit]');
      try {
        botao.disabled = true;
        await salvarResultado(p, tipo, f);
        j.fechar();
        avisar(tipo === 'em_conversa' ? 'Pronto: a proposta voltou para o Pipeline.' : 'Pronto: anotado.');
        recarregar();
      } catch (e) { botao.disabled = false; avisar(e.message && !e.code ? e.message : explicarErro(e), true); }
    });
  }

  async function salvarResultado(p, tipo, f) {
    const quando = (f.querySelector('#pr-quando') || {}).value || p.enviada_em;
    if (tipo === 'ja_esta') {
      const opId = f.querySelector('#pr-op').value;
      if (!opId) throw new Error('Escolha a venda.');
      if (p.interacao_id) { const r = await sb.from('interacoes').update({ oportunidade_id: opId }).eq('id', p.interacao_id); if (r.error) throw r.error; }
      const r = await marcar(p.id, { resultado: 'ja_esta', oportunidade_id: opId, criou_oportunidade: false, decidido_em: null });
      if (r.error) throw r.error;
      return;
    }
    const corpo = {
      empresa_id: p.empresa_id, titulo: p.servico || 'Proposta de 2025', servico: P.servicoDe(p.servico), valor: Number(p.valor) || null,
      origem: ORIGEM, criado_em: `${p.enviada_em}T15:00:00Z`, criado_por: eu,
      observacoes: `Proposta da planilha de propostas 2025 (linha ${p.linha}).${p.contato ? ` Contato: ${p.contato}.` : ''}`,
    };
    const extra = {};
    if (tipo === 'fechou') {
      const v = String(f.querySelector('#pr-valor').value || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
      Object.assign(corpo, { etapa: 'fechado', fechado_em: `${quando}T15:00:00Z`, valor: v ? Number(v) : corpo.valor });
    } else if (tipo === 'nao_fechou') {
      const m = lerMotivo(f, 'pr');
      Object.assign(corpo, { etapa: 'perdido', perdido_em: `${quando}T15:00:00Z`, ...m });
      Object.assign(extra, { motivo_perda: m.motivo_perda, motivo_texto: m.motivo_perda_texto });
    } else {
      Object.assign(corpo, { etapa: 'proposta' });
    }
    const r = await gravarOportunidade(null, corpo);
    if (r.error) throw r.error;
    const opId = r.data.id;
    if (p.interacao_id) { const r2 = await sb.from('interacoes').update({ oportunidade_id: opId }).eq('id', p.interacao_id); if (r2.error) throw r2.error; }
    const r3 = await marcar(p.id, { resultado: tipo, oportunidade_id: opId, criou_oportunidade: true, decidido_em: tipo === 'em_conversa' ? null : quando, ...extra });
    if (r3.error) throw r3.error;
    d.oportunidades.push({ id: opId, ...corpo });
  }

  async function desfazer(p) {
    if (p.criou_oportunidade && p.oportunidade_id && !confirm('Desfazer apaga a venda que foi criada por esta resposta (o histórico do cliente continua com a proposta). Continuar?')) return;
    try {
      if (p.criou_oportunidade && p.oportunidade_id) {
        // apagar a venda apaga junto o que estiver ligado a ela: se alguém já registrou conversa, proposta ou plano nela, não apaga
        const [outras, props, planos] = await Promise.all([
          sb.from('interacoes').select('id').eq('oportunidade_id', p.oportunidade_id).not('tipo', 'in', '(etapa,sistema)').neq('id', p.interacao_id || '00000000-0000-0000-0000-000000000000'),
          sb.from('propostas').select('id').eq('oportunidade_id', p.oportunidade_id),
          sb.from('fin_planos').select('id').eq('oportunidade_id', p.oportunidade_id),
        ]);
        if ((outras.data || []).length || (props.data || []).length || (planos.data || []).length) {
          avisar('Esta venda já tem conversas, propostas ou plano de faturamento registrados depois. Para mudar, abra a venda e troque a etapa por lá.', true);
          return;
        }
      }
      if (p.interacao_id && p.oportunidade_id) { const r = await sb.from('interacoes').update({ oportunidade_id: null }).eq('id', p.interacao_id); if (r.error) throw r.error; }
      if (p.criou_oportunidade && p.oportunidade_id) {
        // apaga só o que esta tela criou: as anotações automáticas da venda (etapa) vão junto
        await sb.from('interacoes').delete().eq('oportunidade_id', p.oportunidade_id).in('tipo', ['etapa', 'sistema']);
        const r = await sb.from('oportunidades').delete().eq('id', p.oportunidade_id);
        if (r.error) throw r.error;
        d.oportunidades = d.oportunidades.filter((o) => o.id !== p.oportunidade_id);
      }
      const r = await marcar(p.id, { resultado: null, oportunidade_id: null, criou_oportunidade: false, decidido_em: null, motivo_perda: null, motivo_texto: null });
      if (r.error) throw r.error;
      recarregar();
    } catch (e) { avisar(explicarErro(e), true); }
  }

  desenhar();
}
