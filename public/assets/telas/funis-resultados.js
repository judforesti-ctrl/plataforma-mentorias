// Funis de e-mail › aba Resultados (17/12/2026, pedido da Juliana para medir o e-mail de apresentação às cooperativas,
// o primeiro que sai da plataforma no lugar do RD Station). Contas POR PESSOA (não por envio):
// recebeu → chegou → abriu → abriu a apresentação (página "continuar lendo") → leu até o fim → clicou para conhecer o trabalho;
// depois, as empresas que conversaram com a Mentorei (registro em Vendas depois do 1º envio). Também: até onde leram, links mais
// clicados, resultado por sistema, quem saiu e a lista de quem engajou (para Vendas). "Abriu" é aproximado (o iPhone abre sozinho);
// clique e leitura são os sinais firmes. Cliques DENTRO da página chegam por /api/m acao 'clique' (o Brevo só vê os do e-mail).
import { sb, esc, dataHoraBR } from '../base.js';

async function lerTudo(consulta) {
  const todas = [];
  for (let de = 0; ; de += 1000) {
    const r = await consulta().range(de, de + 999);
    if (r.error) return r;
    todas.push(...(r.data || []));
    if ((r.data || []).length < 1000) return { data: todas, error: null };
  }
}
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const LINK_DO_FUNIL = /\/(ler|sair)\.html|\/api\/m\b/i;   // página da apresentação e "sair da lista" não são clique para o site
const NOME_LINK = {
  topo: 'Imagem do topo', abertura: 'Link da abertura', botao: 'Botão "Conhecer o trabalho da Mentorei"', ps: 'Link do P.S.',
  rodape: 'Site no rodapé', fundadoras: '"Conheça as fundadoras"', 'trilha-somos-todos-negocios': 'Trilha Somos Todos Negócios',
  'trilha-escola-de-negocios': 'Trilha Escola de Negócios', 'trilha-escola-de-lideranca': 'Trilha Escola de Liderança',
};
export function nomeDoLink(link) {
  try {
    const u = new URL(link);
    if (/wa\.me|whatsapp/i.test(u.hostname)) return 'WhatsApp';
    const c = u.searchParams.get('utm_content');
    if (c) return NOME_LINK[c] || c;
    return `${u.hostname.replace(/^www\./, '')}${u.pathname}`.replace(/\/$/, '');
  } catch (_) { return String(link || '').slice(0, 60); }
}
const PROBLEMA_ENVIO = ['devolvido', 'invalido', 'bloqueado', 'devolvido_temp', 'erro'];
const CONVERSA = ['email', 'whatsapp', 'mensagem', 'ligacao', 'reuniao', 'apresentacao', 'proposta'];
const NOME_CONVERSA = { email: 'e-mail', whatsapp: 'WhatsApp', ligacao: 'ligação', reuniao: 'reunião', apresentacao: 'apresentação', proposta: 'proposta' };
const minSeg = (s) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`);
const barra = (n, total, cor = 'var(--bege-escuro)') => `<div style="height:10px;border-radius:99px;background:var(--linha);overflow:hidden">`
  + `<div style="height:100%;width:${total ? Math.round((n / total) * 100) : 0}%;background:${cor};border-radius:99px"></div></div>`;

// Junta envios, eventos, membros e conversas numa linha por pessoa (pura: testável no Node)
export function linhasPorPessoa({ envios, eventos, membros, empresas, conversas }) {
  const evDe = new Map();
  eventos.forEach((e) => { if (!evDe.has(e.envio_id)) evDe.set(e.envio_id, []); evDe.get(e.envio_id).push(e); });
  const pessoas = new Map();
  for (const v of envios) {
    const p = pessoas.get(v.membro_id) || { envios: [], evs: [] };
    p.envios.push(v); p.evs.push(...(evDe.get(v.id) || []));
    pessoas.set(v.membro_id, p);
  }
  return [...pessoas.entries()].map(([id, p]) => {
    const m = membros.find((x) => x.id === id) || {};
    const emp = empresas.find((x) => x.id === m.empresa_id) || null;
    const primeiro = p.envios.map((v) => v.enviado_em).sort()[0];
    const cliquesSite = p.evs.filter((e) => e.tipo === 'clicou' && e.link && !LINK_DO_FUNIL.test(e.link));
    const pagina = p.evs.some((e) => e.tipo === 'pagina') || p.envios.some((v) => v.leitura_pct != null);
    const leu = p.envios.some((v) => v.leu_em);
    const problema = p.envios.some((v) => PROBLEMA_ENVIO.includes(v.problema)) || m.status === 'email_errado';
    const abriu = p.envios.some((v) => v.aberto_em || v.clicado_em) || pagina;
    const conv = m.empresa_id ? conversas.filter((c) => c.emp === m.empresa_id && c.quando >= primeiro && !/^Engajou no funil/i.test(c.texto || '')) : [];
    const sinais = [...p.envios.flatMap((v) => [v.aberto_em, v.clicado_em, v.leu_em]), ...p.evs.filter((e) => e.tipo !== 'automatico').map((e) => e.em)].filter(Boolean).sort();
    return {
      m, emp, problema, abriu, pagina, leu, cliquesSite, conv,
      auto: !abriu && p.envios.some((v) => v.automatico_em),
      pct: Math.max(0, ...p.envios.map((v) => v.leitura_pct || 0)),
      seg: Math.max(0, ...p.envios.map((v) => v.leitura_seg || 0)),
      ultimo: sinais[sinais.length - 1] || null,
      saiu: m.status === 'descadastrado', spam: p.evs.some((e) => e.tipo === 'spam'),
    };
  });
}

export async function abaResultados(el, d, funil, emails) {
  el.innerHTML = '<p class="apagado">Juntando os resultados…</p>';
  const [ev, mb] = await Promise.all([
    lerTudo(() => sb.from('funil_envios').select('id, membro_id, email_id, status, enviado_em, aberto_em, automatico_em, clicado_em, leu_em, leitura_pct, leitura_seg, problema').eq('funil_id', funil.id).order('id')),
    lerTudo(() => sb.from('funil_membros').select('id, nome, email, empresa_id, status').eq('funil_id', funil.id).order('id')),
  ]);
  if (ev.error) throw ev.error;
  if (mb.error) throw mb.error;
  const todosEnvios = (ev.data || []).filter((v) => v.status === 'enviado');
  const membros = mb.data || [];
  if (!todosEnvios.length) {
    el.innerHTML = '<div class="vazio">Nenhum e-mail enviado ainda. Os resultados aparecem aqui assim que os primeiros saírem: quem abriu, quem abriu a apresentação, quem leu até o fim, onde clicou e quem conversou com a Mentorei depois.</div>';
    return;
  }
  const eventos = [];
  const ids = todosEnvios.map((v) => v.id);
  for (let i = 0; i < ids.length; i += 300) {
    const r = await lerTudo(() => sb.from('funil_eventos').select('id, envio_id, tipo, link, em').in('envio_id', ids.slice(i, i + 300)).order('id'));
    if (r.error) throw r.error;
    eventos.push(...(r.data || []));
  }
  // conversas registradas em Vendas para as empresas do funil, depois do 1º envio
  const empIds = [...new Set(membros.map((m) => m.empresa_id).filter(Boolean))];
  const desde = todosEnvios.map((v) => v.enviado_em).sort()[0];
  const conversas = [];
  if (empIds.length) {
    const ops = [];
    for (let i = 0; i < empIds.length; i += 150) {
      const r = await lerTudo(() => sb.from('oportunidades').select('id, empresa_id').in('empresa_id', empIds.slice(i, i + 150)).order('id'));
      if (!r.error) ops.push(...(r.data || []));
    }
    const empDaOp = new Map(ops.map((o) => [o.id, o.empresa_id]));
    const buscar = async (campo, valores) => {
      for (let i = 0; i < valores.length; i += 150) {
        const r = await lerTudo(() => sb.from('interacoes').select('id, empresa_id, oportunidade_id, tipo, texto, quando')
          .in(campo, valores.slice(i, i + 150)).in('tipo', CONVERSA).gte('quando', desde).order('id'));
        if (!r.error) conversas.push(...(r.data || []));
      }
    };
    await buscar('empresa_id', empIds);
    if (ops.length) await buscar('oportunidade_id', ops.map((o) => o.id));
    const vistos = new Set();
    for (let i = conversas.length - 1; i >= 0; i -= 1) { if (vistos.has(conversas[i].id)) conversas.splice(i, 1); else vistos.add(conversas[i].id); }
    conversas.forEach((c) => { c.emp = c.empresa_id || empDaOp.get(c.oportunidade_id); });
  }

  let filtroEmail = '';
  const desenhar = () => {
    const envios = filtroEmail ? todosEnvios.filter((v) => v.email_id === filtroEmail) : todosEnvios;
    const linhas = linhasPorPessoa({ envios, eventos, membros, empresas: d.empresas || [], conversas });
    const n = linhas.length;
    const conta = (f) => linhas.filter(f).length;
    const chegaram = conta((l) => !l.problema);
    const passos = [
      ['Receberam', n, 'e-mails que saíram da plataforma'],
      ['Chegaram', chegaram, 'sem devolução nem endereço errado'],
      ['Abriram o e-mail', conta((l) => l.abriu), `+ ${conta((l) => l.auto)} só com abertura automática (iPhone ou antivírus), que não entram aqui`],
      ['Abriram a apresentação', conta((l) => l.pagina), 'clicaram em "Ver a apresentação completa"'],
      ['Leram até o fim', conta((l) => l.leu), '90% da página, com tempo de leitura de verdade'],
      ['Clicaram para conhecer o trabalho', conta((l) => l.cliquesSite.length), 'site, trilhas ou WhatsApp'],
    ];
    const empresasConversaram = new Set(linhas.filter((l) => l.conv.length).map((l) => l.m.empresa_id));
    const reunioes = new Set(linhas.filter((l) => l.conv.some((c) => c.tipo === 'reuniao' || c.tipo === 'apresentacao')).map((l) => l.m.empresa_id));
    const naPagina = linhas.filter((l) => l.pagina);
    const tempos = naPagina.map((l) => l.seg).filter((x) => x > 0).sort((a, b) => a - b);
    const mediana = tempos.length ? tempos[Math.floor(tempos.length / 2)] : 0;
    const porLink = new Map();
    linhas.forEach((l) => new Set(l.cliquesSite.map((e) => nomeDoLink(e.link))).forEach((k) => porLink.set(k, (porLink.get(k) || 0) + 1)));
    const links = [...porLink.entries()].sort((a, b) => b[1] - a[1]);
    const sistemas = new Map();
    linhas.forEach((l) => {
      const k = (l.emp && l.emp.sistema) || 'Sem sistema';
      const s = sistemas.get(k) || { n: 0, abriu: 0, pagina: 0, leu: 0, clicou: 0 };
      s.n += 1; s.abriu += l.abriu ? 1 : 0; s.pagina += l.pagina ? 1 : 0; s.leu += l.leu ? 1 : 0; s.clicou += l.cliquesSite.length ? 1 : 0;
      sistemas.set(k, s);
    });
    const engajados = linhas.filter((l) => l.pagina || l.cliquesSite.length || l.conv.length)
      .sort((a, b) => (b.conv.length > 0) - (a.conv.length > 0) || b.cliquesSite.length - a.cliquesSite.length || b.pct - a.pct || String(b.ultimo).localeCompare(String(a.ultimo)));
    const oQueFez = (l) => [
      l.conv.length ? `<b>conversou com a Mentorei</b> (${[...new Set(l.conv.map((c) => NOME_CONVERSA[c.tipo] || c.tipo))].map(esc).join(', ')})` : '',
      l.leu ? `leu até o fim${l.seg ? ` (${minSeg(l.seg)})` : ''}` : l.pagina ? `abriu a apresentação e chegou a ${l.pct}%${l.seg ? ` em ${minSeg(l.seg)}` : ''}` : '',
      l.cliquesSite.length ? `clicou: ${[...new Set(l.cliquesSite.map((e) => nomeDoLink(e.link)))].map(esc).join(', ')}` : '',
    ].filter(Boolean).join(' · ');

    el.innerHTML = `
      ${emails.length > 1 ? `<div class="linha" style="gap:8px;margin-bottom:10px;align-items:center"><label for="rs-email" class="peq"><b>E-mail:</b></label>
        <select id="rs-email" style="width:auto"><option value="">Todos os e-mails do funil</option>${emails.map((e, i) => `<option value="${e.id}"${filtroEmail === e.id ? ' selected' : ''}>${i + 1}. ${esc(e.assunto || '(sem assunto)')}</option>`).join('')}</select></div>` : ''}
      <div class="cartao grade" style="gap:14px">
        <h3 style="margin:0">Do envio à conversa</h3>
        ${passos.map(([t, q, ex], i) => `<div class="grade" style="grid-template-columns:minmax(0,230px) minmax(0,1fr) auto;gap:12px;align-items:center">
          <div><b>${t}</b><div class="peq apagado">${esc(ex)}</div></div>${barra(q, n, i >= 3 ? 'var(--petroleo)' : 'var(--bege-escuro)')}
          <div style="text-align:right;min-width:96px"><b style="font-size:20px">${q}</b> <span class="peq apagado">${pct(q, n)}</span>${i > 0 ? `<div class="peq apagado">${pct(q, passos[i - 1][1])} do anterior</div>` : ''}</div></div>`).join('')}
      </div>
      <div class="grade g3 mt" style="gap:12px">
        <div class="cartao numero"><b>${empresasConversaram.size}</b><span>empresas conversaram com a Mentorei depois do e-mail</span></div>
        <div class="cartao numero"><b>${reunioes.size}</b><span>com reunião ou apresentação registrada</span></div>
        <div class="cartao numero"><b>${tempos.length ? minSeg(mediana) : '—'}</b><span>tempo típico na apresentação (metade ficou mais que isso)</span></div>
      </div>
      <div class="grade g2 mt" style="gap:12px">
        <div class="cartao grade" style="gap:10px"><h3 style="margin:0">Até onde leram a apresentação</h3>
          ${naPagina.length ? [25, 50, 75, 90].map((k) => {
            const q = naPagina.filter((l) => l.pct >= k || l.leu).length;
            return `<div class="grade" style="grid-template-columns:110px minmax(0,1fr) 50px;gap:10px;align-items:center"><span class="peq">${k === 90 ? 'Até o fim' : `${k}% da página`}</span>${barra(q, naPagina.length, 'var(--petroleo)')}<b style="text-align:right">${q}</b></div>`;
          }).join('') + `<p class="peq apagado" style="margin:0">De ${naPagina.length} pessoa(s) que abriram a apresentação.</p>` : '<p class="apagado" style="margin:0">Ninguém abriu a apresentação ainda.</p>'}</div>
        <div class="cartao grade" style="gap:10px"><h3 style="margin:0">Onde clicaram</h3>
          ${links.length ? links.map(([k, q]) => `<div class="grade" style="grid-template-columns:minmax(0,1fr) 110px 40px;gap:10px;align-items:center"><span class="peq">${esc(k)}</span>${barra(q, links[0][1])}<b style="text-align:right">${q}</b></div>`).join('')
            + '<p class="peq apagado" style="margin:0">Pessoas que clicaram em cada link, no e-mail ou na apresentação (abrir a apresentação não entra aqui).</p>' : '<p class="apagado" style="margin:0">Nenhum clique para o site ainda.</p>'}</div>
      </div>
      <div class="grade g2 mt" style="gap:12px">
        <div class="cartao tabela" style="padding:0"><table><thead><tr><th>Sistema</th><th>Receberam</th><th>Abriram</th><th>Apresentação</th><th>Leram</th><th>Clicaram</th></tr></thead><tbody>
          ${[...sistemas.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, x]) => `<tr><td><b>${esc(k)}</b></td><td>${x.n}</td><td>${x.abriu} <span class="peq apagado">${pct(x.abriu, x.n)}</span></td><td>${x.pagina}</td><td>${x.leu}</td><td>${x.clicou}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="cartao grade" style="gap:8px"><h3 style="margin:0">Quem saiu</h3>
          <div class="linha" style="gap:22px;flex-wrap:wrap"><div class="numero"><b>${conta((l) => l.saiu)}</b><span>pediram para sair</span></div>
            <div class="numero"><b>${conta((l) => l.spam)}</b><span>marcaram como spam</span></div><div class="numero"><b>${n - chegaram}</b><span>e-mail errado ou devolvido</span></div></div>
          <p class="peq apagado" style="margin:0">E-mail errado vai sozinho para "Contatos para atualizar". Se as marcações de spam passarem de 1 em cada 1.000, pause o funil e revise a lista.</p></div>
      </div>
      <div class="cartao mt" style="padding:0">
        <div style="padding:14px 16px 6px"><h3 style="margin:0">Quem engajou (${engajados.length})</h3>
          <p class="peq apagado" style="margin:4px 0 0">Abriu a apresentação, clicou ou conversou: são os contatos para Vendas. Primeiro quem conversou, depois quem clicou e quem leu mais.</p></div>
        <div class="tabela"><table><thead><tr><th>Pessoa</th><th>O que fez</th><th>Último sinal</th></tr></thead><tbody>
          ${engajados.length ? engajados.slice(0, 300).map((l) => `<tr><td><b>${esc(l.m.nome || l.m.email || '')}</b><div class="peq apagado">${esc(l.m.email || '')}${l.emp ? ` · <a href="#/vendas/empresa/${l.emp.id}">${esc(l.emp.nome)}</a>${l.emp.sistema ? ` (${esc(l.emp.sistema)})` : ''}` : ''}</div></td>
            <td class="peq">${oQueFez(l)}</td><td class="peq">${l.ultimo ? dataHoraBR(l.ultimo) : '—'}</td></tr>`).join('') : '<tr><td colspan="3" class="apagado">Ninguém ainda.</td></tr>'}
        </tbody></table></div></div>
      <p class="peq apagado mt">Contas por pessoa. "Abriram" é aproximado: o iPhone abre sozinho e esses não contam (aparecem à parte no passo). Cliques nos 2 primeiros minutos depois do envio são do antivírus e não contam.
        "Conversaram" = ligação, e-mail, WhatsApp, reunião, apresentação ou proposta registrada em Vendas para a empresa depois do primeiro envio (o aviso automático "Engajou no funil" não conta).</p>`;
    const sel = el.querySelector('#rs-email');
    if (sel) sel.addEventListener('change', () => { filtroEmail = sel.value; desenhar(); });
  };
  desenhar();
}
