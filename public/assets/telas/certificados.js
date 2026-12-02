// Gestão › Emitir certificados (script 47; especificação e protótipo em docs/certificados). Só a administração.
// Uma pasta por cliente e programa: padrão claro ou escuro, dados do programa (de uma turma cadastrada ou do zero),
// módulos do verso e quem assina (pela Mentorei e, se quiser, pelo cliente), com a prévia ao vivo do certificado.
// A prévia é o próprio modelo (/certificados/modelo/certificado.html, sem mudança) num iframe, recebendo os dados por postMessage.
// Rotas: #/certificados · #/certificados/nova · #/certificados/<pasta>[/emitir|/emitidos|/editar]
import { sb, esc, dataBR, hojeISO, avisar, explicarErro } from '../base.js';
import { faltaScript, api } from './agenda-dados.js';
import { paraPng, linkLogo, logoAnterior } from './proposta.js';
import { bibliotecaQr } from './avaliacao-modulo.js';
import * as R from '../certificados-regras.js';
import { carregarAssinaturas, janelaEnviar, janelaLista, amostrasAssinatura, cartoesSalvas } from './certificados-assinaturas.js';
import { abaEmitir, abaEmitidos } from './certificados-emitir.js';
import { prepararLogo, TRATAMENTO_LOGO } from '../logo-certificado.js';

const FALTA = '<div class="aviso erro">Para usar os certificados, falta rodar o script <b>47-certificados.sql</b> no Supabase (SQL Editor → New query → colar → Run).</div>';
const CODIGO_EXEMPLO = 'MTR-26-XXXX-XXXX';
const PADROES = { clara: ['Claro', 'Fundo bege, textos em azul-petróleo'], escura: ['Escuro', 'Fundo azul-petróleo, textos em branco'] };
const numero = (v) => Number(String(v == null ? '' : v).replace(',', '.')) || 0;
const diaBR = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) : null);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export async function render(ctx, el, params) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="vazio">Só a administração emite certificados.</div>'; return; }
  const [a, b] = params;
  if (a === 'nova') return nova(ctx, el);
  if (a && b === 'editar') return editar(ctx, el, a);
  if (a) return pasta(ctx, el, a, b);
  return lista(ctx, el);
}

const ir = (h) => { location.hash = h; };
const titulo = (h1, sub = '', acoes = '', volta = '') => `<div class="cab"><div>${volta ? `<p class="peq apagado">${volta}</p>` : ''}<h1>${h1}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${acoes ? `<div class="acoes">${acoes}</div>` : ''}</div>`;
const amostra = (v) => `<span class="ct-amostra ${v === 'escura' ? 'escura' : 'clara'}"></span>${v === 'escura' ? 'Escuro' : 'Claro'}`;

// ---------- 1. lista de pastas ----------
async function lista(ctx, el) {
  const { data, error } = await sb.from('cert_pastas')
    .select('id, nome, variacao, tipo, curso, cliente_nome, criado_em, resp1_assinatura_id, mostrar_resp2, resp2_assinatura_id, cert_certificados(status)')
    .order('criado_em', { ascending: false });
  const falta = error && faltaScript(error);
  if (error && !falta) throw error;
  const pastas = data || [];
  el.innerHTML = `${titulo('Emitir certificados', 'Crie uma pasta para cada cliente e programa. Dentro dela, importe a lista de nomes e baixe todos os certificados prontos, já com o QR code de verificação.',
    `<button class="btn" type="button" id="ct-ass"${falta ? ' disabled' : ''}>Assinaturas salvas</button><button class="btn pri" type="button" id="ct-nova"${falta ? ' disabled' : ''}>+ Nova pasta</button>`)}
    ${falta ? FALTA : ''}
    <div class="linha ag-filtros"><input type="search" id="ct-q" placeholder="Buscar por cliente ou programa" style="width:auto;min-width:260px" aria-label="Buscar"></div>
    <div id="ct-tab"></div>`;
  el.querySelector('#ct-nova').addEventListener('click', () => ir('#/certificados/nova'));
  el.querySelector('#ct-ass').addEventListener('click', () => janelaLista(ctx));
  const tab = el.querySelector('#ct-tab');
  const desenhar = () => {
    const q = el.querySelector('#ct-q').value.toLocaleLowerCase('pt-BR').trim();
    const vistas = pastas.filter((p) => !q || `${p.nome} ${p.cliente_nome || ''} ${p.curso}`.toLocaleLowerCase('pt-BR').includes(q));
    if (!pastas.length) { tab.innerHTML = falta ? '' : '<div class="vazio"><b>Nenhuma pasta ainda.</b><br>Comece criando a pasta do primeiro cliente.</div>'; return; }
    if (!vistas.length) { tab.innerHTML = `<div class="vazio">Nada encontrado para "${esc(q)}".</div>`; return; }
    tab.innerHTML = `<div class="tabela cartao" style="padding:0"><table><thead><tr><th>Pasta</th><th>Padrão</th><th>Certificados</th><th>Criada em</th></tr></thead><tbody>
      ${vistas.map((p) => {
        const v = (p.cert_certificados || []).filter((c) => c.status === 'valido').length;
        return `<tr class="ct-clicavel" data-id="${p.id}" tabindex="0"><td><b>${esc(p.nome)}</b><div class="peq apagado">${esc(p.cliente_nome || 'Sem cliente')} · ${esc(p.tipo)}</div></td>
          <td><span class="chip">${amostra(p.variacao)}</span></td>
          <td>${v ? `<span class="chip ct-ok">${plural(v, 'válido', 'válidos')}</span>` : '<span class="chip">Nenhum ainda</span>'}
            ${R.semAssinatura(p) ? '<div class="peq apagado mt" style="margin-top:4px">Sem assinatura</div>' : ''}</td>
          <td>${esc(dataBR(p.criado_em))}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  };
  el.querySelector('#ct-q').addEventListener('input', desenhar);
  tab.addEventListener('click', (ev) => { const tr = ev.target.closest('[data-id]'); if (tr) ir(`#/certificados/${tr.dataset.id}`); });
  tab.addEventListener('keydown', (ev) => { const tr = ev.target.closest('[data-id]'); if (tr && ev.key === 'Enter') ir(`#/certificados/${tr.dataset.id}`); });
  desenhar();
}

// ---------- 2. nova pasta (assistente em 3 passos) ----------
const modelo = () => ({
  nome: '', variacao: 'clara', tipo: 'programa', curso: '', empresa_id: null, turma_id: null, cliente_nome: '', cliente_logo: null,
  inicio: null, fim: null, periodo_texto: '', periodo_manual: false, carga_horas: '', cidade: '', data_emissao: hojeISO(),
  resp1_nome: '', resp1_cargo: '', resp1_assinatura_id: null, mostrar_resp2: false, resp2_nome: '', resp2_cargo: '', resp2_assinatura_id: null,
  modulos: [], origem: { tipo: 'manual' },
});

function passos(n) {
  const nomes = ['Padrão', 'Importar proposta ou trilha', 'Revisar e criar a pasta'];
  return `<div class="ct-passos">${nomes.map((t, i) => `<span class="${i + 1 === n ? 'atual' : i + 1 < n ? 'feito' : ''}"><i>${i + 1 < n ? '✓' : i + 1}</i>${t}</span>`).join('')}</div>`;
}

async function nova(ctx, el) {
  const N = { passo: 1, d: modelo(), aviso: '' };
  const volta = '<a href="#/certificados">← Emitir certificados</a>';
  const desenhar = async () => {
    window.scrollTo(0, 0);
    const topo = `${titulo('Nova pasta de certificados', '', '', volta)}${passos(N.passo)}`;
    if (N.passo === 1) {
      el.innerHTML = `${topo}<p class="apagado" style="margin-bottom:16px">Escolha o padrão do certificado. Os dois têm o mesmo desenho: use cores diferentes para diferenciar trilhas, por exemplo quando a mesma pessoa conclui duas.</p>
        <div class="ct-padroes">${Object.entries(PADROES).map(([v, [nome, sub]]) => `<button type="button" class="ct-padrao${N.d.variacao === v ? ' sel' : ''}" data-v="${v}" aria-pressed="${N.d.variacao === v}">
          <img src="/certificados/img/padrao-${v}.jpg" alt=""><span class="ct-padrao-rot"><b>${nome}</b><small>${sub}</small></span></button>`).join('')}</div>
        <div class="ct-rodape"><span></span><a class="btn" href="#/certificados">Cancelar</a><button class="btn pri" type="button" id="ct-seg">Continuar</button></div>`;
      el.querySelectorAll('.ct-padrao').forEach((b) => b.addEventListener('click', () => {
        N.d.variacao = b.dataset.v;
        el.querySelectorAll('.ct-padrao').forEach((x) => { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      }));
      el.querySelector('#ct-seg').addEventListener('click', () => { N.passo = 2; desenhar(); });
      return;
    }
    if (N.passo === 2) {
      const { data: turmas } = await sb.from('turmas').select('id, nome, inicio, status, empresa:empresas(nome), modulos(id)').order('inicio', { ascending: false, nullsFirst: false });
      el.innerHTML = `${topo}<div class="ct-opcoes">
        <div class="cartao ct-opcao"><h3>Enviar a proposta ou a trilha</h3><p class="peq apagado">Envie o arquivo do programa. A plataforma lê e preenche o nome, o cliente, os módulos e as horas. Você revisa tudo antes de criar a pasta.</p>
          <label class="ct-solta mt" id="ct-arq-solta"><input type="file" id="ct-arq" accept=".pptx,.pdf,.docx" hidden>
            <b>Clique para escolher</b> ou arraste o arquivo aqui<small>PowerPoint (.pptx), PDF ou Word (.docx)</small></label>
          <div id="ct-lendo" class="mt"></div></div>
        <div class="cartao ct-opcao"><h3>Usar uma turma cadastrada</h3><p class="peq apagado">Puxa o nome, o cliente, os módulos, as datas e as horas de uma turma que já existe na plataforma.</p>
          <select id="ct-turma" class="mt" aria-label="Turma"><option value="">Escolha a turma</option>${(turmas || []).map((t) => `<option value="${t.id}">${esc(t.empresa ? `${t.empresa.nome} · ` : '')}${esc(t.nome)} · ${plural((t.modulos || []).length, 'módulo', 'módulos')}</option>`).join('')}</select>
          <button class="btn mt" type="button" id="ct-usar-turma" disabled>Usar esta turma</button></div>
        <div class="cartao ct-opcao"><h3>Preencher do zero</h3><p class="peq apagado">Para um programa que não tem proposta nem turma na plataforma. Você digita as informações.</p>
          <button class="btn mt" type="button" id="ct-zero">Começar em branco</button></div></div>
        <div class="ct-rodape"><span></span><button class="btn" type="button" id="ct-volta">Voltar</button></div>`;
      el.querySelector('#ct-volta').addEventListener('click', () => { N.passo = 1; desenhar(); });
      el.querySelector('#ct-zero').addEventListener('click', () => { N.d.origem = { tipo: 'manual' }; N.aviso = ''; N.passo = 3; desenhar(); });
      // proposta ou trilha em arquivo: a IA lê e preenche; a pessoa revisa tudo no passo 3
      const solta = el.querySelector('#ct-arq-solta'), lendo = el.querySelector('#ct-lendo');
      let ocupado = false;
      const ler = async (arq) => {
        if (!arq || ocupado) return;
        ocupado = true;
        try {
          const r = await lerProposta(arq, (t) => { lendo.innerHTML = `<p class="peq apagado">${esc(t)}</p>`; });
          await daProposta(N.d, r, arq.name);
          const obs = r.observacoes || [];
          N.aviso = `Preenchemos estes campos a partir de <b>${esc(arq.name)}</b>. Confira tudo antes de criar a pasta: o que não estava no arquivo ficou em branco.`
            + (obs.length ? `<ul class="mt" style="margin-left:18px">${obs.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : '');
          N.passo = 3; desenhar();
        } catch (e) { lendo.innerHTML = `<div class="aviso erro">${esc(e.message || explicarErro(e))}</div>`; }
        ocupado = false;
      };
      el.querySelector('#ct-arq').addEventListener('change', (ev) => { const a = ev.target.files && ev.target.files[0]; ev.target.value = ''; ler(a); });
      ['dragenter', 'dragover'].forEach((t) => solta.addEventListener(t, (ev) => { ev.preventDefault(); solta.classList.add('arrastando'); }));
      ['dragleave', 'drop'].forEach((t) => solta.addEventListener(t, (ev) => { ev.preventDefault(); solta.classList.remove('arrastando'); }));
      solta.addEventListener('drop', (ev) => ler(ev.dataTransfer.files && ev.dataTransfer.files[0]));
      const sel = el.querySelector('#ct-turma'), usar = el.querySelector('#ct-usar-turma');
      sel.addEventListener('change', () => { usar.disabled = !sel.value; });
      usar.addEventListener('click', async () => {
        usar.disabled = true; usar.textContent = 'Lendo a turma…';
        try {
          const nome = sel.selectedOptions[0].textContent.replace(/ · \d+ módulos?$/, '');
          await daTurma(N.d, sel.value);
          N.aviso = `Os dados vieram da turma <b>${esc(nome)}</b>. Confira o nome do programa (veio o nome da turma), a cidade e as horas de cada módulo.`;
          N.passo = 3; desenhar();
        } catch (e) { avisar(explicarErro(e), true); usar.disabled = false; usar.textContent = 'Usar esta turma'; }
      });
      return;
    }
    el.innerHTML = `${topo}<div id="ct-ed"></div>`;
    await editor(ctx, el.querySelector('#ct-ed'), N.d, {
      aviso: N.aviso,
      voltar: () => { N.passo = 2; desenhar(); },
      salvar: async (linha) => {
        const { data, error } = await sb.from('cert_pastas').insert(linha).select('id').single();
        if (error) throw error;
        avisar('Pasta criada. Agora importe a lista de nomes.');
        ir(`#/certificados/${data.id}/emitir`);
      },
    });
  };
  desenhar();
}

// ---------- proposta ou trilha em arquivo (etapa 5) ----------
const JSZIP = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm';
const TIPO_ARQUIVO = { pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

// Word (.docx): os parágrafos do documento, na ordem (tabelas entram linha a linha)
async function lerTextoDocx(arq) {
  const JSZip = (await import(JSZIP)).default;
  const zip = await JSZip.loadAsync(await arq.arrayBuffer());
  const xml = await (zip.file('word/document.xml') || { async: async () => '' }).async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  return [...doc.getElementsByTagNameNS(W, 'p')].map((p) => [...p.getElementsByTagNameNS(W, 't')].map((t) => t.textContent).join(''))
    .map((t) => t.trim()).filter(Boolean).join('\n');
}

// arquivo → texto (no navegador) → original guardado na pasta privada → IA em segundo plano → campos
async function lerProposta(arq, aoAvancar) {
  const ext = (String(arq.name).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
  if (!TIPO_ARQUIVO[ext]) throw new Error(ext === 'ppt' || ext === 'doc' ? 'Este é o formato antigo do Office. Abra o arquivo e salve como .pptx ou .docx (ou exporte em PDF) e envie de novo.' : 'Envie o arquivo em PowerPoint (.pptx), PDF ou Word (.docx).');
  if (arq.size > 25 * 1024 * 1024) throw new Error('O arquivo é grande demais (máximo 25 MB). Exporte em PDF e envie de novo.');
  aoAvancar('Lendo o arquivo…');
  const { lerTextoPdf, lerTextoPptx } = await import('./importar-proposta.js');
  const texto = ext === 'pptx' ? await lerTextoPptx(arq, aoAvancar) : ext === 'pdf' ? await lerTextoPdf(arq, aoAvancar) : await lerTextoDocx(arq);
  if (texto.replace(/--- (página|slide) \d+ ---/g, '').trim().length < 80) throw new Error('Não consegui ler texto neste arquivo. Se ele for uma imagem escaneada, exporte de novo como PDF a partir do Canva, do PowerPoint ou do Word.');
  aoAvancar('Guardando o arquivo…');
  const id = crypto.randomUUID();
  const nome = String(arq.name).replace(/[\\/:*?"<>|#%]+/g, '').replace(/\s+/g, ' ').trim().slice(-120) || `proposta.${ext}`;
  const caminho = `propostas/${id}/${nome}`;
  const up = await sb.storage.from('certificados').upload(caminho, arq, { contentType: TIPO_ARQUIVO[ext], upsert: false });
  if (up.error) throw up.error;
  const { data: imp, error } = await sb.from('importacoes_proposta').insert({ arquivo: `Certificados · ${nome}`.slice(0, 250) }).select('id').single();
  if (error) throw error;
  aoAvancar('A IA está lendo a proposta e procurando o programa, o cliente, os módulos e as horas. Leva uns 30 segundos…');
  const r = await api('/api/certificados-extrair', { importacao_id: imp.id, texto, arquivo: nome });
  if (!r.ok && r.mensagem) throw new Error(r.mensagem);
  for (let i = 0; i < 60; i++) {
    await new Promise((ok) => setTimeout(ok, 3000));
    const { data } = await sb.from('importacoes_proposta').select('status, resultado, erro').eq('id', imp.id).single();
    if (data && data.status === 'erro') throw new Error(data.erro || 'A IA não conseguiu ler a proposta. Tente de novo.');
    if (data && data.status === 'pronto' && data.resultado) return { ...data.resultado.campos, arquivo_caminho: caminho };
  }
  throw new Error('A leitura está demorando mais que o normal. Tente de novo em alguns minutos.');
}

// campos da IA → pasta (o que não veio fica como está: vazio)
async function daProposta(d, r, nomeArquivo) {
  const norm = (t) => String(t || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  let empresa = null;
  if (r.cliente) {
    const { data: emps } = await sb.from('empresas').select('id, nome');
    const c = norm(r.cliente);
    empresa = (emps || []).find((e) => norm(e.nome) === c) || (emps || []).find((e) => norm(e.nome).length > 4 && (c.includes(norm(e.nome)) || norm(e.nome).includes(c))) || null;
  }
  Object.assign(d, {
    tipo: r.tipo || d.tipo, curso: r.curso || '', cliente_nome: r.cliente || '', empresa_id: empresa ? empresa.id : null,
    inicio: r.inicio || null, fim: r.fim || null, cidade: r.cidade || '', carga_horas: r.carga_horas || '',
    modulos: (r.modulos || []).map((m) => ({ titulo: m.titulo, descricao: m.descricao || '', horas: m.horas || '' })),
    origem: { tipo: 'arquivo', nome_arquivo: nomeArquivo, arquivo_caminho: r.arquivo_caminho },
  });
  if (d.inicio || d.fim) { d.periodo_texto = R.periodoTexto(d.inicio, d.fim); d.periodo_manual = false; }
  else { d.periodo_texto = r.periodo_texto || ''; d.periodo_manual = !!r.periodo_texto; }
}

// Turma cadastrada → campos da pasta (sem IA): nome, cliente, logo do cliente, módulos com as horas, datas e cidade.
async function daTurma(d, turmaId) {
  const { data: t, error } = await sb.from('turmas').select('*, empresa:empresas(id, nome, cidade, marca), modulos(*)').eq('id', turmaId).single();
  if (error) throw error;
  const mods = (t.modulos || []).slice().sort((a, b) => a.numero - b.numero);
  const horas = (m) => (m.duracao_min ? Math.round((m.duracao_min / 60) * 2) / 2 : '');
  const dias = mods.map((m) => diaBR(m.data_hora)).filter(Boolean).sort();
  const presencial = mods.find((m) => m.formato === 'presencial' && m.local);
  const cidade = String((presencial && presencial.local) || t.local || (t.empresa && t.empresa.cidade) || '').replace(/\s*\(([A-Z]{2})\)\s*$/, '').split(/[,·]/)[0].trim();
  Object.assign(d, {
    tipo: 'trilha', curso: t.nome, turma_id: t.id,
    empresa_id: t.empresa ? t.empresa.id : null, cliente_nome: t.empresa ? t.empresa.nome : '',
    cliente_logo: (t.empresa && t.empresa.marca && t.empresa.marca.logo && t.empresa.marca.logo.caminho) ? t.empresa.marca.logo : (t.empresa ? await logoAnterior(t.empresa.id) : null),
    inicio: dias[0] || t.inicio || null, fim: dias[dias.length - 1] || t.fim_previsto || null,
    cidade,
    modulos: mods.map((m) => ({ titulo: m.titulo, descricao: '', horas: horas(m) })),
    origem: { tipo: 'trilha', turma_id: t.id, nome: t.nome },
  });
  const soma = R.somaHoras(d.modulos);
  if (soma) d.carga_horas = soma;
  d.periodo_texto = R.periodoTexto(d.inicio, d.fim); d.periodo_manual = false;
}

// ---------- 3. editar ----------
async function editar(ctx, el, id) {
  const [{ data: p, error }, emit] = await Promise.all([
    sb.from('cert_pastas').select('*').eq('id', id).maybeSingle(),
    sb.from('cert_certificados').select('id', { count: 'exact', head: true }).eq('pasta_id', id),
  ]);
  if (error) { if (faltaScript(error)) { el.innerHTML = FALTA; return; } throw error; }
  if (!p) { el.innerHTML = '<div class="vazio">Pasta não encontrada.</div>'; return; }
  const n = emit.count || 0;
  el.innerHTML = `${titulo('Editar informações', '', '', `<a href="#/certificados">Emitir certificados</a> › <a href="#/certificados/${p.id}">${esc(p.nome)}</a>`)}<div id="ct-ed"></div>`;
  await editor(ctx, el.querySelector('#ct-ed'), { ...p, modulos: (p.modulos || []).map((m) => ({ ...m })) }, {
    existente: p,
    aviso: n ? `Esta pasta já tem <b>${plural(n, 'certificado emitido', 'certificados emitidos')}</b>. As mudanças valem para as próximas emissões; os já emitidos continuam como foram impressos (e a verificação também) até você gerar de novo.` : '',
    salvar: async (linha) => {
      const { error: e } = await sb.from('cert_pastas').update({ ...linha, atualizado_por: ctx.perfil.id }).eq('id', p.id);
      if (e) throw e;
      avisar('Alterações salvas.');
      ir(`#/certificados/${p.id}`);
    },
  });
}

// ---------- formulário + prévia ao vivo (nova pasta e editar) ----------
async function editor(ctx, el, d, { existente = null, aviso = '', voltar = null, salvar }) {
  const [{ data: empresas }, assinaturas] = await Promise.all([
    sb.from('empresas').select('id, nome, marca').order('nome'),
    carregarAssinaturas([d.resp1_assinatura_id, d.resp2_assinatura_id]).catch(() => []),
  ]);
  let nomeEditado = !!existente;
  let qrExemplo = '';   // QR de exemplo da prévia (chega em seguida)
  const ass = (n) => `<div class="grade g2" style="gap:12px">
      <div class="campo"><label for="ct-r${n}n">${n === 1 ? 'Nome de quem assina pela Mentorei' : 'Nome de quem assina pelo cliente'}</label><input id="ct-r${n}n" data-k="resp${n}_nome" type="text"></div>
      <div class="campo"><label for="ct-r${n}c">Cargo</label><input id="ct-r${n}c" data-k="resp${n}_cargo" type="text" placeholder="${n === 1 ? 'Ex.: Sócia · Mentorei' : 'Ex.: Diretora de Pessoas · Sicoob Exemplo'}"></div></div>
    <div class="ct-ass-bloco mt" data-ass="${n}"></div>`;
  el.innerHTML = `${aviso ? `<div class="aviso" style="margin-bottom:16px">${aviso}</div>` : ''}
    <div class="ct-editor"><form class="cartao ct-form" id="ct-form" novalidate>
      <section><h3>Pasta</h3><div class="campo"><label for="ct-nome">Nome da pasta</label><input id="ct-nome" type="text"><small>Sugerido a partir do cliente, do programa e do ano. Pode mudar.</small></div></section>
      <section><h3>Padrão</h3><div class="ct-seg" id="ct-var">${Object.entries(PADROES).map(([v]) => `<button type="button" data-v="${v}">${amostra(v)}</button>`).join('')}</div></section>
      <section><h3>Programa</h3>
        <div class="ct-tipo-curso"><div class="campo"><label for="ct-tipo">Tipo</label><select id="ct-tipo" data-k="tipo">${R.TIPOS.map((t) => `<option>${t}</option>`).join('')}</select></div>
          <div class="campo"><label for="ct-curso">Nome do programa *</label><textarea id="ct-curso" data-k="curso" rows="2" placeholder="Ex.: Programa de Desenvolvimento de Lideranças"></textarea></div></div>
        <p class="peq apagado mt" id="ct-frase"></p></section>
      <section><h3>Cliente</h3>
        <div class="campo"><label for="ct-emp">Cliente cadastrado (opcional)</label><select id="ct-emp"><option value="">Nenhum (turma aberta ou cliente fora da lista)</option>${(empresas || []).map((e) => `<option value="${e.id}">${esc(e.nome)}</option>`).join('')}</select></div>
        <div class="campo mt"><label for="ct-cli">Nome do cliente no certificado</label><input id="ct-cli" data-k="cliente_nome" type="text" placeholder="Ex.: Sicoob Cooprem"><small>Aparece no verso como "Realizado para". Deixe vazio em turma aberta.</small></div>
        <div class="campo mt"><span class="rotulo">Logo do cliente (opcional)</span><div id="ct-logo"></div><small>PNG com fundo transparente fica melhor. Com logo, ele aparece no lugar do nome.</small></div></section>
      <section><h3>Datas e carga horária</h3>
        <div class="grade g2" style="gap:12px"><div class="campo"><label for="ct-ini">Início</label><input id="ct-ini" data-k="inicio" type="date"></div><div class="campo"><label for="ct-fim">Fim</label><input id="ct-fim" data-k="fim" type="date"></div></div>
        <div class="campo mt"><label for="ct-per">Período (como aparece no certificado) *</label><input id="ct-per" data-k="periodo_texto" type="text"><small id="ct-per-ajuda"></small></div>
        <div class="grade g3 mt" style="gap:12px"><div class="campo"><label for="ct-carga">Carga horária total (horas) *</label><input id="ct-carga" data-k="carga_horas" type="number" min="0" step="0.5" inputmode="decimal"></div>
          <div class="campo"><label for="ct-cid">Cidade *</label><input id="ct-cid" data-k="cidade" type="text"></div>
          <div class="campo"><label for="ct-emi">Data de emissão *</label><input id="ct-emi" data-k="data_emissao" type="date"></div></div></section>
      <section><h3>Módulos do verso</h3><p class="peq apagado" id="ct-mods-ajuda" style="margin-bottom:8px"></p><div class="ct-mods" id="ct-mods"></div>
        <div class="linha mt"><button class="btn peq" type="button" id="ct-add">+ Adicionar módulo</button><span id="ct-soma"></span></div></section>
      <section><h3>Texto livre do verso <span class="peq apagado" style="font-weight:400">(opcional)</span></h3>
        <div class="campo"><label for="ct-vtexto">Escreva aqui o que quiser que apareça no verso</label>
          <textarea id="ct-vtexto" data-k="verso_texto" rows="7" placeholder="Ex.: Programa personalizado com encontros presenciais e mentorias individuais.&#10;&#10;- Diagnóstico da liderança&#10;- Encontros em grupo&#10;- Mentoria individual"></textarea>
          <small>Aparece no verso, abaixo dos módulos marcados. Se nenhum módulo estiver marcado, o texto fica no lugar deles. Dicas: deixe uma linha em branco para começar outro parágrafo; comece a linha com um tracinho (-) para virar item de lista; escreva **assim** para ficar em negrito.</small>
          <p class="peq mt" id="ct-vtexto-aviso"></p></div></section>
      <section><h3>Assinaturas</h3>${ass(1)}
        <label class="check mt"><input type="checkbox" data-k="mostrar_resp2"><span>Incluir a assinatura de alguém do cliente</span></label>
        <div id="ct-ass2" class="mt">${ass(2)}</div>
        <p class="peq apagado mt">Envie uma foto ou o escaneamento da assinatura uma vez só: a plataforma tira o fundo e ajusta a cor para o padrão claro e o escuro. Sem a imagem, o certificado sai com a linha para assinar e a pasta fica marcada como "sem assinatura": dá para gerar assim para conferir e, depois de colocar a assinatura, gerar de novo a versão final com os mesmos códigos.</p></section>
    </form>
    <div class="ct-previa"><div class="linha"><div class="ct-seg" id="ct-face"><button type="button" class="on" data-f="frente">Frente</button><button type="button" data-f="verso">Verso</button></div>
        <input type="text" id="ct-teste" placeholder="Testar com um nome" aria-label="Testar com um nome" style="flex:1;min-width:160px"></div>
      <div class="ct-moldura mt" id="ct-moldura"></div>
      <p class="peq apagado mt">Prévia com o nome de teste e um QR code de exemplo. Cada pessoa recebe o próprio código ao gerar.</p></div></div>
    <div class="ct-rodape"><span class="peq" id="ct-falta"></span>${voltar ? '<button class="btn" type="button" id="ct-volta">Voltar</button>' : `<a class="btn" href="#/certificados/${existente.id}">Cancelar</a>`}
      <button class="btn pri" type="button" id="ct-salvar">${existente ? 'Salvar alterações' : 'Criar pasta'}</button></div>`;

  const f = el.querySelector('#ct-form');
  const $ = (s) => el.querySelector(s);
  $('#ct-nome').value = existente ? existente.nome : R.nomeSugerido(d);
  $('#ct-nome').addEventListener('input', () => { nomeEditado = true; });
  $('#ct-emp').value = d.empresa_id || '';

  f.querySelectorAll('[data-k]').forEach((inp) => {
    const k = inp.dataset.k;
    if (inp.type === 'checkbox') inp.checked = !!d[k]; else inp.value = d[k] == null ? '' : d[k];
    inp.addEventListener(inp.tagName === 'SELECT' || inp.type === 'checkbox' || inp.type === 'date' ? 'change' : 'input', () => {
      d[k] = inp.type === 'checkbox' ? inp.checked : (inp.type === 'date' ? (inp.value || null) : inp.value);
      if (k === 'periodo_texto') d.periodo_manual = !!inp.value.trim() && inp.value !== R.periodoTexto(d.inicio, d.fim);
      if ((k === 'inicio' || k === 'fim') && !d.periodo_manual) { d.periodo_texto = R.periodoTexto(d.inicio, d.fim); $('#ct-per').value = d.periodo_texto; }
      if (!nomeEditado && ['cliente_nome', 'curso', 'inicio', 'fim'].includes(k)) $('#ct-nome').value = R.nomeSugerido(d);
      atualizar();
    });
  });
  $('#ct-per-ajuda').addEventListener('click', (ev) => {
    if (!ev.target.closest('[data-auto]')) return;
    d.periodo_manual = false; d.periodo_texto = R.periodoTexto(d.inicio, d.fim); $('#ct-per').value = d.periodo_texto; atualizar();
  });

  const variacao = () => el.querySelectorAll('#ct-var button').forEach((b) => b.classList.toggle('on', b.dataset.v === d.variacao));
  el.querySelectorAll('#ct-var button').forEach((b) => b.addEventListener('click', () => { d.variacao = b.dataset.v; variacao(); desenharAss(); atualizar(); }));
  variacao();

  // Logo do cliente: o fundo sai e cada padrão usa a versão que aparece bem (cores do logo ou uma cor só, que dá para trocar).
  // Cliente cadastrado: preenche o nome e oferece o logo que a plataforma já tem (área do aluno ou proposta anterior).
  const logoBox = $('#ct-logo');
  let logoDoCliente = null;
  const desenharLogo = (msg = '') => {
    const l = d.cliente_logo && d.cliente_logo.caminho ? d.cliente_logo : null;
    const amostra = (v) => `<div><span class="peq apagado">No padrão ${v === 'clara' ? 'claro' : 'escuro'}</span>
      <div class="ct-logo-amostra ${v}"><img src="${esc(linkLogo({ caminho: R.caminhoLogo(l, v) }))}" alt="Logo no padrão ${v === 'clara' ? 'claro' : 'escuro'}"></div>
      ${l.versoes ? `<div class="ct-seg mt" data-logo-v="${v}" style="margin-top:6px">${[['cores', 'Cores do logo'], ['uma_cor', 'Uma cor só']].map(([m, t]) => `<button type="button" data-m="${m}" class="${(l[v] || 'cores') === m ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}</div>`;
    logoBox.innerHTML = `${l ? `<div class="ct-logo-grade">${amostra('clara')}${amostra('escura')}</div>
        ${l.versoes ? `<p class="peq apagado mt">${l.fundo_removido ? 'Tiramos o fundo do logo. ' : ''}"Uma cor só" usa a cor do certificado, para o logo não sumir no fundo.</p>` : ''}` : ''}
      <div class="ct-logo mt">${l ? '' : '<span class="peq apagado">Sem logo</span>'}
        <label class="btn peq" style="cursor:pointer">${l ? 'Trocar logo' : 'Enviar logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>
        ${l ? '<button class="btn peq" type="button" data-tirar>Remover</button>' : ''}${!l && logoDoCliente ? '<button class="btn peq" type="button" data-cliente>Usar o logo já cadastrado do cliente</button>' : ''}
        ${msg ? `<span class="peq apagado">${esc(msg)}</span>` : ''}</div>`;
  };
  // tira o fundo, confere o contraste e guarda as três versões (cores, uma cor no claro, uma cor no escuro)
  const tratarLogo = async (blob, original = null) => {
    desenharLogo('Preparando o logo: tirando o fundo e conferindo o contraste…');
    try {
      const r = await prepararLogo(blob);
      const base = `logos/${d.empresa_id || 'certificados'}/${Date.now()}`;
      const subir = async (sufixo, b) => {
        const { error } = await sb.storage.from('fotos').upload(`${base}-${sufixo}.png`, b, { contentType: 'image/png', upsert: false });
        if (error) throw error;
        return `${base}-${sufixo}.png`;
      };
      const [cores, clara, escura] = await Promise.all([subir('cores', r.cores.blob), subir('claro-uma-cor', r.clara_uma_cor.blob), subir('escuro-uma-cor', r.escura_uma_cor.blob)]);
      d.cliente_logo = { caminho: cores, original, trat: TRATAMENTO_LOGO, largura: r.largura, altura: r.altura, fundo_removido: r.fundoRemovido,
        versoes: { cores, clara_uma_cor: clara, escura_uma_cor: escura }, clara: r.sugestao.clara, escura: r.sugestao.escura };
      desenharLogo(); atualizar();
      return true;
    } catch (e) { avisar(e.message || explicarErro(e), true); desenharLogo(); return false; }
  };
  const doEndereco = async (l) => { const r = await fetch(linkLogo(l)); if (!r.ok) throw new Error('Não consegui abrir o logo guardado. Envie o arquivo do logo de novo.'); return r.blob(); };
  const buscarLogo = async () => {
    const e = (empresas || []).find((x) => x.id === d.empresa_id);
    logoDoCliente = e && e.marca && e.marca.logo && e.marca.logo.caminho ? e.marca.logo : (e ? await logoAnterior(e.id) : null);
    desenharLogo();
  };
  logoBox.addEventListener('change', async (ev) => {
    const arq = ev.target.files && ev.target.files[0]; if (!arq) return;
    ev.target.value = '';
    if (arq.size > 8 * 1024 * 1024) { avisar('A imagem é grande demais (máximo 8 MB).', true); return; }
    // guarda também o arquivo como veio (para tratar de novo se a regra melhorar); a pasta "fotos" aceita até 2 MB
    let original = null;
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[arq.type];
    if (ext && arq.size <= 2 * 1024 * 1024) {
      const c = `logos/${d.empresa_id || 'certificados'}/${Date.now()}-original.${ext}`;
      const { error } = await sb.storage.from('fotos').upload(c, arq, { contentType: arq.type, upsert: false });
      if (!error) original = c;
    }
    await tratarLogo(arq, original);
  });
  logoBox.addEventListener('click', async (ev) => {
    if (ev.target.closest('[data-tirar]')) { d.cliente_logo = null; desenharLogo(); atualizar(); return; }
    if (ev.target.closest('[data-cliente]')) { try { await tratarLogo(await doEndereco(logoDoCliente), logoDoCliente.caminho); } catch (e) { avisar(e.message, true); } return; }
    const m = ev.target.closest('[data-logo-v] [data-m]');
    if (m && d.cliente_logo) { d.cliente_logo = { ...d.cliente_logo, [m.closest('[data-logo-v]').dataset.logoV]: m.dataset.m }; desenharLogo(); atualizar(); }
  });
  $('#ct-emp').addEventListener('change', () => {
    const antes = (empresas || []).find((x) => x.id === d.empresa_id);
    const e = (empresas || []).find((x) => x.id === $('#ct-emp').value);
    d.empresa_id = e ? e.id : null;
    if (e && (!String(d.cliente_nome || '').trim() || (antes && d.cliente_nome === antes.nome))) { d.cliente_nome = e.nome; $('#ct-cli').value = e.nome; }
    if (!nomeEditado) $('#ct-nome').value = R.nomeSugerido(d);
    buscarLogo(); atualizar();
  });
  desenharLogo(); buscarLogo();
  // logo guardado sem tratamento ou com uma regra mais antiga (pastas antigas, ou vindo da turma): trata agora; vale ao salvar.
  // Parte do arquivo original, quando guardado.
  const tratarAntigo = () => {
    const l = d.cliente_logo;
    if (!l || !l.caminho || (l.versoes && (l.trat || 1) >= TRATAMENTO_LOGO)) return;
    const fonte = l.original || l.caminho;
    doEndereco({ caminho: fonte }).then((b) => tratarLogo(b, fonte)).then((ok) => { if (ok && existente) avisar('Ajustamos o logo do cliente desta pasta. Clique em "Salvar alterações" para usar.'); })
      .catch((e) => avisar(e.message, true));
  };

  // módulos: título, descrição curta, horas; subir, descer e remover
  const mods = $('#ct-mods');
  const desenharMods = () => {
    let n = 0;
    const num = d.modulos.map((m) => (m.mostrar !== false ? String(++n).padStart(2, '0') : '–'));
    const varios = d.modulos.length > 1, todos = d.modulos.every((m) => m.mostrar !== false), nenhum = d.modulos.every((m) => m.mostrar === false);
    $('#ct-mods-ajuda').innerHTML = !d.modulos.length ? ''
      : `Marque a caixinha dos módulos que vão aparecer no verso.${varios ? ` <span class="linha" style="display:inline-flex;gap:6px;margin-left:4px"><button class="btn peq" type="button" data-todos="1"${todos ? ' disabled' : ''}>Marcar todos</button><button class="btn peq" type="button" data-todos="0"${nenhum ? ' disabled' : ''}>Desmarcar todos</button></span>` : ''}`;
    mods.innerHTML = d.modulos.length ? d.modulos.map((m, i) => `<div class="ct-mod${m.mostrar === false ? ' fora' : ''}" data-i="${i}"><label class="ct-mod-n" title="Aparece no verso"><input type="checkbox" data-mostrar${m.mostrar !== false ? ' checked' : ''} aria-label="Mostrar o módulo ${i + 1} no verso"><span>${num[i]}</span></label>
        <div class="ct-mod-txt"><input type="text" data-m="titulo" value="${esc(m.titulo)}" placeholder="Título do módulo" aria-label="Título do módulo ${i + 1}">
          <input type="text" data-m="descricao" value="${esc(m.descricao || '')}" placeholder="Descrição curta (opcional)" aria-label="Descrição do módulo ${i + 1}"></div>
        <input type="number" min="0" step="0.5" inputmode="decimal" data-m="horas" value="${esc(m.horas == null ? '' : m.horas)}" placeholder="Horas" aria-label="Horas do módulo ${i + 1}">
        <div class="ct-mod-acoes"><button type="button" data-a="cima" title="Subir" aria-label="Subir"${i ? '' : ' disabled'}>↑</button><button type="button" data-a="baixo" title="Descer" aria-label="Descer"${i < d.modulos.length - 1 ? '' : ' disabled'}>↓</button><button type="button" data-a="tirar" title="Remover" aria-label="Remover">✕</button></div></div>`).join('')
      : '<p class="peq apagado">Nenhum módulo. Sem módulos, o verso mostra a carga horária e o texto livre (se houver).</p>';
  };
  // mostra o verso na prévia quando se mexe no que só aparece nele
  const verVerso = () => { el.querySelectorAll('#ct-face button').forEach((x) => x.classList.toggle('on', x.dataset.f === 'verso')); previa.face('verso'); };
  $('#ct-mods-ajuda').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-todos]'); if (!b) return;
    d.modulos.forEach((m) => { m.mostrar = b.dataset.todos === '1'; }); desenharMods(); atualizar(); verVerso();
  });
  mods.addEventListener('change', (ev) => {
    const c = ev.target.closest('[data-mostrar]'); if (!c) return;
    d.modulos[+c.closest('[data-i]').dataset.i].mostrar = c.checked; desenharMods(); atualizar(); verVerso();
  });
  $('#ct-vtexto').addEventListener('focus', () => verVerso());
  mods.addEventListener('input', (ev) => {
    const inp = ev.target.closest('[data-m]'); if (!inp) return;
    d.modulos[+inp.closest('[data-i]').dataset.i][inp.dataset.m] = inp.value; atualizar();
  });
  mods.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const i = +b.closest('[data-i]').dataset.i, j = b.dataset.a === 'cima' ? i - 1 : i + 1;
    if (b.dataset.a === 'tirar') d.modulos.splice(i, 1);
    else if (j >= 0 && j < d.modulos.length) [d.modulos[i], d.modulos[j]] = [d.modulos[j], d.modulos[i]];
    desenharMods(); atualizar();
  });
  $('#ct-add').addEventListener('click', () => {
    d.modulos.push({ titulo: '', descricao: '', horas: '', mostrar: true }); desenharMods(); atualizar();
    const ins = mods.querySelectorAll('[data-m=titulo]'); if (ins.length) ins[ins.length - 1].focus();
  });
  desenharMods();

  // assinaturas: as salvas aparecem como cartões com "Usar esta" (preenche nome e cargo); enviar uma nova ou tirar
  const imgAss = (id) => { const a = assinaturas.find((x) => x.id === id); return a && a.url ? a.url[d.variacao === 'escura' ? 'escura' : 'clara'] : ''; };
  const desenharAss = () => [1, 2].forEach((n) => {
    const box = el.querySelector(`[data-ass="${n}"]`), a = assinaturas.find((x) => x.id === d[`resp${n}_assinatura_id`]);
    const salvas = assinaturas.filter((x) => !x.excluido_em);
    box.innerHTML = `<p class="peq"><b>${a ? 'Assinatura nesta pasta' : 'Esta pasta ainda está sem a imagem da assinatura'}</b></p><div class="mt">${amostrasAssinatura(a)}</div>
      ${a && a.excluido_em ? '<p class="peq apagado mt">Esta assinatura não está na lista de assinaturas salvas, mas esta pasta continua com ela.</p>' : ''}
      ${salvas.length ? `<p class="peq mt"><b>Assinaturas salvas:</b> clique em "Usar esta" para colocar nesta pasta.</p>
        <div class="mt">${cartoesSalvas(salvas, { variacao: d.variacao, emUso: a && a.id, lado: n === 1 ? 'mentorei' : 'cliente' })}</div>`
        : '<p class="peq apagado mt">Nenhuma assinatura salva ainda. Envie uma e ela fica guardada para as próximas pastas.</p>'}
      <div class="linha mt" style="gap:8px"><button class="btn peq" type="button" data-ass-nova="${n}">Enviar uma assinatura nova</button>${a ? `<button class="btn peq perigo" type="button" data-ass-tirar="${n}">Tirar assinatura</button>` : ''}</div>`;
  });
  const aplicarAss = (n, a) => {
    d[`resp${n}_assinatura_id`] = a.id;
    d[`resp${n}_nome`] = a.nome; $(`#ct-r${n}n`).value = a.nome;
    d[`resp${n}_cargo`] = a.cargo || ''; $(`#ct-r${n}c`).value = a.cargo || '';
    desenharAss(); atualizar();
  };
  f.addEventListener('click', (ev) => {
    const usar = ev.target.closest('[data-usar-ass]');
    if (usar) {
      const a = assinaturas.find((x) => x.id === usar.dataset.usarAss);
      if (a) aplicarAss(+usar.closest('[data-ass]').dataset.ass, a);
      return;
    }
    const nova = ev.target.closest('[data-ass-nova]'), tirar = ev.target.closest('[data-ass-tirar]');
    if (tirar) { d[`resp${tirar.dataset.assTirar}_assinatura_id`] = null; desenharAss(); atualizar(); }
    if (nova) {
      const n = +nova.dataset.assNova;
      janelaEnviar(ctx, { nome: d[`resp${n}_nome`], cargo: d[`resp${n}_cargo`], lado: n === 1 ? 'mentorei' : 'cliente', empresa_id: d.empresa_id,
        salvas: assinaturas, variacao: d.variacao },
        (a) => { if (!assinaturas.some((x) => x.id === a.id)) assinaturas.push(a); aplicarAss(n, a); });
    }
  });
  desenharAss();

  // prévia
  const previa = montarPrevia($('#ct-moldura'));
  el.querySelectorAll('#ct-face button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#ct-face button').forEach((x) => x.classList.toggle('on', x === b)); previa.face(b.dataset.f);
  }));
  $('#ct-teste').addEventListener('input', () => atualizar());

  function atualizar() {
    $('#ct-ass2').hidden = !d.mostrar_resp2;
    const art = R.artigo(d.tipo);
    $('#ct-frase').textContent = `No certificado: "concluiu ${art} ${d.tipo}" e, no verso, "Conteúdo ${art === 'a' ? 'da' : 'do'} ${d.tipo}".`;
    $('#ct-per-ajuda').innerHTML = d.periodo_manual && (d.inicio || d.fim)
      ? 'Texto escrito à mão. <button class="btn peq" type="button" data-auto>Voltar ao texto das datas</button>' : 'Escrito sozinho a partir das datas. Pode ajustar.';
    const noVerso = R.modulosNoVerso(d.modulos), soma = R.somaHoras(noVerso), total = numero(d.carga_horas);
    const qual = noVerso.length < d.modulos.length ? 'Soma dos módulos marcados' : 'Soma dos módulos';
    $('#ct-soma').innerHTML = !noVerso.length ? (d.modulos.length ? '<span class="chip">Nenhum módulo marcado: o verso não mostra a lista</span>' : '')
      : !total ? '<span class="chip ct-alerta">Preencha a carga horária total</span>'
      : Math.abs(soma - total) < 0.01 ? `<span class="chip ct-ok">${qual}: ${R.horasTexto(soma)} ✓</span>`
        : `<span class="chip ct-alerta">${qual}: ${R.horasTexto(soma) || '0 horas'} · total: ${R.horasTexto(total)}</span>`;
    const tam = R.textoVerso(d.verso_texto).length;
    $('#ct-vtexto-aviso').innerHTML = tam > R.TEXTO_VERSO_LONGO
      ? `<span class="chip ct-alerta">Texto longo (${tam} letras): a letra do verso diminui para caber. Confira na prévia.</span>` : '';
    previa.enviar(R.dadosDoModelo(R.retrato(d), {
      participante: $('#ct-teste').value.trim() || 'Nome do Participante', codigo: CODIGO_EXEMPLO, qr: qrExemplo,
      imagens: { logo: d.cliente_logo && d.cliente_logo.caminho ? linkLogo({ caminho: R.caminhoLogo(d.cliente_logo, d.variacao) }) : '', resp1: imgAss(d.resp1_assinatura_id), resp2: imgAss(d.resp2_assinatura_id) },
    }));
    const falta = R.faltando(d);
    $('#ct-falta').textContent = falta.length ? `Falta preencher: ${falta.join(', ')}.` : '';
    $('#ct-salvar').disabled = !!falta.length;
  }
  atualizar();
  tratarAntigo();
  qrDataUri(R.linkVerificacao(CODIGO_EXEMPLO)).then((q) => { qrExemplo = q; atualizar(); }).catch(() => {});

  if (voltar) $('#ct-volta').addEventListener('click', voltar);
  $('#ct-salvar').addEventListener('click', async () => {
    if (R.faltando(d).length) return;
    const b = $('#ct-salvar'); b.disabled = true; const txt = b.textContent; b.textContent = 'Salvando…';
    try { await salvar(linhaDaPasta(d, $('#ct-nome').value.trim() || R.nomeSugerido(d))); } catch (e) { avisar(explicarErro(e), true); b.disabled = false; b.textContent = txt; }
  });
}

// só as colunas da tabela, com os textos limpos
function linhaDaPasta(d, nome) {
  return {
    nome, variacao: d.variacao, tipo: d.tipo, curso: R.limparNome(d.curso), empresa_id: d.empresa_id || null, turma_id: d.turma_id || null,
    cliente_nome: R.limparNome(d.cliente_nome) || null, cliente_logo: d.cliente_logo && d.cliente_logo.caminho ? d.cliente_logo : null,
    inicio: d.inicio || null, fim: d.fim || null, periodo_texto: R.limparNome(d.periodo_texto), periodo_manual: !!d.periodo_manual,
    carga_horas: numero(d.carga_horas), cidade: R.limparNome(d.cidade), data_emissao: d.data_emissao,
    resp1_nome: R.limparNome(d.resp1_nome) || null, resp1_cargo: R.limparNome(d.resp1_cargo) || null, resp1_assinatura_id: d.resp1_assinatura_id || null,
    mostrar_resp2: !!d.mostrar_resp2, resp2_nome: R.limparNome(d.resp2_nome) || null, resp2_cargo: R.limparNome(d.resp2_cargo) || null,
    resp2_assinatura_id: d.mostrar_resp2 ? (d.resp2_assinatura_id || null) : null,
    modulos: d.modulos.filter((m) => R.limparNome(m.titulo) || R.limparNome(m.descricao) || numero(m.horas))
      .map((m) => ({ titulo: R.limparNome(m.titulo), descricao: R.limparNome(m.descricao), horas: numero(m.horas) || null, mostrar: m.mostrar !== false })),
    verso_texto: R.textoVerso(d.verso_texto) || null,
    origem: d.origem || { tipo: 'manual' },
  };
}

// QR em SVG (o mesmo desenho que vai nos PDFs) como data URI
export async function qrDataUri(texto) {
  const qrcode = await bibliotecaQr();
  return R.svgParaDataUri(R.qrSvg(qrcode, texto));
}

// O modelo do certificado num iframe (1123 × 794 px, escalado para caber); recebe os dados por postMessage.
export function montarPrevia(el, face = 'frente') {
  el.innerHTML = `<iframe title="Prévia do certificado" src="${R.MODELO}?previa=${face}" tabindex="-1"></iframe>`;
  const f = el.querySelector('iframe');
  let pronto = false, dados = null, faceAtual = face, t = null;
  const escalar = () => { f.style.transform = `scale(${el.clientWidth / 1123})`; };
  new ResizeObserver(escalar).observe(el); escalar();
  const mandar = () => {
    if (!pronto || !f.contentWindow) return;
    if (dados) f.contentWindow.postMessage({ tipo: 'certificado:dados', dados }, location.origin);
    f.contentWindow.postMessage({ tipo: 'certificado:face', face: faceAtual }, location.origin);
  };
  f.addEventListener('load', () => { pronto = true; mandar(); });
  return {
    enviar(novos) { dados = novos; clearTimeout(t); t = setTimeout(mandar, 120); },
    face(novo) { faceAtual = novo; mandar(); },
  };
}

// ---------- 4. pasta: emitir e emitidos ----------
async function pasta(ctx, el, id, aba) {
  const [{ data: p, error }, certs] = await Promise.all([
    sb.from('cert_pastas').select('*').eq('id', id).maybeSingle(),
    sb.from('cert_certificados').select('*').eq('pasta_id', id).order('numero'),
  ]);
  if (error) { if (faltaScript(error)) { el.innerHTML = FALTA; return; } throw error; }
  if (!p) { el.innerHTML = '<div class="vazio">Pasta não encontrada. <a href="#/certificados">Voltar para a lista</a></div>'; return; }
  const lista = certs.data || [];
  const validos = lista.filter((c) => c.status === 'valido').length;
  aba = aba === 'emitidos' || aba === 'emitir' ? aba : (lista.length ? 'emitidos' : 'emitir');
  const nTodos = (p.modulos || []).length, nMods = R.modulosNoVerso(p.modulos).length;
  el.innerHTML = `${titulo(esc(p.nome), `${esc(p.curso)} · ${esc(p.periodo_texto)}`, `<a class="btn" href="#/certificados/${p.id}/editar">✎ Editar informações</a>`, '<a href="#/certificados">← Emitir certificados</a>')}
    <div class="chips" style="margin:-8px 0 16px"><span class="chip">${amostra(p.variacao)}</span><span class="chip">${esc(p.tipo)}</span><span class="chip">${esc(R.horasTexto(p.carga_horas))}</span>
      <span class="chip">${nMods < nTodos ? `${nMods} de ${nTodos} módulos no verso` : plural(nMods, 'módulo', 'módulos')}</span>${R.textoVerso(p.verso_texto) ? '<span class="chip">Texto livre no verso</span>' : ''}${p.cliente_nome ? `<span class="chip">${esc(p.cliente_nome)}</span>` : ''}
      ${R.semAssinatura(p) ? `<a class="chip ct-alerta" href="#/certificados/${p.id}/editar" title="Escolher as assinaturas da pasta">Sem assinatura · escolher</a>` : ''}</div>
    <div class="abas" role="tablist"><button type="button" role="tab" data-aba="emitir">Emitir certificados</button><button type="button" role="tab" data-aba="emitidos">Emitidos (${validos})</button></div>
    <div id="ct-aba"></div>`;
  el.querySelectorAll('.abas button').forEach((b) => {
    b.classList.toggle('atual', b.dataset.aba === aba); b.setAttribute('aria-selected', String(b.dataset.aba === aba));
    b.addEventListener('click', () => ir(`#/certificados/${p.id}/${b.dataset.aba}`));
  });
  const caixa = el.querySelector('#ct-aba');
  // depois de cancelar, corrigir ou gerar: desenha a pasta de novo (na aba pedida)
  const recarregar = (qual) => {
    const h = `#/certificados/${p.id}/${qual || aba}`;
    if (location.hash === h) pasta(ctx, el, id, qual || aba).catch((e) => avisar(explicarErro(e), true)); else ir(h);
  };
  if (aba === 'emitir') await abaEmitir(ctx, caixa, p, lista, recarregar);
  else await abaEmitidos(ctx, caixa, p, lista, recarregar);
}
