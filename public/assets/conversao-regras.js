// Contas do relatório de conversão de vendas (Vendas › Relatórios › Conversão de vendas, 27/11/2026). Funções puras, testáveis no Node.
//
// Até onde cada oportunidade chegou no funil ("alcance"): o maior entre a etapa atual, as etapas que aparecem no histórico
// ("A → B"), os registros de ligação/e-mail/WhatsApp (conversa), reunião, apresentação e proposta, e as propostas enviadas.
// Quem foi perdido em "A prospectar" sem nenhuma conversa (tirado da lista) não entra na conversão, só nos motivos.
//
// Período: as fechadas e perdidas contam pela data em que fecharam ou foram perdidas; as abertas, pela data em que começaram.

export const ESTAGIOS = [['conversa', 'Conversa começou'], ['reuniao', 'Reunião marcada'], ['apresentacao', 'Apresentação feita'], ['proposta', 'Proposta enviada'], ['negociacao', 'Negociação'], ['fechado', 'Fechou']];
const NIVEL = { prospectar: -1, novo: 0, contato: 0, reuniao: 1, apresentacao: 2, proposta: 3, negociacao: 4, fechado: 5 };
const NOMES = { 'A prospectar': 'prospectar', 'Contato novo': 'novo', 'Primeiro contato feito': 'contato', 'Primeiro contato': 'contato', 'Reunião marcada': 'reuniao',
  'Apresentação feita': 'apresentacao', 'Proposta enviada': 'proposta', 'Negociação': 'negociacao', 'Fechado': 'fechado' };
const POR_TIPO = { ligacao: 0, email: 0, whatsapp: 0, mensagem: 0, reuniao: 1, apresentacao: 2, proposta: 3 };

export const diaDe = (iso) => (iso ? String(iso).slice(0, 10) : null);
const dentro = (dia, de, ate) => !!dia && (!de || dia >= de) && (!ate || dia <= ate);

// Etapas citadas num registro de mudança de etapa ("Proposta enviada → Perdido · Preço"): as duas pontas.
export function etapasDoTexto(texto) {
  const t = String(texto || '').split(' · ')[0];
  return t.split('→').map((x) => NOMES[x.trim()]).filter(Boolean);
}

export function alcanceDe(o, interacoes = [], propostas = []) {
  let n = o.etapa === 'perdido' ? -1 : (NIVEL[o.etapa] ?? -1);
  for (const i of interacoes) {
    if (i.tipo === 'etapa') for (const e of etapasDoTexto(i.texto)) n = Math.max(n, NIVEL[e] ?? -1);
    else if (i.tipo in POR_TIPO) n = Math.max(n, POR_TIPO[i.tipo]);
  }
  if (propostas.some((p) => p.enviada_em || p.status === 'enviada')) n = Math.max(n, 3);
  return n;
}

// Primeira proposta enviada (data), pelas propostas ou pelo registro "proposta" no histórico.
export function primeiraProposta(interacoes = [], propostas = []) {
  const ds = [...propostas.filter((p) => p.enviada_em || p.status === 'enviada').map((p) => diaDe(p.enviada_em || p.criado_em)),
    ...interacoes.filter((i) => i.tipo === 'proposta').map((i) => diaDe(i.quando))].filter(Boolean).sort();
  return ds[0] || null;
}

const taxa = (a, b) => (b ? a / b : null);
const soma = (l) => l.reduce((s, o) => s + Number(o.valor || 0), 0);

// ops: oportunidades (com empresa); interacoes e propostas: todas (a função separa por oportunidade).
// filtro: { de, ate (AAAA-MM-DD), responsavel, servico }
export function montarConversao({ ops, interacoes = [], propostas = [], filtro = {}, hoje, chaveOrigem = (o) => o.origem || o.lista || (o.empresa && o.empresa.origem) || 'Sem origem', nomeResp = (id) => id || 'Sem responsável', motivoDe = (o) => o.motivo_perda || null }) {
  const iPor = new Map(), pPor = new Map();
  for (const i of interacoes) { if (!iPor.has(i.oportunidade_id)) iPor.set(i.oportunidade_id, []); iPor.get(i.oportunidade_id).push(i); }
  for (const p of propostas) { if (!pPor.has(p.oportunidade_id)) pPor.set(p.oportunidade_id, []); pPor.get(p.oportunidade_id).push(p); }
  const { de, ate, responsavel, servico } = filtro;
  const todas = ops.filter((o) => (!responsavel || o.responsavel_id === responsavel) && (!servico || o.servico === servico)).map((o) => {
    const is = iPor.get(o.id) || [], ps = pPor.get(o.id) || [];
    const fim = o.etapa === 'fechado' ? diaDe(o.fechado_em) : o.etapa === 'perdido' ? diaDe(o.perdido_em) : null;
    return { o, alcance: alcanceDe(o, is, ps), fim, inicio: diaDe(o.criado_em), proposta: primeiraProposta(is, ps) };
  });
  // do período: decididas no período; abertas que começaram no período
  const doPeriodo = todas.filter((x) => (x.fim ? dentro(x.fim, de, ate) : dentro(x.inicio, de, ate)));
  const conversaram = doPeriodo.filter((x) => x.alcance >= 0);
  const fechadas = doPeriodo.filter((x) => x.o.etapa === 'fechado');
  const perdidas = doPeriodo.filter((x) => x.o.etapa === 'perdido');
  const perdidasConversa = perdidas.filter((x) => x.alcance >= 0);
  const decididas = [...fechadas, ...perdidasConversa];
  const comProposta = decididas.filter((x) => x.alcance >= 3);
  const fechadasProposta = comProposta.filter((x) => x.o.etapa === 'fechado');
  const propostasNoPeriodo = todas.filter((x) => dentro(x.proposta, de, ate));
  const ciclo = fechadas.filter((x) => x.proposta && x.fim).map((x) => (new Date(`${x.fim}T12:00:00Z`) - new Date(`${x.proposta}T12:00:00Z`)) / 86400000).filter((d) => d >= 0);

  const funil = ESTAGIOS.map(([k, nome], i) => {
    const l = conversaram.filter((x) => x.alcance >= i);
    return { k, nome, qtd: l.length, valor: soma(l.map((x) => x.o)) };
  });
  funil.forEach((f, i) => { f.doAnterior = i ? taxa(f.qtd, funil[i - 1].qtd) : null; f.doTotal = taxa(f.qtd, funil[0].qtd); });

  // em que etapa as perdidas pararam
  const ondePerdemos = new Map();
  for (const x of perdidasConversa) { const nome = ESTAGIOS[Math.min(x.alcance, 4)][1]; ondePerdemos.set(nome, [...(ondePerdemos.get(nome) || []), x.o]); }

  // motivos (todas as perdidas do período, inclusive as tiradas da lista de prospecção)
  const motivos = new Map();
  for (const x of perdidas) { const k = motivoDe(x.o) || ''; motivos.set(k, [...(motivos.get(k) || []), x.o]); }

  const porDimensao = (chave) => {
    const m = new Map();
    for (const x of conversaram) { const k = chave(x.o) || '—'; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return [...m.entries()].map(([k, l]) => {
      const f = l.filter((x) => x.o.etapa === 'fechado'), p = l.filter((x) => x.o.etapa === 'perdido');
      const prop = l.filter((x) => x.alcance >= 3 && (x.o.etapa === 'fechado' || x.o.etapa === 'perdido'));
      return { nome: k, qtd: l.length, propostas: l.filter((x) => x.alcance >= 3).length, fechadas: f.length, valorFechado: soma(f.map((x) => x.o)), perdidas: p.length,
        conversao: taxa(f.length, f.length + p.length), propostaVenda: taxa(prop.filter((x) => x.o.etapa === 'fechado').length, prop.length) };
    }).sort((a, b) => b.valorFechado - a.valorFechado || b.qtd - a.qtd);
  };

  // por mês (12 meses até o mês de hoje): propostas enviadas, fechadas, perdidas (com conversa) e conversão
  const meses = [];
  const [ah, mh] = String(hoje || new Date().toISOString()).slice(0, 7).split('-').map(Number);
  for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(ah, mh - 1 - i, 1)); meses.push(d.toISOString().slice(0, 7)); }
  const base = ops.filter((o) => (!responsavel || o.responsavel_id === responsavel) && (!servico || o.servico === servico));
  const tPorId = new Map(todas.map((x) => [x.o.id, x]));
  const porMes = meses.map((m) => {
    const f = base.filter((o) => o.etapa === 'fechado' && String(o.fechado_em || '').slice(0, 7) === m);
    const p = base.filter((o) => o.etapa === 'perdido' && String(o.perdido_em || '').slice(0, 7) === m && (tPorId.get(o.id) || {}).alcance >= 0);
    const pr = todas.filter((x) => String(x.proposta || '').slice(0, 7) === m);
    return { mes: m, propostas: pr.length, valorPropostas: soma(pr.map((x) => x.o)), fechadas: f.length, valorFechado: soma(f), perdidas: p.length, conversao: taxa(f.length, f.length + p.length) };
  });

  return {
    total: doPeriodo.length, conversaram: conversaram.length, abertas: conversaram.filter((x) => x.o.etapa !== 'fechado' && x.o.etapa !== 'perdido').length,
    fechadas: fechadas.length, valorFechado: soma(fechadas.map((x) => x.o)), perdidas: perdidas.length, perdidasConversa: perdidasConversa.length, valorPerdido: soma(perdidasConversa.map((x) => x.o)),
    tiradasDaLista: perdidas.length - perdidasConversa.length,
    conversao: taxa(fechadas.length, decididas.length), conversaoValor: taxa(soma(fechadas.map((x) => x.o)), soma(decididas.map((x) => x.o))),
    propostaVenda: taxa(fechadasProposta.length, comProposta.length), propostasEnviadas: propostasNoPeriodo.length, valorPropostas: soma(propostasNoPeriodo.map((x) => x.o)),
    cicloMedio: ciclo.length ? Math.round(ciclo.reduce((a, b) => a + b, 0) / ciclo.length) : null,
    ticket: fechadas.length ? soma(fechadas.map((x) => x.o)) / fechadas.length : null,
    funil, ondePerdemos: [...ondePerdemos.entries()].map(([nome, l]) => ({ nome, qtd: l.length, valor: soma(l) })),
    motivos: [...motivos.entries()].map(([k, l]) => ({ k, qtd: l.length, valor: soma(l) })).sort((a, b) => (a.k ? 0 : 1) - (b.k ? 0 : 1) || b.qtd - a.qtd),
    semMotivo: perdidas.filter((x) => !motivoDe(x.o)).map((x) => x.o),
    porServico: porDimensao((o) => o.servico), porOrigem: porDimensao(chaveOrigem), porResponsavel: porDimensao((o) => nomeResp(o.responsavel_id)),
    porMes,
  };
}

// Períodos prontos (datas AAAA-MM-DD, de e até inclusive)
export function periodo(chave, hoje) {
  const h = String(hoje).slice(0, 10), [a, m] = h.split('-').map(Number);
  const ultimo = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
  const mesIni = (ano, mes) => new Date(Date.UTC(ano, mes - 1, 1)).toISOString().slice(0, 10);
  if (chave === 'mes') return { de: mesIni(a, m), ate: h };
  if (chave === 'mes-passado') { const d = new Date(Date.UTC(a, m - 2, 1)); return { de: d.toISOString().slice(0, 10), ate: ultimo(d.getUTCFullYear(), d.getUTCMonth() + 1) }; }
  if (chave === '3m') return { de: mesIni(a, m - 2), ate: h };
  if (chave === '12m') return { de: mesIni(a, m - 11), ate: h };
  if (chave === 'ano-passado') return { de: `${a - 1}-01-01`, ate: `${a - 1}-12-31` };
  if (chave === 'tudo') return { de: null, ate: null };
  return { de: `${a}-01-01`, ate: h };   // este ano
}
