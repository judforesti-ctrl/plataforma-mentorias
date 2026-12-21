// "Qual é o seu perfil de líder?" (MNT-LID-11) aberto ao público. Três pedidos, nenhum com as 60 respostas:
// GET  /api/perfil-lider?t=<turma>                → {ok, turma, empresa}: nome da turma do link (para a tela e para a cópia ao RH)
// POST /api/perfil-lider {acao:'laudo', nome, email, r}  → manda o laudo para o e-mail de quem respondeu (Brevo, conta principal)
// POST /api/perfil-lider {acao:'copia', nome, email, whatsapp, cargo, empresa, r, mentorei, rh, t, aovivo}
//      → grava (ou atualiza, ou tira) a cópia do resultado em perfis_lider (script 111). Só se a pessoa marcou.
// "r" = as 5 porcentagens (ex.: 62-71-45-80-30); "g" = f | m | n (nome e ilustração); o laudo é montado na hora por perfil-lider-regras.js.
// Laudo e cópia só para quem acabou de deixar o contato pela ferramenta (Vendas › Pessoa física, últimas 6 horas):
// ninguém usa a função para mandar e-mail a um endereço qualquer nem para encher a tabela.
import { json, supa, SITE } from '../lib/google.mjs';
import { enviarEmail, modeloEmail } from '../lib/email.mjs';
import { laudo, lerCodigo, codigo, linhaEixo, lerGenero, AVISO } from '../../public/assets/perfil-lider-regras.js';

export const config = { path: '/api/perfil-lider', method: ['GET', 'POST'] };

const FERRAMENTA = 'Qual é o seu perfil de líder?';
const JANELA_MS = 6 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

async function turmaDoLink(t) {
  if (!UUID.test(String(t || ''))) return null;
  const r = await supa(`/rest/v1/turmas?id=eq.${t}&select=id,nome,empresa_id,empresa:empresas(nome)`);
  const x = r.ok && Array.isArray(r.dados) ? r.dados[0] : null;
  return x ? { id: x.id, nome: x.nome || '', empresa_id: x.empresa_id, empresa: (x.empresa && x.empresa.nome) || '' } : null;
}

async function contatoRecente(email) {
  const r = await supa(`/rest/v1/pessoas_fisicas?select=nome,ferramentas,ultimo_em&email=eq.${encodeURIComponent(email)}`);
  const p = r.ok && Array.isArray(r.dados) ? r.dados[0] : null;
  if (!r.ok) console.error('perfil-lider', r.status, JSON.stringify(r.dados).slice(0, 300));
  return p && (p.ferramentas || []).includes(FERRAMENTA) && Date.now() - new Date(p.ultimo_em).getTime() <= JANELA_MS ? p : null;
}

export default async (req) => {
  if (req.method === 'GET') {
    const t = await turmaDoLink(new URL(req.url).searchParams.get('t'));
    return t ? json({ ok: true, turma: t.nome, empresa: t.empresa }) : json({ mensagem: 'Turma não encontrada.' }, 404);
  }
  let c = {};
  try { c = await req.json(); } catch (_) { return json({ mensagem: 'Pedido inválido.' }, 400); }
  const email = texto(c.email, 160).toLowerCase(), nome = texto(c.nome, 120);
  const pcts = lerCodigo(c.r);
  if (!pcts) return json({ mensagem: 'Resultado inválido.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ mensagem: 'Confira o e-mail.' }, 400);
  const p = await contatoRecente(email);
  if (!p) return json({ mensagem: 'Não encontramos o seu cadastro. Volte e confira os seus dados.' }, 403);
  const g = lerGenero(c.g);
  const L = laudo(pcts, { genero: g });

  if (c.acao === 'laudo') {
    const primeiro = (nome || p.nome || '').split(' ')[0];
    const m = modeloEmail({
      assunto: `Seu perfil de líder: ${L.tipo} · ${L.nome}`,
      titulo: `${primeiro ? `${primeiro}, o` : 'O'} seu perfil de líder é ${L.tipo} · ${L.nome}`,
      blocos: [
        { imagem: { url: `${SITE}${L.img}`, alt: `Ilustração do perfil ${L.tipo}, ${L.nome}`, largura: 220 } },
        { p: `${L.perfil.frase} Você faz parte do grupo dos ${L.familia.nome} (${L.familia.letras}): ${L.familia.texto.charAt(0).toLowerCase()}${L.familia.texto.slice(1)}` },
        { titulo: 'As suas 4 letras' }, { lista: [...L.letras.map(linhaEixo), `Termômetro da pressão: ${linhaEixo(L.termometro).split(': ')[1]}`] },
        { titulo: 'Pontos de atenção para líderes' }, { lista: L.atencao.map((a) => `${a.titulo}. Para treinar: ${a.treinar}`) },
        { titulo: 'Plano de 30 dias' }, { lista: L.plano.map((x) => `${x.quando}: ${x.texto}`) },
        { botao: { texto: 'Abrir o laudo completo', link: `${SITE}/ferramentas/perfil-de-lider/?r=${codigo(pcts)}${g !== 'n' ? `&g=${g}` : ''}` } },
        { nota: AVISO },
      ],
      rodape: 'Você recebeu este e-mail porque respondeu "Qual é o seu perfil de líder?", da Mentorei. As suas respostas não ficam guardadas: o laudo foi montado só para este envio.',
    });
    const e = await enviarEmail({ para: [{ email, name: nome || p.nome }], assunto: m.assunto, html: m.html, texto: m.texto });
    if (!e.enviado) { console.error('perfil-lider laudo', e.mensagem); return json({ mensagem: 'Não conseguimos enviar o e-mail agora.' }, 502); }
    return json({ ok: true });
  }

  if (c.acao === 'copia') {
    const mentorei = c.mentorei === true, rh = c.rh === true;
    const turma = await turmaDoLink(c.t);
    const linha = {
      nome: nome || p.nome, email, whatsapp: texto(c.whatsapp, 30), cargo: texto(c.cargo, 120), empresa_texto: texto(c.empresa, 160),
      turma_id: turma ? turma.id : null, empresa_id: turma ? turma.empresa_id : null,
      codigo: codigo(pcts), perfil: L.tipo, perfil_nome: L.nome, familia: L.familia.nome, genero: g,
      copia_mentorei: mentorei, copia_rh: rh && !!turma, origem: c.aovivo ? 'aovivo' : 'publica', atualizado_em: new Date().toISOString(),
    };
    // a mesma pessoa na mesma turma (ou sem turma) tem uma cópia só: a última escolha vale
    const filtro = `email=eq.${encodeURIComponent(email)}&turma_id=${turma ? `eq.${turma.id}` : 'is.null'}`;
    const ja = await supa(`/rest/v1/perfis_lider?select=id&${filtro}&limit=1`);
    if (!ja.ok) { console.error('perfil-lider copia', ja.status, JSON.stringify(ja.dados).slice(0, 300)); return json({ mensagem: 'Não conseguimos guardar agora.' }, 500); }
    const existe = Array.isArray(ja.dados) && ja.dados[0];
    let r;
    if (!mentorei && !(rh && turma)) r = existe ? await supa(`/rest/v1/perfis_lider?id=eq.${existe.id}`, { metodo: 'DELETE' }) : { ok: true };
    else r = existe ? await supa(`/rest/v1/perfis_lider?id=eq.${existe.id}`, { metodo: 'PATCH', corpo: linha })
      : await supa('/rest/v1/perfis_lider', { metodo: 'POST', corpo: linha });
    if (!r.ok) { console.error('perfil-lider copia', r.status, JSON.stringify(r.dados).slice(0, 300)); return json({ mensagem: 'Não conseguimos guardar agora.' }, 500); }
    return json({ ok: true, rh: linha.copia_rh });
  }
  return json({ mensagem: 'Pedido inválido.' }, 400);
};
