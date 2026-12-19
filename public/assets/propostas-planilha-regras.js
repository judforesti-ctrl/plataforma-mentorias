// Propostas antigas da planilha (script 107). Contas puras, usadas pela tela telas/propostas-planilha.js e testadas no Node.
// Cada linha: uma proposta da aba "Pipeline de propostas 2025" com o cliente (empresa_id; vazio = a conferir), a proposta no histórico
// do cliente (interacao_id), se parece repetida de outra linha (repetida_de) e o que aconteceu (resultado).

export const RESULTADOS = {
  fechou: ['Fechou', 'selo ok'],
  nao_fechou: ['Não fechou', 'selo erro'],
  em_conversa: ['Ainda em conversa', 'selo alerta'],
  ja_esta: ['Já estava na plataforma', 'selo neutro'],
  repetida: ['Era a mesma de outra linha', 'selo neutro'],
};

const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// O mesmo texto que a carga gravou no histórico do cliente (tipo 'proposta')
export function textoDaProposta(p) {
  let t = 'Proposta enviada';
  if (p.data_aproximada && p.enviada_em) t += ` (data aproximada: ${MES[Number(p.enviada_em.slice(5, 7)) - 1]} de ${p.enviada_em.slice(0, 4)})`;
  t += `: ${p.servico || 'proposta sem título'}`;
  if (p.publico) t += ` · para ${p.publico}`;
  if (Number(p.valor)) t += ` · ${brl(p.valor).replace(/\u00a0/g, ' ')}`;
  t += '.';
  if (p.contato) t += ` Contato: ${p.contato}.`;
  if (p.status_planilha) t += ` Situação na planilha: ${p.status_planilha}.`;
  return `${t} (planilha de propostas 2025)`;
}

// Tipo de serviço da oportunidade pelo título da proposta
export function servicoDe(titulo) {
  const t = String(titulo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/mentoria individual|coaching/.test(t)) return 'mentoria_individual';
  if (/mentoria/.test(t)) return 'mentoria_grupo';
  if (/palestra|live|summit/.test(t)) return 'palestra';
  if (/workshop/.test(t)) return 'workshop';
  if (/diagnostico/.test(t)) return 'diagnostico';
  return 'treinamento';
}

// Em que pé está cada linha (a tela usa para os filtros e os botões)
export function situacao(p) {
  if (p.resultado) return 'marcada';
  if (!p.empresa_id) return 'conferir';
  if (p.repetida_de) return 'repetida';
  return 'falta';
}

export function resumo(linhas) {
  const r = { total: linhas.length, falta: 0, conferir: 0, repetida: 0, marcada: 0, fechou: 0, fechouValor: 0, naoFechou: 0, emConversa: 0 };
  for (const p of linhas) {
    const s = situacao(p);
    r[s] += 1;
    if (p.resultado === 'fechou') { r.fechou += 1; r.fechouValor += Number(p.valor || 0); }
    if (p.resultado === 'nao_fechou') r.naoFechou += 1;
    if (p.resultado === 'em_conversa') r.emConversa += 1;
  }
  r.semResposta = r.falta + r.conferir + r.repetida;
  r.conversao = r.fechou + r.naoFechou ? Math.round(r.fechou / (r.fechou + r.naoFechou) * 100) : null;
  return r;
}

// Grupos por cliente da planilha, na ordem da primeira proposta (como na planilha)
export function grupos(linhas) {
  const m = new Map();
  for (const p of linhas) {
    const k = p.cliente_texto;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(p);
  }
  return [...m.entries()].map(([cliente, ls]) => ({ cliente, linhas: ls.sort((a, b) => (a.enviada_em || '').localeCompare(b.enviada_em || '') || a.linha - b.linha) }))
    .sort((a, b) => (a.linhas[0].enviada_em || '').localeCompare(b.linhas[0].enviada_em || '') || a.cliente.localeCompare(b.cliente));
}

// Filtros da tela: falta (ainda sem resposta, inclusive a conferir e repetidas), conferir, repetida, marcada, todas.
// manter = ids mexidos agora: continuam na lista "Falta marcar" (com o Desfazer à mão) até sair da tela.
export function filtrar(linhas, filtro = 'falta', busca = '', manter = new Set()) {
  const b = String(busca || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return linhas.filter((p) => {
    const s = situacao(p);
    if (filtro === 'falta' && s === 'marcada' && !manter.has(p.id)) return false;
    if (filtro === 'conferir' && s !== 'conferir') return false;
    if (filtro === 'repetida' && s !== 'repetida') return false;
    if (filtro === 'marcada' && s !== 'marcada') return false;
    if (!b) return true;
    const t = [p.cliente_texto, p.servico, p.publico, p.contato, p.empresa_nome].join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return b.split(/\s+/).every((x) => t.includes(x));
  });
}

// Contato da planilha ("Aline - 46 8421-3836 · Rafaela - 45 9123-4250") → primeiro nome e telefone, para a empresa nova
export function contatoDe(texto) {
  const parte = String(texto || '').split(' · ')[0];
  const fone = (String(texto || '').match(/\(?\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}/) || [''])[0].replace(/\D/g, '');
  const nome = parte.replace(/[-–]?\s*\(?\d[\d\s().-]*$/, '').replace(/\S+@\S+/, '').trim();
  return { nome: nome || null, whatsapp: fone.length >= 10 ? fone : null };
}

// Tipo da empresa nova pelo nome
export const tipoDe = (nome) => (/sicoob|sicredi|cresol|unicred|ailos|coop|cooperativa|credi/i.test(String(nome || '')) ? 'cooperativa' : 'empresa');
