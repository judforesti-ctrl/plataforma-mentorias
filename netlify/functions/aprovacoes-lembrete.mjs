// De hora em hora (minuto 17): avisos das aprovações que ficaram para trás e, das 8h às 20h de Brasília, o lembrete de 1 dia antes
// do prazo e a mensagem de "travado esperando a sua resposta" quando o prazo passa, só para quem ainda não respondeu.
import { rodarLembretes } from '../lib/aprovacoes.mjs';

export const config = { schedule: '17 * * * *' };

export default async () => {
  try {
    const r = await rodarLembretes();
    return new Response(JSON.stringify(r));
  } catch (e) {
    // sem o script 97 as tabelas não existem: não faz nada
    return new Response(`Aprovações: ${e && e.message ? e.message : e}`);
  }
};
