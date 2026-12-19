// Gestão › Lançamentos: site (com os números do contador), redes sociais (posts e anúncios com os números, e o conteúdo da
// Antessala) e as pastas do Google Drive (reels, vídeos, artes, materiais de marketing). Script 108.
// Decisão da Juliana (19/12/2026): vídeos e reels no Google Drive "por enquanto"; um clique entra direto na pasta certa. O banco da
// plataforma (Supabase grátis) guarda pouco, por isso artes e materiais também sobem para o Drive, pela plataforma.
import { sb, esc, avisar, explicarErro, dataBR, hojeISO } from '../base.js';
import { janela } from './agenda-dados.js';
import * as L from '../lancamento-regras.js';
import { cabecalho, api, num, pct, reais, centavos, nomeDe, reduzirImagem, tamanhoTexto, subirParaPasta } from './lancamento-dados.js';

export function render(ctx, el, d, params, q, recarregar) {
  if (params[0] === 'site') return site(ctx, el, d);
  if (params[0] === 'redes') return redes(ctx, el, d, params[1] === 'antessala', recarregar);
  if (params[0] === 'pasta') return pasta(ctx, el, d, params[1], recarregar);
}

// ---------- site ----------
function site(ctx, el, d) {
  const { l, hoje, visitas, pessoas } = d;
  const v7 = L.resumoVisitas(visitas, { desde: L.somarDias(hoje, -6) });
  const v30 = L.resumoVisitas(visitas, { desde: L.somarDias(hoje, -29) });
  const tudo = L.resumoVisitas(visitas);
  const doSite = pessoas.filter((p) => p.origem === 'site');
  const cad7 = doSite.filter((p) => String(p.criado_em).slice(0, 10) >= L.somarDias(hoje, -6)).length;
  const serie = L.serieDias(tudo.porDia, hoje, 21);
  const maxDia = Math.max(1, ...serie.map((x) => x.n));
  const tab = (titulo, linhas, vazio) => `<div class="cartao"><h3>${titulo}</h3>${linhas.length ? `<div class="tabela mt"><table><tbody>${linhas.slice(0, 12).map((x) => `<tr><td>${esc(x.k || '(sem nome)')}</td><td><b>${num(x.n)}</b></td></tr>`).join('')}</tbody></table></div>` : `<p class="peq apagado mt">${vazio}</p>`}</div>`;
  el.innerHTML = `${cabecalho(l, 'Site do lançamento', { sub: l.site_url ? `<a href="${esc(l.site_url)}" target="_blank" rel="noopener">${esc(l.site_url.replace(/^https?:\/\//, ''))}</a>` : 'Sem site cadastrado',
    acoes: l.site_url ? `<a class="btn pri" href="${esc(l.site_url)}" target="_blank" rel="noopener">Abrir o site ↗</a>` : '' })}
    <div class="lc-site-grade">
      ${l.site_url ? `<div class="cartao lc-site-moldura"><div class="lc-site-celular"><iframe src="${esc(l.site_url)}" title="O site como aparece no celular" loading="lazy"></iframe></div><p class="peq apagado mt">Como aparece no celular</p></div>` : ''}
      <div>
        <div class="grade g2">
          <div class="cartao numero"><b>${num(v7.visitas)}</b><span>visitas nos últimos 7 dias</span></div>
          <div class="cartao numero"><b>${num(cad7)}</b><span>cadastros nos últimos 7 dias</span></div>
          <div class="cartao numero"><b>${pct(tudo.visitas ? doSite.length / tudo.visitas : null)}</b><span>das visitas viram cadastro</span></div>
          <div class="cartao numero"><b>${num(tudo.cliques)}</b><span>cliques nos botões</span></div>
        </div>
        <div class="cartao mt"><h3>Visitas por dia (últimas 3 semanas)</h3>
          <div class="lc-colunas mt" role="img" aria-label="Visitas por dia">${serie.map((x) => `<div class="lc-col${x.dia === hoje ? ' hoje' : ''}" title="${esc(L.diaComSemana(x.dia))}: ${x.n} visitas"><i style="height:${Math.round(x.n / maxDia * 100)}%"></i><span>${x.dia.slice(8)}</span></div>`).join('')}</div>
          <p class="peq apagado mt">Total desde que o contador entrou: <b>${num(tudo.visitas)}</b> visitas · últimos 30 dias: <b>${num(v30.visitas)}</b>.</p></div>
      </div>
    </div>
    <div class="grade g2 mt">
      ${tab('De onde vieram', tudo.porOrigem, 'Ainda sem visitas contadas.')}
      ${tab('Por campanha e anúncio', tudo.porCampanha, 'Nenhuma visita com link de campanha (utm) ainda.')}
      ${tab('Páginas mais vistas', tudo.porPagina, 'Ainda sem visitas contadas.')}
      ${tab('Botões mais clicados', tudo.porBotao, 'Ainda sem cliques contados.')}
    </div>
    <details class="cartao mt"><summary><b>Como o contador funciona</b></summary>
      <p class="peq mt">O site manda para a plataforma, a cada página aberta, só a página, de onde a pessoa veio (Instagram, Google, link de campanha) e o dia. Não usa cookie e não guarda nada de quem visitou: o painel só vê a soma de cada dia. Os cadastros vêm do formulário do site, que já cai em Comercial › Vendas e entra sozinho na lista deste lançamento.</p>
      ${!tudo.visitas ? '<p class="peq mt"><b>Ainda não há visitas contadas.</b> O contador entra no site junto com a publicação deste painel.</p>' : ''}</details>`;
}

// ---------- redes sociais ----------
// na tabela, o engajamento vai numa coluna só (curtidas, comentários, envios e salvos); o detalhe fica na ficha de cada post
const COLUNAS = [['alcance', 'Alcance'], ['visualizacoes', 'Visualizações'], ['engajamento', 'Engajamento'], ['cliques', 'Cliques'], ['gasto', 'Gasto'], ['cadastros', 'Cadastros']];
const ENGAJ = ['curtidas', 'comentarios', 'compartilhamentos', 'salvos'];
function celula(n, k, total = false) {
  if (k === 'engajamento') { const tem = ENGAJ.some((x) => n[x] != null && n[x] !== ''); return tem || total ? num(ENGAJ.reduce((s, x) => s + (Number(n[x]) || 0), 0)) : '—'; }
  if (k === 'gasto') return n.gasto || total ? centavos(Number(n.gasto) || 0) : '—';
  return n[k] != null && n[k] !== '' ? num(Number(n[k])) : total ? '0' : '—';
}
function redes(ctx, el, d, soAntessala, recarregar) {
  const { l, hoje, posts, pecas, pessoas, equipe } = d;
  const rs = L.resumoRedes(posts);
  const meta = (l.config || {}).meta;
  const base = `#/lancamentos/${l.id}/redes`;
  const abas = `<div class="abas"><button type="button" class="${soAntessala ? '' : 'atual'}" data-ir="${base}">Posts e anúncios</button><button type="button" class="${soAntessala ? 'atual' : ''}" data-ir="${base}/antessala">Antessala (grupo de aquecimento)</button></div>`;
  if (soAntessala) {
    const lista = posts.filter((p) => p.rede === 'antessala').sort((a, b) => String(a.publicado_em || '9').localeCompare(String(b.publicado_em || '9')));
    const naAnte = pessoas.filter((p) => p.na_antessala);
    el.innerHTML = `${cabecalho(l, 'Antessala', { sub: 'O grupo de aquecimento no WhatsApp: o que vai para o grupo em cada dia e quem posta (a plataforma não administra o grupo).', acoes: '<button class="btn pri" type="button" id="rd-novo">+ Conteúdo da Antessala</button>' })}
      ${abas}
      <div class="grade g3"><div class="cartao numero"><b>${naAnte.length}</b><span>pessoas no grupo (marcadas na ficha)</span></div>
        <div class="cartao numero"><b>${lista.filter((p) => p.publicado_em && p.publicado_em >= hoje).length}</b><span>conteúdos marcados daqui para frente</span></div>
        <div class="cartao numero"><b>${lista.filter((p) => p.publicado_em && p.publicado_em < hoje).length}</b><span>já foram para o grupo</span></div></div>
      <div class="cartao mt"><h3>Calendário do grupo</h3>${lista.length ? `<div class="lista mt">${lista.map((p) => `<div class="item lc-post${p.publicado_em && p.publicado_em < hoje ? ' passou' : ''}" data-id="${p.id}"><span class="lc-ent-d"><b>${esc(L.diaCurto(p.publicado_em))}</b><span>${esc(p.publicado_em ? L.diaComSemana(p.publicado_em).split(',')[0] : '')}</span></span>
        <div><div class="nome">${esc(p.titulo || 'Sem título')}</div><div class="info">${esc(nomeDe(equipe, p.responsavel_id) || 'Sem quem posta')}${p.peca_id ? ` · peça: ${esc((pecas.find((x) => x.id === p.peca_id) || {}).titulo || '')}` : ''}</div></div>
        <button class="btn peq" type="button" data-editar>Abrir</button></div>`).join('')}</div>` : '<p class="peq apagado mt">Nada marcado. As sócias estão de férias de 31/12 a 17/01: deixe aqui o que o SDR ou a Cintia publicam em cada dia.</p>'}</div>`;
  } else {
    const ordem = [...posts.filter((p) => p.rede !== 'antessala')].sort((a, b) => String(b.publicado_em || '').localeCompare(String(a.publicado_em || '')));
    el.innerHTML = `${cabecalho(l, 'Redes sociais', { sub: 'Os posts e anúncios do lançamento, patrocinados ou não, com os números.', acoes: '<button class="btn" type="button" id="rd-meta">Puxar os números da Meta</button><button class="btn pri" type="button" id="rd-novo">+ Post ou anúncio</button>' })}
      ${abas}
      <div class="grade g4">
        <div class="cartao numero"><b>${num(rs.posts)}</b><span>${rs.pagos} patrocinados · ${rs.organicos} orgânicos</span></div>
        <div class="cartao numero"><b>${num(rs.total.alcance)}</b><span>pessoas alcançadas</span></div>
        <div class="cartao numero"><b>${num(rs.engajamento)}</b><span>curtidas, comentários, envios e salvos</span></div>
        <div class="cartao numero"><b>${centavos(rs.pago.gasto)}</b><span>gasto em anúncios${rs.custoPorCadastro != null ? ` · ${centavos(rs.custoPorCadastro)} por cadastro` : ''}</span></div>
      </div>
      ${meta ? `<p class="peq apagado mt">Última leitura da Meta: ${dataBR(meta.em)} · ${meta.anuncios || 0} anúncios e ${meta.instagram || 0} posts${meta.avisos && meta.avisos.length ? ` · ${esc(meta.avisos.join(' · '))}` : ''}</p>` : ''}
      <div class="lc-filtro-redes chips mt"><button type="button" class="chip lc-chip ligado" data-f="">Todos</button><button type="button" class="chip lc-chip" data-f="pago">Patrocinados</button><button type="button" class="chip lc-chip" data-f="org">Orgânicos</button></div>
      <div class="cartao mt"><div class="tabela"><table class="lc-posts"><thead><tr><th>Post ou anúncio</th><th>Rede</th><th>Data</th>${COLUNAS.map(([, t]) => `<th>${t}</th>`).join('')}</tr></thead><tbody>
        ${ordem.map((p) => `<tr class="clicavel lc-post" data-id="${p.id}" data-tipo="${p.patrocinado ? 'pago' : 'org'}"><td><b>${esc(p.titulo || 'Sem título')}</b>${p.patrocinado ? ' <span class="selo alerta">patrocinado</span>' : ''}${p.numeros_origem === 'meta' ? ' <span class="selo neutro" title="Números lidos da Meta">Meta</span>' : ''}${p.link ? ` <a class="peq" href="${esc(p.link)}" target="_blank" rel="noopener">ver ↗</a>` : ''}</td>
          <td>${esc(L.nomeRede(p.rede))}</td><td>${p.publicado_em ? esc(L.diaCurto(p.publicado_em)) : '—'}</td>
          ${COLUNAS.map(([k]) => `<td>${celula(p.numeros || {}, k)}</td>`).join('')}</tr>`).join('')}
        ${ordem.length ? `<tr class="lc-total"><td><b>Total</b></td><td></td><td></td>${COLUNAS.map(([k]) => `<td><b>${celula(rs.total, k, true)}</b></td>`).join('')}</tr>` : ''}
      </tbody></table></div>${ordem.length ? '' : '<p class="peq apagado mt">Nenhum post ou anúncio cadastrado. Clique em <b>+ Post ou anúncio</b> e cole o link do post.</p>'}</div>
      <details class="cartao mt" id="rd-como"><summary><b>Como os números chegam aqui</b></summary>
        <p class="peq mt"><b>Hoje:</b> cada post ou anúncio recebe os números à mão (clique na linha). Para os anúncios, ponha o código da peça no nome do anúncio (ex.: <b>${esc(l.prefixo_anuncios || 'FM')}-R03 · Os erros</b>) e use o mesmo código no utm_content do link.</p>
        <p class="peq mt"><b>Automático:</b> quando a conta de empresa da Meta estiver pronta (a mesma do WhatsApp da plataforma), coloque na Netlify o token com as permissões de leitura de anúncios e do Instagram (META_TOKEN), o número da conta de anúncios (META_ADS_CONTA) e o id da conta do Instagram (META_IG_ID). Aí o botão <b>Puxar os números da Meta</b> traz os anúncios das campanhas que começam com <b>${esc(l.prefixo_anuncios || 'o prefixo do lançamento')}</b> e os posts cadastrados${(l.config || {}).hashtag ? ` ou com ${esc(l.config.hashtag)}` : ''}.</p></details>`;
    el.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
      el.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('ligado', x === b));
      el.querySelectorAll('tr.lc-post').forEach((tr) => { tr.hidden = !!b.dataset.f && tr.dataset.tipo !== b.dataset.f; });
    }));
    el.querySelector('#rd-meta').addEventListener('click', async (ev) => {
      const bt = ev.currentTarget; bt.disabled = true; bt.textContent = 'Puxando…';
      const r = await api({ acao: 'meta', lancamento_id: l.id });
      bt.disabled = false; bt.textContent = 'Puxar os números da Meta';
      if (r.ok) { avisar(`Números atualizados: ${r.anuncios} anúncios e ${r.instagram} posts.`); recarregar(); return; }
      if (r.falta) { el.querySelector('#rd-como').open = true; el.querySelector('#rd-como').scrollIntoView({ behavior: 'smooth' }); avisar('A ligação com a Meta ainda não foi feita. Veja como logo abaixo.', true); return; }
      avisar(r.mensagem || (r.avisos || []).join(' · ') || 'Não consegui ler a Meta.', !r.exemplo);
    });
  }
  el.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.ir; }));
  el.querySelector('#rd-novo').addEventListener('click', () => fichaPost(ctx, d, soAntessala ? { rede: 'antessala', publicado_em: hoje } : null, recarregar));
  el.querySelectorAll('.lc-post').forEach((tr) => tr.addEventListener('click', (ev) => { if (ev.target.closest('a')) return; fichaPost(ctx, d, posts.find((p) => p.id === tr.dataset.id), recarregar); }));
}

function fichaPost(ctx, d, p, recarregar) {
  const { l, pecas, equipe } = d;
  const novo = !p || !p.id;
  const x = { rede: 'instagram', patrocinado: false, numeros: {}, ...(p || {}) };
  const ante = x.rede === 'antessala';
  const html = `<form id="po-f" class="grade" style="gap:12px" novalidate>
    <div class="campo"><label for="po-tit">${ante ? 'O que vai para o grupo *' : 'Nome do post ou anúncio *'}</label><input type="text" id="po-tit" maxlength="200" value="${esc(x.titulo || '')}" placeholder="${ante ? 'Ex.: Vídeo da Claudia sobre o primeiro mentorado' : 'Ex.: Reel Os erros'}"></div>
    <div class="grade g3" style="gap:12px">
      <div class="campo"><label for="po-rede">Onde</label><select id="po-rede" data-busca="nao">${L.REDES.map(([k, t]) => `<option value="${k}"${x.rede === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="campo"><label for="po-data">${ante ? 'Dia' : 'Publicado em'}</label><input type="date" id="po-data" value="${esc(x.publicado_em || '')}"></div>
      ${ante ? `<div class="campo"><label for="po-quem">Quem posta</label><select id="po-quem" data-busca="nao"><option value="">A definir</option>${equipe.map((e) => `<option value="${e.id}"${e.id === x.responsavel_id ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>`
        : `<label class="check" style="align-self:end"><input type="checkbox" id="po-pago"${x.patrocinado ? ' checked' : ''}> Patrocinado (anúncio)</label>`}
    </div>
    ${ante ? '' : `<div class="campo"><label for="po-link">Link do post</label><input type="url" id="po-link" maxlength="400" value="${esc(x.link || '')}" placeholder="https://www.instagram.com/reel/…"></div>`}
    <div class="campo"><label for="po-peca">Peça usada (opcional)</label><select id="po-peca"><option value="">Nenhuma</option>${pecas.map((c) => `<option value="${c.id}"${c.id === x.peca_id ? ' selected' : ''}>${esc(L.nomePasta(c.pasta))}: ${esc(c.titulo)}${c.codigo ? ` (${esc(c.codigo)})` : ''}</option>`).join('')}</select></div>
    ${ante ? '' : `<div><span class="rotulo">Números</span>${x.numeros_origem === 'meta' ? '<p class="peq apagado">Lidos da Meta; se mudar aqui, a próxima leitura da Meta troca de novo.</p>' : ''}
      <div class="grade g3 mt" style="gap:10px">${L.NUMEROS.map(([k, t]) => `<div class="campo"><label for="po-n-${k}">${t}</label><input type="number" id="po-n-${k}" data-num="${k}" min="0" step="${k === 'gasto' ? '0.01' : '1'}" value="${esc((x.numeros || {})[k] ?? '')}"></div>`).join('')}</div></div>`}
    <div class="linha"><button class="btn pri" type="submit">${novo ? 'Incluir' : 'Salvar'}</button><button class="btn" type="button" data-fechar>Desistir</button>
      ${!novo ? '<button class="btn perigo" type="button" id="po-apagar" style="margin-left:auto">Apagar</button>' : ''}</div></form>`;
  const j = janela(novo ? (ante ? 'Conteúdo da Antessala' : 'Novo post ou anúncio') : (x.titulo || 'Post'), html, { largura: 760 });
  const f = j.corpo.querySelector('#po-f');
  const v = (id) => { const e = f.querySelector(id); return e ? e.value.trim() : ''; };
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!v('#po-tit')) { avisar('Escreva o nome.', true); return; }
    const numeros = { ...(x.numeros || {}) };
    f.querySelectorAll('[data-num]').forEach((i) => { if (i.value === '') delete numeros[i.dataset.num]; else numeros[i.dataset.num] = Number(i.value); });
    const mudouNumeros = JSON.stringify(numeros) !== JSON.stringify(x.numeros || {});
    const dados = { titulo: v('#po-tit'), rede: v('#po-rede'), publicado_em: v('#po-data') || null, peca_id: v('#po-peca') || null,
      ...(f.querySelector('#po-link') ? { link: v('#po-link') || null } : {}), ...(f.querySelector('#po-pago') ? { patrocinado: f.querySelector('#po-pago').checked } : {}),
      ...(f.querySelector('#po-quem') ? { responsavel_id: v('#po-quem') || null } : {}), numeros, ...(mudouNumeros ? { numeros_em: new Date().toISOString(), numeros_origem: 'manual' } : {}) };
    const r = novo ? await sb.from('lancamento_posts').insert({ ...dados, lancamento_id: l.id }) : await sb.from('lancamento_posts').update(dados).eq('id', x.id);
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    // a peça usada num post passa a "Publicado"
    if (dados.peca_id && dados.publicado_em && dados.publicado_em <= hojeISO()) await sb.from('lancamento_pecas').update({ situacao: 'publicado' }).eq('id', dados.peca_id).in('situacao', ['pronto', 'aprovar']).then(() => {}, () => {});
    j.fechar(); avisar('Salvo.'); recarregar();
  });
  const ap = f.querySelector('#po-apagar');
  if (ap) ap.addEventListener('click', async () => {
    if (!confirm('Apagar este post do painel? (No Instagram nada muda.)')) return;
    const r = await sb.from('lancamento_posts').delete().eq('id', x.id);
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    j.fechar(); recarregar();
  });
}

// ---------- pastas do Drive ----------
async function pasta(ctx, el, d, qual, recarregar) {
  const { l, pecas, equipe } = d;
  if (!L.PASTAS.some(([k]) => k === qual)) { location.replace(`#/lancamentos/${l.id}`); return; }
  const nome = L.nomePasta(qual);
  const dr = (l.drive || {})[qual];
  const ehVideo = qual === 'reels' || qual === 'videos';
  el.innerHTML = `${cabecalho(l, nome, { sub: `Os arquivos ficam na pasta do lançamento no Google Drive. Suba por aqui ${ehVideo ? '(vídeo de qualquer tamanho)' : '(qualquer tamanho)'} e baixe cada um pelo botão <b>Baixar</b>.`,
    acoes: `${dr && dr.link ? `<a class="btn" href="${esc(dr.link)}" target="_blank" rel="noopener">Abrir a pasta no Drive ↗</a>` : d.exemplo ? '<button class="btn" type="button" id="pa-drive-ex">Abrir a pasta no Drive ↗</button>' : ''}<button class="btn pri" type="button" id="pa-novo">+ Inserir ${qual === 'artes' ? 'nova' : 'novo'}</button>` })}
    <div id="pa-aviso"></div><div id="pa-grade"><p class="carregando">Lendo a pasta no Drive…</p></div>
    <div id="pa-acesso" class="mt2"></div>`;
  if (!dr) {
    el.querySelector('#pa-aviso').innerHTML = '<div class="aviso mb">A pasta ainda não foi criada no Drive. <button class="btn peq" type="button" id="pa-criar">Criar as pastas agora</button></div>';
    el.querySelector('#pa-criar').addEventListener('click', async (ev) => {
      ev.currentTarget.disabled = true;
      const r = await api({ acao: 'pastas', lancamento_id: l.id });
      if (r.ok) recarregar(); else { avisar(r.mensagem || 'Não consegui criar as pastas.', true); ev.currentTarget.disabled = false; }
    });
  }
  let arquivos = null;
  const desenhar = () => {
    const itens = L.juntarPecas(arquivos, pecas, qual);
    const g = el.querySelector('#pa-grade');
    if (!itens.length) { g.innerHTML = '<div class="vazio">Nada aqui ainda. Clique em <b>+ Inserir</b> para subir.</div>'; return; }
    g.innerHTML = `<div class="lc-pecas">${itens.map((it, i) => {
      const a = it.arquivo;
      const mini = a && a.miniatura ? `<img src="${esc(a.miniatura)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'lc-peca-ic',textContent:'${ehVideo ? '🎬' : '📄'}'}))">`
        : `<span class="lc-peca-ic">${ehVideo ? '🎬' : it.mime && /image/.test(it.mime) ? '🖼' : '📄'}</span>`;
      return `<div class="cartao lc-peca" data-i="${i}">
        ${(a && a.link) || it.link ? `<a class="lc-peca-mini" href="${esc((a && a.link) || it.link)}" target="_blank" rel="noopener">` : '<span class="lc-peca-mini">'}${mini}${a && a.duracao ? `<span class="lc-dur">${Math.floor(a.duracao / 60)}:${String(a.duracao % 60).padStart(2, '0')}</span>` : ''}${(a && a.link) || it.link ? '</a>' : '</span>'}
        <div class="lc-peca-txt"><b>${esc(it.titulo)}</b>
          <p class="peq apagado">${esc([a && a.quem, a ? dataBR(a.criado) : it.criado_em ? dataBR(it.criado_em) : '', a && tamanhoTexto(a.tamanho)].filter(Boolean).join(' · '))}${it.sumiu ? ' · <span class="lc-vermelho">não está mais no Drive</span>' : ''}${!a && !it.drive_id ? (it.link ? ' · link' : ' · sem arquivo') : ''}</p>
          ${botoesArquivo(a, it)}
          <div class="linha mt" style="gap:6px"><select data-sit data-busca="nao" aria-label="Situação">${L.SITUACOES_PECA.map(([k, t]) => `<option value="${k}"${(it.situacao || 'pronto') === k ? ' selected' : ''}>${t}</option>`).join('')}</select>
            <input type="text" data-cod maxlength="40" placeholder="Código" value="${esc(it.codigo || '')}" aria-label="Código do criativo" style="width:110px"></div>
          <select data-resp data-busca="nao" class="mt" aria-label="Quem cuida"><option value="">Quem cuida: a definir</option>${equipe.map((e) => `<option value="${e.id}"${e.id === it.responsavel_id ? ' selected' : ''}>Quem cuida: ${esc(e.nome)}</option>`).join('')}</select>
        </div></div>`;
    }).join('')}</div>`;
    g.querySelectorAll('.lc-peca').forEach((c) => {
      const it = itens[Number(c.dataset.i)];
      const gravar = async (mud) => {
        const corpo = { ...mud };
        let r;
        if (it.id) r = await sb.from('lancamento_pecas').update(corpo).eq('id', it.id).select().single();
        else r = await sb.from('lancamento_pecas').insert({ lancamento_id: l.id, pasta: qual, titulo: it.titulo, drive_id: it.drive_id, link: it.arquivo && it.arquivo.link, mime: it.arquivo && it.arquivo.mime, tamanho: it.arquivo && it.arquivo.tamanho, ...corpo }).select().single();
        if (r.error) { avisar(explicarErro(r.error), true); return; }
        Object.assign(it, r.data); if (!pecas.some((p) => p.id === r.data.id)) pecas.push(r.data);
        avisar('Salvo.');
      };
      c.querySelector('[data-sit]').addEventListener('change', (ev) => gravar({ situacao: ev.target.value }));
      c.querySelector('[data-resp]').addEventListener('change', (ev) => gravar({ responsavel_id: ev.target.value || null }));
      c.querySelector('[data-cod]').addEventListener('change', (ev) => gravar({ codigo: ev.target.value.trim() || null }));
    });
  };
  if (dr) {
    const r = await api({ acao: 'listar', lancamento_id: l.id, pasta: qual });
    if (r.ok) {
      arquivos = r.arquivos || [];
      if (!r.completo) el.querySelector('#pa-aviso').innerHTML = `<div class="aviso mb">Aparecem aqui os arquivos que subiram <b>pela plataforma</b>. Para mostrar também o que vocês sobem direto no Drive, a conta do Google da Mentorei precisa dar a permissão completa do Drive uma vez: no <a href="#/painel">Painel</a>, clique em <b>Conectar Google Agenda</b> com a conta ${esc((l.drive || {}).dona || 'da Mentorei')} e aceite o Drive. <a href="${esc(dr.link)}" target="_blank" rel="noopener">A pasta no Drive</a> sempre tem tudo.</div>`;
    } else {
      el.querySelector('#pa-aviso').innerHTML = `<div class="aviso erro">${esc(r.mensagem || 'Não consegui ler a pasta no Drive.')} Mostrando o que está anotado no painel.</div>`;
    }
  }
  desenhar();
  acessos(el.querySelector('#pa-acesso'), d, recarregar);
  const drEx = el.querySelector('#pa-drive-ex');
  if (drEx) drEx.addEventListener('click', () => avisar('No exemplo, a pasta é de mentira. No lançamento de verdade, este botão abre a pasta do lançamento no Google Drive, onde vocês arrastam os vídeos.'));
  el.querySelector('#pa-novo').addEventListener('click', () => inserir(ctx, d, qual, () => recarregar()));
}

// Baixar (arquivo do Drive; documento do Google sai em PDF) e Abrir (no Drive ou o link anotado)
function botoesArquivo(a, it) {
  const baixar = a && (a.baixar || (a.id ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(a.id)}` : ''));
  const abrir = (a && a.link) || it.link;
  if (!baixar && !abrir) return '';
  return `<div class="linha lc-peca-acoes">${baixar ? `<a class="btn peq pri" href="${esc(baixar)}" target="_blank" rel="noopener" title="Baixa o arquivo pelo Google Drive">↓ Baixar</a>` : ''}${abrir ? `<a class="btn peq" href="${esc(abrir)}" target="_blank" rel="noopener">Abrir ↗</a>` : ''}</div>`;
}

// quem tem acesso à pasta do lançamento no Drive
function acessos(el, d, recarregar) {
  const { l } = d;
  const dr = l.drive || {};
  if (!dr.pasta) return;
  const lista = dr.acesso || [];
  el.innerHTML = `<div class="cartao"><h3>Quem mexe nas pastas do Drive</h3>
    <p class="peq apagado">A pasta é da conta ${esc(dr.dona || 'do Google da Mentorei')}. Quem está aqui pode subir, mudar e apagar arquivos.</p>
    <ul class="lc-acessos mt">${lista.map((a) => `<li>${a.ok ? '✓' : '⚠️'} <b>${esc(a.nome || a.email)}</b> <span class="peq apagado">${esc(a.email)}</span>${a.ok ? '' : `<br><span class="peq lc-vermelho">${esc(a.erro || 'Sem acesso.')}</span>${a.precisaAvisar ? ` <button class="btn peq" type="button" data-avisar="${esc(a.email)}" data-nome="${esc(a.nome || '')}">Mandar o convite do Google por e-mail</button>` : ''}`}</li>`).join('')}</ul>
    <form class="linha mt" id="ac-f"><input type="email" id="ac-email" placeholder="E-mail de mais alguém (ex.: o SDR)" style="max-width:320px"><button class="btn peq" type="submit">Dar acesso</button></form></div>`;
  const dar = async (email, avisar_, nome) => {
    const r = await api({ acao: 'acesso', lancamento_id: l.id, email, avisar: avisar_, nome });
    if (r.ok) { avisar(avisar_ ? 'O Google mandou o convite por e-mail.' : 'Acesso dado.'); recarregar(); return; }
    avisar(r.mensagem || 'Não deu para dar acesso.', !r.exemplo);
    if (r.drive) recarregar();
  };
  el.querySelectorAll('[data-avisar]').forEach((b) => b.addEventListener('click', () => {
    if (!confirm(`O Google vai mandar um e-mail para ${b.dataset.avisar} com o convite para a pasta. Pode mandar?`)) return;
    dar(b.dataset.avisar, true, b.dataset.nome);
  }));
  el.querySelector('#ac-f').addEventListener('submit', (ev) => { ev.preventDefault(); const e = el.querySelector('#ac-email').value.trim(); if (e) dar(e, false); });
}

// + Inserir novo: sobe um ou mais arquivos de qualquer tamanho para a pasta do Drive (em partes, direto para o Google)
// ou anota uma peça sem arquivo (ideia, para gravar)
function inserir(ctx, d, qual, depois) {
  const { l } = d;
  const ehVideo = qual === 'reels' || qual === 'videos';
  const j = janela(`Inserir em ${L.nomePasta(qual)}`, `<form id="in-f" class="grade" style="gap:12px" novalidate>
    <div class="campo"><label for="in-arq">${ehVideo ? 'Vídeos' : 'Arquivos'} (pode escolher vários; qualquer tamanho)</label><input type="file" id="in-arq" multiple${ehVideo ? ' accept="video/*,.mov,.mp4,.m4v,.avi,.mkv,.webm"' : ''}>
      <small>${ehVideo ? 'Vídeo grande demora: deixe esta janela aberta até terminar.' : 'Imagem, PDF, apresentação, documento, vídeo… Foto grande é reduzida antes de subir.'}</small></div>
    <div class="campo"><label for="in-tit">Nome no painel</label><input type="text" id="in-tit" maxlength="200" placeholder="${ehVideo ? 'Ex.: Reel A Caixa (Claudia)' : 'Ex.: Carrossel Os 3 erros'}"><small>Com vários arquivos, cada um fica com o próprio nome. Sem arquivo, anota uma peça que ainda vai ser feita.</small></div>
    <div class="grade g2" style="gap:12px"><div class="campo"><label for="in-cod">Código do criativo (opcional)</label><input type="text" id="in-cod" maxlength="40" placeholder="${esc(l.prefixo_anuncios || 'FM')}-A01"></div>
      <div class="campo"><label for="in-sit">Situação</label><select id="in-sit" data-busca="nao">${L.SITUACOES_PECA.map(([k, t]) => `<option value="${k}"${k === 'pronto' ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <div id="in-prog" class="lc-envio" hidden><div class="lc-envio-barra"><i></i></div><p class="peq" id="in-st"></p></div>
    <div class="linha"><button class="btn pri" type="submit">Subir para o Drive</button><button class="btn" type="button" data-fechar>Desistir</button></div></form>`, { largura: 640 });
  const f = j.corpo.querySelector('#in-f');
  const inp = f.querySelector('#in-arq');
  const botao = f.querySelector('button[type=submit]');
  inp.addEventListener('change', () => { botao.textContent = inp.files.length ? 'Subir para o Drive' : 'Anotar sem arquivo'; });
  botao.textContent = 'Anotar sem arquivo';
  let enviando = false;
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (enviando) return;
    const titulo = f.querySelector('#in-tit').value.trim();
    const codigo = f.querySelector('#in-cod').value.trim();
    const situacao = f.querySelector('#in-sit').value;
    const arquivos = [...inp.files];
    if (!arquivos.length) {
      if (!titulo) { avisar('Escolha o arquivo ou escreva o nome da peça.', true); return; }
      const r = await sb.from('lancamento_pecas').insert({ lancamento_id: l.id, pasta: qual, titulo, codigo: codigo || null, situacao: ehVideo && situacao === 'pronto' ? 'gravar' : situacao });
      if (r.error) { avisar(explicarErro(r.error), true); return; }
      j.fechar(); avisar('Anotado.'); depois(); return;
    }
    enviando = true; botao.disabled = true;
    const caixa = f.querySelector('#in-prog'); caixa.hidden = false;
    const barra = caixa.querySelector('i'); const st = f.querySelector('#in-st');
    const total = arquivos.reduce((s, a) => s + a.size, 0);
    let antes = 0, ok = 0;
    const erros = [];
    for (const [i, original] of arquivos.entries()) {
      const arq = await reduzirImagem(original);
      const quem = arquivos.length > 1 ? `${i + 1} de ${arquivos.length}: ` : '';
      const r = await subirParaPasta(l.id, qual, arq, { titulo: arquivos.length === 1 ? titulo : '', codigo: arquivos.length === 1 ? codigo : '', situacao }, (feito, tam) => {
        const pctAqui = total ? Math.min(100, Math.round(((antes + feito * (original.size / Math.max(1, tam))) / total) * 100)) : 0;
        barra.style.width = `${pctAqui}%`;
        st.textContent = `${quem}${arq.name} · ${tamanhoTexto(feito)} de ${tamanhoTexto(tam)} (${pctAqui}%)`;
      });
      antes += original.size;
      if (r.ok) ok++; else { erros.push(`${arq.name}: ${r.mensagem || 'não subiu'}`); if (r.exemplo) break; }
      if (r.aviso) erros.push(`${arq.name}: ${r.aviso}`);
    }
    enviando = false; botao.disabled = false;
    if (erros.length && !ok) { st.textContent = ''; caixa.hidden = true; avisar(erros.join(' · '), !erros.some((e) => /exemplo/i.test(e))); return; }
    j.fechar();
    avisar(ok === 1 ? 'Arquivo no Drive.' : `${ok} arquivos no Drive.${erros.length ? ` Não subiram: ${erros.join(' · ')}` : ''}`, !!erros.length);
    depois();
  });
}
