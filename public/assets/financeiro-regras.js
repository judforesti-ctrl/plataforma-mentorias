// Regras puras do Financeiro (script 52), sem banco e sem tela: montar o plano de faturamento de uma turma ou programa a
// partir da proposta, dividir valores sem perder centavos, datas das parcelas, situação de cada linha a receber e o texto da
// nota. Testáveis no Node.
import { numero, precosValidos, totalDe } from './proposta-comum.js';

export const SITUACOES = { aberto: 'Em aberto', faturado: 'Nota emitida', recebido: 'Recebido', cancelado: 'Cancelado' };

// Tipos de despesa (a ordem é a das listas na tela)
export const CATEGORIAS = [
  ['parceiros', 'Mentores e parceiros'], ['passagem', 'Passagem'], ['hospedagem', 'Hospedagem'], ['refeicao', 'Refeição'],
  ['transporte', 'Transporte (táxi, Uber, carro)'], ['impressao', 'Impressão'], ['material', 'Material'],
  ['impostos', 'Impostos'], ['contabilidade', 'Contabilidade'], ['equipe', 'Equipe fixa'], ['marketing', 'Marketing e site'],
  ['ferramentas', 'Ferramentas e assinaturas'], ['bancarias', 'Tarifas do banco'],
  // 18/12/2026: "viagem" = reembolso de despesas de viagem sem o detalhe (histórico da planilha); "investimento" = integralização
  // de capital nas cooperativas ("é investimento, não despesa": sai do caixa, mas fica fora da DRE e do custo fixo)
  ['viagem', 'Viagem (reembolso de despesas)'], ['investimento', 'Investimento (cotas da cooperativa)'],
  ['socia', 'Despesa pessoal de sócia'], ['outros', 'Outros'],
];
export const nomeCategoria = (k) => (CATEGORIAS.find(([c]) => c === k) || [k, k || 'Outros'])[1];
// Categorias criadas pela administração (script 71, pedido da Cintia: "Despesas digital"), em configuracoes.financeiro.categorias
// [{k, nome}]. Entram antes de "Despesa pessoal de sócia" e "Outros"; chamar de novo troca as anteriores.
const FIXAS = CATEGORIAS.map(([k]) => k);
export const normalCategoria = (t) => String(t || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function usarCategoriasExtras(extras) {
  for (let i = CATEGORIAS.length - 1; i >= 0; i--) if (!FIXAS.includes(CATEGORIAS[i][0])) CATEGORIAS.splice(i, 1);
  const lista = (Array.isArray(extras) ? extras : []).filter((x) => x && x.k && x.nome && !FIXAS.includes(x.k));
  const pos = CATEGORIAS.findIndex(([k]) => k === 'socia');
  CATEGORIAS.splice(pos < 0 ? CATEGORIAS.length : pos, 0, ...lista.map((x) => [x.k, x.nome]));
}
// despesas de viagem (vão para a margem da turma ou do módulo)
export const VIAGEM = ['passagem', 'hospedagem', 'refeicao', 'transporte', 'viagem'];
// Conta fixa que é custo fixo do mês. Ficam fora o Simples do faturamento (DAS: muda todo mês e entra como imposto; a parcela fixa
// de parcelamento conta) e a integralização de capital (investimento).
export const ehImpostoVariavel = (f) => f.categoria === 'impostos' && !/parcela/i.test(f.descricao || '');
export const ehCustoFixo = (f) => f.ativo !== false && f.categoria !== 'investimento' && !ehImpostoVariavel(f);

export const centavos = (v) => Math.round(Number(v || 0) * 100);
export const arred = (v) => Math.round(Number(v || 0) * 100) / 100;
export const soma = (lista, f = (x) => x) => arred(lista.reduce((a, x) => a + Number(f(x) || 0), 0));

// Divide um total em n partes iguais sem perder centavo: a diferença vai para a última.
export function dividir(total, n) {
  const t = centavos(total);
  if (!n || n < 1) return [];
  const base = Math.floor(t / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? t - base * (n - 1) : base) / 100);
}

// ---------- datas ----------
const TZ = 'America/Sao_Paulo';
// Data que não existe de verdade (ano antes de 2000, como o 01/01/0001 digitado para "tirar" um módulo da agenda) conta como sem
// data: antes ela quebrava a conta do caixa e a tela inteira do Financeiro (03/11/2026).
const diaValido = (dia) => (/^\d{4}-\d{2}-\d{2}$/.test(dia) && Number(dia.slice(0, 4)) >= 2000 ? dia : null);
export const diaDe = (iso) => (iso ? diaValido(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ })) : null);
export const mesDe = (iso) => (iso ? String(iso).slice(0, 7) : null);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = (mes, curto = false) => { const [a, m] = String(mes).split('-').map(Number); const n = MESES[m - 1] || ''; return curto ? `${n.slice(0, 3)}/${String(a).slice(2)}` : `${n} de ${a}`; };
export function somarMeses(mes, k) { const [a, m] = mes.split('-').map(Number); const t = a * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; }
export function somarDias(dia, k) { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + k); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); }
export const diasEntre = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
// mesmo dia nos meses seguintes; dia 31 em mês curto vira o último dia do mês
export function dataDaParcela(primeira, i) {
  const [a, m, d] = primeira.split('-').map(Number);
  const mes = somarMeses(`${a}-${String(m).padStart(2, '0')}`, i);
  const [a2, m2] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a2, m2, 0)).getUTCDate();
  return `${mes}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

// ---------- de onde vem o valor ----------
// Lê a proposta (preços da proposta feita na plataforma, ou o valor da importada) e diz como cobrar.
// Devolve { modo, valor_total, valor_modulo, fonte } — fonte é o texto que a tela mostra ("Proposta v2: R$ 8.900 por módulo").
export function sugestaoDoValor({ oportunidade = null, proposta = null, temModulos = false } = {}) {
  const precos = precosValidos(proposta && proposta.conteudo && proposta.conteudo.precos);
  const p = precos[0];
  const rotulo = proposta ? `Proposta${proposta.versao ? ` versão ${proposta.versao}` : ''}` : 'Oportunidade de vendas';
  if (p && p.cobranca === 'modulo' && numero(p.valor) != null) {
    const q = numero(p.quantidade);
    return { modo: 'modulo', valor_modulo: numero(p.valor), valor_total: q ? totalDe(p) : null, fonte: `${rotulo}: valor por módulo${p.nome ? ` (${p.nome})` : ''}` };
  }
  const total = (p && totalDe(p)) ?? numero(proposta && proposta.valor) ?? numero(oportunidade && oportunidade.valor);
  if (total == null) return { modo: temModulos ? 'modulo' : 'parcelas', valor_total: null, valor_modulo: null, fonte: null };
  return { modo: temModulos ? 'modulo' : 'parcelas', valor_total: total, valor_modulo: null, fonte: `${rotulo}: valor total` };
}

// ---------- montar as linhas ----------
// Por módulo: uma linha por módulo, na data do módulo. valorModulo vale para todos; sem ele, divide o total.
export function linhasPorModulo(modulos, { valorModulo = null, valorTotal = null } = {}) {
  const lista = [...modulos].sort((a, b) => (a.numero || 0) - (b.numero || 0));
  const valores = valorModulo != null ? lista.map(() => arred(valorModulo)) : valorTotal != null ? dividir(valorTotal, lista.length) : lista.map(() => 0);
  return lista.map((m, i) => ({ modulo_id: m.id, descricao: `Módulo ${m.numero}${m.titulo ? ` · ${m.titulo}` : ''}`, data: diaDe(m.data_hora), valor: valores[i] }));
}
// Por parcelas: n parcelas mensais a partir da primeira data.
export function linhasPorParcela({ n, primeira, total, titulo = 'Parcela' }) {
  const valores = dividir(total || 0, n);
  return valores.map((v, i) => ({ modulo_id: null, descricao: `${titulo} ${i + 1}/${n}`, data: primeira ? dataDaParcela(primeira, i) : null, valor: v }));
}

// Antes do mês atual = já foi faturado e recebido fora da plataforma (a Cintia muda na tela se não for).
export const situacaoInicial = (data, hoje) => (data && mesDe(data) < mesDe(hoje) ? 'recebido' : 'aberto');

// ---------- situação de cada linha a receber ----------
// a_emitir: aconteceu e falta a nota · proximo: acontece nos próximos 7 dias · futuro · sem_data
// atrasado: nota emitida e venceu · a_vencer · recebido · cancelado · sem_nota: plano sem nota fiscal, data chegou, falta receber
export function estado(linha, hoje) {
  if (linha.situacao === 'cancelado') return 'cancelado';
  if (linha.situacao === 'recebido') return 'recebido';
  if (linha.situacao === 'faturado') return linha.vencimento && linha.vencimento < hoje ? 'atrasado' : 'a_vencer';
  if (!linha.data) return 'sem_data';
  // plano sem nota fiscal (permuta etc., script 90; a tela copia fin_planos.sem_nota para a linha ao carregar): nunca pede nota;
  // chegada a data, espera o recebimento
  if (linha.sem_nota) return linha.data <= hoje ? 'sem_nota' : 'futuro';
  if (linha.data <= hoje) return 'a_emitir';
  return diasEntre(hoje, linha.data) <= 7 ? 'proximo' : 'futuro';
}
export const ROTULO_ESTADO = {
  a_emitir: ['Emitir nota', 'alerta'], proximo: ['Esta semana', 'neutro'], futuro: ['Previsto', 'neutro'], sem_data: ['Sem data', 'neutro'],
  atrasado: ['Atrasado', 'ruim'], a_vencer: ['Aguardando', 'neutro'], recebido: ['Recebido', 'ok'], cancelado: ['Cancelado', 'neutro'],
  sem_nota: ['Sem nota · aguardando', 'neutro'],
};
export const vencimentoPadrao = (emissao, prazo = 30) => somarDias(emissao, Number(prazo) || 0);

// Texto para colar no emissor da nota: descrição do plano + o que está sendo cobrado (módulos com data).
export function textoDaNota({ plano, linhas, empresa }) {
  const dataBR = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
  const itens = linhas.map((l) => `${l.descricao}${l.data ? ` (${dataBR(l.data)})` : ''}`);
  const base = (plano && plano.descricao_nota) || `${plano ? plano.titulo : ''}${empresa ? ` · ${empresa}` : ''}`;
  return [base, itens.length > 1 ? itens.map((t) => `- ${t}`).join('\n') : itens[0]].filter(Boolean).join('\n');
}

// ---------- arquivo para a contabilidade (script 59, 31/10) ----------
// As mesmas colunas da planilha de notas fiscais da Cintia (Notas_Fiscais_Mentorei…xlsx, aba "Notas fiscais"); "Número NF" e
// "Código verificação" ficam vazios (a Contabilizei preenche) e entram Cidade, Vencimento, Emitir por e Observação no fim.
export const COLUNAS_CONTABILIDADE = ['Ano', 'Data emissão', 'Número NF', 'Cliente / razão social', 'CNPJ/CPF', 'Descrição serviço', 'Valor serviços', 'Valor líquido',
  'ISS', 'PIS', 'COFINS', 'INSS', 'IR', 'CSLL', 'Código verificação', 'Logradouro', 'Número endereço', 'Complemento', 'Bairro', 'Código município', 'Cidade', 'UF', 'CEP',
  'Telefone', 'E-mail', 'Vencimento', 'Emitir por', 'Observação'];
export const RETENCOES = ['iss', 'pis', 'cofins', 'inss', 'ir', 'csll'];
export const soNumeros = (s) => String(s || '').replace(/\D/g, '');
export function documentoFormatado(doc) {
  const d = soNumeros(doc);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return doc || '';
}
// O que falta no cadastro do tomador para a contabilidade emitir
export const faltaNoTomador = (t) => (!t ? ['os dados do tomador'] : [!t.razao_social && 'razão social', !t.logradouro && 'endereço', !t.codigo_municipio && 'código do município',
  !t.uf && 'UF', !t.cep && 'CEP', !t.email && 'e-mail'].filter(Boolean));
// Uma nota (uma ou várias linhas do mesmo cliente): valor, retenções de costume do tomador (% guardadas) e o líquido
export function notaContabilidade({ linhas, plano = null, empresaNome = '', documento = '', tomador = null, emissao, vencimento = null, emissor = '', observacao = '' }) {
  const valor = soma(linhas, (l) => l.valor);
  const ret = Object.fromEntries(RETENCOES.map((k) => [k, impostoSobre(valor, ((tomador && tomador.retencoes) || {})[k] || 0)]));
  const liquido = arred(valor - Object.values(ret).reduce((a, b) => a + b, 0));
  return { emissao, documento: soNumeros(documento), razao: (tomador && tomador.razao_social) || empresaNome, descricao: textoDaNota({ plano, linhas, empresa: empresaNome }),
    valor, liquido, ret, tomador, vencimento, emissor, observacao, falta: soNumeros(documento) ? faltaNoTomador(tomador) : ['o CNPJ ou CPF', ...faltaNoTomador(tomador)] };
}
export function linhaContabilidade(n) {
  const t = n.tomador || {};
  const br = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
  return [Number(n.emissao.slice(0, 4)), br(n.emissao), '', n.razao, documentoFormatado(n.documento), n.descricao, n.valor, n.liquido,
    ...RETENCOES.map((k) => n.ret[k]), '', t.logradouro || '', t.numero || '', t.complemento || '', t.bairro || '', t.codigo_municipio || '', t.cidade || '', t.uf || '',
    t.cep || '', t.telefone || '', t.email || '', br(n.vencimento), n.emissor, n.observacao || ''];
}

// ---------- números do mês ----------
// Faturamento do mês: antes do "inicio" do Financeiro vale a planilha; dali em diante, as linhas da plataforma pela data
// (módulo dado ou parcela do mês), menos as canceladas.
// Faturado do mês = notas fiscais emitidas (porMes, montado por faturadoPorMes em relatorios-financeiros.js a partir de
// faturamentoNF: a mesma conta do Desempenho e dos Relatórios). Só sem as notas (tabela que não abriu) vale o jeito antigo:
// a planilha antes do início do Financeiro e, depois, as linhas pela data do módulo ou da parcela.
export function faturadoNoMes(mes, { inicio, linhas, meses, porMes = null }) {
  if (porMes) return porMes.get(mes) || 0;
  if (inicio && mes < inicio) { const m = meses.find((x) => x.mes === mes); return m && m.faturado_planilha != null ? Number(m.faturado_planilha) : null; }
  return soma(linhas.filter((l) => l.situacao !== 'cancelado' && mesDe(l.data) === mes), (l) => l.valor);
}

// ---------- pagamento dos mentores parceiros (script 54) ----------
// Como cada um recebe: [rótulo, unidade no singular, no plural]
export const FORMAS = {
  hora: ['Por hora', 'hora', 'horas'], atendimento: ['Por atendimento ou aula', 'atendimento', 'atendimentos'],
  modulo: ['Por módulo', 'módulo', 'módulos'], mensal: ['Valor mensal fixo', 'mês', 'meses'], percentual: ['% do faturado da turma', '%', '%'],
};
export const nomeForma = (f) => (FORMAS[f] || FORMAS.hora)[0];

// Total de uma linha pela forma: hora = horas × valor; atendimento/módulo = quantidade × valor; percentual = faturado × valor %;
// mensal = valor (uma vez).
export function totalDaLinha({ forma, valor_unit, quantidade, horas, faturado = 0 }) {
  const v = Number(valor_unit || 0);
  if (forma === 'hora') return arred(Number(horas || 0) * v);
  if (forma === 'atendimento' || forma === 'modulo') return arred(Number(quantidade || 0) * v);
  if (forma === 'percentual') return arred(Number(faturado || 0) * v / 100);
  if (forma === 'mensal') return arred(v);
  return 0;
}

// Monta as linhas do mês de um mentor. itens = aulas e sessões dadas no mês:
// [{ chave: 't:<turma>' | 'p:<programa>', rotulo, tipo: 'modulo' | 'sessao', data, minutos }]
// padrao = cadastro do mentor { forma, valor }; regra(chave) = valor combinado para aquela turma/programa (ou null);
// faturado(chave) = faturado da turma no mês (só para percentual). Mensal fixo vira uma linha só, sem contar as aulas.
export function calcularPagamento(itens, { padrao = null, regra = () => null, faturado = () => 0 } = {}) {
  const grupos = new Map();
  for (const i of itens) {
    if (!grupos.has(i.chave)) grupos.set(i.chave, { chave: i.chave, rotulo: i.rotulo, itens: [] });
    grupos.get(i.chave).itens.push(i);
  }
  const linhas = [];
  for (const g of [...grupos.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo))) {
    const r = regra(g.chave) || padrao || {};
    const forma = r.forma || 'hora';
    const quantidade = g.itens.length;
    const horas = arred(g.itens.reduce((a, i) => a + Number(i.minutos || 0), 0) / 60);
    const semDuracao = g.itens.filter((i) => !i.minutos).length;
    const base = { chave: g.chave, rotulo: g.rotulo, forma, valor_unit: r.valor == null ? null : Number(r.valor), quantidade, horas, sem_duracao: semDuracao,
      datas: g.itens.map((i) => i.data).filter(Boolean).sort(), combinado: !!regra(g.chave) };
    if (forma === 'mensal' && !regra(g.chave)) linhas.push({ ...base, total: 0, coberto_pelo_mensal: true });
    else linhas.push({ ...base, total: totalDaLinha({ ...base, faturado: faturado(g.chave) }) });
  }
  if (padrao && padrao.forma === 'mensal') linhas.unshift({ chave: 'mensal', rotulo: 'Valor mensal fixo', forma: 'mensal', valor_unit: Number(padrao.valor || 0), quantidade: 1, horas: 0, sem_duracao: 0, datas: [], combinado: false, total: arred(padrao.valor) });
  return { linhas, total: soma(linhas, (l) => l.total) };
}

// Horas e trabalhos que a coordenação lança para o mentor (script 60): uma linha por lançamento. Com valor fechado = esse valor;
// senão horas × valor da hora (vazio = o valor do cadastro, se ele recebe por hora).
export function linhasExtras(extras, padrao = null) {
  return (extras || []).map((e) => {
    const fechado = e.valor != null && e.valor !== '';
    const valorHora = e.valor_hora != null && e.valor_hora !== '' ? Number(e.valor_hora) : padrao && padrao.forma === 'hora' && padrao.valor != null ? Number(padrao.valor) : null;
    const l = { chave: `x:${e.id}`, rotulo: e.descricao, extra: true, extra_id: e.id, turma_id: e.turma_id || null, programa_id: e.programa_id || null,
      forma: fechado ? 'atendimento' : 'hora', quantidade: 1, horas: Number(e.horas || 0),
      valor_unit: fechado ? Number(e.valor) : valorHora, sem_duracao: 0, datas: e.data ? [e.data] : [], combinado: false, sem_valor: !fechado && valorHora == null };
    return { ...l, total: totalDaLinha(l) };
  });
}

// O mês do mentor visto por ele (script 60): o que veio de meu_extrato_mentor vira os mesmos itens e linhas da tela do Financeiro.
// Só conta o que já aconteceu (aula até hoje; sessão realizada). Se a coordenação já salvou o pagamento do mês, valem as linhas dela.
export function extratoDoMentor(ext, hoje) {
  const itens = [];
  for (const m of (ext && ext.modulos) || []) {
    const dia = diaDe(m.data_hora);
    if (!dia || dia > hoje) continue;
    itens.push({ chave: `t:${m.turma_id}`, rotulo: m.rotulo, tipo: 'modulo', data: dia, minutos: m.duracao_min || 0, numero: m.numero, titulo: m.titulo });
  }
  for (const s of (ext && ext.sessoes) || []) {
    const dia = diaDe(s.data_hora);
    if (!dia) continue;
    itens.push({ chave: `p:${s.programa_id}`, rotulo: s.rotulo, tipo: 'sessao', data: dia, minutos: s.duracao_min || 60, numero: s.numero, mentorado: s.mentorado });
  }
  const c = ext && ext.cadastro;
  const padrao = c ? { forma: c.forma, valor: c.valor } : null;
  const valores = (ext && ext.valores) || [];
  const regra = (chave) => {
    const v = valores.find((x) => (chave.startsWith('t:') ? x.turma_id === chave.slice(2) : x.programa_id === chave.slice(2)));
    return v && (v.forma || v.valor != null) ? { forma: v.forma || (c && c.forma) || 'hora', valor: v.valor != null ? v.valor : c && c.valor } : null;
  };
  const fat = (ext && ext.faturado) || {};
  const calc = calcularPagamento(itens, { padrao, regra, faturado: (chave) => Number(fat[chave.slice(2)] || 0) });
  const extras = linhasExtras(ext && ext.extras, padrao);
  const pg = ext && ext.pagamento;
  const linhas = pg ? pg.linhas || [] : [...calc.linhas, ...extras];
  return { itens, linhas, total: pg ? Number(pg.total) : soma(linhas, (l) => l.total), situacao: pg ? pg.situacao : 'previa', pago_em: pg ? pg.pago_em : null, padrao };
}

// Texto para a descrição da nota fiscal do mentor
export function textoParaNota({ mes, linhas }) {
  const partes = linhas.filter((l) => Number(l.total) > 0).map((l) => `${l.rotulo}${l.forma === 'hora' && l.horas ? ` (${String(l.horas).replace('.', ',')} h)` : ''}`);
  return `Serviços de mentoria e facilitação prestados à Mentorei em ${nomeMes(mes)}${partes.length ? `: ${partes.join('; ')}` : ''}.`;
}

// Texto do extrato do mês para mandar ao mentor (WhatsApp ou e-mail)
export function textoExtrato({ nome, mes, linhas, total }) {
  const br = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const unid = (l) => (l.forma === 'hora' ? `${String(l.horas).replace('.', ',')} h` : l.forma === 'percentual' ? `${l.valor_unit}%` : l.forma === 'mensal' ? 'mensal' : `${l.quantidade} ${l.quantidade === 1 ? (FORMAS[l.forma] || FORMAS.atendimento)[1] : (FORMAS[l.forma] || FORMAS.atendimento)[2]}`);
  return [`Olá, ${String(nome || '').split(' ')[0]}! Segue o resumo de ${nomeMes(mes)} na Mentorei:`, '',
    ...linhas.filter((l) => l.total > 0).map((l) => `• ${l.rotulo}: ${unid(l)} = ${br(l.total)}`), '', `Total: ${br(total)}`].join('\n');
}

// ---------- recibo e analítico dos mentores (01/12/2026, pedidos da Cintia) ----------
// Valor por extenso, em reais: 4942.2 → "quatro mil novecentos e quarenta e dois reais e vinte centavos"
const EXT_UNID = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze',
  'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const EXT_DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const EXT_CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function ate999(n) {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(EXT_CEM[c]);
  if (r) p.push(r < 20 ? EXT_UNID[r] : `${EXT_DEZ[Math.floor(r / 10)]}${r % 10 ? ` e ${EXT_UNID[r % 10]}` : ''}`);
  return p.join(' e ');
}
export function numeroPorExtenso(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (!n) return 'zero';
  const grupos = [[Math.floor(n / 1e9) % 1000, 'bilhão', 'bilhões'], [Math.floor(n / 1e6) % 1000, 'milhão', 'milhões'], [Math.floor(n / 1000) % 1000, 'mil', 'mil'], [n % 1000, '', '']]
    .filter(([v]) => v);
  return grupos.map(([v, um, varios], i) => {
    const t = varios === 'mil' ? (v === 1 ? 'mil' : `${ate999(v)} mil`) : um ? `${ate999(v)} ${v === 1 ? um : varios}` : ate999(v);
    // "e" antes do último grupo quando ele é menor que 100 ou centena redonda: "mil e cem", "dois mil e cinco"
    const ultimo = i === grupos.length - 1 && i > 0;
    return `${ultimo && (v < 100 || v % 100 === 0) ? 'e ' : ''}${t}`;
  }).join(' ');
}
export function valorPorExtenso(valor) {
  const cent = Math.round(Math.abs(Number(valor) || 0) * 100);
  const reais = Math.floor(cent / 100), c = cent % 100;
  const p = [];
  if (reais) {
    const t = numeroPorExtenso(reais);
    // "um milhão de reais", "dois milhões de reais"
    p.push(`${t}${/(milhão|milhões|bilhão|bilhões)$/.test(t) ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`);
  }
  if (c) p.push(`${numeroPorExtenso(c)} ${c === 1 ? 'centavo' : 'centavos'}`);
  return p.length ? p.join(' e ') : 'zero real';
}
// CPF ou CNPJ com a máscara (só se tiver 11 ou 14 algarismos; senão devolve como veio)
export const soAlgarismos = (t) => String(t || '').replace(/\D+/g, '');
export function mascaraDocumento(t) {
  const n = soAlgarismos(t);
  if (n.length === 11) return n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  if (n.length === 14) return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  return String(t || '').trim();
}
export const tipoDocumento = (t) => (soAlgarismos(t).length === 14 ? 'CNPJ' : 'CPF');
// Próximo número de recibo do ano: "2026/001", "2026/002"…
export function proximoNumeroRecibo(numeros, ano) {
  const maior = (numeros || []).reduce((a, x) => { const m = /^(\d{4})\/(\d+)$/.exec(String(x || '')); return m && Number(m[1]) === Number(ano) ? Math.max(a, Number(m[2])) : a; }, 0);
  return `${ano}/${String(maior + 1).padStart(3, '0')}`;
}
// Data por extenso para o recibo: "1º de dezembro de 2026"
export function dataPorExtenso(iso) {
  const [a, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return '';
  return `${d === 1 ? '1º' : d} de ${MESES[m - 1]} de ${a}`;
}
// Duração em texto curto: 90 → "1h30", 120 → "2h", 45 → "45 min"
export function duracaoTexto(min) {
  const t = Math.round(Number(min) || 0);
  if (!t) return '';
  const h = Math.floor(t / 60), r = t % 60;
  return h ? `${h}h${r ? String(r).padStart(2, '0') : ''}` : `${r} min`;
}
// Valor de um atendimento (aula ou sessão) dentro de uma linha do pagamento: por hora = duração × valor da hora; por atendimento
// ou módulo = o valor de um; % do faturado e mensal não se dividem por atendimento (null).
export function valorDoAtendimento(linha, minutos) {
  const v = Number(linha && linha.valor_unit);
  if (!linha || linha.valor_unit == null || Number.isNaN(v)) return null;
  if (linha.forma === 'hora') return arred(Number(minutos || 0) / 60 * v);
  if (linha.forma === 'atendimento' || linha.forma === 'modulo') return arred(v);
  return null;
}
// Como a linha é paga, em texto: "R$ 316,93 por hora", "R$ 700,00 por atendimento", "valor fechado"
export function comoPagaTexto(linha) {
  const br = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if (!linha) return '';
  if (linha.extra && linha.forma === 'atendimento') return 'valor fechado';
  if (linha.forma === 'percentual') return `${String(linha.valor_unit ?? '?').replace('.', ',')}% do faturado da turma`;
  if (linha.forma === 'mensal') return `${br(linha.valor_unit)} por mês`;
  if (linha.valor_unit == null) return 'sem valor da hora';
  return `${br(linha.valor_unit)} por ${(FORMAS[linha.forma] || FORMAS.hora)[1]}`;
}

// ---------- imposto (30/10: pedido dela; vale para o reembolso cobrado do cliente e, na etapa 4, para a distribuição) ----------
// Alíquota real: impostos pagos (categoria 'impostos', pela data de pagamento) nos 3 últimos meses fechados ÷ faturado do mês
// anterior a cada pagamento (o Simples de um mês é sobre o faturamento do mês anterior). Sem pagamento ou sem faturado = null.
export function aliquotaReal({ despesas, faturado, hoje }) {
  const meses = [1, 2, 3].map((k) => somarMeses(hoje.slice(0, 7), -k));
  const pago = soma(despesas.filter((x) => x.categoria === 'impostos' && meses.includes(mesDe(x.pago_em || x.data))), (x) => x.valor);
  const base = meses.reduce((a, m) => a + Number(faturado(somarMeses(m, -1)) || 0), 0);
  if (!pago || !base) return null;
  return { pct: Math.round(pago / base * 10000) / 100, pago, base, meses };
}
export const impostoSobre = (valor, pct) => arred(Number(valor || 0) * Number(pct || 0) / 100);
// Valor da nota para, depois do imposto, sobrar o que foi gasto
export const comImpostoIncluido = (valor, pct) => (Number(pct) >= 100 ? null : arred(Number(valor || 0) / (1 - Number(pct || 0) / 100)));

// ---------- visão da direção (30/10: pedido dela, "como CEO, o que devo ter à vista") ----------
// Faturado, custos diretos, imposto e margem de cada cliente no período [de, ate]. Faturado = itens de faturamentoNF (notas
// fiscais emitidas, com o cliente atendido; 19/12/2026: antes eram só as linhas da plataforma, e a Unicred e o Sicoob Centro BR,
// com notas de antes dos planos, apareciam com menos ou nem apareciam); sem itens, as linhas a receber pela data (jeito antigo); custos = despesas ligadas ao cliente (direto ou pela turma/programa; empresaDaDespesa resolve), menos impostos
// (entram pela alíquota) e despesas pessoais das sócias. pct = alíquota real do imposto.
export function rankingClientes({ itens = null, linhas = [], despesas, de, ate, empresaDaDespesa, pct = 0 }) {
  const por = new Map();
  const pega = (id) => { if (!por.has(id)) por.set(id, { empresa_id: id, faturado: 0, custos: 0 }); return por.get(id); };
  const dentro = (dia) => dia && dia >= de && dia <= ate;
  if (itens) { for (const x of itens) if (x.empresa_id && dentro(x.data)) pega(x.empresa_id).faturado += Number(x.valor || 0); }
  else for (const l of linhas) if (l.situacao !== 'cancelado' && l.empresa_id && dentro(l.data)) pega(l.empresa_id).faturado += Number(l.valor || 0);
  for (const x of despesas) {
    if (x.categoria === 'impostos' || x.categoria === 'socia' || !dentro(x.data)) continue;
    const id = empresaDaDespesa(x);
    if (id) pega(id).custos += Number(x.valor || 0);
  }
  return [...por.values()].map((c) => {
    const faturado = arred(c.faturado), custos = arred(c.custos), imposto = impostoSobre(faturado, pct);
    const margem = arred(faturado - custos - imposto);
    return { empresa_id: c.empresa_id, faturado, custos, imposto, margem, margem_pct: faturado ? Math.round(margem / faturado * 1000) / 10 : null };
  });
}

// Previsão dos próximos meses: faturado = linhas do mês (não canceladas); custos = fixas ativas + mentores parceiros
// (mentores(mes), pelas aulas e sessões marcadas) + outros variáveis (média) + imposto sobre o previsto.
export function previsaoMeses({ meses, linhas, fixas, mentores = () => 0, outrosVariaveis = 0, pct = 0 }) {
  const fixo = soma(fixas.filter(ehCustoFixo), (f) => f.valor);
  return meses.map((mes) => {
    const doMes = linhas.filter((l) => l.situacao !== 'cancelado' && mesDe(l.data) === mes);
    const faturado = soma(doMes, (l) => l.valor);
    const parceiros = arred(mentores(mes));
    const imposto = impostoSobre(faturado, pct);
    const custos = arred(fixo + parceiros + Number(outrosVariaveis || 0) + imposto);
    return { mes, faturado, fixas: fixo, parceiros, outros: arred(outrosVariaveis), imposto, custos, resultado: arred(faturado - custos),
      clientes: new Set(doMes.map((l) => l.empresa_id)).size };
  });
}

// Nome do parceiro tirado da descrição da despesa, quando ela não está ligada a um cadastro ("Pagamento Carla 03/26",
// "Pagamento Pix (Lidia Naomi Minasse Uda)", "Adiantamento Lauane - professora evento"). Sem nome = null.
export function nomeDoParceiro(descricao) {
  const t = String(descricao || '').trim();
  const par = t.match(/\(([^)]+)\)/);
  let n = par ? par[1] : t.replace(/^(pagamento|adiantamento|antecipa\S*)\s+(final\s+|pix\s+)?/i, '');
  n = n.split(/\s+-\s+|\s+·\s+|\s+ref\b|\s+\d|\*|\s+aula\b/i)[0].trim();
  const palavras = n.split(/\s+/).filter((p) => /^\p{L}{2,}$/u.test(p));
  if (!palavras.length || /^(boleto|pix|pagamento|nf|nota)$/i.test(palavras[0])) return null;
  // o sobrenome só entra se veio com maiúscula ("Lauane professora evento" = Lauane)
  const usar = palavras.length > 1 && /^\p{Lu}/u.test(palavras[1]) ? 2 : 1;
  return palavras.slice(0, usar).map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
}
// Quanto cada parceiro recebeu (despesas "Mentores e parceiros" no período), do maior para o menor.
// nome(id) = nome do cadastro. Devolve [{ chave, nome, total, vezes, cadastro }].
export function rankingRecebido(despesas, { de, ate, nome = () => null }) {
  const por = new Map();
  for (const x of despesas) {
    if (x.categoria !== 'parceiros' || !x.data || x.data < de || x.data > ate) continue;
    const doCadastro = x.pessoa_id && nome(x.pessoa_id);
    const n = doCadastro || nomeDoParceiro(x.descricao) || 'Outros parceiros';
    const chave = doCadastro ? x.pessoa_id : `n:${n.toLowerCase()}`;
    if (!por.has(chave)) por.set(chave, { chave, nome: n, total: 0, vezes: 0, cadastro: !!doCadastro });
    const r = por.get(chave); r.total += Number(x.valor || 0); r.vezes += 1;
  }
  return [...por.values()].map((r) => ({ ...r, total: arred(r.total) })).sort((a, b) => b.total - a.total);
}

// Ponto de equilíbrio: faturamento do mês que paga o custo fixo, depois do imposto e dos custos variáveis (% do faturado).
export function pontoDeEquilibrio({ fixo, pctImposto = 0, pctVariavel = 0 }) {
  const sobra = 1 - Number(pctImposto || 0) / 100 - Number(pctVariavel || 0) / 100;
  return sobra > 0 ? arred(Number(fixo || 0) / sobra) : null;
}

// ---------- fundo de reserva (capital de giro) ----------
// Lançamentos [{ data, tipo: saldo|aporte|resgate|rendimento, valor }]: "saldo" é o valor do extrato naquele dia (recomeça a
// conta); os outros somam ou tiram dali em diante. No mesmo dia vale a ordem em que foram lançados (em).
// ---------- etapa 4: margem, viagem, fechamento, distribuição e caixa ----------
// Ajustes que a tela usa quando a administração não mudou nada (ficam em configuracoes.financeiro.custos)
export const PADRAO_CUSTOS = {
  hora_referencia: null,          // R$ por hora de mentor parceiro (vazio = média dos cadastros "por hora", senão 230)
  socia_vezes: 3,                 // hora da sócia = 3 × a hora de referência (decisão dela, 30/10)
  cidade_socias: 'Campinas',
  viagem: { passagem: 1400, hotel: 350, dia: 180, km: 1.5, noites_aviao: 2, dias_aviao: 3, noites_carro: 1, dias_carro: 2 },
  caixa_pct: 10,                  // parte do líquido que fica no caixa da empresa (planilha: 10%)
  participacao: { juliana: 40, viviane: 40, claudia: 20 },   // pelo primeiro nome, sem acento
  // pró-labore mensal de cada sócia (planilha, desde 07/2025: R$ 10.000 cada, R$ 30.000 no total): sai antes do líquido e volta
  // inteiro para cada uma no "a receber" (é o que fecha com as retiradas de verdade)
  pro_labore: { juliana: 10000, viviane: 10000, claudia: 10000 },
  pro_labore_desde: '2025-07',    // antes disso a planilha não tinha pró-labore (a DRE dos meses de antes não desconta)
  margem_alvo: 30,
};
export function custos(config) {
  const c = (config && config.custos) || {};
  return { ...PADRAO_CUSTOS, ...c, viagem: { ...PADRAO_CUSTOS.viagem, ...(c.viagem || {}) }, participacao: { ...PADRAO_CUSTOS.participacao, ...(c.participacao || {}) },
    pro_labore: { ...PADRAO_CUSTOS.pro_labore, ...(c.pro_labore || {}) } };
}
const semAcento = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const primeiroNome = (nome) => semAcento(nome).split(/\s+/)[0] || '';
// Hora de referência: a dos Ajustes; senão a média dos mentores que recebem por hora; senão 230
export function horaReferencia(cfg, cadastros = []) {
  if (Number(cfg.hora_referencia) > 0) return Number(cfg.hora_referencia);
  const v = cadastros.filter((c) => c.forma === 'hora' && Number(c.valor) > 0).map((c) => Number(c.valor));
  return v.length ? arred(v.reduce((a, x) => a + x, 0) / v.length) : 230;
}

// Viagem estimada de uma pessoa para um módulo presencial. modo: aviao (passagem + véspera e dia seguinte: 2 noites, 3 dias de
// refeição e transporte) | carro (km ida e volta × R$/km + 1 noite, 2 dias) | nao. pagaEmpresa = itens que a empresa paga
// ({ passagem, hotel, transporte }: true = sai da conta da Mentorei).
export function custoViagem({ modo = 'aviao', km = 0 } = {}, v = PADRAO_CUSTOS.viagem, pagaEmpresa = {}) {
  if (modo === 'nao') return { passagem: 0, hotel: 0, dias: 0, total: 0 };
  const aviao = modo !== 'carro';
  const passagem = pagaEmpresa.passagem ? 0 : aviao ? Number(v.passagem) : Number(km || 0) * Number(v.km);
  const hotel = pagaEmpresa.hotel ? 0 : Number(v.hotel) * Number(aviao ? v.noites_aviao : v.noites_carro);
  // refeição e transporte no local (o transporte some se a empresa paga; fica a refeição: metade da diária)
  const dias = Number(v.dia) * Number(aviao ? v.dias_aviao : v.dias_carro) * (pagaEmpresa.transporte ? 0.5 : 1);
  return { passagem: arred(passagem), hotel: arred(hotel), dias: arred(dias), total: arred(passagem + hotel + dias) };
}

// Margem de uma turma ou mentoria. receita = linhas do plano; reais = despesas lançadas; estimados = mentores parceiros ainda não
// pagos e viagens futuras; socias = horas das sócias (custo de oportunidade: elas recebem pela distribuição).
export function margem({ receita = 0, reais = 0, parceiros = 0, viagens = 0, socias = 0, pct = 0 }) {
  const imposto = impostoSobre(receita, pct);
  const semSocias = arred(receita - reais - parceiros - viagens - imposto);
  const comSocias = arred(semSocias - socias);
  const p = (v) => (receita ? Math.round(v / receita * 1000) / 10 : null);
  return { receita: arred(receita), reais: arred(reais), parceiros: arred(parceiros), viagens: arred(viagens), socias: arred(socias), imposto,
    sem_socias: semSocias, sem_socias_pct: p(semSocias), com_socias: comSocias, com_socias_pct: p(comSocias) };
}

// Preço para chegar à margem desejada: custos ÷ (1 − imposto − margem)
export function precoPara({ custos: c, pct = 0, alvo = 30 }) {
  const sobra = 1 - Number(pct || 0) / 100 - Number(alvo || 0) / 100;
  return sobra > 0 ? arred(Number(c || 0) / sobra) : null;
}

// Fechamento do mês como na aba "Precificação/distribuição" da planilha: faturamento − despesas − Simples − INSS − pró-labore
// das sócias = líquido; caixa da empresa (10%); o resto dividido entre as sócias pela participação. Cada sócia recebe o pró-labore
// dela + a parte − as despesas pessoais dela (na planilha, "Total a receber por sócia"; conferido com 09/2026 ao centavo).
// despesas = do mês (pela data); socias = [{ id, nome }].
export function fechamento({ faturado, despesas, socias = [], cfg = PADRAO_CUSTOS }) {
  const imp = despesas.filter((x) => x.categoria === 'impostos');
  const inss = soma(imp.filter((x) => /inss|gps|previd/i.test(`${x.descricao} ${x.observacoes || ''}`)), (x) => x.valor);
  const simples = arred(soma(imp, (x) => x.valor) - inss);
  const pessoais = despesas.filter((x) => x.categoria === 'socia');
  const gerais = soma(despesas.filter((x) => x.categoria !== 'impostos' && x.categoria !== 'socia' && x.categoria !== 'investimento'), (x) => x.valor);
  const pl = socias.map((s) => Number((cfg.pro_labore || {})[primeiroNome(s.nome)] || 0));
  const proLabore = arred(pl.reduce((a, x) => a + x, 0));
  const liquido = arred(Number(faturado || 0) - gerais - simples - inss - proLabore);
  const caixa = arred(Math.max(0, liquido) * Number(cfg.caixa_pct || 0) / 100);
  const distribuir = arred(liquido - caixa);
  const pcts = socias.map((s) => Number(cfg.participacao[primeiroNome(s.nome)] || 0));
  const totalPct = pcts.reduce((a, x) => a + x, 0) || 1;
  const partes = socias.map((s, i) => {
    const bruto = arred(distribuir * pcts[i] / totalPct);
    const pess = soma(pessoais.filter((x) => x.pessoa_id === s.id), (x) => x.valor);
    return { id: s.id, nome: s.nome, pct: pcts[i], pro_labore: pl[i], bruto, pessoais: pess, liquido: arred(pl[i] + bruto - pess) };
  });
  return { faturado: arred(faturado || 0), despesas: gerais, simples, inss, pro_labore: proLabore, liquido, caixa_pct: Number(cfg.caixa_pct || 0), caixa, distribuir, partes,
    pessoais_sem_socia: soma(pessoais.filter((x) => !socias.some((s) => s.id === x.pessoa_id)), (x) => x.valor) };
}

// Caixa dos próximos dias, semana a semana. movimentos = [{ dia, valor (+ entra / − sai), rotulo, tipo }]; os de antes de hoje
// (atrasados) contam na 1ª semana.
export function caixaPorSemana({ hoje, saldo = 0, movimentos = [], semanas = 13 }) {
  let atual = Number(saldo || 0);
  const out = [];
  for (let s = 0; s < semanas; s++) {
    const de = somarDias(hoje, s * 7), ate = somarDias(hoje, s * 7 + 6);
    const dentro = movimentos.filter((m) => (s === 0 ? m.dia <= ate : m.dia >= de && m.dia <= ate));
    const entra = soma(dentro.filter((m) => m.valor > 0), (m) => m.valor);
    const sai = soma(dentro.filter((m) => m.valor < 0), (m) => -m.valor);
    atual = arred(atual + entra - sai);
    out.push({ de, ate, entra, sai, saldo: atual, itens: dentro });
  }
  const menor = out.reduce((a, x) => (x.saldo < a.saldo ? x : a), out[0] || { saldo: atual });
  return { semanas: out, menor, final: atual };
}

// ---------- dias de pagamento (30/10, decisão dela: pagar 3 vezes ao mês, salvo o que for fora da curva) ----------
export const DIAS_PAGAMENTO = [5, 15, 25];
// base dos mentores parceiros sem cadastro (30/10, decisão dela: a mesma do Isaac na planilha, R$ 187 por hora)
export const BASE_ISAAC = { forma: 'hora', valor: 187 };
// Recado que a carga de 30/10 deixou no cadastro de cada mentor ("Valor provisório: a mesma base do Isaac… Conferir o combinado com
// o mentor."). 07/12/2026 (feedback da Cintia, com print): ela conferiu e salvou o cadastro de todos em 01/12 e o aviso "valor
// provisório" continuava no Conferir, porque a tela só olhava esse recado. Agora o valor é provisório só enquanto ninguém salvou o
// cadastro (conferido_em vazio); o recado some da tela e, no primeiro salvar, do banco.
const RECADO_PROVISORIO = /valor provis[oó]rio:[^]*?conferir o combinado com o mentor\.?/gi;
export const temRecadoProvisorio = (t) => /valor provis[oó]rio/i.test(t || '');
export const semRecadoProvisorio = (t) => String(t || '').replace(RECADO_PROVISORIO, '').replace(/[ \t]{2,}/g, ' ').trim();
// Situação do valor de um mentor parceiro: 'sem_cadastro' | 'provisorio' | 'sem_valor' | 'ok'. valoresCombinados = as linhas de
// fin_mentor_valores dele (quem não tem valor padrão mas tem o valor de cada turma está certo, como a Yngrid).
export function situacaoValorMentor(c, valoresCombinados = []) {
  if (!c) return 'sem_cadastro';
  if (temRecadoProvisorio(c.observacoes) && !c.conferido_em) return 'provisorio';
  if (c.valor == null && !valoresCombinados.some((v) => v.valor != null)) return 'sem_valor';
  return 'ok';
}
const diaDaSemana = (dia) => new Date(`${dia}T12:00:00Z`).getUTCDay();
export const diaUtil = (dia, feriado = () => null) => diaDaSemana(dia) % 6 !== 0 && !feriado(dia);
const ajustar = (dia, passo, feriado) => { let d = dia; while (!diaUtil(d, feriado)) d = somarDias(d, passo); return d; };
const slotsDoMes = (mes) => DIAS_PAGAMENTO.map((n) => `${mes}-${String(n).padStart(2, '0')}`);
// Próximo dia de pagamento (5, 15 ou 25) a partir de "desde" (inclusive); fim de semana ou feriado = dia útil seguinte
export function proximoPagamento(desde, feriado) {
  for (let k = 0; k < 3; k++) for (const s of slotsDoMes(somarMeses(desde.slice(0, 7), k))) if (s >= desde) return ajustar(s, 1, feriado);
  return null;
}
// Nota do mentor: entra no primeiro dia de pagamento que vier pelo menos 3 dias depois do envio e depois do fim do mês da nota
export function pagamentoDaNota({ enviadaEm, mesReferencia, feriado }) {
  const envio = diaDe(enviadaEm);
  const fimDoMes = somarDias(`${somarMeses(mesReferencia, 1)}-01`, -1);
  const pronta = [somarDias(envio, 3), somarDias(fimDoMes, 1)].sort().pop();
  return proximoPagamento(pronta, feriado);
}
// Conta com vencimento: paga no último dia de pagamento até o vencimento (se cair em fim de semana ou feriado, o dia útil antes)
export function pagamentoDaConta(vencimento, feriado) {
  const antes = [...slotsDoMes(somarMeses(vencimento.slice(0, 7), -1)), ...slotsDoMes(vencimento.slice(0, 7))].filter((s) => s <= vencimento);
  return ajustar(antes[antes.length - 1], -1, feriado);
}
// Os próximos n dias de pagamento a partir de hoje
export function proximosPagamentos(hoje, n = 6, feriado) {
  const out = [];
  let d = hoje;
  while (out.length < n) { const p = proximoPagamento(d, feriado); if (!out.includes(p)) out.push(p); d = somarDias(p, 1); }
  return out;
}

// Valor que a Juliana informou em 30/10/2026 (falta o extrato): vale até o primeiro lançamento de verdade
export const RESERVA_INICIAL = [{ id: 'informado-2026-10-30', data: '2026-10-30', tipo: 'saldo', valor: 62000, obs: 'Valor aproximado informado pela Juliana. Falta o extrato.', provisorio: true }];
export const TIPOS_RESERVA = { saldo: 'Saldo do extrato', aporte: 'Aporte (entrou)', resgate: 'Resgate (saiu)', rendimento: 'Rendimento' };
export function saldoReserva(lancamentos) {
  const lista = [...(lancamentos || [])].sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.em || '').localeCompare(String(b.em || '')));
  let saldo = null, data = null, ultimoExtrato = null;
  for (const l of lista) {
    const v = Number(l.valor || 0);
    if (l.tipo === 'saldo') { saldo = v; ultimoExtrato = l; } else saldo = (saldo || 0) + (l.tipo === 'resgate' ? -v : v);
    data = l.data;
  }
  return { saldo: saldo == null ? null : arred(saldo), data, ultimoExtrato };
}

// ---------- os dois CNPJs da Mentorei (11/11/2026, pedido da Juliana: "sempre separar os faturamentos por CNPJ") ----------
// Cada plano diz qual CNPJ emite a nota (fin_planos.emissor: principal | outro); a linha avulsa, sem plano, diz na própria linha
// (fin_receber.emissor, script 69). Os dados de cada CNPJ ficam em Ajustes (configuracoes.financeiro.cnpjs).
export const CHAVES_CNPJ = ['principal', 'outro'];
export const PADRAO_CNPJS = {
  principal: { apelido: 'FSK', nome: 'FSK Capital Intelectual Ltda.', cnpj: '30.589.703/0001-68', emite_por: 'Contabilizei', contas: 'Sicoob 74.479-4 · Unicred 87378' },
  outro: { apelido: 'Mentorei Treinamento', nome: 'Mentorei Treinamento em Desenvolvimento Profissional', cnpj: '61.077.391/0001-37', emite_por: '', contas: 'Sicoob 139.403-7 (Sicoob Mentorei)' },
};
export function cnpjs(config) {
  const salvos = (config && config.cnpjs) || {};
  const antigos = (config && config.emissores) || {};   // antes de 11/11 só havia o nome de onde a nota sai
  return Object.fromEntries(CHAVES_CNPJ.map((k) => {
    const c = { ...PADRAO_CNPJS[k], ...(salvos[k] || {}) };
    if (!salvos[k] && k === 'principal' && typeof antigos.principal === 'string' && antigos.principal) c.emite_por = antigos.principal;
    return [k, c];
  }));
}
export const cnpjDaLinha = (linha, plano) => (linha && linha.emissor) || (plano && plano.emissor) || 'principal';
export const rotuloCnpj = (c) => `${c.apelido || c.nome}${c.cnpj ? ` · CNPJ ${c.cnpj}` : ''}`;
// "Emitir por" no arquivo da contabilidade: razão social, CNPJ e onde a nota sai
export const emitirPor = (c) => [c.nome, c.cnpj && `CNPJ ${c.cnpj}`, c.emite_por && `(${c.emite_por})`].filter(Boolean).join(' ');
// Separa uma lista pelo CNPJ (na ordem principal, outro), só os grupos que têm algo
export function porCnpj(lista, chave) {
  const g = Object.fromEntries(CHAVES_CNPJ.map((k) => [k, []]));
  for (const x of lista) (g[chave(x)] || g.principal).push(x);
  return CHAVES_CNPJ.filter((k) => g[k].length).map((k) => [k, g[k]]);
}
