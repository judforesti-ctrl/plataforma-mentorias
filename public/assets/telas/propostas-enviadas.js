// Vendas → "📄 Subir propostas enviadas" (pedido da Cintia, 27/11/2026: "quero importar as propostas enviadas no pipeline, mas o
// Importar proposta vai para criar turma e não deixa não criar"). Para guardar no pipeline os PDFs (ou PowerPoints) das propostas
// que JÁ foram mandadas ao cliente e estão em análise. NÃO cria turma: a turma nasce quando o cliente fechar (Fechou! → Criar
// turma a partir da proposta, que reaproveita a leitura feita aqui, sem ler de novo).
// Vários arquivos de uma vez. Cada um: o navegador lê o texto, guarda o original em propostas/importadas/<importação>/ e a IA
// (/api/proposta com sem_vendas, a mesma leitura do Importar proposta) preenche cliente, contato, o que foi proposto, serviço e
// valor; a pessoa confere (pode ir preenchendo enquanto a IA lê) e clica em Guardar. Para cada uma: cliente (o cadastrado de
// nome igual, ou novo), contato, a oportunidade aberta mais adiantada do cliente (ou uma nova), proposta "enviada" com a data,
// etapa "Proposta enviada" e o retorno marcado na agenda (4 dias úteis depois do envio; se já passou, o próximo dia útil).
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { janela } from './agenda-dados.js';
import { SERVICOS, ETAPAS, ANTES_DA_PROPOSTA, aberta, norm, dinheiro } from './vendas.js';

const TIPO = { pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const somarDias = (dia, n) => { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// retorno: 4 dias depois do envio, pulando sábado e domingo; se essa data já passou, o próximo dia útil
export function diaDoRetorno(enviadaEm, hoje = hojeISO()) {
  let dia = somarDias(enviadaEm || hoje, 4);
  if (dia <= hoje) dia = somarDias(hoje, 1);
  const sem = new Date(`${dia}T12:00:00Z`).getUTCDay();
  if (sem === 6) dia = somarDias(dia, 2); else if (sem === 0) dia = somarDias(dia, 1);
  return dia;
}
// a empresa cadastrada de nome igual; senão a única cujo nome aparece inteiro no nome lido (ou o contrário)
export function acharEmpresa(empresas, nome) {
  const n = norm(nome).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return null;
  const limpo = (e) => norm(e.nome).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const igual = empresas.find((e) => limpo(e) === n);
  if (igual) return igual;
  const contem = empresas.filter((e) => limpo(e).length >= 5 && (n.includes(limpo(e)) || limpo(e).includes(n)));
  return contem.length === 1 ? contem[0] : null;
}
const nomeDoEmail = (e) => e.split('@')[0].split(/[._-]+/).filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ') || e;

export function janelaPropostasEnviadas(ctx, d, { oportunidade = null } = {}, aoTerminar) {
  const fixa = oportunidade;
  const html = `<div class="grade" style="gap:12px">
    <p>Para guardar no pipeline as propostas que <b>já foram mandadas ao cliente</b> e estão em análise. <b>Não cria turma.</b>
      Quando o cliente fechar, é só marcar <b>Fechou!</b> na oportunidade e criar a turma a partir desta mesma proposta.</p>
    ${fixa ? `<p class="peq">Vai para a oportunidade <b>${esc(fixa.titulo)}</b> de <b>${esc((fixa.empresa && fixa.empresa.nome) || '')}</b>.</p>` : ''}
    <label class="btn pri" style="cursor:pointer;justify-self:start">📎 Escolher ${fixa ? 'o arquivo' : 'os arquivos (pode ser vários)'}<input type="file" id="pe-arq" accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"${fixa ? '' : ' multiple'} hidden></label>
    <p class="peq apagado" style="margin-top:-6px">PDF ou PowerPoint (.pptx), até 25 MB cada. A IA lê cada proposta em 1 a 3 minutos e preenche cliente, contato e valor; você pode ir conferindo e preenchendo enquanto isso.</p>
    <datalist id="pe-emps">${d.empresas.map((e) => `<option value="${esc(e.nome)}"></option>`).join('')}</datalist>
    <div id="pe-lista" class="grade" style="gap:12px"></div>
    <div class="linha" id="pe-fim" hidden><button class="btn pri" type="button" id="pe-ok">Guardar no pipeline</button><button class="btn" type="button" data-fechar>Fechar</button><span class="peq apagado" id="pe-conta"></span></div>
    <div id="pe-result"></div></div>`;
  let guardou = false, parar = false;
  const j = janela('Subir propostas enviadas', html, { largura: 860, aoFechar: () => { parar = true; if (guardou && aoTerminar) aoTerminar(); } });
  const lista = j.corpo.querySelector('#pe-lista');
  const linhas = [];

  const campo = (k, rotulo, tipo, valor = '', extra = '') => `<div class="campo"><label>${rotulo}</label><input type="${tipo}" data-c="${k}" value="${esc(valor)}" ${extra}></div>`;
  const atualizarFim = () => {
    const prontas = linhas.filter((l) => !l.salva && l.el.querySelector('[data-incluir]').checked);
    j.corpo.querySelector('#pe-fim').hidden = !linhas.some((l) => !l.salva);
    j.corpo.querySelector('#pe-ok').textContent = prontas.length > 1 ? `Guardar ${prontas.length} propostas no pipeline` : 'Guardar no pipeline';
    j.corpo.querySelector('#pe-conta').textContent = linhas.some((l) => l.lendo) ? 'Pode guardar já: o que a IA ainda não leu fica como você preencheu.' : '';
  };

  j.corpo.querySelector('#pe-arq').addEventListener('change', async (ev) => {
    const arqs = [...ev.target.files]; ev.target.value = '';
    for (const arq of arqs) adicionar(arq);
  });

  function adicionar(arq) {
    const ext = (arq.name.split('.').pop() || '').toLowerCase();
    const l = { arq, ext, tocados: new Set(), lendo: true, salva: false };
    l.el = document.createElement('div');
    l.el.className = 'cartao';
    l.el.style.padding = '12px';
    const empresaFixa = fixa ? (fixa.empresa && fixa.empresa.nome) || '' : '';
    l.el.innerHTML = `<div class="linha" style="gap:8px;align-items:center"><label class="check" style="flex:1"><input type="checkbox" data-incluir checked><span><b>${esc(arq.name)}</b></span></label><span class="peq" data-estado>Lendo o arquivo…</span></div>
      <div class="grade g3 mt" style="gap:10px">
        <div class="campo"><label>Cliente *</label><input type="text" data-c="empresa" list="pe-emps" autocomplete="off" value="${esc(empresaFixa)}"${fixa ? ' disabled' : ''}><small data-emp-info>${fixa ? 'Cliente desta oportunidade.' : ''}</small></div>
        ${campo('titulo', 'O que foi proposto', 'text', fixa ? fixa.titulo : '', 'maxlength="200" placeholder="Ex.: Trilha de líderes · gerentes"')}
        <div class="campo"><label>Serviço</label><select data-c="servico">${Object.entries(SERVICOS).map(([k, n]) => `<option value="${k}"${k === ((fixa && fixa.servico) || 'treinamento') ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        ${campo('valor', 'Valor total (R$)', 'number', fixa && fixa.valor != null ? fixa.valor : '', 'min="0" step="0.01"')}
        ${campo('enviada', 'Enviada ao cliente em *', 'date', hojeISO(), `max="${hojeISO()}"`)}
        ${campo('retorno', 'Retorno (próximo contato)', 'date', diaDoRetorno(hojeISO()))}
        ${campo('cnome', 'Contato: nome', 'text', '', 'maxlength="120"')}
        ${campo('cemail', 'Contato: e-mail', 'email')}
        ${campo('cwhats', 'Contato: WhatsApp', 'tel', '', 'placeholder="(54) 99999-0000"')}
      </div><div class="peq apagado mt" data-obs></div>`;
    lista.appendChild(l.el);
    linhas.push(l);
    const c = (k) => l.el.querySelector(`[data-c="${k}"]`);
    l.el.querySelectorAll('[data-c]').forEach((x) => x.addEventListener('input', () => { l.tocados.add(x.dataset.c); if (x.dataset.c === 'empresa') infoEmpresa(); if (x.dataset.c === 'enviada' && !l.tocados.has('retorno')) c('retorno').value = diaDoRetorno(c('enviada').value); }));
    l.el.querySelector('[data-incluir]').addEventListener('change', atualizarFim);
    const infoEmpresa = () => {
      if (fixa) return;
      const e = acharEmpresa(d.empresas, c('empresa').value);
      const abertas = e ? d.oportunidades.filter((o) => o.empresa_id === e.id && aberta(o)) : [];
      l.el.querySelector('[data-emp-info]').textContent = !c('empresa').value.trim() ? '' : e
        ? `Já cadastrado: ${e.nome}${abertas.length ? ` · entra na oportunidade aberta (${ETAPAS.find(([k]) => k === abertas[0].etapa)[1]})` : ''}` : 'Cliente novo: vai ser cadastrado.';
    };
    const estado = (t) => { l.el.querySelector('[data-estado]').innerHTML = t; };
    const preencher = (k, v) => { if (v == null || v === '' || l.tocados.has(k) || (fixa && ['empresa', 'titulo'].includes(k))) return; c(k).value = v; };
    atualizarFim();
    (async () => {
      try {
        if (!TIPO[ext]) { estado('<span class="selo erro">só PDF ou .pptx</span>'); l.el.querySelector('[data-incluir]').checked = false; l.lendo = false; atualizarFim(); return; }
        if (arq.size > 26214400) { estado('<span class="selo erro">passa de 25 MB</span>'); l.el.querySelector('[data-incluir]').checked = false; l.lendo = false; atualizarFim(); return; }
        const { lerTextoPdf, lerTextoPptx, guardarOriginal } = await import('./importar-proposta.js');
        const texto = ext === 'pptx' ? await lerTextoPptx(arq, (t) => estado(t)) : await lerTextoPdf(arq, (t) => estado(t));
        const { data: imp, error } = await sb.from('importacoes_proposta').insert({ arquivo: arq.name }).select('id').single();
        if (error) throw error;
        l.importacao = imp.id;
        l.caminho = await guardarOriginal(arq, imp.id);
        if (texto.replace(/--- (página|slide) \d+ ---/g, '').trim().length < 200) {
          estado('<span class="selo alerta">sem texto para a IA ler</span>');
          l.el.querySelector('[data-obs]').textContent = 'Parece uma imagem escaneada: preencha os campos à mão. O arquivo fica guardado do mesmo jeito.';
          await sb.from('importacoes_proposta').update({ status: 'erro', erro: 'Arquivo sem texto legível' }).eq('id', imp.id);
          l.importacao = null; l.lendo = false; atualizarFim(); return;
        }
        estado('A IA está lendo… <span class="apagado">(1 a 3 min)</span>');
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch('/api/proposta', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ importacao_id: imp.id, arquivo: arq.name, texto, arquivo_storage: l.caminho, sem_vendas: true }) });
        if (!r.ok && r.status !== 202) throw new Error('Não consegui começar a leitura pela IA.');
        const inicio = Date.now();
        while (!parar && Date.now() - inicio < 5 * 60 * 1000) {
          await new Promise((ok) => setTimeout(ok, 4000));
          if (l.salva) return;
          const { data } = await sb.from('importacoes_proposta').select('status, resultado, erro').eq('id', imp.id).single();
          if (!data || data.status === 'processando') { estado(`A IA está lendo… <span class="apagado">${Math.round((Date.now() - inicio) / 1000)} s</span>`); continue; }
          if (data.status === 'erro') { estado('<span class="selo alerta">a IA não conseguiu ler</span>'); l.el.querySelector('[data-obs]').textContent = `${data.erro || ''} Preencha à mão; o arquivo fica guardado.`; l.importacao = null; break; }
          const res = data.resultado || {}, com = res.comercial || {}, ct = com.contato || {};
          preencher('empresa', res.empresa);
          preencher('titulo', ((res.turmas || [])[0] || {}).nome);
          if (com.servico && !l.tocados.has('servico') && !fixa) c('servico').value = com.servico;
          preencher('valor', typeof com.valor_total === 'number' && com.valor_total > 0 ? com.valor_total : '');
          preencher('cnome', ct.nome); preencher('cemail', ct.email); preencher('cwhats', ct.whatsapp);
          l.validade = com.validade || null; l.condicoes = com.condicoes || null; l.resumoTurmas = (res.turmas || []).map((t) => t.nome).join('; ');
          l.el.querySelector('[data-obs]').textContent = [com.condicoes ? `Condições: ${com.condicoes}` : '', com.validade ? `Vale até ${dataBR(com.validade)}` : ''].filter(Boolean).join(' · ');
          infoEmpresa();
          estado('<span class="selo ok">lida pela IA · confira</span>');
          break;
        }
      } catch (e) { estado('<span class="selo erro">não deu certo</span>'); l.el.querySelector('[data-obs]').textContent = `${explicarErro(e)} Preencha à mão.`; }
      l.lendo = false; atualizarFim();
    })();
  }

  j.corpo.querySelector('#pe-ok').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    const fila = linhas.filter((l) => !l.salva && l.el.querySelector('[data-incluir]').checked);
    if (!fila.length) { avisar('Marque pelo menos uma proposta.', true); return; }
    for (const l of fila) {
      const v = (k) => l.el.querySelector(`[data-c="${k}"]`).value.trim();
      if (!fixa && !v('empresa')) { avisar(`"${l.arq.name}": escreva o cliente.`, true); return; }
      if (!v('enviada')) { avisar(`"${l.arq.name}": escreva quando foi enviada.`, true); return; }
      if (v('cemail') && !EMAIL_OK.test(v('cemail'))) { avisar(`"${l.arq.name}": confira o e-mail do contato.`, true); return; }
    }
    btn.disabled = true;
    const feitas = [];
    for (const l of fila) {
      const v = (k) => l.el.querySelector(`[data-c="${k}"]`).value.trim();
      try {
        l.el.querySelector('[data-estado]').textContent = 'Guardando…';
        feitas.push(await guardar(l, v));
        l.salva = true; guardou = true;
        l.el.querySelector('[data-incluir]').disabled = true;
        l.el.querySelectorAll('[data-c]').forEach((x) => { x.disabled = true; });
        l.el.querySelector('[data-estado]').innerHTML = '<span class="selo ok">✓ guardada no pipeline</span>';
      } catch (e) { l.el.querySelector('[data-estado]').innerHTML = `<span class="selo erro">${esc(explicarErro(e))}</span>`; }
    }
    btn.disabled = false;
    atualizarFim();
    if (feitas.length) {
      j.corpo.querySelector('#pe-result').innerHTML = `<div class="aviso ok"><b>Pronto!</b> ${feitas.length === 1 ? 'A proposta está' : `${feitas.length} propostas estão`} em <b>Proposta enviada</b>, com o retorno marcado na agenda:
        <ul class="peq" style="margin:6px 0 0 18px">${feitas.map((f) => `<li><a href="#/vendas/oportunidade/${f.op}" data-ir>${esc(f.empresa)}</a> · ${esc(f.titulo)}${f.valor ? ` · ${dinheiro(f.valor)}` : ''} · retorno em ${dataBR(`${f.retorno}T12:00:00-03:00`)}</li>`).join('')}</ul>
        <p class="peq mt">Quando o cliente fechar: abra a oportunidade, clique em <b>Fechou!</b> e depois em <b>Criar turma a partir da proposta</b>.</p></div>`;
      j.corpo.querySelectorAll('a[data-ir]').forEach((a) => a.addEventListener('click', () => { guardou = false; j.fechar(); }));
      import('./agenda-dados.js').then(({ limparCache, avisarGoogle }) => { limparCache(); avisarGoogle(); });
    }
  });

  async function guardar(l, v) {
    // 1. cliente
    let emp = fixa ? (fixa.empresa || d.empresas.find((e) => e.id === fixa.empresa_id)) : acharEmpresa(d.empresas, v('empresa'));
    if (!emp) { const r = await sb.from('empresas').insert({ nome: v('empresa') }).select('*').single(); if (r.error) throw r.error; emp = r.data; d.empresas.push(emp); }
    const empId = fixa ? fixa.empresa_id : emp.id;
    // 2. contato (o mesmo e-mail ou nome na empresa não duplica)
    let contato = null;
    const email = v('cemail').toLowerCase(), cnome = v('cnome'), whats = v('cwhats');
    if (email || cnome || whats) {
      const daEmpresa = d.contatos.filter((c) => c.empresa_id === empId && c.ativo !== false);
      contato = daEmpresa.find((c) => (email ? norm(c.email) === email : cnome && norm(c.nome) === norm(cnome))) || null;
      if (!contato) {
        const r = await sb.from('contatos').insert({ empresa_id: empId, nome: cnome || (email ? nomeDoEmail(email) : 'Contato'), email: email || null, whatsapp: whats || null,
          observacoes: cnome ? 'Veio da proposta enviada.' : 'Veio da proposta enviada. Confirmar nome e cargo.' }).select('*').single();
        if (r.error) throw r.error;
        contato = r.data; d.contatos.push(contato);
      }
    }
    // 3. oportunidade: a desta tela, a aberta mais adiantada do cliente, ou uma nova
    const ordem = (o) => ETAPAS.findIndex(([k]) => k === o.etapa);
    let o = fixa || d.oportunidades.filter((x) => x.empresa_id === empId && aberta(x)).sort((a, b) => ordem(b) - ordem(a))[0] || null;
    const valor = v('valor') === '' ? null : Number(v('valor'));
    const titulo = v('titulo') || `Proposta · ${emp.nome}`;
    if (!o) {
      const r = await sb.from('oportunidades').insert({ empresa_id: empId, titulo, servico: v('servico'), valor, etapa: 'proposta', responsavel_id: ctx.perfil.id,
        contato_id: contato ? contato.id : null, importacao_id: l.importacao || null, observacoes: l.condicoes || null }).select('*').single();
      if (r.error) throw r.error;
      o = r.data; d.oportunidades.unshift({ ...o, empresa: emp });
      await sb.from('interacoes').insert({ oportunidade_id: o.id, tipo: 'sistema', texto: 'Oportunidade criada ao subir a proposta enviada.' });
    }
    // 4. a proposta, já enviada, com o arquivo
    const { count } = await sb.from('propostas').select('id', { count: 'exact', head: true }).eq('oportunidade_id', o.id);
    const versao = (count || 0) + 1;
    const rp = await sb.from('propostas').insert({ oportunidade_id: o.id, versao, valor, validade: l.validade, status: 'enviada', enviada_em: v('enviada'), enviada_por: ctx.perfil.id,
      arquivo: l.arq.name.slice(0, 200), arquivo_storage: l.caminho || null, importacao_id: l.importacao || null,
      resumo: [v('titulo'), l.condicoes, l.resumoTurmas && l.resumoTurmas !== v('titulo') ? l.resumoTurmas : ''].filter(Boolean).join('\n') || null }).select('id').single();
    if (rp.error) throw rp.error;
    await sb.from('proposta_envios').insert({ proposta_id: rp.data.id, oportunidade_id: o.id, enviado_em: new Date(`${v('enviada')}T12:00:00-03:00`).toISOString(), canal: 'outro',
      para: contato ? [{ nome: contato.nome, email: contato.email || undefined, contato_id: contato.id }] : [], mensagem: 'Enviada por fora; subida na plataforma depois.', arquivo: l.arq.name });
    // 5. etapa "Proposta enviada", valor e retorno na agenda
    const retorno = v('retorno') || diaDoRetorno(v('enviada'));
    const mud = { proximo_contato_em: new Date(`${retorno}T09:00:00-03:00`).toISOString(), proximo_contato_obs: `Retorno da proposta${versao > 1 ? ` (versão ${versao})` : ''}: saber se aprovaram e tirar dúvidas`,
      proximo_contato_por: o.responsavel_id || ctx.perfil.id };
    if (ANTES_DA_PROPOSTA.includes(o.etapa)) { mud.etapa = 'proposta'; mud.chance = null; }
    if (valor != null) mud.valor = valor;
    if (!o.responsavel_id) mud.responsavel_id = ctx.perfil.id;
    if (contato && !o.contato_id) mud.contato_id = contato.id;
    if (l.importacao) mud.importacao_id = l.importacao;
    const ru = await sb.from('oportunidades').update(mud).eq('id', o.id);
    if (ru.error) throw ru.error;
    await sb.from('interacoes').insert({ oportunidade_id: o.id, contato_id: contato ? contato.id : null, tipo: 'proposta', quando: new Date(`${v('enviada')}T12:00:00-03:00`).toISOString(),
      texto: `Proposta enviada em ${dataBR(`${v('enviada')}T12:00:00-03:00`)} (versão ${versao}, subida na plataforma): ${l.arq.name}${valor != null ? ` · ${dinheiro(valor)}` : ''}` });
    return { op: o.id, empresa: emp.nome, titulo: o.titulo || titulo, valor, retorno };
  }
}
