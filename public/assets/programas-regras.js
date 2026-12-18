// Programa de cada nota fiscal e de cada linha do Financeiro (pedido da Viviane pelo WhatsApp, 17/12/2026: "na emissão da NF
// precisamos já alocar para qual programa aquela NF se refere. Exemplo: NF do Instituto Cresol que se refere ao Ativa Idade de 3
// cooperativas distintas: precisamos enxergar no relatório qual a cooperativa (mesmo que não tenha sido ela quem pagou) e qual o
// programa (Ativa Idade, Empodere-se...)").
// Regras puras, sem tela e sem banco: usadas pelo Financeiro (Emitir nota, Notas fiscais, Desempenho, Relatórios) e testadas no Node.
//
// O programa de uma linha do Financeiro: o escrito na linha (fin_receber.programa_nome) > o do plano (fin_planos.programa_nome) >
// a sugestão pelas palavras do título do plano, da turma ou do programa de mentoria. O de uma nota importada: as alocações da nota
// (nota_alocacoes) > as linhas do Financeiro com o mesmo número > "Programa não informado".

export const SEM_PROGRAMA = 'Programa não informado';
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Nomes que a Mentorei usa, na ordem em que as palavras são procuradas (o primeiro que bate vale). O texto é comparado sem acento.
export const PROGRAMAS = [
  ['Reembolso de despesas', /reembolso|passage(m|ns)\b|despesas? (com|de) (desloc|viag|aere|loca|passag)|aereos? para|desp\.? desloc/],
  ['Ativa Idade', /ativa idade|quadro social 60|\b60\+/],
  ['Potencializa Elas', /potencializa elas/],
  ['Empodere-se', /empodere/],
  ['QS Jovem', /qs jovem/],
  ['Nova Geração Cooperativista', /nova geracao cooperativista/],
  ['Cooperativa em Movimento', /cooperativa em movimento/],
  ['TraçãoCoop', /tracao ?coop|somos todos negocios/],
  ['Treinamento Impulse', /impulse|impulde/],
  ['Trilha Cresol Conexão', /cresol conexao/],
  ['Formação continuada de gerentes de agência', /formacoop|formacao continuada|gerentes de ua\b|gerentes de agencia/],
  ['Escola de Líderes', /escola de lideres/],
  ['Escola de Negócios', /escola de negocios/],
  ['Universidade corporativa (Sicoob Academy)', /universidade corporativa|universidade sicoob|sicoob academy|coordenacao da universidade|gestao do (pro|por)grama de (formacao|gerentes)|honorarios referente a aula|trilha de (gerentes gerais|gerentes de relacionamento|agentes)|formacao de (agentes|gerentes gerais)/],
  ['Formação de gerentes PJ', /gerentes? (de relacionamento )?pj\b/],
  ['Formação de gerentes de relacionamento', /gerentes? de relacionamento|^t1 - mod|t1 - mod\.|criacao de conteudo da formacao de gerentes/],
  ['Programa de gerentes gerais', /gerentes gerais|gestores gerais/],
  ['Programa Decolar', /decolar|projeto 0?746\/2022|desenvolvimento continuado para sicoob unicentro/],
  ['Líder Coach', /lider coach/],
  ['Liderança 360 Mulheres que Movem Negócios', /mulheres que movem/],
  ['Workshop Protagonismo e Propósito', /protagonismo e proposito/],
  ['Planejamento estratégico', /planejamento estrat|pre-planejamento|plano orcamentario|lano orcamentario/],
  ['Mentoria em grupo', /mentoria (em )?grupo/],
  ['Mentoria individual', /mentori/],
  ['Consultoria', /consultoria/],
  ['Tutoria de projetos', /tutoria/],
  ['Aulas em cursos de especialização', /aulas? ministrad|disciplina|curso de especializacao|curso de extensao/],
  ['Criação de conteúdo', /criacao de conteudo|producao de conteudo/],
  ['Palestras e lives', /palestra|\blives?\b/],
  ['Workshop', /workshop|worshop/],
  ['Treinamento de inteligência emocional', /inteligencia emocional|int\.? emoc|flexibilidade cognitiva|\bi\. ?e\./],
  ['Treinamento de etiqueta e diplomacia', /etiqueta|diplomacia/],
  ['Treinamento de negociação', /negociacao/],
  ['Treinamento de comunicação', /comunica|pnl/],
  ['Treinamento de finanças', /financ|\bapn\b|contab|acao em financas/],
  ['Treinamento de atendimento e vendas', /atendimento|vendas|alta renda|comercial|elite manager/],
  ['Treinamento de liderança', /lideran|lideres|gestores|gestao de pessoas|connection|direction/],
  ['Programa de desenvolvimento de equipes', /programa de (formacao|desenvolvimento|aceleracao)|formacao e desenvolvimento do time|jornada de desenvolvimento/],
  ['Outros treinamentos', /treinamento|modulo|encontro|curso|\baula/],
];
export const NOMES = PROGRAMAS.map(([n]) => n);

// sugestão pelo texto (título do plano, nome da turma, descrição da nota…); null quando nenhuma palavra bate
export function programaSugerido(...textos) {
  for (const t of textos) {
    const s = semAcento(t);
    if (!s.trim()) continue;
    for (const [nome, re] of PROGRAMAS) if (re.test(s)) return nome;
  }
  return null;
}

// Nome igual (sem acento e sem maiúsculas) a um já usado vira o já usado: "ativa idade" → "Ativa Idade"
export function normPrograma(nome, conhecidos = NOMES) {
  const t = String(nome || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const k = semAcento(t);
  return conhecidos.find((n) => semAcento(n) === k) || t;
}

// Programa de uma linha do Financeiro. extras = { turma, programa } (o nome da turma ou do programa de mentoria ajudam a sugerir)
export function programaDaLinha(l, plano = null, extras = {}) {
  if (l && l.programa_nome) return l.programa_nome;
  if (plano && plano.programa_nome) return plano.programa_nome;
  return programaSugerido(plano && plano.titulo, extras.turma && extras.turma.nome, extras.programa && extras.programa.nome, l && l.descricao);
}

// Todos os nomes que aparecem (os da lista + os já usados), sem repetir, em ordem alfabética: vão para a lista de sugestões
export function listaDeProgramas(...fontes) {
  const vistos = new Map();
  for (const n of [...NOMES, ...fontes.flat()]) {
    const t = String(n || '').trim();
    if (t && t !== SEM_PROGRAMA && !vistos.has(semAcento(t))) vistos.set(semAcento(t), t);
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// Alocações de uma nota: soma, diferença para o valor da nota e se está tudo certo (cliente e valor em cada linha)
export function conferirAlocacao(valorNota, alocs = []) {
  const soma = Math.round(alocs.reduce((a, x) => a + Number(x.valor || 0), 0) * 100) / 100;
  const diferenca = Math.round((Number(valorNota || 0) - soma) * 100) / 100;
  const faltaCliente = alocs.some((x) => !x.empresa_id);
  const faltaPrograma = alocs.some((x) => !String(x.programa_nome || '').trim());
  return { soma, diferenca, ok: alocs.length > 0 && Math.abs(diferenca) < 0.01 && !faltaCliente, faltaCliente, faltaPrograma };
}

// Divide o valor de uma nota entre as partes, na proporção do valor de cada uma; a última fica com o que sobra dos centavos
export function repartir(valor, partes) {
  const total = partes.reduce((a, p) => a + Number(p.valor || 0), 0);
  const v = Number(valor || 0);
  if (!partes.length) return [];
  let usado = 0;
  return partes.map((p, i) => {
    const cota = i === partes.length - 1 ? Math.round((v - usado) * 100) / 100
      : Math.round((total ? v * Number(p.valor || 0) / total : v / partes.length) * 100) / 100;
    usado += cota;
    return { ...p, valor: cota };
  });
}
