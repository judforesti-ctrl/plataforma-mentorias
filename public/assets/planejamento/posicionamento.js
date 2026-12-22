/* Posicionamento 2027 (pedido da Juliana, 15/12/2026): "adicione tudo que estamos definindo sobre o posicionamento da
   Mentorei para 2027 no planejamento estratégico; coloque o canvas lá dentro para as sócias adicionarem o que quiserem e
   completarem com as suas versões de missão, visão, valores, proposta de valor etc. Cada uma traz a sua sugestão."
   Três páginas, todas em planejamento_docs (RLS do script 72: editora escreve, colaboradora e leitora só leem e comentam):
   - #posicionamento: "Comece por aqui" (documento posicionamento/base, mantido pelo Claude pelo conector: definido = o que a
     consultoria pediu e como vamos fazer, aberto, pontos, perguntas, partida). Comentários em cada bloco (alvo "p-...").
     NADA ali é decisão (pedido dela, 15/12): o que cada sócia pensa fica na versão dela (#identidade) e nos post-its com o nome.
   - #canvas: Business Model Canvas com post-its (coleção canvas, um documento por post-it: bloco, texto, tipo
     hoje|2027|conferir, ordem, autor, autorNome). Quem é editora inclui, muda e tira. "2027" = ideia, com o nome de quem propôs.
   - #identidade: cada pessoa escreve a própria versão (coleção identidade, id = login: {nome, campos, atualizadaEm}; salva
     sozinha enquanto digita) e todas veem as versões lado a lado; "final" guarda a versão que vão usar. */

import { criarComparar } from "./comparar.js";

export function criarPosicionamento(ctx) {
  const { S, esc, toast, agendarRender, dataBR, gravar, blocoComentarios } = ctx;
  const P = window.PLANEJAMENTO || {};
  const perfil = P.perfil || {};
  const uid = P.uid || null;
  const ehEditora = P.nivel === "editora";

  const BLOCOS = [
    { id: "parcerias", nome: "Parcerias principais", pergunta: "Quem ajuda a Mentorei a entregar e a crescer?", area: "parc" },
    { id: "atividades", nome: "Atividades principais", pergunta: "O que a Mentorei precisa fazer muito bem?", area: "ativ" },
    { id: "recursos", nome: "Recursos principais", pergunta: "O que a Mentorei tem que ninguém copia fácil?", area: "recu" },
    { id: "proposta", nome: "Proposta de valor", pergunta: "Que problema resolvemos e por que nos escolhem?", area: "prop" },
    { id: "relacionamento", nome: "Relacionamento com clientes", pergunta: "Como o cliente fica e volta a comprar?", area: "rela" },
    { id: "canais", nome: "Canais", pergunta: "Como o cliente nos conhece, compra e recebe?", area: "cana" },
    { id: "segmentos", nome: "Segmentos de clientes", pergunta: "Para quem a Mentorei existe?", area: "segm" },
    { id: "custos", nome: "Estrutura de custos", pergunta: "Para onde vai o dinheiro?", area: "cust" },
    { id: "receitas", nome: "Fontes de receita", pergunta: "De onde vem o dinheiro?", area: "rece" }
  ];
  const B = Object.fromEntries(BLOCOS.map((b) => [b.id, b]));
  const TIPOS = [["hoje", "Como é hoje"], ["2027", "Ideia para 2027"], ["conferir", "Para conferir"]];
  const ROT_TIPO = Object.fromEntries(TIPOS);
  const CAMPOS = [
    { id: "proposta", titulo: "Proposta de valor", pergunta: "Em uma frase: o que a Mentorei faz que nenhuma outra consultoria ou empresa de educação corporativa faz?" },
    { id: "slogan", titulo: "Slogan", pergunta: "Que frase curta vai acompanhar a marca da Mentorei em 2027?" },
    { id: "missao", titulo: "Missão", pergunta: "Por que a Mentorei existe? O que ela faz todo dia, e para quem?" },
    { id: "visao", titulo: "Visão", pergunta: "Aonde a Mentorei quer chegar? Como queremos ser vistas daqui a alguns anos?" },
    { id: "valores", titulo: "Valores", pergunta: "O que não negociamos no jeito de trabalhar? Escreva um valor por linha." },
    { id: "negocio", titulo: "Qual é o nosso negócio", pergunta: "Se alguém perguntar o que a Mentorei vende, o que respondemos?" },
    { id: "apostas", titulo: "Apostas para 2027", pergunta: "Que ideias novas você quer pôr em prática em 2027? Escreva uma por linha.", linhas: 6 },
    { id: "numeros", titulo: "2027 em 3 números", pergunta: "Que três números vão mostrar, no fim de 2027, que o ano deu certo?", numeros: true }
  ];
  const CA = Object.fromEntries(CAMPOS.map((c) => [c.id, c]));

  const Po = {
    base: null, itens: {}, versoes: {}, final: null,
    minha: null, carregada: false, pendente: false, salvando: false, timer: null, estado: "ok", erros: 0,
    filtro: "todos", grupos: new Set(), novo: null, editando: null, rasc: {}, tipoRasc: {}, finalAberto: new Set(),
    socias: null, sociasPedidas: false
  };
  const agora = () => new Date().toISOString();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const primeiro = (s) => String(s || "").trim().split(/\s+/)[0] || "";
  // **negrito** e quebras de linha nos textos do conteúdo (o resto sai escapado)
  const fmt = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");

  /* ---------- dados ---------- */
  function iniciar() {
    if (!S.db) { Po.carregada = true; return; }
    Cp.iniciar();
    S.db.collection("posicionamento").onSnapshot((snap) => {
      const docs = snap.docs.filter((d) => d.exists);
      const b = docs.find((d) => d.id === "base");
      Po.base = b ? b.data() : null;
      agendarRender();
    }, () => {});
    S.db.collection("canvas").onSnapshot((snap) => {
      Po.itens = Object.fromEntries(snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data()]));
      agendarRender();
    }, () => {});
    S.db.collection("identidade").onSnapshot((snap) => {
      const docs = snap.docs.filter((d) => d.exists).map((d) => Object.assign({ id: d.id }, d.data()));
      const f = docs.find((d) => d.id === "final");
      Po.final = f || null;
      Po.versoes = Object.fromEntries(docs.filter((d) => d.id !== "final").map((d) => { const o = Object.assign({}, d); delete o.id; return [d.id, o]; }));
      const remota = Po.versoes[uid];
      if (!Po.carregada) { Po.minha = remota ? clone(remota) : null; Po.carregada = true; }
      else if (remota && !Po.pendente && !Po.salvando && (!Po.minha || String(remota.atualizadaEm || "") > String(Po.minha.atualizadaEm || ""))) Po.minha = clone(remota);
      agendarRender();
    }, () => { Po.carregada = true; agendarRender(); });
  }
  async function lerSocias() {
    if (Po.sociasPedidas || !ehEditora || !P.sb) return;
    Po.sociasPedidas = true;
    try {
      const { data } = await P.sb.from("perfis").select("id, nome, papel, tambem_mentor").eq("ativo", true).eq("papel", "admin").order("nome");
      Po.socias = (data || []).filter((p) => p.tambem_mentor);
    } catch (e) { Po.socias = []; }
    agendarRender();
  }

  /* ---------- gravação da minha versão (salva sozinha, como a jornada) ---------- */
  const ROT_ESTADO = { ok: "✓ Tudo salvo", salvando: "Salvando…", erro: "Sem conexão agora: tento de novo em instantes", proibido: "Seu acesso não permite escrever aqui. Você pode comentar embaixo." };
  function marcarEstado(e) {
    Po.estado = e;
    document.querySelectorAll("[data-psalvo]").forEach((el) => { el.textContent = ROT_ESTADO[e]; el.className = `jsalvo ${e}`; });
  }
  function salvar(ja) {
    if (!Po.minha || Po.estado === "proibido") return;
    Po.pendente = true;
    marcarEstado("salvando");
    clearTimeout(Po.timer);
    Po.timer = setTimeout(gravarAgora, ja ? 0 : 900);
  }
  async function gravarAgora() {
    clearTimeout(Po.timer);
    Po.timer = null;
    if (!Po.pendente || !Po.minha || !S.db || Po.salvando) return;
    Po.salvando = true;
    Po.pendente = false;
    try {
      await S.db.doc(`identidade/${uid}`).set(clone(Po.minha));
      Po.erros = 0;
      marcarEstado(Po.pendente ? "salvando" : "ok");
    } catch (e) {
      Po.pendente = true;
      if (e && e.code === "invalid_argument") { marcarEstado("proibido"); Po.salvando = false; return; }
      Po.erros++;
      marcarEstado("erro");
      Po.timer = setTimeout(gravarAgora, Math.min(30000, 3000 * Po.erros));
    }
    Po.salvando = false;
    if (Po.pendente && !Po.timer) Po.timer = setTimeout(gravarAgora, 300);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && Po.pendente) gravarAgora(); });
  window.addEventListener("pagehide", () => { if (Po.pendente) gravarAgora(); });

  function mudarMinha(campo, valor) {
    if (!Po.minha) Po.minha = { nome: perfil.nome || "", campos: {}, criadaEm: agora() };
    Po.minha.nome = perfil.nome || Po.minha.nome || "";
    Po.minha.campos = Po.minha.campos || {};
    if (valor == null || valor === "" || (Array.isArray(valor) && !valor.some((x) => String(x || "").trim()))) delete Po.minha.campos[campo];
    else Po.minha.campos[campo] = valor;
    Po.minha.atualizadaEm = agora();
    salvar();
  }
  function todasVersoes() {
    const t = Object.assign({}, Po.versoes);
    if (Po.minha) t[uid] = Po.minha;
    return t;
  }
  const temTexto = (v) => (Array.isArray(v) ? v.some((x) => String(x || "").trim()) : !!String(v || "").trim());

  /* ---------- rotas e menu ---------- */
  function rota(h) {
    if (h === "posicionamento") return { tipo: "posicionamento" };
    if (h === "canvas") return { tipo: "canvas" };
    let m;
    if ((m = h.match(/^comparar(?:\/([a-z]+))?$/))) return { tipo: "comparar", foco: m[1] && CA[m[1]] ? m[1] : null };
    if ((m = h.match(/^identidade(?:\/([a-z]+))?$/))) return { tipo: "identidade", foco: m[1] && CA[m[1]] ? m[1] : null };
    return null;
  }
  function aoNavegar(r) {
    if (r && r.tipo === "identidade" && r.foco) { S.rolarPara = `pc-${r.foco}`; return true; }
    return false;
  }
  function nav(r) {
    const on = (c) => (c ? ' class="on" aria-current="page"' : "");
    const minhas = Po.minha ? CAMPOS.filter((c) => temTexto((Po.minha.campos || {})[c.id])).length : 0;
    return `<div class="grupo"><div class="grupo-tit">Posicionamento 2027</div>
      <a href="#posicionamento"${on(r.tipo === "posicionamento")}>Comece por aqui</a>
      <a href="#canvas"${on(r.tipo === "canvas")}>Canvas do negócio</a>
      <a href="#identidade"${on(r.tipo === "identidade")}>Missão, visão e valores${ehEditora ? `<span class="jpct">${minhas === CAMPOS.length ? "✓" : `${minhas}/${CAMPOS.length}`}</span>` : ""}</a>
      <a href="#comparar"${on(r.tipo === "comparar")}>Comparar e fechar<span class="jpct">${Cp.quantasFechadas()}/${CAMPOS.length}</span></a></div>`;
  }
  function faixaInicio() {
    if (!ehEditora || !Po.carregada) return "";
    const minhas = Po.minha ? CAMPOS.filter((c) => temTexto((Po.minha.campos || {})[c.id])).length : 0;
    if (minhas === CAMPOS.length) {
      const n = Cp.faltaMarcar();
      return n ? `<a class="jfaixa" href="#comparar"><span><b>Hora de comparar e fechar o posicionamento</b><small>Veja onde vocês convergem e divergem e marque as suas escolhas: ${plural(n, "campo sem escolha sua", "campos sem escolha sua")}.</small></span><span class="btn">Comparar</span></a>` : "";
    }
    return `<a class="jfaixa" href="#identidade"><span><b>${minhas ? `Sua versão do posicionamento: ${minhas} de ${CAMPOS.length} campos` : "Novo: Posicionamento 2027"}</b>
      <small>${minhas ? "Continue de onde parou. Cada campo salva sozinho." : "Nada está decidido ainda: veja o canvas do negócio e escreva a sua versão de proposta de valor, slogan, missão, visão e valores."}</small></span><span class="btn">${minhas ? "Continuar" : "Escrever a minha"}</span></a>`;
  }
  function rotulo(alvo) {
    const b = Po.base || {};
    let m;
    if ((m = alvo.match(/^p-id-([a-z]+)$/)) && CA[m[1]]) return `Posicionamento: ${CA[m[1]].titulo}`;
    if ((m = alvo.match(/^p-def-(.+)$/))) { const d = (b.definido || []).find((x) => x.id === m[1]); return `Posicionamento: ${d ? d.titulo : "para começar"}`; }
    if ((m = alvo.match(/^p-ponto-(.+)$/))) { const d = (b.pontos || []).find((x) => x.id === m[1]); return `Ponto de atenção: ${d ? d.titulo : ""}`.trim(); }
    if ((m = alvo.match(/^p-perg-(.+)$/))) { const d = (b.perguntas || []).find((x) => x.id === m[1]); return d ? `Pergunta: ${d.texto}` : "Pergunta em aberto"; }
    if ((m = alvo.match(/^p-bloco-([a-z]+)$/)) && B[m[1]]) return `Canvas: ${B[m[1]].nome}`;
    return "Posicionamento 2027";
  }
  function href(alvo) {
    let m;
    if ((m = alvo.match(/^p-id-([a-z]+)$/))) return `#identidade/${m[1]}`;
    if (alvo.startsWith("p-bloco-")) return "#canvas";
    return "#posicionamento";
  }
  function movimentos() {
    const ev = [];
    // vários post-its da mesma pessoa no mesmo dia viram uma linha só
    const dia = {};
    Object.values(Po.itens).forEach((i) => {
      if (!i.autor || !i.em) return;
      const k = `${i.autor}|${String(i.em).slice(0, 10)}`;
      if (!dia[k]) dia[k] = { em: i.em, quem: i.autor, n: 0, texto: i.texto };
      dia[k].n++;
      if (String(i.em) > String(dia[k].em)) { dia[k].em = i.em; dia[k].texto = i.texto; }
    });
    Object.values(dia).forEach((d) => ev.push({ em: d.em, quem: d.quem, txt: d.n > 1 ? `pôs ${d.n} post-its no canvas` : `pôs no canvas: ${String(d.texto || "").slice(0, 60)}`, href: "#canvas" }));
    Object.entries(Po.versoes).forEach(([id, v]) => { if (v.atualizadaEm) ev.push({ em: v.atualizadaEm, quem: id, txt: "escreveu uma versão do posicionamento", href: "#identidade" }); });
    return ev;
  }

  /* ---------- página: comece por aqui ---------- */
  function semBase() {
    return `<div class="cartao"><p class="sem">${S.db ? "O conteúdo do posicionamento ainda está carregando." : "O conteúdo aparece quando os dados carregam."}</p></div>`;
  }
  function pagDefinido() {
    const b = Po.base;
    const cab = `<div class="heroi"><span class="olho">Mentorei, posicionamento 2027</span>
      <h1>A visão de cada sócia</h1>
      <p>${b ? fmt(b.intro || "") : "Aqui cada sócia traz a sua visão do posicionamento da Mentorei para 2027."}</p>
      <div class="segmentos">
        <a class="seg" href="#canvas" style="text-decoration:none"><b>Canvas do negócio</b><span>Os nove blocos do modelo de negócio: como é hoje e as ideias de cada sócia para 2027, com o nome de quem propôs. Cada uma acrescenta o que quiser.</span></a>
        <a class="seg" href="#identidade" style="text-decoration:none"><b>Missão, visão e valores</b><span>Cada sócia escreve a sua versão de proposta de valor, slogan, missão, visão, valores, negócio, apostas e os 3 números de 2027.</span></a>
      </div>${b && b.atualizado ? `<p class="caminho"><b>Atualizado em</b> ${dataBR(b.atualizado)}</p>` : ""}</div>`;
    if (!b) return cab + semBase();
    const defs = (b.definido || []).map((d) => `<section class="cartao pdef" id="pd-${esc(d.id)}"><div class="h4">${esc(d.titulo)}</div>
        <ul class="lista">${(d.itens || []).map((i) => `<li>${fmt(i)}</li>`).join("")}</ul>${blocoComentarios(`p-def-${d.id}`, true)}</section>`).join("");
    const aberto = (b.aberto || []).length ? `<section class="bloco"><h2>Ainda em aberto</h2><p class="sub">O que falta fechar. Missão, visão, valores, proposta de valor e os números ficam na página <a href="#identidade">Missão, visão e valores</a>.</p>
        <div class="cartao"><ul class="lista">${b.aberto.map((i) => `<li>${fmt(i)}</li>`).join("")}</ul></div></section>` : "";
    const pontos = (b.pontos || []).length ? `<section class="bloco"><h2>Pontos de atenção</h2><p class="sub">Perguntas duras que o canvas levantou. Não têm resposta certa: servem para decidir juntas.</p>
        <div class="decs">${b.pontos.map((p) => `<div class="cartao pponto"><b>${esc(p.titulo)}</b><p>${fmt(p.texto)}</p>${blocoComentarios(`p-ponto-${p.id}`, true)}</div>`).join("")}</div></section>` : "";
    const pergs = (b.perguntas || []).length ? `<section class="bloco"><h2>Perguntas em aberto</h2><p class="sub">Dados que faltam para completar o canvas. Respondam nos comentários.</p>
        <div class="decs">${b.perguntas.map((q) => `<div class="cartao"><b>${esc(q.texto)}</b>${q.resposta ? `<p class="porque" style="margin-top:8px"><b>Resposta:</b> ${fmt(q.resposta)}</p>` : `<p class="sem" style="margin-top:6px">Ainda sem resposta.</p>`}${q.pista ? `<p class="porque" style="margin-top:8px"><b>Pista:</b> ${fmt(q.pista)}</p>` : ""}${blocoComentarios(`p-perg-${q.id}`, true)}</div>`).join("")}</div></section>` : "";
    return `${cab}<section class="bloco"><h2>Para começar</h2><p class="sub">Comente em qualquer bloco: o comentário fica no seu nome.</p><div class="grade g2">${defs}</div></section>${aberto}${pontos}${pergs}`;
  }

  /* ---------- página: canvas ---------- */
  function itensDe(bloco) {
    return Object.entries(Po.itens).map(([id, i]) => Object.assign({ id }, i))
      .filter((i) => i.bloco === bloco && ROT_TIPO[i.tipo])
      .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0) || String(a.em || "").localeCompare(String(b.em || "")));
  }
  function formItem(bloco, item) {
    const chave = item ? item.id : `novo-${bloco}`;
    const texto = Po.rasc[chave] != null ? Po.rasc[chave] : item ? item.texto : "";
    const tipo = Po.tipoRasc[chave] || (item ? item.tipo : "hoje");
    return `<div class="pi-form">
      <textarea data-pitexto="${esc(chave)}" id="pt-${esc(chave)}" rows="3" placeholder="Escreva o post-it" aria-label="Texto do post-it">${esc(texto)}</textarea>
      <div class="pi-tipos" role="group" aria-label="Tipo do post-it">${TIPOS.map(([k, r]) => `<button type="button" class="pi-tipo t${k}${k === tipo ? " on" : ""}" data-acao="p-tipo" data-chave="${esc(chave)}" data-tipo="${k}" aria-pressed="${k === tipo}">${r}</button>`).join("")}</div>
      <div class="btns">
        <button type="button" class="btn mini" data-acao="${item ? "p-salvar" : "p-incluir"}" data-chave="${esc(chave)}" data-bloco="${bloco}">${item ? "Salvar" : "Incluir"}</button>
        <button type="button" class="btn mini claro" data-acao="p-cancelar" data-chave="${esc(chave)}">Cancelar</button>
        ${item ? `<button type="button" class="btn mini claro p-tirar" data-acao="p-tirar" data-id="${esc(item.id)}">Tirar do canvas</button>` : ""}
      </div></div>`;
  }
  function postit(i) {
    if (Po.editando === i.id) return formItem(i.bloco, i);
    const quem = i.autor ? (i.autor === uid ? "você" : primeiro(i.autorNome)) : "";
    const selo = i.tipo === "2027" ? `<span class="pi-selo">2027</span>` : i.tipo === "conferir" ? `<span class="pi-selo">conferir</span>` : "";
    const conf = i.tipo === "conferir" && ehEditora ? `<span class="pi-conf"><button type="button" class="btn mini claro" data-acao="p-existe" data-id="${esc(i.id)}">Existe</button><button type="button" class="btn mini claro" data-acao="p-naotem" data-id="${esc(i.id)}">Não temos</button></span>` : "";
    const corpo = `${selo}<span class="pi-txt">${esc(i.texto)}</span>${quem ? `<small>${esc(quem)}</small>` : ""}`;
    return ehEditora
      ? `<div class="pi t${i.tipo}"><button type="button" class="pi-abrir" data-acao="p-editar" data-id="${esc(i.id)}" title="Clique para mudar">${corpo}</button>${conf}</div>`
      : `<div class="pi t${i.tipo}"><div class="pi-abrir">${corpo}</div></div>`;
  }
  function bloco(b) {
    const todos = itensDe(b.id);
    const lista = Po.filtro === "todos" ? todos : todos.filter((i) => i.tipo === Po.filtro || Po.editando === i.id);
    const agrupar = Po.filtro === "todos";
    const conferir = agrupar ? lista.filter((i) => i.tipo === "conferir" && Po.editando !== i.id) : [];
    const visiveis = agrupar ? lista.filter((i) => !conferir.includes(i)) : lista;
    const aberto = Po.grupos.has(b.id);
    const grupo = conferir.length ? `<div class="pi-grupo"><button type="button" class="pi-grupo-cab" data-acao="p-grupo" data-bloco="${b.id}" aria-expanded="${aberto}">${aberto ? "▾" : "▸"} ${plural(conferir.length, "item para conferir se existe", "itens para conferir se existem")}</button>
        ${aberto ? `<div class="bmc-itens">${conferir.map(postit).join("")}</div>` : ""}</div>` : "";
    const add = !ehEditora ? "" : Po.novo === b.id ? formItem(b.id, null)
      : `<button type="button" class="pi-mais" data-acao="p-novo" data-bloco="${b.id}">+ Adicionar</button>`;
    return `<section class="bmc-bloco" style="grid-area:${b.area}" aria-labelledby="bt-${b.id}">
      <div class="bmc-cab"><h3 id="bt-${b.id}">${esc(b.nome)}</h3><small>${esc(b.pergunta)}</small></div>
      <div class="bmc-itens">${visiveis.map(postit).join("") || (conferir.length ? "" : `<p class="sem">${todos.length ? "Nada com este filtro." : "Nada ainda."}</p>`)}${add}</div>
      ${grupo}
      ${blocoComentarios(`p-bloco-${b.id}`, true)}</section>`;
  }
  function pagCanvas() {
    const todos = Object.values(Po.itens).filter((i) => B[i.bloco] && ROT_TIPO[i.tipo]);
    const conta = (t) => todos.filter((i) => i.tipo === t).length;
    const filtros = [["todos", `Tudo (${todos.length})`], ...TIPOS.map(([k, r]) => [k, `${r} (${conta(k)})`])];
    return `<header class="cab"><span class="olho">Posicionamento 2027</span><h1>Canvas do negócio da Mentorei</h1>
        <p>Os nove blocos de como a Mentorei cria, entrega e ganha com valor. Amarelo é como é hoje; azul é ideia para 2027, com o nome de quem propôs (ideia não é decisão); os de contorno tracejado são custos para conferir se existem.${ehEditora ? " Clique num post-it para mudar ou tirar, e em <b>+ Adicionar</b> para pôr o seu: ele fica com o seu nome." : " Você pode comentar em cada bloco."}</p></header>
      <div class="filtros">${filtros.map(([k, r]) => `<button type="button" class="filtro${Po.filtro === k ? " on" : ""}" data-acao="p-filtro" data-id="${k}">${k !== "todos" ? `<i class="pt pi-pt t${k}"></i>` : ""}${esc(r)}</button>`).join("")}
        <a class="filtro" href="#posicionamento">Pontos de atenção e perguntas</a></div>
      <div class="bmc">${BLOCOS.map(bloco).join("")}</div>`;
  }

  /* ---------- página: missão, visão e valores ---------- */
  function textoVersao(c, v) {
    if (c.numeros) { const l = (Array.isArray(v) ? v : []).filter((x) => String(x || "").trim()); return l.length ? `<ol class="pnum">${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""; }
    return `<p style="white-space:pre-wrap">${esc(v)}</p>`;
  }
  // a caixa já abre do tamanho do texto (a versão da Juliana tem vários parágrafos) e cresce enquanto a pessoa digita
  function linhasPara(txt, minimo) {
    const n = String(txt || "").split("\n").reduce((s, l) => s + Math.max(1, Math.ceil(l.length / 95)), 0);
    return Math.min(18, Math.max(minimo, n + 1));
  }
  function crescer(t) { t.style.height = "auto"; t.style.height = `${t.scrollHeight + 2}px`; }
  function campoIdentidade(c) {
    const vers = todasVersoes();
    const meu = Po.minha && Po.minha.campos ? Po.minha.campos[c.id] : null;
    const outras = Object.entries(vers).filter(([id, v]) => id !== uid && v.campos && temTexto(v.campos[c.id]))
      .sort((a, b) => String(a[1].nome || "").localeCompare(String(b[1].nome || "")));
    const partida = Po.base && Po.base.partida && Po.base.partida[c.id];
    const fin = Po.final && Po.final.campos ? Po.final.campos[c.id] : null;
    let minhaHtml = "";
    if (ehEditora) {
      const entrada = c.numeros
        ? `<div class="pnums">${[0, 1, 2].map((n) => `<label class="rot">Número ${n + 1}<input type="text" data-pnum="${n}" value="${esc((Array.isArray(meu) ? meu : [])[n] || "")}" placeholder="${["Ex.: 200 empresas atendidas", "Ex.: 100 programas anuais rodando", "Ex.: 100 mentores na plataforma"][n]}"></label>`).join("")}</div>`
        : `<textarea data-pcampo="${c.id}" rows="${linhasPara(meu, c.id === "valores" ? 5 : c.linhas || 3)}" placeholder="Escreva aqui a sua versão" aria-label="Sua versão: ${esc(c.titulo)}">${esc(meu || "")}</textarea>`;
      minhaHtml = `<div class="pminha"><div class="h4">Sua versão</div>${entrada}</div>`;
    }
    const cartoesOutras = outras.map(([id, v]) => `<div class="pver"><div class="pver-cab"><b>${esc(primeiro(v.nome) || "Alguém")}</b><small>${v.atualizadaEm ? dataBR(v.atualizadaEm) : ""}</small></div>${textoVersao(c, v.campos[c.id])}
        ${ehEditora ? `<button type="button" class="btn mini claro" data-acao="p-usar" data-campo="${c.id}" data-id="${esc(id)}">Usar esta como a versão final</button>` : ""}</div>`).join("");
    const faltam = (Po.socias || []).filter((p) => !(vers[p.id] && vers[p.id].campos && temTexto(vers[p.id].campos[c.id]))).map((p) => (p.id === uid ? "você" : primeiro(p.nome)));
    const abertoFinal = Po.finalAberto.has(c.id);
    const chaveFinal = `final-${c.id}`;
    const rascFinal = Po.rasc[chaveFinal] != null ? Po.rasc[chaveFinal] : c.numeros ? (Array.isArray(fin) ? fin : []).filter(Boolean).join("\n") : fin || "";
    const finalHtml = abertoFinal && ehEditora
      ? `<div class="pfinal"><div class="h4">Versão que vamos usar</div><textarea data-pfinal="${c.id}" id="pf-${c.id}" rows="${linhasPara(rascFinal, 4)}" placeholder="${c.numeros ? "Um número por linha" : "Escreva a versão que vocês fecharam"}">${esc(rascFinal)}</textarea>
          <div class="btns"><button type="button" class="btn mini" data-acao="p-final-salvar" data-campo="${c.id}">Salvar a versão final</button><button type="button" class="btn mini claro" data-acao="p-final-cancelar" data-campo="${c.id}">Cancelar</button></div></div>`
      : temTexto(fin)
        ? `<div class="pfinal ok"><div class="h4">Versão que vamos usar</div>${textoVersao(c, fin)}<small class="sem">${esc(primeiro((Po.final.nomes || {})[c.id]) || "Alguém")} salvou em ${dataBR((Po.final.em || {})[c.id] || Po.final.atualizadaEm)}</small>
            ${ehEditora ? `<div class="btns"><button type="button" class="btn mini claro" data-acao="p-final-abrir" data-campo="${c.id}">Mudar</button></div>` : ""}</div>`
        : ehEditora ? `<div class="btns"><button type="button" class="btn mini claro" data-acao="p-final-abrir" data-campo="${c.id}">Escrever a versão final</button><span class="sem">quando vocês fecharem juntas</span></div>` : "";
    return `<section class="cartao pcampo" id="pc-${c.id}">
      <div class="secao-cab"><h2>${esc(c.titulo)}</h2><span class="sem">${plural(outras.length + (temTexto(meu) ? 1 : 0), "versão", "versões")}</span></div>
      <p class="pergunta">${esc(c.pergunta)}</p>
      ${partida ? `<p class="porque"><b>Ponto de partida:</b> ${fmt(partida)}</p>` : ""}
      ${minhaHtml}
      ${outras.length ? `<div class="h4" style="margin-top:6px">${ehEditora ? "As versões das outras" : "As versões"}</div><div class="pvers">${cartoesOutras}</div>` : ""}
      ${faltam.length ? `<p class="sem">Ainda não escreveram: ${esc(faltam.join(", "))}.</p>` : ""}
      ${finalHtml}
      ${blocoComentarios(`p-id-${c.id}`, true)}</section>`;
  }
  function pagIdentidade() {
    lerSocias();
    const vers = todasVersoes();
    const pessoas = [...(Po.socias || [])];
    Object.entries(vers).forEach(([id, v]) => { if (!pessoas.some((p) => p.id === id)) pessoas.push({ id, nome: v.nome || "Alguém" }); });
    const quadro = pessoas.length ? `<div class="tabela-caixa"><table class="tab pquadro"><thead><tr><th>Quem</th>${CAMPOS.map((c) => `<th><a href="#identidade/${c.id}">${esc(c.titulo)}</a></th>`).join("")}</tr></thead><tbody>
        ${pessoas.map((p) => `<tr><td><b>${esc(p.id === uid ? "Você" : primeiro(p.nome))}</b></td>${CAMPOS.map((c) => { const v = vers[p.id]; const ok = v && v.campos && temTexto(v.campos[c.id]); return `<td>${ok ? `<span class="pok">✓ escreveu</span>` : `<span class="sem">falta</span>`}</td>`; }).join("")}</tr>`).join("")}
      </tbody></table></div>` : "";
    const estado = ehEditora ? `<span class="jsalvo ${Po.estado}" data-psalvo>${ROT_ESTADO[Po.estado]}</span>` : "";
    return `<header class="cab"><span class="olho">Posicionamento 2027</span><h1>Missão, visão e valores: a versão de cada uma</h1>
        <p>${ehEditora ? "Escreva a sua versão de cada campo, do seu jeito. Ela salva sozinha enquanto você digita e aparece para as outras sócias com o seu nome. Não existe certo nem errado: depois vocês comparam as versões e fecham juntas a versão que vão usar." : "Aqui as sócias escrevem a versão delas de cada campo. Você pode ler e comentar."}</p></header>
      <p style="margin-bottom:14px"><a class="btn" href="#comparar">Comparar as versões e fechar juntas</a></p>
      <div class="jtopo"><span>${CAMPOS.map((c) => `<a href="#identidade/${c.id}">${esc(c.titulo)}</a>`).join(" · ")}</span>${estado}</div>
      ${quadro ? `<section class="bloco" style="margin-top:0"><h2>Quem já escreveu</h2>${quadro}</section>` : ""}
      <div class="decs bloco">${CAMPOS.map(campoIdentidade).join("")}</div>`;
  }

  function pagina(r) {
    if (r.tipo === "canvas") return pagCanvas();
    if (r.tipo === "identidade") return pagIdentidade();
    if (r.tipo === "comparar") return Cp.pagina(r);
    return pagDefinido();
  }

  /* ---------- eventos (devolvem true quando cuidaram) ---------- */
  function focar(id) { requestAnimationFrame(() => requestAnimationFrame(() => { const t = document.getElementById(id); if (t) { t.focus(); t.setSelectionRange && t.setSelectionRange(t.value.length, t.value.length); } })); }
  async function salvarItem(id, dados) {
    return gravar(`canvas/${id}`, dados);
  }
  async function clique(b) {
    const a = b.dataset.acao;
    if (a && a.startsWith("c-")) return Cp.clique(b);
    if (!a || !a.startsWith("p-")) return false;
    if (a === "p-filtro") { Po.filtro = b.dataset.id; agendarRender(); return true; }
    if (a === "p-grupo") { const k = b.dataset.bloco; Po.grupos.has(k) ? Po.grupos.delete(k) : Po.grupos.add(k); agendarRender(); return true; }
    if (a === "p-novo") { Po.novo = b.dataset.bloco; Po.editando = null; agendarRender(); focar(`pt-novo-${b.dataset.bloco}`); return true; }
    if (a === "p-editar") { Po.editando = b.dataset.id; Po.novo = null; agendarRender(); focar(`pt-${b.dataset.id}`); return true; }
    if (a === "p-tipo") {
      Po.tipoRasc[b.dataset.chave] = b.dataset.tipo;
      const t = document.getElementById(`pt-${b.dataset.chave}`);
      if (t) Po.rasc[b.dataset.chave] = t.value;
      agendarRender();
      return true;
    }
    if (a === "p-cancelar") { const k = b.dataset.chave; delete Po.rasc[k]; delete Po.tipoRasc[k]; Po.novo = null; Po.editando = null; agendarRender(); return true; }
    if (a === "p-incluir") {
      const k = b.dataset.chave, bl = b.dataset.bloco;
      const t = document.getElementById(`pt-${k}`);
      const texto = String(t ? t.value : Po.rasc[k] || "").trim();
      if (!texto) { toast("Escreva o post-it antes de incluir."); return true; }
      if (texto.length > 400) { toast("Post-it muito longo. Deixe em poucas palavras."); return true; }
      const ordem = Math.max(0, ...itensDe(bl).map((i) => Number(i.ordem) || 0)) + 1;
      const id = `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      b.disabled = true;
      const ok = await salvarItem(id, { bloco: bl, texto, tipo: Po.tipoRasc[k] || "hoje", ordem, autor: uid, autorNome: perfil.nome || "", em: agora(), por: uid });
      b.disabled = false;
      if (ok) { delete Po.rasc[k]; delete Po.tipoRasc[k]; Po.novo = null; toast("Post-it incluído."); agendarRender(); }
      return true;
    }
    if (a === "p-salvar") {
      const id = b.dataset.chave, cur = Po.itens[id];
      if (!cur) { Po.editando = null; agendarRender(); return true; }
      const t = document.getElementById(`pt-${id}`);
      const texto = String(t ? t.value : Po.rasc[id] || "").trim();
      if (!texto) { toast("O post-it não pode ficar vazio. Para tirar, use Tirar do canvas."); return true; }
      b.disabled = true;
      const ok = await salvarItem(id, Object.assign({}, cur, { texto, tipo: Po.tipoRasc[id] || cur.tipo, mudadoPor: uid, mudadoPorNome: perfil.nome || "", mudadoEm: agora() }));
      b.disabled = false;
      if (ok) { delete Po.rasc[id]; delete Po.tipoRasc[id]; Po.editando = null; toast("Post-it salvo."); agendarRender(); }
      return true;
    }
    if (a === "p-tirar" || a === "p-naotem") {
      const id = b.dataset.id, cur = Po.itens[id];
      if (!cur) return true;
      const guardado = clone(cur);
      if (await salvarItem(id, null)) {
        Po.editando = null;
        toast(a === "p-naotem" ? "Tirado: a Mentorei não tem esse custo." : "Post-it tirado do canvas.", { rotulo: "Desfazer", fazer: () => salvarItem(id, guardado) });
        agendarRender();
      }
      return true;
    }
    if (a === "p-existe") {
      const id = b.dataset.id, cur = Po.itens[id];
      if (!cur) return true;
      if (await salvarItem(id, Object.assign({}, cur, { tipo: "hoje", mudadoPor: uid, mudadoPorNome: perfil.nome || "", mudadoEm: agora() }))) toast("Confirmado: virou um custo de hoje.");
      return true;
    }
    if (a === "p-final-abrir") { Po.finalAberto.add(b.dataset.campo); agendarRender(); focar(`pf-${b.dataset.campo}`); return true; }
    if (a === "p-final-cancelar") { Po.finalAberto.delete(b.dataset.campo); delete Po.rasc[`final-${b.dataset.campo}`]; agendarRender(); return true; }
    if (a === "p-final-salvar" || a === "p-usar") {
      const c = CA[b.dataset.campo];
      if (!c) return true;
      let valor;
      if (a === "p-usar") {
        const v = todasVersoes()[b.dataset.id];
        valor = v && v.campos ? clone(v.campos[c.id]) : null;
      } else {
        const t = document.querySelector(`[data-pfinal="${c.id}"]`);
        const txt = String(t ? t.value : Po.rasc[`final-${c.id}`] || "").trim();
        valor = c.numeros ? txt.split(/\n+/).map((x) => x.trim()).filter(Boolean) : txt;
        if (c.numeros && valor.length > 3) { toast(`São só 3 números e há ${valor.length}. Tire ${valor.length - 3} antes de salvar.`); return true; }
      }
      // lê a final de novo antes de gravar: outra sócia pode ter acabado de salvar outro campo
      let base = Po.final;
      if (P.sb) {
        const { data, error } = await P.sb.from("planejamento_docs").select("dados").eq("colecao", "identidade").eq("id", "final").maybeSingle();
        if (error) { toast("Sem conexão agora. O texto continua na tela: tente salvar de novo."); return true; }
        base = data ? data.dados : null;
      }
      const f = base ? clone(base) : {};
      delete f.id;
      f.campos = f.campos || {}; f.em = f.em || {}; f.nomes = f.nomes || {};
      if (temTexto(valor)) { f.campos[c.id] = valor; f.em[c.id] = agora(); f.nomes[c.id] = perfil.nome || ""; }
      else { delete f.campos[c.id]; delete f.em[c.id]; delete f.nomes[c.id]; }
      f.por = uid; f.atualizadaEm = agora();
      b.disabled = true;
      const ok = await gravar("identidade/final", f);
      b.disabled = false;
      if (ok) { Po.final = Object.assign({ id: "final" }, f); Po.finalAberto.delete(c.id); delete Po.rasc[`final-${c.id}`]; toast(temTexto(valor) ? `Versão final de ${c.titulo} salva.` : "Versão final apagada."); agendarRender(); }
      return true;
    }
    return false;
  }
  function digitou(t) {
    if (t.dataset.pitexto) { Po.rasc[t.dataset.pitexto] = t.value; return true; }
    if (t.dataset.pfinal) { Po.rasc[`final-${t.dataset.pfinal}`] = t.value; crescer(t); return true; }
    if (t.dataset.pcampo) { mudarMinha(t.dataset.pcampo, t.value.trim() ? t.value : ""); crescer(t); return true; }
    if (t.dataset.pnum != null && t.dataset.pnum !== "") {
      const atual = Po.minha && Po.minha.campos && Array.isArray(Po.minha.campos.numeros) ? Po.minha.campos.numeros.slice() : ["", "", ""];
      while (atual.length < 3) atual.push("");
      atual[Number(t.dataset.pnum)] = t.value;
      mudarMinha("numeros", atual);
      return true;
    }
    return false;
  }

  const Cp = criarComparar(ctx, { Po, CAMPOS, CA, uid, perfil, ehEditora, todasVersoes, temTexto, textoVersao, fmt, primeiro, linhasPara, clone, agora, focar, lerSocias });
  return { rota, aoNavegar, nav, faixaInicio, pagina, clique, digitou, iniciar, rotulo, href, movimentos };
}
