/* Comparar e fechar (pedido da Juliana, 22/12/2026): "uma consolidação de missão, visão, valores e proposta de valor para
   olharmos juntas, o que convergimos e o que divergimos; flegar nossas escolhas, escolher outras e definir uma versão final".
   Rotas #comparar (painel) e #comparar/<campo> (um campo por vez). Usa as versões da coleção identidade. Dados novos:
   - posicionamento/leitura {em, bases {login: atualizadaEm}, campos {campo: {nivel, resumo, temas [{t, quem [login]}], diverge [], decidir []}}}:
     a leitura do Claude, gravada pelo conector (NUNCA no código: o repositório é público);
   - escolhas/<login> {nome, marcas {chave: true}, acordo {campo: final.em do campo}}: cada sócia só grava a dela;
   - opcoes/<id> {campo, texto, autor, autorNome, em}: opção nova ou junção proposta.
   A chave da marca leva o texto junto: se o texto muda, a marca cai (foi dada ao texto antigo). O acordo também cai quando a final muda. */

export function criarComparar(ctx, api) {
  const { S, esc, toast, agendarRender, dataBR, gravar, blocoComentarios } = ctx;
  const { Po, CAMPOS, CA, uid, perfil, ehEditora, todasVersoes, temTexto, textoVersao, fmt, primeiro, linhasPara, clone, agora, focar, lerSocias } = api;
  const ehSocia = ehEditora && perfil.papel === "admin" && !!perfil.tambem_mentor;
  const LISTA = new Set(["valores", "apostas"]);
  const NIVEL = { converge: ["ok", "Convergem"], parte: ["mid", "Convergem em parte"], diverge: ["alerta", "Divergem"] };
  const C = { leitura: null, opcoes: {}, escolhas: {}, minha: null, carregada: false, pendente: false, salvando: false, timer: null, erros: 0, nova: null };

  /* ---------- dados ---------- */
  function iniciar() {
    S.db.collection("posicionamento").onSnapshot((snap) => {
      const d = snap.docs.find((x) => x.id === "leitura");
      C.leitura = d ? d.data() : null;
      agendarRender();
    }, () => {});
    S.db.collection("opcoes").onSnapshot((snap) => { C.opcoes = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()])); agendarRender(); }, () => {});
    S.db.collection("escolhas").onSnapshot((snap) => {
      C.escolhas = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
      if (!C.pendente && !C.salvando) C.minha = C.escolhas[uid] ? clone(C.escolhas[uid]) : null;
      C.carregada = true;
      agendarRender();
    }, () => {});
  }
  function mudar(fn) {
    if (!ehSocia) return;
    if (!C.carregada) { toast("Ainda carregando as escolhas. Tente de novo em instantes."); return; }
    if (!C.minha) C.minha = { nome: perfil.nome || "" };
    C.minha.marcas = C.minha.marcas || {};
    C.minha.acordo = C.minha.acordo || {};
    fn(C.minha);
    C.minha.atualizadaEm = agora();
    C.pendente = true;
    clearTimeout(C.timer);
    C.timer = setTimeout(gravarMinha, 350);
    agendarRender();
  }
  async function gravarMinha() {
    clearTimeout(C.timer);
    C.timer = null;
    if (!C.pendente || C.salvando) return;
    C.salvando = true;
    C.pendente = false;
    try { await S.db.doc(`escolhas/${uid}`).set(clone(C.minha)); C.erros = 0; }
    catch (e) {
      C.pendente = true;
      C.erros++;
      if (C.erros === 1) toast("Sem conexão agora: sua escolha ainda não foi salva, tento de novo sozinha.");
      C.timer = setTimeout(gravarMinha, Math.min(30000, 3000 * C.erros));
    }
    C.salvando = false;
    if (C.pendente && !C.timer) C.timer = setTimeout(gravarMinha, 300);
    agendarRender();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && C.pendente) gravarMinha(); });
  window.addEventListener("pagehide", () => { if (C.pendente) gravarMinha(); });

  /* ---------- pessoas, opções e marcas ---------- */
  function pessoas() {
    const vers = todasVersoes();
    const l = Po.socias && Po.socias.length ? Po.socias.map((p) => ({ id: p.id, nome: primeiro(p.nome) }))
      : Object.entries(vers).map(([id, v]) => ({ id, nome: primeiro(v.nome) }));
    return l.sort((a, b) => a.nome.localeCompare(b.nome)).map((p, i) => Object.assign(p, { cor: i % 4 }));
  }
  const escolhasDe = (id) => (id === uid ? C.minha : C.escolhas[id]) || {};
  function chave(campo, autor, texto) {
    let h = 5381;
    for (const ch of String(texto).replace(/\s+/g, " ").trim()) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
    return `${campo}:${String(autor).slice(0, 8)}:${h.toString(36)}`;
  }
  function pedacos(c, v) {
    if (c.numeros) return (Array.isArray(v) ? v : []).map((x) => String(x || "").trim()).filter(Boolean);
    const t = String(v || "").replace(/\t/g, " ").trim();
    return (LISTA.has(c.id) ? t.split(/\n+/).map((x) => x.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "")) : t.split(/\n\s*\n/)).map((x) => x.trim()).filter(Boolean);
  }
  function opcoesDe(c) {
    const vers = todasVersoes();
    const ops = [];
    pessoas().forEach((p) => {
      const v = vers[p.id];
      if (v && v.campos) pedacos(c, v.campos[c.id]).forEach((texto) => ops.push({ k: chave(c.id, p.id, texto), texto, dona: p.id }));
    });
    Object.entries(C.opcoes).filter(([, o]) => o.campo === c.id).sort((a, b) => String(a[1].em).localeCompare(String(b[1].em)))
      .forEach(([id, o]) => ops.push({ k: chave(c.id, id, o.texto), texto: o.texto, extra: id, autor: o.autor, autorNome: o.autorNome }));
    const ps = pessoas();
    ops.forEach((o) => { o.marcas = ps.filter((p) => (escolhasDe(p.id).marcas || {})[o.k]); });
    return ops;
  }
  const finalDe = (c) => (Po.final && Po.final.campos && temTexto(Po.final.campos[c.id]) ? Po.final.campos[c.id] : null);
  const deAcordo = (c) => { const em = finalDe(c) && (Po.final.em || {})[c.id]; return em ? pessoas().filter((p) => (escolhasDe(p.id).acordo || {})[c.id] === em) : []; };
  const fechada = (c) => { const n = pessoas().length; return n > 1 && !!finalDe(c) && deAcordo(c).length === n; };
  const marcou = (c, id, ops) => (ops || opcoesDe(c)).some((o) => o.marcas.some((p) => p.id === id));

  /* ---------- peças ---------- */
  const chip = (p) => `<span class="cq c${p.cor}">${esc(p.id === uid ? "Você" : p.nome)}</span>`;
  const nivel = (n) => (NIVEL[n] ? `<span class="cn ${NIVEL[n][0]}">${NIVEL[n][1]}</span>` : `<span class="sem">sem leitura</span>`);
  function selo(c) {
    if (fechada(c)) return `<span class="cn ok">✓ Fechada por todas</span>`;
    if (finalDe(c)) return `<span class="cn mid">Escrita, ${deAcordo(c).length} de ${pessoas().length} de acordo</span>`;
    return `<span class="sem">falta definir</span>`;
  }
  function abas(foco) {
    return `<nav class="filtros" aria-label="Campos"><a class="filtro${foco ? "" : " on"}" href="#comparar">Painel</a>${CAMPOS.map((c) => `<a class="filtro${foco === c.id ? " on" : ""}" href="#comparar/${c.id}"${foco === c.id ? ' aria-current="page"' : ""}>${fechada(c) ? "✓ " : ""}${esc(c.titulo)}</a>`).join("")}</nav>`;
  }
  function avisoLeitura() {
    if (!C.leitura) return "";
    const vers = todasVersoes();
    const mudou = pessoas().filter((p) => vers[p.id] && (C.leitura.bases || {})[p.id] !== vers[p.id].atualizadaEm).map((p) => (p.id === uid ? "você" : p.nome));
    return `<p class="sem">Leitura feita pelo Claude em ${dataBR(C.leitura.em)}, a partir dos textos de vocês. É um ponto de partida para a conversa, não uma decisão.${mudou.length ? ` <b>Mudou a versão depois desta leitura: ${esc(mudou.join(", "))}.</b> Confiram pelos textos.` : ""}</p>`;
  }

  /* ---------- painel ---------- */
  function painel() {
    const ps = pessoas();
    const ls = (C.leitura && C.leitura.campos) || {};
    const conta = (n) => CAMPOS.filter((c) => (ls[c.id] || {}).nivel === n).length;
    const linhas = CAMPOS.map((c) => {
      const ops = opcoesDe(c);
      const l = ls[c.id] || {};
      return `<tr><td><a href="#comparar/${c.id}"><b>${esc(c.titulo)}</b></a></td><td>${nivel(l.nivel)}</td><td class="cres">${fmt(l.resumo || "")}</td>
        <td>${ps.filter((p) => marcou(c, p.id, ops)).map(chip).join(" ") || `<span class="sem">ninguém ainda</span>`}</td><td>${selo(c)}</td></tr>`;
    }).join("");
    const finais = CAMPOS.filter(finalDe);
    return `<header class="cab"><span class="olho">Posicionamento 2027</span><h1>Comparar e fechar juntas</h1>
        <p>As versões lado a lado, onde vocês convergem e onde divergem. Abra um campo, marque as frases que você escolheria (suas ou das outras) e fechem a versão final.</p></header>
      ${abas(null)}
      ${C.leitura ? `<div class="cplacar"><div><b>${conta("converge")}</b><span>campos em que convergem</span></div><div><b>${conta("parte")}</b><span>convergem em parte</span></div><div><b>${conta("diverge")}</b><span>divergem</span></div><div><b>${CAMPOS.filter(fechada).length} de ${CAMPOS.length}</b><span>fechados por todas</span></div></div>` : ""}
      <div class="tabela-caixa"><table class="tab"><thead><tr><th>Campo</th><th>Leitura</th><th>Em uma frase</th><th>Já marcou</th><th>Versão final</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <div style="margin-top:10px">${avisoLeitura()}</div>
      <section class="bloco"><h2>A versão final até aqui</h2>${finais.length ? `<div class="cartao cfinais">${finais.map((c) => `<div><div class="secao-cab"><h3>${esc(c.titulo)}</h3>${selo(c)}</div>${textoVersao(c, finalDe(c))}</div>`).join("")}</div>`
        : `<p class="sub">Ainda vazia. Cada campo que vocês fecharem aparece aqui.</p>`}</section>`;
  }

  /* ---------- um campo ---------- */
  function cartaoOpcao(c, o) {
    const minha = o.marcas.some((p) => p.id === uid);
    const n = pessoas().length;
    const todas = n > 1 && o.marcas.length === n;
    return `<div class="cop${minha ? " minha" : ""}${todas ? " todas" : ""}">
      ${o.extra ? `<small class="sem">Proposta por ${esc(o.autor === uid ? "você" : primeiro(o.autorNome))}</small>` : ""}
      <p>${esc(o.texto)}</p>
      <div class="cquem">${o.marcas.length ? `${todas ? "<b>Todas marcaram</b>" : "Marcada por"} ${o.marcas.map(chip).join(" ")}` : `<span class="sem">Ninguém marcou</span>`}</div>
      ${ehSocia ? `<div class="btns"><button type="button" class="btn mini${minha ? "" : " claro"}" data-acao="c-marcar" data-k="${esc(o.k)}" aria-pressed="${minha}">${minha ? "✓ Escolhida" : "Escolher"}</button>
        <button type="button" class="btn mini claro" data-acao="c-ajustar" data-campo="${c.id}" data-k="${esc(o.k)}">Ajustar</button>
        <button type="button" class="btn mini claro" data-acao="c-levar" data-campo="${c.id}" data-k="${esc(o.k)}">Pôr na final</button>
        ${o.extra && o.autor === uid ? `<button type="button" class="btn mini claro p-tirar" data-acao="c-tirar" data-id="${esc(o.extra)}">Tirar</button>` : ""}</div>` : ""}</div>`;
  }
  function blocoFinal(c, ops) {
    const fin = finalDe(c);
    const k = `final-${c.id}`;
    if (Po.finalAberto.has(c.id) && ehSocia) {
      const txt = Po.rasc[k] != null ? Po.rasc[k] : c.numeros ? (fin || []).filter(Boolean).join("\n") : fin || "";
      return `<div class="pfinal"><textarea data-pfinal="${c.id}" id="pf-${c.id}" rows="${linhasPara(txt, 4)}" aria-label="Versão final: ${esc(c.titulo)}" placeholder="${c.numeros ? "Um número por linha, até 3" : "Escreva a versão que vocês fecharam"}">${esc(txt)}</textarea>
        <div class="btns"><button type="button" class="btn" data-acao="p-final-salvar" data-campo="${c.id}">Salvar a versão final</button><button type="button" class="btn claro" data-acao="p-final-cancelar" data-campo="${c.id}">Cancelar</button></div>
        ${fin ? `<small class="sem">Se o texto mudar, cada uma precisa dar o de acordo de novo.</small>` : ""}</div>`;
    }
    const duas = ops.filter((o) => o.marcas.length >= 2).length;
    const montar = ehSocia ? `<button type="button" class="btn claro" data-acao="c-montar" data-campo="${c.id}"${duas ? "" : " disabled"}>Montar com as mais marcadas${duas ? ` (${duas})` : ""}</button>` : "";
    if (!fin) return `<div class="pfinal"><p class="sem">Ainda não definida. ${duas ? "Já há frases com 2 ou mais marcas." : "Quando uma frase tiver 2 ou mais marcas, dá para montar a final com ela."}</p>${ehSocia ? `<div class="btns">${montar}<button type="button" class="btn claro" data-acao="p-final-abrir" data-campo="${c.id}">Escrever à mão</button></div>` : ""}</div>`;
    const ac = deAcordo(c);
    const eu = ac.some((p) => p.id === uid);
    const faltam = pessoas().filter((p) => !ac.some((x) => x.id === p.id));
    return `<div class="pfinal${fechada(c) ? " ok" : ""}">${textoVersao(c, fin)}
      <div class="cquem">${ac.length ? `De acordo: ${ac.map(chip).join(" ")}` : ""} ${faltam.length ? `<span class="sem">Falta: ${esc(faltam.map((p) => (p.id === uid ? "você" : p.nome)).join(", "))}</span>` : "<b>Fechada por todas</b>"}</div>
      <small class="sem">${esc(primeiro((Po.final.nomes || {})[c.id]) || "Alguém")} salvou em ${dataBR((Po.final.em || {})[c.id])}</small>
      ${ehSocia ? `<div class="btns"><button type="button" class="btn${eu ? " claro" : ""}" data-acao="c-acordo" data-campo="${c.id}" aria-pressed="${eu}">${eu ? "Retirar meu de acordo" : "Estou de acordo"}</button><button type="button" class="btn claro" data-acao="p-final-abrir" data-campo="${c.id}">Mudar o texto</button></div>` : ""}</div>`;
  }
  function campo(c) {
    const ps = pessoas();
    const ops = opcoesDe(c);
    const l = C.leitura && C.leitura.campos && C.leitura.campos[c.id];
    const temas = l && l.temas && l.temas.length ? `<div class="tabela-caixa"><table class="tab ctemas"><thead><tr><th>Ideia</th>${ps.map((p) => `<th>${esc(p.nome)}</th>`).join("")}</tr></thead><tbody>
      ${l.temas.slice().sort((a, b) => b.quem.length - a.quem.length).map((t) => `<tr class="n${t.quem.length}"><td>${fmt(t.t)}</td>${ps.map((p) => `<td>${t.quem.includes(p.id) ? `<span class="cp" title="Está na versão dela">●<span class="so-leitor">sim</span></span>` : `<span class="so-leitor">não</span>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : "";
    const lista = (tit, itens) => (itens && itens.length ? `<div class="cartao"><div class="h4">${tit}</div><ul class="lista">${itens.map((i) => `<li>${fmt(i)}</li>`).join("")}</ul></div>` : "");
    const cols = ps.map((p) => { const dela = ops.filter((o) => o.dona === p.id); return `<div class="ccol c${p.cor}"><h3>${esc(p.nome)}${p.id === uid ? " (você)" : ""}</h3>${dela.map((o) => cartaoOpcao(c, o)).join("") || `<p class="sem">Ainda não escreveu.</p>`}</div>`; }).join("");
    const extras = ops.filter((o) => o.extra);
    const kn = `nova-${c.id}`;
    const form = C.nova === c.id ? `<div class="pi-form"><textarea data-pitexto="${kn}" id="pt-${kn}" rows="${linhasPara(Po.rasc[kn], 3)}" aria-label="Nova opção" placeholder="Escreva outra opção ou junte as ideias de vocês">${esc(Po.rasc[kn] || "")}</textarea>
        <div class="btns"><button type="button" class="btn mini" data-acao="c-incluir" data-campo="${c.id}">Incluir e escolher</button><button type="button" class="btn mini claro" data-acao="c-cancelar" data-campo="${c.id}">Cancelar</button></div></div>`
      : ehSocia ? `<button type="button" class="pi-mais" data-acao="c-nova" data-campo="${c.id}">+ Propor outra opção</button>` : "";
    const i = CAMPOS.indexOf(c), ant = CAMPOS[i - 1], pro = CAMPOS[i + 1];
    return `<header class="cab"><span class="olho">Comparar e fechar juntas</span><h1>${esc(c.titulo)}</h1><p>${esc(c.pergunta)}</p></header>
      ${abas(c.id)}
      ${l ? `<section><div class="cleitura">${nivel(l.nivel)}<p>${fmt(l.resumo)}</p></div>${temas}<div class="grade g2" style="margin-top:14px">${lista("Onde divergem", l.diverge)}${lista("Para decidir juntas", l.decidir)}</div><div style="margin-top:10px">${avisoLeitura()}</div></section>` : ""}
      <section class="bloco"><h2>Escolham</h2><p class="sub">${ehSocia ? "Marque quantas quiser, de qualquer uma. A marca salva na hora e as outras veem. <b>Ajustar</b> cria uma opção nova a partir da frase, sem mexer na original." : "As sócias marcam aqui as frases que escolheriam."}</p>
        <div class="ccols">${cols}</div>
        <div class="cnovas"><h3>Outras opções</h3>${extras.length ? `<div class="ccols">${extras.map((o) => cartaoOpcao(c, o)).join("")}</div>` : `<p class="sem">Nenhuma ainda.</p>`}${form}</div></section>
      <section class="bloco" id="cf-${c.id}"><h2>Versão final</h2>${blocoFinal(c, ops)}</section>
      ${blocoComentarios(`p-id-${c.id}`, true)}
      <div class="btns cnav">${ant ? `<a class="btn claro" href="#comparar/${ant.id}">← ${esc(ant.titulo)}</a>` : ""}${pro ? `<a class="btn" href="#comparar/${pro.id}">${esc(pro.titulo)} →</a>` : `<a class="btn" href="#comparar">Voltar ao painel</a>`}</div>`;
  }
  function pagina(r) {
    lerSocias();
    if (!Po.carregada || !C.carregada) return `<header class="cab"><span class="olho">Posicionamento 2027</span><h1>Comparar e fechar juntas</h1></header><p class="sem">Carregando as versões…</p>`;
    return r.foco ? campo(CA[r.foco]) : painel();
  }

  /* ---------- cliques ---------- */
  function porNaFinal(c, textos) {
    const k = `final-${c.id}`;
    const fin = finalDe(c);
    let atual = Po.rasc[k] != null ? Po.rasc[k] : c.numeros ? (fin || []).filter(Boolean).join("\n") : fin || "";
    textos.forEach((t) => { if (!atual.includes(t)) atual = atual.trim() ? `${atual.trimEnd()}${LISTA.has(c.id) || c.numeros ? "\n" : "\n\n"}${t}` : t; });
    Po.rasc[k] = atual;
    Po.finalAberto.add(c.id);
    S.rolarPara = `cf-${c.id}`;
    agendarRender();
  }
  async function clique(b) {
    const a = b.dataset.acao;
    if (!a || !a.startsWith("c-")) return false;
    if (!ehSocia) return true;
    const c = CA[b.dataset.campo];
    const op = () => opcoesDe(c).find((o) => o.k === b.dataset.k);
    if (a === "c-marcar") mudar((m) => { const k = b.dataset.k; if (m.marcas[k]) delete m.marcas[k]; else m.marcas[k] = true; });
    else if (a === "c-acordo") { const em = Po.final && (Po.final.em || {})[c.id]; if (em) mudar((m) => { if (m.acordo[c.id] === em) delete m.acordo[c.id]; else m.acordo[c.id] = em; }); }
    else if (a === "c-levar") { const o = op(); if (o) porNaFinal(c, [o.texto]); }
    else if (a === "c-montar") porNaFinal(c, opcoesDe(c).filter((o) => o.marcas.length >= 2).sort((x, y) => y.marcas.length - x.marcas.length).map((o) => o.texto));
    else if (a === "c-nova" || a === "c-ajustar") {
      if (a === "c-ajustar") { const o = op(); if (o) Po.rasc[`nova-${c.id}`] = o.texto; }
      C.nova = c.id; agendarRender(); focar(`pt-nova-${c.id}`);
    } else if (a === "c-cancelar") { C.nova = null; delete Po.rasc[`nova-${c.id}`]; agendarRender(); }
    else if (a === "c-incluir") {
      const texto = String(Po.rasc[`nova-${c.id}`] || "").trim();
      if (!texto) { toast("Escreva a opção antes de incluir."); return true; }
      if (opcoesDe(c).some((o) => o.texto === texto)) { toast("Essa opção já existe. Mude o texto ou escolha a que está na lista."); return true; }
      const id = `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const nova = { campo: c.id, texto, autor: uid, autorNome: perfil.nome || "", em: agora() };
      b.disabled = true;
      if (await gravar(`opcoes/${id}`, nova)) {
        C.opcoes[id] = nova; C.nova = null; delete Po.rasc[`nova-${c.id}`];
        mudar((m) => { m.marcas[chave(c.id, id, texto)] = true; });
        toast("Opção incluída e escolhida por você.");
      }
      b.disabled = false;
      agendarRender();
    } else if (a === "c-tirar") {
      const id = b.dataset.id, antes = C.opcoes[id];
      if (antes && await gravar(`opcoes/${id}`, null)) { delete C.opcoes[id]; toast("Opção tirada.", { rotulo: "Desfazer", fazer: () => gravar(`opcoes/${id}`, antes) }); agendarRender(); }
    }
    return true;
  }
  const faltaMarcar = () => (ehSocia && C.carregada ? CAMPOS.filter((c) => !fechada(c) && !marcou(c, uid)).length : 0);
  return { iniciar, pagina, clique, faltaMarcar, quantasFechadas: () => CAMPOS.filter(fechada).length };
}
