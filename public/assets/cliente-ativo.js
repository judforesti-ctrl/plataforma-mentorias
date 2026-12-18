// Regra de CLIENTE ATIVO, uma só para a plataforma inteira (decisão da Juliana, 18/12/2026: "nossos clientes que compraram nos
// últimos 6 meses são clientes ativos"; de 27/11 a 18/12/2026 eram 90 dias). O banco usa a mesma conta (rpc situacao_clientes,
// script 105): nota fiscal, nota emitida no Financeiro, aula de turma ou venda fechada nos últimos 6 meses, ou programa e turma em
// andamento = ativo; já comprou antes = inativo; senão, nunca foi cliente.
export const MESES_ATIVO = 6;
export const TEXTO_ATIVO = `comprou nos últimos ${MESES_ATIVO} meses`;

// 'AAAA-MM-DD' de 6 meses antes de `hoje` (o mesmo dia do mês; 31/08 → 28/02, como o "- interval '6 months'" do Postgres).
// Compra nesse dia ou depois = cliente ativo.
export function corteAtivo(hoje) {
  const [a, m, d] = String(hoje).slice(0, 10).split('-').map(Number);
  let mes = m - MESES_ATIVO, ano = a;
  while (mes < 1) { mes += 12; ano -= 1; }
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimoDia)).padStart(2, '0')}`;
}
