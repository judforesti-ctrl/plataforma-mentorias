// Dinamiquei grátis (script 109): senha e tokens da conta do educador, sem o login da plataforma.
// Senha com scrypt (do próprio Node, sem dependência); tokens aleatórios guardados só como sha256.
import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

const N = 16384, R = 8, P = 1, TAM = 64;

const scryptP = (senha, sal) => new Promise((ok, erro) =>
  scrypt(String(senha).normalize('NFKC'), sal, TAM, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? erro(e) : ok(k))));

export async function hashSenha(senha) {
  const sal = randomBytes(16);
  const k = await scryptP(senha, sal);
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${k.toString('base64')}`;
}

export async function conferirSenha(senha, guardado) {
  const partes = String(guardado || '').split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') { await scryptP(senha, randomBytes(16)); return false; }
  const sal = Buffer.from(partes[4], 'base64'), alvo = Buffer.from(partes[5], 'base64');
  const k = await scryptP(senha, sal);
  return k.length === alvo.length && timingSafeEqual(k, alvo);
}

// para não dar para descobrir quem tem conta pelo tempo da resposta
export const fingirSenha = (senha) => scryptP(senha || 'x', randomBytes(16)).then(() => false);

export const novoToken = () => randomBytes(32).toString('base64url');
export const hashToken = (t) => createHash('sha256').update(String(t)).digest('hex');

export const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;

// o que a pessoa escolhe no cadastro
export const ATUACOES = {
  professor: 'Professor(a)', consultor: 'Consultor(a)', mentor: 'Mentor(a)', treinador: 'Treinador(a) ou facilitador(a)',
  lider: 'Líder de equipe', rh: 'RH ou T&D', palestrante: 'Palestrante', outro: 'Outro',
};
export const ONDE = { online: 'On-line', presencial: 'Presencial', ambos: 'On-line e presencial' };
export const TURMAS = { ate10: 'Até 10 pessoas', ate30: 'De 10 a 30', ate100: 'De 30 a 100', mais: 'Mais de 100' };

// senha boa o bastante: 8 letras ou mais, e não pode ser só números repetidos nem o próprio e-mail
export function problemaDaSenha(senha, email) {
  const s = String(senha || '');
  if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (s.length > 200) return 'A senha está grande demais.';
  if (/^(.)\1+$/.test(s) || /^(0123456789|12345678|123456789|87654321)$/.test(s)) return 'Escolha uma senha menos óbvia.';
  if (email && s.toLowerCase() === String(email).toLowerCase()) return 'A senha não pode ser o seu e-mail.';
  return '';
}

export const texto = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const soDigitos = (v) => String(v == null ? '' : v).replace(/\D/g, '').slice(0, 15);
