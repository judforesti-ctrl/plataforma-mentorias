/* Dinamiquei grátis · página do presente: cadastro e a demonstração do telão (com o desenho de verdade, dados de exemplo) */
(function () {
  // Quando o vídeo do Dinamiquei para educadores estiver pronto, ponha aqui o endereço do .mp4 (ele toma o lugar da demonstração).
  const VIDEO = '';
  const CAPA_VIDEO = '';

  // ---------- cadastro ----------
  const caixa = document.getElementById('formCadastro');
  if (window.Dinamiquei && window.Dinamiquei.token()) {
    const eu = window.Dinamiquei.eu() || {};
    caixa.innerHTML = '<h3 style="font-size:22px;margin-bottom:8px">Você já tem a sua conta' + (eu.nome ? ', ' + String(eu.nome).split(' ')[0].replace(/[<>&"]/g, '') : '') + '!</h3>' +
      '<p class="dica" style="margin-bottom:18px">As suas aulas estão em Minhas aulas.</p><a class="btn lp-btn btn-bloco" href="/minhas-aulas.html">Abrir Minhas aulas</a>';
    document.querySelectorAll('a[href="#cadastro"]').forEach(a => { a.href = '/minhas-aulas.html'; if (/Quero o meu|Criar a minha/.test(a.textContent)) a.textContent = 'Abrir Minhas aulas'; });
  } else if (window.DinamiqueiCadastro) {
    window.DinamiqueiCadastro.montar(caixa, { origem: 'pagina-presente' });
  }

  // ---------- vídeo (quando houver) ou demonstração ao vivo ----------
  const demo = document.getElementById('demo');
  if (VIDEO) {
    const v = document.getElementById('video');
    v.src = VIDEO; if (CAPA_VIDEO) v.poster = CAPA_VIDEO;
    v.classList.remove('oculto'); demo.classList.add('oculto');
    document.getElementById('legendaDemo').textContent = 'Veja o Dinamiquei numa aula de verdade.';
    return;
  }

  const carregarScript = src => new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = erro; document.head.appendChild(s); });
  let iniciado = false;
  async function iniciar() {
    if (iniciado) return; iniciado = true;
    try {
      for (const s of ['/js/supabase.js', '/js/qrcode.js', '/js/config.js', '/js/comum.js', '/js/telao-render.js']) await carregarScript(s);
    } catch (e) { demo.innerHTML = '<p class="dica" style="padding:30px;text-align:center">Não consegui carregar a demonstração.</p>'; return; }
    const A = window.AoVivo;
    // o QR da demonstração leva para o cadastro (nunca para a aula de alguém)
    A.enderecoAluno = () => location.origin + '/presente/#cadastro';
    const raiz = document.createElement('div');
    demo.appendChild(raiz);
    const telao = A.criarTelao(raiz, {});
    // o telão usa caminhos relativos à raiz do site (esta página fica em /presente/)
    const logo = raiz.querySelector('.tt-topo img'); if (logo) logo.src = '/img/dinamiquei-clara.png';
    rodar(A, telao);
  }

  const NOMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabi', 'Heitor', 'Iara', 'João', 'Karen', 'Leo', 'Marina', 'Nina', 'Otávio', 'Paula',
    'Rafa', 'Sofia', 'Tiago', 'Vera', 'Wesley', 'Yasmin', 'Zé', 'Lia'];
  const PALAVRAS = [['conversa', 6], ['prática', 5], ['exemplo', 4], ['troca', 4], ['propósito', 3], ['escuta', 3], ['humor', 3], ['clareza', 2],
    ['história', 2], ['desafio', 2], ['empatia', 2], ['confiança', 2], ['energia', 1], ['curiosidade', 1], ['aplicação', 1], ['surpresa', 1]];

  function base(fase, atividade, extra, pessoas, ao) {
    return { id: 'demo', codigo: '000000', titulo: 'Aula de exemplo · Comunicação que engaja', modo_equipes: false, equipes: [],
      fase, atividade, extra: extra || null, versao: 1, tela_preta: false, comecou_em: new Date().toISOString(), avaliacao: null,
      participantes: NOMES.slice(0, pessoas).map((n, i) => ({ id: 'p' + i, nome: n, equipe: null })), ao_vivo: ao || null, agora: new Date().toISOString() };
  }

  function rodar(A, telao) {
    const t0 = Date.now();
    const nuvem = { id: 'n1', numero: 1, total: 3, tipo: 'nuvem', pergunta: 'Em uma palavra: o que torna uma aula inesquecível?', opcoes: [], tempo: 0, config: { max_respostas: 2 }, iniciada_em: new Date(t0).toISOString() };
    const voto = { id: 'v1', numero: 2, total: 3, tipo: 'votacao', pergunta: 'O que mais trava a participação da turma?', opcoes: ['Medo de errar', 'Câmera fechada', 'Aula longa demais', 'Falta de pergunta boa'], tempo: 0, config: {} };
    const quiz = { id: 'q1', numero: 3, total: 3, tipo: 'quiz', pergunta: 'Qual é o melhor momento para uma nuvem de palavras?', opcoes: ['No fim da aula', 'Na abertura do tema', 'Durante o intervalo', 'Nunca'], correta: 1, tempo: 20, config: {} };
    const FIM_VOTOS = [9, 6, 4, 5];
    const top = [['Marina', 2840], ['Diego', 2610], ['Sofia', 2390], ['João', 2150], ['Paula', 1980], ['Leo', 1720], ['Carla', 1540], ['Rafa', 1310], ['Iara', 1100], ['Bruno', 900]]
      .map(([nome, pontos], i) => ({ id: 'r' + i, nome, pontos, equipe: null, sequencia: 0 }));
    const CICLO = 32000;
    const tique = () => {
      const t = (Date.now() - t0) % CICLO;
      let est;
      if (t < 11000) {                       // nuvem se formando
        const k = Math.min(PALAVRAS.length, Math.floor(t / 600) + 1);
        const palavras = PALAVRAS.slice(0, k).map(([p, n]) => ({ t: p, n: Math.max(1, Math.round(n * Math.min(1, t / 9000))) }));
        est = base('atividade', nuvem, null, Math.min(24, 8 + Math.floor(t / 700)), { tipo: 'nuvem', total: palavras.reduce((s, x) => s + x.n, 0), palavras });
      } else if (t < 20000) {                // votação subindo
        const f = Math.min(1, (t - 11000) / 6500);
        const contagem = FIM_VOTOS.map(v => Math.round(v * f));
        est = base('atividade', Object.assign({ iniciada_em: new Date(t0 + 11000).toISOString() }, voto), null, 24, { tipo: 'votacao', total: contagem.reduce((a, b) => a + b, 0), contagem, correta: null, bonus: null });
      } else if (t < 26000) {                // resultado do quiz
        est = base('resultado', Object.assign({ iniciada_em: new Date(t0 + 20000).toISOString() }, quiz), { tipo: 'quiz', total: 24, correta: 1, contagem: [3, 17, 2, 2], bonus: null }, 24);
      } else {                               // ranking
        est = base('ranking', null, { top, equipes: [] }, 24);
      }
      est.versao = Math.floor(((Date.now() - t0) / CICLO)) * 10 + (t < 11000 ? 1 : t < 20000 ? 2 : t < 26000 ? 3 : 4);
      telao.render(est);
    };
    tique();
    setInterval(() => { if (!document.hidden) tique(); }, 600);
  }

  if ('IntersectionObserver' in window) {
    const ob = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { ob.disconnect(); iniciar(); } }, { rootMargin: '200px' });
    ob.observe(demo);
  } else iniciar();
})();
