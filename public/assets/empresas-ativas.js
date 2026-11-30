// Painel → "Empresas e programas": só as empresas com mentoria individual ou turma ACONTECENDO (pedido da Juliana, 30/11/2026:
// "no painel não faz o menor sentido ter todas as empresas"; são mais de 500 com a prospecção).
// Vale a DATA, não só a situação escrita (que fica desatualizada: turma "Planejada" com aula dada, "Em andamento" que já acabou).
// Ativo = não está Concluído nem Pausado e ainda tem algo marcado de hoje em diante (ou sem data).
// Programa ou turma recém-criado, ainda vazio, também conta (está sendo montado). Regras puras: testáveis no Node.

const aberta = (s) => s.situacao !== 'realizada' && s.situacao !== 'cancelada' && !String(s.situacao || '').startsWith('falta');
const ms = (iso) => new Date(iso).getTime();

// Mentoria individual: algum mentorado ativo com sessão em aberto de hoje em diante (ou sem data).
export function situacaoPrograma(p, mentorados, sessoes, hoje) {
  if (p.status === 'concluido' || p.status === 'pausado') return { ativo: false };
  const dele = mentorados.filter((m) => m.programa_id === p.id);
  if (!dele.length) return { ativo: true, montando: true };
  const ativos = new Set(dele.filter((m) => m.status === 'ativo').map((m) => m.id));
  if (!ativos.size) return { ativo: false, motivo: 'nenhum mentorado ativo' };
  const ss = sessoes.filter((s) => ativos.has(s.mentorado_id));
  if (!ss.length) return { ativo: true, montando: true };
  const proximas = ss.filter((s) => aberta(s) && (!s.data_hora || ms(s.data_hora) >= hoje));
  if (proximas.length) return { ativo: true };
  const datas = ss.filter((s) => s.data_hora && s.situacao !== 'cancelada').map((s) => s.data_hora).sort();
  return { ativo: false, motivo: 'nenhuma sessão marcada daqui para frente', ultima: datas[datas.length - 1] || null };
}

// Turma: algum encontro de hoje em diante (ou sem data).
export function situacaoTurma(t, modulos, hoje, agora = Date.now()) {
  const dela = modulos.filter((m) => m.turma_id === t.id);
  const datas = dela.filter((m) => m.data_hora).map((m) => m.data_hora).sort();
  const info = {
    total: dela.length,
    semData: dela.length - datas.length,
    feitos: datas.filter((d) => ms(d) < agora - 2 * 3600 * 1000).length,   // como no resto do Painel: 2 h depois do início
    proximo: datas.find((d) => ms(d) >= hoje) || null,
    primeiro: datas[0] || null,
    ultimo: datas[datas.length - 1] || null,
  };
  if (t.status === 'concluida' || t.status === 'pausada') return { ...info, ativo: false };
  if (!dela.length) return { ...info, ativo: true, montando: true };
  if (info.proximo || info.semData) return { ...info, ativo: true };
  return { ...info, ativo: false, motivo: 'nenhum encontro marcado daqui para frente' };
}

// Monta a lista do Painel. Com uma empresa (ou um programa) escolhida no filtro do alto, mostra essa empresa com tudo dela,
// mesmo o que já terminou. Sem filtro: só as empresas com algo ativo, e só o que está ativo em cada uma.
// `terminados` = o que parece ter acabado mas a situação ainda não diz Concluído (para a administração conferir).
export function empresasDoPainel(d, { empresa = '', programa = '', hoje, agora = Date.now() }) {
  const filtrado = !!(empresa || programa);
  const progs = d.programas.filter((p) => (!empresa || p.empresa_id === empresa) && (!programa || p.id === programa))
    .map((p) => ({ ...p, sit: situacaoPrograma(p, d.mentorados, d.sessoes, hoje) }));
  const turmas = programa ? [] : d.turmas.filter((t) => !empresa || t.empresa_id === empresa)
    .map((t) => ({ ...t, sit: situacaoTurma(t, d.modulos, hoje, agora) }));
  const lista = [];
  for (const e of d.empresas) {
    const ps = progs.filter((p) => p.empresa_id === e.id), ts = turmas.filter((t) => t.empresa_id === e.id);
    const ativa = ps.some((p) => p.sit.ativo) || ts.some((t) => t.sit.ativo);
    if (filtrado) { if (ps.length || ts.length || e.id === empresa) lista.push({ empresa: e, ativa, programas: ps, turmas: ts }); continue; }
    if (ativa) lista.push({ empresa: e, ativa, programas: ps.filter((p) => p.sit.ativo), turmas: ts.filter((t) => t.sit.ativo) });
  }
  const nomeEmp = Object.fromEntries(d.empresas.map((e) => [e.id, e.nome]));
  const terminados = [
    ...progs.filter((p) => !p.sit.ativo && p.sit.motivo).map((p) => ({ tipo: 'programa', id: p.id, nome: p.nome, empresa: nomeEmp[p.empresa_id] || '', motivo: p.sit.motivo, ultima: p.sit.ultima })),
    ...turmas.filter((t) => !t.sit.ativo && t.sit.motivo).map((t) => ({ tipo: 'turma', id: t.id, nome: t.nome, empresa: nomeEmp[t.empresa_id] || '', motivo: t.sit.motivo, ultima: t.sit.ultimo })),
  ].sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'));
  // Para o número "empresas ativas … de N": N = empresas que já tiveram programa ou turma (não as da prospecção).
  const comHistorico = new Set([...progs.map((p) => p.empresa_id), ...turmas.map((t) => t.empresa_id)]);
  const ativas = new Set([...progs.filter((p) => p.sit.ativo).map((p) => p.empresa_id), ...turmas.filter((t) => t.sit.ativo).map((t) => t.empresa_id)]);
  return { lista, terminados, ativas: ativas.size, comHistorico: comHistorico.size };
}
