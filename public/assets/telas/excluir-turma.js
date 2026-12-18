// Excluir uma turma inteira (pedido da Juliana, 2026-12-18: "a Cintia precisa poder excluir uma turma se precisar; ela deve
// registrar o porquê e isso fica no sistema, assim como as sócias"). Só a administração (Cintia e sócias).
// A janela mostra o que a turma tem (rpc resumo_turma_para_excluir) e só libera o botão com o motivo escrito (10+ letras) e a
// caixa de confirmação marcada. O trabalho é feito de uma vez no banco (rpc excluir_turma, script 100): guarda em
// turmas_excluidas o motivo, quem, quando, o resumo e uma cópia de tudo o que sai junto; o plano financeiro fica e, com
// valor em aberto, vai para Financeiro → Conferir. Depois a Google Agenda é sincronizada (os convites das aulas futuras saem).
// "#/turmas/excluidas": a lista do que foi excluído, com o motivo.
import { sb, esc, avisar, explicarErro, dataHoraBR } from '../base.js';
import { janela, limparCache, avisarGoogle } from './agenda-dados.js';

const MINIMO = 10;
const ATALHOS = ['O cliente cancelou o contrato', 'Turma criada em dobro por engano', 'Turma de teste'];
const reais = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const juntar = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs.join(''));
const faltaScript = (e) => /excluir_turma|resumo_turma_para_excluir|turmas_excluidas|PGRST202|PGRST205|42P01|Could not find/i.test(`${e && e.code} ${e && e.message}`);

// Frases do que acontece, a partir do resumo do banco (as mesmas na janela e, no passado, na lista das excluídas).
function oQueAcontece(r, quem) {
  const itens = [];
  if (r.modulos) {
    const partes = [r.realizados && `${r.realizados} já ${r.realizados === 1 ? 'aconteceu' : 'aconteceram'}`,
      r.futuros && `${r.futuros} ainda ${r.futuros === 1 ? 'vai acontecer' : 'vão acontecer'}`, r.sem_data && `${r.sem_data} sem data`].filter(Boolean);
    itens.push(`<b>${pl(r.modulos, 'módulo sai', 'módulos saem')}</b> da plataforma${partes.length ? ` (${juntar(partes)})` : ''}, com data, mentores, slides, fotos e percepções.`);
    if (r.futuros) itens.push('Os convites da Google Agenda das aulas que ainda vão acontecer são cancelados, e o Google avisa os mentores.');
    if ((r.mentores || []).length) itens.push(`${juntar(r.mentores.map((n) => `<b>${esc(n)}</b>`))} ${r.mentores.length > 1 ? 'deixam' : 'deixa'} de ver esta turma.`);
  } else itens.push('A turma não tem módulos.');
  if (r.alunos) {
    const junto = [r.presencas && pl(r.presencas, 'presença registrada', 'presenças registradas'), r.envios && pl(r.envios, 'envio de tarefa', 'envios de tarefas'),
      r.respostas_ferramentas && pl(r.respostas_ferramentas, 'resposta de ferramenta', 'respostas de ferramentas')].filter(Boolean);
    itens.push(`<b>${pl(r.alunos, 'aluno deixa', 'alunos deixam')}</b> de ver esta trilha na área ${r.alunos === 1 ? 'dele' : 'deles'} (a conta continua).${junto.length ? ` Saem junto ${juntar(junto)}.` : ''}`);
  }
  const ficam = [r.avaliacoes && `${pl(r.avaliacoes, 'avaliação já respondida', 'avaliações já respondidas')} (ficam nos relatórios)`,
    r.certificados && pl(r.certificados, 'certificado emitido', 'certificados emitidos'), r.vendas && `a venda em Vendas`].filter(Boolean);
  if (ficam.length) itens.push(`Continuam na plataforma: ${juntar(ficam)}.`);
  if (r.planos) {
    const valores = [Number(r.recebido) && `${reais(r.recebido)} recebido`, Number(r.faturado) && `${reais(r.faturado)} com nota emitida e ainda não pago`,
      Number(r.em_aberto) && `${reais(r.em_aberto)} sem nota ainda`].filter(Boolean);
    const aberto = Number(r.faturado) + Number(r.em_aberto) > 0;
    itens.push(`O plano financeiro <b>continua no Financeiro</b>${valores.length ? ` (${juntar(valores)})` : ''}${aberto
      ? ' e vai para <b>Financeiro → Conferir</b>, para decidir o que fazer com o que ficou em aberto.' : ', com o registro da exclusão.'}${r.despesas ? ` ${pl(r.despesas, 'despesa lançada na turma continua', 'despesas lançadas na turma continuam')} lá.` : ''}`);
  } else if (r.despesas) itens.push(`${pl(r.despesas, 'despesa lançada na turma continua', 'despesas lançadas na turma continuam')} no Financeiro.`);
  if (quem) itens.push(`A plataforma guarda uma cópia de tudo, com o motivo, quem excluiu (<b>${esc(quem)}</b>), a data e a hora, em <b>Turmas → Turmas excluídas</b>. Se foi por engano, a turma pode ser devolvida a partir dessa cópia (peça à Juliana).`);
  return itens;
}

export async function abrirExcluirTurma(ctx, t, { aoExcluir = null } = {}) {
  if (!ctx.ehAdmin) { avisar('Só a administração exclui turmas.', true); return; }
  const empresa = t.empresa ? t.empresa.nome : '';
  const j = janela('Excluir a turma', `
    <p>${empresa ? `<span class="apagado">${esc(empresa)} ·</span> ` : ''}<b>${esc(t.nome)}</b></p>
    <div id="ext-resumo" class="mt"><p class="peq apagado">Conferindo o que a turma tem…</p></div>
    <div class="campo mt"><label for="ext-motivo">Por que esta turma vai ser excluída? *</label>
      <div class="linha" style="gap:6px;margin-bottom:6px">${ATALHOS.map((a) => `<button class="btn peq" type="button" data-atalho="${esc(a)}">${esc(a)}</button>`).join('')}</div>
      <textarea id="ext-motivo" style="min-height:70px" placeholder="Ex.: o cliente cancelou o contrato em 15/12/2026"></textarea>
      <small id="ext-dica">Escreva pelo menos uma frase curta. Fica registrado junto com o seu nome.</small></div>
    <label class="check mt"><input type="checkbox" id="ext-ok"> <span>Confirmo que quero excluir a turma <b>${esc(t.nome)}</b>.</span></label>
    <div class="linha mt" style="justify-content:flex-end;gap:8px">
      <button class="btn" type="button" data-fechar>Voltar sem excluir</button>
      <button class="btn pri" type="button" id="ext-sim" disabled style="background:var(--erro);border-color:var(--erro);color:#fff">Excluir a turma</button>
    </div>`, { largura: 640 });

  const q = (s) => j.corpo.querySelector(s);
  const motivo = q('#ext-motivo'), ok = q('#ext-ok'), sim = q('#ext-sim');
  let pronto = false;
  const conferir = () => {
    const n = motivo.value.trim().length;
    sim.disabled = !(pronto && ok.checked && n >= MINIMO);
    q('#ext-dica').textContent = n && n < MINIMO ? `Escreva um pouco mais (faltam ${MINIMO - n} letras). Fica registrado junto com o seu nome.`
      : 'Escreva pelo menos uma frase curta. Fica registrado junto com o seu nome.';
  };
  motivo.addEventListener('input', conferir);
  ok.addEventListener('change', conferir);
  j.corpo.querySelectorAll('[data-atalho]').forEach((b) => b.addEventListener('click', () => {
    motivo.value = `${b.dataset.atalho}. `;
    motivo.focus(); motivo.setSelectionRange(motivo.value.length, motivo.value.length);
    conferir();
  }));
  motivo.focus();

  const { data: r, error } = await sb.rpc('resumo_turma_para_excluir', { p_turma: t.id });
  if (!q('#ext-resumo')) return;   // a janela foi fechada enquanto lia
  if (error) {
    q('#ext-resumo').innerHTML = `<div class="aviso erro">${faltaScript(error) ? 'Falta rodar o script <b>100-excluir-turma.sql</b> no Supabase. Nada foi mudado.' : esc(explicarErro(error))}</div>`;
    return;
  }
  q('#ext-resumo').innerHTML = `<div class="aviso erro"><b>O que acontece ao excluir:</b>
    <ul style="margin:8px 0 0 18px;padding:0">${oQueAcontece(r || {}, ctx.perfil.nome).map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
  pronto = true; conferir();

  sim.addEventListener('click', async () => {
    const texto = motivo.value.trim();
    if (texto.length < MINIMO || !ok.checked) return;
    sim.disabled = true; sim.textContent = 'Excluindo…';
    const { error: e } = await sb.rpc('excluir_turma', { p_turma: t.id, p_motivo: texto });
    if (e) {
      avisar(faltaScript(e) ? 'Falta rodar o script 100-excluir-turma.sql no Supabase. Nada foi mudado.' : explicarErro(e), true);
      sim.textContent = 'Excluir a turma'; conferir();
      return;
    }
    limparCache(); avisarGoogle();
    avisar('Turma excluída. O motivo ficou registrado em Turmas → Turmas excluídas.');
    j.fechar();
    if (aoExcluir) aoExcluir(); else ctx.irPara('#/turmas');
  });
}

// Quantas turmas já foram excluídas (para o link na lista de turmas). Sem o script 100, 0.
export async function quantasExcluidas() {
  const { count, error } = await sb.from('turmas_excluidas').select('id', { count: 'exact', head: true });
  return error ? 0 : (count || 0);
}

// "#/turmas/excluidas": quem excluiu, quando, por quê e o que a turma tinha.
export async function paginaExcluidas(ctx, el) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="vazio">Só a administração vê as turmas excluídas.</div>'; return; }
  const { data, error } = await sb.from('turmas_excluidas')
    .select('id, nome, empresa_nome, motivo, excluida_em, excluida_por_nome, resumo').order('excluida_em', { ascending: false });
  const cab = `<div class="cab"><div><p class="peq apagado"><a href="#/turmas">← Turmas</a></p><h1>Turmas excluídas</h1>
    <p class="sub">Quem excluiu, quando e por quê. A plataforma guarda uma cópia de tudo o que cada turma tinha.</p></div></div>`;
  if (error) {
    el.innerHTML = `${cab}<div class="aviso erro">${faltaScript(error) ? 'Falta rodar o script <b>100-excluir-turma.sql</b> no Supabase.' : esc(explicarErro(error))}</div>`;
    return;
  }
  const tinha = (r) => {
    const x = r || {};
    return [x.modulos ? `${pl(x.modulos, 'módulo', 'módulos')}${x.realizados ? ` (${x.realizados} já ${x.realizados === 1 ? 'aconteceu' : 'aconteceram'})` : ''}` : 'sem módulos',
      x.alunos && pl(x.alunos, 'aluno', 'alunos'),
      (x.mentores || []).length && `mentores: ${juntar(x.mentores)}`,
      x.planos && `Financeiro: ${[Number(x.recebido) && `${reais(x.recebido)} recebido`, Number(x.faturado) && `${reais(x.faturado)} com nota`,
        Number(x.em_aberto) && `${reais(x.em_aberto)} sem nota`].filter(Boolean).join(', ') || 'plano sem valores'}`].filter(Boolean).map(esc).join(' · ');
  };
  const linhas = data || [];
  el.innerHTML = `${cab}${linhas.length ? `<div class="tabela cartao" style="padding:0"><table>
    <tr><th>Quando</th><th>Turma</th><th>Quem excluiu</th><th>Motivo</th><th>O que a turma tinha</th></tr>
    ${linhas.map((x) => `<tr><td style="white-space:nowrap">${dataHoraBR(x.excluida_em)}</td>
      <td style="min-width:180px">${x.empresa_nome ? `<span class="peq apagado">${esc(x.empresa_nome)}</span><br>` : ''}<b>${esc(x.nome)}</b></td>
      <td>${esc(x.excluida_por_nome || '')}</td>
      <td style="min-width:220px;white-space:pre-wrap">${esc(x.motivo)}</td>
      <td class="peq" style="min-width:200px">${tinha(x.resumo)}</td></tr>`).join('')}</table></div>
    <p class="peq apagado mt">${pl(linhas.length, 'turma excluída', 'turmas excluídas')}. Se alguma foi excluída por engano, ela pode ser devolvida a partir da cópia guardada (peça à Juliana).</p>`
    : '<div class="vazio">Nenhuma turma foi excluída até agora.</div>'}`;
}
