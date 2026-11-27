// Mensagens prontas e roteiros de ligação por tipo de contato (script 85, pedido da Juliana em 27/11/2026).
// Cada modelo de mensagem tem um "público": geral, cliente inativo, cooperativa (prospecção) ou retorno de proposta. Nas janelas
// de e-mail, WhatsApp e roteiro, os modelos do mesmo tipo do contato aparecem primeiro e o primeiro deles já vem escolhido.
// Os roteiros de ligação ficam em modelos_mensagem com canal 'ligacao'. Os 3 roteiros padrão também estão aqui no código: valem
// enquanto não houver um roteiro com o mesmo nome no banco (e antes de o banco aceitar o canal 'ligacao').
import { sb, esc, avisar, explicarErro } from '../base.js';
import { janela } from './agenda-dados.js';

export const PUBLICOS = { geral: 'Qualquer contato', inativo: 'Cliente inativo', prospeccao: 'Cooperativa (prospecção)', retorno: 'Retorno de proposta' };
export const CANAIS = { email: 'E-mail', whatsapp: 'WhatsApp', ligacao: 'Roteiro de ligação' };

// Para quem é a conversa: proposta na mesa = retorno; lista de clientes inativos = inativo; ainda em "A prospectar" = cooperativa.
export function publicoDe(o) {
  if (!o) return 'geral';
  if (o.etapa === 'proposta' || o.etapa === 'negociacao') return 'retorno';
  if (o.lista === 'Clientes inativos') return 'inativo';
  if (o.etapa === 'prospectar') return 'prospeccao';
  return 'geral';
}

// O modelo que já vem escolhido: o primeiro do mesmo público; sem público certo, o da mesma etapa.
export function escolherModelo(ms, o) {
  const p = publicoDe(o);
  if (p !== 'geral') { const m = ms.find((x) => x.publico === p); if (m) return m; }
  return ms.find((x) => (x.publico || 'geral') === 'geral' && x.etapa && o && x.etapa === o.etapa) || null;
}

export function opcoesModelos(ms, o, selecionado = '') {
  const p = publicoDe(o);
  const opt = (m) => `<option value="${m.id}"${m.id === selecionado ? ' selected' : ''}>${esc(m.nome)}</option>`;
  const ind = p === 'geral' ? [] : ms.filter((m) => m.publico === p);
  const outros = ms.filter((m) => !ind.includes(m));
  return `<option value="">Escrever do zero</option>${ind.length ? `<optgroup label="Indicados para este contato (${PUBLICOS[p].toLowerCase()})">${ind.map(opt).join('')}</optgroup><optgroup label="Outros modelos">${outros.map(opt).join('')}</optgroup>` : outros.map(opt).join('')}`;
}

export const ROTEIROS_PADRAO = [
  { id: 'padrao-inativo', padrao: true, nome: 'Cliente inativo: roteiro da ligação', canal: 'ligacao', etapa: 'prospectar', publico: 'inativo', ordem: 22, texto: `OBJETIVO: reconectar com quem já comprou e marcar uma conversa de 20 minutos.

1. ABERTURA (até 20 segundos)
"Olá, {contato}, tudo bem? Aqui é {responsavel}, da Mentorei. Já fizemos trabalhos juntos com a {empresa}. Você tem 2 minutinhos agora?"
Se não puder: "Sem problema! Qual o melhor dia e horário para eu te ligar?" Marque no 📅 Próximo passo.

2. RECONECTAR
"Como foi para vocês o trabalho que fizemos? O que ficou de bom para as lideranças e para a equipe?"
Ouça e anote. Se quem contratou saiu da empresa: "Quem cuida hoje do desenvolvimento das pessoas aí?"

3. ENTENDER O MOMENTO (escolha 2 ou 3 perguntas)
• "Quais são os maiores desafios das lideranças hoje?"
• "Vocês já estão planejando os treinamentos de 2027?"
• "Tem algum grupo que precisa de atenção agora: gerentes, líderes novos, sucessão?"
• "Quem participa da decisão e quando o orçamento é aprovado?"

4. PRÓXIMO PASSO
"Faz sentido marcarmos uma conversa de 20 minutos, com calma, para eu entender melhor e mostrar o que temos de novo?"
Combine dia e hora ali mesmo e mande o convite.

5. SE DISSER QUE AGORA NÃO
"Entendo. Quando seria um bom momento para voltarmos a conversar?" Anote o motivo e use ⏭ Adiar com a data combinada.

DEPOIS DA LIGAÇÃO: registre no 📞 Liguei o que a pessoa disse e o próximo passo.` },
  { id: 'padrao-prospeccao', padrao: true, nome: 'Cooperativa: roteiro da ligação', canal: 'ligacao', etapa: 'prospectar', publico: 'prospeccao', ordem: 32, texto: `OBJETIVO: descobrir quem cuida do desenvolvimento de pessoas e marcar uma conversa de 20 minutos. Não é para vender pelo telefone.

1. NA RECEPÇÃO OU NA CENTRAL
"Bom dia! Aqui é {responsavel}, da Mentorei. Quem cuida dos treinamentos e do desenvolvimento das lideranças aí na {empresa}? É o RH, a gestão de pessoas ou a diretoria?"
Anote nome, cargo, e-mail e WhatsApp. Peça para transferir.

2. COM A PESSOA CERTA (até 30 segundos)
"Oi, {contato}, tudo bem? Aqui é {responsavel}, da Mentorei. Trabalhamos com cooperativas de crédito de vários sistemas no desenvolvimento de lideranças, gerentes e equipes. Posso te fazer duas perguntas rápidas?"

3. PERGUNTAS (escolha 2 ou 3)
• "Como vocês desenvolvem as lideranças hoje? Tem algum programa em andamento?"
• "Qual é o desafio que mais aparece com os gerentes e líderes?"
• "Vocês já planejaram os treinamentos do próximo ano? Quando o orçamento é definido?"
• "Vocês usam os recursos do Sescoop para os treinamentos?"

4. PRÓXIMO PASSO
"Pelo que você contou, acho que vale uma conversa de 20 minutos para eu entender melhor e mostrar como trabalhamos. Qual dia fica bom: terça ou quinta?"
Marque e mande o convite.

5. SE PEDIR MATERIAL
"Claro! Te mando por e-mail agora. E já deixo combinado: posso te ligar na semana que vem para saber o que achou?" Marque o 📅 Próximo passo.

6. SE NÃO TIVER INTERESSE
Pergunte o motivo com calma e anote. Se a cooperativa não tem perfil para a Mentorei, use ⏭ Adiar e tire da lista.

DEPOIS DA LIGAÇÃO: registre no 📞 Liguei com quem falou (nome, cargo, e-mail e WhatsApp).` },
  { id: 'padrao-retorno', padrao: true, nome: 'Retorno da proposta: roteiro da ligação', canal: 'ligacao', etapa: 'proposta', publico: 'retorno', ordem: 42, texto: `OBJETIVO: saber em que pé está a decisão, tirar dúvidas e sair com um próximo passo com data.

1. ABERTURA
"Oi, {contato}, tudo bem? Aqui é {responsavel}, da Mentorei. Estou ligando sobre a proposta que mandamos para a {empresa}. Você conseguiu olhar?"

2. SE AINDA NÃO VIU
"Sem problema! Quer que eu te explique os pontos principais em 5 minutos agora, ou prefere marcar um horário?"

3. SE JÁ VIU (perguntas)
• "O que você achou? O que mais fez sentido para vocês?"
• "Ficou alguma dúvida sobre formato, datas ou investimento?"
• "Quem mais participa da decisão? Essas pessoas já viram a proposta?"
• "Qual é o prazo de vocês para decidir e começar?"

4. SE A DÚVIDA FOR O PREÇO
"Entendo. O que pesa mais: o valor total ou a forma de pagamento? Podemos ajustar o número de encontros, o formato (online ou presencial) ou dividir em etapas."
Não dê desconto na hora: combine de voltar com uma nova versão.

5. SE FOR O MOMENTO
"Faz sentido. Quando seria o momento certo? Posso te procurar nessa data?" Marque o 📅 Próximo passo.

6. PARA FECHAR A LIGAÇÃO
Saia sempre com um próximo passo com data: reunião com quem decide, nova versão da proposta ou o dia da resposta.

DEPOIS DA LIGAÇÃO: registre no 📞 Liguei e marque o próximo passo. Se fechar, mova para Fechado; se perder, escolha o motivo.` },
];

// Modelos de um canal, na ordem; nos roteiros entram também os padrão que ainda não estão no banco.
export async function modelosDoCanal(canal) {
  const { data } = await sb.from('modelos_mensagem').select('*').eq('canal', canal).order('ordem');
  const ms = data || [];
  if (canal !== 'ligacao') return ms;
  return [...ms, ...ROTEIROS_PADRAO.filter((p) => !ms.some((m) => m.nome === p.nome))].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
}

// Janela do roteiro: escolhe o roteiro (o do tipo do contato já vem) e mostra o texto com os nomes trocados.
export async function janelaRoteiro(ctx, o, contatos, aoLiguei) {
  const { preencher } = await import('./vendas.js');
  const ms = await modelosDoCanal('ligacao');
  const ini = escolherModelo(ms, o) || ms[0];
  const comNome = contatos.filter((c) => c.nome);
  const principal = comNome.find((c) => c.id === o.contato_id) || comNome[0] || null;
  const fones = [o.empresa && o.empresa.telefone ? `📞 <a href="tel:${esc(String(o.empresa.telefone).replace(/\D/g, ''))}">${esc(o.empresa.telefone)}</a> (empresa)` : '',
    ...comNome.filter((c) => c.whatsapp).map((c) => `📱 <a href="tel:${esc(String(c.whatsapp).replace(/\D/g, ''))}">${esc(c.whatsapp)}</a> (${esc(c.nome)})`)].filter(Boolean);
  const html = `<div class="grade" style="gap:12px">
    <div class="grade g2" style="gap:10px">
      <div class="campo"><label for="rt-modelo">Roteiro</label><select id="rt-modelo">${opcoesModelos(ms, o, ini ? ini.id : '').replace('<option value="">Escrever do zero</option>', '')}</select></div>
      <div class="campo"><label for="rt-com">Com quem você vai falar</label><select id="rt-com"><option value="">Ainda não sei o nome</option>${comNome.map((c) => `<option value="${c.id}"${principal && c.id === principal.id ? ' selected' : ''}>${esc(c.nome)}${c.cargo ? ` (${esc(c.cargo)})` : ''}</option>`).join('')}</select></div></div>
    ${fones.length ? `<p class="peq">${fones.join(' · ')}</p>` : ''}
    <div class="cartao" id="rt-texto" style="white-space:pre-wrap;line-height:1.6;max-height:56vh;overflow:auto;background:var(--faixa)"></div>
    <div class="linha">${aoLiguei ? '<button class="btn pri" type="button" id="rt-liguei">📞 Registrar como foi a ligação</button>' : ''}<button class="btn" type="button" data-fechar>Fechar</button>
      <span class="peq apagado">Para mudar os roteiros: Vendas › Modelos de mensagem.</span></div></div>`;
  const j = janela(`📋 Roteiro da ligação · ${(o.empresa && o.empresa.nome) || ''}`, html, { largura: 760 });
  const q = (s) => j.corpo.querySelector(s);
  const desenhar = () => {
    const m = ms.find((x) => x.id === q('#rt-modelo').value) || ini;
    const c = comNome.find((x) => x.id === q('#rt-com').value) || null;
    q('#rt-texto').textContent = m ? preencher(m.texto, o, c, ctx).replace(/\{contato\}/g, '') : 'Nenhum roteiro cadastrado.';
  };
  q('#rt-modelo').addEventListener('input', desenhar);
  q('#rt-com').addEventListener('input', desenhar);
  q('#rt-liguei')?.addEventListener('click', () => { j.fechar(); aoLiguei(); });
  desenhar();
}

// Salvar um modelo: antes de o banco aceitar roteiros (script 85 completo), avisa em vez de dar erro técnico.
export async function salvarModelo(id, corpo, ordem) {
  const r = id && !String(id).startsWith('padrao-') ? await sb.from('modelos_mensagem').update(corpo).eq('id', id) : await sb.from('modelos_mensagem').insert({ ...corpo, ordem });
  if (r.error && /canal_check|publico/.test(r.error.message || '')) { avisar('Para guardar roteiros de ligação, falta um passo no banco (script 85). Peça ao Claude para terminar.', true); return false; }
  if (r.error) { avisar(explicarErro(r.error), true); return false; }
  return true;
}
