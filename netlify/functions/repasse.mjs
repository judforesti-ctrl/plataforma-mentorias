// Passar um cliente para outra pessoa do time (script 103): e-mail para quem vai receber.
//  avisar  { lote }  depois que a tela pede o repasse (rpc pedir_repasse), manda UM e-mail para quem recebe com os clientes do pedido,
//                    o recado e o botão para o Meu dia. Só quem pediu dispara; cada pedido avisa uma vez (repasses.avisado_em).
// O repasse em si (criar, aceitar, não aceitar, desistir) é feito pelas funções do banco, com o login de quem usa a tela.
import { json, supa, quemPede, SITE } from '../lib/google.mjs';
import { enviarEmail, modeloEmail, emailReal } from '../lib/email.mjs';

export const config = { path: '/api/repasse', method: 'POST' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ETAPA = { prospectar: 'A prospectar', novo: 'Contato novo', contato: 'Primeiro contato feito', reuniao: 'Reunião marcada', apresentacao: 'Apresentação feita',
  proposta: 'Proposta enviada', negociacao: 'Negociação', fechado: 'Fechado', perdido: 'Perdido' };
const primeiro = (n) => String(n || '').split(' ')[0];
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default async (req) => {
  const eu = await quemPede(req);
  if (!eu) return json({ ok: false, mensagem: 'Entre de novo na plataforma.' }, 401);
  if (eu.papel !== 'admin') return json({ ok: false, mensagem: 'Só a administração passa clientes.' }, 403);
  let b = {};
  try { b = await req.json(); } catch (_) { b = {}; }
  if (b.acao !== 'avisar' || !UUID.test(String(b.lote || ''))) return json({ ok: false, mensagem: 'Pedido desconhecido.' }, 400);

  const r = await supa(`/rest/v1/repasses?lote=eq.${b.lote}&situacao=eq.pendente&avisado_em=is.null&select=*`);
  const lista = r.ok && Array.isArray(r.dados) ? r.dados : [];
  if (!lista.length) return json({ ok: true, enviado: false, mensagem: 'nada para avisar' });
  if (lista.some((x) => x.pedido_por !== eu.id)) return json({ ok: false, mensagem: 'Só quem pediu o repasse manda o aviso.' }, 403);

  const p = await supa(`/rest/v1/perfis?id=eq.${lista[0].para_id}&ativo=eq.true&select=id,nome,email`);
  const pessoa = p.ok && Array.isArray(p.dados) && p.dados[0];
  if (!pessoa || !emailReal(pessoa.email)) return json({ ok: true, enviado: false, mensagem: 'a pessoa não tem e-mail cadastrado' });

  const ops = await supa(`/rest/v1/oportunidades?id=in.(${lista.map((x) => x.oportunidade_id).join(',')})&select=id,titulo,etapa,proximo_contato_em,proximo_contato_obs,empresa:empresas(nome)`);
  const linhas = (ops.ok && Array.isArray(ops.dados) ? ops.dados : []).map((o) => ({
    texto: (o.empresa && o.empresa.nome) || o.titulo || 'Cliente',
    link: `${SITE}/app.html#/vendas/oportunidade/${o.id}`,
    detalhe: [o.titulo, ETAPA[o.etapa], o.proximo_contato_em ? `próximo contato ${quando(o.proximo_contato_em)}${o.proximo_contato_obs ? `: ${o.proximo_contato_obs}` : ''}` : ''].filter(Boolean).join(' · '),
  }));
  const n = lista.length;
  const nEmp = new Set(lista.map((x) => x.empresa_id || x.oportunidade_id)).size;
  const recado = lista[0].recado;
  const e = modeloEmail({
    assunto: nEmp === 1 ? `${primeiro(eu.nome)} passou um cliente para você${n > 1 ? ` (${n} oportunidades)` : ''}` : `${primeiro(eu.nome)} passou ${nEmp} clientes para você`,
    titulo: nEmp === 1 ? 'Um cliente novo para a sua carteira' : `${nEmp} clientes novos para a sua carteira`,
    blocos: [
      { p: `Olá, ${primeiro(pessoa.nome)}! ${eu.nome} passou ${nEmp === 1 ? 'este cliente' : 'estes clientes'} para você na área comercial da plataforma.` },
      { links: linhas },
      ...(recado ? [{ titulo: `Recado de ${primeiro(eu.nome)}` }, { p: recado }] : []),
      { botao: { texto: 'Abrir o Meu dia e aceitar', link: `${SITE}/app.html#/vendas/hoje` } },
      { nota: `${n === 1 ? 'O cliente já está' : 'Os clientes já estão'} na sua agenda e no seu Meu dia. Ao aceitar, ${n === 1 ? 'ele passa' : 'eles passam'} para a sua carteira e ${n === 1 ? 'sai' : 'saem'} da lista de ${primeiro(eu.nome)}. Se não for com você, clique em "Não aceitar" e ${n === 1 ? 'ele continua' : 'eles continuam'} com quem estava.` },
    ],
  });
  const env = await enviarEmail({ para: [{ email: pessoa.email, name: pessoa.nome }], assunto: e.assunto, html: e.html, texto: e.texto });
  if (env.enviado) await supa(`/rest/v1/repasses?lote=eq.${b.lote}&avisado_em=is.null`, { metodo: 'PATCH', prefer: 'return=minimal', corpo: { avisado_em: new Date().toISOString() } });
  return json({ ok: true, enviado: !!env.enviado, mensagem: env.enviado ? '' : env.mensagem || '' });
};
