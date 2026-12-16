// Área do mentorado: programa, próxima sessão, tarefas, resumos liberados e os mentores.
// Visual da opção A (28/10/2026, o mesmo da área do aluno; peças em area-aluno.js).
// Envios (script 37): o mentorado manda a tarefa, a ferramenta preenchida ou outro documento aos mentores (entregas.js).
import { sb, esc, avatar, diaMes, avisar, explicarErro } from '../base.js';
import { ONLINE, linkOnline, htmlResultado } from '../ferramentas-online.js';
import { juntarTarefas, prazoBR, atrasada } from '../tarefas.js';
import { carregarEntregas, htmlEntregas, ligarEntregas, abrirEnvio } from '../entregas.js';
import { carregarArquivosMentorado, htmlArquivosParaMim, ligarArquivosParaMim } from '../arquivos-mentorado.js';
import { saudacao, faltam, anel, numero, blocoData, jornada, icone, grade, legendaGrade } from './area-aluno.js';
import { mentoresDaSessao, juntarNomes } from '../agenda-regras.js';

export async function render(ctx, el) {
  const { data: m, error } = await sb.from('mentorados').select(`id, nome, sala_meet,
    programa:programas(nome, empresa:empresas(nome)),
    vinculos:mentor_mentorado(ordem, mentor:perfis(id, nome, foto_url, whatsapp, rede_social, resumo_apresentacao, resumo_aprovado_em, trajetoria)),
    sessoes(id, numero, data_hora, tema, situacao, concluida_em, resumo_mentorado, tarefa, tarefa_prazo, tarefa_feita_em, tarefa_comentario,
      mentor_id, outros_mentores, mentor:perfis!sessoes_mentor_id_fkey(id, nome), avaliacao:avaliacoes_sessao(nota))`)
    .eq('perfil_id', ctx.perfil.id).maybeSingle();
  if (error) throw error;
  // ferramentas recebidas: nome, resumo e PDF vêm do catálogo (a ficha técnica é só da equipe)
  const [{ data: enviadas }, { data: catalogo }] = await Promise.all([
    sb.from('ferramentas_enviadas').select('id, enviado_em, ferramenta_id, sessao_id').order('enviado_em', { ascending: false }),
    sb.rpc('catalogo_ferramentas'),
  ]);
  const porId = Object.fromEntries((catalogo || []).map((f) => [f.id, { id: f.id, nome: f.nome, arquivo: f.arquivo, dados: { resumo: f.resumo } }]));
  const recebidas = (enviadas || []).map((r) => ({ ...r, ferramenta: porId[r.ferramenta_id] || null }));
  const { data: testes } = m ? await sb.from('testes').select('*').eq('mentorado_id', m.id).order('criado_em', { ascending: false }) : { data: [] };
  if (!m) { el.innerHTML = '<div class="vazio">Seu programa ainda não foi ligado ao seu acesso. Fale com a Mentorei.</div>'; return; }

  const sess = (m.sessoes || []).sort((a, b) => a.numero - b.numero);
  const agora = Date.now();
  const proxima = sess.find((s) => !s.concluida_em && s.data_hora && new Date(s.data_hora).getTime() > agora - 2 * 3600 * 1000);
  const feitas = sess.filter((s) => s.situacao === 'realizada').length;
  await juntarTarefas(sess, (q) => q.eq('mentorado_id', m.id));
  // as que faltam fazer primeiro (pelo prazo); as feitas no fim
  const tarefas = sess.filter((s) => s.concluida_em).flatMap((s) => s.tarefas.map((t) => ({ ...t, numero: s.numero })))
    .sort((a, b) => (!!a.feita_em - !!b.feita_em) || String(a.prazo || '9999').localeCompare(String(b.prazo || '9999')) || b.numero - a.numero);
  const resumos = sess.filter((s) => s.concluida_em && s.resumo_mentorado).reverse();
  const mentores = (m.vinculos || []).sort((a, b) => a.ordem - b.ordem).map((v) => v.mentor).filter(Boolean);
  // sessão com mais de um mentor (script 83): "com Cláudia e Isaac"
  const nomesM = new Map(mentores.map((x) => [x.id, x.nome]));
  sess.forEach((s) => { if (s.mentor) nomesM.set(s.mentor.id, s.mentor.nome); });
  const comQuem = (s) => juntarNomes(mentoresDaSessao(s).map((id) => nomesM.get(id)).filter(Boolean));
  // envios aos mentores (sem o script 37 os botões não aparecem)
  const { existe: podeEnviar, lista: entregas } = await carregarEntregas((q) => q.eq('mentorado_id', m.id));
  // arquivos que o mentor mandou (PowerPoint, PDF…; script 66)
  const { lista: arquivosM } = await carregarArquivosMentorado(m.id);
  // relatório da jornada liberado pela equipe (script 67): só o retrato liberado, pela função minha_jornada()
  let jornadas = [];
  try { const { data, error: ej } = await sb.rpc('minha_jornada'); if (!ej && Array.isArray(data)) jornadas = data; } catch (_) { /* sem o script 67 */ }
  const enviosDaTarefa = (t) => entregas.filter((e) => e.tipo === 'tarefa' && (t.id ? e.tarefa_id === t.id : !e.tarefa_id && e.sessao_id === t.sessao_id));
  const enviosDaFerramenta = (fid) => entregas.filter((e) => e.tipo === 'ferramenta' && e.ferramenta_id === fid);
  const seloEnviado = (lista) => (lista.length ? ` · <span class="selo">📎 Enviada em ${diaMes(lista[0].enviado_em)}</span>` : '');
  const paraOMentor = mentores.length > 1 ? 'aos seus mentores' : 'ao seu mentor';

  // números do cartão escuro e da jornada
  const empresa = m.programa && m.programa.empresa && m.programa.empresa.nome;
  const pct = sess.length ? Math.round((feitas / sess.length) * 100) : 0;
  const pendentes = tarefas.filter((t) => !t.feita_em).length;
  const comFerramenta = recebidas.filter((r) => r.ferramenta);
  const ferrFeitas = comFerramenta.filter((r) => (testes || []).some((t) => t.ferramenta_id === r.ferramenta.id) || enviosDaFerramenta(r.ferramenta.id).length).length;
  const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  const ddmm = (iso) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
  const diaLongo = (iso) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: 'long' });
  const sala = m.sala_meet ? (/^https?:\/\//i.test(m.sala_meet) ? m.sala_meet : `https://${m.sala_meet}`) : '';
  const FORA = { cancelada: 'cancelada', falta_avisada: 'falta avisada', falta_sem_aviso: 'falta' };
  // grade "Sua participação" (fase 3): presença em cada sessão e as tarefas que ela deixou
  const agoraMs = Date.now();
  const presDe = (s) => (/^falta/.test(s.situacao || '') ? 'nao' : s.situacao === 'cancelada' ? 'nada' : s.concluida_em || s.situacao === 'realizada' ? 'sim'
    : !s.data_hora || Date.parse(s.data_hora) > agoraMs ? 'futuro' : 'sem');
  const tarDe = (s) => { const ts = s.concluida_em ? (s.tarefas || []) : []; if (!ts.length) return 'nada'; const n = ts.filter((x) => x.feita_em).length; return n === ts.length ? 'sim' : n ? 'parcial' : 'pendente'; };
  const htmlParticipacao = () => {
    if (!sess.length) return '';
    const linhas = [{ rotulo: 'Presença', celulas: sess.map(presDe), sim: 'Presente' }];
    if (sess.some((s) => tarDe(s) !== 'nada')) linhas.push({ rotulo: 'Tarefas', celulas: sess.map(tarDe), sim: 'Feitas' });
    const comPresenca = sess.filter((s) => ['sim', 'nao'].includes(presDe(s)));
    const total = comPresenca.length + tarefas.length;
    const feitos = comPresenca.filter((s) => presDe(s) === 'sim').length + tarefas.filter((x) => x.feita_em).length;
    const usados = [...new Set(linhas.flatMap((l) => l.celulas))].filter((e) => e !== 'nada');
    return `<section class="aa-cartao" aria-labelledby="aa-part"><div><h3 id="aa-part">Sua participação</h3>
        <p class="peq apagado" style="margin-top:4px">${total ? `Você fez <b style="color:var(--texto)">${feitos} de ${total}</b> combinados até agora.${feitos === total ? ' Muito bem!' : ''}` : 'Os combinados do seu programa aparecem aqui depois das primeiras sessões.'}</p></div>
      ${grade(sess.map((s) => ({ rotulo: `S${s.numero}`, titulo: `Sessão ${s.numero}${s.data_hora ? ` · ${ddmm(s.data_hora)}` : ''}` })), linhas, 'Sua participação em cada sessão')}
      ${legendaGrade(['sim', 'parcial', 'pendente', 'nao', 'sem', 'futuro'].filter((e) => usados.includes(e)))}</section>`;
  };
  const estadoDe = (s) => (FORA[s.situacao] ? 'cancelado' : s.concluida_em || s.situacao === 'realizada' ? 'feito' : proxima && s.id === proxima.id ? 'atual' : 'futuro');

  el.classList.add('aa');
  el.innerHTML = `
    ${saudacao(ctx.perfil.nome, esc(proxima ? faltam(proxima.data_hora, 'encontro de mentoria') : ''))}

    <div class="aa-linha">
      <section class="aa-heroi" aria-labelledby="aa-programa">
        <div class="aa-heroi-texto">
          <p class="aa-kicker">${empresa ? `${esc(empresa)} · ` : ''}Seu programa de mentoria</p>
          <h2 id="aa-programa">${esc(m.programa ? m.programa.nome : 'Sua mentoria')}</h2>
          <p class="aa-sub">Você já fez ${feitas} de ${sess.length} sess${sess.length === 1 ? 'ão' : 'ões'}.${proxima ? ` A próxima é ${diaMes(proxima.data_hora)} às ${hora(proxima.data_hora)}${comQuem(proxima) ? ` com ${esc(comQuem(proxima))}` : ''}.` : ''}</p>
          <div class="linha" style="margin-top:6px">
            ${sala ? `<a class="btn pri" href="${esc(sala)}" target="_blank" rel="noopener">Entrar na sala ${icone('seta', 17)}</a>` : ''}
            ${tarefas.length ? `<button class="btn${sala ? '' : ' pri'}" type="button" data-ir="aa-tarefas">Ver suas tarefas</button>` : ''}
          </div>
        </div>
        <div class="aa-heroi-lado">${anel(pct, 'do programa')}</div>
      </section>
      <div class="aa-numeros">
        ${numero({ ic: 'tarefa', cor: 'bege', valor: pendentes, texto: pendentes === 1 ? 'tarefa para fazer' : 'tarefas para fazer' })}
        ${numero({ ic: 'ferramenta', cor: 'azul', valor: comFerramenta.length ? `${ferrFeitas} de ${comFerramenta.length}` : 0, texto: comFerramenta.length ? 'ferramentas feitas' : 'ferramentas recebidas' })}
        ${numero({ ic: 'resumo', cor: 'ok', valor: resumos.length, texto: resumos.length === 1 ? 'resumo de sessão' : 'resumos das sessões' })}
      </div>
    </div>

    ${jornadas.length ? `<section class="aa-cartao aa-relatorio" aria-labelledby="aa-rel">
      <div><p class="aa-kicker">Preparado pela equipe Mentorei</p><h3 id="aa-rel">${esc(jornadas[0].titulo || 'Relatório da sua jornada')}</h3>
        <p class="peq apagado" style="margin-top:4px">Cada sessão, os temas que vocês trabalharam e uma síntese do seu caminho: os pontos altos, o que você já reconhece que melhorou e os desafios que seguem com você.</p></div>
      <div class="linha"><a class="btn pri" href="/relatorio-mentorado.html?id=${jornadas[0].id}" target="_blank" rel="noopener">Abrir o relatório ${icone('seta', 17)}</a>
        <span class="peq apagado">Atualizado em ${diaMes(jornadas[0].liberado_em)}. Lá dá para baixar em PDF.</span></div></section>` : ''}

    <div class="aa-linha">
      <section class="aa-cartao aa-prox" aria-labelledby="aa-prox">
        <h3 id="aa-prox">Próxima sessão</h3>
        ${proxima ? `
          <div class="aa-prox-cab">${blocoData(proxima.data_hora)}
            <div><b>Sessão ${proxima.numero}${proxima.tema ? ` · ${esc(proxima.tema)}` : ''}</b>
              <span class="peq apagado">${esc(diaLongo(proxima.data_hora))} · ${hora(proxima.data_hora)}${comQuem(proxima) ? ` · com ${esc(comQuem(proxima))}` : ''}</span></div></div>
          ${sala ? `<div class="linha"><a class="btn escuro" href="${esc(sala)}" target="_blank" rel="noopener">Entrar na sala do Meet</a></div>` : ''}`
          : '<p class="apagado">Nenhuma sessão marcada por enquanto. Quando a próxima for agendada, ela aparece aqui.</p>'}
      </section>
      <section class="aa-cartao aa-jorn" aria-labelledby="aa-jorn">
        <h3 id="aa-jorn">Sua jornada</h3>
        ${sess.length ? jornada(sess.map((s) => ({
          numero: s.numero, titulo: `Sessão ${s.numero}`, estado: estadoDe(s),
          sub: `${s.data_hora ? ddmm(s.data_hora) : 'a marcar'}${FORA[s.situacao] ? ` · ${FORA[s.situacao]}` : proxima && s.id === proxima.id ? ' · próxima' : ''}`,
        })), 'Sessões do seu programa') : '<p class="apagado">As sessões do seu programa ainda vão ser marcadas.</p>'}
      </section>
    </div>

    ${htmlParticipacao()}

    <div class="aa-linha">
      <section class="aa-cartao" id="aa-tarefas" style="flex:1 1 380px" aria-labelledby="aa-tar"><h3 id="aa-tar">Suas tarefas</h3>
        ${tarefas.length ? `<div class="lista">${tarefas.map((t, i) => `<div class="cartao" style="background:var(--faixa);border:0;box-shadow:none">
          <p style="white-space:pre-wrap"><b>${esc(t.texto)}</b></p>
          <p class="peq apagado">Sessão ${t.numero}${t.prazo ? ` · prazo ${prazoBR(t.prazo)}` : ''}
            ${t.feita_em ? ' · <span class="selo ok">Feita</span>' : (atrasada(t) ? ' · <span class="selo alerta">Atrasada</span>' : '')}${seloEnviado(enviosDaTarefa(t))}</p>
          ${t.feita_em && !podeEnviar ? '' : `<div class="linha mt" style="gap:6px">
            ${podeEnviar ? `<button class="btn peq${t.feita_em ? '' : ' pri'}" data-enviar-tarefa="${i}" title="Mande o que você fez (arquivo, foto ou recado) ${paraOMentor}">${enviosDaTarefa(t).length ? 'Enviar mais' : 'Enviar a tarefa'}</button>` : ''}
            ${t.feita_em ? '' : `<button class="btn peq${podeEnviar ? '' : ' pri'}" data-feita="${t.id || `sessao:${t.sessao_id}`}">Marcar como feita</button>`}</div>`}</div>`).join('')}</div>`
          : '<p class="apagado">Quando o seu mentor passar uma tarefa, ela aparece aqui.</p>'}</section>
      <section class="aa-cartao" style="flex:1 1 300px" aria-labelledby="aa-ment"><h3 id="aa-ment">${mentores.length > 1 ? 'Seus mentores' : 'Seu mentor'}</h3>
        <div class="lista">${mentores.map((x) => {
          const w = (x.whatsapp || '').replace(/\D/g, '');
          const t = x.trajetoria || {};
          return `<div><div class="linha" style="align-items:flex-start">${avatar(x)}<div style="flex:1;min-width:0"><b>${esc(x.nome)}</b>
            ${t.cargo_atual ? `<p class="peq" style="color:var(--verde-esc);font-weight:600">${esc(t.cargo_atual)}</p>` : ''}
            ${x.resumo_aprovado_em && x.resumo_apresentacao ? `<p class="peq mt" style="white-space:pre-wrap">${esc(x.resumo_apresentacao)}</p>` : ''}</div></div>
            <div class="linha mt">${w ? `<a class="btn peq" href="https://wa.me/55${w.replace(/^55/, '')}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>`;
        }).join('') || '<p class="apagado">Ainda não definidos.</p>'}</div></section>
    </div>

    <section class="aa-cartao" aria-labelledby="aa-ferr"><h3 id="aa-ferr">Ferramentas que você recebeu</h3>
      ${comFerramenta.length ? `<div class="lista">${comFerramenta.map((r) => `<div class="item" style="grid-template-columns:1fr auto">
        <div><b>${esc(r.ferramenta.nome)}</b>${enviosDaFerramenta(r.ferramenta.id).length ? ` <span class="selo">Enviada em ${diaMes(enviosDaFerramenta(r.ferramenta.id)[0].enviado_em)}</span>` : ''}
          <p class="peq apagado">${esc((r.ferramenta.dados && r.ferramenta.dados.resumo) || '')}</p></div>
        <div class="linha" style="gap:6px">
          ${ONLINE[r.ferramenta.id] ? linkOnline(r.ferramenta.id, (testes || []).some((t) => t.ferramenta_id === r.ferramenta.id) ? 'Fazer de novo' : 'Fazer agora', 'btn peq pri') : ''}
          ${r.ferramenta.arquivo ? `<button class="btn peq${ONLINE[r.ferramenta.id] ? '' : ' pri'}" data-baixar="${esc(r.ferramenta.arquivo)}">Baixar PDF</button>` : ''}
          ${podeEnviar && !(ONLINE[r.ferramenta.id] && ONLINE[r.ferramenta.id].interna) ? `<button class="btn peq" data-enviar-ferr="${r.id}" title="Depois de preencher, mande o arquivo ou a foto ${paraOMentor}">Enviar preenchida</button>` : ''}</div></div>`).join('')}</div>`
        : '<p class="apagado">Quando o seu mentor enviar uma ferramenta, ela aparece aqui.</p>'}</section>

    ${arquivosM.length ? `<section class="aa-cartao" id="arquivos-recebidos" aria-labelledby="aa-arq"><h3 id="aa-arq">Arquivos que ${mentores.length > 1 ? 'seus mentores mandaram' : 'seu mentor mandou'}</h3>
      ${htmlArquivosParaMim(arquivosM)}</section>` : ''}

    ${(testes || []).length ? `<section class="aa-cartao" aria-labelledby="aa-res"><h3 id="aa-res">Resultados das suas ferramentas</h3><div class="lista">${testes.map(htmlResultado).join('')}</div></section>` : ''}

    ${podeEnviar ? `<section class="aa-cartao" id="envios" aria-labelledby="aa-env"><div class="aa-titulo"><h3 id="aa-env">Documentos enviados ${paraOMentor}</h3>
        <button class="btn peq pri" data-enviar-doc>+ Enviar um documento</button></div>
      <p class="peq apagado">Tarefas, ferramentas preenchidas ou qualquer documento que você queira mostrar. Só ${mentores.length > 1 ? 'seus mentores' : 'seu mentor'} e a equipe da Mentorei veem.</p>
      ${entregas.length ? htmlEntregas(entregas) : '<p class="apagado">Você ainda não enviou nada.</p>'}</section>` : ''}

    <section class="aa-cartao" aria-labelledby="aa-resumos"><h3 id="aa-resumos">Resumo das suas sessões</h3>
      ${resumos.length ? `<div class="lista">${resumos.map((s) => `<div class="item" style="grid-template-columns:80px 1fr">
        <div><b>${diaMes(s.data_hora)}</b><br><span class="peq apagado">Sessão ${s.numero}</span></div>
        <div><p class="peq apagado">${esc(s.tema || '')}${comQuem(s) ? ` · ${esc(comQuem(s))}` : ''}</p><p style="white-space:pre-wrap">${esc(s.resumo_mentorado)}</p>
          <div class="mt" style="display:grid;gap:6px"><span class="peq apagado">Como foi esta sessão para você? De 0 a 10</span>
            <span class="nota-sessao" data-avaliar="${s.id}">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-nota="${n}" class="${s.avaliacao && s.avaliacao.nota === n ? 'on' : ''}" aria-label="Nota ${n} de 10" aria-pressed="${!!(s.avaliacao && s.avaliacao.nota === n)}">${n}</button>`).join('')}</span></div></div></div>`).join('')}</div>`
        : '<p class="apagado">Os resumos aparecem aqui depois de cada sessão concluída.</p>'}
    </section>`;

  const recarregar = () => ctx.irPara('#/minha-area');
  const envios = el.querySelector('#envios');
  if (envios) ligarEntregas(envios, entregas, { aoMudar: recarregar });
  const recebidosArq = el.querySelector('#arquivos-recebidos');
  if (recebidosArq) ligarArquivosParaMim(recebidosArq, arquivosM);

  el.addEventListener('click', async (ev) => {
    const ir = ev.target.closest('[data-ir]');
    if (ir) { const alvo = el.querySelector(`#${ir.dataset.ir}`); if (alvo) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const et = ev.target.closest('[data-enviar-tarefa]');
    if (et) { abrirEnvio(ctx, { mentoradoId: m.id, tipo: 'tarefa', tarefa: tarefas[Number(et.dataset.enviarTarefa)], aoEnviar: recarregar }); return; }
    const ef = ev.target.closest('[data-enviar-ferr]');
    if (ef) {
      const r = recebidas.find((x) => x.id === ef.dataset.enviarFerr);
      if (r) abrirEnvio(ctx, { mentoradoId: m.id, tipo: 'ferramenta', ferramenta: r.ferramenta, sessaoId: r.sessao_id, aoEnviar: recarregar });
      return;
    }
    if (ev.target.closest('[data-enviar-doc]')) { abrirEnvio(ctx, { mentoradoId: m.id, tipo: 'documento', aoEnviar: recarregar }); return; }
    const est = ev.target.closest('[data-nota]');
    if (est) {
      const box = est.closest('[data-avaliar]'); const nota = Number(est.dataset.nota);
      let { error: e } = await sb.from('avaliacoes_sessao').upsert({ sessao_id: box.dataset.avaliar, nota }, { onConflict: 'sessao_id' });
      // banco antes do script 64 (só aceita 1 a 5): guarda a metade, que o script dobra depois
      if (e && /23514|check constraint/i.test(`${e.code} ${e.message}`)) {
        ({ error: e } = await sb.from('avaliacoes_sessao').upsert({ sessao_id: box.dataset.avaliar, nota: Math.max(1, Math.ceil(nota / 2)) }, { onConflict: 'sessao_id' }));
      }
      if (e) { avisar(explicarErro(e), true); return; }
      box.querySelectorAll('[data-nota]').forEach((b) => { const on = Number(b.dataset.nota) === nota; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      avisar('Avaliação registrada.');
      return;
    }
    const dl = ev.target.closest('[data-baixar]');
    if (dl) {
      const aba = window.open('', '_blank');
      const { data, error: e } = await sb.storage.from('arsenal').createSignedUrl(dl.dataset.baixar, 120, { download: dl.dataset.baixar });
      if (e) { if (aba) aba.close(); avisar(explicarErro(e), true); return; }
      if (aba) aba.location = data.signedUrl; else location.href = data.signedUrl;
      return;
    }
    const b = ev.target.closest('[data-feita]'); if (!b) return;
    b.disabled = true;
    const agoraISO = new Date().toISOString();
    const [tipo, sessaoId] = b.dataset.feita.split(':');
    const { error: e } = sessaoId // tarefa única antiga (antes do script 33)
      ? await sb.from('sessoes').update({ tarefa_feita_em: agoraISO }).eq('id', sessaoId)
      : await sb.from('tarefas').update({ feita_em: agoraISO }).eq('id', tipo);
    if (e) { avisar(explicarErro(e), true); b.disabled = false; return; }
    avisar('Tarefa marcada como feita. Seu mentor vai ver.'); ctx.irPara('#/minha-area');
  });
}
