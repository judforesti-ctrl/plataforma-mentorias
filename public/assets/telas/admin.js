// Painel da administração: visão geral (arrumada por cada pessoa, script 102), empresas e programas, novo programa, novo mentorado e página do programa.
import { normalizarMeet } from './meet.js';
import { pendencias } from './pendencias.js';
import { juntarTarefas, atrasada as tarefaAtrasada } from '../tarefas.js';
import { sb, esc, dataBR, dataHoraBR, avisar, explicarErro, localParaISO, hojeISO } from '../base.js';
import { empresasDoPainel } from '../empresas-ativas.js';
import { lerArranjo, salvarArranjo, janelaArrumar, visiveis, mostra } from '../paineis.js';

const FREQ = { semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal' };
const STATUS_PROG = { planejado: ['Planejado', 'neutro'], em_andamento: ['Em andamento', ''], concluido: ['Concluído', 'neutro'], pausado: ['Pausado', 'alerta'] };

export async function render(ctx, el, params) {
  const [sub, id] = params;
  if (sub === 'novo-programa') return novoPrograma(ctx, el);
  if (sub === 'novo-mentorado') return novoMentorado(ctx, el);
  if (sub === 'programa' && id) return paginaPrograma(ctx, el, id);
  if (sub === 'agenda') {
    const MSG = { ok: ['Google Agenda conectada.', false], cancelado: ['A conexão com o Google foi cancelada.', true], expirou: ['O pedido expirou. Clique em Conectar de novo.', true],
      negado: ['Só a administração conecta a Google Agenda.', true], 'sem-permissao': ['O Google não liberou o acesso. Clique em Conectar de novo e aceite as permissões.', true], erro: ['Não foi possível conectar a Google Agenda.', true] };
    const [txt, erro] = MSG[id] || MSG.erro;
    avisar(txt, erro);
    history.replaceState(null, '', '#/painel');
  }
  return visaoGeral(ctx, el);
}

async function carregarTudo() {
  const [emp, prog, ment, sess, mentores, turmas, modulos] = await Promise.all([
    sb.from('empresas').select('*').order('nome'),
    sb.from('programas').select('*').order('criado_em', { ascending: false }),
    sb.from('mentorados').select('id, nome, programa_id, status'),
    sb.from('sessoes').select('id, mentorado_id, mentor_id, outros_mentores, data_hora, situacao, concluida_em, tarefa, tarefa_prazo, tarefa_feita_em'),
    sb.from('perfis').select('id, nome, papel, tambem_mentor, ativo').or('papel.eq.mentor,tambem_mentor.eq.true').eq('ativo', true).order('nome'),
    sb.from('turmas').select('id, nome, empresa_id, status'),
    sb.from('modulos').select('id, turma_id, data_hora, percepcoes_em, mentores:modulo_mentores(mentor_id)'),
  ]);
  for (const r of [emp, prog, ment, sess, mentores]) if (r.error) throw r.error;
  await juntarTarefas(sess.data);
  // Turmas e módulos são opcionais (o script 11 pode não ter sido rodado): sem eles o painel continua funcionando.
  return { empresas: emp.data, programas: prog.data, mentorados: ment.data, sessoes: sess.data, mentores: mentores.data,
    turmas: turmas.error ? [] : turmas.data, modulos: modulos.error ? [] : modulos.data };
}

// Números das turmas (mentoria em grupo): um módulo está "aberto" enquanto a aula não aconteceu ou o mentor ainda não registrou as percepções.
function numerosGrupo(turmas, modulos) {
  const limite = Date.now() - 2 * 3600 * 1000;
  const passou = (m) => m.data_hora && new Date(m.data_hora).getTime() < limite;
  const aAcontecer = modulos.filter((m) => !passou(m)).length;
  const semPercepcoes = modulos.filter((m) => passou(m) && !m.percepcoes_em).length;
  return { turmas: turmas.length, emAndamento: turmas.filter((t) => t.status === 'em_andamento').length, modulos: modulos.length, aAcontecer, semPercepcoes, abertos: aAcontecer + semPercepcoes };
}

function numeros(sessoes) {
  const agora = Date.now();
  const passadas = sessoes.filter((s) => s.data_hora && new Date(s.data_hora).getTime() < agora);
  const feitas = sessoes.filter((s) => s.situacao === 'realizada').length;
  const faltas = sessoes.filter((s) => s.situacao.startsWith('falta')).length;
  const semRegistro = passadas.filter((s) => s.situacao === 'agendada' && new Date(s.data_hora).getTime() < agora - 48 * 3600 * 1000).length;
  const atrasadas = sessoes.reduce((n, s) => n + (s.tarefas || []).filter(tarefaAtrasada).length, 0);
  const presenca = feitas + faltas ? Math.round((feitas / (feitas + faltas)) * 100) : null;
  return { total: sessoes.length, feitas, faltas, semRegistro, atrasadas, presenca };
}

// Gestão › Painel, arrumado por cada pessoa (pedido da Juliana, 18/12/2026, script 102): "✎ Arrumar meu painel" escolhe quais
// números e blocos aparecem e em que ordem. O jeito padrão é o painel de sempre. Regras e janela em ../paineis.js.
export const CATALOGO_SOCIAS = {
  listas: [
    { id: 'numeros', nome: 'Números do alto', dica: 'Os cartões com os números da operação (seguem o filtro de empresa e programa).' },
    { id: 'blocos', nome: 'Blocos do painel', dica: 'De cima para baixo, na ordem desta lista.' },
  ],
  blocos: [
    { id: 'n-mentorados', lista: 'numeros', nome: 'Mentorados ativos' },
    { id: 'n-sessoes', lista: 'numeros', nome: 'Sessões feitas' },
    { id: 'n-presenca', lista: 'numeros', nome: 'Presença nas sessões' },
    { id: 'n-mentores', lista: 'numeros', nome: 'Mentores ativos' },
    { id: 'n-empresas', lista: 'numeros', nome: 'Empresas com programa ou turma acontecendo' },
    { id: 'n-turmas', lista: 'numeros', nome: 'Turmas em andamento' },
    { id: 'n-modulos', lista: 'numeros', nome: 'Módulos abertos' },
    { id: 'n-agenda-mentores', lista: 'numeros', nome: 'Mentores com agenda à frente' },
    { id: 'agenda', lista: 'blocos', nome: 'Avisos da agenda', desc: 'Pré-bloqueios, conflitos e o que precisa de atenção na agenda.' },
    { id: 'vendas', lista: 'blocos', nome: 'Vendas', desc: 'O resumo do comercial: contatos do dia e pipeline.' },
    { id: 'google', lista: 'blocos', nome: 'Google Agenda', desc: 'A conta Google conectada aos convites.' },
    { id: 'backup', lista: 'blocos', nome: 'Cópias de segurança', desc: 'Quando foi a última cópia e o botão para baixar.' },
    { id: 'pendencias', lista: 'blocos', nome: 'Para hoje e pendências', desc: 'Sessões de hoje, registros e tarefas atrasadas, documentos novos.' },
    { id: 'checklist', lista: 'blocos', nome: 'Checklist da equipe', desc: 'As atividades de cada pessoa da equipe.' },
    { id: 'grupo', lista: 'blocos', nome: 'Mentoria em grupo', desc: 'Números das trilhas e o resumo das turmas.' },
    { id: 'mentores', lista: 'blocos', nome: 'Mentores', desc: 'Atalho para cada mentor e as fotos de perfil.' },
    { id: 'empresas', lista: 'blocos', nome: 'Empresas e programas', desc: 'As empresas com mentoria ou turma acontecendo.' },
  ],
};

// os números em linhas de até 4, equilibradas: 6 = 3 + 3, 7 = 4 + 3, 8 = 4 + 4
const linhasDeQuatro = (ids) => (ids.length <= 4 ? [ids] : [ids.slice(0, Math.ceil(ids.length / 2)), ids.slice(Math.ceil(ids.length / 2))]);

async function visaoGeral(ctx, alvo) {
  // tudo dentro de uma caixa nova: ao salvar o jeito do painel, a tela é desenhada de novo sem repetir os cliques
  const el = document.createElement('div');
  alvo.replaceChildren(el);
  el.innerHTML = '<p class="carregando">Carregando o painel…</p>';
  const [d, arranjo] = await Promise.all([carregarTudo(), lerArranjo(sb, 'socias', ctx.perfil.id, CATALOGO_SOCIAS)]);
  const ver = (id) => mostra(arranjo, id);
  const blocos = visiveis(arranjo, 'blocos');
  const comNumeros = visiveis(arranjo, 'numeros');
  const usaFiltro = comNumeros.length || ver('grupo') || ver('empresas');
  // O filtro do alto lista só as empresas que já tiveram programa ou turma (as da prospecção não têm nada para mostrar aqui).
  const comAlgo = new Set([...d.programas.map((p) => p.empresa_id), ...d.turmas.map((t) => t.empresa_id)]);
  const HTML = {
    agenda: '<div id="agenda-avisos" class="mt"></div>',
    vendas: '<div id="vendas" class="mt"></div>',
    google: '<div class="cartao mt" id="google"><p class="peq apagado">Verificando a Google Agenda…</p></div>',
    backup: '<div class="cartao mt" id="backup"><p class="peq apagado">Verificando as cópias de segurança…</p></div>',
    pendencias: '<h2 class="mt2">Para hoje e pendências</h2><div id="pendencias" class="mt"><p class="carregando">Carregando…</p></div>',
    checklist: '<h2 class="mt2">Checklist da equipe</h2><div id="checklist" class="mt"><p class="carregando">Carregando…</p></div>',
    grupo: '<h2 class="mt2">Mentoria em grupo</h2><div id="lms" class="mt"></div><div id="grupo" class="mt"><p class="carregando">Carregando…</p></div>',
    mentores: `<h2 class="mt2">Mentores</h2>
      <div class="chips mt">${d.mentores.map((x) => `<a class="btn peq" href="#/pessoa/${x.id}">${esc(x.nome)}</a>`).join('') || '<span class="apagado">Nenhum mentor ativo.</span>'}
        <a class="btn peq escuro" href="#/equipe">+ Convidar mentor</a></div>
      <p class="peq apagado mt">Clique no nome para editar foto, contato, trajetória, sala do Meet e texto de apresentação.</p>
      <div id="fotos" class="mt"></div>`,
    empresas: `<h2 class="mt2">Empresas e programas</h2>
      <p class="peq apagado" id="empresas-nota"></p>
      <div class="linha mt"><button class="btn peq" id="nova-empresa">+ Nova empresa</button><a class="btn peq" href="#/vendas/clientes">Ver todas as empresas</a></div>
      <div id="empresas" class="mt"></div>
      <div id="terminados" class="mt"></div>`,
  };
  el.innerHTML = `
    <div class="cab"><div><h1>Painel</h1><p class="sub">Visão de toda a operação de mentorias.</p></div>
      <div class="acoes"><button class="btn" type="button" id="pn-arrumar" title="Escolher o que aparece no seu painel e a ordem">✎ Arrumar meu painel</button>
        <a class="btn" href="#/painel/novo-programa">+ Novo programa</a><a class="btn escuro" href="#/painel/novo-mentorado">+ Novo mentorado</a></div></div>
    ${usaFiltro ? `<div class="linha" style="margin-bottom:14px">
      <select id="f-empresa" style="width:auto"><option value="">Todas as empresas</option>${d.empresas.filter((e) => comAlgo.has(e.id)).map((e) => `<option value="${e.id}">${esc(e.nome)}</option>`).join('')}</select>
      <select id="f-programa" style="width:auto"><option value="">Todos os programas</option>${d.programas.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select>
    </div>` : ''}
    <div id="numeros"></div>
    ${blocos.map((id) => (HTML[id] ? `<div class="pn-bloco" data-bloco="${id}">${HTML[id]}</div>` : '')).join('')}
    ${!comNumeros.length && !blocos.length ? '<div class="vazio mt">O seu painel está vazio. Clique em "Arrumar meu painel" para escolher o que aparece aqui.</div>' : ''}`;

  const desenhar = () => {
    const fe = el.querySelector('#f-empresa')?.value || '', fp = el.querySelector('#f-programa')?.value || '';
    const progs = d.programas.filter((p) => (!fe || p.empresa_id === fe) && (!fp || p.id === fp));
    const progIds = new Set(progs.map((p) => p.id));
    const ments = d.mentorados.filter((m) => progIds.has(m.programa_id));
    const mentIds = new Set(ments.map((m) => m.id));
    const sessFiltro = d.sessoes.filter((s) => mentIds.has(s.mentorado_id));
    const n = numeros(sessFiltro);
    // Turmas seguem o filtro de empresa (o filtro de programa é só das mentorias individuais).
    const turmas = d.turmas.filter((t) => !fe || t.empresa_id === fe);
    const turmaIds = new Set(turmas.map((t) => t.id));
    const modulos = d.modulos.filter((m) => turmaIds.has(m.turma_id));
    const g = numerosGrupo(turmas, modulos);
    // Empresa ativa = tem mentoria individual ou turma acontecendo (algo marcado de hoje em diante; regras em empresas-ativas.js),
    // a mesma regra da lista "Empresas e programas". "de N" = empresas que já tiveram programa ou turma.
    const hoje = new Date(`${hojeISO()}T00:00:00-03:00`).getTime();
    const contagem = empresasDoPainel(d, { empresa: fe, hoje });
    const painelEmp = empresasDoPainel(d, { empresa: fe, programa: fp, hoje });
    // Mentor em atividade = tem sessão individual agendada ou módulo de turma ainda por acontecer.
    const agoraMs = Date.now(), limite = agoraMs - 2 * 3600 * 1000;
    const mentoresAtivos = new Set();
    sessFiltro.forEach((s) => { if (s.situacao === 'agendada' && s.data_hora && new Date(s.data_hora).getTime() >= agoraMs) [s.mentor_id, ...(s.outros_mentores || [])].forEach((id) => id && mentoresAtivos.add(id)); });
    modulos.forEach((m) => { if (!(m.data_hora && new Date(m.data_hora).getTime() < limite)) (m.mentores || []).forEach((x) => x.mentor_id && mentoresAtivos.add(x.mentor_id)); });
    const de = (v) => `<small style="font-size:14px;color:var(--apagado)"> de ${v}</small>`;
    const CARTOES = {
      'n-mentorados': `<div class="cartao numero"><b>${ments.filter((m) => m.status === 'ativo').length}</b><span>mentorados ativos</span></div>`,
      'n-sessoes': `<div class="cartao numero"><b>${n.feitas}${de(n.total)}</b><span>sessões feitas</span></div>`,
      'n-presenca': `<div class="cartao numero"><b>${n.presenca == null ? '—' : `${n.presenca}%`}</b><span>presença (${n.faltas} faltas)</span></div>`,
      'n-mentores': `<div class="cartao numero"><b>${d.mentores.length}</b><span>mentores ativos</span></div>`,
      'n-empresas': `<div class="cartao numero"><b>${contagem.ativas}${de(contagem.comHistorico)}</b><span>empresas com programa ou turma acontecendo</span></div>`,
      'n-turmas': `<div class="cartao numero"><b>${g.emAndamento}${de(g.turmas)}</b><span>turmas em andamento</span></div>`,
      'n-modulos': `<div class="cartao numero"><b>${g.abertos}${de(g.modulos)}</b><span>módulos abertos${g.semPercepcoes ? ` (${g.semPercepcoes} sem percepções)` : ''}</span></div>`,
      'n-agenda-mentores': `<div class="cartao numero"><b>${mentoresAtivos.size}${de(d.mentores.length)}</b><span>mentores com agenda à frente</span></div>`,
    };
    const lista = comNumeros.filter((id) => CARTOES[id]);
    el.querySelector('#numeros').innerHTML = lista.length ? `${linhasDeQuatro(lista).map((linha, i) => `<div class="grade g4${i ? ' mt' : ''}">${linha.map((id) => CARTOES[id]).join('')}</div>`).join('')}
      ${n.semRegistro || n.atrasadas ? `<div class="aviso mt">${n.semRegistro ? `<b>${n.semRegistro}</b> sessão(ões) já passaram há mais de 48 horas sem registro. ` : ''}${n.atrasadas ? `<b>${n.atrasadas}</b> tarefa(s) atrasada(s).` : ''}</div>` : ''}` : '';
    if (ver('grupo')) numerosTrilhas(el.querySelector('#lms'), fe || null);
    if (ver('empresas')) desenharEmpresas(el, d, painelEmp, { filtrado: !!(fe || fp) });
  };
  el.querySelectorAll('#f-empresa, #f-programa').forEach((s) => s.addEventListener('input', desenhar));
  desenhar();
  if (ver('pendencias')) pendencias(el.querySelector('#pendencias'), { mostrarMentor: true });
  if (ver('grupo')) import('./turmas.js').then(({ resumoGrupo }) => resumoGrupo(el.querySelector('#grupo')));
  if (ver('agenda')) import('./agenda.js').then(({ avisosAgenda }) => avisosAgenda(ctx, el.querySelector('#agenda-avisos')));
  if (ver('checklist')) import('./checklist.js').then(({ cartaoChecklistEquipe }) => cartaoChecklistEquipe(ctx, el.querySelector('#checklist')));
  if (ver('google')) cartaoGoogle(el.querySelector('#google'));
  if (ver('backup')) import('./backup.js').then(({ cartaoBackup }) => cartaoBackup(ctx, el.querySelector('#backup')));
  if (ver('vendas')) import('./vendas.js').then(({ cartaoVendas }) => cartaoVendas(ctx, el.querySelector('#vendas')));
  if (ver('mentores')) import('./foto-lembrete.js').then(({ cartaoFotos }) => cartaoFotos(ctx, el.querySelector('#fotos')));
  el.addEventListener('click', async (ev) => {
    if (ev.target.closest('#pn-arrumar')) {
      const { janela } = await import('./agenda-dados.js');
      janelaArrumar({ janela, esc, avisar, titulo: 'Arrumar o meu painel', catalogo: CATALOGO_SOCIAS, arranjo,
        aoSalvar: async (novo) => {
          const noBanco = await salvarArranjo(sb, 'socias', ctx.perfil.id, novo);
          avisar(noBanco ? 'Pronto! O seu painel ficou do seu jeito (em qualquer computador ou celular).' : 'Pronto! O seu painel ficou do seu jeito neste navegador.');
          visaoGeral(ctx, alvo);
        } });
      return;
    }
    const tr = ev.target.closest('[data-ir]'); if (tr) { location.hash = tr.dataset.ir; return; }
    const rh = ev.target.closest('[data-rh]');
    if (rh) { const { janelaRh } = await import('./rh-acesso.js'); janelaRh(ctx, d.empresas.find((x) => x.id === rh.dataset.rh)); return; }
    if (ev.target.id === 'nova-empresa') {
      const nome = window.prompt('Nome da empresa:'); if (!nome || !nome.trim()) return;
      const { data: nova, error } = await sb.from('empresas').insert({ nome: nome.trim() }).select('id').single();
      // A lista do Painel só mostra empresa com programa ou turma acontecendo: a nova abre na ficha dela (Vendas › Clientes).
      if (error) avisar(explicarErro(error), true); else { avisar('Empresa criada. Ela aparece aqui no Painel quando tiver um programa ou uma turma acontecendo.'); ctx.irPara(`#/vendas/empresa/${nova.id}`); }
    }
  });
}

const STATUS_TURMA = { planejada: ['Planejada', 'neutro'], em_andamento: ['Em andamento', ''], concluida: ['Concluída', 'neutro'], pausada: ['Pausada', 'alerta'] };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Situação da turma pela agenda (a escrita na turma costuma ficar desatualizada); concluída e pausada ficam como estão.
function seloTurma(t) {
  const s = t.sit;
  if (t.status === 'concluida' || t.status === 'pausada') { const [txt, cls] = STATUS_TURMA[t.status]; return `<span class="selo ${cls}">${txt}</span>`; }
  if (!s.ativo) return '<span class="selo alerta">Nenhum encontro à frente</span>';
  if (s.montando) return '<span class="selo neutro">Sem encontros ainda</span>';
  if (s.feitos) return '<span class="selo">Em andamento</span>';
  if (s.proximo) return `<span class="selo neutro">Começa em ${dataBR(s.proximo)}</span>`;
  return '<span class="selo alerta">Datas a definir</span>';
}

// Lista "Empresas e programas" do Painel: sem filtro, só as empresas com mentoria individual ou turma acontecendo
// (e só o que está acontecendo em cada uma); com uma empresa ou programa escolhido no alto, tudo dela.
function desenharEmpresas(el, d, r, { filtrado }) {
  el.querySelector('#empresas-nota').innerHTML = filtrado
    ? 'Mostrando tudo desta empresa, inclusive o que já terminou. Para voltar à lista das ativas, escolha "Todas as empresas" no alto.'
    : `Aqui ficam só as empresas com mentoria individual ou turma acontecendo agora, com algo marcado de hoje em diante (${r.lista.length}).
      Para ver uma empresa que não está aqui, escolha o nome dela em "Todas as empresas", no alto.`;
  el.querySelector('#empresas').innerHTML = r.lista.length ? r.lista.map(({ empresa: e, programas: ps, turmas: ts }) => `<div class="cartao">
      <div class="linha"><h3>${esc(e.nome)}</h3>
        ${ps.length ? `<span class="selo neutro">${plural(ps.length, 'mentoria individual', 'mentorias individuais')}</span>` : ''}
        ${ts.length ? `<span class="selo neutro">${plural(ts.length, 'turma', 'turmas')}</span>` : ''}
        <button class="btn peq" type="button" style="margin-left:auto" data-rh="${e.id}" title="Login do RH da empresa: painel só com números">Acesso do RH</button>
        <a class="btn peq" href="#/painel/novo-programa/${e.id}">+ Programa</a></div>
      ${ps.length ? `${ts.length ? '<p class="peq apagado mt"><b>Mentoria individual</b></p>' : ''}<div class="tabela mt"><table><tr><th>Programa</th><th>Mentorados</th><th>Sessões por pessoa</th><th>Feitas / previstas</th><th>Presença</th><th>Período</th><th>Situação</th></tr>
        ${ps.map((p) => {
          const ms = d.mentorados.filter((m) => m.programa_id === p.id); const ids = new Set(ms.map((m) => m.id));
          const k = numeros(d.sessoes.filter((s) => ids.has(s.mentorado_id))); const [st, cls] = STATUS_PROG[p.status] || [p.status, 'neutro'];
          return `<tr class="clicavel" data-ir="#/painel/programa/${p.id}"><td><b>${esc(p.nome)}</b></td><td>${ms.length}</td><td>${p.sessoes_por_mentorado}</td>
            <td>${k.feitas} / ${k.total}</td><td>${k.presenca == null ? '—' : `${k.presenca}%`}</td><td class="peq">${dataBR(p.inicio)} a ${dataBR(p.fim_previsto)}</td>
            <td><span class="selo ${cls}">${st}</span></td></tr>`;
        }).join('')}</table></div>` : ''}
      ${ts.length ? `${ps.length ? '<p class="peq apagado mt"><b>Turmas (mentoria em grupo)</b></p>' : ''}<div class="tabela mt"><table><tr><th>Turma</th><th>Encontros feitos</th><th>Próximo encontro</th><th>Período</th><th>Situação</th></tr>
        ${ts.map((t) => `<tr class="clicavel" data-ir="#/turma/${t.id}"><td><b>${esc(t.nome)}</b></td>
          <td>${t.sit.total ? `${t.sit.feitos} de ${t.sit.total}${t.sit.semData ? `<div class="peq apagado">${plural(t.sit.semData, 'sem data', 'sem data')}</div>` : ''}` : '—'}</td>
          <td>${t.sit.proximo ? dataHoraBR(t.sit.proximo) : t.sit.semData && t.sit.ativo ? 'Data a definir' : '—'}</td>
          <td class="peq">${t.sit.primeiro ? `${dataBR(t.sit.primeiro)} a ${dataBR(t.sit.ultimo)}` : '—'}</td>
          <td>${seloTurma(t)}</td></tr>`).join('')}</table></div>` : ''}
      ${!ps.length && !ts.length ? '<p class="apagado mt">Nenhum programa nem turma nesta empresa.</p>' : ''}</div>`).join('')
    : `<div class="vazio">${filtrado ? 'Nada para mostrar com esse filtro.' : 'Nenhuma empresa com mentoria individual ou turma acontecendo agora.'}</div>`;
  // O que parece ter terminado, mas a situação escrita ainda não diz Concluído: fica de fora da lista e aparece aqui para conferir.
  const t = r.terminados;
  el.querySelector('#terminados').innerHTML = t.length ? `<details class="cartao"><summary style="cursor:pointer"><b>${plural(t.length, 'programa ou turma parece', 'programas ou turmas parecem')} ter terminado</b>, mas a situação ainda não diz "Concluída"</summary>
      <p class="peq apagado mt">Não aparecem na lista acima porque não têm nada marcado daqui para frente. Se já terminaram, abra e mude a situação para Concluída. Se ainda vão continuar, marque os próximos encontros ou sessões.</p>
      <ul class="mt">${t.map((x) => `<li><a href="${x.tipo === 'turma' ? `#/turma/${x.id}` : `#/painel/programa/${x.id}`}"><b>${esc(x.empresa)}</b> · ${esc(x.nome)}</a>
        <span class="peq apagado"> · ${x.tipo === 'turma' ? 'turma' : 'mentoria individual'}: ${esc(x.motivo)}${x.ultima ? ` (o último foi em ${dataBR(x.ultima)})` : ''}</span></li>`).join('')}</ul></details>` : '';
}

// Números das trilhas em grupo (script 49): alunos, presença, conclusão, avaliações, certificados, envios e gravações.
// Somados no banco (numeros_trilhas), seguindo o filtro de empresa. Sem o script 49, o bloco avisa e o resto do Painel segue.
let pedidoNumeros = 0;
async function numerosTrilhas(box, empresaId) {
  const meu = ++pedidoNumeros;
  const { data: n, error } = await sb.rpc('numeros_trilhas', { p_empresa: empresaId });
  if (meu !== pedidoNumeros) return;   // o filtro mudou enquanto carregava
  if (error) {
    box.innerHTML = /numeros_trilhas|PGRST202|schema cache/.test(`${error.code} ${error.message}`)
      ? '<div class="aviso peq">Para ver presença, conclusão, avaliações e certificados das trilhas aqui, falta rodar o script <b>49-presenca-rh-envios-lembretes.sql</b> no Supabase.</div>' : '';
    return;
  }
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  const nps = n.nps_n ? Math.round(((n.promotores - n.detratores) / n.nps_n) * 100) : null;
  const card = (valor, texto, extra = '') => `<div class="cartao numero"><b>${valor}${extra ? `<small style="font-size:14px;color:var(--apagado)"> ${extra}</small>` : ''}</b><span>${texto}</span></div>`;
  box.innerHTML = `<div class="grade g4">
      ${card(n.alunos, `alunos nas trilhas (${n.alunos_entraram} já ${n.alunos_entraram === 1 ? 'entrou' : 'entraram'})`)}
      ${card(n.freq_media == null ? '—' : `${n.freq_media}%`, `frequência média dos alunos${n.presencas + n.faltas ? ` (${n.faltas} falta${n.faltas === 1 ? '' : 's'})` : ''}`)}
      ${card(n.concluintes_base ? pct(n.concluintes, n.concluintes_base) : '—', `concluíram as trilhas com 75% de presença${n.concluintes_base ? ` (${n.concluintes} de ${n.concluintes_base})` : ''}`)}
      ${card(n.modulos_realizados, `encontros realizados${n.modulos_realizados ? ` (${n.modulos_chamada} com chamada)` : ''}`, `de ${n.modulos}`)}</div>
    <div class="grade g4 mt">
      ${card(n.nota == null ? '—' : String(n.nota).replace('.', ','), `nota média dos encontros, de 0 a 10 (${n.avaliacoes} avaliações)`)}
      ${card(nps == null ? '—' : nps, 'NPS (−100 a +100)')}
      ${n.aplicar_n || !n.aprendeu_n ? card(n.aplicar_n ? pct(n.aplicar_boa_parte, n.aplicar_n) : '—', `vão usar boa parte ou quase tudo no trabalho${n.aplicar_n ? ` (${n.aplicar_n} ${n.aplicar_n === 1 ? 'resposta' : 'respostas'})` : ''}`)
        : card(pct(n.aprendeu_bastante, n.aprendeu_n), 'disseram que aprenderam bastante ou muito (pergunta antiga, até 16/11/2026)')}
      ${card(n.certificados, 'certificados emitidos')}</div>
    <p class="peq apagado mt">${n.turmas_andamento} turma${n.turmas_andamento === 1 ? '' : 's'} em andamento e ${n.turmas_concluidas} concluída${n.turmas_concluidas === 1 ? '' : 's'}
      · ${n.envios} envio${n.envios === 1 ? '' : 's'} dos alunos (${n.envios_respondidos} respondido${n.envios_respondidos === 1 ? '' : 's'}${n.envios_sem_abrir ? `, ${n.envios_sem_abrir} ainda sem abrir` : ''})
      · ${n.gravacoes} gravaç${n.gravacoes === 1 ? 'ão' : 'ões'} nos módulos. Avaliações e NPS incluem o histórico do Google Forms. Detalhes em <a href="#/avaliacoes">Avaliações</a>.</p>`;
}

// Cartão da Google Agenda: mostra a conta conectada e o botão de conectar (usado ao remarcar sessões).
async function cartaoGoogle(box) {
  const { data: { session } } = await sb.auth.getSession();
  const chamar = (corpo) => fetch('/api/google-conectar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(corpo) })
    .then((r) => r.json().then((j) => ({ ok: r.ok, ...j }))).catch(() => ({ ok: false, mensagem: 'Sem conexão.' }));
  const st = await chamar({ acao: 'status' });
  box.innerHTML = `<div class="linha"><div style="flex:1"><h3>Google Agenda</h3>
      <p class="peq apagado">${st.conectado ? `Conectada com <b>${esc(st.email || 'a conta do Google')}</b>. Ao remarcar uma sessão, o mesmo convite é atualizado (sem duplicar) e o Google avisa os convidados.
        Convites automáticos para todos e a procura de convites duplicados ficam em <a href="#/agenda/celular">Agenda → Google, celular e e-mail</a>.`
        : st.configurado === false ? 'Falta configurar as chaves do Google na Netlify (GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET).'
        : 'Conecte a conta Google que cria os convites das mentorias. Assim, ao remarcar uma sessão, o convite é atualizado sozinho.'}</p></div>
    ${st.configurado === false ? '' : `<button class="btn ${st.conectado ? '' : 'pri'}" id="g-conectar">${st.conectado ? 'Trocar conta' : 'Conectar Google Agenda'}</button>`}</div>`;
  box.querySelector('#g-conectar')?.addEventListener('click', async (ev) => {
    ev.currentTarget.disabled = true;
    const r = await chamar({});
    if (r.url) location.href = r.url; else { avisar(r.mensagem || 'Não foi possível conectar.', true); ev.currentTarget.disabled = false; }
  });
}

async function novoPrograma(ctx, el) {
  const empresaInicial = location.hash.split('/')[3] || '';
  const { data: empresas } = await sb.from('empresas').select('id, nome').order('nome');
  const { data: anteriores } = await sb.from('programas').select('id, nome, sessoes_por_mentorado, empresa:empresas(nome)').order('criado_em', { ascending: false });
  el.innerHTML = `
    <div class="cab"><div><h1>Novo programa</h1><p class="sub">Cada programa tem a quantidade de sessões que você definir. Depois, dá para acrescentar sessões extras a um mentorado.</p></div></div>
    <div class="cartao" style="max-width:900px">
      <div class="grade g2">
        <div class="campo"><label>Empresa *</label><select id="p-empresa"><option value="">Escolha…</option>${(empresas || []).map((e) => `<option value="${e.id}"${e.id === empresaInicial ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>
        <div class="campo"><label>Nome do programa *</label><input id="p-nome" type="text" placeholder="Ex.: Trilha de Liderança 2026"></div>
        <div class="campo"><label>Sessões por mentorado *</label><input id="p-sessoes" type="number" min="1" max="200" value="7"></div>
        <div class="campo"><label>Frequência</label><select id="p-freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="campo"><label>Duração de cada sessão (minutos)</label><input id="p-duracao" type="number" min="15" value="50"></div>
        <div class="campo"><label>Como os mentores se dividem</label><select id="p-divisao"><option value="dupla_alternando">Dupla alternando as sessões</option><option value="um_mentor">Um mentor só</option></select></div>
        <div class="campo"><label>Início</label><input id="p-inicio" type="date"></div>
        <div class="campo"><label>Fim previsto</label><input id="p-fim" type="date"></div>
      </div>
      ${(anteriores || []).length ? `<div class="campo mt"><label>Copiar o plano de temas de um programa anterior (opcional)</label>
        <select id="p-copiar"><option value="">Não copiar</option>${anteriores.map((a) => `<option value="${a.id}">${esc(a.empresa.nome)} · ${esc(a.nome)} (${a.sessoes_por_mentorado} sessões)</option>`).join('')}</select></div>` : ''}
      <h3 class="mt2">Plano de temas por sessão <span class="selo neutro">opcional</span></h3>
      <p class="peq apagado">O tema e o roteiro de cada sessão aparecem para o mentor na hora da sessão. Pode deixar em branco e preencher depois.</p>
      <div class="tabela mt"><table id="temas"></table></div>
      <div class="linha mt"><button class="btn pri" id="salvar">Criar programa</button><a class="btn" href="#/painel">Cancelar</a></div>
    </div>`;
  const temas = el.querySelector('#temas');
  const desenharTemas = (dados = {}) => {
    const n = Math.max(1, Math.min(200, Number(el.querySelector('#p-sessoes').value) || 1));
    const atual = {}; temas.querySelectorAll('tr[data-n]').forEach((tr) => { atual[tr.dataset.n] = { tema: tr.querySelector('.t').value, roteiro: tr.querySelector('.r').value }; });
    temas.innerHTML = `<tr><th style="width:60px">Sessão</th><th>Tema</th><th>Roteiro e ferramenta</th></tr>${Array.from({ length: n }, (_, i) => {
      const x = dados[i + 1] || atual[i + 1] || {};
      return `<tr data-n="${i + 1}"><td>${i + 1}</td><td><input class="t" type="text" value="${esc(x.tema || '')}"></td><td><input class="r" type="text" value="${esc(x.roteiro || '')}"></td></tr>`;
    }).join('')}`;
  };
  desenharTemas();
  el.querySelector('#p-sessoes').addEventListener('input', () => desenharTemas());
  el.querySelector('#p-copiar')?.addEventListener('input', async (ev) => {
    if (!ev.target.value) return;
    const { data } = await sb.from('programa_temas').select('numero, tema, roteiro').eq('programa_id', ev.target.value);
    const ant = anteriores.find((a) => a.id === ev.target.value);
    el.querySelector('#p-sessoes').value = ant.sessoes_por_mentorado;
    desenharTemas(Object.fromEntries((data || []).map((t) => [t.numero, t])));
  });
  el.querySelector('#salvar').addEventListener('click', async () => {
    const empresa_id = el.querySelector('#p-empresa').value, nome = el.querySelector('#p-nome').value.trim();
    const n = Number(el.querySelector('#p-sessoes').value);
    if (!empresa_id || !nome || !(n >= 1)) { avisar('Preencha empresa, nome e quantidade de sessões.', true); return; }
    const { data: prog, error } = await sb.from('programas').insert({
      empresa_id, nome, sessoes_por_mentorado: n, frequencia: el.querySelector('#p-freq').value,
      duracao_min: Number(el.querySelector('#p-duracao').value) || 50, divisao_mentores: el.querySelector('#p-divisao').value,
      inicio: el.querySelector('#p-inicio').value || null, fim_previsto: el.querySelector('#p-fim').value || null,
      status: el.querySelector('#p-inicio').value && el.querySelector('#p-inicio').value <= hojeISO() ? 'em_andamento' : 'planejado',
    }).select('id').single();
    if (error) { avisar(explicarErro(error), true); return; }
    const linhas = [...temas.querySelectorAll('tr[data-n]')].map((tr) => ({ programa_id: prog.id, numero: Number(tr.dataset.n), tema: tr.querySelector('.t').value.trim(), roteiro: tr.querySelector('.r').value.trim() || null }))
      .filter((t) => t.tema);
    if (linhas.length) { const { error: e2 } = await sb.from('programa_temas').insert(linhas); if (e2) avisar(explicarErro(e2), true); }
    avisar('Programa criado.'); location.hash = `#/painel/programa/${prog.id}`;
  });
}

async function novoMentorado(ctx, el) {
  const d = await carregarTudo();
  const progOpts = d.programas.map((p) => { const e = d.empresas.find((x) => x.id === p.empresa_id); return `<option value="${p.id}">${esc(e ? e.nome : '')} · ${esc(p.nome)} (${p.sessoes_por_mentorado} sessões)</option>`; }).join('');
  const mentOpts = d.mentores.map((m) => `<option value="${m.id}">${esc(m.nome)}</option>`).join('');
  el.innerHTML = `
    <div class="cab"><div><h1>Novo mentorado</h1><p class="sub">O mentorado completa os próprios dados no primeiro acesso. Aqui vão só o essencial e o programa.</p></div></div>
    ${d.programas.length ? '' : '<div class="aviso">Crie primeiro um programa em "+ Novo programa".</div>'}
    <div class="cartao" style="max-width:820px">
      <div class="grade g2">
        <div class="campo"><label>Nome *</label><input id="n-nome" type="text"></div>
        <div class="campo"><label>E-mail</label><input id="n-email" type="email"><small>Necessário para enviar o convite de acesso.</small></div>
        <div class="campo"><label>Cargo</label><input id="n-cargo" type="text"></div>
        <div class="campo"><label>Programa *</label><select id="n-prog"><option value="">Escolha…</option>${progOpts}</select></div>
        <div class="campo"><label>Mentor 1 *</label><select id="n-m1"><option value="">Escolha…</option>${mentOpts}</select></div>
        <div class="campo"><label>Mentor 2</label><select id="n-m2"><option value="">Nenhum</option>${mentOpts}</select></div>
        <div class="campo"><label>Primeira sessão</label><input id="n-data" type="datetime-local"><small>As outras são calculadas pela frequência do programa. Dá para ajustar depois.</small></div>
        <div class="campo"><label>Sala do Meet</label><input id="n-meet" type="url" placeholder="https://meet.google.com/…"></div>
      </div>
      <label class="check mt"><input type="checkbox" id="n-convite"> <span>Enviar o convite de acesso agora (se tiver e-mail). Deixe desmarcado para enviar só quando tudo estiver pronto.</span></label>
      <div class="linha mt"><button class="btn pri" id="salvar">Cadastrar e criar as sessões</button><a class="btn" href="#/painel">Cancelar</a></div>
    </div>`;
  el.querySelector('#salvar').addEventListener('click', async (ev) => {
    const nome = el.querySelector('#n-nome').value.trim(), programa_id = el.querySelector('#n-prog').value;
    const m1 = el.querySelector('#n-m1').value, m2 = el.querySelector('#n-m2').value;
    const email = el.querySelector('#n-email').value.trim().toLowerCase() || null;
    if (!nome || !programa_id || !m1) { avisar('Preencha nome, programa e mentor 1.', true); return; }
    if (m2 && m2 === m1) { avisar('Escolha mentores diferentes.', true); return; }
    ev.target.disabled = true;
    try {
      const { data: novo, error } = await sb.from('mentorados').insert({ nome, email, programa_id, cargo: el.querySelector('#n-cargo').value.trim() || null, sala_meet: normalizarMeet(el.querySelector('#n-meet').value) }).select('id').single();
      if (error) throw error;
      const vinc = [{ mentorado_id: novo.id, mentor_id: m1, ordem: 1 }]; if (m2) vinc.push({ mentorado_id: novo.id, mentor_id: m2, ordem: 2 });
      const { error: e2 } = await sb.from('mentor_mentorado').insert(vinc); if (e2) throw e2;
      const { error: e3 } = await sb.rpc('criar_sessoes_do_programa', { p_mentorado: novo.id, p_primeira: localParaISO(el.querySelector('#n-data').value) }); if (e3) throw e3;
      import('./agenda-dados.js').then(({ avisarGoogle }) => avisarGoogle());
      if (email && el.querySelector('#n-convite').checked) {
        const { convidar } = await import('./equipe.js');
        await convidar({ email, nome, papel: 'mentorado', mentorado_id: novo.id, tutorial: true });
      }
      avisar('Mentorado cadastrado.'); location.hash = `#/mentorado/${novo.id}`;
    } catch (e) { avisar(explicarErro(e), true); ev.target.disabled = false; }
  });
}

async function paginaPrograma(ctx, el, id) {
  const [{ data: p, error }, { data: temas }, { data: ments }] = await Promise.all([
    sb.from('programas').select('*, empresa:empresas(nome)').eq('id', id).maybeSingle(),
    sb.from('programa_temas').select('*').eq('programa_id', id).order('numero'),
    sb.from('mentorados').select('id, nome, cargo, status, vinculos:mentor_mentorado(ordem, mentor:perfis(id, nome, email, whatsapp, papel, tambem_mentor, termo_aceito_em)), sessoes(situacao)').eq('programa_id', id).order('nome'),
  ]);
  if (error) throw error;
  if (!p) { el.innerHTML = '<div class="vazio">Programa não encontrado.</div>'; return; }
  const [st, cls] = STATUS_PROG[p.status];
  // mentores ligados aos mentorados deste programa, com os nomes dos mentorados de cada um
  const porMentor = new Map();
  (ments || []).forEach((m) => (m.vinculos || []).forEach((v) => {
    if (!v.mentor) return;
    if (!porMentor.has(v.mentor.id)) porMentor.set(v.mentor.id, { ...v.mentor, mentorados: [] });
    porMentor.get(v.mentor.id).mentorados.push(m.nome);
  }));
  const mentores = [...porMentor.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  el.innerHTML = `
    <div class="cab"><div><p class="apagado">${esc(p.empresa.nome)}</p><h1>${esc(p.nome)}</h1>
      <p class="sub">${p.sessoes_por_mentorado} sessões por mentorado · ${FREQ[p.frequencia] || p.frequencia} · ${p.duracao_min} min · ${dataBR(p.inicio)} a ${dataBR(p.fim_previsto)} · <span class="selo ${cls}">${st}</span></p></div>
      <div class="acoes"><select id="status" style="width:auto">${Object.entries(STATUS_PROG).map(([k, [t]]) => `<option value="${k}"${k === p.status ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <a class="btn escuro" href="#/painel/novo-mentorado">+ Novo mentorado</a></div></div>
    <div class="cartao"><h3>Mentorados (${(ments || []).length})</h3>
      <div class="tabela mt"><table><tr><th>Nome</th><th>Cargo</th><th>Mentores</th><th>Sessões feitas</th><th>Situação</th></tr>
      ${(ments || []).map((m) => `<tr class="clicavel" data-ir="#/mentorado/${m.id}"><td><b>${esc(m.nome)}</b></td><td>${esc(m.cargo || '—')}</td>
        <td>${esc((m.vinculos || []).sort((a, b) => a.ordem - b.ordem).map((v) => v.mentor && v.mentor.nome).join(' e '))}</td>
        <td>${(m.sessoes || []).filter((s) => s.situacao === 'realizada').length} de ${(m.sessoes || []).length}</td><td>${esc(m.status)}</td></tr>`).join('')
        || '<tr><td colspan="5" class="apagado">Nenhum mentorado ainda.</td></tr>'}</table></div></div>
    <div class="cartao"><h3>Mentores desta trilha</h3>
      <p class="peq apagado mt">Quando um mentor entra numa trilha nova, avise pelo WhatsApp. Quem ainda não usa a plataforma recebe junto o link para criar a senha.</p>
      ${mentores.length ? `<div class="tabela mt"><table><tr><th>Mentor</th><th>Mentorados nesta trilha</th><th>Plataforma</th><th></th></tr>
        ${mentores.map((x) => `<tr><td><a href="#/pessoa/${x.id}"><b>${esc(x.nome)}</b></a></td><td class="peq">${x.mentorados.length}: ${esc(x.mentorados.join(', '))}</td>
          <td>${x.termo_aceito_em ? '<span class="selo">Já usa</span>' : '<span class="selo alerta">Ainda não entrou</span>'}</td>
          <td><button class="btn peq pri" data-avisar-mentor="${x.id}">Avisar pelo WhatsApp</button></td></tr>`).join('')}</table></div>`
        : '<p class="apagado mt">Nenhum mentor ligado aos mentorados desta trilha ainda.</p>'}</div>
    <div class="cartao"><h3>Plano de temas</h3>
      ${(temas || []).length ? `<div class="tabela mt"><table><tr><th>Sessão</th><th>Tema</th><th>Roteiro e ferramenta</th></tr>
        ${temas.map((t) => `<tr><td>${t.numero}</td><td>${esc(t.tema)}</td><td class="peq">${esc(t.roteiro || '')}</td></tr>`).join('')}</table></div>`
        : '<p class="apagado mt">Sem plano de temas. Os temas podem ficar em cada sessão de cada mentorado.</p>'}</div>`;
  el.addEventListener('click', async (ev) => {
    const tr = ev.target.closest('[data-ir]'); if (tr) { location.hash = tr.dataset.ir; return; }
    const b = ev.target.closest('[data-avisar-mentor]'); if (!b) return;
    const x = porMentor.get(b.dataset.avisarMentor);
    const lista = x.mentorados.length === 1 ? `com 1 mentorado: ${x.mentorados[0]}` : `com ${x.mentorados.length} mentorados: ${x.mentorados.join(', ')}`;
    const contexto = `Você vai acompanhar a trilha "${p.nome}", da ${p.empresa.nome}, ${lista}.`;
    const { conviteWhatsApp, janelaWhatsApp } = await import('./equipe.js');
    if (!x.termo_aceito_em) {
      b.disabled = true;
      await conviteWhatsApp({ email: x.email, nome: x.nome, papel: x.papel, tambem_mentor: x.tambem_mentor, whatsapp: x.whatsapp || '', remetente: ctx.perfil.nome, contexto, tutorial: true });
      b.disabled = false;
      return;
    }
    const quem = `Aqui é ${ctx.perfil.nome.split(' ')[0]}, da Mentorei.`;
    janelaWhatsApp({ titulo: `Aviso de trilha · ${x.nome}`, whatsapp: x.whatsapp || '',
      nota: 'Esta pessoa já usa a plataforma: a mensagem só avisa da trilha nova, sem link de senha.',
      texto: `Olá, ${x.nome.split(' ')[0]}! ${quem} ${contexto}\n\nOs mentorados já estão na sua área da plataforma, em "Meus mentorados":\n${location.origin}/app.html#/meus` });
  });
  el.querySelector('#status').addEventListener('input', async (ev) => {
    const { error: e } = await sb.from('programas').update({ status: ev.target.value }).eq('id', id);
    if (e) avisar(explicarErro(e), true); else avisar('Situação do programa atualizada.');
  });
}
