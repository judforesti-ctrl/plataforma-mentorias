/* Mentorei Ao Vivo · tela do aluno (celular) */
(function () {
  const { sb, rpc, agoraServidor, esc, corEquipe, ALTERNATIVAS, formaSVG, confete, ordinal, mmss, quandoComeca, REACOES, HUMORES, faseRelampago, horaDe } = window.AoVivo;
  const $ = id => document.getElementById(id);
  const CHAVE = 'aovivo_aluno_v1';

  let eu = carregar();           // { sessao_id, participante_id, token, nome, equipe, codigo }
  let estado = null;             // último estado recebido
  let infoAula = null;           // { titulo, modo_equipes, equipes } antes de entrar
  let equipeEscolhida = null;
  let canal = null, canalOk = false;
  let ultimaChave = '';
  let timerPoll = null, timerRelogio = null;
  let buscando = false, pendente = false;
  let enviando = false;
  let confeteMostrado = '';
  let ultimaAtividadeVibrada = '';
  let ultimoAvisoSeguir = '';
  let fimAvisado = '';
  let avaliacaoAvisada = '';
  let emailCobrado = '';
  let grupoDoTexto = null;        // {atividade, grupo, titulo} da resposta do grupo que está sendo escrita
  let textoGrupo = '';           // o que o aluno está escrevendo na resposta do grupo (não some quando a tela redesenha)
  let textoLivre = { k: '', v: '' };   // pergunta, ideia ou frase do check-out que está sendo escrita
  let meusToques = 0, toquesDe = '';   // reações ao vivo (até 80 por pessoa)
  let rlUltimo = '';                   // rodada relâmpago: pergunta e momento (pergunta ou resposta certa) da última tela
  let intervaloAvisado = '';

  /* ---------- Aviso de atividade: vibração, som e flash ---------- */
  let somLigado = true;
  try { somLigado = localStorage.getItem('aovivo_som') !== '0'; } catch (e) {}
  let audio = null;
  function prepararAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume().then(desenharRodape, () => {});
    } catch (e) {}
  }
  document.addEventListener('pointerdown', prepararAudio, { passive: true });
  document.addEventListener('keydown', prepararAudio);
  function somPronto() { return !!(audio && audio.state === 'running'); }
  function bip(notas) {
    if (!somLigado || !somPronto()) return;
    const t0 = audio.currentTime + 0.02;
    notas.forEach(([f, ini, dur]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + ini);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + ini + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + ini + dur);
      o.connect(g); g.connect(audio.destination);
      o.start(t0 + ini); o.stop(t0 + ini + dur + 0.05);
    });
  }
  function vibrar(padrao) { if (navigator.vibrate) try { navigator.vibrate(padrao); } catch (e) {} }
  function piscar() {
    const f = document.createElement('div');
    f.className = 'flash-atividade';
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 1000);
  }
  function alertaAtividade() { vibrar([200, 80, 200]); bip([[880, 0, 0.16], [1320, 0.19, 0.3]]); piscar(); }
  function avisoLeve() { vibrar(50); bip([[660, 0, 0.14]]); }

  function carregar() { try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch (e) { return null; } }
  function salvar(v) { try { v ? localStorage.setItem(CHAVE, JSON.stringify(v)) : localStorage.removeItem(CHAVE); } catch (e) {} }

  function mostrar(tela) {
    ['telaEntrada', 'telaEquipe', 'telaJogo'].forEach(t => $(t).classList.toggle('oculto', t !== tela));
  }

  function toast(msg, erro) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('erro', !!erro);
    requestAnimationFrame(() => t.classList.add('visivel'));
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('visivel'), 2600);
  }

  /* ---------- Entrada ---------- */
  const params = new URLSearchParams(location.search);
  const codigoUrl = (params.get('c') || '').replace(/\D/g, '');
  const conviteUrl = /^[0-9a-f-]{36}$/i.test(params.get('k') || '') ? params.get('k') : '';

  // veio da área do aluno na plataforma: entra já com o nome do cadastro, sem digitar nada
  async function entrarPeloConvite() {
    mostrar('telaJogo');
    $('telaJogo').innerHTML = aguardando('📲', 'Entrando na aula...', 'Só um instante.');
    try {
      const r = await rpc('aovivo_entrar_convite', { p_codigo: codigoUrl, p_convite: conviteUrl, p_equipe: null });
      eu = { sessao_id: r.sessao_id, participante_id: r.participante_id, token: r.token, nome: r.nome, equipe: r.equipe, codigo: codigoUrl };
      salvar(eu);
      history.replaceState(null, '', '?c=' + codigoUrl);
      conectar();
    } catch (err) {
      eu = null; salvar(null);
      history.replaceState(null, '', '?c=' + codigoUrl);
      mostrar('telaEntrada');
      $('campoCodigo').value = codigoUrl;
      falhar($('erroEntrada'), err.message + ' Você também pode entrar digitando o seu nome.');
    }
  }

  function iniciar() {
    if (conviteUrl && codigoUrl.length === 6) { entrarPeloConvite(); return; }
    if (eu && (!codigoUrl || codigoUrl === eu.codigo)) {
      mostrar('telaJogo');
      conectar();
      return;
    }
    if (eu && codigoUrl && codigoUrl !== eu.codigo) { eu = null; salvar(null); }
    mostrar('telaEntrada');
    if (codigoUrl) $('campoCodigo').value = codigoUrl;
    try { const n = localStorage.getItem('aovivo_nome'); if (n) $('campoNome').value = n; } catch (e) {}
    setTimeout(() => (codigoUrl ? $('campoNome') : $('campoCodigo')).focus(), 200);
    if (codigoUrl.length === 6) conferirSala(codigoUrl);
  }

  // Dinamiquei grátis (script 110): a sala cheia (ou sem aulas grátis no mês) aparece assim que o código chega,
  // antes de a pessoa digitar o nome
  let salaConferida = '';
  async function conferirSala(codigo) {
    if (salaConferida === codigo) return;
    salaConferida = codigo;
    const erro = $('erroEntrada');
    try {
      const info = await rpc('aovivo_info', { p_codigo: codigo });
      if ($('campoCodigo').value.replace(/\D/g, '') !== codigo) return;
      infoAula = info;
      if (info.lotada) falhar(erro, info.aviso || 'Esta aula não está recebendo mais pessoas agora. Avise quem está conduzindo a aula.');
      else erro.classList.add('oculto');
    } catch (e) { salaConferida = ''; }
  }

  $('campoCodigo').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
    if (e.target.value.length === 6) conferirSala(e.target.value);
    else { salaConferida = ''; $('erroEntrada').classList.add('oculto'); }
  });

  $('formEntrada').addEventListener('submit', async e => {
    e.preventDefault();
    const codigo = $('campoCodigo').value.replace(/\D/g, '');
    const nome = $('campoNome').value.trim();
    const erro = $('erroEntrada');
    erro.classList.add('oculto');
    if (codigo.length !== 6) return falhar(erro, 'O código tem 6 números.');
    if (!nome) return falhar(erro, 'Digite seu nome para entrar.');
    $('btnEntrar').disabled = true;
    try {
      infoAula = await rpc('aovivo_info', { p_codigo: codigo });
      if (infoAula.lotada) { salaConferida = ''; return falhar(erro, infoAula.aviso || 'Esta aula não está recebendo mais pessoas agora. Avise quem está conduzindo a aula.'); }
      try { localStorage.setItem('aovivo_nome', nome); } catch (e2) {}
      if (infoAula.modo_equipes && (infoAula.equipes || []).length >= 2) {
        montarEquipes(codigo, nome);
      } else {
        await entrar(codigo, nome, null);
      }
    } catch (err) {
      falhar(erro, err.message);
    } finally {
      $('btnEntrar').disabled = false;
    }
  });

  function falhar(caixa, msg) { caixa.textContent = msg; caixa.classList.remove('oculto'); }

  function montarEquipes(codigo, nome) {
    equipeEscolhida = null;
    $('tituloAulaEquipe').textContent = infoAula.titulo;
    $('btnConfirmarEquipe').disabled = true;
    const lista = $('listaEquipes');
    lista.innerHTML = infoAula.equipes.map(eq =>
      '<button class="opcao-equipe" type="button" data-eq="' + esc(eq) + '"><i style="background:' + corEquipe(infoAula.equipes, eq) + '"></i>' + esc(eq) + '</button>'
    ).join('');
    lista.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      lista.querySelectorAll('button').forEach(x => x.classList.remove('marcada'));
      b.classList.add('marcada');
      equipeEscolhida = b.dataset.eq;
      $('btnConfirmarEquipe').disabled = false;
    }));
    $('btnConfirmarEquipe').onclick = async () => {
      $('btnConfirmarEquipe').disabled = true;
      try { await entrar(codigo, nome, equipeEscolhida); }
      catch (err) { falhar($('erroEquipe'), err.message); $('btnConfirmarEquipe').disabled = false; }
    };
    $('btnVoltarCodigo').onclick = () => mostrar('telaEntrada');
    mostrar('telaEquipe');
  }

  async function entrar(codigo, nome, equipe) {
    const r = await rpc('aovivo_entrar', { p_codigo: codigo, p_nome: nome, p_equipe: equipe });
    eu = { sessao_id: r.sessao_id, participante_id: r.participante_id, token: r.token, nome: r.nome, equipe: r.equipe, codigo };
    salvar(eu);
    if (codigoUrl !== codigo) history.replaceState(null, '', '?c=' + codigo);
    mostrar('telaJogo');
    conectar();
  }

  function sair() {
    fecharAmpliado();
    salvar(null); eu = null; estado = null; ultimaChave = '';
    if (canal) { sb.removeChannel(canal); canal = null; }
    clearInterval(timerPoll); clearInterval(timerRelogio);
    $('chipPontos').classList.add('oculto');
    $('rodape').innerHTML = '';
    mostrar('telaEntrada');
  }

  /* ---------- Conexão ao vivo ---------- */
  function conectar() {
    if (canal) sb.removeChannel(canal);
    canal = sb.channel('aovivo-' + eu.sessao_id)
      .on('broadcast', { event: 'estado' }, msg => { aplicarAviso(msg && msg.payload); buscar(true); })
      .subscribe(status => { canalOk = status === 'SUBSCRIBED'; });
    buscar();
    clearInterval(timerPoll);
    let ciclo = 0;
    timerPoll = setInterval(() => {
      ciclo++;
      if (!canalOk || ciclo % 4 === 0 || listaAoVivo()) buscar();
    }, 2500);
    clearInterval(timerRelogio);
    timerRelogio = setInterval(atualizarRelogio, 250);
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && eu) buscar(); });
  function listaAoVivo() {
    const a = estado && estado.atividade;
    return !!a && estado.fase === 'atividade' && (a.tipo === 'perguntas' || a.tipo === 'mural');
  }

  // slide novo direto do aviso: troca na hora, sem esperar a consulta (a consulta vem logo depois, para os pontos)
  function aplicarAviso(p) {
    if (!p || !estado || p.fase !== 'slide' || !p.atividade) return;
    if (Number(p.versao) <= Number(estado.versao || 0)) return;
    estado = Object.assign({}, estado, { fase: 'slide', atividade: p.atividade, extra: null, versao: p.versao,
      tela_preta: !!p.tela_preta, grupo_respostas: null });
    desenhar();
  }

  async function buscar(espalhar) {
    if (!eu) return;
    if (buscando) { pendente = true; return; }
    buscando = true;
    try {
      if (espalhar) await new Promise(r => setTimeout(r, Math.random() * 500));
      const e = await rpc('aovivo_estado', { p_sessao: eu.sessao_id, p_participante: eu.participante_id, p_token: eu.token });
      if (!e.eu) { toast('Você saiu da sala. Entre de novo.', true); sair(); return; }
      // resposta atrasada (de antes de uma troca rápida de slide) não volta a tela para trás
      if (estado && Number(e.versao) < Number(estado.versao || 0)) return;
      estado = e;
      desenhar();
    } catch (err) {
      if (/Sessão não encontrada/.test(err.message)) { sair(); return; }
    } finally {
      buscando = false;
      if (pendente) { pendente = false; buscar(); }
    }
  }

  /* ---------- Desenho ---------- */
  function desenharRodape() {
    if (!estado || !estado.eu) return;
    const e = estado, me = e.eu;
    const som = !somLigado ? '<button class="btn-som" id="btnSom" type="button">🔕 Som desligado</button>'
      : somPronto() ? '<button class="btn-som" id="btnSom" type="button">🔔 Som ligado</button>'
      : '<button class="btn-som atencao" id="btnSom" type="button">🔔 Toque para ativar o som</button>';
    const mail = me.identificado || e.plano ? '' : '<button class="btn-som' + (me.email ? ' ok' : '') + '" id="btnEmail" type="button">📩 ' + (me.email ? 'E-mail ✓' : 'Materiais por e-mail') + '</button>';
    const html = '<span>' + esc(me.nome) + '</span>' + (me.equipe
      ? '<span class="selo-equipe"><i style="background:' + corEquipe(e.equipes, me.equipe) + '"></i>' + esc(me.equipe) + '</span>' : '') + som + mail;
    if ($('rodape')._html !== html) { $('rodape').innerHTML = html; $('rodape')._html = html; }
  }

  $('rodape').addEventListener('click', ev => {
    if (ev.target.closest('#btnEmail')) return abrirEmail();
    if (!ev.target.closest('#btnSom')) return;
    prepararAudio();
    if (somLigado && !somPronto()) { setTimeout(() => { desenharRodape(); bip([[880, 0, 0.12]]); }, 60); return; }
    somLigado = !somLigado;
    try { localStorage.setItem('aovivo_som', somLigado ? '1' : '0'); } catch (e) {}
    setTimeout(() => { desenharRodape(); if (somLigado) bip([[880, 0, 0.12]]); }, 60);
  });

  // imagens dos slides: carrega antes (os próximos) e só troca a tela quando a nova já chegou
  const imagens = new Map();   // url → 'ok' | Promise
  function carregarImagem(url) {
    if (!url) return Promise.resolve();
    const j = imagens.get(url);
    if (j === 'ok') return Promise.resolve();
    if (j) return j;
    const pr = new Promise(ok => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { imagens.set(url, 'ok'); ok(); }); };
      im.onerror = () => { imagens.delete(url); ok(); };
      im.src = url;
    });
    imagens.set(url, pr);
    if (imagens.size > 80) imagens.delete(imagens.keys().next().value);
    return pr;
  }
  function precarregar(lista) { (lista || []).forEach(u => carregarImagem(u)); }
  let esperandoImagem = null;

  function desenhar() {
    const e = estado, me = e.eu, a = e.atividade;
    conferirFerramenta();
    if (a && a.proximas) setTimeout(() => precarregar(a.proximas), 50);
    // slide novo ainda carregando: segura a tela anterior por até 1,5 s (sem tela em branco)
    if (e.fase === 'slide' && a && a.imagem && a.celular !== false && imagens.get(a.imagem) !== 'ok') {
      const url = a.imagem;
      if (esperandoImagem !== url) {
        esperandoImagem = url;
        const pronto = () => { if (esperandoImagem === url) { esperandoImagem = null; imagens.set(url, 'ok'); if (estado && estado.atividade && estado.atividade.imagem === url) desenhar(); } };
        carregarImagem(url).then(pronto);
        setTimeout(pronto, 1500);
      }
      if (ultimaChave) return;   // na primeira vez desenha logo
    }
    $('chipPontos').textContent = me.pontos.toLocaleString('pt-BR') + ' pts';
    $('chipPontos').classList.remove('oculto');
    desenharRodape();

    if (e.fase !== 'slide') fecharAmpliado();
    else if (a && a.imagem) { const im = document.querySelector('.slide-ampliado img'); if (im && im.getAttribute('src') !== a.imagem) im.src = a.imagem; }

    const longo = a && (a.tipo === 'grupo' || a.tipo === 'ferramenta');
    const semContar = a && ['reacao', 'perguntas', 'mural', 'relampago'].includes(a.tipo);   // essas atualizam só um pedaço da tela
    const chave = [e.fase, a && a.id, a && a.iniciada_em, longo ? '' : a && a.tempo, semContar ? chaveExtra() : me.respostas, e.extra && e.extra.em, dicaVisivel(),
      a && a.tipo === 'grupo' ? assinaturaGrupo() : '', e.fase === 'encerrada' ? e.avaliacao : '', me.email, me.email_enviado, me.identificado,
      (me.pendentes || []).map(x => x.id + (x.depois ? 'd' : '')).join(','), grupoAtrasado() ? 'g' : '', ferr ? ferr.id + (ferr.visivel ? 'v' : '') : ''].join('|');
    if (chave === ultimaChave) { atualizarRelogio(); atualizarListaTextos(); return; }
    ultimaChave = chave;

    if (e.fase === 'atividade' && a && ultimaAtividadeVibrada !== a.id + a.iniciada_em) {
      ultimaAtividadeVibrada = a.id + a.iniciada_em;
      if (a.tipo !== 'grupo') fecharMaterial();
      alertaAtividade();
    }
    // a mentora encerrou: a plataforma já manda os e-mails; se em 20 s ainda não foi, o próprio celular pede de novo (nunca repete)
    if (e.fase === 'encerrada' && me.email && !me.email_enviado && !me.identificado && emailCobrado !== e.id) {
      emailCobrado = e.id;
      setTimeout(() => { if (estado && estado.fase === 'encerrada' && estado.eu && !estado.eu.email_enviado) pedirEnvioEmail(); }, 20000);
    }
    if (e.fase === 'encerrada' && e.avaliacao && avaliacaoAvisada !== e.id) {
      avaliacaoAvisada = e.id;
      alertaAtividade();
    }
    if (e.fase === 'slide' && a && a.a_seguir && ultimoAvisoSeguir !== a.id) {
      ultimoAvisoSeguir = a.id;
      avisoLeve();
    }

    const tela = $('telaJogo');
    const focoGrupo = document.activeElement && document.activeElement.id === 'campoGrupo';
    const html = {
      lobby: telaEspera,
      slide: telaSlide,
      atividade: telaAtividade,
      resultado: telaResultado,
      ranking: telaRanking,
      sorteio: telaSorteio,
      encerrada: telaFinal,
      intervalo: telaIntervalo
    }[e.fase];
    const focoTexto = document.activeElement && document.activeElement.id === 'campoTexto';
    tela.innerHTML = (dicaVisivel() ? dicaHTML() : '') + pendenciasHTML() + (html ? html() : '');
    ligarEventos();
    const cg = $('campoGrupo');
    if (cg) { cg.value = textoGrupo; if (focoGrupo) cg.focus(); }
    const ct = $('campoTexto');
    if (ct && textoLivre.k === chaveTexto()) { ct.value = textoLivre.v; if (focoTexto) { ct.focus(); try { ct.setSelectionRange(ct.value.length, ct.value.length); } catch (x) {} } }
    atualizarListaTextos(true);
    atualizarRelogio();

    if (e.fase === 'sorteio' && e.extra && confeteMostrado !== e.extra.em && sorteioRevelado() && souGanhador()) {
      confeteMostrado = e.extra.em;
      setTimeout(() => confete(4000), 300);
    }
    if (e.fase === 'resultado' && me.correta === true && confeteMostrado !== 'q' + a.id) {
      confeteMostrado = 'q' + a.id;
      confete(1800);
    }
  }

  /* Dica que aparece uma vez só, no celular */
  function dicaVisivel() {
    try { if (localStorage.getItem('aovivo_dica_v1')) return false; } catch (e) { return false; }
    return window.matchMedia && matchMedia('(pointer: coarse)').matches;
  }
  function dicaHTML() {
    const iphone = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    return '<div class="dica-celular"><b>📌 Dica rápida</b><p>Deixe esta página aberta. Quando começar uma atividade, o celular ' + (iphone ? 'apita e a tela pisca (o iPhone não deixa sites vibrarem)' : 'vibra e apita') + '.</p>' +
      '<p>Está assistindo a aula pelo celular também? Deixe esta página aberta numa aba e volte para ela quando a professora chamar uma atividade. O slide da aula também aparece aqui.</p>' +
      '<button class="btn btn-secundario btn-pequeno" id="btnDicaOk" type="button">Entendi</button></div>';
  }

  function nomeTipo(t) { return (window.AoVivo.TIPOS[t] || {}).nome || 'Atividade'; }

  /* ---------- Atividades novas (16/11/2026) ---------- */
  function chaveExtra() {
    const e = estado, a = e.atividade, me = e.eu;
    if (!a) return '';
    if (a.tipo === 'perguntas' || a.tipo === 'mural') return (a.etapa || '') + ':' + (e.textos || []).filter(x => x.meu).length;
    if (a.tipo === 'relampago' && e.fase === 'atividade') {
      const f = faseRelampago(a), minha = (me.relampago || []).find(x => x.q === f.q);
      return f.q + f.fase + ':' + JSON.stringify(minha || null) + (f.fase === 'fim' ? JSON.stringify(me.relampago || []) : '');
    }
    if (a.tipo === 'relampago') return JSON.stringify(me.relampago || []);
    return '';
  }
  function chaveTexto() { const a = estado && estado.atividade; return a ? a.id + ':' + (a.etapa || '') : ''; }

  function formTexto(rotulo, max, dica, linhas) {
    return '<form class="form-texto" id="formTexto"><textarea class="entrada" id="campoTexto" maxlength="' + max + '" rows="' + (linhas || 3) + '" placeholder="' + esc(rotulo) + '"></textarea>' +
      '<button class="btn btn-principal btn-bloco" type="submit">Enviar</button>' + (dica ? '<p class="dica">' + dica + '</p>' : '') + '</form>';
  }

  function telaReacao() {
    const a = estado.atividade;
    if (toquesDe !== a.id + a.iniciada_em) { toquesDe = a.id + a.iniciada_em; meusToques = estado.eu.respostas || 0; }
    return cabecalho('😮 Reações ao vivo') + '<div class="grade-reacoes">' + REACOES.map((x, i) => '<button class="btn-reacao" type="button" data-reacao="' + i + '">' + x + '</button>').join('') + '</div>' +
      '<p class="dica centro">Toque quantas vezes quiser: cada toque voa no telão.</p><div class="voo-aluno" id="vooAluno"></div>';
  }
  function reagir(i) {
    vibrar(12);
    const v = $('vooAluno');
    if (v) {
      const el = document.createElement('span');
      el.className = 'voa-aluno'; el.textContent = REACOES[i]; el.style.left = (8 + Math.random() * 80) + '%';
      v.appendChild(el); setTimeout(() => el.remove(), 1700);
    }
    if (meusToques >= 80 || !estado || !estado.atividade) return;
    meusToques++;
    rpc('aovivo_responder', { p_participante: eu.participante_id, p_token: eu.token, p_atividade: estado.atividade.id, p_valor: i }).catch(() => {});
  }

  function telaCheckin() {
    const me = estado.eu;
    if (me.respostas > 0) {
      const h = HUMORES[Number((me.valores || [])[0])] || HUMORES[2];
      return aguardando(h.e, 'Valeu!', 'Você está: <b>' + esc(h.t) + '</b>. Olhe na tela como a turma está chegando.');
    }
    return cabecalho('🌡️ Check-in') + '<div class="lista-humor">' + HUMORES.map((h, i) =>
      '<button class="btn-humor" type="button" data-humor="' + i + '"><span>' + h.e + '</span>' + esc(h.t) + '</button>').join('') + '</div>';
  }

  function telaCheckout() {
    const me = estado.eu;
    if (me.respostas > 0) return aguardando('🎒', 'Frase enviada!', '&ldquo;' + esc((me.valores || [])[0]) + '&rdquo;' +
      (me.email ? '<br><small>Ela vai junto no e-mail dos materiais.</small>' : ''));
    return cabecalho('🎒 Check-out') + formTexto('Numa frase: o que você leva desta aula?', 160, 'Ninguém vê o seu nome no telão.');
  }

  function telaPerguntas() {
    const a = estado.atividade, max = (a.config || {}).max || 3;
    const minhas = (estado.textos || []).filter(x => x.meu).length;
    return cabecalho('🙋 Mural de perguntas') +
      (minhas < max ? formTexto('Escreva a sua pergunta', 200, 'Ninguém vê o seu nome. Você pode mandar ' + (max - minhas) + (max - minhas === 1 ? ' pergunta.' : ' perguntas.'), 2)
        : '<p class="dica centro">Você já mandou as suas ' + max + ' perguntas. Agora curta as dos colegas que você também quer saber.</p>') +
      '<span class="etiqueta">Perguntas da turma · toque no ♥ das que você também quer saber</span><div class="lista-textos" id="listaTextos"></div>';
  }

  function telaMural() {
    const a = estado.atividade, c = a.config || {}, votar = a.etapa === 'votar';
    const minhas = (estado.textos || []).filter(x => x.meu).length, ideias = c.ideias || 2;
    if (votar) return cabecalho('💡 Mural de ideias · votação') +
      '<p class="dica">Toque na ⭐ das ideias que você acha melhores (até ' + (c.votos || 3) + ' votos). Não vale votar na própria. Tocou errado? Toque de novo para tirar.</p>' +
      '<p class="votos-usados" id="votosUsados"></p><div class="lista-textos" id="listaTextos"></div>';
    return cabecalho('💡 Mural de ideias') +
      (minhas < ideias ? formTexto('Escreva a sua ideia', 140, 'Você pode mandar ' + (ideias - minhas) + (ideias - minhas === 1 ? ' ideia.' : ' ideias.') + ' Depois a turma vota nas melhores.', 2)
        : '<p class="dica centro">Você já mandou as suas ' + ideias + (ideias === 1 ? ' ideia' : ' ideias') + '. Quando a votação abrir, você vota nas dos colegas.</p>') +
      '<span class="etiqueta">Ideias da turma</span><div class="lista-textos" id="listaTextos"></div>';
  }

  // a lista do mural e das perguntas muda sem redesenhar a tela (quem está escrevendo não perde o texto)
  function atualizarListaTextos(forcar) {
    const box = $('listaTextos');
    if (!box || !estado) return;
    const a = estado.atividade || {}, L = estado.textos || [], mural = a.tipo === 'mural', votar = mural && a.etapa === 'votar';
    const sig = JSON.stringify(L) + (votar ? 'v' : '');
    if (!forcar && box._sig === sig) return;
    box._sig = sig;
    const lista = mural && !votar ? L.slice().sort((x, y) => (y.meu - x.meu) || (x.id - y.id)) : mural ? L.slice().sort((x, y) => x.id - y.id) : L;
    box.innerHTML = lista.length ? lista.map(x => {
      const btn = !mural || votar
        ? '<button type="button" class="btn-curtir' + (x.curti ? ' ligado' : '') + '" data-curtir="' + x.id + '"' + (x.meu ? ' disabled' : '') + '>' + (mural ? '⭐' : '♥') + ' <b>' + x.n + '</b></button>' : '';
      return '<div class="item-texto' + (x.meu ? ' meu' : '') + (x.respondida ? ' respondida' : '') + '"><p>' + esc(x.texto) +
        (x.meu ? ' <small>' + (mural ? 'sua ideia' : 'sua') + '</small>' : '') + (x.respondida ? ' <small class="ok">✓ respondida</small>' : '') + '</p>' + btn + '</div>';
    }).join('') : '<p class="dica centro">' + (mural ? 'As ideias da turma aparecem aqui.' : 'As perguntas da turma aparecem aqui.') + '</p>';
    box.querySelectorAll('[data-curtir]').forEach(b => b.addEventListener('click', () => curtir(Number(b.dataset.curtir), b)));
    const vu = $('votosUsados');
    if (vu) { const usados = L.filter(x => x.curti).length, max = (a.config || {}).votos || 3; vu.textContent = 'Seus votos: ' + usados + ' de ' + max; vu.classList.toggle('cheio', usados >= max); }
  }
  async function curtir(id, b) {
    if (!estado || !estado.atividade) return;
    if (b) b.disabled = true;
    vibrar(15);
    try {
      await rpc('aovivo_responder', { p_participante: eu.participante_id, p_token: eu.token, p_atividade: estado.atividade.id, p_valor: { curte: String(id) } });
      const x = (estado.textos || []).find(t => t.id === id);
      if (x) { x.curti = !x.curti; x.n += x.curti ? 1 : -1; }
      atualizarListaTextos(true);
    } catch (err) { toast(err.message, true); if (b) b.disabled = false; }
    buscar();
  }

  function telaRelampago() {
    const a = estado.atividade, c = a.config || {}, me = estado.eu, f = faseRelampago(a);
    const minhas = me.relampago || [];
    if (f.fase === 'fim') {
      const certos = minhas.filter(x => x.certo).length;
      return aguardando('🏁', 'Fim da rodada!', 'Você acertou <b>' + certos + ' de ' + f.n + '</b>. O placar está na tela.');
    }
    const q = (c.perguntas || [])[f.q] || { pergunta: '', opcoes: [] }, minha = minhas.find(x => x.q === f.q);
    const topo = '<div class="cabecalho-atividade"><span class="etiqueta">🏁 Pergunta ' + (f.q + 1) + ' de ' + f.n + '</span><span class="relogio-aluno" id="relogioRl"></span></div>' +
      '<div class="rl-barra-aluno"><i id="barraRl"></i></div><p class="pergunta-aluno">' + esc(q.pergunta) + '</p>';
    if (f.fase === 'pergunta') {
      if (minha) return topo + aguardando('⚡', 'Resposta enviada!', 'Quanto mais rápido, mais pontos. Olhe a certa no telão.');
      return topo + '<div class="grade-quiz">' + (q.opcoes || []).map((o, i) => '<button class="btn-alternativa" data-rl="' + i + '" style="background:' + ALTERNATIVAS[i].cor + '">' +
        formaSVG(ALTERNATIVAS[i].forma) + '<span>' + esc(o) + '</span></button>').join('') + '</div>';
    }
    if (!minha) return topo + feedback('neutro', '⏰', 'Não deu tempo', 'Prepare-se: a próxima já vem!', null, '');
    if (minha.certo === true) return topo + feedback('certo', '🎯', 'Acertou!', 'Mandou bem!', '+' + minha.pontos, '');
    if (minha.certo === false) return topo + feedback('errado', '💪', 'Não foi dessa vez', 'Olhe a certa no telão. A próxima já vem!', null, '');
    return topo + aguardando('⏳', 'Conferindo...', 'Olhe para o telão.');
  }

  function telaIntervalo() {
    const x = estado.extra || {};
    return '<div class="espera intervalo-aluno"><div class="pulso"><span>☕</span></div><h2>Intervalo</h2>' +
      '<p class="hora-aula">Voltamos às ' + esc(horaDe(x.fim)) + '</p><div class="relogio-intervalo" id="relogioIntervalo"></div>' +
      '<p>Pode pegar um café. Deixe esta página aberta: o celular avisa quando for hora de voltar.</p></div>';
  }

  /* ---------- Exercício em grupo ---------- */
  function chaveGrupo(a) { return 'aovivo_grupo_' + a.id; }
  function meuGrupo(a) {
    const me = estado.eu, c = a.config || {}, modo = (c.grupos || {}).modo || 'escolher';
    if (modo === 'nenhum') return null;
    const lista = a.grupos || [];
    let g = lista.find(x => (x.membros || []).some(m => m.id === me.id));
    if (!g && modo === 'equipes' && me.equipe) g = lista.find(x => x.nome === me.equipe);
    if (g) return { n: g.n, nome: g.nome || 'Grupo ' + g.n, membros: (g.membros || []).filter(m => m.id !== me.id), fixo: true };
    let salvo = 0;
    try { salvo = Number(localStorage.getItem(chaveGrupo(a))) || 0; } catch (e) {}
    if (salvo) { const x = lista.find(z => z.n === salvo); return { n: salvo, nome: x ? x.nome || 'Grupo ' + salvo : 'Grupo ' + salvo, membros: [], fixo: false }; }
    return null;
  }
  function respostaDoGrupo(n) { return (estado.grupo_respostas || []).find(x => x.grupo === n) || null; }
  function assinaturaGrupo() {
    const a = estado.atividade;
    if (!a || a.tipo !== 'grupo') return '';
    const g = meuGrupo(a);
    const r = g ? respostaDoGrupo(g.n) : null;
    return (g ? g.n + ':' + g.membros.map(m => m.id).join(',') : '-') + '|' + (r ? r.em : '');
  }

  function telaGrupo() {
    const a = estado.atividade, c = a.config || {}, modo = (c.grupos || {}).modo || 'escolher';
    const comResp = !(c.resposta && c.resposta.ligada === false) && modo !== 'nenhum';
    const g = meuGrupo(a);
    let html = '<div class="cabecalho-atividade"><span class="etiqueta">👥 Exercício em grupo · ' + a.numero + ' de ' + a.total + '</span>' +
      (a.tempo > 0 ? '<span class="relogio-aluno longo" id="relogio"></span>' : '') + '</div>' +
      '<p class="pergunta-aluno">' + esc(a.pergunta) + '</p>' +
      '<div class="aviso-tempo oculto" id="avisoTempo">⏰ Tempo! Voltem para a sala principal.</div>';
    if (modo !== 'nenhum') {
      if (g) {
        html += '<div class="meu-grupo"><span>Seu grupo</span><b>' + esc(g.nome) + '</b>' +
          (g.membros.length ? '<small>com ' + g.membros.map(m => esc(m.nome)).join(', ') + '</small>' : '') +
          (!g.fixo ? '<button class="link-trocar" type="button" id="btnTrocarGrupo">trocar</button>' : '') + '</div>';
      } else {
        const lista = a.grupos && a.grupos.length ? a.grupos.map(x => [x.n, x.nome || 'Grupo ' + x.n])
          : Array.from({ length: (c.grupos || {}).quantos || 6 }, (_, i) => [i + 1, String(i + 1)]);
        html += '<div class="escolher-grupo"><p><b>' + (a.grupos && a.grupos.length ? 'Você chegou depois do sorteio. Em qual grupo você está?' : 'Qual é o número do seu grupo ou da sua sala?') + '</b></p>' +
          '<div class="grade-grupos' + (a.grupos && a.grupos.length ? ' com-nomes' : '') + '">' + lista.map(([n, t]) => '<button type="button" class="btn-grupo" data-grupo="' + n + '">' + esc(t) + '</button>').join('') + '</div></div>';
      }
    }
    html += '<ol class="passos-aluno">' + (c.passos || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>';
    if (c.entrega) html += '<div class="entrega-aluno"><b>O que o grupo leva de volta</b><span>' + esc(c.entrega) + '</span></div>';
    html += botoesMateriais(materiaisDe(a, g), modo !== 'nenhum' && !g && (c.materiais || []).some(m => m.grupo));
    if (comResp && g) {
      const r = respostaDoGrupo(g.n);
      html += (r ? '<div class="resp-enviada"><span class="etiqueta">✅ Resposta do grupo enviada</span><p>' + esc(r.texto) + '</p><small>por ' + esc(r.nome) + '</small></div>' : '') +
        '<form class="form-grupo" id="formGrupo"><label for="campoGrupo">' + esc((c.resposta && c.resposta.pergunta) || (r ? 'Quer mudar a resposta do grupo?' : 'Resposta do grupo')) + '</label>' +
        '<textarea class="entrada" id="campoGrupo" maxlength="600" rows="4" placeholder="' + (r ? 'Escreva de novo para trocar a resposta' : 'Um de vocês escreve aqui o que o grupo combinou') + '"></textarea>' +
        '<button class="btn btn-principal btn-bloco" type="submit">' + (r ? 'Trocar a resposta do grupo' : 'Enviar a resposta do grupo') + '</button>' +
        '<p class="dica">Só uma pessoa do grupo precisa mandar. A resposta aparece no telão quando a professora mostrar.</p></form>';
    } else if (comResp) {
      html += '<p class="dica centro">Escolha o seu grupo para mandar a resposta do grupo.</p>';
    }
    return html;
  }

  /* ---------- Ferramenta da plataforma ---------- */
  function telaFerramenta() {
    const a = estado.atividade, c = a.config || {}, me = estado.eu;
    const vals = (me.valores || []).map(String);
    const abriu = vals.includes('abriu'), terminou = vals.includes('terminou'), depois = vals.includes('depois');
    const aqui = !!(ferr && ferr.id === a.id);
    let corpo;
    if (terminou) {
      corpo = '<div class="feedback certo" style="padding:18px"><div class="emoji">✅</div><h2>Valeu!</h2><p>Você terminou a ferramenta. O seu resultado fica com você.</p></div>' +
        (aqui ? '<button class="btn btn-secundario btn-bloco" type="button" data-abrir-atual>Ver a ferramenta de novo</button>' : '');
    } else if (depois && !aqui) {
      corpo = '<div class="feedback neutro" style="padding:18px"><div class="emoji">🔖</div><h2>Combinado! Ficou para depois.</h2>' +
        '<p>Ela fica guardada aqui no celular' + (me.email || me.identificado ? ' e o link vai no e-mail dos materiais' : '') + '. Enquanto isso, acompanhe a aula por aqui.</p></div>' +
        '<button class="btn btn-principal btn-bloco" type="button" data-abrir-atual>Fazer agora</button>';
    } else {
      corpo = '<button class="btn btn-principal btn-bloco" type="button" data-abrir-atual>' + (aqui ? 'Continuar a ferramenta' : abriu ? 'Abrir de novo' : 'Abrir a ferramenta') + '</button>' +
        (abriu ? '<button class="btn btn-secundario btn-bloco" id="btnTerminei" type="button">Terminei ✓</button>' : '') +
        (depois ? '' : '<button class="btn btn-secundario btn-bloco" id="btnDepois" type="button">Fazer depois</button>') +
        '<p class="dica centro">' + (abreAqui(c.url) ? 'A ferramenta abre aqui mesmo, por cima da aula. Dá para voltar para a aula e terminar depois, sem perder nada.'
          : 'Esta ferramenta é de outro site e abre numa nova aba. Quando terminar, volte para esta aba.') + '</p>';
    }
    return '<div class="cabecalho-atividade"><span class="etiqueta">🧭 Ferramenta · ' + a.numero + ' de ' + a.total + '</span>' +
      (a.tempo > 0 ? '<span class="relogio-aluno longo" id="relogio"></span>' : '') + '</div>' +
      '<div class="aviso-tempo oculto" id="avisoTempo">⏰ O tempo acabou. Se ainda não terminou, toque em "Fazer depois" e termine com calma.</div>' +
      '<div class="ferr-aluno"><div class="ferr-icone">🧭</div><h2>' + esc(a.pergunta) + '</h2>' +
      (terminou || (depois && !aqui) ? '' : '<p>' + (c.instrucao ? esc(c.instrucao) : 'Toque em "Abrir a ferramenta" e faça com calma. Se não der agora, toque em "Fazer depois": ela fica guardada para você.') + '</p>') +
      corpo + '</div>';
  }

  /* ---------- Ferramenta DENTRO da aula (pedido da Juliana, 16/11/2026: "não pode abrir em outra aba") ----------
     Abre numa camada por cima da aula, na mesma tela. "‹ Voltar para a aula e terminar depois" (texto dela, 16/11) esconde a camada,
     marca 'depois' (o link vai no e-mail dos materiais) e guarda a ferramenta do jeito que
     estava (continua de onde parou enquanto esta página estiver aberta). Quando a aula segue, aparece o aviso e, em 10 segundos,
     o celular volta sozinho para a aula ("Continuar aqui" fica). "Fazer depois" guarda para mais tarde (aparece no alto da tela
     e o link vai no e-mail dos materiais). Só as ferramentas da plataforma abrem aqui: outros sites não deixam abrir dentro. */
  const NA_MESMA_TELA = /^https:\/\/plataforma\.mentorei\.com\.br\/ferramentas\//i;
  let ferr = null;   // { id, url, titulo, el, visivel, base, avisado, timer, resta }
  function abreAqui(url) { return NA_MESMA_TELA.test(String(url || '')); }
  function urlNaAula(url) { return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'aovivo=1'; }
  function chaveDaAula() {
    if (!estado) return '';
    const a = estado.atividade;
    return estado.fase + '|' + (estado.fase === 'atividade' && a ? a.id + a.iniciada_em : '');
  }
  function valoresDe(id) {
    const me = (estado && estado.eu) || {};
    return estado && estado.atividade && estado.atividade.id === id ? (me.valores || []).map(String) : [];
  }
  function abrirFerramenta(id, url, titulo) {
    if (!url) return;
    if (estado && estado.fase === 'atividade' && estado.atividade && estado.atividade.id === id && !valoresDe(id).includes('abriu')) responder('abriu');
    else if (!(ferr && ferr.id === id)) responder('abriu', id);
    if (!abreAqui(url)) { window.open(url, '_blank', 'noopener'); return; }
    if (ferr && ferr.id !== id) { ferr.el.remove(); ferr = null; }
    if (!ferr) {
      const el = document.createElement('div');
      el.className = 'ferr-camada';
      el.setAttribute('role', 'dialog');
      el.innerHTML = '<div class="ferr-barra"><button type="button" class="ferr-voltar" data-f="voltar">‹ Voltar para a aula e terminar depois</button><span class="ferr-nome"></span></div>' +
        '<div class="ferr-aviso oculto" role="alert"><p><b class="ferr-aviso-tit"></b><span class="ferr-aviso-txt"></span></p>' +
        '<div class="ferr-aviso-botoes"><button type="button" class="btn btn-principal" data-f="voltar">Voltar para a aula</button>' +
        '<button type="button" class="btn btn-secundario" data-f="ficar">Continuar aqui</button></div></div>' +
        '<div class="ferr-moldura"><div class="ferr-carregando"><span class="girando"></span>Abrindo a ferramenta…</div><iframe allow="clipboard-write"></iframe></div>' +
        '<div class="ferr-rodape">' +
        '<button type="button" class="btn btn-principal" data-f="terminei">Terminei ✓</button></div>';
      el.querySelector('.ferr-nome').textContent = titulo || 'Ferramenta';
      const fr = el.querySelector('iframe');
      fr.title = titulo || 'Ferramenta';
      fr.addEventListener('load', () => { const c = el.querySelector('.ferr-carregando'); if (c) c.remove(); });
      fr.src = urlNaAula(url);
      el.addEventListener('click', ev => { const b = ev.target.closest('[data-f]'); if (b) acaoFerramenta(b.dataset.f); });
      document.body.appendChild(el);
      ferr = { id, url, titulo, el, visivel: false };
    }
    mostrarFerramenta();
  }
  function mostrarFerramenta() {
    ferr.visivel = true;
    ferr.base = chaveDaAula();
    ferr.avisado = '';
    fecharAvisoFerramenta();
    ferr.el.classList.add('aberta');
    document.documentElement.classList.add('com-ferramenta');
    try { if (!(history.state && history.state.ferr)) history.pushState({ ferr: 1 }, ''); } catch (x) {}
  }
  function esconderFerramenta() {
    if (!ferr || !ferr.visivel) return;
    ferr.visivel = false;
    fecharAvisoFerramenta();
    ferr.el.classList.remove('aberta');
    document.documentElement.classList.remove('com-ferramenta');
    try { if (history.state && history.state.ferr) history.back(); } catch (x) {}
    ultimaChave = '';
    if (estado) desenhar();
  }
  // o botão "voltar" do celular fecha a ferramenta (e não sai da aula)
  window.addEventListener('popstate', () => { if (ferr && ferr.visivel) esconderFerramenta(); });
  function acaoFerramenta(f) {
    if (!ferr) return;
    const id = ferr.id;
    if (f === 'voltar') {
      // voltar = guardar para terminar depois (o que já fez fica do jeito que estava)
      esconderFerramenta();
      responder('depois', id);
      toast('Combinado! Nada se perdeu. Termine depois em "Continuar a ferramenta", no alto da tela.');
    } else if (f === 'ficar') {
      fecharAvisoFerramenta();
      ferr.base = chaveDaAula();
    } else if (f === 'terminei') {
      responder('terminou', id).then(ok => {
        if (!ok) return;
        esconderFerramenta();
        toast('Valeu! Ferramenta terminada.');
      });
    }
  }
  function fecharAvisoFerramenta() {
    if (!ferr) return;
    clearInterval(ferr.timer); ferr.timer = null;
    const av = ferr.el.querySelector('.ferr-aviso');
    if (av) av.classList.add('oculto');
  }
  // a aula seguiu enquanto a pessoa está na ferramenta: avisa e volta sozinho para a aula em 10 s
  function conferirFerramenta() {
    if (!ferr || !ferr.visivel || !estado) return;
    const k = chaveDaAula();
    if (k === ferr.base || k === ferr.avisado) return;
    ferr.avisado = k;
    const nova = estado.fase === 'atividade' && estado.atividade && estado.atividade.id !== ferr.id;
    const pausa = estado.fase === 'intervalo';
    const tit = nova ? 'Começou uma atividade nova na aula!' : pausa ? 'A aula entrou no intervalo.' : estado.fase === 'encerrada' ? 'A aula terminou.' : 'A aula seguiu.';
    const av = ferr.el.querySelector('.ferr-aviso');
    av.querySelector('.ferr-aviso-tit').textContent = tit + ' ';
    const txt = av.querySelector('.ferr-aviso-txt');
    av.classList.remove('oculto');
    clearInterval(ferr.timer); ferr.timer = null;
    if (nova) alertaAtividade(); else avisoLeve();
    if (pausa) { txt.textContent = 'Aproveite para terminar com calma.'; return; }
    ferr.resta = 10;
    const escrever = () => { txt.textContent = 'Voltando para a aula em ' + ferr.resta + ' s. A ferramenta fica guardada.'; };
    escrever();
    ferr.timer = setInterval(() => {
      if (!ferr) return;
      ferr.resta -= 1;
      if (ferr.resta > 0) return escrever();
      esconderFerramenta();
      toast('Você voltou para a aula. A ferramenta ficou guardada: toque em "Continuar a ferramenta" quando quiser.');
    }, 1000);
  }

  // A aula seguiu, mas quem estava no meio termina (pedido da Juliana, 16/11/2026)
  function grupoAtrasado() {
    if (!grupoDoTexto || !textoGrupo.trim() || !estado) return null;
    const a = estado.atividade;
    if (a && a.id === grupoDoTexto.atividade && estado.fase === 'atividade') return null;
    return grupoDoTexto;
  }
  function pendenciasHTML() {
    const me = estado.eu || {}, lista = me.pendentes || [], g = grupoAtrasado();
    let h = '';
    if (g) h += '<div class="pendente"><span class="ic">✍️</span><div><b>Você estava escrevendo a resposta do grupo' + (g.titulo ? ' de "' + esc(g.titulo) + '"' : '') + '.</b>' +
      '<p>A aula seguiu, mas ainda dá para mandar.</p><div class="acoes-pendente"><button class="btn btn-principal" id="btnEnviarGrupoAtrasado" type="button">Enviar a resposta do grupo</button>' +
      '<button class="btn btn-secundario" id="btnDescartarGrupo" type="button">Descartar</button></div></div></div>';
    lista.forEach(x => {
      const aqui = !!(ferr && ferr.id === x.id);
      const tit = x.depois && !aqui ? 'Para fazer depois: "' + esc(x.pergunta) + '"' : 'Ferramenta "' + esc(x.pergunta) + '" em aberto';
      const sub = aqui ? 'Está guardada do jeito que você deixou.' : x.depois ? 'Faça quando quiser, com calma.' : 'Termine com calma e depois toque em "Terminei".';
      h += '<div class="pendente' + (x.depois && !aqui ? ' leve' : '') + '"><span class="ic">' + (x.depois && !aqui ? '🔖' : '🧭') + '</span><div><b>' + tit + '</b><p>' + sub + '</p>' +
        '<div class="acoes-pendente">' + (x.url ? '<button class="btn btn-principal" type="button" data-abrir-ferr="' + esc(x.id) + '">' + (aqui ? 'Continuar a ferramenta' : x.depois ? 'Fazer agora' : 'Abrir de novo') + '</button>' : '') +
        '<button class="btn btn-secundario" type="button" data-terminei="' + esc(x.id) + '">Terminei ✓</button></div></div></div>';
    });
    return h;
  }

  function telaSlide() {
    const a = estado.atividade;
    const topo = '<span class="etiqueta">Na tela agora · Slide ' + a.numero + '</span>';
    const mostrar = a.celular !== false && a.imagem;
    const corpo = mostrar
      ? '<button class="slide-aluno" id="btnSlide" type="button" aria-label="Ampliar o slide"><img src="' + esc(a.imagem) + '" alt="Slide ' + a.numero + ' da aula"></button>' +
        '<p class="dica centro">Toque no slide para ampliar. Gire o celular para ver maior.</p>'
      : '<div class="espera"><div class="pulso"><span>🖥️</span></div><h2>Acompanhe pela tela da aula</h2><p>Quando tiver atividade, ela aparece aqui sozinha.</p></div>';
    const aviso = a.a_seguir
      ? '<div class="aviso-seguir"><span>🔔</span><p><b>Daqui a pouco: ' + nomeTipo(a.a_seguir.tipo).toLowerCase() + '.</b> Deixe o celular por perto.</p></div>'
      : (mostrar ? '<p class="dica centro">Quando tiver atividade, ela aparece aqui sozinha.</p>' : '');
    return '<div class="tela-slide">' + topo + corpo + botoesMateriais(materiaisDe(a, null), false) + aviso + '</div>';
  }

  /* ---------- Material em PDF: abre aqui dentro, sem baixar ---------- */
  function materiaisDe(a, g) {
    const c = a.config || {};
    const lista = (a.materiais || c.materiais || []).slice();
    if (c.pdf && !lista.some(m => m.pdf === c.pdf)) lista.unshift({ pdf: c.pdf, nome: c.nome_pdf || 'Instruções', grupo: null });
    return lista.filter(m => m && m.pdf && (!m.grupo || (g && Number(m.grupo) === Number(g.n))));
  }
  function botoesMateriais(lista, faltaGrupo) {
    let h = '';
    if (lista.length) h += '<div class="materiais-aluno">' + lista.map(m =>
      '<button class="btn btn-secundario btn-bloco btn-material" type="button" data-material="' + esc(m.pdf) + '" data-nome="' + esc(m.nome || 'Material') + '"><span>📄 ' + esc(m.nome || 'Material') + '</span><small>Abrir ›</small></button>').join('') + '</div>';
    if (faltaGrupo) h += '<p class="dica centro">Escolha o seu grupo para ver o material do seu grupo.</p>';
    return h;
  }

  let pdfjs = null;
  async function carregarPdfjs() {
    if (pdfjs) return pdfjs;
    pdfjs = await import(new URL('js/vendor/pdf.min.mjs', location.href).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('js/vendor/pdf.worker.min.mjs', location.href).href;
    return pdfjs;
  }
  let leitura = null;   // { url, doc, zoom }
  function fecharMaterial() {
    document.querySelectorAll('.leitor-pdf').forEach(x => x.remove());
    document.body.classList.remove('lendo');
    if (leitura && leitura.doc) try { leitura.doc.destroy(); } catch (e) {}
    leitura = null;
  }
  async function abrirMaterial(url, nome) {
    fecharMaterial();
    const o = document.createElement('div');
    o.className = 'leitor-pdf';
    o.innerHTML = '<div class="leitor-topo"><b>' + esc(nome) + '</b><span class="espaco"></span>' +
      '<button type="button" class="leitor-btn" data-zoom="-1" aria-label="Diminuir">A−</button><button type="button" class="leitor-btn" data-zoom="1" aria-label="Aumentar">A+</button>' +
      '<button type="button" class="leitor-btn leitor-fechar" data-fechar-leitor>✕ Fechar</button></div>' +
      '<div class="leitor-corpo"><div class="leitor-paginas"><p class="leitor-msg">Abrindo o material...</p></div></div>';
    document.body.appendChild(o);
    document.body.classList.add('lendo');
    const minha = leitura = { url, doc: null, zoom: 1 };
    const pags = o.querySelector('.leitor-paginas');
    o.querySelector('[data-fechar-leitor]').addEventListener('click', fecharMaterial);
    o.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
      minha.zoom = Math.max(1, Math.min(2.5, minha.zoom + Number(b.dataset.zoom) * 0.5));
      pags.style.width = (minha.zoom * 100) + '%';
    }));
    try {
      const lib = await carregarPdfjs();
      const doc = await lib.getDocument({ url, isEvalSupported: false }).promise;
      if (leitura !== minha) { doc.destroy(); return; }
      minha.doc = doc;
      pags.innerHTML = '';
      const largura = Math.min(1500, Math.round(Math.min(window.innerWidth, 900) * Math.min(window.devicePixelRatio || 1, 2) * 1.5));
      for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
        if (leitura !== minha) return;
        const pag = await doc.getPage(i);
        const vp1 = pag.getViewport({ scale: 1 });
        const vp = pag.getViewport({ scale: largura / vp1.width });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        c.className = 'leitor-pagina';
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        pags.appendChild(c);
        await pag.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise;
        pag.cleanup();
      }
      if (doc.numPages > 40) pags.insertAdjacentHTML('beforeend', '<p class="leitor-msg">O material tem ' + doc.numPages + ' páginas: aqui aparecem as 40 primeiras.</p>');
    } catch (e) {
      try { console.error('Material não abriu:', e && e.message); } catch (x) {}
      if (leitura === minha) pags.innerHTML = '<p class="leitor-msg">Não consegui abrir o material agora. Toque em ✕ Fechar e tente de novo.</p>';
    }
  }

  function abrirAmpliado(src) {
    fecharAmpliado();
    const o = document.createElement('div');
    o.className = 'slide-ampliado';
    o.innerHTML = '<img alt="Slide ampliado"><span class="fechar-ampliado">Toque para fechar</span>';
    o.querySelector('img').src = src;
    o.addEventListener('click', fecharAmpliado);
    document.body.appendChild(o);
  }
  function fecharAmpliado() { document.querySelectorAll('.slide-ampliado').forEach(x => x.remove()); }

  function telaEspera() {
    return '<div class="espera"><div class="pulso"><span>👀</span></div>' +
      '<h2>Você está dentro, ' + esc(primeiroNome(estado.eu.nome)) + '!</h2>' +
      (!estado.comecou_em && estado.inicio ? '<p class="hora-aula">🕑 A aula começa ' + esc(quandoComeca(estado.inicio)) + '</p>' : '') +
      '<p>' + (estado.comecou_em ? 'Olhe para a tela da aula.<br>' : 'Fique por aqui: quando a aula começar, os slides e as atividades aparecem sozinhos.<br>') +
      (estado.comecou_em ? 'A próxima atividade aparece aqui sozinha.' : '') + '</p></div>' + caixaEmail(false);
  }

  /* ---------- Materiais da aula por e-mail (para quem não entrou pela plataforma) ---------- */
  function caixaEmail(fim) {
    const me = estado && estado.eu;
    if (!me || me.identificado || estado.plano) return '';   // aula de educador de fora da Mentorei: sem e-mail
    if (me.email) {
      const txt = me.email_enviado ? 'Os materiais foram para <b>' + esc(me.email) + '</b>. Não chegou? Olhe também o spam e a aba Promoções.'
        : fim ? 'Mandando os materiais para <b>' + esc(me.email) + '</b>. Chega em alguns minutos.'
        : 'Combinado! Quando a aula terminar, os materiais vão para <b>' + esc(me.email) + '</b>.';
      return '<div class="caixa-email feito"><span class="etiqueta">📩 Materiais da aula</span><p>' + txt + '</p>' +
        '<button class="btn-link" type="button" data-email>Trocar o e-mail</button></div>';
    }
    return '<div class="caixa-email"><span class="etiqueta">📩 Materiais da aula</span><h2>' + (fim ? 'Quer os materiais no seu e-mail?' : 'Quer receber os materiais desta aula?') + '</h2>' +
      '<p>Os PDFs da aula e o que você fez aqui (palavras, acertos, a resposta do seu grupo) chegam no seu e-mail' + (fim ? '.' : ' quando a aula terminar.') + '</p>' +
      '<button class="btn btn-principal btn-bloco" type="button" data-email>Quero receber por e-mail</button></div>';
  }
  function fecharEmail() { document.querySelectorAll('.janela-email').forEach(x => x.remove()); }
  function abrirEmail() {
    if (!estado || !estado.eu || estado.eu.identificado) return;
    fecharEmail();
    const me = estado.eu, fim = estado.fase === 'encerrada';
    const o = document.createElement('div');
    o.className = 'janela-email';
    o.innerHTML = '<form class="janela-email-caixa" novalidate>' +
      '<h2>📩 Materiais da aula no seu e&#8209;mail</h2>' +
      '<p class="dica">' + (fim ? 'Mandamos agora:' : 'Quando a aula terminar, mandamos:') + ' os PDFs da aula, o que você fez aqui (palavras, acertos, a resposta do seu grupo) e os links das ferramentas usadas.</p>' +
      '<div class="campo"><label for="campoEmail">Seu e-mail</label>' +
      '<input id="campoEmail" class="entrada" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="160" placeholder="nome@exemplo.com.br" value="' + esc(me.email || '') + '"></div>' +
      '<label class="marcar-email"><input type="checkbox" id="campoConteudos"' + (me.quer_conteudos ? ' checked' : '') + '>' +
      '<span>Quero receber também conteúdos e ferramentas práticas da Mentorei. Dá para sair quando quiser.</span></label>' +
      '<div class="aviso oculto" id="erroEmail"></div>' +
      '<button class="btn btn-principal btn-bloco" type="submit" id="btnMandarEmail">' + (fim ? 'Mandar para o meu e-mail' : 'Combinado, quero receber') + '</button>' +
      '<button class="btn btn-secundario btn-bloco" type="button" data-fechar-email>Agora não</button>' +
      '<p class="dica centro peq">A Mentorei usa o seu e-mail só para mandar os materiais desta aula' + ' e, se você marcar a caixinha, os conteúdos.</p></form>';
    document.body.appendChild(o);
    const f = o.querySelector('form'), erro = o.querySelector('#erroEmail'), btn = o.querySelector('#btnMandarEmail');
    o.addEventListener('click', ev => { if (ev.target === o || ev.target.closest('[data-fechar-email]')) fecharEmail(); });
    setTimeout(() => { const c = o.querySelector('#campoEmail'); if (c && !c.value) c.focus(); }, 80);
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const email = o.querySelector('#campoEmail').value.trim().toLowerCase();
      const conteudos = o.querySelector('#campoConteudos').checked;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { erro.textContent = 'Confira o e-mail: falta algum pedaço (exemplo: nome@empresa.com.br).'; erro.classList.remove('oculto'); return; }
      btn.disabled = true; erro.classList.add('oculto');
      try {
        const r = await rpc('aovivo_pedir_email', { p_sessao: eu.sessao_id, p_participante: eu.participante_id, p_token: eu.token, p_email: email, p_conteudos: conteudos });
        if (estado.eu.email !== email) estado.eu.email_enviado = false;
        estado.eu.email = email; estado.eu.quer_conteudos = conteudos;
        fecharEmail();
        if (r && r.encerrada) {
          pedirEnvioEmail();
          toast('Pronto! Os materiais estão a caminho do seu e-mail.');
        } else toast('Combinado! Quando a aula terminar, os materiais vão para o seu e-mail.');
        ultimaChave = ''; desenhar();
      } catch (e) {
        btn.disabled = false;
        erro.textContent = e.message || 'Não deu certo agora. Tente de novo.'; erro.classList.remove('oculto');
      }
    });
  }
  // com a aula encerrada, pede para a plataforma mandar já (e confere depois se foi)
  function pedirEnvioEmail() {
    fetch('/api/aovivo-email', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessao: eu.sessao_id, participante: eu.participante_id, token: eu.token }) }).catch(() => {});
    [10000, 25000, 60000].forEach(t => setTimeout(() => { if (estado && estado.fase === 'encerrada' && estado.eu && !estado.eu.email_enviado) buscar(); }, t));
  }

  function cabecalho(tipoTxt) {
    const a = estado.atividade;
    return '<div class="cabecalho-atividade"><span class="etiqueta">' + tipoTxt + ' · ' + a.numero + ' de ' + a.total + '</span>' +
      (a.tempo > 0 ? '<span class="relogio-aluno' + (a.tempo >= 100 ? ' longo' : '') + '" id="relogio"></span>' : '') + '</div>' +
      (a.tempo > 0 && a.tipo !== 'quiz' ? '<div class="aviso-tempo oculto" id="avisoTempo">⏰ O tempo acabou, mas ainda dá para responder. Responda agora!</div>' : '') +
      '<p class="pergunta-aluno">' + esc(a.pergunta) + '</p>';
  }

  function tempoRestante() {
    const a = estado && estado.atividade;
    if (!a || !a.tempo) return null;
    const fim = Date.parse(a.iniciada_em) + a.tempo * 1000;
    return Math.max(0, Math.ceil((fim - agoraServidor()) / 1000));
  }

  function telaAtividade() {
    const a = estado.atividade, me = estado.eu;
    if (a.tipo === 'grupo') return telaGrupo();
    if (a.tipo === 'ferramenta') return telaFerramenta();
    if (a.tipo === 'reacao') return telaReacao();
    if (a.tipo === 'checkin') return telaCheckin();
    if (a.tipo === 'checkout') return telaCheckout();
    if (a.tipo === 'perguntas') return telaPerguntas();
    if (a.tipo === 'mural') return telaMural();
    if (a.tipo === 'relampago') return telaRelampago();
    const acabou = a.tempo > 0 && tempoRestante() === 0;
    if (a.tipo === 'quiz') {
      if (me.respostas > 0) return aguardando('⚡', 'Resposta enviada!', 'Quanto mais rápido, mais pontos. Aguarde o resultado.');
      if (acabou) return aguardando('⏰', 'O tempo acabou', 'Fique de olho na próxima pergunta.');
      return cabecalho('Quiz') + '<div class="grade-quiz">' + a.opcoes.map((o, i) =>
        '<button class="btn-alternativa" data-i="' + i + '" style="background:' + ALTERNATIVAS[i].cor + '">' +
        formaSVG(ALTERNATIVAS[i].forma) + '<span>' + esc(o) + '</span></button>').join('') + '</div>';
    }
    if (a.tipo === 'votacao') {
      if (me.respostas > 0) {
        const v = me.valores[0];
        return aguardando('🗳️', 'Voto registrado!', 'Você votou em <b>' + esc(a.opcoes[v]) + '</b>. Aguarde o resultado.');
      }
      const entreEquipes = a.config && a.config.entre_equipes;
      return cabecalho('Votação') + '<div class="lista-opcoes">' + a.opcoes.map((o, i) => {
        const propria = entreEquipes && o === me.equipe;
        return '<button class="btn-opcao" data-i="' + i + '"' + (propria ? ' disabled' : '') + '>' +
          (entreEquipes ? '<i style="background:' + corEquipe(estado.equipes, o) + '"></i>' : '') + esc(o) +
          (propria ? '<small>sua equipe</small>' : '') + '</button>';
      }).join('') + '</div>' + (entreEquipes ? '<p class="dica" style="text-align:center">Não vale votar na própria equipe 😉</p>' : '');
    }
    if (a.tipo === 'escala') {
      if (me.respostas > 0) return aguardando('✅', 'Resposta enviada!', 'Você marcou <b>' + esc(me.valores[0]) + '</b>. Aguarde o resultado.');
      const c = a.config || {}, max = c.max || 10;
      let b = '';
      for (let n = 0; n <= max; n++) b += '<button class="btn-nota" data-v="' + n + '">' + n + '</button>';
      return cabecalho('Escala') + '<div class="grade-escala">' + b + '</div>' +
        ((c.rotulo_min || c.rotulo_max) ? '<div class="rotulos-escala"><span>0 = ' + esc(c.rotulo_min) + '</span><span>' + max + ' = ' + esc(c.rotulo_max) + '</span></div>' : '');
    }
    // nuvem
    const max = (a.config && a.config.max_respostas) || 3;
    const minhas = (me.valores || []).map(v => '<span>' + esc(v) + '</span>').join('');
    if (me.respostas >= max) return aguardando('☁️', 'Palavras enviadas!', '<div class="minhas-palavras" style="justify-content:center;margin-top:12px">' + minhas + '</div>');
    const faltam = max - me.respostas;
    return cabecalho('Nuvem de palavras') +
      '<form class="envio-nuvem" id="formNuvem"><input class="entrada" id="campoPalavra" maxlength="30" autocomplete="off" placeholder="Sua palavra" enterkeyhint="send">' +
      '<button class="btn btn-principal" type="submit">Enviar</button></form>' +
      '<p class="dica">Você pode mandar mais ' + faltam + (faltam === 1 ? ' palavra.' : ' palavras.') + ' Respostas curtas aparecem melhor.</p>' +
      (minhas ? '<div class="minhas-palavras">' + minhas + '</div>' : '');
  }

  function aguardando(emoji, titulo, texto) {
    return '<div class="espera"><div class="pulso"><span>' + emoji + '</span></div><h2>' + titulo + '</h2><p>' + texto + '</p></div>';
  }

  function telaResultado() {
    const a = estado.atividade, me = estado.eu, x = estado.extra || {};
    if (a.tipo === 'grupo') {
      const g = meuGrupo(a);
      const r = g ? (x.grupos || []).find(z => z.grupo === g.n) : null;
      return feedback('neutro', '👥', 'Exercício encerrado', r ? 'A resposta do seu grupo:<br><b>' + esc(r.texto) + '</b>' : 'Olhe as respostas dos grupos na tela da aula.', null, '');
    }
    if (a.tipo === 'ferramenta') {
      const terminou = (me.valores || []).map(String).includes('terminou');
      return terminou ? feedback('certo', '✅', 'Valeu por fazer a ferramenta!', 'O seu resultado fica com você.', me.ganhou ? '+' + me.ganhou : null, '')
        : feedback('neutro', '🧭', 'A ferramenta foi encerrada', 'Se não deu tempo, faça depois com calma.', null,
            (me.pendentes || []).some(x => x.id === a.id) ? '' : '<button class="btn btn-secundario" type="button" data-abrir-atual style="margin-top:14px">Abrir a ferramenta</button>');
    }
    if (a.tipo === 'mural') {
      const top = (estado.textos || [])[0];
      if (top && top.meu && top.n > 0) return feedback('premio', '💡', 'Sua ideia foi a mais votada!', '&ldquo;' + esc(top.texto) + '&rdquo;', null, '');
      return feedback('neutro', '💡', 'Votação encerrada', 'As ideias mais votadas estão na tela da aula.', me.ganhou ? '+' + me.ganhou : null, '');
    }
    if (a.tipo === 'perguntas') return feedback('neutro', '🙋', 'Mural de perguntas encerrado', 'Valeu pelas perguntas! Olhe a tela da aula.', null, '');
    if (a.tipo === 'relampago') {
      const L = me.relampago || [], certos = L.filter(x => x.certo).length, n = ((a.config || {}).perguntas || []).length;
      return feedback(certos > 0 ? 'premio' : 'neutro', '🏁', 'Você acertou ' + certos + ' de ' + n, 'O placar da rodada está na tela.', me.ganhou ? '+' + me.ganhou : null, '');
    }
    if (a.tipo === 'quiz') {
      const certaTxt = a.opcoes[a.correta];
      const seq = me.sequencia >= 2 ? '<p class="sequencia">🔥 ' + me.sequencia + ' acertos seguidos!</p>' : '';
      if (me.correta === true) return feedback('certo', '🎯', 'Acertou!', 'Mandou bem, ' + esc(primeiroNome(me.nome)) + '.', '+' + me.ganhou, seq);
      if (me.correta === false) return feedback('errado', '💪', 'Não foi dessa vez', 'A resposta certa era <b>' + esc(certaTxt) + '</b>.', null, '');
      return feedback('neutro', '⏰', 'Não deu tempo', 'A resposta certa era <b>' + esc(certaTxt) + '</b>.', null, '');
    }
    if (a.tipo === 'votacao' && a.config && a.config.entre_equipes && x.bonus && (x.bonus.equipes || []).includes(me.equipe)) {
      return feedback('premio', '🏆', 'Sua equipe venceu!', 'Todo mundo da ' + esc(me.equipe) + ' ganhou pontos extras.', '+' + x.bonus.pontos, '');
    }
    if (me.respostas > 0) return feedback('neutro', '🙌', 'Valeu pela participação!', 'Olhe o resultado na tela da aula.', me.ganhou ? '+' + me.ganhou : null, '');
    return feedback('neutro', '👀', 'Resultado na tela', 'Olhe o resultado na tela da aula.', null, '');
  }

  function feedback(tipo, emoji, titulo, texto, ganho, extra) {
    return '<div class="feedback ' + tipo + '"><div class="emoji">' + emoji + '</div><h2>' + titulo + '</h2><p>' + texto + '</p>' +
      (ganho ? '<span class="ganho">' + ganho + ' pts</span>' : '') + (extra || '') + '</div>';
  }

  function telaRanking() {
    const me = estado.eu;
    const eq = me.equipe && me.equipe_posicao ? '<p style="margin-top:14px">Sua equipe está em <b>' + ordinal(me.equipe_posicao) + ' lugar</b>.</p>' : '';
    return '<div class="feedback neutro"><span class="etiqueta">Ranking</span><p style="margin-top:14px">Você está em</p>' +
      '<div class="posicao-grande">' + ordinal(me.posicao) + '</div><p>de ' + me.total + (me.total === 1 ? ' pessoa' : ' pessoas') + '</p>' +
      '<span class="ganho">' + me.pontos.toLocaleString('pt-BR') + ' pts</span>' + eq + '</div>';
  }

  function souGanhador() {
    const x = estado.extra || {}, me = estado.eu;
    return (x.ganhadores || []).some(g => (x.modo === 'equipe' ? g.nome === me.equipe : g.id === me.id));
  }

  function sorteioRevelado() {
    const x = estado.extra || {};
    return !x.em || agoraServidor() >= Date.parse(x.em) + 3800;
  }

  function telaSorteio() {
    const x = estado.extra || {};
    if (!sorteioRevelado()) {
      const falta = Date.parse(x.em) + 3800 - agoraServidor();
      setTimeout(() => { ultimaChave = ''; if (estado && estado.fase === 'sorteio') desenhar(); }, Math.max(200, falta));
      return aguardando('🎲', 'Sorteando...', 'Olhe para a tela da aula!');
    }
    const nomes = (x.ganhadores || []).map(g => esc(g.nome)).join(', ');
    if (souGanhador()) {
      return x.modo === 'equipe'
        ? feedback('premio', '🎉', 'Sua equipe foi sorteada!', 'Parabéns, ' + esc(estado.eu.equipe) + '!', null, '')
        : feedback('premio', '🎉', 'Você foi sorteado!', 'Parabéns, ' + esc(primeiroNome(estado.eu.nome)) + '! Olhe a tela da aula.', null, '');
    }
    return feedback('neutro', '🎲', 'Sorteio', (x.ganhadores || []).length > 1 ? 'Sorteados: <b>' + nomes + '</b>' : 'Sorteado: <b>' + nomes + '</b>', null, '');
  }

  function telaFinal() {
    const me = estado.eu;
    const aval = estado.avaliacao ? '<div class="caixa-avaliar"><span class="etiqueta">⭐ Antes de sair</span><h2>Como foi a aula para você?</h2>' +
      '<a class="btn btn-principal btn-bloco btn-avaliar" href="' + esc(estado.avaliacao) + '" target="_blank" rel="noopener">Avaliar a aula</a>' +
      '<p class="dica centro">Leva 1 minuto e é anônimo.</p></div>' : '';
    const med = me.medalhas || [];
    const medalhas = med.length ? '<div class="medalhas"><span class="etiqueta">🏅 Suas medalhas</span><div class="lista-medalhas">' + med.map(m =>
      '<div class="medalha"><span>' + m.icone + '</span><b>' + esc(m.nome) + '</b><small>' + esc(m.texto) + '</small></div>').join('') + '</div></div>' : '';
    return aval + '<div class="feedback neutro"><div class="emoji">💚</div><h2>Aula encerrada</h2><p>Obrigado por participar, ' + esc(primeiroNome(me.nome)) + '!</p>' +
      '<p style="margin-top:14px">Você terminou em <b>' + ordinal(me.posicao) + ' lugar</b> com <b>' + me.pontos.toLocaleString('pt-BR') + ' pontos</b>.</p></div>' +
      medalhas + '<button class="btn btn-principal btn-bloco" id="btnCartao" type="button">📸 Criar o meu cartão para compartilhar</button>' +
      caixaEmail(true) + convitePresente() + '<button class="btn btn-secundario btn-bloco" id="btnSair" style="margin-top:16px">Entrar em outra aula</button>';
  }

  // aula do plano grátis: no fim, um convite discreto para quem também ensina (a página do presente)
  function convitePresente() {
    if (!estado || estado.plano !== 'gratis') return '';
    return '<div class="caixa-presente"><span class="etiqueta">🎁 Você também ensina?</span>' +
      '<p>Professores, mentores, consultores e treinadores usam o Dinamiquei de graça para a turma participar pelo celular.</p>' +
      '<a class="btn btn-secundario btn-bloco" href="/presente/?utm_source=aula&utm_medium=celular" target="_blank" rel="noopener">Quero usar nas minhas aulas</a></div>';
  }

  function primeiroNome(n) { return String(n || '').split(' ')[0]; }

  /* ---------- Cartão para compartilhar (LinkedIn, Instagram, WhatsApp) ---------- */
  function carregarImg(src) {
    return new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  }
  function quebrar(g, texto, larg, max) {
    const palavras = String(texto || '').split(/\s+/), linhas = [];
    let l = '';
    palavras.forEach(p => {
      const t = l ? l + ' ' + p : p;
      if (g.measureText(t).width > larg && l) { linhas.push(l); l = p; } else l = t;
    });
    if (l) linhas.push(l);
    if (linhas.length > max) { linhas.length = max; linhas[max - 1] = linhas[max - 1].replace(/\s*\S*$/, '') + '…'; }
    return linhas;
  }
  function retangulo(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
    g.fill();
  }
  async function gerarCartao() {
    const W = 1080, H = 1350, me = estado.eu, med = (me.medalhas || []).slice(0, 6);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { await Promise.all([document.fonts.load('800 60px Manrope'), document.fonts.load('600 30px Inter'), document.fonts.load('700 30px Inter')]); } catch (e) {}
    const fundo = g.createLinearGradient(0, 0, W, H); fundo.addColorStop(0, '#0F352C'); fundo.addColorStop(1, '#071F1A');
    g.fillStyle = fundo; g.fillRect(0, 0, W, H);
    const brilho = g.createRadialGradient(W, 0, 0, W, 0, 900); brilho.addColorStop(0, 'rgba(111,227,184,.30)'); brilho.addColorStop(1, 'rgba(111,227,184,0)');
    g.fillStyle = brilho; g.fillRect(0, 0, W, H);
    const brilho2 = g.createRadialGradient(0, H, 0, 0, H, 700); brilho2.addColorStop(0, 'rgba(63,211,156,.16)'); brilho2.addColorStop(1, 'rgba(63,211,156,0)');
    g.fillStyle = brilho2; g.fillRect(0, 0, W, H);
    const logo = await carregarImg('img/dinamiquei-clara.png');
    if (logo) { const h = 112, w = logo.width * h / logo.height; g.drawImage(logo, 90, 72, w, h); }
    let y = 290;
    g.fillStyle = '#A9C9BE'; g.font = '600 34px Inter, sans-serif'; g.fillText('Eu participei da aula', 90, y);
    g.fillStyle = '#F2FBF7'; g.font = '800 62px Manrope, sans-serif';
    quebrar(g, estado.titulo || 'Aula Mentorei', W - 180, 3).forEach(l => { y += 76; g.fillText(l, 90, y); });
    y += 120;
    g.fillStyle = '#6FE3B8'; g.font = '800 80px Manrope, sans-serif';
    let nome = me.nome || '';
    while (g.measureText(nome).width > W - 180 && nome.length > 4) nome = nome.slice(0, -2);
    g.fillText(nome + (nome !== me.nome ? '…' : ''), 90, y);
    if (me.pontos > 0) { y += 66; g.fillStyle = '#F2FBF7'; g.font = '700 40px Inter, sans-serif'; g.fillText(me.posicao + 'º lugar · ' + me.pontos.toLocaleString('pt-BR') + ' pontos', 90, y); }
    if (med.length) {
      y += 70;
      const col = 2, larg = (W - 180 - 24) / col, alt = 128;
      med.forEach((m, i) => {
        const x = 90 + (i % col) * (larg + 24), yy = y + Math.floor(i / col) * (alt + 20);
        g.fillStyle = 'rgba(255,255,255,.07)'; retangulo(g, x, yy, larg, alt, 26);
        g.font = '60px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.fillStyle = '#fff'; g.fillText(m.icone, x + 26, yy + 86);
        g.fillStyle = '#F2FBF7'; g.font = '800 32px Manrope, sans-serif';
        const ls = quebrar(g, m.nome, larg - 130, 2);
        ls.forEach((l, k) => g.fillText(l, x + 112, yy + (ls.length === 1 ? 76 : 58 + k * 38)));
      });
    }
    g.fillStyle = '#A9C9BE'; g.font = '600 30px Inter, sans-serif';
    g.fillText('mentorei.com.br', 90, H - 90);
    g.textAlign = 'right';
    g.fillText(new Date(agoraServidor()).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }), W - 90, H - 90);
    g.textAlign = 'left';
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }
  function textoDoCartao() {
    const med = (estado.eu.medalhas || []).map(m => m.icone + ' ' + m.nome);
    return 'Hoje participei da aula "' + (estado.titulo || 'Aula Mentorei') + '" no Dinamiquei, da Mentorei' + (med.length ? ' e conquistei: ' + med.join(', ') : '') +
      '. Aprender junto é outra coisa! #Dinamiquei #Mentorei #Liderança';
  }
  async function abrirCartao() {
    const b = $('btnCartao');
    if (b) { b.disabled = true; b.textContent = 'Criando o seu cartão...'; }
    let blob = null;
    try { blob = await gerarCartao(); } catch (e) {}
    if (b) { b.disabled = false; b.textContent = '📸 Criar o meu cartão para compartilhar'; }
    if (!blob) return toast('Não consegui criar o cartão agora. Tente de novo.', true);
    const url = URL.createObjectURL(blob), nomeArq = 'dinamiquei.png';
    const arq = new File([blob], nomeArq, { type: 'image/png' });
    const podeCompartilhar = !!(navigator.canShare && navigator.canShare({ files: [arq] }));
    const o = document.createElement('div');
    o.className = 'janela-email janela-cartao';
    o.innerHTML = '<div class="janela-email-caixa"><h2>📸 Seu cartão</h2><img class="cartao-img" alt="Cartão da aula" src="' + url + '">' +
      (podeCompartilhar ? '<button class="btn btn-principal btn-bloco" type="button" data-c="compartilhar">Compartilhar (LinkedIn, Instagram, WhatsApp)</button>' : '') +
      '<a class="btn ' + (podeCompartilhar ? 'btn-secundario' : 'btn-principal') + ' btn-bloco" download="' + nomeArq + '" href="' + url + '">Baixar a imagem</a>' +
      '<button class="btn btn-secundario btn-bloco" type="button" data-c="texto">Copiar um texto para o post</button>' +
      '<button class="btn btn-secundario btn-bloco" type="button" data-c="fechar">Fechar</button></div>';
    document.body.appendChild(o);
    const fechar = () => { o.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    o.addEventListener('click', async ev => {
      const acaoC = ev.target.closest('[data-c]') && ev.target.closest('[data-c]').dataset.c;
      if (ev.target === o || acaoC === 'fechar') return fechar();
      if (acaoC === 'compartilhar') { try { await navigator.share({ files: [arq], text: textoDoCartao() }); } catch (e) {} }
      if (acaoC === 'texto') {
        try { await navigator.clipboard.writeText(textoDoCartao()); toast('Texto copiado. Cole no seu post.'); } catch (e) { toast('Não deu para copiar aqui.', true); }
      }
    });
  }

  /* ---------- Respostas ---------- */
  function ligarEventos() {
    const tela = $('telaJogo');
    tela.querySelectorAll('.btn-alternativa[data-i]').forEach(b => b.addEventListener('click', () => {
      tela.querySelectorAll('.btn-alternativa[data-i]').forEach(x => x.classList.toggle('apagada', x !== b));
      b.classList.add('escolhida');
      responder(Number(b.dataset.i));
    }));
    tela.querySelectorAll('.btn-opcao').forEach(b => b.addEventListener('click', () => {
      b.classList.add('escolhida'); responder(Number(b.dataset.i));
    }));
    tela.querySelectorAll('.btn-nota').forEach(b => b.addEventListener('click', () => {
      b.classList.add('escolhida'); responder(Number(b.dataset.v));
    }));
    const f = $('formNuvem');
    if (f) {
      f.addEventListener('submit', ev => {
        ev.preventDefault();
        const v = $('campoPalavra').value.trim();
        if (!v) return;
        responder(v);
      });
      setTimeout(() => { const c = $('campoPalavra'); if (c) c.focus(); }, 100);
    }
    tela.querySelectorAll('[data-grupo]').forEach(b => b.addEventListener('click', () => {
      try { localStorage.setItem(chaveGrupo(estado.atividade), b.dataset.grupo); } catch (e) {}
      ultimaChave = ''; desenhar();
    }));
    const tg = $('btnTrocarGrupo');
    if (tg) tg.addEventListener('click', () => {
      try { localStorage.removeItem(chaveGrupo(estado.atividade)); } catch (e) {}
      ultimaChave = ''; desenhar();
    });
    const cg = $('campoGrupo');
    if (cg) cg.addEventListener('input', () => {
      textoGrupo = cg.value;
      const g = meuGrupo(estado.atividade);
      grupoDoTexto = g ? { atividade: estado.atividade.id, grupo: g.n, titulo: estado.atividade.pergunta } : null;
    });
    const fg = $('formGrupo');
    if (fg) fg.addEventListener('submit', ev => {
      ev.preventDefault();
      const t = $('campoGrupo').value.trim();
      const g = meuGrupo(estado.atividade);
      if (!t) return toast('Escreva a resposta do grupo.', true);
      if (!g) return toast('Escolha o seu grupo primeiro.', true);
      responder({ grupo: g.n, texto: t }).then(ok => { if (ok) { textoGrupo = ''; grupoDoTexto = null; toast('Resposta do grupo enviada!'); } });
    });
    tela.querySelectorAll('[data-abrir-atual]').forEach(b => b.addEventListener('click', () => {
      const at = estado.atividade;
      if (at) abrirFerramenta(at.id, (at.config || {}).url, at.pergunta);
    }));
    tela.querySelectorAll('[data-abrir-ferr]').forEach(b => b.addEventListener('click', () => {
      const x = ((estado.eu || {}).pendentes || []).find(p => p.id === b.dataset.abrirFerr);
      if (x) abrirFerramenta(x.id, x.url, x.pergunta);
    }));
    const tm = $('btnTerminei');
    if (tm) tm.addEventListener('click', () => responder('terminou').then(ok => { if (ok && ferr && ferr.id === estado.atividade.id) esconderFerramenta(); }));
    const dp = $('btnDepois');
    if (dp) dp.addEventListener('click', () => responder('depois').then(ok => { if (ok) toast('Combinado! Ficou guardada para depois.'); }));
    // a aula seguiu, mas dá para terminar
    tela.querySelectorAll('[data-terminei]').forEach(b => b.addEventListener('click', () =>
      responder('terminou', b.dataset.terminei).then(ok => { if (ok) toast('Pronto! Ferramenta marcada como terminada.'); })));
    const eg = $('btnEnviarGrupoAtrasado');
    if (eg) eg.addEventListener('click', () => {
      const pend = grupoAtrasado();
      if (!pend) return;
      responder({ grupo: pend.grupo, texto: textoGrupo.trim() }, pend.atividade).then(ok => {
        if (ok) { textoGrupo = ''; grupoDoTexto = null; toast('Resposta do grupo enviada!'); }
      });
    });
    const dg = $('btnDescartarGrupo');
    if (dg) dg.addEventListener('click', () => { textoGrupo = ''; grupoDoTexto = null; ultimaChave = ''; desenhar(); });
    tela.querySelectorAll('[data-reacao]').forEach(b => b.addEventListener('click', () => reagir(Number(b.dataset.reacao))));
    tela.querySelectorAll('[data-humor]').forEach(b => b.addEventListener('click', () => { b.classList.add('escolhida'); responder(Number(b.dataset.humor)); }));
    tela.querySelectorAll('[data-rl]').forEach(b => b.addEventListener('click', () => {
      const f = faseRelampago(estado.atividade);
      tela.querySelectorAll('[data-rl]').forEach(x => x.classList.toggle('apagada', x !== b));
      b.classList.add('escolhida');
      responder({ q: f.q, v: Number(b.dataset.rl) });
    }));
    const ct = $('campoTexto');
    if (ct) ct.addEventListener('input', () => { textoLivre = { k: chaveTexto(), v: ct.value }; });
    const ft = $('formTexto');
    if (ft) ft.addEventListener('submit', ev => {
      ev.preventDefault();
      const t = $('campoTexto').value.trim();
      if (!t) return toast('Escreva primeiro.', true);
      const tipo = estado.atividade.tipo;
      responder(tipo === 'checkout' ? t : { texto: t }).then(ok => {
        if (ok) { textoLivre = { k: '', v: '' }; toast(tipo === 'perguntas' ? 'Pergunta enviada!' : tipo === 'mural' ? 'Ideia enviada!' : 'Frase enviada!'); }
      });
    });
    const bc = $('btnCartao');
    if (bc) bc.addEventListener('click', abrirCartao);
    const s = $('btnSair');
    if (s) s.addEventListener('click', sair);
    const sl = $('btnSlide');
    if (sl) sl.addEventListener('click', () => abrirAmpliado(estado.atividade.imagem));
    tela.querySelectorAll('[data-material]').forEach(b => b.addEventListener('click', () => abrirMaterial(b.dataset.material, b.dataset.nome)));
    tela.querySelectorAll('[data-email]').forEach(b => b.addEventListener('click', abrirEmail));
    const d = $('btnDicaOk');
    if (d) d.addEventListener('click', () => {
      try { localStorage.setItem('aovivo_dica_v1', '1'); } catch (e) {}
      prepararAudio();
      ultimaChave = ''; desenhar();
    });
  }

  async function responder(valor, atividadeId) {
    if (enviando || !estado || (!estado.atividade && !atividadeId)) return false;
    enviando = true;
    document.querySelectorAll('#telaJogo button').forEach(b => b.disabled = true);
    try {
      await rpc('aovivo_responder', { p_participante: eu.participante_id, p_token: eu.token, p_atividade: atividadeId || estado.atividade.id, p_valor: valor });
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (x) {}
      return true;
    } catch (err) {
      toast(err.message, true);
      return false;
    } finally {
      enviando = false;
      ultimaChave = '';
      buscar();
    }
  }

  function atualizarRelogio() {
    if (estado && estado.fase === 'intervalo') {
      const el = $('relogioIntervalo'), x = estado.extra || {};
      const resta = Math.ceil((Date.parse(x.fim) - agoraServidor()) / 1000);
      if (el) { el.textContent = resta > 0 ? mmss(resta) : 'Hora de voltar! 🚀'; el.classList.toggle('acabou', resta <= 0); }
      if (resta <= 0 && intervaloAvisado !== x.fim) { intervaloAvisado = x.fim; alertaAtividade(); }
      return;
    }
    if (estado && estado.fase === 'atividade' && estado.atividade && estado.atividade.tipo === 'relampago') {
      const f = faseRelampago(estado.atividade), k = estado.atividade.id + estado.atividade.iniciada_em + ':' + f.q + f.fase;
      const el = $('relogioRl'), barra = $('barraRl');
      if (el) el.textContent = f.fase === 'pergunta' ? Math.ceil(f.resta) + 's' : '';
      if (barra) { barra.style.width = (f.fase === 'pergunta' ? Math.max(0, f.resta / f.seg * 100) : 0) + '%'; barra.classList.toggle('acabando', f.resta <= 3); }
      if (k !== rlUltimo) {
        const antes = rlUltimo;
        rlUltimo = k;
        if (antes) {
          if (f.fase === 'pergunta') avisoLeve();
          else setTimeout(() => buscar(), 250 + Math.random() * 700);   // a resposta certa: busca os pontos
          ultimaChave = ''; desenhar();
        }
      }
      return;
    }
    const r = $('relogio');
    if (!r || !estado || estado.fase !== 'atividade') return;
    const s = tempoRestante();
    if (s == null) return;
    const a = estado.atividade, longo = a.tipo === 'grupo' || a.tipo === 'ferramenta';
    if (longo) {
      r.textContent = mmss(s);
      r.classList.toggle('acabando', s > 0 && s <= 60);
      r.classList.toggle('acabou', s === 0);
      const av = $('avisoTempo');
      if (av) av.classList.toggle('oculto', s > 0);
      const k = a.id + a.iniciada_em + a.tempo;
      if (s === 0 && fimAvisado !== k) { fimAvisado = k; if (a.tipo === 'grupo') alertaAtividade(); }
      return;
    }
    if (a.tipo !== 'quiz') {   // nuvem, votação e escala: o tempo acaba, mas dá para responder até a professora seguir
      r.textContent = a.tempo >= 100 ? mmss(s) : s + 's';
      r.classList.toggle('acabando', s > 0 && s <= 10);
      r.classList.toggle('acabou', s === 0);
      const av = $('avisoTempo');
      if (av) av.classList.toggle('oculto', s > 0);
      return;
    }
    r.textContent = s + 's';
    r.classList.toggle('acabando', s <= 5);
    if (s === 0 && estado.eu.respostas === 0 && !r.dataset.fim) {
      r.dataset.fim = '1';
      ultimaChave = '';
      desenhar();
    }
  }

  iniciar();
})();
