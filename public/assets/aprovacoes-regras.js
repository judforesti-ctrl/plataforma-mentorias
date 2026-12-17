// Regras das aprovações internas (script 97), usadas pela tela (telas/aprovacoes.js) e pelo servidor (netlify/lib/aprovacoes.mjs).
// Decisões da Juliana (17/12/2026): três tipos (para ciência, votação, reunião); UNANIMIDADE de quem foi marcado ("Concordo com
// ressalvas" conta como sim, com o recado); prazo vencido e alguém sem responder = só essa pessoa recebe "travado".
import { somarDias, diaDaSemana, feriadoDe, diaDe, horaDe, isoDe, nomeSemana, ddmm } from './agenda-regras.js';

export const TIPOS_APROVACAO = {
  votacao: { nome: 'Votação', icone: '🗳', frase: 'Cada pessoa marcada responde: concordo, concordo com ressalvas, discordo ou precisa de reunião. Só é aprovado se todas concordarem.' },
  ciencia: { nome: 'Para ciência', icone: '📣', frase: 'Você já decidiu e só quer que as outras pessoas saibam. Ninguém vota: cada uma marca que viu.' },
  reuniao: { nome: 'Reunião', icone: '🤝', frase: 'O assunto é grande e precisa de conversa. Entra na pauta da reunião das sócias.' },
};

export const RESPOSTAS = {
  concordo: { nome: 'Concordo', cls: 'ok', icone: '✓' },
  ressalva: { nome: 'Concordo com ressalvas', cls: 'alerta', icone: '✓' },
  discordo: { nome: 'Discordo', cls: 'erro', icone: '✕' },
  reuniao: { nome: 'Precisa de reunião', cls: 'neutro', icone: '🤝' },
  vi: { nome: 'Vi', cls: 'ok', icone: '👁' },
};

export const SITUACOES = {
  aberta: { nome: 'Esperando respostas', cls: 'alerta' },
  em_reuniao: { nome: 'Vai para a reunião', cls: 'neutro' },
  aprovada: { nome: 'Aprovado', cls: 'ok' },
  nao_aprovada: { nome: 'Não aprovado', cls: 'erro' },
  retirada: { nome: 'Retirado', cls: 'neutro' },
  informada: { nome: 'Para ciência', cls: 'neutro' },
};

// Áreas (as diretorias que estão nascendo em 2027) e as vertentes do planejamento 2027
export const AREAS = ['Marketing, novos negócios e tecnologia', 'Desenvolvimento, mentores e mídias sociais', 'Financeiro, contabilidade e vendas',
  'Operação e bastidores', 'Geral (todas as áreas)'];
export const VERTENTES = ['T&D para empresas', 'Rede de mentores', 'Formação de mentores', 'Plataforma para mentores',
  'Produtos digitais e vendas diretas', 'Mentoria para pessoa física', 'Gestão interna da Mentorei'];

export const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0] || '';

// Quantas responderam o quê. "faltam" = pessoas sem resposta (na votação: sem concordo/ressalva/discordo/reunião).
export function contagem(pessoas = []) {
  const c = { total: pessoas.length, concordo: 0, ressalva: 0, discordo: 0, reuniao: 0, vi: 0, responderam: 0, faltam: [] };
  for (const p of pessoas) {
    if (p.resposta && c[p.resposta] != null) { c[p.resposta] += 1; c.responderam += 1; } else c.faltam.push(p);
  }
  return c;
}

// Frase curta da situação das respostas ("2 de 3 responderam · 1 ressalva").
export function resumoVotos(a, pessoas = []) {
  const c = contagem(pessoas);
  if (!c.total) return 'Ninguém marcado';
  if (a.tipo === 'ciencia') return `${c.vi} de ${c.total} ${c.total === 1 ? 'viu' : 'viram'}`;
  const partes = [`${c.responderam} de ${c.total} ${c.responderam === 1 ? 'respondeu' : 'responderam'}`];
  if (c.ressalva) partes.push(`${c.ressalva} ${c.ressalva === 1 ? 'ressalva' : 'ressalvas'}`);
  if (c.discordo) partes.push(`${c.discordo} ${c.discordo === 1 ? 'discorda' : 'discordam'}`);
  return partes.join(' · ');
}

// Como o resultado aparece nas mensagens ("aprovado por todas as pessoas (3 de 3), com 1 ressalva").
export function textoResultado(a, pessoas = []) {
  const c = contagem(pessoas);
  const ress = c.ressalva ? `, com ${c.ressalva} ${c.ressalva === 1 ? 'ressalva' : 'ressalvas'}` : '';
  const quemContra = pessoas.filter((p) => p.resposta === 'discordo').map((p) => primeiroNome(p.nome));
  if (a.situacao === 'aprovada') return a.decidido_por ? `aprovado na reunião (registrado por ${primeiroNome(a.decidido_por_nome)})` : `aprovado por todas as pessoas (${c.total} de ${c.total})${ress}`;
  if (a.situacao === 'nao_aprovada') {
    if (a.decidido_por) return `não aprovado na reunião (registrado por ${primeiroNome(a.decidido_por_nome)})`;
    return `não aprovado: ${juntar(quemContra)} ${quemContra.length > 1 ? 'discordaram' : 'discordou'}`;
  }
  if (a.situacao === 'retirada') return `retirado por ${primeiroNome(a.decidido_por_nome) || 'quem pediu'}`;
  if (a.situacao === 'em_reuniao') return `${primeiroNome(a.reuniao_pedida_por_nome) || 'alguém'} pediu reunião: o assunto vai para a pauta da reunião das sócias`;
  return SITUACOES[a.situacao] ? SITUACOES[a.situacao].nome.toLowerCase() : '';
}
export const juntar = (l) => (l.length <= 1 ? (l[0] || '') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);

// ---------- prazo ----------
const diaUtil = (dia) => { const w = diaDaSemana(dia); return w !== 0 && w !== 6 && !feriadoDe(dia); };
export function somarDiasUteis(dia, n) {
  let d = dia, falta = n;
  while (falta > 0) { d = somarDias(d, 1); if (diaUtil(d)) falta -= 1; }
  return d;
}
// Prazo padrão de uma votação: 2 dias úteis depois de hoje, às 18h de Brasília.
export const prazoPadrao = (agora = new Date()) => isoDe(somarDiasUteis(diaDe(agora.toISOString()), 2), '18:00');
// "sexta, 19/12 às 18h"
export function textoPrazo(iso) {
  if (!iso) return 'sem prazo';
  const dia = diaDe(iso), h = horaDe(iso);
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  return `${nomeSemana(dia, true)}, ${ddmm(dia)} às ${hh}h${mm ? String(mm).padStart(2, '0') : ''}`;
}
export const prazoVencido = (a, agora = new Date()) => !!a.prazo && Date.parse(a.prazo) <= agora.getTime();

// Avisos automáticos (lembrete e travado) só saem das 8h às 20h de Brasília.
export const dentroDoHorario = (agora = new Date()) => { const h = horaDe(agora.toISOString()); return h >= 8 && h < 20; };

const HORA = 3600000;
// Pode responder agora? (o que o banco também confere em responder_aprovacao)
export function podeResponder(a) {
  if (a.tipo === 'ciencia') return a.situacao === 'informada';
  return a.tipo === 'votacao' && !a.decidido_por && (a.situacao === 'aberta' || a.situacao === 'nao_aprovada');
}
// Lembrete: falta 1 dia ou menos para o prazo, a pessoa não respondeu e não foi avisada nas últimas 12 horas.
export function precisaLembrete(a, p, agora = new Date()) {
  if (a.tipo !== 'votacao' || a.situacao !== 'aberta' || !a.prazo || p.resposta || p.lembrete_em) return false;
  const t = agora.getTime(), prazo = Date.parse(a.prazo);
  if (t >= prazo || t < prazo - 24 * HORA) return false;
  return !(p.avisado_em && Date.parse(p.avisado_em) > t - 12 * HORA);
}
// Travado: o prazo passou e a pessoa ainda não respondeu (uma vez; quem pediu pode cobrar de novo pelo botão).
export function precisaTravado(a, p, agora = new Date()) {
  return a.tipo === 'votacao' && a.situacao === 'aberta' && !!a.prazo && !p.resposta && !p.travado_em && Date.parse(a.prazo) <= agora.getTime();
}
// Cobrança à mão: no máximo uma a cada 12 horas por pessoa.
export const podeCobrar = (p, agora = new Date()) => !p.resposta && !(p.cobrado_em && Date.parse(p.cobrado_em) > agora.getTime() - 12 * HORA);
