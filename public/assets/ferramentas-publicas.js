// Ferramentas abertas ao público (QR code, link da bio): o código da página (pasta em public/ferramentas/) → o nome que aparece
// em Vendas › Pessoa física (pessoas_fisicas.ferramentas). Um lugar só, usado por:
// - netlify/functions/contato-ferramenta.mjs (grava o contato de quem preencheu);
// - funis de e-mail (funis-regras.js `ferramentaDoEmail`): e-mail que leva a uma ferramenta que a pessoa já fez é pulado
//   (pedido dela, 16/12/2026: "uma ferramenta nova por semana, sem mandar repetida").
// Sem DOM e sem banco.

export const FERRAMENTAS_PUBLICAS = {
  'roda-profissional-futuro': 'Roda do Profissional do Futuro',
  'voce-e-assertivo': 'Você é Assertivo?',
  'qual-e-o-seu-canal': 'Qual é o seu canal?',
  'roda-do-comunicador': 'Roda do Comunicador Influente',
  'meu-proximo-passo': 'Plano de Ação: Meu Próximo Passo',
  'gatilho-reacao-escolha': 'Gatilho–Reação–Escolha',
  'escada-da-delegacao': 'Escada da Delegação',
  'roda-da-diplomacia': 'Roda da Diplomacia',
  'swot-do-time': 'SWOT do Time',
  'roda-da-vida': 'Roda da Vida',
  'perfil-de-lider': 'Qual é o seu perfil de líder?',
  // o Radar da Liderança é outro site: a função radar-enviar de lá manda o contato para cá com este código
  'radar-da-lideranca': 'Radar da Liderança',
};

// Endereço de uma ferramenta da plataforma → o nome dela (ou null). Aceita o link completo, com ?parâmetros, ou só o caminho.
export function ferramentaDoLink(link) {
  const m = String(link || '').match(/\/ferramentas\/([a-z0-9-]+)(?:\/|[?#]|$)/i);
  return (m && FERRAMENTAS_PUBLICAS[m[1].toLowerCase()]) || null;
}

// Todas as ferramentas diferentes citadas por links num texto (corpo do e-mail ou HTML), na ordem em que aparecem.
export function ferramentasDoTexto(texto) {
  const achadas = [];
  const re = /\/ferramentas\/([a-z0-9-]+)(?:\/|[?#)"'\s]|$)/gi;
  let m;
  while ((m = re.exec(String(texto || '')))) {
    const nome = FERRAMENTAS_PUBLICAS[m[1].toLowerCase()];
    if (nome && !achadas.includes(nome)) achadas.push(nome);
  }
  return achadas;
}
