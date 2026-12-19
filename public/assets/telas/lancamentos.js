// Gestão › Lançamentos (script 108; pedido da Juliana, 19/12/2026): "uma maneira de fazer a gestão desse lançamento completo
// dentro da plataforma. Quando a gente entrar lá, a primeira coisa é um painel": o site e os números dele, as artes das redes
// (patrocinadas ou não) com os números, os reels, os vídeos, as artes e os materiais de marketing, o comercial em números com a
// conversão de vários jeitos, e em cada parte clicar, abrir a pasta e "inserir novo". No mesmo dia ela aceitou o que o Claude
// sugeriu a mais: placar da meta, lista de cada sócia, linha do tempo com tarefas e alertas, entrevistas, matrícula e pagamento,
// objeções ouvidas, dinheiro do lançamento, decisões pendentes e fechamento.
// Vídeos e reels: "vamos usar o Google Drive por enquanto, mas quero a pasta de vídeo no painel e com um clique já entra direto no
// Drive na pasta certa" (19/12). A plataforma cria as pastas no Drive da conta Google conectada no Painel e dá acesso às sócias.
// Rotas: #/lancamentos (lista), #/lancamentos/<id> (painel) e as páginas de dentro: comercial[/pessoas|entrevistas|objecoes],
// site, redes[/antessala], pasta/<reels|videos|artes|materiais>, dinheiro, decisoes, tarefas, linha, fechamento.
// Só a administração (sócias e Cintia). Contas em ../lancamento-regras.js.
import { sb, esc, avisar, explicarErro, hojeISO, dataBR, autoSalvar } from '../base.js';
import { janela, faltaScript } from './agenda-dados.js';
import * as L from '../lancamento-regras.js';
import { carregar, api, reais, centavos, pct, num, cabecalho, nomeDe, lerQuery, AVISO_108 } from './lancamento-dados.js';
import { CATEGORIAS } from '../financeiro-regras.js';
import { ehExemplo, faixaExemplo, soNoDeVerdade, linkCriarExemplo, ligarCriarExemplo } from './lancamento-exemplo.js';

const SITUACOES = { preparando: ['Preparando', 'neutro'], no_ar: ['No ar', 'ok'], encerrado: ['Encerrado', 'escuro'] };
const seloSit = (s) => { const [t, c] = SITUACOES[s] || SITUACOES.preparando; return `<span class="selo ${c}">${t}</span>`; };
const uid = () => Math.random().toString(36).slice(2, 9);
const slugDe = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || `lancamento-${uid()}`;

export async function render(ctx, el, paramsBrutos) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="aviso erro">Só a administração vê os lançamentos.</div>'; return; }
  const { params, q } = lerQuery(paramsBrutos || []);
  if (!params[0]) return lista(ctx, el);
  el.innerHTML = '<p class="carregando">Carregando o lançamento…</p>';
  const d = await carregar(params[0]);
  if (d.falta) { el.innerHTML = AVISO_108; return; }
  if (d.erro) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(d.erro))}</div>`; return; }
  if (d.naoAchou) { el.innerHTML = '<div class="aviso erro">Lançamento não encontrado. <a href="#/lancamentos">Ver os lançamentos</a></div>'; return; }
  const sub = params[1];
  const recarregar = () => render(ctx, el, paramsBrutos);
  if (!sub) return painel(ctx, el, d, recarregar);
  if (sub === 'comercial') return (await import('./lancamento-comercial.js')).render(ctx, el, d, params.slice(2), q, recarregar);
  if (sub === 'site' || sub === 'redes' || sub === 'pasta') return (await import('./lancamento-midia.js')).render(ctx, el, d, params.slice(1), q, recarregar);
  if (sub === 'dinheiro') return dinheiro(ctx, el, d, recarregar);
  if (sub === 'decisoes') return decisoes(ctx, el, d, recarregar);
  if (sub === 'tarefas') return tarefas(ctx, el, d, recarregar);
  if (sub === 'linha') return linhaDoTempo(ctx, el, d, recarregar);
  if (sub === 'fechamento') return fechamento(ctx, el, d, recarregar);
  location.replace(`#/lancamentos/${d.l.id}`);
}

// ---------- lista ----------
async function lista(ctx, el) {
  el.innerHTML = '<p class="carregando">Carregando…</p>';
  const r = await sb.from('lancamentos').select('*').order('criado_em', { ascending: false });
  if (r.error) { el.innerHTML = faltaScript(r.error) ? AVISO_108 : `<div class="aviso erro">${esc(explicarErro(r.error))}</div>`; return; }
  const ids = (r.data || []).map((l) => l.id);
  const pr = ids.length ? await sb.from('lancamento_pessoas').select('lancamento_id, etapa, etapas, pago_em').in('lancamento_id', ids) : { data: [] };
  const hoje = hojeISO();
  const todos = [...(r.data || []).filter((l) => !ehExemplo(l)), ...(r.data || []).filter(ehExemplo)];
  const cartoes = todos.map((l) => {
    const ps = (pr.data || []).filter((p) => p.lancamento_id === l.id);
    const pl = L.placar(l, ps, hoje);
    return `<a class="cartao lc-lanc" href="#/lancamentos/${l.id}">
      <div class="linha" style="justify-content:space-between"><h3>${esc(l.nome)}</h3>${ehExemplo(l) ? '<span class="selo alerta">Exemplo</span>' : seloSit(l.situacao)}</div>
      ${ehExemplo(l) ? '<p class="peq">Pessoas e números inventados, para mostrar como o painel funciona.</p>' : ''}
      <p class="peq apagado">${l.inicio_turma ? `Turma começa em ${L.diaComSemana(l.inicio_turma)}${pl.faltam != null && pl.faltam >= 0 ? ` · faltam ${pl.faltam} dias` : ''}` : 'Sem data de início'}</p>
      ${pl.meta ? `<div class="lc-barra mt" aria-hidden="true"><i style="width:${Math.round((pl.parte || 0) * 100)}%"></i></div>
        <p class="peq mt" style="margin-top:6px"><b>${pl.matriculas} de ${pl.meta}</b> matrículas · ${ps.length} pessoas no lançamento</p>` : `<p class="peq mt">${ps.length} pessoas no lançamento</p>`}
    </a>`;
  }).join('');
  el.innerHTML = `<div class="cab"><div><h1>Lançamentos</h1><p class="sub">Tudo de cada lançamento num painel só: site, redes, peças, comercial, dinheiro e decisões.</p></div>
    <div class="acoes"><button class="btn pri" type="button" id="lc-novo">+ Novo lançamento</button></div></div>
    ${cartoes ? `<div class="grade g2">${cartoes}</div>` : '<div class="vazio">Nenhum lançamento ainda. Clique em <b>+ Novo lançamento</b>.</div>'}
    ${todos.some(ehExemplo) ? '' : linkCriarExemplo()}`;
  ligarCriarExemplo(el);
  el.querySelector('#lc-novo').addEventListener('click', () => editar(ctx, null, async (novo) => { location.hash = `#/lancamentos/${novo.id}`; }));
}

// ---------- criar ou mudar o lançamento ----------
async function editar(ctx, l, aoSalvar) {
  const x = l || { nome: '', situacao: 'preparando', marcos: [], config: {} };
  const emps = await sb.from('empresas').select('id, nome').order('nome').limit(2000);
  const html = `<form id="lc-f" class="grade" style="gap:14px" novalidate>
    <div class="campo"><label for="lc-nome">Nome do lançamento *</label><input type="text" id="lc-nome" maxlength="160" value="${esc(x.nome)}" placeholder="Ex.: Formação de Mentores · turma de janeiro"></div>
    <div class="grade g2" style="gap:12px">
      <div class="campo"><label for="lc-prod">Produto</label><input type="text" id="lc-prod" maxlength="160" value="${esc(x.produto || '')}"></div>
      <div class="campo"><label for="lc-sit">Situação</label><select id="lc-sit" data-busca="nao">${Object.entries(SITUACOES).map(([k, [t]]) => `<option value="${k}"${x.situacao === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="campo"><label for="lc-inicio">A turma começa em</label><input type="date" id="lc-inicio" value="${esc(x.inicio_turma || '')}"></div>
      <div class="campo"><label for="lc-meta">Meta de alunos</label><input type="number" id="lc-meta" min="0" step="1" value="${esc(x.meta_alunos ?? '')}"></div>
      <div class="campo"><label for="lc-preco">Preço (R$)</label><input type="number" id="lc-preco" min="0" step="0.01" value="${esc(x.preco ?? '')}"></div>
      <div class="campo"><label for="lc-verba">Verba para anúncios (R$)</label><input type="number" id="lc-verba" min="0" step="0.01" value="${esc(x.verba_anuncios ?? '')}"></div>
      <div class="campo"><label for="lc-extra-n">Opcional vendido à parte</label><input type="text" id="lc-extra-n" maxlength="120" value="${esc(x.nome_extra || '')}" placeholder="Ex.: Imersão em São Paulo"></div>
      <div class="campo"><label for="lc-extra">Preço do opcional (R$)</label><input type="number" id="lc-extra" min="0" step="0.01" value="${esc(x.preco_extra ?? '')}"></div>
      <div class="campo"><label for="lc-site">Site do lançamento</label><input type="url" id="lc-site" maxlength="300" value="${esc(x.site_url || '')}" placeholder="https://"></div>
      <div class="campo"><label for="lc-pref">Nome das campanhas começa com</label><input type="text" id="lc-pref" maxlength="20" value="${esc(x.prefixo_anuncios || '')}" placeholder="Ex.: FM"><small>Assim o painel acha os anúncios deste lançamento na Meta.</small></div>
      <div class="campo"><label for="lc-tag">Hashtag dos posts (opcional)</label><input type="text" id="lc-tag" maxlength="60" value="${esc((x.config || {}).hashtag || '')}" placeholder="#sejamentor"><small>Post do Instagram com ela entra sozinho nas redes.</small></div>
      ${ehExemplo(x) ? '' : `<div class="campo"><label for="lc-emp">Candidatos do site caem em</label><select id="lc-emp"><option value="">Nenhum cadastro</option>${(emps.data || []).map((e) => `<option value="${e.id}"${e.id === x.empresa_id ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select><small>O cadastro em Vendas onde o formulário do site põe quem se candidata.</small></div>`}
    </div>
    <div class="linha"><button class="btn pri" type="submit">${l ? 'Salvar' : 'Criar o lançamento'}</button><button class="btn" type="button" data-fechar>Desistir</button></div>
  </form>`;
  const j = janela(l ? 'Dados do lançamento' : 'Novo lançamento', html, { largura: 760 });
  const f = j.corpo.querySelector('#lc-f');
  const v = (id) => f.querySelector(id).value.trim();
  const n = (id) => (v(id) === '' ? null : Number(v(id)));
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!v('#lc-nome')) { avisar('Escreva o nome do lançamento.', true); return; }
    const dados = { nome: v('#lc-nome'), produto: v('#lc-prod') || null, situacao: v('#lc-sit'), inicio_turma: v('#lc-inicio') || null, meta_alunos: n('#lc-meta'),
      preco: n('#lc-preco'), verba_anuncios: n('#lc-verba'), nome_extra: v('#lc-extra-n') || null, preco_extra: n('#lc-extra'), site_url: v('#lc-site') || null,
      prefixo_anuncios: v('#lc-pref') || null, empresa_id: f.querySelector('#lc-emp') ? v('#lc-emp') || null : null, config: { ...(x.config || {}), hashtag: v('#lc-tag') } };
    const botao = f.querySelector('button[type=submit]'); botao.disabled = true;
    const r = l ? await sb.from('lancamentos').update(dados).eq('id', l.id).select().single()
      : await sb.from('lancamentos').insert({ ...dados, slug: `${slugDe(dados.nome)}-${uid()}`, grupo_checklist: `Lançamento ${dados.nome}`.slice(0, 80) }).select().single();
    botao.disabled = false;
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    j.fechar(); avisar(l ? 'Salvo.' : 'Lançamento criado.');
    aoSalvar(r.data);
  });
}

// ---------- painel ----------
function painel(ctx, el, d, recarregar) {
  const { l, hoje, pessoas, posts, pecas, decisoes: dec, visitas, despesas, tarefas: tar, socias } = d;
  const pl = L.placar(l, pessoas, hoje);
  const rt = L.ritmo(l, pessoas, hoje);
  const f = L.funil(pessoas);
  const conv = L.conversoes(pessoas);
  const al = L.alertas(l, { pessoas, decisoes: dec, tarefas: tar, visitas, socias }, hoje);
  const rs = L.resumoRedes(posts);
  const vs7 = L.resumoVisitas(visitas, { desde: L.somarDias(hoje, -6) });
  const vsTudo = L.resumoVisitas(visitas);
  const site = pessoas.filter((p) => p.origem === 'site').length;
  const dn = L.dinheiro(l, { posts, despesas, pessoas }, hoje);
  const ob = L.rankingObjecoes(pessoas);
  const base = `#/lancamentos/${l.id}`;
  const drive = l.drive || {};
  const abertas = dec.filter((x) => x.situacao !== 'decidida');
  const tarAbertas = tar.filter((t) => t.situacao !== 'feita');
  const atrasadas = tarAbertas.filter((t) => t.prazo && t.prazo < hoje);
  const proxEntrevistas = pessoas.filter((p) => p.etapa === 'entrevista_marcada' && p.entrevista_em && L.diaDe(p.entrevista_em) >= hoje).sort((a, b) => String(a.entrevista_em).localeCompare(String(b.entrevista_em)));
  const antessala = pessoas.filter((p) => p.na_antessala).length;
  const proxAntessala = posts.filter((p) => p.rede === 'antessala' && p.publicado_em && p.publicado_em >= hoje).sort((a, b) => a.publicado_em.localeCompare(b.publicado_em));
  const ritmoTxt = !rt ? 'Coloque a meta de alunos em Dados do lançamento.'
    : rt.situacao === 'meta' ? 'Meta batida! 🎉'
      : rt.entrevistasFaltam != null ? `Faltam umas <b>${rt.entrevistasFaltam}</b> entrevistas para chegar a ${rt.meta}${rt.usaSuposicao ? ' <span class="lc-dica" title="Enquanto não há 5 entrevistas decididas, a conta supõe que metade das entrevistadas se matricula.">(conta com 50% de conversão)</span>' : ` (hoje ${pct(rt.conv)} das entrevistadas se matriculam)`}.` : '';
  const corRitmo = !rt ? 'neutro' : { meta: 'ok', ok: 'ok', alerta: 'alerta', ruim: 'erro' }[rt.situacao];
  const marcos = L.marcosOrdenados(l.marcos);

  const bloco = (href, titulo, icone, corpo, { extra = '', drive: linkDrive = '' } = {}) => `<div class="cartao lc-bloco" data-ir="${esc(linkDrive || href)}"${linkDrive ? ' data-fora="1"' : ''} tabindex="0" role="link" aria-label="${esc(titulo)}">
    <div class="lc-bloco-cab"><span class="lc-ic" aria-hidden="true">${icone}</span><h3>${esc(titulo)}</h3><span class="lc-seta" aria-hidden="true">${linkDrive ? '↗' : '›'}</span></div>
    <div class="lc-bloco-corpo">${corpo}</div>${extra}</div>`;
  const miniFunil = f.etapas.filter((e) => e.k !== 'a_convidar').map((e) => {
    const max = Math.max(1, f.etapas[1].chegaram, f.total);
    return `<div class="lc-mf"><span>${esc(e.nome)}</span><i style="width:${Math.max(2, Math.round(e.chegaram / max * 100))}%"></i><b>${e.chegaram}</b></div>`;
  }).join('');
  const listas = [...socias.map((s) => ({ nome: L.primeiro(s.nome), n: pessoas.filter((p) => p.socia_id === s.id).length, m: pessoas.filter((p) => p.socia_id === s.id && p.etapa === 'matriculada').length, id: s.id })),
    { nome: 'Site, redes e indicações', n: pessoas.filter((p) => !p.socia_id).length, m: pessoas.filter((p) => !p.socia_id && p.etapa === 'matriculada').length, id: 'sem' }];
  const pecasDa = (pasta) => pecas.filter((p) => p.pasta === pasta);
  // o número de cada pasta vem do Drive (lido logo depois de desenhar); enquanto isso, o que está anotado no painel
  const corpoPasta = (pasta) => {
    if (!drive[pasta]) return '<p class="peq apagado" data-pasta-falta>Criando a pasta no Drive…</p>';
    const n = pecasDa(pasta).length;
    return `<div data-pasta-conta="${pasta}"><p class="lc-grande">${n}</p><p class="peq apagado">${n === 1 ? 'peça anotada' : 'peças anotadas'}</p></div>`;
  };

  el.innerHTML = `
    <div class="cab"><div><p class="peq"><a href="#/lancamentos">‹ Lançamentos</a></p><h1>${esc(l.nome)}</h1>
      <p class="sub">${l.inicio_turma ? `A turma começa em ${L.diaComSemana(l.inicio_turma)}${pl.faltam != null ? (pl.faltam > 0 ? ` · faltam <b>${pl.faltam} dias</b>` : pl.faltam === 0 ? ' · <b>é hoje!</b>' : '') : ''}` : 'Sem data de início'} · ${seloSit(l.situacao)}</p></div>
      <div class="acoes"><button class="btn" type="button" id="lc-editar">Dados do lançamento</button></div></div>
    ${d.exemplo ? faixaExemplo() : ''}

    <div class="cartao destaque lc-placar">
      <div class="lc-placar-meta">
        <span class="peq">Matrículas</span>
        <p class="lc-placar-n"><b>${pl.matriculas}</b>${pl.meta ? `<span> de ${pl.meta}</span>` : ''}</p>
        ${pl.meta ? `<div class="lc-barra claro" aria-hidden="true"><i style="width:${Math.round((pl.parte || 0) * 100)}%"></i></div>` : ''}
        <p class="peq">${pl.pagas} com pagamento confirmado${l.nome_extra ? ` · ${pl.imersoes} com ${esc(String(l.nome_extra).replace(/\s*\(opcional\)/i, '').replace(/^\S/, (c) => c.toLowerCase()).replace(/são paulo/i, 'São Paulo'))}` : ''}</p>
      </div>
      <div class="lc-placar-num"><span class="peq">Faturamento previsto</span><b>${reais(pl.previsto)}</b><span class="peq">${reais(pl.recebido)} já recebido</span></div>
      <div class="lc-placar-num"><span class="peq">Entrevistas</span><b>${pl.entrevistas}</b><span class="peq">${pl.entrevistadas} já feitas</span></div>
      <div class="lc-placar-num"><span class="peq">Pessoas no lançamento</span><b>${pl.pessoas}</b><span class="peq">${site} pelo site</span></div>
      <div class="lc-placar-ritmo selo-${corRitmo}"><span class="peq">Ritmo</span><p>${ritmoTxt}</p></div>
    </div>

    ${al.length ? `<div class="cartao lc-alertas mt"><h3>Precisa de atenção</h3><ul class="lc-al">${al.slice(0, 6).map((a) => `<li class="lc-al-${a.nivel}"><a href="${esc(a.link)}">${esc(a.texto)}</a></li>`).join('')}</ul>
      ${al.length > 6 ? `<details class="mt"><summary class="peq">Ver mais ${al.length - 6}</summary><ul class="lc-al mt">${al.slice(6).map((a) => `<li class="lc-al-${a.nivel}"><a href="${esc(a.link)}">${esc(a.texto)}</a></li>`).join('')}</ul></details>` : ''}</div>`
    : '<div class="aviso ok mt">Nada pedindo atenção agora. ✓</div>'}

    <div class="cartao mt lc-tempo-c"><div class="linha" style="justify-content:space-between"><h3>Linha do tempo</h3><a class="btn peq" href="${base}/linha">Mudar as datas</a></div>
      ${marcos.length ? `<div class="lc-tempo">${marcos.map((m) => { const s = L.situacaoMarco(m, hoje); return `<div class="lc-marco ${s} tipo-${esc(m.tipo || 'acao')}"><span class="lc-marco-d">${m.de && m.ate && m.de !== m.ate ? `${L.diaCurto(m.de)} a ${L.diaCurto(m.ate)}` : L.diaCurto(m.de || m.ate)}</span><span class="lc-marco-t">${esc(m.titulo)}</span>${s === 'agora' ? '<span class="selo ok">agora</span>' : ''}</div>`; }).join('')}</div>`
        : '<p class="peq apagado">Sem datas. <a href="' + base + '/linha">Colocar as datas</a></p>'}
    </div>

    <div class="grade g3 mt2 lc-blocos">
      ${bloco(`${base}/comercial`, 'Comercial', '📈', `<div class="lc-minifunil">${miniFunil}</div>
        <p class="peq mt">Do convite à matrícula: <b>${pct(conv.find((c) => c.geral).taxa)}</b> · entrevista que vira matrícula: <b>${pct(pl.entrevistadas ? pessoas.filter((p) => p.etapa === 'matriculada').length / pl.entrevistadas : null)}</b></p>`)}
      ${bloco(`${base}/comercial/pessoas`, 'Lista de cada sócia', '👥', `<div class="lc-listas">${listas.map((x) => `<div class="lc-lista"><span>${esc(x.nome)}</span><div class="lc-barra" aria-hidden="true"><i style="width:${Math.min(100, Math.round(x.n / 15 * 100))}%"></i></div><b>${x.n}</b><span class="peq apagado">${x.m} mat.</span></div>`).join('')}</div>
        <p class="peq apagado mt">Meta de cada sócia: 15 nomes (20 se der).</p>`)}
      ${bloco(`${base}/comercial/entrevistas`, 'Entrevistas', '🗓', proxEntrevistas.length ? `<ul class="lc-mini">${proxEntrevistas.slice(0, 4).map((p) => `<li><b>${esc(L.diaComSemana(p.entrevista_em))} ${esc(new Date(p.entrevista_em).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }))}</b> ${esc(p.nome)}</li>`).join('')}</ul>${proxEntrevistas.length > 4 ? `<p class="peq apagado">e mais ${proxEntrevistas.length - 4}</p>` : ''}`
        : `<p class="peq apagado">Nenhuma entrevista marcada daqui para frente.</p><p class="peq mt">${pessoas.filter((p) => p.etapa === 'interessada').length} interessadas esperando marcar.</p>`)}
      ${bloco(`${base}/site`, 'Site', '🌐', `${l.site_url ? `<div class="lc-site-mini" aria-hidden="true"><iframe src="${esc(l.site_url)}" loading="lazy" tabindex="-1" title="Prévia do site"></iframe></div>` : ''}
        <div class="lc-nums3"><div><b>${num(vs7.visitas)}</b><span>visitas em 7 dias</span></div><div><b>${num(site)}</b><span>cadastros</span></div><div><b>${pct(vsTudo.visitas ? site / vsTudo.visitas : null)}</b><span>viram cadastro</span></div></div>`)}
      ${bloco(`${base}/redes`, 'Redes sociais', '📣', `<div class="lc-nums3"><div><b>${num(rs.posts)}</b><span>posts e anúncios</span></div><div><b>${num(rs.total.alcance)}</b><span>de alcance</span></div><div><b>${num(rs.total.cadastros)}</b><span>cadastros pelos anúncios</span></div></div>
        <p class="peq mt">${rs.pagos} patrocinados · ${rs.organicos} orgânicos${rs.custoPorCadastro != null ? ` · ${centavos(rs.custoPorCadastro)} por cadastro` : ''}</p>`)}
      ${bloco(`${base}/redes/antessala`, 'Antessala', '☕', `<p class="lc-grande">${antessala}</p><p class="peq apagado">pessoas no grupo de aquecimento</p>
        ${proxAntessala.length ? `<p class="peq mt">Próximo conteúdo: <b>${esc(L.diaCurto(proxAntessala[0].publicado_em))}</b> ${esc(proxAntessala[0].titulo || '')}</p>` : '<p class="peq mt apagado">Sem conteúdo marcado para os próximos dias.</p>'}`)}
      ${bloco(`${base}/pasta/reels`, 'Reels', '🎬', corpoPasta('reels'), { drive: drive.reels && drive.reels.link, extra: `<a class="peq lc-dentro" href="${base}/pasta/reels">Ver a lista e as situações</a>` })}
      ${bloco(`${base}/pasta/videos`, 'Vídeos', '🎥', corpoPasta('videos'), { drive: drive.videos && drive.videos.link, extra: `<a class="peq lc-dentro" href="${base}/pasta/videos">Ver a lista e as situações</a>` })}
      ${bloco(`${base}/pasta/artes`, 'Artes', '🖼', corpoPasta('artes'))}
      ${bloco(`${base}/pasta/materiais`, 'Materiais de marketing', '📎', corpoPasta('materiais'))}
      ${bloco(`${base}/dinheiro`, 'Dinheiro do lançamento', '💰', `<div class="lc-nums3"><div><b>${reais(dn.custo)}</b><span>gasto até agora</span></div><div><b>${reais(dn.porMatricula)}</b><span>por matrícula</span></div><div><b>${dn.retorno != null ? `${dn.retorno.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}×` : '—'}</b><span>retorno</span></div></div>
        ${dn.verba != null ? `<p class="peq mt">Verba de anúncios: ${reais(dn.anuncios)} de ${reais(dn.verba)}</p>` : '<p class="peq mt apagado">Sem verba de anúncios definida.</p>'}`)}
      ${bloco(`${base}/decisoes`, 'Decisões pendentes', '⚖️', abertas.length ? `<p class="lc-grande">${abertas.length}</p><p class="peq apagado">em aberto</p>
        <p class="peq mt">${esc(abertas.filter((x) => x.prazo).sort((a, b) => a.prazo.localeCompare(b.prazo))[0] ? `Próxima: ${abertas.filter((x) => x.prazo).sort((a, b) => a.prazo.localeCompare(b.prazo))[0].pergunta} (até ${L.diaCurto(abertas.filter((x) => x.prazo).sort((a, b) => a.prazo.localeCompare(b.prazo))[0].prazo)})` : '')}</p>` : '<p class="peq">Tudo decidido. ✓</p>')}
      ${bloco(`${base}/tarefas`, 'Tarefas', '✅', `<div class="lc-nums3"><div><b>${tarAbertas.length}</b><span>a fazer</span></div><div><b class="${atrasadas.length ? 'lc-vermelho' : ''}">${atrasadas.length}</b><span>atrasadas</span></div><div><b>${tar.length - tarAbertas.length}</b><span>feitas</span></div></div>`)}
      ${bloco(`${base}/comercial/objecoes`, 'Objeções ouvidas', '💬', ob.length ? `<ol class="lc-mini">${ob.slice(0, 3).map((o) => `<li>${esc(o.nome)} <b>${o.n}</b></li>`).join('')}</ol>` : '<p class="peq apagado">Nenhuma objeção marcada ainda. Na ficha de cada pessoa, marque o que fez ela travar.</p>')}
      ${bloco(`${base}/fechamento`, 'Fechamento', '🏁', `<p class="peq">${l.situacao === 'encerrado' ? 'Lançamento encerrado. Veja os números finais e o que aprendemos.' : 'Números finais, o que funcionou, o que mudar e a lista do "agora não" para a próxima turma.'}</p>
        <p class="peq mt">${pessoas.filter((p) => p.etapa === 'agora_nao').length} pessoas no "agora não"</p>`)}
    </div>
    ${d.erros.length ? `<div class="aviso erro mt">Algumas partes não carregaram: ${esc(d.erros.join(' · '))}</div>` : ''}`;

  el.querySelector('#lc-editar').addEventListener('click', () => editar(ctx, l, recarregar));
  el.querySelectorAll('.lc-bloco').forEach((b) => {
    const ir = () => { if (b.dataset.fora) window.open(b.dataset.ir, '_blank', 'noopener'); else location.hash = b.dataset.ir; };
    b.addEventListener('click', (ev) => { if (ev.target.closest('a')) return; ir(); });
    b.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.target.closest('a')) ir(); });
  });
  // primeira vez: cria as pastas do Drive (e dá acesso às sócias) sem ninguém precisar clicar
  if (!drive.pasta || !drive.reels || !drive.videos || !drive.artes || !drive.materiais) criarPastas(el, l, recarregar);
  else contarPastas(el, l, pecas);
}

// quantos arquivos há em cada pasta do Drive, com as miniaturas dos mais novos
function contarPastas(el, l, pecas) {
  for (const [pasta] of L.PASTAS) {
    const alvo = el.querySelector(`[data-pasta-conta="${pasta}"]`);
    if (!alvo) continue;
    api({ acao: 'listar', lancamento_id: l.id, pasta }).then((r) => {
      if (!r.ok || !alvo.isConnected) return;
      const itens = L.juntarPecas(r.arquivos, pecas, pasta).filter((x) => x.arquivo);
      const semArquivo = pecas.filter((p) => p.pasta === pasta && !p.drive_id).length;
      const minis = itens.filter((x) => x.arquivo.miniatura).slice(0, 4);
      alvo.innerHTML = `<p class="lc-grande">${itens.length}</p><p class="peq apagado">${itens.length === 1 ? 'arquivo na pasta' : 'arquivos na pasta'}${semArquivo ? ` · ${semArquivo} ${semArquivo === 1 ? 'para gravar ou fazer' : 'para gravar ou fazer'}` : ''}</p>
        ${minis.length ? `<div class="lc-minis mt">${minis.map((x) => `<img src="${esc(x.arquivo.miniatura)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`).join('')}</div>` : ''}`;
    });
  }
}

let criandoPastas = false;
async function criarPastas(el, l, recarregar) {
  if (criandoPastas) return;
  criandoPastas = true;
  const r = await api({ acao: 'pastas', lancamento_id: l.id });
  criandoPastas = false;
  if (r.ok) { avisar('Pastas do lançamento criadas no Google Drive.'); recarregar(); return; }
  el.querySelectorAll('[data-pasta-falta]').forEach((p) => {
    p.innerHTML = `${esc(r.mensagem || 'Não consegui criar a pasta no Drive.')} <button class="btn peq" type="button" data-tentar>Tentar de novo</button>`;
    p.querySelector('[data-tentar]').addEventListener('click', (ev) => { ev.stopPropagation(); p.textContent = 'Criando a pasta no Drive…'; criarPastas(el, l, recarregar); });
  });
}

// ---------- dinheiro ----------
function dinheiro(ctx, el, d, recarregar) {
  const { l, hoje, posts, despesas, pessoas } = d;
  const dn = L.dinheiro(l, { posts, despesas, pessoas }, hoje);
  const pl = L.placar(l, pessoas, hoje);
  const cat = (k) => (CATEGORIAS.find(([c]) => c === k) || [k, k || 'Outros'])[1];
  el.innerHTML = `${cabecalho(l, 'Dinheiro do lançamento', { sub: `Quanto foi gasto, quanto entra e quanto custou cada resultado. ${d.exemplo ? 'No exemplo, os gastos ficam só aqui (no lançamento de verdade, também aparecem no Financeiro).' : 'Os gastos lançados aqui também aparecem no Financeiro.'}`, acoes: '<button class="btn pri" type="button" id="dn-novo">+ Lançar um gasto</button>' })}
    <div class="grade g4">
      <div class="cartao numero"><b>${reais(dn.custo)}</b><span>gasto até agora</span></div>
      <div class="cartao numero"><b>${reais(dn.previsto)}</b><span>faturamento previsto (${pl.matriculas} matrículas)</span></div>
      <div class="cartao numero"><b>${reais(dn.recebido)}</b><span>já recebido</span></div>
      <div class="cartao numero"><b>${dn.retorno != null ? `${dn.retorno.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}×` : '—'}</b><span>cada real gasto voltou</span></div>
    </div>
    <div class="grade g2 mt">
      <div class="cartao"><h3>Anúncios</h3>
        <div class="campo mt"><label for="dn-verba">Verba planejada para anúncios (R$)</label><input type="number" id="dn-verba" min="0" step="0.01" value="${esc(l.verba_anuncios ?? '')}"><small id="dn-salvo" class="salvo"></small></div>
        <p class="mt">Gasto nos anúncios: <b>${centavos(dn.anuncios)}</b>${dn.verba != null ? ` · sobra <b>${centavos(dn.sobraVerba)}</b>` : ''}</p>
        ${dn.verba ? `<div class="lc-barra mt" aria-hidden="true"><i style="width:${Math.min(100, Math.round(dn.anuncios / dn.verba * 100))}%"></i></div>` : ''}
        <p class="peq apagado mt">O gasto dos anúncios vem dos números de cada anúncio em <a href="#/lancamentos/${l.id}/redes">Redes sociais</a>.</p></div>
      <div class="cartao"><h3>Quanto custou cada resultado</h3>
        <table class="mt"><tbody>
          <tr><td>Cada cadastro pelo site (${dn.cadastros})</td><td><b>${centavos(dn.porCadastro)}</b></td></tr>
          <tr><td>Cada entrevista (${pl.entrevistas})</td><td><b>${centavos(dn.porEntrevista)}</b></td></tr>
          <tr><td>Cada matrícula (${pl.matriculas})</td><td><b>${centavos(dn.porMatricula)}</b></td></tr>
        </tbody></table></div>
    </div>
    <div class="cartao mt"><h3>Outros gastos do lançamento</h3>
      ${despesas.length ? `<div class="tabela mt"><table><thead><tr><th>Data</th><th>O quê</th><th>Tipo</th><th>Valor</th><th>Pago</th></tr></thead><tbody>
        ${despesas.map((x) => `<tr><td>${dataBR(x.data)}</td><td>${esc(x.descricao || '')}</td><td>${esc(cat(x.categoria))}</td><td>${centavos(x.valor)}</td><td>${x.pago_em ? dataBR(x.pago_em) : '<span class="selo alerta">a pagar</span>'}</td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="3"><b>Total</b></td><td><b>${centavos(dn.outros)}</b></td><td></td></tr></tfoot></table></div>`
        : '<p class="peq apagado">Nenhum gasto lançado. Edição de vídeo, ferramentas, brindes, impressão: lance aqui para o custo do lançamento ficar certo.</p>'}</div>`;
  const s = autoSalvar({ indicador: el.querySelector('#dn-salvo'), salvar: async () => {
    const v = el.querySelector('#dn-verba').value;
    const r = await sb.from('lancamentos').update({ verba_anuncios: v === '' ? null : Number(v) }).eq('id', l.id);
    if (r.error) throw r.error;
  } });
  el.querySelector('#dn-verba').addEventListener('input', () => s.mudou());
  el.querySelector('#dn-novo').addEventListener('click', () => {
    const j = janela('Lançar um gasto do lançamento', `<form id="dn-f" class="grade" style="gap:12px" novalidate>
      <div class="campo"><label for="dn-desc">O que foi *</label><input type="text" id="dn-desc" maxlength="200" placeholder="Ex.: Edição dos reels"></div>
      <div class="grade g3" style="gap:12px">
        <div class="campo"><label for="dn-valor">Valor (R$) *</label><input type="number" id="dn-valor" min="0" step="0.01"></div>
        <div class="campo"><label for="dn-data">Data *</label><input type="date" id="dn-data" value="${hoje}"></div>
        <div class="campo"><label for="dn-cat">Tipo</label><select id="dn-cat" data-busca="nao">${CATEGORIAS.filter(([k]) => !['socia', 'parceiros', 'impostos', 'investimento', 'equipe'].includes(k)).map(([k, t]) => `<option value="${k}"${k === 'marketing' ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      </div>
      <label class="check"><input type="checkbox" id="dn-pago" checked> Já foi pago</label>
      <div class="linha"><button class="btn pri" type="submit">Lançar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 620 });
    const f = j.corpo.querySelector('#dn-f');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const desc = f.querySelector('#dn-desc').value.trim(), valor = Number(f.querySelector('#dn-valor').value), dia = f.querySelector('#dn-data').value;
      if (!desc || !(valor > 0) || !dia) { avisar('Preencha o que foi, o valor e a data.', true); return; }
      if (d.exemplo) {
        const ex = l.config.exemplo;
        const novo = { id: `g${Date.now()}`, data: dia, descricao: desc.slice(0, 300), valor, categoria: f.querySelector('#dn-cat').value, pago_em: f.querySelector('#dn-pago').checked ? dia : null };
        const re = await sb.from('lancamentos').update({ config: { ...l.config, exemplo: { ...ex, despesas: [...(ex.despesas || []), novo] } } }).eq('id', l.id);
        if (re.error) { avisar(explicarErro(re.error), true); return; }
        j.fechar(); avisar('Gasto lançado no exemplo.'); recarregar(); return;
      }
      const r = await sb.from('fin_despesas').insert({ descricao: `${desc} (lançamento ${l.nome})`.slice(0, 300), valor, data: dia, categoria: f.querySelector('#dn-cat').value,
        pago_em: f.querySelector('#dn-pago').checked ? dia : null, lancamento_id: l.id, origem: 'manual', criado_por: ctx.perfil.id, competencia: dia.slice(0, 7) });
      if (r.error) { avisar(explicarErro(r.error), true); return; }
      j.fechar(); avisar('Gasto lançado. Ele também aparece no Financeiro.'); recarregar();
    });
  });
}

// ---------- decisões ----------
function decisoes(ctx, el, d, recarregar) {
  const { l, hoje, decisoes: lista, equipe } = d;
  const abertas = lista.filter((x) => x.situacao !== 'decidida').sort((a, b) => String(a.prazo || '9').localeCompare(String(b.prazo || '9')) || a.ordem - b.ordem);
  const feitas = lista.filter((x) => x.situacao === 'decidida').sort((a, b) => String(b.decidido_em).localeCompare(String(a.decidido_em)));
  const prazo = (x) => { if (!x.prazo) return ''; const dd = L.diasEntre(hoje, x.prazo); return `<span class="selo ${dd < 0 ? 'erro' : dd <= 2 ? 'alerta' : 'neutro'}">${dd < 0 ? `atrasada desde ${L.diaCurto(x.prazo)}` : dd === 0 ? 'decidir hoje' : `até ${L.diaCurto(x.prazo)}`}</span>`; };
  const opcoes = (sel) => `<option value="">Sem dona</option>${equipe.map((p) => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}`;
  el.innerHTML = `${cabecalho(l, 'Decisões pendentes', { sub: 'Cada decisão com dona e prazo. Quando precisar do sim das outras, leve para a votação das sócias.', acoes: '<button class="btn pri" type="button" id="dc-nova">+ Nova decisão</button>' })}
    ${abertas.length ? `<div class="lista">${abertas.map((x) => `<div class="cartao lc-dec" data-id="${x.id}">
      <div class="linha" style="justify-content:space-between;align-items:flex-start"><div style="flex:1;min-width:240px"><h3>${esc(x.pergunta)}</h3>${x.detalhe ? `<p class="peq apagado mt" style="margin-top:4px">${esc(x.detalhe)}</p>` : ''}</div>${prazo(x)}</div>
      <div class="linha mt">
        <label class="peq">Dona <select data-dona data-busca="nao" style="width:auto">${opcoes(x.dona_id)}</select></label>
        <label class="peq">Prazo <input type="date" data-prazo value="${esc(x.prazo || '')}" style="width:auto"></label>
        <span style="flex:1"></span>
        ${x.aprovacao_id ? `<a class="btn peq" href="#/aprovacoes/${x.aprovacao_id}">Ver a votação</a>` : '<button class="btn peq" type="button" data-votar>Levar para votação</button>'}
        <button class="btn peq pri" type="button" data-decidir>Registrar a decisão</button>
        <button class="btn peq perigo" type="button" data-apagar title="Apagar">✕</button></div></div>`).join('')}</div>`
      : '<div class="vazio">Nenhuma decisão em aberto. ✓</div>'}
    ${feitas.length ? `<h2 class="mt2">Já decidido</h2><div class="lista mt">${feitas.map((x) => `<div class="cartao"><p class="peq apagado">${esc(x.pergunta)}</p><p class="mt" style="margin-top:6px"><b>${esc(x.decisao || '')}</b></p>
      <p class="peq apagado mt" style="margin-top:6px">${dataBR(x.decidido_em)}${x.decidido_por ? ` · ${esc(nomeDe(equipe, x.decidido_por))}` : ''} · <button class="btn-link peq" type="button" data-reabrir="${x.id}">reabrir</button></p></div>`).join('')}</div>` : ''}`;
  const salvar = async (id, mud) => { const r = await sb.from('lancamento_decisoes').update(mud).eq('id', id); if (r.error) avisar(explicarErro(r.error), true); else avisar('Salvo.'); return !r.error; };
  el.querySelectorAll('.lc-dec').forEach((c) => {
    const id = c.dataset.id; const x = lista.find((y) => y.id === id);
    c.querySelector('[data-dona]').addEventListener('change', (ev) => salvar(id, { dona_id: ev.target.value || null }));
    c.querySelector('[data-prazo]').addEventListener('change', (ev) => salvar(id, { prazo: ev.target.value || null }).then(recarregar));
    c.querySelector('[data-decidir]').addEventListener('click', () => {
      const j = janela('Registrar a decisão', `<p><b>${esc(x.pergunta)}</b></p><div class="campo mt"><label for="dc-txt">O que foi decidido *</label><textarea id="dc-txt" rows="4" maxlength="2000"></textarea></div>
        <div class="linha mt"><button class="btn pri" type="button" id="dc-ok">Salvar a decisão</button><button class="btn" type="button" data-fechar>Desistir</button></div>`);
      j.corpo.querySelector('#dc-ok').addEventListener('click', async () => {
        const t = j.corpo.querySelector('#dc-txt').value.trim();
        if (!t) { avisar('Escreva o que foi decidido.', true); return; }
        if (await salvar(id, { situacao: 'decidida', decisao: t, decidido_em: new Date().toISOString(), decidido_por: ctx.perfil.id })) { j.fechar(); recarregar(); }
      });
    });
    const votar = c.querySelector('[data-votar]');
    if (votar) votar.addEventListener('click', () => {
      if (d.exemplo) { soNoDeVerdade('No lançamento de verdade, este botão abre o pedido em Operações › Aprovações já preenchido, e as sócias votam (concordo, com ressalvas, discordo ou pedir reunião).'); return; }
      try {
        sessionStorage.setItem('mentorei.aprovacaoRascunho', JSON.stringify({
          titulo: x.pergunta.slice(0, 200),
          descricao: `Decisão pendente do lançamento ${l.nome}.${x.detalhe ? `\n\n${x.detalhe}` : ''}${x.prazo ? `\n\nPrecisamos decidir até ${L.diaCurto(x.prazo)}.` : ''}`,
          area: 'Marketing, novos negócios e tecnologia',
          anexos: [{ tipo: 'link', nome: 'Painel do lançamento', url: `${location.origin}/app.html#/lancamentos/${l.id}/decisoes` }],
          origem: { tipo: 'lancamento_decisao', id: x.id },
        }));
      } catch (_) { /* sem armazenamento: o pedido abre em branco */ }
      location.hash = '#/aprovacoes/nova';
    });
    c.querySelector('[data-apagar]').addEventListener('click', async () => {
      if (!confirm(`Apagar a decisão "${x.pergunta}"?`)) return;
      const r = await sb.from('lancamento_decisoes').delete().eq('id', id);
      if (r.error) avisar(explicarErro(r.error), true); else recarregar();
    });
  });
  el.querySelectorAll('[data-reabrir]').forEach((b) => b.addEventListener('click', async () => { if (await salvar(b.dataset.reabrir, { situacao: 'aberta' })) recarregar(); }));
  el.querySelector('#dc-nova').addEventListener('click', () => {
    const j = janela('Nova decisão', `<form id="dc-f" class="grade" style="gap:12px" novalidate>
      <div class="campo"><label for="dc-p">O que precisa ser decidido? *</label><input type="text" id="dc-p" maxlength="300"></div>
      <div class="campo"><label for="dc-d">Contexto (opcional)</label><textarea id="dc-d" rows="3" maxlength="2000"></textarea></div>
      <div class="grade g2" style="gap:12px"><div class="campo"><label for="dc-dona">Dona</label><select id="dc-dona" data-busca="nao">${opcoes(ctx.perfil.id)}</select></div>
        <div class="campo"><label for="dc-prazo">Prazo</label><input type="date" id="dc-prazo"></div></div>
      <div class="linha"><button class="btn pri" type="submit">Criar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`);
    const f = j.corpo.querySelector('#dc-f');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const p = f.querySelector('#dc-p').value.trim();
      if (!p) { avisar('Escreva a decisão.', true); return; }
      const r = await sb.from('lancamento_decisoes').insert({ lancamento_id: l.id, pergunta: p, detalhe: f.querySelector('#dc-d').value.trim() || null, dona_id: f.querySelector('#dc-dona').value || null,
        prazo: f.querySelector('#dc-prazo').value || null, ordem: lista.length + 1 });
      if (r.error) { avisar(explicarErro(r.error), true); return; }
      j.fechar(); recarregar();
    });
  });
}

// ---------- tarefas (Checklist, no grupo do lançamento) ----------
const SUGESTOES_TAREFAS = [
  'Fechar a lista de 15 a 20 nomes e mandar os convites', 'Escolher o SDR e passar os scripts', 'Montar o grupo Antessala e o calendário de conteúdo das férias',
  'Gravar os vídeos da Antessala antes das férias', 'Conferir o formulário do site e o aviso de novo candidato', 'Deixar o WhatsApp da plataforma ligado (chip, conta da Meta, modelos)',
  'Preparar o roteiro da entrevista de seleção', 'Preparar o contrato e o link de pagamento', 'Mensagem de boas-vindas para quem se matricular',
];
function tarefas(ctx, el, d, recarregar) {
  if (d.exemplo) return tarefasExemplo(ctx, el, d, recarregar);
  const { l, hoje, tarefas: lista } = d;
  const abertas = lista.filter((t) => t.situacao !== 'feita').sort((a, b) => String(a.prazo || '9').localeCompare(String(b.prazo || '9')));
  const feitas = lista.filter((t) => t.situacao === 'feita');
  const linhaT = (t) => `<a class="item" href="#/checklist/${t.id}"><span class="lc-ck ${t.situacao === 'feita' ? 'ok' : t.prazo && t.prazo < hoje ? 'atrasada' : ''}" aria-hidden="true">${t.situacao === 'feita' ? '✓' : ''}</span>
    <div><div class="nome">${esc(t.titulo)}</div><div class="info">${esc((t.responsaveis_nomes || []).join(', ') || 'Sem responsável')}</div></div>
    <span class="peq ${t.prazo && t.prazo < hoje && t.situacao !== 'feita' ? 'lc-vermelho' : 'apagado'}">${t.prazo ? (t.situacao !== 'feita' && t.prazo < hoje ? `atrasada · ${L.diaCurto(t.prazo)}` : L.diaComSemana(t.prazo)) : 'sem data'}</span></a>`;
  el.innerHTML = `${cabecalho(l, 'Tarefas do lançamento', { sub: `Ficam no Checklist, na lista "${esc(l.grupo_checklist || '')}", e entram na agenda de quem é responsável.`, acoes: '<button class="btn pri" type="button" id="tf-nova">+ Nova tarefa</button>' })}
    ${!l.grupo_checklist ? '<div class="aviso">Este lançamento não tem lista no Checklist. Abra <b>Dados do lançamento</b> e salve de novo.</div>' : ''}
    ${abertas.length ? `<div class="lista">${abertas.map(linhaT).join('')}</div>` : '<div class="vazio">Nenhuma tarefa em aberto.</div>'}
    ${feitas.length ? `<details class="mt2"><summary><b>Feitas (${feitas.length})</b></summary><div class="lista mt">${feitas.map(linhaT).join('')}</div></details>` : ''}
    <div class="cartao mt2"><h3>Sugestões para este lançamento</h3><p class="peq apagado">Clique para criar já com o nome preenchido. Você escolhe quem faz e a data.</p>
      <div class="chips mt">${SUGESTOES_TAREFAS.filter((s) => !lista.some((t) => t.titulo === s)).map((s) => `<button class="chip lc-sug" type="button" data-sug="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div></div>`;
  const nova = async (titulo = '') => { const { novaAtividade } = await import('./checklist.js'); novaAtividade(ctx, { grupo: l.grupo_checklist || '', titulo, aoMudar: recarregar }); };
  el.querySelector('#tf-nova').addEventListener('click', () => nova());
  el.querySelectorAll('[data-sug]').forEach((b) => b.addEventListener('click', () => nova(b.dataset.sug)));
}

// no exemplo as tarefas ficam dentro do próprio exemplo (não vão para o Checklist nem para a agenda de ninguém)
function tarefasExemplo(ctx, el, d, recarregar) {
  const { l, hoje, tarefas: lista, equipe } = d;
  const abertas = lista.filter((t) => t.situacao !== 'feita').sort((a, b) => String(a.prazo || '9').localeCompare(String(b.prazo || '9')));
  const feitas = lista.filter((t) => t.situacao === 'feita');
  const linhaT = (t) => `<div class="item"><button class="lc-ck ${t.situacao === 'feita' ? 'ok' : t.prazo && t.prazo < hoje ? 'atrasada' : ''}" type="button" data-marcar="${esc(t.id)}" title="${t.situacao === 'feita' ? 'Voltar para a fazer' : 'Marcar como feita'}" aria-label="${t.situacao === 'feita' ? 'Voltar para a fazer' : 'Marcar como feita'}">${t.situacao === 'feita' ? '✓' : ''}</button>
    <div><div class="nome">${esc(t.titulo)}</div><div class="info">${esc((t.responsaveis_nomes || []).join(', ') || 'Sem responsável')}</div></div>
    <span class="peq ${t.prazo && t.prazo < hoje && t.situacao !== 'feita' ? 'lc-vermelho' : 'apagado'}">${t.prazo ? (t.situacao !== 'feita' && t.prazo < hoje ? `atrasada · ${L.diaCurto(t.prazo)}` : L.diaComSemana(t.prazo)) : 'sem data'}</span></div>`;
  el.innerHTML = `${cabecalho(l, 'Tarefas do lançamento', { sub: 'No lançamento de verdade, as tarefas ficam no Checklist e entram na agenda de quem é responsável. No exemplo, ficam só aqui.', acoes: '<button class="btn pri" type="button" id="tf-nova">+ Nova tarefa</button>' })}
    ${abertas.length ? `<div class="lista">${abertas.map(linhaT).join('')}</div>` : '<div class="vazio">Nenhuma tarefa em aberto.</div>'}
    ${feitas.length ? `<details class="mt2" open><summary><b>Feitas (${feitas.length})</b></summary><div class="lista mt">${feitas.map(linhaT).join('')}</div></details>` : ''}
    <div class="cartao mt2"><h3>Sugestões para este lançamento</h3><p class="peq apagado">Clique para criar já com o nome preenchido.</p>
      <div class="chips mt">${SUGESTOES_TAREFAS.filter((s) => !lista.some((t) => t.titulo === s)).map((s) => `<button class="chip lc-sug" type="button" data-sug="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div></div>`;
  const gravar = async (tarefas_) => {
    const r = await sb.from('lancamentos').update({ config: { ...l.config, exemplo: { ...l.config.exemplo, tarefas: tarefas_ } } }).eq('id', l.id);
    if (r.error) { avisar(explicarErro(r.error), true); return false; }
    return true;
  };
  el.querySelectorAll('[data-marcar]').forEach((b) => b.addEventListener('click', async () => {
    const novas = lista.map((t) => (t.id === b.dataset.marcar ? { ...t, situacao: t.situacao === 'feita' ? 'aberta' : 'feita', feita_em: t.situacao === 'feita' ? null : new Date().toISOString() } : t));
    if (await gravar(novas)) recarregar();
  }));
  const nova = (titulo = '') => {
    const j = janela('Nova tarefa (exemplo)', `<form id="tx-f" class="grade" style="gap:12px" novalidate>
      <div class="campo"><label for="tx-t">O que fazer *</label><input type="text" id="tx-t" maxlength="200" value="${esc(titulo)}"></div>
      <div class="grade g2" style="gap:12px"><div class="campo"><label for="tx-q">Quem faz</label><select id="tx-q" data-busca="nao"><option value="">A definir</option>${equipe.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></div>
        <div class="campo"><label for="tx-p">Prazo</label><input type="date" id="tx-p"></div></div>
      <p class="peq apagado">No lançamento de verdade, este formulário é o do Checklist: a pessoa recebe a tarefa por e-mail e ela entra na agenda.</p>
      <div class="linha"><button class="btn pri" type="submit">Criar</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 620 });
    const f = j.corpo.querySelector('#tx-f');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const t = f.querySelector('#tx-t').value.trim();
      if (!t) { avisar('Escreva a tarefa.', true); return; }
      const q = f.querySelector('#tx-q').value;
      const nova_ = { id: `t${Date.now()}`, titulo: t.slice(0, 200), prazo: f.querySelector('#tx-p').value || null, situacao: 'aberta', responsaveis: q ? [q] : [], responsaveis_nomes: q ? [nomeDe(equipe, q)] : [] };
      if (await gravar([...lista, nova_])) { j.fechar(); avisar('Tarefa criada no exemplo.'); recarregar(); }
    });
  };
  el.querySelector('#tf-nova').addEventListener('click', () => nova());
  el.querySelectorAll('[data-sug]').forEach((b) => b.addEventListener('click', () => nova(b.dataset.sug)));
}

// ---------- linha do tempo ----------
const TIPOS_MARCO = [['acao', 'Ação'], ['aquecimento', 'Aquecimento'], ['evento', 'Evento'], ['decisao', 'Decisão'], ['pausa', 'Pausa'], ['chegada', 'Chegada']];
function linhaDoTempo(ctx, el, d, recarregar) {
  const { l } = d;
  let marcos = L.marcosOrdenados(l.marcos).map((m) => ({ ...m }));
  el.innerHTML = `${cabecalho(l, 'Linha do tempo', { sub: 'As datas que não podem escapar. Aparecem no painel, com o que está acontecendo agora em destaque.', acoes: '<span class="salvo" id="lt-salvo"></span>' })}
    <div class="cartao"><div class="tabela"><table><thead><tr><th>O quê</th><th>De</th><th>Até</th><th>Tipo</th><th></th></tr></thead><tbody id="lt-linhas"></tbody></table></div>
      <button class="btn mt" type="button" id="lt-mais">+ Data</button></div>`;
  const s = autoSalvar({ indicador: el.querySelector('#lt-salvo'), salvar: async () => {
    const limpos = marcos.filter((m) => m.titulo && (m.de || m.ate)).map((m) => ({ id: m.id, titulo: m.titulo, de: m.de || m.ate, ate: m.ate || m.de, tipo: m.tipo || 'acao' }));
    const r = await sb.from('lancamentos').update({ marcos: limpos }).eq('id', l.id);
    if (r.error) throw r.error;
  } });
  const tb = el.querySelector('#lt-linhas');
  const desenhar = () => {
    tb.innerHTML = marcos.map((m, i) => `<tr data-i="${i}"><td><input type="text" data-k="titulo" maxlength="120" value="${esc(m.titulo || '')}" aria-label="O quê"></td>
      <td><input type="date" data-k="de" value="${esc(m.de || '')}" aria-label="De"></td><td><input type="date" data-k="ate" value="${esc(m.ate || '')}" aria-label="Até"></td>
      <td><select data-k="tipo" data-busca="nao" aria-label="Tipo">${TIPOS_MARCO.map(([k, t]) => `<option value="${k}"${(m.tipo || 'acao') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
      <td><button class="btn peq perigo" type="button" data-tirar title="Tirar">✕</button></td></tr>`).join('');
    tb.querySelectorAll('tr').forEach((tr) => {
      const m = marcos[Number(tr.dataset.i)];
      tr.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { m[inp.dataset.k] = inp.value; s.mudou(); }));
      tr.querySelector('[data-tirar]').addEventListener('click', () => { marcos = marcos.filter((x) => x !== m); desenhar(); s.mudou(); });
    });
  };
  desenhar();
  el.querySelector('#lt-mais').addEventListener('click', () => { marcos.push({ id: uid(), titulo: '', de: '', ate: '', tipo: 'acao' }); desenhar(); tb.querySelector('tr:last-child input').focus(); });
  return { sair: () => { s.agora(); s.parar(); } };
}

// ---------- fechamento ----------
function fechamento(ctx, el, d, recarregar) {
  const { l, hoje, pessoas, posts, despesas } = d;
  const pl = L.placar(l, pessoas, hoje);
  const conv = L.conversoes(pessoas);
  const dn = L.dinheiro(l, { posts, despesas, pessoas }, hoje);
  const tempo = L.tempoAteMatricula(pessoas);
  const agoraNao = pessoas.filter((p) => p.etapa === 'agora_nao').sort((a, b) => String(a.voltar_em || '9').localeCompare(String(b.voltar_em || '9')));
  const li = l.licoes || {};
  el.innerHTML = `${cabecalho(l, 'Fechamento do lançamento', { sub: 'O que aconteceu, o que aprendemos e quem já fica na fila da próxima turma.', acoes: `<span class="salvo" id="fc-salvo"></span>${l.situacao !== 'encerrado' ? '<button class="btn" type="button" id="fc-encerrar">Encerrar o lançamento</button>' : ''}` })}
    <div class="grade g4">
      <div class="cartao numero"><b>${pl.matriculas}${pl.meta ? ` de ${pl.meta}` : ''}</b><span>matrículas</span></div>
      <div class="cartao numero"><b>${reais(pl.previsto)}</b><span>faturamento</span></div>
      <div class="cartao numero"><b>${reais(dn.custo)}</b><span>custo do lançamento</span></div>
      <div class="cartao numero"><b>${tempo ? `${tempo.mediana} dias` : '—'}</b><span>do primeiro contato à matrícula</span></div>
    </div>
    <div class="cartao mt"><h3>Conversão</h3><div class="tabela mt"><table><tbody>${conv.map((c) => `<tr${c.geral ? ' class="lc-total"' : ''}><td>${esc(c.nome)}</td><td>${num(c.para)} de ${num(c.de)}</td><td><b>${pct(c.taxa)}</b></td></tr>`).join('')}</tbody></table></div></div>
    <div class="grade g2 mt">
      <div class="cartao"><h3>O que funcionou</h3><textarea class="mt" id="fc-func" rows="6" maxlength="6000" placeholder="O que repetir na próxima turma">${esc(li.funcionou || '')}</textarea></div>
      <div class="cartao"><h3>O que mudar na próxima</h3><textarea class="mt" id="fc-mudar" rows="6" maxlength="6000" placeholder="O que não deu certo e como fazer diferente">${esc(li.mudar || '')}</textarea></div>
    </div>
    <div class="cartao mt"><h3>"Agora não": a primeira lista da próxima turma</h3>
      ${agoraNao.length ? `<div class="tabela mt"><table><thead><tr><th>Nome</th><th>Por quê</th><th>Falar de novo em</th><th>Lista de</th></tr></thead><tbody>
        ${agoraNao.map((p) => `<tr><td>${esc(p.nome)}${p.whatsapp ? ` <a class="peq" href="https://wa.me/${L.zap(p.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</td><td>${esc(p.motivo || (p.objecoes || []).map(L.nomeObjecao).join(', ') || '')}</td><td>${p.voltar_em ? dataBR(p.voltar_em) : '—'}</td><td>${esc(nomeDe(d.equipe, p.socia_id) || L.nomeOrigem(p.origem))}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="peq apagado">Ninguém no "agora não".</p>'}</div>`;
  const s = autoSalvar({ indicador: el.querySelector('#fc-salvo'), salvar: async () => {
    const r = await sb.from('lancamentos').update({ licoes: { funcionou: el.querySelector('#fc-func').value, mudar: el.querySelector('#fc-mudar').value } }).eq('id', l.id);
    if (r.error) throw r.error;
  } });
  el.querySelectorAll('#fc-func, #fc-mudar').forEach((t) => t.addEventListener('input', () => s.mudou()));
  const enc = el.querySelector('#fc-encerrar');
  if (enc) enc.addEventListener('click', async () => {
    if (!confirm('Encerrar o lançamento? O site para de contar visitas e o painel fica só para consulta. Dá para reabrir em "Dados do lançamento".')) return;
    const r = await sb.from('lancamentos').update({ situacao: 'encerrado' }).eq('id', l.id);
    if (r.error) avisar(explicarErro(r.error), true); else { avisar('Lançamento encerrado.'); recarregar(); }
  });
  return { sair: () => { s.agora(); s.parar(); } };
}
