// Gestão › Lançamentos › Comercial (script 108): funil e conversão de vários jeitos, a lista de cada sócia (pessoas do lançamento),
// as entrevistas de seleção e as objeções ouvidas. Quem veio do site entra sozinho (gatilho do banco) e a venda em Vendas
// acompanha: matrícula fecha a venda; "agora não" e "não aprovada na seleção" perdem a venda com o motivo.
// Pedido da Juliana (19/12/2026): "quantos contatos foram feitos, como está o funil em números, a conversão de várias maneiras".
import { sb, esc, avisar, explicarErro, dataBR, isoParaLocal, localParaISO } from '../base.js';
import { janela } from './agenda-dados.js';
import * as L from '../lancamento-regras.js';
import { cabecalho, pct, num, reais, centavos, nomeDe } from './lancamento-dados.js';

const ABAS = [['', 'Funil e conversão'], ['pessoas', 'Pessoas'], ['entrevistas', 'Entrevistas'], ['objecoes', 'Objeções']];

export function render(ctx, el, d, params, q, recarregar) {
  const aba = params[0] || '';
  const { l } = d;
  el.innerHTML = `${cabecalho(l, 'Comercial do lançamento', { sub: 'Cada pessoa, do convite à matrícula. Clique numa pessoa para ver e mudar tudo dela.',
    acoes: '<button class="btn" type="button" id="cm-colar">Colar uma lista</button><button class="btn pri" type="button" id="cm-nova">+ Pessoa</button>' })}
    <div class="abas" role="tablist">${ABAS.map(([k, t]) => `<button type="button" role="tab" data-aba="${k}" class="${k === aba ? 'atual' : ''}">${t}</button>`).join('')}</div>
    <div id="cm-corpo"></div>`;
  el.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/lancamentos/${l.id}/comercial${b.dataset.aba ? `/${b.dataset.aba}` : ''}`; }));
  el.querySelector('#cm-nova').addEventListener('click', () => fichaPessoa(ctx, d, null, recarregar));
  el.querySelector('#cm-colar').addEventListener('click', () => colarLista(ctx, d, recarregar));
  const corpo = el.querySelector('#cm-corpo');
  if (aba === 'pessoas') return pessoasAba(ctx, corpo, d, q, recarregar);
  if (aba === 'entrevistas') return entrevistasAba(ctx, corpo, d, recarregar);
  if (aba === 'objecoes') return objecoesAba(ctx, corpo, d, recarregar);
  return funilAba(ctx, corpo, d);
}

// ---------- funil e conversão ----------
function funilAba(ctx, el, d) {
  const { l, hoje, pessoas, equipe, socias } = d;
  const f = L.funil(pessoas);
  const conv = L.conversoes(pessoas);
  const rt = L.ritmo(l, pessoas, hoje);
  const tempo = L.tempoAteMatricula(pessoas);
  const max = Math.max(1, ...f.etapas.map((e) => e.chegaram));
  const tabela = (titulo, linhas, rotulo) => (linhas.length ? `<div class="cartao"><h3>${titulo}</h3><div class="tabela mt"><table>
    <thead><tr><th>${rotulo}</th><th>Pessoas</th><th>Convidadas</th><th>Interessadas</th><th>Entrevistas</th><th>Matrículas</th><th>Pagas</th><th>Convite → matrícula</th><th>Entrevista → matrícula</th></tr></thead><tbody>
    ${linhas.map((g) => `<tr><td><b>${esc(g.nome)}</b></td><td>${g.total}</td><td>${g.convidadas}</td><td>${g.interessadas}</td><td>${g.entrevistas}</td><td><b>${g.matriculadas}</b></td><td>${g.pagas}</td><td>${pct(g.taxa)}</td><td>${pct(g.taxaEntrevista)}</td></tr>`).join('')}
    </tbody></table></div></div>` : '');
  const porSocia = L.porGrupo(pessoas, (p) => p.socia_id || 'sem', (k) => (k === 'sem' ? 'Sem sócia (site, redes, indicações)' : nomeDe(equipe, k) || 'Outra pessoa'));
  const porOrigem = L.porGrupo(pessoas, (p) => p.origem, L.nomeOrigem);
  const doSite = pessoas.filter((p) => p.origem === 'site');
  const criativo = (p) => (p.utm && (p.utm.conteudo || p.utm.campanha)) || L.lerOrigemDoTexto(p.observacoes).conteudo || L.lerOrigemDoTexto(p.observacoes).origem || 'Sem anúncio identificado';
  const porCriativo = L.porGrupo(doSite, criativo);
  el.innerHTML = `
    <div class="grade g2">
      <div class="cartao"><h3>Funil</h3><p class="peq apagado">Quantas pessoas chegaram a cada etapa (quem desistiu conta até onde foi).</p>
        <div class="lc-funil mt">${f.etapas.map((e) => `<div class="lc-funil-l"><span>${esc(e.nome)}</span><div><i style="width:${Math.max(1, Math.round(e.chegaram / max * 100))}%"></i></div><b>${e.chegaram}</b><span class="peq apagado">${e.agora} agora</span></div>`).join('')}</div>
        <p class="peq mt">${f.saidas.map((s) => `${esc(s.nome)}: <b>${s.n}</b>`).join(' · ')} · Pagas: <b>${f.pagas}</b></p></div>
      <div class="cartao"><h3>Conversão de cada passo</h3><div class="tabela mt"><table><tbody>
        ${conv.map((c) => `<tr${c.geral ? ' class="lc-total"' : ''}><td>${esc(c.nome)}</td><td class="peq apagado">${num(c.para)} de ${num(c.de)}</td><td><b>${pct(c.taxa)}</b></td></tr>`).join('')}
        </tbody></table></div>
        ${tempo ? `<p class="peq mt">Do primeiro contato à matrícula: <b>${tempo.mediana} dias</b> (entre ${tempo.menor} e ${tempo.maior}).</p>` : ''}
        ${rt ? `<div class="aviso mt ${rt.situacao === 'ruim' ? 'erro' : rt.situacao === 'ok' || rt.situacao === 'meta' ? 'ok' : ''}"><b>Ritmo:</b> ${rt.situacao === 'meta' ? 'meta batida!' : `faltam ${rt.faltamAlunos} matrículas. ${rt.abertas} entrevistas em aberto devem virar umas ${rt.esperadas}; faltam umas <b>${rt.entrevistasFaltam}</b> entrevistas a mais${rt.usaSuposicao ? ' (a conta supõe que metade das entrevistadas se matricula, até haver 5 entrevistas decididas)' : ` (hoje ${pct(rt.conv)} das entrevistadas se matriculam)`}.`}</div>` : ''}</div>
    </div>
    <div class="grade mt">
      ${tabela('Por lista de cada sócia', porSocia, 'Lista de')}
      ${tabela('Por origem', porOrigem, 'Veio de')}
      ${doSite.length ? tabela('Quem veio do site, por anúncio ou campanha', porCriativo, 'Anúncio ou campanha') : '<div class="cartao"><h3>Por anúncio ou campanha</h3><p class="peq apagado">Quando os candidatos do site chegarem, aparece aqui qual anúncio trouxe cada um (pelo link com utm).</p></div>'}
    </div>
    ${socias.length ? '' : ''}`;
}

// ---------- pessoas ----------
const FILTROS_RAPIDOS = {
  paradas: ['Convite sem resposta há 3 dias', (p, hoje) => p.etapa === 'convidada' && (p.etapas || {}).convidada && L.diasEntre(p.etapas.convidada, hoje) >= 3],
  interessadas: ['Interessadas sem entrevista', (p) => p.etapa === 'interessada'],
  sem_pagar: ['Matrícula sem pagamento', (p) => p.etapa === 'matriculada' && !p.pago_em],
  antessala: ['Na Antessala', (p) => p.na_antessala],
};
function pessoasAba(ctx, el, d, q, recarregar) {
  const { hoje, pessoas, equipe, socias } = d;
  const est = { socia: q.socia || '', etapa: '', origem: '', busca: '', rapido: q.f || '' };
  el.innerHTML = `<div class="cartao lc-filtros">
      <div class="campo"><label for="pf-socia">Lista de</label><select id="pf-socia" data-busca="nao"><option value="">Todas</option>${socias.map((s) => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}<option value="sem">Sem sócia (site, redes…)</option></select></div>
      <div class="campo"><label for="pf-etapa">Etapa</label><select id="pf-etapa" data-busca="nao"><option value="">Todas</option>${[...L.ETAPAS, ...L.SAIDAS].map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
      <div class="campo"><label for="pf-origem">Veio de</label><select id="pf-origem" data-busca="nao"><option value="">Todas</option>${L.ORIGENS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
      <div class="campo"><label for="pf-busca">Procurar</label><input type="search" id="pf-busca" placeholder="Nome, telefone ou e-mail"></div>
    </div>
    <div class="chips mt" id="pf-rapidos">${Object.entries(FILTROS_RAPIDOS).map(([k, [t, fn]]) => `<button type="button" class="chip lc-chip${est.rapido === k ? ' ligado' : ''}" data-r="${k}">${t} (${pessoas.filter((p) => fn(p, hoje)).length})</button>`).join('')}</div>
    <div id="pf-lista" class="mt"></div>`;
  el.querySelector('#pf-socia').value = est.socia;
  const desenhar = () => {
    const t = L.so(est.busca), txt = est.busca.trim().toLowerCase();
    const lista = pessoas.filter((p) => (!est.socia || (est.socia === 'sem' ? !p.socia_id : p.socia_id === est.socia))
      && (!est.etapa || p.etapa === est.etapa) && (!est.origem || p.origem === est.origem)
      && (!est.rapido || FILTROS_RAPIDOS[est.rapido][1](p, hoje))
      && (!txt || `${p.nome} ${p.email || ''}`.toLowerCase().includes(txt) || (t.length >= 4 && L.so(p.whatsapp).includes(t))))
      .sort((a, b) => Number(L.ehSaida(a.etapa)) - Number(L.ehSaida(b.etapa)) || L.alcance(b) - L.alcance(a) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    const alvo = el.querySelector('#pf-lista');
    if (!pessoas.length) { alvo.innerHTML = '<div class="vazio">Ninguém ainda. Clique em <b>+ Pessoa</b> ou em <b>Colar uma lista</b> para trazer os nomes de cada sócia.</div>'; return; }
    alvo.innerHTML = `<p class="peq apagado">${lista.length} de ${pessoas.length} pessoas</p><div class="tabela"><table class="lc-pessoas"><thead><tr><th>Nome</th><th>Lista de</th><th>Etapa</th><th>Próximo passo</th><th></th></tr></thead><tbody>
      ${lista.map((p) => `<tr data-id="${p.id}" class="clicavel"><td><b>${esc(p.nome)}</b><div class="peq apagado">${esc(L.nomeOrigem(p.origem))}${p.na_antessala ? ' · ☕ Antessala' : ''}${(p.objecoes || []).length ? ` · 💬 ${esc(p.objecoes.map(L.nomeObjecao).join(', '))}` : ''}</div></td>
        <td>${esc(L.primeiro(nomeDe(equipe, p.socia_id)) || '—')}</td>
        <td><select data-etapa data-busca="nao" aria-label="Etapa de ${esc(p.nome)}">${[...L.ETAPAS, ...L.SAIDAS].map(([k, t2]) => `<option value="${k}"${p.etapa === k ? ' selected' : ''}>${t2}</option>`).join('')}</select>
          ${p.etapa === 'matriculada' ? (p.pago_em ? '<span class="selo ok">pago</span>' : '<span class="selo alerta">sem pagamento</span>') : ''}</td>
        <td class="peq">${esc(proximoPasso(p, hoje))}</td>
        <td>${p.whatsapp ? `<a class="btn peq" href="https://wa.me/${L.zap(p.whatsapp)}" target="_blank" rel="noopener" data-zap>WhatsApp</a>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
    alvo.querySelectorAll('tr[data-id]').forEach((tr) => {
      const p = pessoas.find((x) => x.id === tr.dataset.id);
      tr.addEventListener('click', (ev) => { if (ev.target.closest('select, a, button')) return; fichaPessoa(ctx, d, p, recarregar); });
      tr.querySelector('[data-etapa]').addEventListener('change', async (ev) => {
        const etapa = ev.target.value;
        if (etapa === 'agora_nao' || etapa === 'nao_aprovada' || etapa === 'matriculada' || etapa === 'entrevista_marcada') { fichaPessoa(ctx, d, { ...p, etapa }, recarregar, { foco: etapa }); return; }
        const r = await sb.from('lancamento_pessoas').update({ etapa }).eq('id', p.id).select().single();
        if (r.error) { avisar(explicarErro(r.error), true); ev.target.value = p.etapa; return; }
        Object.assign(p, r.data); avisar(`${L.primeiro(p.nome)}: ${L.nomeEtapa(etapa)}.`); desenhar();
      });
    });
  };
  const ligar = (sel, k, ev = 'change') => el.querySelector(sel).addEventListener(ev, (e) => { est[k] = e.target.value; desenhar(); });
  ligar('#pf-socia', 'socia'); ligar('#pf-etapa', 'etapa'); ligar('#pf-origem', 'origem'); ligar('#pf-busca', 'busca', 'input');
  el.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { est.rapido = est.rapido === b.dataset.r ? '' : b.dataset.r; el.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('ligado', x.dataset.r === est.rapido)); desenhar(); }));
  desenhar();
}

function proximoPasso(p, hoje) {
  if (p.etapa === 'a_convidar') return 'Mandar o convite';
  if (p.etapa === 'convidada') { const dd = (p.etapas || {}).convidada ? L.diasEntre(p.etapas.convidada, hoje) : 0; return dd >= 3 ? `Sem resposta há ${dd} dias: chamar de novo` : 'Esperar a resposta'; }
  if (p.etapa === 'interessada') return 'Marcar a entrevista';
  if (p.etapa === 'entrevista_marcada') return p.entrevista_em ? (L.diaDe(p.entrevista_em) < hoje ? 'Dizer como foi a entrevista' : `Entrevista ${L.diaComSemana(p.entrevista_em)}`) : 'Pôr a data da entrevista';
  if (p.etapa === 'entrevistada') return 'Dar o retorno da seleção';
  if (p.etapa === 'aprovada') return 'Mandar contrato e pagamento';
  if (p.etapa === 'matriculada') return p.pago_em ? `Pagou em ${L.diaCurto(p.pago_em)}` : 'Confirmar o pagamento';
  if (p.etapa === 'agora_nao') return p.voltar_em ? `Falar de novo em ${L.diaCurto(p.voltar_em)}` : 'Próxima turma';
  return '';
}

// ---------- ficha de uma pessoa ----------
function fichaPessoa(ctx, d, p, recarregar, { foco = '' } = {}) {
  const { l, equipe, socias } = d;
  const nova = !p || !p.id;
  const x = p || { nome: '', origem: 'lista', etapa: 'a_convidar', socia_id: socias.some((s) => s.id === ctx.perfil.id) ? ctx.perfil.id : null, objecoes: [] };
  const opt = (lista, sel, vazio) => `${vazio ? `<option value="">${vazio}</option>` : ''}${lista.map(([k, t]) => `<option value="${esc(k)}"${String(sel ?? '') === String(k) ? ' selected' : ''}>${esc(t)}</option>`).join('')}`;
  const html = `<form id="pp-f" class="grade" style="gap:14px" novalidate>
    <div class="grade g2" style="gap:12px">
      <div class="campo"><label for="pp-nome">Nome *</label><input type="text" id="pp-nome" maxlength="160" value="${esc(x.nome)}"></div>
      <div class="campo"><label for="pp-zap">WhatsApp</label><input type="tel" id="pp-zap" maxlength="40" value="${esc(x.whatsapp || '')}"></div>
      <div class="campo"><label for="pp-email">E-mail</label><input type="email" id="pp-email" maxlength="160" value="${esc(x.email || '')}"></div>
      <div class="campo"><label for="pp-prof">Profissão ou cargo</label><input type="text" id="pp-prof" maxlength="160" value="${esc(x.profissao || '')}"></div>
      <div class="campo"><label for="pp-socia">Da lista de</label><select id="pp-socia" data-busca="nao">${opt(socias.map((s) => [s.id, s.nome]), x.socia_id, 'Nenhuma sócia')}</select></div>
      <div class="campo"><label for="pp-origem">Veio de</label><select id="pp-origem" data-busca="nao">${opt(L.ORIGENS, x.origem)}</select></div>
      <div class="campo"><label for="pp-ind">Indicada por (opcional)</label><input type="text" id="pp-ind" maxlength="160" value="${esc(x.indicado_por || '')}"></div>
      <div class="campo"><label for="pp-cid">Cidade (opcional)</label><input type="text" id="pp-cid" maxlength="120" value="${esc(x.cidade || '')}"></div>
    </div>
    <label class="check"><input type="checkbox" id="pp-ante"${x.na_antessala ? ' checked' : ''}> Está no grupo Antessala</label>
    <div class="cartao lc-sub"><div class="grade g2" style="gap:12px">
      <div class="campo"><label for="pp-etapa">Etapa</label><select id="pp-etapa" data-busca="nao">${opt([...L.ETAPAS, ...L.SAIDAS], x.etapa)}</select></div>
      <div class="campo" data-mostra="entrevista"><label for="pp-ent">Entrevista em</label><input type="datetime-local" id="pp-ent" value="${esc(isoParaLocal(x.entrevista_em))}"></div>
      <div class="campo" data-mostra="entrevista"><label for="pp-entr">Quem entrevista</label><select id="pp-entr" data-busca="nao">${opt(equipe.map((e) => [e.id, e.nome]), x.entrevistador_id || (x.socia_id || ''), 'A definir')}</select></div>
    </div>
      <div data-mostra="saida" class="grade g2 mt" style="gap:12px">
        <div class="campo"><label for="pp-motivo">Por quê?</label><input type="text" id="pp-motivo" maxlength="300" value="${esc(x.motivo || '')}"></div>
        <div class="campo"><label for="pp-voltar">Falar de novo em</label><input type="date" id="pp-voltar" value="${esc(x.voltar_em || '')}"></div></div>
      <div data-mostra="matricula" class="grade g3 mt" style="gap:12px">
        <div class="campo"><label for="pp-pag">Pagamento</label><select id="pp-pag" data-busca="nao">${opt(L.PAGAMENTOS, x.pagamento, 'A definir')}</select></div>
        <div class="campo"><label for="pp-parc">Parcelas</label><input type="number" id="pp-parc" min="1" max="24" value="${esc(x.parcelas ?? '')}"></div>
        <div class="campo"><label for="pp-valor">Valor (R$)</label><input type="number" id="pp-valor" min="0" step="0.01" value="${esc(x.valor ?? '')}" placeholder="${esc(l.preco ?? '')}"><small>Vazio = o preço do lançamento.</small></div>
        <div class="campo"><label for="pp-pago">Pagou em</label><input type="date" id="pp-pago" value="${esc(x.pago_em || '')}"></div>
        ${l.nome_extra ? `<label class="check" style="align-self:end"><input type="checkbox" id="pp-imersao"${x.imersao ? ' checked' : ''}> ${esc(l.nome_extra)}</label>` : ''}
        <label class="check" style="align-self:end"><input type="checkbox" id="pp-contrato"${x.contrato_assinado ? ' checked' : ''}> Contrato assinado</label></div></div>
    <div class="campo"><span class="rotulo">O que fez a pessoa travar? (objeções)</span><div class="chips lc-obj">${L.OBJECOES.map(([k, t]) => `<label class="chip"><input type="checkbox" value="${k}"${(x.objecoes || []).includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>
      <input type="text" id="pp-objtxt" class="mt" maxlength="500" placeholder="Com as palavras da pessoa (opcional)" value="${esc(x.objecao_texto || '')}"></div>
    <div class="campo"><label for="pp-obs">Anotações</label><textarea id="pp-obs" rows="3" maxlength="4000">${esc(x.observacoes || '')}</textarea></div>
    ${x.oportunidade_id ? `<p class="peq apagado">Esta pessoa também está em <a href="#/vendas/oportunidade/${x.oportunidade_id}">Comercial › Vendas</a>: a matrícula fecha a venda lá.</p>` : ''}
    <div class="linha"><button class="btn pri" type="submit">${nova ? 'Incluir' : 'Salvar'}</button><button class="btn" type="button" data-fechar>Desistir</button>
      ${x.whatsapp ? `<a class="btn" href="https://wa.me/${L.zap(x.whatsapp)}" target="_blank" rel="noopener">Abrir o WhatsApp</a>` : ''}
      ${!nova ? '<button class="btn perigo" type="button" id="pp-apagar" style="margin-left:auto">Tirar do lançamento</button>' : ''}</div>
  </form>`;
  const j = janela(nova ? 'Nova pessoa no lançamento' : x.nome, html, { largura: 820 });
  const f = j.corpo.querySelector('#pp-f');
  const v = (id) => { const e = f.querySelector(id); return e ? e.value.trim() : ''; };
  const mostrar = () => {
    const e = v('#pp-etapa');
    const i = L.ETAPAS.findIndex(([k]) => k === e);
    f.querySelectorAll('[data-mostra="entrevista"]').forEach((c) => { c.hidden = !(i >= 3 || L.ehSaida(e)); });
    f.querySelectorAll('[data-mostra="saida"]').forEach((c) => { c.hidden = !L.ehSaida(e); });
    f.querySelectorAll('[data-mostra="matricula"]').forEach((c) => { c.hidden = !(i >= 5); });
  };
  f.querySelector('#pp-etapa').addEventListener('change', mostrar);
  mostrar();
  if (foco === 'agora_nao' || foco === 'nao_aprovada') f.querySelector('#pp-motivo').focus();
  else if (foco === 'entrevista_marcada') f.querySelector('#pp-ent').focus();
  else if (foco === 'matriculada') f.querySelector('#pp-pag').focus();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!v('#pp-nome')) { avisar('Escreva o nome.', true); return; }
    const n = (id) => (v(id) === '' ? null : Number(v(id)));
    const marcado = (id) => { const e = f.querySelector(id); return e ? e.checked : null; };
    const dados = { nome: v('#pp-nome'), whatsapp: v('#pp-zap') || null, email: v('#pp-email') || null, profissao: v('#pp-prof') || null, socia_id: v('#pp-socia') || null,
      origem: v('#pp-origem') || 'lista', indicado_por: v('#pp-ind') || null, cidade: v('#pp-cid') || null, na_antessala: marcado('#pp-ante'), etapa: v('#pp-etapa'),
      entrevista_em: v('#pp-ent') ? localParaISO(v('#pp-ent')) : null, entrevistador_id: v('#pp-entr') || null, motivo: v('#pp-motivo') || null, voltar_em: v('#pp-voltar') || null,
      pagamento: v('#pp-pag') || null, parcelas: n('#pp-parc'), valor: n('#pp-valor'), pago_em: v('#pp-pago') || null, contrato_assinado: !!marcado('#pp-contrato'),
      objecoes: [...f.querySelectorAll('.lc-obj input:checked')].map((c) => c.value), objecao_texto: v('#pp-objtxt') || null, observacoes: v('#pp-obs') || null };
    if (f.querySelector('#pp-imersao')) dados.imersao = marcado('#pp-imersao');
    // marcar a entrevista com data passa a etapa para "entrevista marcada" (se ainda estava antes)
    if (dados.entrevista_em && L.ETAPAS.findIndex(([k]) => k === dados.etapa) < 3 && !L.ehSaida(dados.etapa)) dados.etapa = 'entrevista_marcada';
    const r = nova ? await sb.from('lancamento_pessoas').insert({ ...dados, lancamento_id: l.id }).select().single()
      : await sb.from('lancamento_pessoas').update(dados).eq('id', x.id).select().single();
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    j.fechar(); avisar(nova ? 'Pessoa incluída.' : 'Salvo.'); recarregar();
  });
  const ap = f.querySelector('#pp-apagar');
  if (ap) ap.addEventListener('click', async () => {
    if (!confirm(`Tirar ${x.nome} do lançamento? (A venda em Vendas, se houver, continua lá.)`)) return;
    const r = await sb.from('lancamento_pessoas').delete().eq('id', x.id);
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    j.fechar(); recarregar();
  });
}

// ---------- colar uma lista (os 15 nomes de cada sócia) ----------
function colarLista(ctx, d, recarregar) {
  const { l, socias, pessoas } = d;
  const minha = socias.some((s) => s.id === ctx.perfil.id) ? ctx.perfil.id : '';
  const j = janela('Colar uma lista', `<p class="peq">Uma pessoa por linha: nome, WhatsApp e e-mail (o que tiver, em qualquer ordem). Dá para copiar do WhatsApp, do Excel ou das notas do celular.</p>
    <div class="grade g2 mt" style="gap:12px"><div class="campo"><label for="cl-socia">Da lista de</label><select id="cl-socia" data-busca="nao"><option value="">Nenhuma sócia</option>${socias.map((s) => `<option value="${s.id}"${s.id === minha ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label for="cl-origem">Veio de</label><select id="cl-origem" data-busca="nao">${L.ORIGENS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div></div>
    <textarea id="cl-txt" class="mt" rows="8" placeholder="Maria Souza, (19) 99999-0000&#10;João Lima	joao@email.com	11 98888-7777"></textarea>
    <div id="cl-previa" class="mt"></div>
    <div class="linha mt"><button class="btn pri" type="button" id="cl-ok" disabled>Incluir</button><button class="btn" type="button" data-fechar>Desistir</button></div>`, { largura: 760 });
  const c = j.corpo;
  let lidas = [];
  const jaTem = (x) => pessoas.some((p) => (L.so(x.whatsapp).length >= 8 && L.so(p.whatsapp).endsWith(L.so(x.whatsapp).slice(-8))) || (x.email && p.email && p.email.toLowerCase() === x.email.toLowerCase()));
  c.querySelector('#cl-txt').addEventListener('input', () => {
    lidas = L.lerListaColada(c.querySelector('#cl-txt').value).filter((x) => x.nome);
    const rep = lidas.filter(jaTem);
    c.querySelector('#cl-previa').innerHTML = lidas.length ? `<p class="peq"><b>${lidas.length - rep.length}</b> ${lidas.length - rep.length === 1 ? 'pessoa nova' : 'pessoas novas'}${rep.length ? ` · ${rep.length} já ${rep.length === 1 ? 'está' : 'estão'} no lançamento (não entram de novo)` : ''}</p>
      <div class="tabela mt"><table><thead><tr><th>Nome</th><th>WhatsApp</th><th>E-mail</th></tr></thead><tbody>${lidas.map((x) => `<tr${jaTem(x) ? ' class="lc-rep"' : ''}><td>${esc(x.nome)}</td><td>${esc(x.whatsapp)}</td><td>${esc(x.email)}</td></tr>`).join('')}</tbody></table></div>` : '';
    c.querySelector('#cl-ok').disabled = !(lidas.length - rep.length);
  });
  c.querySelector('#cl-ok').addEventListener('click', async () => {
    const socia = c.querySelector('#cl-socia').value || null, origem = c.querySelector('#cl-origem').value;
    const linhas = lidas.filter((x) => !jaTem(x)).map((x) => ({ lancamento_id: l.id, nome: x.nome, whatsapp: x.whatsapp || null, email: x.email || null, socia_id: socia, origem, etapa: 'a_convidar' }));
    const r = await sb.from('lancamento_pessoas').insert(linhas);
    if (r.error) { avisar(explicarErro(r.error), true); return; }
    j.fechar(); avisar(`${linhas.length} ${linhas.length === 1 ? 'pessoa incluída' : 'pessoas incluídas'}.`); recarregar();
  });
}

// ---------- entrevistas ----------
function entrevistasAba(ctx, el, d, recarregar) {
  const { hoje, pessoas, equipe } = d;
  const marcadas = pessoas.filter((p) => p.etapa === 'entrevista_marcada');
  const futuras = marcadas.filter((p) => p.entrevista_em && L.diaDe(p.entrevista_em) >= hoje).sort((a, b) => a.entrevista_em.localeCompare(b.entrevista_em));
  const passaram = marcadas.filter((p) => p.entrevista_em && L.diaDe(p.entrevista_em) < hoje);
  const semData = [...marcadas.filter((p) => !p.entrevista_em), ...pessoas.filter((p) => p.etapa === 'interessada')];
  const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
  const trilha = (p) => (p.socia_id ? `Trilha das sócias (${L.primeiro(nomeDe(equipe, p.socia_id))})` : 'Trilha da equipe (site, redes, indicações)');
  const item = (p, acoes) => `<div class="item lc-ent" data-id="${p.id}"><span class="lc-ent-d">${p.entrevista_em ? `<b>${esc(L.diaCurto(p.entrevista_em))}</b><span>${esc(hora(p.entrevista_em))}</span>` : '<b>?</b>'}</span>
    <div><div class="nome">${esc(p.nome)}</div><div class="info">${esc(trilha(p))} · entrevista: ${esc(nomeDe(equipe, p.entrevistador_id) || 'a definir')}</div></div><div class="linha">${acoes}</div></div>`;
  el.innerHTML = `
    ${passaram.length ? `<div class="cartao"><h3>Já passaram: como foi?</h3><div class="lista mt">${passaram.map((p) => item(p, `<select data-resultado data-busca="nao" aria-label="Como foi"><option value="">Como foi?</option><option value="entrevistada">Fez a entrevista</option><option value="aprovada">Aprovada</option><option value="nao_aprovada">Não aprovada</option><option value="agora_nao">Agora não</option><option value="interessada">Não apareceu (remarcar)</option></select>`)).join('')}</div></div>` : ''}
    <div class="cartao ${passaram.length ? 'mt' : ''}"><h3>Próximas entrevistas</h3>${futuras.length ? `<div class="lista mt">${futuras.map((p) => item(p, '<button class="btn peq" type="button" data-abrir>Abrir</button>')).join('')}</div>` : '<p class="peq apagado mt">Nenhuma entrevista marcada daqui para frente.</p>'}</div>
    <div class="cartao mt"><h3>Esperando marcar (${semData.length})</h3>${semData.length ? `<div class="lista mt">${semData.map((p) => item(p, '<button class="btn peq pri" type="button" data-abrir>Marcar a entrevista</button>')).join('')}</div>` : '<p class="peq apagado mt">Ninguém esperando.</p>'}</div>`;
  el.querySelectorAll('.lc-ent').forEach((it) => {
    const p = pessoas.find((x) => x.id === it.dataset.id);
    const b = it.querySelector('[data-abrir]');
    if (b) b.addEventListener('click', () => fichaPessoa(ctx, d, p, recarregar, { foco: 'entrevista_marcada' }));
    const s = it.querySelector('[data-resultado]');
    if (s) s.addEventListener('change', async () => {
      const etapa = s.value; if (!etapa) return;
      if (L.ehSaida(etapa)) { fichaPessoa(ctx, d, { ...p, etapa }, recarregar, { foco: etapa }); return; }
      const r = await sb.from('lancamento_pessoas').update({ etapa, ...(etapa === 'interessada' ? { entrevista_em: null } : {}) }).eq('id', p.id);
      if (r.error) { avisar(explicarErro(r.error), true); return; }
      avisar('Salvo.'); recarregar();
    });
  });
}

// ---------- objeções ----------
function objecoesAba(ctx, el, d, recarregar) {
  const { l, pessoas } = d;
  const ranking = L.rankingObjecoes(pessoas);
  const respostas = ((l.config || {}).respostas) || {};
  const max = Math.max(1, ...ranking.map((o) => o.n));
  el.innerHTML = `<p class="peq apagado">Na ficha de cada pessoa, marque o que fez ela travar. Aqui fica o ranking e a resposta que melhor funcionou para cada objeção, para o SDR e para os roteiros.</p>
    ${ranking.length ? `<div class="grade mt">${ranking.map((o) => `<div class="cartao"><div class="lc-funil-l"><span><b>${esc(o.nome)}</b></span><div><i style="width:${Math.round(o.n / max * 100)}%"></i></div><b>${o.n}</b><span class="peq apagado">${pct(o.parte)}</span></div>
      <p class="peq apagado mt">${esc(pessoas.filter((p) => (p.objecoes || []).includes(o.k)).map((p) => p.nome).join(', '))}</p>
      ${pessoas.filter((p) => (p.objecoes || []).includes(o.k) && p.objecao_texto).slice(0, 3).map((p) => `<p class="peq mt" style="margin-top:6px">“${esc(p.objecao_texto)}”</p>`).join('')}
      <div class="campo mt"><label for="ob-${o.k}">Resposta que funciona</label><textarea id="ob-${o.k}" data-obj="${o.k}" rows="2" maxlength="1500" placeholder="O que dizer quando aparecer esta objeção">${esc(respostas[o.k] || '')}</textarea></div></div>`).join('')}</div>`
      : '<div class="vazio mt">Nenhuma objeção marcada ainda.</div>'}`;
  let timer;
  el.querySelectorAll('[data-obj]').forEach((t) => t.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const novas = { ...respostas }; el.querySelectorAll('[data-obj]').forEach((x) => { novas[x.dataset.obj] = x.value; });
      const r = await sb.from('lancamentos').update({ config: { ...(l.config || {}), respostas: novas } }).eq('id', l.id);
      if (r.error) avisar(explicarErro(r.error), true); else { l.config = { ...(l.config || {}), respostas: novas }; avisar('Resposta guardada.'); }
    }, 1200);
  }));
}
