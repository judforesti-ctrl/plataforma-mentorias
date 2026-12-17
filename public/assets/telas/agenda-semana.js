// Agenda por semana (um dia por linha, data à direita, dias livres em verde) e reuniões marcadas pela plataforma:
// a janela "Agendar reunião" aceita gente da equipe e e-mails de fora (clientes, fornecedores); o servidor cria o convite
// na Google Agenda conectada, com link do Meet, e o Google avisa e põe a reunião na agenda de todos os envolvidos.
// 16/12/2026 (pedidos da Cintia, script 92): a reunião pode se repetir (toda semana, a cada 2 semanas, todo mês, todo dia útil;
// até um dia, N vezes ou sem fim) e os e-mails de fora já convidados viram sugestão ("E-mails já usados") ao marcar a próxima.
import { sb, esc, avatar, horaBR, avisar } from '../base.js';
import { PERIODOS, hoje, somarDias, listaDias, segundaDaSemana, nomeSemana, nomeMes, diaCurto, feriadoDe, ordenar,
  estadoPeriodo, dispDe, horaDoTexto, periodosDoIntervalo, choques, quemDaReuniao, isoDe, REPETICOES, temRepeticao, vezesDaReuniao,
  descreverRepeticao, proximaVez, semanaDoMes, ddmm } from '../agenda-regras.js';
import { janela, api, amostra, primeiroNome, limparCache } from './agenda-dados.js';
import { abrirPessoal } from './agenda-pessoal.js';

// posição da semana (continua igual ao voltar para a agenda)
export const sem = { inicio: null };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const rotuloSemana = (dias) => {
  const a = dias[0], b = dias[dias.length - 1];
  const ma = Number(a.slice(5, 7)), mb = Number(b.slice(5, 7));
  return ma === mb ? `${Number(a.slice(8))} a ${Number(b.slice(8))} de ${nomeMes(ma)}` : `${Number(a.slice(8))} de ${nomeMes(ma).slice(0, 3)} a ${Number(b.slice(8))} de ${nomeMes(mb).slice(0, 3)}`;
};
const horaEv = (e) => {
  if (!e.ini) return '';
  const ini = horaBR(new Date(e.ini).toISOString());
  if (e.tipo === 'individual' || !e.fim) return ini;
  return `${ini} às ${horaBR(new Date(e.fim).toISOString())}`;
};

// O mesmo compromisso na agenda pessoal de várias pessoas (ex.: reunião em que três da equipe foram convidadas) aparece uma vez,
// com todos os nomes. O clique abre o primeiro (os detalhes são os mesmos).
function juntarRepetidos(evs, juntar) {
  if (!juntar) return evs;
  const vistos = new Map(), out = [];
  for (const e of evs) {
    if (e.tipo !== 'pessoal') { out.push(e); continue; }
    const k = `${String(e.titulo || '').trim().toLowerCase()}|${e.ini}|${e.fim}|${e.diaInteiro ? 1 : 0}`;
    const ja = vistos.get(k);
    if (ja) { ja.mentores = [...new Set([...ja.mentores, ...e.mentores])]; continue; }
    const copia = { ...e, mentores: [...e.mentores] };
    vistos.set(k, copia); out.push(copia);
  }
  return out;
}

// ---------- a semana ----------
// eventos: lista já filtrada; mentor: null = toda a equipe. aoClicarDia(evento, dia) abre os detalhes quando o item não tem link.
// semLivre: há filtro de empresa, tipo ou formato, então um dia vazio não quer dizer que a equipe está livre (não pinta de verde).
// Na equipe toda, o mesmo compromisso da agenda pessoal de várias pessoas (mesmo nome e horário) vira um cartão só, com os nomes.
export function vistaSemana(ctx, alvo, d, eventos, { mentor = null, rotulo = '', recarregar, aoClicarDia = null, agendar = true, semLivre = false } = {}) {
  if (!sem.inicio) sem.inicio = segundaDaSemana(hoje());
  const h = hoje();
  const nomeDe = (id) => primeiroNome((d.mentores.find((m) => m.id === id) || {}).nome || '');
  const doDia = (dia) => eventos.filter((e) => e.dia === dia && (!mentor || e.todos || e.mentores.includes(mentor.id)));
  const semana = listaDias(sem.inicio, somarDias(sem.inicio, 6));
  const dom = semana[6];
  const dias = doDia(dom).some((e) => e.tipo !== 'feriado') ? semana : semana.slice(0, 6);
  const disp = mentor ? dispDe(mentor) : null;
  // na equipe toda, o que é só da coordenação (Cintia) aparece mas não tira o verde de "dia livre" (o verde é dos mentores)
  const coord = new Set(d.mentores.filter((m) => m.coordenacao).map((m) => m.id));
  const soCoordenacao = (e) => !mentor && e.mentores.length && e.mentores.every((id) => coord.has(id));

  const linha = (dia) => {
    const todos = doDia(dia);
    const evs = juntarRepetidos(ordenar(todos.filter((e) => e.tipo !== 'feriado')), !mentor);
    const f = feriadoDe(dia);
    const ocupam = evs.filter((e) => !e.naoOcupa && !soCoordenacao(e));   // compromisso pessoal marcado como "disponível" aparece, mas não ocupa
    const foraTodos = !!(mentor && !ocupam.length && PERIODOS.every((p) => estadoPeriodo(todos, p, disp, dia).tipo === 'fora'));
    const livre = !semLivre && !ocupam.length && !f && !foraTodos && !evs.some((e) => e.tipo === 'pessoal' && e.naoOcupa && e.diaInteiro);   // viagem "disponível" no Google: não pinta de verde
    const classe = `ag-sem-dia${livre ? ' livre' : ''}${foraTodos ? ' fora' : ''}${dia === h ? ' hoje' : ''}${dia < h ? ' passado' : ''}`;
    const cartoes = evs.map((e) => {
      const quem = e.tipo === 'reuniao' ? e.sub : [...new Set(e.mentores.map(nomeDe).filter(Boolean))].join(', ');
      const hora = horaEv(e);
      const detalhe = hora && /^\d\d:\d\d[–-]/.test(e.sub || '') ? '' : e.sub;   // bloqueio com hora: o horário já está no título
      const sub = e.tipo === 'reuniao' ? quem : [mentor ? '' : quem, detalhe].filter(Boolean).join(' · ');
      const dica = `${e.titulo}${sub ? ` · ${sub}` : ''}`;
      return `<button type="button" class="ag-ev t-${e.tipo}${e.naoOcupa ? ' nao-ocupa' : ''}" data-ev="${esc(e.id)}" data-dia="${dia}" title="${esc(dica)}"><b>${hora ? `${esc(hora)} · ` : ''}${esc(e.titulo)}</b>${esc(sub)}</button>`;
    });
    if (f) cartoes.unshift(`<span class="ag-ev t-feriado" style="cursor:default"><b>Feriado</b>${esc(f)}</span>`);
    if (livre) cartoes.push(`<span class="ag-sem-livre">✓ ${mentor ? `Dia livre para ${esc(primeiroNome(mentor.nome))}` : rotulo ? `Dia livre para ${esc(rotulo)}` : 'Dia livre para toda a equipe'}</span>`);
    if (semLivre && !evs.length && !f) cartoes.push('<span class="ag-sem-nada">Nada com esse filtro neste dia</span>');
    if (foraTodos) cartoes.push(`<span class="ag-ev t-fora" style="cursor:default"><b>Não atende</b>${esc(primeiroNome(mentor.nome))} não atende neste dia da semana</span>`);
    return `<div class="${classe}"><div class="ag-sem-dt"><b>${dia.slice(8)}</b><span>${nomeSemana(dia)} · ${nomeMes(Number(dia.slice(5, 7))).slice(0, 3)}</span>${f ? '<i>feriado</i>' : ''}</div>
      <div class="ag-sem-evs">${cartoes.join('')}</div></div>`;
  };

  alvo.innerHTML = `
    <div class="ag-sem-topo">
      <button class="btn peq" type="button" data-nav="-7" aria-label="Semana anterior">‹</button>
      <b>${esc(rotuloSemana(dias))}</b>
      <button class="btn peq" type="button" data-nav="7" aria-label="Próxima semana">›</button>
      <button class="btn peq" type="button" data-nav="0">Hoje</button>
      <span class="peq apagado">${mentor ? `Agenda de ${esc(mentor.nome)}` : rotulo ? `Agenda de ${esc(rotulo)}` : 'Toda a equipe'} · clique num compromisso para ver os detalhes.</span>
      ${agendar ? `<div class="ag-sem-dir"><button class="btn reuniao" type="button" id="sem-reuniao">+ Agendar reunião</button></div>` : ''}
    </div>
    <div class="ag-sem">${dias.map(linha).join('')}</div>`;
  alvo.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
    const k = Number(b.dataset.nav);
    sem.inicio = k ? somarDias(sem.inicio, k) : segundaDaSemana(hoje());
    vistaSemana(ctx, alvo, d, eventos, { mentor, rotulo, recarregar, aoClicarDia, agendar, semLivre });
  }));
  alvo.querySelector('#sem-reuniao')?.addEventListener('click', () => abrirFormReuniao(ctx, d, { dia: sem.inicio >= h ? sem.inicio : h }, recarregar));
  // onclick (e não addEventListener): ao trocar de semana a vista é redesenhada no mesmo lugar e o clique não pode se acumular
  alvo.onclick = (ev) => {
    const c = ev.target.closest('[data-ev]'); if (!c) return;
    const e = eventos.find((x) => x.id === c.dataset.ev); if (!e) return;
    if (e.tipo === 'reuniao') { abrirReuniao(ctx, d, e.origem, recarregar); return; }
    if (e.tipo === 'pessoal') { abrirPessoal(e, (d.mentores.find((m) => m.id === e.mentores[0]) || {}).nome || ''); return; }
    if (e.link && e.link !== '#/agenda/pre') { location.hash = e.link; return; }
    if (aoClicarDia) aoClicarDia(e, c.dataset.dia);
  };
}

// ---------- reuniões ----------
const descQuando = (r) => {
  const horas = `${String(r.hora_inicio).slice(0, 5)} às ${String(r.hora_fim).slice(0, 5)}`;
  if (!temRepeticao(r)) return `${diaCurto(r.dia)} · ${horas}`;
  const prox = proximaVez(r);
  return `🔁 ${descreverRepeticao(r)} · ${horas}${prox ? ` · próxima: ${diaCurto(prox)}` : ' · já terminou'}`;
};
const podeMexer = (ctx, r) => ctx.ehAdmin || r.criado_por === ctx.perfil.id;

// Lista das próximas reuniões (usada na aba Bloqueios).
export function htmlReunioes(ctx, d) {
  const h = hoje();
  const quando = (r) => (temRepeticao(r) ? proximaVez(r, h) : r.dia);
  const prox = (d.reunioes || []).filter((r) => r.situacao !== 'cancelada' && (quando(r) || '') >= h).sort((a, b) => quando(a).localeCompare(quando(b)) || String(a.hora_inicio).localeCompare(String(b.hora_inicio)));
  return `<div class="cartao"><div class="linha"><h3 style="flex:1">Reuniões marcadas</h3>${ctx.ehAdmin ? '<button class="btn peq" type="button" id="emails-salvos" title="Os e-mails de fora que já foram convidados">E-mails já usados</button>' : ''}<button class="btn reuniao peq" type="button" id="reuniao-nova">+ Agendar reunião</button></div>
    <p class="peq apagado">Com clientes, fornecedores ou entre a equipe. O convite sai pela Google Agenda, com o link do Meet, para todos os envolvidos (mesmo quem não tem cadastro aqui).</p>
    ${!d.temReunioes ? '<div class="aviso mt">Para guardar reuniões, falta rodar o script <b>18-reunioes.sql</b> no Supabase.</div>' : ''}
    ${prox.length ? `<div class="lista mt">${prox.map((r) => `<button type="button" class="item" data-reuniao="${r.id}" style="grid-template-columns:auto 1fr auto;text-align:left;font:inherit;cursor:pointer">
      ${amostra('reuniao')}<span><span class="nome">${esc(r.titulo)}</span><br><span class="info">${esc(descQuando(r))} · ${esc(quemDaReuniao(r) || 'sem participantes')}</span></span>
      <span class="peq ${r.google_evento_id ? 'apagado' : ''}" style="${r.google_evento_id ? '' : 'color:var(--erro)'}">${r.google_evento_id ? 'Convites enviados' : 'Convites não enviados'}</span></button>`).join('')}</div>`
      : '<p class="apagado mt">Nenhuma reunião marcada.</p>'}</div>`;
}
export function ligarReunioes(ctx, d, raiz, recarregar) {
  raiz.addEventListener('click', (ev) => {
    if (ev.target.id === 'reuniao-nova') { abrirFormReuniao(ctx, d, {}, recarregar); return; }
    if (ev.target.id === 'emails-salvos') { janelaEmailsSalvos(d); return; }
    const b = ev.target.closest('[data-reuniao]');
    if (b) { const r = (d.reunioes || []).find((x) => x.id === b.dataset.reuniao); if (r) abrirReuniao(ctx, d, r, recarregar); }
  });
}

// Detalhes de uma reunião: link do Meet, convidados, mudar, enviar convites e cancelar.
export function abrirReuniao(ctx, d, r, recarregar) {
  const mexe = podeMexer(ctx, r);
  const nomes = r.participantes_nomes || [];
  const html = `
    <p><b>${esc(descQuando(r))}</b></p>
    ${temRepeticao(r) ? `<p class="peq apagado">Primeira vez: ${diaCurto(r.dia)}. Próximas: ${vezesDaReuniao(r, hoje(), somarDias(hoje(), 400)).slice(0, 5).map(ddmm).join(', ') || 'nenhuma'}.</p>` : ''}
    ${r.meet_link ? `<div class="linha mt"><a class="btn pri" href="${esc(r.meet_link)}" target="_blank" rel="noopener">Entrar no Meet</a><button class="btn" type="button" id="r-copiar">Copiar link do Meet</button></div>`
      : `<p class="peq mt" style="color:var(--erro)">Ainda sem link do Meet: os convites não foram enviados.${mexe ? ' Clique em <b>Enviar convites</b> (precisa da Google Agenda conectada no Painel).' : ''}</p>`}
    <h4 class="mt2">Quem participa</h4>
    <div class="chips mt">${nomes.map((n) => `<span class="chip" style="background:var(--verde-claro);color:var(--verde-esc)">${esc(n)}</span>`).join('')}
      ${(r.convidados || []).map((e) => `<span class="chip" style="background:var(--bg);color:var(--texto)">${esc(e)}</span>`).join('')}
      ${!nomes.length && !(r.convidados || []).length ? '<span class="apagado">Ninguém marcado.</span>' : ''}</div>
    ${r.pauta ? `<h4 class="mt2">Pauta</h4><p class="peq mt" style="white-space:pre-wrap">${esc(r.pauta)}</p>` : ''}
    <p class="peq apagado mt2">${r.google_evento_id ? `Convite enviado pela Google Agenda${r.convites_enviados_em ? ` em ${new Date(r.convites_enviados_em).toLocaleDateString('pt-BR')}` : ''}. Cada pessoa recebe por e-mail e a reunião entra na agenda dela.`
      : 'Convite ainda não enviado.'}</p>
    ${mexe ? `<div class="linha mt2"><button class="btn" type="button" data-acao="mudar">Mudar</button>
      ${!r.google_evento_id ? '<button class="btn pri" type="button" data-acao="enviar">Enviar convites</button>' : ''}
      ${temRepeticao(r) && r.dia < hoje() && proximaVez(r) ? '<button class="btn" type="button" data-acao="parar" title="As que já aconteceram continuam na agenda">Parar de repetir daqui para a frente</button>' : ''}
      <button class="btn perigo" type="button" data-acao="cancelar" style="margin-left:auto">${temRepeticao(r) ? 'Cancelar todas as vezes' : 'Cancelar reunião'}</button></div>` : ''}`;
  const j = janela(`Reunião · ${r.titulo}`, html, { largura: 600 });
  j.corpo.querySelector('#r-copiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(r.meet_link); avisar('Link do Meet copiado.'); } catch (_) { window.prompt('Copie o link:', r.meet_link); }
  });
  j.corpo.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-acao]'); if (!b) return;
    if (b.dataset.acao === 'mudar') { j.fechar(); abrirFormReuniao(ctx, d, { reuniao: r }, recarregar); return; }
    b.disabled = true;
    if (b.dataset.acao === 'enviar') {
      const res = await api('/api/reuniao', { acao: 'enviar', id: r.id });
      j.fechar(); mostrarResultado(res, recarregar); return;
    }
    if (b.dataset.acao === 'parar') {
      if (!window.confirm(`Parar de repetir "${r.titulo}"? As vezes que já aconteceram continuam na agenda; as próximas saem${r.google_evento_id ? ' e o Google avisa os convidados' : ''}.`)) { b.disabled = false; return; }
      const res = await api('/api/reuniao', { acao: 'parar', id: r.id });
      if (!res.ok) { avisar(res.mensagem || 'Não consegui agora.', true); b.disabled = false; return; }
      avisar('Pronto: a reunião não se repete mais daqui para a frente.');
      j.fechar(); limparCache(); recarregar(); return;
    }
    if (b.dataset.acao === 'cancelar') {
      if (!window.confirm(`Cancelar ${temRepeticao(r) ? 'TODAS as vezes da' : 'a'} reunião "${r.titulo}"? ${r.google_evento_id ? 'Os convidados recebem o aviso de cancelamento pelo Google.' : ''}`)) { b.disabled = false; return; }
      const res = await api('/api/reuniao', { acao: 'cancelar', id: r.id });
      if (!res.ok) { avisar(res.mensagem || 'Não consegui cancelar agora.', true); b.disabled = false; return; }
      avisar(res.google === 'cancelada' ? 'Reunião cancelada. O Google avisou os convidados.' : 'Reunião cancelada.');
      j.fechar(); limparCache(); recarregar();
    }
  });
}

// Janela para marcar (ou mudar) uma reunião.
// titulo e convidados iniciais servem para marcar a partir de uma oportunidade de venda (e-mail do contato já preenchido).
export async function abrirFormReuniao(ctx, d, { reuniao = null, dia = null, titulo: tituloIni = '', convidados: convIni = [], participantes: partIni = [], pauta: pautaIni = '' } = {}, aoSalvar) {
  const r = reuniao || {};
  const h = hoje();
  const diaIni = r.dia || dia || h;
  const hi = r.hora_inicio ? String(r.hora_inicio).slice(0, 5) : '10:00';
  const hf = r.hora_fim ? String(r.hora_fim).slice(0, 5) : '11:00';
  // participantes/pauta já escolhidos por quem chamou (Aprovações: quem foi marcado no pedido e o pedido na pauta)
  const marcados = new Set(r.participantes || (partIni.length ? partIni : [ctx.perfil.id]));
  const convidados = [...(r.convidados || convIni || [])];
  if (!r.titulo && tituloIni) r.titulo = tituloIni;
  if (!r.pauta && pautaIni) r.pauta = pautaIni;
  const html = `<form id="f-reuniao" class="grade" style="gap:14px" novalidate>
    ${!d.temReunioes ? '<div class="aviso erro">Falta rodar o script <b>18-reunioes.sql</b> no Supabase. Sem ele, a reunião não é guardada.</div>' : ''}
    <div class="campo"><label for="r-titulo">Assunto *</label><input type="text" id="r-titulo" maxlength="200" placeholder="Ex.: Alinhamento com a gráfica" value="${esc(r.titulo || '')}" required></div>
    <div class="grade g3" style="gap:10px">
      <div class="campo"><label for="r-dia">Dia *</label><input type="date" id="r-dia" value="${diaIni}" min="${h}" required></div>
      <div class="campo"><label for="r-ini">Início *</label><input type="time" id="r-ini" value="${hi}" step="300" required></div>
      <div class="campo"><label for="r-fim">Fim *</label><input type="time" id="r-fim" value="${hf}" step="300" required></div></div>
    <div class="grade g2" style="gap:10px">
      <div class="campo"><label for="r-rep">Repetir</label><select id="r-rep" data-busca="nao"></select></div>
      <div class="campo" id="r-rep-fim" hidden><label for="r-rep-tipo">Até quando</label>
        <div class="linha" style="gap:6px;flex-wrap:nowrap"><select id="r-rep-tipo" data-busca="nao" style="width:auto"><option value="ate">Até o dia</option><option value="vezes">Número de vezes</option><option value="sem">Sem data para acabar</option></select>
          <input type="date" id="r-rep-ate" aria-label="Último dia" style="min-width:0"><input type="number" id="r-rep-vezes" min="2" max="200" value="10" aria-label="Quantas vezes" style="width:90px" hidden></div></div></div>
    <p class="peq apagado" id="r-rep-resumo" style="margin-top:-6px" hidden></p>
    <div class="campo"><span class="rotulo">Quem da equipe participa</span><div class="ag-pessoas" id="r-equipe"><span class="peq apagado">Carregando a equipe…</span></div></div>
    <div class="campo"><label for="r-email">E-mails de convidados de fora (clientes, fornecedores)</label>
      <div class="ag-emails" id="r-emails"><input type="email" id="r-email" placeholder="Digite o e-mail (ou parte do nome) e aperte Enter" autocomplete="off"></div>
      <div class="ag-sugestoes" id="r-sugestoes" aria-live="polite"></div>
      <small>Não precisam ter cadastro na plataforma. O convite chega pelo Google, com o link do Meet. Os e-mails que você usa ficam guardados e aparecem aqui da próxima vez.</small></div>
    <div class="campo"><label for="r-pauta">Pauta (vai junto no convite)</label><textarea id="r-pauta" maxlength="4000" placeholder="O que será tratado na reunião">${esc(r.pauta || '')}</textarea></div>
    <div id="r-choques"></div>
    <div class="linha"><button class="btn pri" type="submit" id="r-salvar">${reuniao ? 'Salvar e avisar os convidados' : 'Agendar e enviar convites'}</button><button class="btn" type="button" data-fechar>Desistir</button></div>
  </form>`;
  const j = janela(reuniao ? 'Mudar reunião' : 'Agendar reunião', html, { largura: 640 });
  const f = j.corpo.querySelector('#f-reuniao');

  // e-mails de fora, em fichinhas
  const caixa = f.querySelector('#r-emails'), campoEmail = f.querySelector('#r-email');
  const desenharEmails = () => {
    caixa.querySelectorAll('.chip').forEach((c) => c.remove());
    convidados.forEach((e, i) => { const c = document.createElement('span'); c.className = 'chip'; c.innerHTML = `${esc(e)} <button type="button" aria-label="Tirar ${esc(e)}" data-tirar="${i}">×</button>`; caixa.insertBefore(c, campoEmail); });
  };
  const addEmail = () => {
    const partes = campoEmail.value.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    let ruim = null;
    for (const e of partes) { if (!EMAIL.test(e)) { ruim = e; continue; } if (!convidados.includes(e)) convidados.push(e); }
    campoEmail.value = ruim || '';
    if (ruim) avisar(`"${ruim}" não parece um e-mail.`, true);
    desenharEmails();
    return !ruim;
  };
  campoEmail.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ',' || ev.key === ';') { ev.preventDefault(); addEmail(); } });
  campoEmail.addEventListener('blur', addEmail);
  caixa.addEventListener('click', (ev) => { const b = ev.target.closest('[data-tirar]'); if (b) { convidados.splice(Number(b.dataset.tirar), 1); desenharEmails(); desenharSugestoes(); } });
  desenharEmails();

  // e-mails já usados (script 92; sem ele, os das reuniões já marcadas): sugestão enquanto digita
  let salvos = emailsDasReunioes(d);
  const caixaSug = f.querySelector('#r-sugestoes');
  const desenharSugestoes = () => {
    const t = campoEmail.value.trim().toLowerCase();
    const lista = salvos.filter((x) => !convidados.includes(x.email) && (!t || `${x.email} ${x.nome || ''} ${x.organizacao || ''}`.toLowerCase().includes(t))).slice(0, 6);
    caixaSug.innerHTML = lista.length ? `<span class="peq apagado">${t ? 'Já usados:' : 'Usados antes:'}</span>${lista.map((x) => `<button type="button" class="chip ag-sug" data-usar="${esc(x.email)}" title="${esc(x.email)}">+ ${esc(x.nome || x.organizacao ? `${x.nome || x.organizacao} · ` : '')}${esc(x.email)}</button>`).join('')}` : '';
  };
  campoEmail.addEventListener('input', desenharSugestoes);
  caixaSug.addEventListener('mousedown', (ev) => ev.preventDefault());           // não tira o foco do campo (o blur adicionaria o texto)
  caixaSug.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-usar]'); if (!b) return;
    if (!convidados.includes(b.dataset.usar)) convidados.push(b.dataset.usar);
    campoEmail.value = ''; desenharEmails(); desenharSugestoes(); campoEmail.focus();
  });
  // Enter com parte do nome: usa a primeira sugestão
  campoEmail.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    const t = campoEmail.value.trim().toLowerCase();
    if (!t || EMAIL.test(t)) return;
    const x = salvos.find((y) => !convidados.includes(y.email) && `${y.email} ${y.nome || ''} ${y.organizacao || ''}`.toLowerCase().includes(t));
    if (x) { ev.stopImmediatePropagation(); ev.preventDefault(); convidados.push(x.email); campoEmail.value = ''; desenharEmails(); desenharSugestoes(); }
  }, true);
  desenharSugestoes();

  // repetição (script 92): as opções dizem o dia certo ("Toda terça", "Todo mês, na segunda terça")
  const selRep = f.querySelector('#r-rep'), tipoFim = f.querySelector('#r-rep-tipo'), campoAte = f.querySelector('#r-rep-ate'), campoVezes = f.querySelector('#r-rep-vezes');
  const rec0 = r.recorrencia || {};
  if (rec0.vezes) { tipoFim.value = 'vezes'; campoVezes.value = rec0.vezes; } else if (rec0.freq && !rec0.ate) tipoFim.value = 'sem';
  campoAte.value = rec0.ate || somarDias(diaIni, 91);
  const rotulosRep = (dia) => {
    const w = nomeSemana(dia, true), n = semanaDoMes(dia);
    const ord = ['primeira', 'segunda', 'terceira', 'quarta'][n - 1] || 'última';
    const de = /^(sábado|domingo)$/.test(w) ? 'Todo' : 'Toda';
    return { '': 'Não se repete', semanal: `${de} ${w}`, quinzenal: `A cada 2 semanas (${w})`, mensal_semana: `Todo mês, ${/^(sábado|domingo)$/.test(w) ? 'no' : 'na'} ${ord} ${w}`,
      mensal_dia: `Todo mês, no dia ${Number(dia.slice(8, 10))}`, dias_uteis: 'Todo dia útil (segunda a sexta)' };
  };
  const desenharRep = () => {
    const dia = f.querySelector('#r-dia').value || diaIni;
    const atual = selRep.value || rec0.freq || '';
    const nomes = rotulosRep(dia);
    selRep.innerHTML = REPETICOES.map(([k]) => `<option value="${k}"${k === atual ? ' selected' : ''}>${esc(nomes[k])}</option>`).join('');
    const repete = !!selRep.value;
    f.querySelector('#r-rep-fim').hidden = !repete;
    campoAte.hidden = tipoFim.value !== 'ate'; campoVezes.hidden = tipoFim.value !== 'vezes';
    const resumo = f.querySelector('#r-rep-resumo');
    resumo.hidden = !repete;
    if (repete) {
      const x = { dia, recorrencia: lerRep() };
      const vezes = vezesDaReuniao(x, dia, somarDias(dia, 800));
      resumo.textContent = `${descreverRepeticao(x)}. Primeiras: ${vezes.slice(0, 5).map(ddmm).join(', ')}${vezes.length > 5 ? '…' : ''}${tipoFim.value !== 'sem' ? ` (${vezes.length} vez${vezes.length === 1 ? '' : 'es'})` : ''}. O convite do Google já vai com a repetição.`;
    }
  };
  const lerRep = () => (!selRep.value ? null : { freq: selRep.value, ate: tipoFim.value === 'ate' ? campoAte.value || null : null, vezes: tipoFim.value === 'vezes' ? Number(campoVezes.value) || null : null });
  selRep.addEventListener('change', desenharRep);
  tipoFim.addEventListener('change', desenharRep);
  let ateMexido = !!rec0.ate;
  campoAte.addEventListener('change', () => { ateMexido = true; desenharRep(); });
  campoVezes.addEventListener('input', desenharRep);
  // o último dia acompanha o primeiro (3 meses depois) enquanto a pessoa não escolher outro
  f.querySelector('#r-dia').addEventListener('change', () => { const dd = f.querySelector('#r-dia').value; if (!ateMexido && dd) campoAte.value = somarDias(dd, 91); desenharRep(); });
  desenharRep();

  // fim sugerido: 1 hora depois do início
  f.querySelector('#r-ini').addEventListener('change', () => {
    const a = horaDoTexto(f.querySelector('#r-ini').value), b = horaDoTexto(f.querySelector('#r-fim').value);
    if (a != null && (b == null || b <= a)) { const t = Math.min(23.75, a + 1); f.querySelector('#r-fim').value = `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`; }
  });

  // equipe (nomes vêm do servidor: o mentor não enxerga todos os perfis)
  const eq = await api('/api/reuniao', { acao: 'equipe' });
  if (eq.ok && Array.isArray(eq.salvos)) { salvos = juntarSalvos(eq.salvos, salvos); if (f.isConnected) desenharSugestoes(); }
  const equipe = (eq.ok && eq.equipe) || [...d.mentores, ...(d.mentores.some((m) => m.id === ctx.perfil.id) ? [] : [ctx.perfil])].map((m) => ({ id: m.id, nome: m.nome, foto_url: m.foto_url, temEmail: true }));
  if (!f.isConnected) return;
  f.querySelector('#r-equipe').innerHTML = equipe.map((p) => `<label class="check"><input type="checkbox" value="${p.id}"${marcados.has(p.id) ? ' checked' : ''}>${avatar(p)}<span>${esc(p.nome)}${p.temEmail === false ? ' <span class="peq apagado">(sem e-mail)</span>' : ''}</span></label>`).join('')
    || '<span class="apagado">Ninguém encontrado.</span>';

  let confirmado = false;
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!addEmail()) { campoEmail.focus(); return; }
    const titulo = f.querySelector('#r-titulo').value.trim();
    const diaR = f.querySelector('#r-dia').value, ini = f.querySelector('#r-ini').value, fim = f.querySelector('#r-fim').value;
    const participantes = [...f.querySelectorAll('#r-equipe input:checked')].map((c) => c.value);
    if (!titulo) { avisar('Escreva o assunto da reunião.', true); return; }
    if (!diaR || !ini || !fim) { avisar('Preencha dia, início e fim.', true); return; }
    if (horaDoTexto(fim) <= horaDoTexto(ini)) { avisar('O fim precisa ser depois do início.', true); return; }
    if (!participantes.length && !convidados.length) { avisar('Marque pelo menos uma pessoa da equipe ou um e-mail de fora.', true); return; }
    const recorrencia = lerRep();
    if (recorrencia && tipoFim.value === 'ate' && !(recorrencia.ate > diaR)) { avisar('O último dia da repetição precisa ser depois do primeiro.', true); campoAte.focus(); return; }
    if (recorrencia && tipoFim.value === 'vezes' && !(recorrencia.vezes >= 2)) { avisar('Para repetir, escolha pelo menos 2 vezes.', true); campoVezes.focus(); return; }
    // choques com a agenda de quem foi marcado (avisa, mas deixa marcar; na que se repete, olha as primeiras 8 vezes)
    if (!confirmado) {
      const a = horaDoTexto(ini), b = horaDoTexto(fim);
      const dias = recorrencia ? vezesDaReuniao({ dia: diaR, recorrencia }, diaR, somarDias(diaR, 800)).slice(0, 8) : [diaR];
      const lista = dias.flatMap((dd) => {
        const novo = { dia: dd, ini: Date.parse(isoDe(dd, ini)), fim: Date.parse(isoDe(dd, fim)), periodos: periodosDoIntervalo(a, b), formato: 'online', ignorar: r.id || null };
        return participantes.flatMap((id) => { const m = d.mentores.find((x) => x.id === id); return m ? choques(d.idx, m, novo).map((t) => (dias.length > 1 ? `${ddmm(dd)}: ${t}` : t)) : []; });
      }).filter((t) => !/fora dos dias e horários/.test(t));
      if (lista.length) {
        confirmado = true;
        f.querySelector('#r-choques').innerHTML = `<div class="aviso"><b>Atenção:</b> nesse horário já tem compromisso.<ul class="peq" style="margin:6px 0 0 18px">${[...new Set(lista)].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <p class="peq mt">Se quiser marcar mesmo assim, clique de novo em <b>${reuniao ? 'Salvar' : 'Agendar'}</b>.</p></div>`;
        f.querySelector('#r-salvar').textContent = reuniao ? 'Salvar mesmo assim' : 'Agendar mesmo assim';
        return;
      }
    }
    const btn = f.querySelector('#r-salvar');
    btn.disabled = true; btn.textContent = 'Marcando e enviando os convites…';
    const res = await api('/api/reuniao', { acao: reuniao ? 'mudar' : 'criar', id: r.id, titulo, dia: diaR, hora_inicio: ini, hora_fim: fim, participantes, convidados, pauta: f.querySelector('#r-pauta').value.trim(), recorrencia });
    if (!res.ok) { avisar(res.mensagem || 'Não consegui marcar a reunião agora.', true); btn.disabled = false; btn.textContent = reuniao ? 'Salvar e avisar os convidados' : 'Agendar e enviar convites'; return; }
    j.fechar();
    mostrarResultado(res, () => { if (aoSalvar) aoSalvar(res.reuniao || null); });
  });
}

// Depois de marcar, mudar ou enviar: diz o que aconteceu com os convites e mostra o link do Meet.
function mostrarResultado(res, aoSalvar) {
  limparCache();
  if (!res.ok) { avisar(res.mensagem || 'Não deu certo agora.', true); if (aoSalvar) aoSalvar(); return; }
  const r = res.reuniao || {};
  const g = res.google;
  const ok = g === 'criada' || g === 'atualizada';
  const html = `
    ${res.aviso ? `<div class="aviso">${esc(res.aviso)}</div>` : ''}
    ${ok ? `<div class="aviso ok"><b>${g === 'criada' ? (temRepeticao(r) ? 'Reunião marcada (com repetição) e convites enviados.' : 'Reunião marcada e convites enviados.') : 'Reunião atualizada e convidados avisados.'}</b> O Google mandou o convite para cada pessoa e a reunião já aparece na agenda de todos${res.semEmail && res.semEmail.length ? `, menos de ${esc(res.semEmail.join(', '))} (sem e-mail cadastrado)` : ''}.</div>`
      : g === 'desconectada' ? '<div class="aviso erro"><b>A reunião ficou na agenda da plataforma, mas os convites não saíram:</b> a Google Agenda não está conectada. Peça à administração para conectar no <b>Painel → Google Agenda</b> e depois abra a reunião e clique em <b>Enviar convites</b>.</div>'
      : `<div class="aviso erro"><b>A reunião ficou na agenda da plataforma, mas os convites não saíram.</b> ${esc(res.mensagem || 'A Google Agenda não respondeu.')} Abra a reunião e clique em <b>Enviar convites</b> para tentar de novo.</div>`}
    ${r.meet_link ? `<div class="campo mt"><label for="res-meet">Link do Meet</label><div class="linha"><input type="text" readonly id="res-meet" value="${esc(r.meet_link)}" style="flex:1;min-width:200px"><button class="btn" type="button" id="res-copiar">Copiar</button></div></div>` : ''}
    <div class="linha mt2"><button class="btn pri" type="button" data-fechar>Ok</button></div>`;
  const j = janela(r.titulo || 'Reunião', html, { largura: 560, aoFechar: () => { if (aoSalvar) aoSalvar(); } });
  j.corpo.querySelector('#res-copiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(r.meet_link); avisar('Link do Meet copiado.'); } catch (_) { j.corpo.querySelector('#res-meet').select(); avisar('Selecionei o link: aperte Ctrl + C.'); }
  });
}

// ---------- e-mails de fora já usados (script 92, pedido da Cintia, 16/12/2026) ----------
// Sem o script, a lista vem dos convidados das reuniões que a tela já leu.
function emailsDasReunioes(d) {
  const por = new Map();
  for (const r of d.reunioes || []) for (const e of r.convidados || []) {
    const x = por.get(e) || { email: e, vezes: 0, ultimo_em: '' };
    x.vezes += 1; x.ultimo_em = [x.ultimo_em, r.atualizado_em || r.criado_em || ''].sort().pop();
    por.set(e, x);
  }
  return [...por.values()].sort((a, b) => String(b.ultimo_em).localeCompare(String(a.ultimo_em)));
}
function juntarSalvos(doBanco, locais) {
  const por = new Map(locais.map((x) => [x.email, x]));
  for (const x of doBanco) por.set(x.email, { ...(por.get(x.email) || {}), ...x });
  return [...por.values()].sort((a, b) => String(b.ultimo_em || '').localeCompare(String(a.ultimo_em || '')));
}

// Lista dos e-mails guardados: dar nome (ex.: "Gráfica Faber") e organização, ou tirar da lista. Só a administração.
async function janelaEmailsSalvos(d) {
  const { data, error } = await sb.from('convidados_salvos').select('*').order('ultimo_em', { ascending: false });
  if (error) {
    janela('E-mails já usados', `<div class="aviso">Para guardar os e-mails dos convidados, falta rodar o script <b>92</b> no Supabase. Até lá, a sugestão usa os e-mails das reuniões já marcadas (${emailsDasReunioes(d).length}).</div>`, { largura: 560 });
    return;
  }
  const lista = data || [];
  const html = `<p class="peq apagado">Quem é de fora e já foi convidado para uma reunião. Dê um nome para achar mais fácil (digite o nome no campo de e-mail da reunião).</p>
    <div class="campo mt"><input type="search" id="es-busca" placeholder="Procurar e-mail, nome ou empresa" aria-label="Procurar"></div>
    <div class="tabela mt" style="max-height:55vh;overflow:auto"><table><thead><tr><th>E-mail</th><th>Nome</th><th>Empresa ou fornecedor</th><th>Vezes</th><th></th></tr></thead><tbody>
    ${lista.map((x) => `<tr data-email="${esc(x.email)}"><td class="peq">${esc(x.email)}</td>
      <td><input type="text" data-campo="nome" value="${esc(x.nome || '')}" aria-label="Nome de ${esc(x.email)}" style="min-width:140px"></td>
      <td><input type="text" data-campo="organizacao" value="${esc(x.organizacao || '')}" aria-label="Empresa de ${esc(x.email)}" style="min-width:140px"></td>
      <td class="peq">${x.vezes || 1}</td><td><button class="btn peq perigo" type="button" data-tirar-email="${esc(x.email)}" title="Tirar da lista">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="apagado">Nenhum e-mail guardado ainda.</td></tr>'}
    </tbody></table></div>
    <p class="peq apagado mt">Cada mudança é guardada sozinha.</p>`;
  const j = janela(`E-mails já usados (${lista.length})`, html, { largura: 820 });
  j.corpo.querySelector('#es-busca').addEventListener('input', (ev) => {
    const t = ev.target.value.trim().toLowerCase();
    j.corpo.querySelectorAll('tr[data-email]').forEach((tr) => { tr.hidden = t && !tr.textContent.toLowerCase().includes(t) && ![...tr.querySelectorAll('input')].some((i) => i.value.toLowerCase().includes(t)); });
  });
  j.corpo.addEventListener('change', async (ev) => {
    const i = ev.target.closest('[data-campo]'); if (!i) return;
    const email = i.closest('tr').dataset.email;
    const { error: e2 } = await sb.from('convidados_salvos').update({ [i.dataset.campo]: i.value.trim() || null }).eq('email', email);
    if (e2) avisar('Não consegui guardar agora.', true); else avisar('Guardado.');
  });
  j.corpo.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-tirar-email]'); if (!b) return;
    if (!window.confirm(`Tirar ${b.dataset.tirarEmail} da lista de sugestões? (As reuniões continuam como estão.)`)) return;
    const { error: e3 } = await sb.from('convidados_salvos').delete().eq('email', b.dataset.tirarEmail);
    if (e3) { avisar('Não consegui tirar agora.', true); return; }
    b.closest('tr').remove(); avisar('Tirado da lista.');
  });
}
