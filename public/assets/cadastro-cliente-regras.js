// Cadastro completo do cliente (script 92, pedidos da Viviane, 16/12/2026: "formulário de cadastro do cliente para
// preenchermos ou para solicitarmos o preenchimento por parte do cliente, a fim de termos base de dados para análises" e
// "listar todos os clientes da base e atualizar os cadastros"). Sem tela e sem banco: usado pela tela da equipe
// (telas/clientes.js) e pela página que o cliente abre pelo link (cadastro.html). As chaves são as mesmas de
// cadastro_cliente_chaves() no script 92.

export const SISTEMAS_COOP = ['Sicoob', 'Sicredi', 'Cresol', 'Unicred', 'Uniprime', 'Ailos', 'Outro sistema', 'Não é cooperativa'];
export const SEGMENTOS = [
  'Cooperativa de crédito', 'Cooperativa agropecuária', 'Cooperativa de saúde', 'Outras cooperativas',
  'Sistema S e cooperativismo (Sescoop, OCB, Sebrae)', 'Agronegócio', 'Indústria', 'Comércio e varejo', 'Rede de franquias', 'Serviços financeiros',
  'Tecnologia', 'Saúde', 'Educação', 'Construção e imobiliário', 'Logística e transporte', 'Serviços', 'Associações e terceiro setor',
  'Setor público', 'Pessoa física', 'Outro',
];
export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
export const TIPOS = [['cooperativa', 'Cooperativa'], ['empresa', 'Empresa'], ['outro', 'Outro (associação, órgão público, pessoa física)']];
export const QUEM_PAGA = [['empresa', 'A própria empresa'], ['sescoop', 'O Sescoop do estado'], ['outro', 'Outra instituição']];

// Grupos e campos do formulário. col = coluna de "empresas" (o resto vai em empresa_cadastro.dados).
// essencial = entra na conta de "cadastro completo".
export const GRUPOS = [
  { id: 'empresa', titulo: 'Dados da empresa', campos: [
    // 17/12/2026 (Viviane): "os clientes devem ser cadastrados pela razão social que vai constar na NF e devem ter um nome fantasia".
    // O nome fantasia é o nome da empresa nas listas e relatórios (empresas.nome); a razão social é a da nota (empresas.razao_social).
    { k: 'razao_social', rotulo: 'Razão social (exatamente como sai na nota fiscal)', col: true, essencial: true, largo: true },
    { k: 'nome_fantasia', rotulo: 'Nome fantasia (o nome curto que aparece nas listas e relatórios)', essencial: true },
    { k: 'cnpj', rotulo: 'CNPJ', col: true, essencial: true, tipo: 'cnpj' },
    { k: 'inscricao_municipal', rotulo: 'Inscrição municipal' },
    { k: 'inscricao_estadual', rotulo: 'Inscrição estadual' },
    { k: 'telefone', rotulo: 'Telefone geral', col: true, tipo: 'tel' },
    { k: 'email', rotulo: 'E-mail geral', col: true, tipo: 'email' },
    { k: 'site', rotulo: 'Site', col: true },
  ] },
  { id: 'endereco', titulo: 'Endereço', campos: [
    { k: 'cep', rotulo: 'CEP', col: true, tipo: 'cep' },
    { k: 'logradouro', rotulo: 'Rua / avenida', largo: true },
    { k: 'numero', rotulo: 'Número' },
    { k: 'complemento', rotulo: 'Complemento' },
    { k: 'bairro', rotulo: 'Bairro' },
    { k: 'cidade', rotulo: 'Cidade', col: true, essencial: true },
    { k: 'uf', rotulo: 'Estado (UF)', col: true, essencial: true, opcoes: UFS.map((u) => [u, u]) },
  ] },
  { id: 'perfil', titulo: 'Perfil da instituição', campos: [
    { k: 'tipo', rotulo: 'Tipo', col: true, essencial: true, opcoes: TIPOS },
    { k: 'sistema', rotulo: 'Sistema cooperativo', col: true, opcoes: SISTEMAS_COOP.map((s) => [s, s]), so: 'cooperativa' },
    { k: 'central', rotulo: 'Central', col: true, so: 'cooperativa' },
    { k: 'segmento', rotulo: 'Segmento de mercado', col: true, essencial: true, opcoes: SEGMENTOS.map((s) => [s, s]) },
    { k: 'colaboradores', rotulo: 'Quantos colaboradores', tipo: 'numero' },
    { k: 'unidades', rotulo: 'Quantas agências ou unidades', tipo: 'numero' },
    { k: 'cooperados', rotulo: 'Quantos cooperados', tipo: 'numero', so: 'cooperativa' },
  ] },
  { id: 'contatos', titulo: 'Pessoas de contato', campos: [
    { k: 'rh_nome', rotulo: 'RH / T&D · nome', essencial: true }, { k: 'rh_cargo', rotulo: 'RH / T&D · cargo' },
    { k: 'rh_email', rotulo: 'RH / T&D · e-mail', tipo: 'email', essencial: true }, { k: 'rh_whatsapp', rotulo: 'RH / T&D · WhatsApp', tipo: 'tel' },
    { k: 'fin_nome', rotulo: 'Financeiro · nome', essencial: true }, { k: 'fin_cargo', rotulo: 'Financeiro · cargo' },
    { k: 'fin_email', rotulo: 'Financeiro · e-mail', tipo: 'email' }, { k: 'fin_whatsapp', rotulo: 'Financeiro · WhatsApp', tipo: 'tel' },
    { k: 'dec_nome', rotulo: 'Quem decide (diretor/gestor) · nome' }, { k: 'dec_cargo', rotulo: 'Quem decide · cargo' },
    { k: 'dec_email', rotulo: 'Quem decide · e-mail', tipo: 'email' }, { k: 'dec_whatsapp', rotulo: 'Quem decide · WhatsApp', tipo: 'tel' },
  ] },
  { id: 'nota', titulo: 'Nota fiscal e pagamento', campos: [
    { k: 'quem_paga', rotulo: 'Quem paga os treinamentos', opcoes: QUEM_PAGA },
    { k: 'pagador_nome', rotulo: 'Nome de quem paga (se não for a empresa)', so: 'pagador' },
    { k: 'pagador_cnpj', rotulo: 'CNPJ de quem paga', tipo: 'cnpj', so: 'pagador' },
    { k: 'email_nota', rotulo: 'E-mail para receber a nota fiscal', tipo: 'email', essencial: true },
    { k: 'prazo_pagamento', rotulo: 'Prazo de pagamento (dias depois da nota)', tipo: 'numero' },
    { k: 'retencoes', rotulo: 'Retém impostos na nota? (ISS, IR...)' },
    { k: 'exigencias_nota', rotulo: 'Exigências para a nota (pedido de compra, cadastro de fornecedor, data de corte...)', area: true, largo: true },
  ] },
  { id: 'obs', titulo: 'Observações', campos: [{ k: 'obs', rotulo: 'Algo mais que devemos saber', area: true, largo: true }] },
];
export const CAMPOS = GRUPOS.flatMap((g) => g.campos);
export const CHAVES = CAMPOS.map((c) => c.k);
export const COLUNAS = CAMPOS.filter((c) => c.col).map((c) => c.k);
const limpo = (v) => (v == null ? '' : String(v).trim());

// O que se sabe hoje: colunas da empresa + dados do cadastro (o endereço da empresa vira "Rua" se ainda não houver)
export function valoresAtuais(empresa = {}, cadastro = null) {
  const v = {};
  for (const k of COLUNAS) if (limpo(empresa[k])) v[k] = limpo(empresa[k]);
  const dados = (cadastro && cadastro.dados) || {};
  for (const k of CHAVES) if (!COLUNAS.includes(k) && limpo(dados[k])) v[k] = limpo(dados[k]);
  // o nome fantasia é o nome da empresa na plataforma ("Cliente sem nome (nota N)" não conta)
  if (limpo(empresa.nome) && !/^cliente sem nome/i.test(limpo(empresa.nome))) v.nome_fantasia = limpo(empresa.nome);
  if (!v.logradouro && limpo(empresa.endereco)) v.logradouro = limpo(empresa.endereco);
  return v;
}
// Diferenças que o cliente mandou pelo link: { k: { antes, cliente } } (só o que mudou)
export function diferencasDoCliente(atuais, clienteDados) {
  const out = {};
  for (const k of CHAVES) {
    const c = limpo((clienteDados || {})[k]);
    if (c && c !== limpo(atuais[k])) out[k] = { antes: limpo(atuais[k]), cliente: c };
  }
  return out;
}
// Separa o que vai para "empresas" e o que vai para empresa_cadastro.dados; endereco = rua, número - complemento - bairro
export function separar(valores) {
  const empresa = {}, dados = {};
  for (const k of CHAVES) {
    const v = limpo(valores[k]);
    if (COLUNAS.includes(k)) empresa[k] = v || null; else if (v) dados[k] = v;
  }
  if (limpo(valores.nome_fantasia)) { empresa.nome = limpo(valores.nome_fantasia); delete dados.nome_fantasia; }
  if (empresa.uf) empresa.uf = empresa.uf.toUpperCase().slice(0, 2);
  if (empresa.email) empresa.email = empresa.email.toLowerCase();
  const rua = [dados.logradouro, dados.numero].filter(Boolean).join(', ');
  const endereco = [rua, dados.complemento, dados.bairro].filter(Boolean).join(' - ');
  if (endereco) empresa.endereco = endereco;
  return { empresa, dados };
}
// Quanto do cadastro está completo (só os essenciais; sistema só para cooperativa) e o que falta
export function completude(valores) {
  const ess = CAMPOS.filter((c) => c.essencial);
  if (valores.tipo === 'cooperativa') ess.push(CAMPOS.find((c) => c.k === 'sistema'));
  const faltam = ess.filter((c) => !limpo(valores[c.k]));
  return { pct: Math.round(((ess.length - faltam.length) / ess.length) * 100), faltam: faltam.map((c) => c.rotulo.replace(/ \(.*\)$/, '')) };
}
export const nomeCampo = (k) => (CAMPOS.find((c) => c.k === k) || { rotulo: k }).rotulo;
// Campo aparece? (sistema/central/cooperados só para cooperativa; nome e CNPJ de quem paga só se não for a empresa)
export function mostra(c, valores) {
  if (c.so === 'cooperativa') return !valores.tipo || valores.tipo === 'cooperativa';
  if (c.so === 'pagador') return !!valores.quem_paga && valores.quem_paga !== 'empresa';
  return true;
}
// Mensagem pronta para mandar o link ao cliente (WhatsApp ou e-mail)
export function mensagemDoLink({ empresa, link, contato = '' }) {
  return `Olá${contato ? `, ${contato.split(/\s+/)[0]}` : ''}! Tudo bem? Aqui é da Mentorei.\n\nPara deixarmos o cadastro da ${empresa} em dia (nota fiscal, contatos e dados da instituição), você pode conferir e completar neste formulário? Leva uns 5 minutos:\n${link}\n\nMuito obrigada!`;
}
