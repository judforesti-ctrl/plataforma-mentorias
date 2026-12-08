// Acordo de Resultados (script 89): os 3 passos que o RH (ou a Mentorei junto com ele) responde ANTES do treinamento.
//   1. O que medir: o treinamento, os objetivos e o cardápio de indicadores (números em 4 grupos e percepções), com "criar o meu".
//   2. Como medir: para cada número, quantos recortes quiser (participantes, comparação, só acompanhar), o número de hoje e a
//      meta de cada um, se é melhor quando sobe ou cai, quanto vale 1 unidade em reais, atribuição/certeza/tendência opcionais;
//      horas ganhas (semanas e valor da hora); percepções (comportamentos, quem avalia e quando).
//   3. Método e investimento: método (combinado = fica o menor), regras, calendário das medições, investimento e ponto de equilíbrio.
// Tudo fica em roi_acordos.config (salvamento automático); o "número de hoje" vai para roi_medicoes (momento "antes").
import { esc, dataBR, avisar, explicarErro, autoSalvar } from '../base.js';
import * as R from '../roi-regras.js';
import { carregarAcordo, salvarAcordo, lancarNumero, erroHtml, lerNumero, paraCampo, nomeEmpresa } from './roi-dados.js';

const PASSOS = ['O que medir', 'Como medir', 'Método e investimento'];

export async function render(ctx, el, id, passoInicial) {
  let d;
  try { d = await carregarAcordo(id); } catch (e) { el.innerHTML = erroHtml(ctx, e); return; }
  if (!d) { el.innerHTML = '<div class="vazio">Acordo não encontrado. <a href="#/roi">Voltar</a></div>'; return; }
  const A = d.acordo, cfg = d.cfg;
  const valores = new Map();   // recorte → número de "antes"
  for (const m of d.medicoes) if (m.momento === 'antes') valores.set(m.recorte_id, Number(m.valor));
  const temMedicao = (ind) => d.medicoes.some((m) => m.indicador_id === ind.id);
  let passo = Math.min(3, Math.max(1, passoInicial));

  el.innerHTML = `<div class="cab"><div><p class="apagado">${esc(nomeEmpresa(A, d.empresas))}</p><h1>Acordo de Resultados</h1>
      <p class="sub" id="ac-sub"></p></div>
    <div class="acoes"><span class="salvo" id="ac-salvo"></span>${A.status !== 'rascunho' ? `<a class="btn" href="#/roi/${A.id}">Ver o painel do ROI</a>` : ''}</div></div>
    ${A.simulacao ? `<div class="aviso">Esta é uma <b>simulação</b>: só a administração vê.${A.exibir_como ? ` Aparece como "${esc(A.exibir_como)}".` : ''}</div>` : ''}
    <nav class="roi-stepper mt" aria-label="Passos do acordo">${PASSOS.map((p, i) => `<button type="button" data-ir="${i + 1}"><b>${i + 1}</b><span>${p}</span></button>`).join('')}</nav>
    <div id="ac-passo" class="mt"></div>
    <div class="linha mt2" id="ac-nav"></div>`;
  const $ = (s) => el.querySelector(s);
  const salvador = autoSalvar({ indicador: $('#ac-salvo'), salvar: () => salvarAcordo(A.id, { config: cfg, titulo: A.titulo, participantes: A.participantes, inicio: A.inicio, fim: A.fim, fornecedor: A.fornecedor }) });
  const mudou = () => salvador.mudou();
  const sub = () => { $('#ac-sub').textContent = `${A.titulo}${A.participantes ? ` · ${A.participantes} participantes` : ''}${A.inicio ? ` · ${dataBR(A.inicio)}${A.fim ? ` a ${dataBR(A.fim)}` : ''}` : ''}`; };
  sub();
  const indPorId = (iid) => cfg.indicadores.find((i) => i.id === iid);

  function desenhar() {
    el.querySelectorAll('[data-ir]').forEach((b) => { const n = Number(b.dataset.ir); b.classList.toggle('atual', n === passo); b.classList.toggle('feito', n < passo); b.setAttribute('aria-current', n === passo ? 'step' : 'false'); });
    $('#ac-passo').innerHTML = passo === 1 ? passo1() : passo === 2 ? passo2() : passo3();
    $('#ac-nav').innerHTML = `${passo > 1 ? '<button class="btn" type="button" data-voltar>← Voltar</button>' : '<a class="btn" href="#/roi">← Lista de acordos</a>'}
      ${passo < 3 ? `<button class="btn pri" type="button" data-seguir>Continuar: ${PASSOS[passo]} →</button>`
        : `<button class="btn pri" type="button" data-combinar>${A.status === 'rascunho' ? 'Combinar o acordo e abrir o painel' : 'Salvar e ver o painel do ROI'}</button>`}`;
    if (passo === 3) atualizarTotais();
    history.replaceState(null, '', `#/roi/${A.id}/acordo/${passo}`);
  }

  // ---------- passo 1 ----------
  function passo1() {
    const sugeridos = new Set(cfg.objetivos.flatMap((o) => (R.OBJETIVOS.find((x) => x.chave === o) || {}).sugere || []));
    const tem = (k, perc) => cfg.indicadores.some((i) => i.chave === k && (i.tipo === 'percepcao') === perc);
    const sel = (s) => (s ? ' <span class="selo ok">sugerido</span>' : '');
    const proprios = (perc) => cfg.indicadores.filter((i) => !i.chave && (i.tipo === 'percepcao') === perc);
    const ligado = A.turma_id ? `Trilha da Mentorei${d.treinamento.turma ? `: <b>${esc(d.treinamento.turma.nome)}</b>` : ''}` : A.programa_id ? 'Mentoria individual da Mentorei' : null;
    return `<div class="cartao"><h3>O treinamento</h3>
        ${ligado ? `<p class="peq apagado">${ligado}. Presença e avaliações dos encontros entram sozinhas no painel.</p>` : ''}
        <div class="grade g2 mt">
          <div class="campo"><label for="a-tit">Nome</label><input id="a-tit" type="text" data-a="titulo" value="${esc(A.titulo)}"></div>
          ${!A.turma_id && !A.programa_id ? `<div class="campo"><label for="a-forn">Quem dá o treinamento</label><input id="a-forn" type="text" data-a="fornecedor" value="${esc(A.fornecedor || '')}"></div>` : ''}
          <div class="campo"><label for="a-part">Participantes</label><input id="a-part" type="number" min="1" step="1" data-a="participantes" value="${A.participantes ?? ''}"></div>
          <div class="campo"><label for="a-ini">Começo</label><input id="a-ini" type="date" data-a="inicio" value="${A.inicio || ''}"></div>
          <div class="campo"><label for="a-fim">Fim</label><input id="a-fim" type="date" data-a="fim" value="${A.fim || ''}"></div>
        </div>
        ${!A.turma_id && !A.programa_id ? `<details class="mt"${Object.keys(cfg.manual || {}).length ? ' open' : ''}><summary class="peq"><b>Como foi o treinamento (opcional, para os 5 andares do painel)</b></summary>
          <div class="grade g3 mt">
            <div class="campo"><label>Presença média (%)</label>${campoNum('data-man="presenca"', (cfg.manual || {}).presenca, 'Ex.: 90')}</div>
            <div class="campo"><label>Nota de satisfação (0 a 10)</label>${campoNum('data-man="nota"', (cfg.manual || {}).nota, 'Ex.: 9,2')}</div>
            <div class="campo"><label>Vão usar boa parte ou quase tudo (%)</label>${campoNum('data-man="intencao"', (cfg.manual || {}).intencao, 'Ex.: 80')}</div>
          </div></details>` : ''}</div>
      <div class="cartao"><h3>O que a empresa espera deste treinamento?</h3><p class="peq apagado">Marque quantos quiser. Os indicadores que combinam com cada objetivo ganham o selo "sugerido".</p>
        <div class="grade g3 mt" style="gap:8px">${R.OBJETIVOS.map((o) => `<label class="check"><input type="checkbox" data-obj="${o.chave}"${cfg.objetivos.includes(o.chave) ? ' checked' : ''}> ${esc(o.nome)}</label>`).join('')}</div>
        <div class="campo mt"><label for="a-obj">Outro objetivo (opcional)</label><input id="a-obj" type="text" data-cfg="objetivo_outro" value="${esc(cfg.objetivo_outro || '')}"></div></div>
      <div class="cartao"><h3>Números para medir</h3><p class="peq apagado">Números que a empresa já acompanha. No passo 2 você diz de onde vem cada um, o número de hoje e a meta.</p>
        ${Object.entries(R.GRUPOS).map(([g, nomeG]) => `<h4 class="mt">${esc(nomeG)}</h4><div class="grade g2 mt" style="gap:6px">
          ${R.CARDAPIO.filter((c) => c.grupo === g).map((c) => `<label class="check"><input type="checkbox" data-card="${c.chave}"${tem(c.chave, false) ? ' checked' : ''}> <span>${esc(c.nome)}${sel(sugeridos.has(c.chave))}</span></label>`).join('')}
          ${proprios(false).filter((i) => i.grupo === g).map((i) => `<div class="check"><span style="flex:1">✓ <b>${esc(i.nome)}</b> <span class="selo neutro">criado por você</span></span><button class="btn peq perigo" type="button" data-tirar="${i.id}">Tirar</button></div>`).join('')}</div>`).join('')}
        <details class="mt"><summary class="btn peq">+ Criar meu indicador</summary>
          <div class="grade g2 mt" style="background:var(--bg);border-radius:12px;padding:12px">
            <div class="campo"><label for="ni-nome">Nome do indicador</label><input id="ni-nome" type="text" placeholder="Ex.: Visitas a cooperados por mês"></div>
            <div class="campo"><label for="ni-un">Unidade</label><input id="ni-un" type="text" placeholder="Ex.: visitas, %, R$, horas"></div>
            <div class="campo"><label for="ni-sent">É melhor quando</label><select id="ni-sent"><option value="sobe">sobe</option><option value="cai">cai</option></select></div>
            <div class="campo"><label for="ni-grupo">Grupo</label><select id="ni-grupo">${Object.entries(R.GRUPOS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
            <div><button class="btn pri peq" type="button" data-criar-ind>Criar</button></div></div></details></div>
      <div class="cartao"><h3>Percepções (comportamentos que mudam)</h3><p class="peq apagado">Avaliadas de 1 a 5 em comportamentos que dá para observar, pelas pesquisas anônimas. Ficam como ganho intangível: não viram reais.</p>
        <div class="grade g2 mt" style="gap:6px">${R.PERCEPCOES.map((p) => `<label class="check"><input type="checkbox" data-perc="${p.chave}"${tem(p.chave, true) ? ' checked' : ''}> <span>${esc(p.nome)}${sel(sugeridos.has(`p:${p.chave}`))}</span></label>`).join('')}
          ${proprios(true).map((i) => `<div class="check"><span style="flex:1">✓ <b>${esc(i.nome)}</b> <span class="selo neutro">criado por você</span></span><button class="btn peq perigo" type="button" data-tirar="${i.id}">Tirar</button></div>`).join('')}</div>
        <details class="mt"><summary class="btn peq">+ Criar meu critério</summary>
          <div class="grade mt" style="background:var(--bg);border-radius:12px;padding:12px;gap:10px">
            <div class="campo"><label for="np-nome">Nome do critério</label><input id="np-nome" type="text" placeholder="Ex.: Foco no cooperado"></div>
            <div class="campo"><label for="np-comp">Comportamentos que dá para ver (um por linha)</label><textarea id="np-comp" placeholder="Ex.: Liga para o cooperado depois do atendimento"></textarea></div>
            <div><button class="btn pri peq" type="button" data-criar-perc>Criar</button></div></div></details></div>`;
  }

  // ---------- passo 2 ----------
  const campoNum = (attrs, v, ph = '') => `<input type="text" inputmode="decimal" ${attrs} value="${esc(paraCampo(v))}" placeholder="${esc(ph)}">`;
  function cartaoNumero(i) {
    const c = R.CARDAPIO_CHAVE[i.chave] || {};
    const rec = (r) => `<tr data-linha="${r.id}">
      <td><select data-r="${r.id}" data-rf="papel" aria-label="Papel do recorte">${Object.entries(R.PAPEIS_RECORTE).map(([k, v]) => `<option value="${k}"${r.papel === k ? ' selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></td>
      <td><select data-r="${r.id}" data-rf="tipo" aria-label="Tipo do recorte">${Object.entries(R.TIPOS_RECORTE).map(([k, v]) => `<option value="${k}"${r.tipo === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></td>
      <td><input type="text" data-r="${r.id}" data-rf="nome" value="${esc(r.nome || '')}" aria-label="Nome do recorte" placeholder="Ex.: Agência Centro"></td>
      <td>${campoNum(`data-antes="${r.id}" data-ind="${i.id}" aria-label="Número de hoje (antes)"`, valores.get(r.id))}</td>
      <td>${campoNum(`data-r="${r.id}" data-rf="meta" aria-label="Meta"`, r.meta)}</td>
      <td><button class="btn peq perigo" type="button" data-tirar-r="${r.id}" data-ind="${i.id}" aria-label="Tirar este recorte">✕</button></td></tr>`;
    return `<div class="cartao roi-ind" data-cartao="${i.id}">
      <div class="linha"><input type="text" data-i="${i.id}" data-f="nome" value="${esc(i.nome)}" aria-label="Nome do indicador" style="flex:1;font-weight:700;font-size:16px"><span class="selo">${esc(R.GRUPOS[i.grupo] || '')}</span></div>
      <div class="grade g4 mt">
        <div class="campo"><label>É melhor quando</label><select data-i="${i.id}" data-f="sentido"><option value="sobe"${i.sentido === 'sobe' ? ' selected' : ''}>sobe</option><option value="cai"${i.sentido === 'cai' ? ' selected' : ''}>cai</option></select></div>
        <div class="campo"><label>Unidade</label><input type="text" data-i="${i.id}" data-f="unidade" value="${esc(i.unidade || '')}"></div>
        <div class="campo"><label>Casas depois da vírgula</label><select data-i="${i.id}" data-f="casas">${[0, 1, 2].map((x) => `<option value="${x}"${Number(i.casas) === x ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="campo"><label>Vários recortes de participantes</label><select data-i="${i.id}" data-f="juntar"><option value="soma"${i.juntar === 'soma' ? ' selected' : ''}>somar</option><option value="media"${i.juntar === 'media' ? ' selected' : ''}>tirar a média</option></select></div>
      </div>
      <h4 class="mt2">Recortes: onde medir</h4>
      <p class="peq apagado">Marque quantos quiser: empresa toda, cada área ou agência, as equipes dos participantes, um cargo... "Número de hoje" é o número de ANTES do treinamento.</p>
      <div class="tabela mt"><table class="roi-recortes"><tr><th>Entra como</th><th>Tipo</th><th>Nome</th><th>Número de hoje</th><th>Meta</th><th></th></tr>
        ${(i.recortes || []).map(rec).join('')}</table></div>
      <div class="linha mt"><button class="btn peq" type="button" data-novo-r="participantes" data-ind="${i.id}">+ Recorte dos participantes</button>
        <button class="btn peq" type="button" data-novo-r="comparacao" data-ind="${i.id}">+ Grupo de comparação</button>
        <button class="btn peq" type="button" data-novo-r="referencia" data-ind="${i.id}">+ Empresa toda (só acompanhar)</button></div>
      <div class="grade g2 mt2">
        <div class="campo"><label>Valor de cada unidade de melhora, em reais (unidade: ${esc(i.unidade || 'unidade')})</label>${campoNum(`data-i="${i.id}" data-f="valor_unidade"`, i.valor_unidade, 'Ex.: 18.000')}
          <small>${esc(c.valor_ajuda || 'Quanto a empresa ganha (ou deixa de perder) com 1 unidade de melhora.')}</small>
          ${c.calculadora === 'desligamento' ? calculadoraDesligamento(i) : ''}</div>
        <div class="grade" style="gap:10px;align-content:start">
          <label class="check"><input type="checkbox" data-i="${i.id}" data-f="entra_no_roi"${i.entra_no_roi ? ' checked' : ''}> Entra no ROI em reais (sem marcar, fica como ganho intangível)</label>
          <div class="campo"><label>Período comparado</label><input type="text" data-i="${i.id}" data-f="periodo" value="${esc(i.periodo || '')}" placeholder="Ex.: trimestre antes × trimestre depois"></div>
          <div class="campo"><label>Quem lança os números</label><select data-i="${i.id}" data-f="quem_lanca">${[['rh', 'RH'], ['mentorei', 'Mentorei'], ['gestor', 'Gestores das áreas']].map(([k, v]) => `<option value="${k}"${i.quem_lanca === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        </div></div>
      <details class="mt"><summary class="peq"><b>Sem grupo de comparação? Ajude a separar o efeito do treinamento (opcional)</b></summary>
        <div class="grade g3 mt">
          <div class="campo"><label>Quanto da melhora vem do treinamento (%)</label>${campoNum(`data-i="${i.id}" data-f="atribuicao"`, i.atribuicao, 'Ex.: 40')}<small>Vazio = média do que gestores e participantes responderem na pesquisa.</small></div>
          <div class="campo"><label>Certeza dessa resposta (%)</label>${campoNum(`data-i="${i.id}" data-f="certeza"`, i.certeza, 'Ex.: 75')}</div>
          <div class="campo"><label>Sem o treinamento, quanto o número mudaria sozinho</label>${campoNum(`data-i="${i.id}" data-f="tendencia"`, i.tendencia, 'Ex.: +2 ou −1')}<small>Na unidade do indicador, para o método "antes e depois com tendência".</small></div>
        </div></details>
    </div>`;
  }
  function calculadoraDesligamento(i) {
    return `<details class="mt"><summary class="peq"><b>Ajuda para calcular o custo de 1 desligamento</b></summary>
      <div class="grade g2 mt" style="background:var(--bg);border-radius:12px;padding:12px" data-calc="${i.id}">
        <div class="campo"><label>Salário médio (R$)</label><input type="text" inputmode="decimal" data-c="salario" placeholder="Ex.: 4.000"></div>
        <div class="campo"><label>Encargos (%)</label><input type="text" inputmode="decimal" data-c="encargos" value="70"></div>
        <div class="campo"><label>Rescisão (em salários)</label><input type="text" inputmode="decimal" data-c="rescisao" value="1,5"></div>
        <div class="campo"><label>Meses até a pessoa nova render bem</label><input type="text" inputmode="decimal" data-c="meses" value="3"></div>
        <div class="campo"><label>Recrutamento e treinamento (R$)</label><input type="text" inputmode="decimal" data-c="recrut" placeholder="Ex.: 3.000"></div>
        <div class="campo"><label>Resultado</label><p><b data-c-res>—</b></p><button class="btn peq pri" type="button" data-c-usar="${i.id}">Usar este valor</button></div>
        <p class="peq apagado" style="grid-column:1/-1">Conta: salário com encargos × (rescisão + meses até render) + recrutamento e treinamento.</p></div></details>`;
  }
  function cartaoHoras(i) {
    return `<div class="cartao roi-ind" data-cartao="${i.id}"><h3>${esc(i.nome)}</h3>
      <p class="peq apagado">Os participantes respondem na pesquisa quantas horas por semana ganharam usando o que aprenderam. Quem não responder conta zero.
        A conta: média por participante × participantes × semanas × certeza × valor da hora.</p>
      <div class="grade g4 mt">
        <div class="campo"><label>Por quantas semanas contar</label>${campoNum(`data-i="${i.id}" data-f="semanas"`, i.semanas, '20')}<small>No máximo 52 (regra dos 12 meses).</small></div>
        <div class="campo"><label>Valor de 1 hora do participante (R$)</label>${campoNum(`data-i="${i.id}" data-f="valor_unidade"`, i.valor_unidade, 'Ex.: 80')}<small>Salário com encargos ÷ horas do mês.</small></div>
        <div class="campo"><label>Certeza (%) (opcional)</label>${campoNum(`data-i="${i.id}" data-f="certeza"`, i.certeza, 'Vazio = da pesquisa')}</div>
        <label class="check" style="align-self:end"><input type="checkbox" data-i="${i.id}" data-f="entra_no_roi"${i.entra_no_roi !== false ? ' checked' : ''}> Entra no ROI em reais</label>
      </div></div>`;
  }
  function cartaoPercepcao(i) {
    return `<div class="cartao roi-ind" data-cartao="${i.id}">
      <div class="linha"><input type="text" data-i="${i.id}" data-f="nome" value="${esc(i.nome)}" aria-label="Nome do critério" style="flex:1;font-weight:700;font-size:16px"><span class="selo">Percepção</span></div>
      <div class="grade g2 mt">
        <div class="campo"><label>Comportamentos que dá para observar (um por linha)</label><textarea data-i="${i.id}" data-f="comportamentos">${esc((i.comportamentos || []).join('\n'))}</textarea>
          <small>Cada pessoa responde de 1 (nunca) a 5 (sempre) quanto vê esses comportamentos.</small></div>
        <div class="grade" style="gap:12px;align-content:start">
          <div><p class="rotulo">Quem avalia</p><div class="chips mt">${Object.entries(R.PUBLICOS).map(([k, v]) => `<label class="check" style="width:auto;margin-right:10px"><input type="checkbox" data-i="${i.id}" data-lista="avaliadores" value="${k}"${(i.avaliadores || []).includes(k) ? ' checked' : ''}> ${esc(v.nome)}</label>`).join('')}</div></div>
          <div><p class="rotulo">Quando</p><div class="chips mt">${R.MOMENTOS_PESQUISA.map((m) => `<label class="check" style="width:auto;margin-right:10px"><input type="checkbox" data-i="${i.id}" data-lista="quando" value="${m.id}"${(i.quando || []).includes(m.id) ? ' checked' : ''}> ${esc(m.curto)}</label>`).join('')}</div></div>
          <p class="peq apagado">Entra no ROI em reais: <b>não</b>, fica como ganho intangível (mostrado antes e depois).</p>
        </div></div></div>`;
  }
  function passo2() {
    if (!cfg.indicadores.length) return '<div class="vazio">Escolha primeiro o que medir, no passo 1.</div>';
    const nums = cfg.indicadores.filter((i) => i.tipo === 'numero'), horas = cfg.indicadores.filter((i) => i.tipo === 'horas'), perc = cfg.indicadores.filter((i) => i.tipo === 'percepcao');
    return `${nums.length ? `<h2>Números</h2>${nums.map(cartaoNumero).join('')}` : ''}
      ${horas.length ? `<h2 class="mt2">Horas ganhas</h2>${horas.map(cartaoHoras).join('')}` : ''}
      ${perc.length ? `<h2 class="mt2">Percepções</h2>${perc.map(cartaoPercepcao).join('')}` : ''}`;
  }

  // ---------- passo 3 ----------
  function passo3() {
    const inv = cfg.investimento || (cfg.investimento = {});
    return `<div class="cartao"><h3>Método para separar o efeito do treinamento</h3>
        <div class="grade mt" style="gap:8px">${Object.entries(R.METODOS).map(([k, v]) => `<label class="check roi-opcao"><input type="radio" name="metodo" value="${k}"${cfg.metodo === k ? ' checked' : ''}> <span><b>${esc(v.nome)}</b><br><span class="peq apagado">${esc(v.ajuda)}</span></span></label>`).join('')}</div>
        <h4 class="mt2">Regras da conta</h4>
        <div class="grade g2 mt" style="gap:6px">${R.REGRAS.map((r) => `<label class="check"><input type="checkbox" data-regra="${r.chave}"${cfg.regras[r.chave] !== false ? ' checked' : ''}> ${esc(r.nome)}</label>`).join('')}</div></div>
      <div class="cartao"><h3>Calendário das medições</h3><p class="peq apagado">Quando os números serão lançados. As datas saem do começo e do fim do treinamento.</p>
        <div class="grade g4 mt" style="gap:8px">${R.MOMENTOS.map((m) => { const dt = R.dataDoMomento(A, m.id); return `<label class="check"><input type="checkbox" data-mom="${m.id}"${cfg.momentos.includes(m.id) ? ' checked' : ''}${m.id === 'antes' ? ' disabled' : ''}> <span>${esc(m.nome)}${dt ? `<br><span class="peq apagado">${dataBR(dt)}</span>` : ''}</span></label>`; }).join('')}</div></div>
      <div class="cartao"><h3>Investimento</h3>
        <div class="grade g3 mt">
          <div class="campo"><label>Valor do treinamento (R$)</label>${campoNum('data-inv="treinamento"', inv.treinamento, 'Ex.: 72.000')}</div>
          <div class="campo"><label>Horas de treinamento por participante</label>${campoNum('data-inv="horas_por_pessoa"', inv.horas_por_pessoa, 'Ex.: 24')}</div>
          <div class="campo"><label>Valor de 1 hora do participante (R$)</label>${campoNum('data-inv="valor_hora"', inv.valor_hora, 'Ex.: 80')}<small>O tempo fora do trabalho também é custo.</small></div>
          <div class="campo"><label>Estrutura (sala, lanche, deslocamento) (R$)</label>${campoNum('data-inv="estrutura"', inv.estrutura, 'Ex.: 6.000')}</div>
          <div class="campo"><label>Outros custos (R$)</label>${campoNum('data-inv="outros"', inv.outros)}</div>
          <div class="campo"><label>O que são os outros custos</label><input type="text" data-invt="outros_texto" value="${esc(inv.outros_texto || '')}"></div>
        </div>
        <div class="roi-total mt" id="inv-total"></div></div>
      <div class="cartao destaque"><h3>Ponto de equilíbrio</h3><p class="peq" style="opacity:.8">O treinamento se paga com qualquer um destes resultados (sozinho):</p><div id="equil" class="mt"></div></div>`;
  }
  function atualizarTotais() {
    const inv = R.investimentoDe({ ...A, config: cfg });
    const t = $('#inv-total'), e = $('#equil');
    if (t) t.innerHTML = `<div class="grade g4">
      <div class="numero"><b>${R.brl(inv.treinamento)}</b><span>treinamento</span></div>
      <div class="numero"><b>${R.brl(inv.horas)}</b><span>horas dos participantes${inv.horas ? ` (${R.fmt(inv.participantes)} × ${R.fmt(inv.horas_por_pessoa, 1)} h × ${R.brl(inv.valor_hora)})` : ''}</span></div>
      <div class="numero"><b>${R.brl(inv.estrutura + inv.outros)}</b><span>estrutura e outros</span></div>
      <div class="numero"><b>${R.brl(inv.total)}</b><span>investimento total</span></div></div>`;
    if (e) {
      const eq = R.pontoDeEquilibrio({ ...A, config: cfg }, inv.total);
      e.innerHTML = !inv.total ? '<p class="peq">Preencha o investimento para ver.</p>' : !eq.length ? '<p class="peq">Coloque o valor em reais de pelo menos um indicador (passo 2).</p>'
        : `<ul class="roi-equil">${eq.map((x) => `<li><b>${R.fmt(x.unidades, x.unidades % 1 ? 1 : 0)} ${esc(x.indicador.unidade)}</b> ${esc(x.indicador.tipo === 'horas' ? 'ganhas (já com a certeza)' : x.indicador.sentido === 'cai' ? 'a menos' : 'a mais')} em ${esc(x.indicador.nome.toLowerCase())}</li>`).join('')}</ul>`;
    }
  }

  // ---------- eventos ----------
  const numeroOuNulo = (txt) => { const v = lerNumero(txt); return Number.isNaN(v) ? undefined : v; };
  el.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.dataset.a) {
      const k = t.dataset.a;
      A[k] = k === 'participantes' ? (t.value ? Math.max(0, Math.round(Number(t.value))) : null) : (t.value.trim() || null);
      if (k === 'titulo' && !A.titulo) A.titulo = 'Treinamento';
      sub(); mudou(); return;
    }
    if (t.dataset.cfg) { cfg[t.dataset.cfg] = t.value; mudou(); return; }
    if (t.dataset.man) { const v = numeroOuNulo(t.value); if (v === undefined) return; cfg.manual = { ...(cfg.manual || {}) }; if (v === null) delete cfg.manual[t.dataset.man]; else cfg.manual[t.dataset.man] = v; mudou(); return; }
    if (t.dataset.inv) { const v = numeroOuNulo(t.value); if (v === undefined) return; cfg.investimento[t.dataset.inv] = v; atualizarTotais(); mudou(); return; }
    if (t.dataset.invt) { cfg.investimento[t.dataset.invt] = t.value; mudou(); return; }
    if (t.dataset.i && t.dataset.f && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
      const i = indPorId(t.dataset.i); if (!i) return;
      const f = t.dataset.f;
      if (['valor_unidade', 'atribuicao', 'certeza', 'tendencia', 'semanas'].includes(f)) {
        const v = numeroOuNulo(t.value); if (v === undefined) { t.setCustomValidity('Use só números, por exemplo 18.000 ou 12,5'); return; }
        t.setCustomValidity('');
        i[f] = (f === 'atribuicao' || f === 'certeza') && v !== null ? Math.min(100, Math.max(0, v)) : f === 'semanas' && v !== null ? Math.min(52, Math.max(0, v)) : v;
      } else if (f === 'comportamentos') i[f] = t.value.split('\n').map((x) => x.trim()).filter(Boolean);
      else i[f] = t.value;
      mudou(); return;
    }
    if (t.dataset.r && t.dataset.rf && t.tagName !== 'SELECT') {
      const r = cfg.indicadores.flatMap((i) => i.recortes || []).find((x) => x.id === t.dataset.r); if (!r) return;
      if (t.dataset.rf === 'meta') { const v = numeroOuNulo(t.value); if (v === undefined) return; r.meta = v; } else r[t.dataset.rf] = t.value;
      mudou(); return;
    }
    if (t.dataset.c) { calcular(t.closest('[data-calc]')); }
  });
  function calcular(caixa) {
    if (!caixa) return null;
    const v = (k) => lerNumero(caixa.querySelector(`[data-c="${k}"]`).value) || 0;
    const sal = v('salario') * (1 + v('encargos') / 100);
    const res = sal * (v('rescisao') + v('meses')) + v('recrut');
    caixa.querySelector('[data-c-res]').textContent = res ? R.brl(res) : '—';
    return res;
  }
  el.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.dataset.obj) { cfg.objetivos = t.checked ? [...new Set([...cfg.objetivos, t.dataset.obj])] : cfg.objetivos.filter((x) => x !== t.dataset.obj); mudou(); desenhar(); return; }
    if (t.dataset.card) {
      const c = R.CARDAPIO_CHAVE[t.dataset.card];
      if (t.checked) cfg.indicadores.push(R.novoIndicador(c));
      else if (!tirar(cfg.indicadores.find((i) => i.chave === c.chave && i.tipo !== 'percepcao'))) { t.checked = true; return; }
      mudou(); return;
    }
    if (t.dataset.perc) {
      const p = R.PERCEPCAO_CHAVE[t.dataset.perc];
      if (t.checked) cfg.indicadores.push(R.novoIndicador({ ...p, tipo: 'percepcao' }));
      else tirar(cfg.indicadores.find((i) => i.chave === p.chave && i.tipo === 'percepcao'));
      mudou(); return;
    }
    if (t.dataset.i && (t.type === 'checkbox' || t.tagName === 'SELECT')) {
      const i = indPorId(t.dataset.i); if (!i) return;
      if (t.dataset.lista) { const l = new Set(i[t.dataset.lista] || []); if (t.checked) l.add(t.value); else l.delete(t.value); i[t.dataset.lista] = [...l]; }
      else if (t.type === 'checkbox') i[t.dataset.f] = t.checked;
      else i[t.dataset.f] = t.dataset.f === 'casas' ? Number(t.value) : t.value;
      mudou(); return;
    }
    if (t.dataset.r && t.tagName === 'SELECT') {
      const r = cfg.indicadores.flatMap((i) => i.recortes || []).find((x) => x.id === t.dataset.r); if (!r) return;
      r[t.dataset.rf] = t.value;
      if (t.dataset.rf === 'tipo' && (!r.nome || Object.values(R.TIPOS_RECORTE).includes(r.nome))) { r.nome = R.TIPOS_RECORTE[t.value]; const n = el.querySelector(`[data-r="${r.id}"][data-rf="nome"]`); if (n) n.value = r.nome; }
      mudou(); return;
    }
    if (t.dataset.antes) {
      const v = lerNumero(t.value);
      if (Number.isNaN(v)) { avisar('Use só números, por exemplo 1.234 ou 12,5.', true); return; }
      try {
        await lancarNumero(A.id, t.dataset.ind, t.dataset.antes, 'antes', v);
        if (v === null) valores.delete(t.dataset.antes); else valores.set(t.dataset.antes, v);
        d.medicoes = d.medicoes.filter((m) => !(m.recorte_id === t.dataset.antes && m.momento === 'antes'));
        if (v !== null) d.medicoes.push({ indicador_id: t.dataset.ind, recorte_id: t.dataset.antes, momento: 'antes', valor: v });
        t.classList.add('roi-ok'); setTimeout(() => t.classList.remove('roi-ok'), 1200);
      } catch (e) { avisar(explicarErro(e), true); }
      return;
    }
    if (t.name === 'metodo') { cfg.metodo = t.value; mudou(); return; }
    if (t.dataset.regra) { cfg.regras[t.dataset.regra] = t.checked; atualizarTotais(); mudou(); return; }
    if (t.dataset.mom) { const s = new Set(cfg.momentos); if (t.checked) s.add(t.dataset.mom); else s.delete(t.dataset.mom); s.add('antes'); cfg.momentos = R.MOMENTOS.map((m) => m.id).filter((m) => s.has(m)); mudou(); return; }
    if (t.dataset.a === 'inicio' || t.dataset.a === 'fim') { if (passo === 3) desenhar(); }
  });
  function tirar(ind) {
    if (!ind) return true;
    if (temMedicao(ind) && !confirm(`"${ind.nome}" já tem números lançados. Tirar mesmo assim? Os números ficam guardados, mas saem da conta.`)) return false;
    cfg.indicadores = cfg.indicadores.filter((i) => i !== ind);
    return true;
  }
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button, [data-ir]');
    if (!b) return;
    if (b.dataset.ir) { passo = Number(b.dataset.ir); salvador.agora(); desenhar(); window.scrollTo(0, 0); return; }
    if (b.hasAttribute('data-voltar')) { passo -= 1; salvador.agora(); desenhar(); window.scrollTo(0, 0); return; }
    if (b.hasAttribute('data-seguir')) { passo += 1; salvador.agora(); desenhar(); window.scrollTo(0, 0); return; }
    if (b.dataset.tirar) { if (tirar(indPorId(b.dataset.tirar))) { mudou(); desenhar(); } return; }
    if (b.hasAttribute('data-criar-ind')) {
      const nome = $('#ni-nome').value.trim();
      if (!nome) { avisar('Dê um nome ao indicador.', true); return; }
      const un = $('#ni-un').value.trim() || 'unidades';
      cfg.indicadores.push(R.novoIndicador({ nome, unidade: un, sentido: $('#ni-sent').value, grupo: $('#ni-grupo').value, juntar: /%|ponto|nota/i.test(un) ? 'media' : 'soma', casas: /%|ponto|nota/i.test(un) ? 1 : 0 }));
      mudou(); desenhar(); avisar(`"${nome}" incluído. No passo 2 você diz como medir.`); return;
    }
    if (b.hasAttribute('data-criar-perc')) {
      const nome = $('#np-nome').value.trim();
      if (!nome) { avisar('Dê um nome ao critério.', true); return; }
      cfg.indicadores.push(R.novoIndicador({ tipo: 'percepcao', nome, comportamentos: $('#np-comp').value.split('\n').map((x) => x.trim()).filter(Boolean) }));
      mudou(); desenhar(); return;
    }
    if (b.dataset.novoR) {
      const i = indPorId(b.dataset.ind); if (!i) return;
      const tipo = b.dataset.novoR === 'referencia' ? 'empresa' : b.dataset.novoR === 'comparacao' ? 'equipes' : 'unidade';
      const nome = b.dataset.novoR === 'referencia' ? 'Empresa toda' : b.dataset.novoR === 'comparacao' ? 'Grupo de comparação (não fez o treinamento)' : '';
      (i.recortes || (i.recortes = [])).push({ id: R.novoId(), papel: b.dataset.novoR, tipo, nome, meta: null });
      mudou(); desenhar();
      const ultimo = el.querySelector(`[data-cartao="${i.id}"] tr:last-child input[data-rf="nome"]`); if (ultimo) ultimo.focus();
      return;
    }
    if (b.dataset.tirarR) {
      const i = indPorId(b.dataset.ind); if (!i) return;
      if (valores.has(b.dataset.tirarR) && !confirm('Este recorte já tem número lançado. Tirar mesmo assim?')) return;
      i.recortes = i.recortes.filter((r) => r.id !== b.dataset.tirarR);
      mudou(); desenhar(); return;
    }
    if (b.dataset.cUsar) {
      const res = calcular(b.closest('[data-calc]'));
      if (!res) { avisar('Preencha o salário médio.', true); return; }
      const i = indPorId(b.dataset.cUsar); i.valor_unidade = Math.round(res);
      const campo = el.querySelector(`[data-i="${i.id}"][data-f="valor_unidade"]`); if (campo) campo.value = paraCampo(i.valor_unidade);
      mudou(); avisar(`Valor de 1 desligamento: ${R.brl(i.valor_unidade)}.`); return;
    }
    if (b.hasAttribute('data-combinar')) {
      const faltas = [];
      if (!cfg.indicadores.length) faltas.push('escolher pelo menos um indicador (passo 1)');
      for (const i of cfg.indicadores.filter((x) => x.tipo === 'numero')) if (!(i.recortes || []).some((r) => r.papel === 'participantes')) faltas.push(`dizer o recorte dos participantes em "${i.nome}"`);
      if (!R.numero(cfg.investimento.treinamento)) faltas.push('informar o valor do treinamento');
      if (faltas.length && !confirm(`Ainda falta:\n• ${faltas.join('\n• ')}\n\nDá para completar depois. Combinar assim mesmo?`)) return;
      b.disabled = true;
      try {
        await salvador.agora();
        if (A.status === 'rascunho') await salvarAcordo(A.id, { status: 'combinado', combinado_em: new Date().toISOString(), combinado_por: ctx.perfil.id });
        ctx.irPara(`#/roi/${A.id}`);
      } catch (e) { avisar(explicarErro(e), true); b.disabled = false; }
    }
  });

  desenhar();
  return { sair() { salvador.agora(); salvador.parar(); } };
}
