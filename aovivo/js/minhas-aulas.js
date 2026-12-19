/* Dinamiquei grátis · Minhas aulas: entrar, criar senha nova e a lista das aulas do educador */
(function () {
  const D = window.Dinamiquei;
  const $ = id => document.getElementById(id);
  const raiz = $('conteudo');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const codigoBonito = c => String(c || '').replace(/^(\d{3})(\d{3})$/, '$1 $2');
  const dataBR = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const linkAula = a => location.origin + '/apresentar.html#s=' + a.id + '&k=' + a.chave;

  function toast(msg, erro) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('erro', !!erro);
    setTimeout(() => t.classList.add('visivel'), 10);
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('visivel'), erro ? 5200 : 3200);
  }
  function modal(html, aoMontar) {
    const f = document.createElement('div');
    f.className = 'fundo-modal';
    f.innerHTML = '<div class="modal" role="dialog">' + html + '</div>';
    document.body.appendChild(f);
    const fechar = () => f.remove();
    f.addEventListener('click', e => { if (e.target === f) fechar(); });
    f.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', fechar));
    if (aoMontar) aoMontar(f, fechar);
    return fechar;
  }
  async function copiar(txt, msg) {
    try { await navigator.clipboard.writeText(txt); toast(msg || 'Copiado!'); }
    catch (e) {
      const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); toast(msg || 'Copiado!'); } catch (x) { toast('Não consegui copiar. Selecione o texto e copie.', true); }
      t.remove();
    }
  }

  /* ---------- sem conta neste navegador: entrar ou criar ---------- */
  function telaEntrar(aba, aviso) {
    $('btnSair').classList.add('oculto');
    raiz.innerHTML = '<div class="ma-caixa">' +
      '<h1 style="text-align:center">Minhas aulas</h1><p class="sub" style="text-align:center">O Dinamiquei grátis, presente da Mentorei para quem ensina.</p>' +
      '<div class="ma-abas"><button type="button" data-aba="entrar">Entrar</button><button type="button" data-aba="criar">Criar conta grátis</button></div>' +
      (aviso ? '<div class="aviso-mentorei">' + esc(aviso) + '</div>' : '') +
      '<div class="secao" id="caixaAba"></div></div>';
    const abas = raiz.querySelectorAll('[data-aba]');
    const mostrar = qual => {
      abas.forEach(b => b.classList.toggle('ativa', b.dataset.aba === qual));
      const c = $('caixaAba');
      if (qual === 'criar') { window.DinamiqueiCadastro.montar(c, { origem: 'minhas-aulas', aoCriar: () => carregar(true) }); return; }
      c.innerHTML = '<form class="cad-form" id="formEntrar" novalidate>' +
        '<div class="cad-campo"><label for="enEmail">E-mail</label><input id="enEmail" type="email" autocomplete="email" maxlength="160" required></div>' +
        '<div class="cad-campo"><label for="enSenha">Senha</label><div class="cad-senha"><input id="enSenha" type="password" autocomplete="current-password" maxlength="200" required><button type="button" class="cad-ver" id="enVer">Mostrar</button></div></div>' +
        '<div class="cad-erro oculto" id="enErro" role="alert"></div>' +
        '<button class="btn btn-principal btn-bloco cad-enviar" type="submit" id="enIr">Entrar</button>' +
        '<p class="cad-rodape"><a href="#" id="enEsqueci">Esqueci a senha</a></p></form>';
      $('enVer').onclick = () => { const s = $('enSenha'); s.type = s.type === 'password' ? 'text' : 'password'; $('enVer').textContent = s.type === 'password' ? 'Mostrar' : 'Esconder'; };
      $('formEntrar').onsubmit = async ev => {
        ev.preventDefault();
        const er = $('enErro'); er.classList.add('oculto');
        const b = $('enIr'); b.disabled = true; b.textContent = 'Entrando...';
        try { D.entrou(await D.api('entrar', { email: $('enEmail').value.trim(), senha: $('enSenha').value })); carregar(); }
        catch (e) { er.textContent = e.message; er.classList.remove('oculto'); b.disabled = false; b.textContent = 'Entrar'; }
      };
      $('enEsqueci').onclick = ev => { ev.preventDefault(); esqueci($('enEmail').value.trim()); };
      setTimeout(() => $('enEmail').focus(), 50);
    };
    abas.forEach(b => b.onclick = () => mostrar(b.dataset.aba));
    mostrar(aba || 'entrar');
  }

  function esqueci(email) {
    modal('<h2>Esqueci a senha</h2><p class="dica">Escreva o e-mail da sua conta. Mandamos um link para você criar uma senha nova.</p>' +
      '<div class="cad-campo"><label for="esEmail">E-mail</label><input id="esEmail" type="email" maxlength="160" value="' + esc(email) + '"></div>' +
      '<div id="esResp"></div><div class="acoes"><button class="btn btn-secundario" data-fechar>Fechar</button><button class="btn btn-principal" id="esIr">Mandar o link</button></div>', f => {
      f.querySelector('#esIr').onclick = async ev => {
        const b = ev.currentTarget; b.disabled = true;
        try {
          const j = await D.api('esqueci', { email: f.querySelector('#esEmail').value.trim() });
          f.querySelector('#esResp').innerHTML = '<div class="aviso-mentorei">' + esc(j.mensagem) + '</div>';
        } catch (e) { f.querySelector('#esResp').innerHTML = '<div class="aviso">' + esc(e.message) + '</div>'; b.disabled = false; }
      };
    });
  }

  function telaSenhaNova(codigo) {
    $('btnSair').classList.add('oculto');
    raiz.innerHTML = '<div class="ma-caixa"><h1 style="text-align:center">Senha nova</h1><p class="sub" style="text-align:center">Escolha a senha nova da sua conta do Dinamiquei.</p>' +
      '<div class="secao"><form class="cad-form" id="formSenha" novalidate>' +
      '<div class="cad-campo"><label for="snSenha">Senha nova <small>(8 caracteres ou mais)</small></label><input id="snSenha" type="password" autocomplete="new-password" maxlength="200"></div>' +
      '<div class="cad-campo"><label for="snSenha2">Repita a senha nova</label><input id="snSenha2" type="password" autocomplete="new-password" maxlength="200"></div>' +
      '<div class="cad-erro oculto" id="snErro" role="alert"></div>' +
      '<button class="btn btn-principal btn-bloco cad-enviar" type="submit">Salvar a senha nova</button></form></div></div>';
    $('formSenha').onsubmit = async ev => {
      ev.preventDefault();
      const er = $('snErro'); er.classList.add('oculto');
      const s1 = $('snSenha').value, s2 = $('snSenha2').value;
      if (s1.length < 8) { er.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; er.classList.remove('oculto'); return; }
      if (s1 !== s2) { er.textContent = 'As duas senhas não estão iguais.'; er.classList.remove('oculto'); return; }
      try {
        D.entrou(await D.api('nova_senha', { codigo, senha: s1 }));
        history.replaceState(null, '', location.pathname);
        carregar(false, 'Senha nova salva!');
      } catch (e) { er.textContent = e.message; er.classList.remove('oculto'); }
    };
  }

  /* ---------- com conta: as aulas ---------- */
  let dados = null;
  async function carregar(bemvindo, aviso) {
    if (!D.token()) return telaEntrar();
    try { dados = await D.api('eu'); }
    catch (e) { if (e.status === 401) return telaEntrar('entrar', 'Sua entrada venceu. Entre de novo.'); raiz.innerHTML = '<div class="aviso">' + esc(e.message) + '</div>'; return; }
    desenhar(bemvindo || /bemvindo=1/.test(location.search));
    if (aviso) toast(aviso);
  }

  function cartaoPlano(c) {
    if (!c) return '';
    if (c.plano !== 'gratis') return '<div class="ma-plano"><div><h2>Plano completo</h2><p>Aulas sem limite, turmas maiores e a IA "Deixar do jeito Mentorei".</p></div></div>';
    const pct = Math.min(100, Math.round((c.usadas / Math.max(1, c.limite)) * 100));
    const mes = D.nomeMes(c.mes);
    return '<div class="ma-plano' + (c.esgotado ? ' esgotado' : '') + '"><div>' +
      '<h2>' + (c.esgotado ? 'As aulas grátis de ' + esc(mes) + ' acabaram' : 'Seu plano grátis') + '</h2>' +
      '<div class="ma-barra"><i style="width:' + pct + '%"></i></div>' +
      '<p><b>' + c.usadas + ' de ' + c.limite + '</b> aulas ao vivo de ' + esc(mes) + ' usadas · até ' + c.limite_pessoas + ' pessoas por aula · todas as atividades.<br>' +
      (c.esgotado ? 'As aulas voltam em ' + esc(D.diaRenova(c.renova_em)) + '. Até lá, as suas aulas recebem só 2 pessoas: dá para montar e ensaiar, mas a turma não consegue entrar.'
        : (c.limite - c.usadas === 1 ? '<b>Falta 1 aula ao vivo grátis em ' + esc(mes) + '.</b> ' : '') +
          'Ensaiar não gasta: a aula só conta quando 3 pessoas ou mais entram. Renova em ' + esc(D.diaRenova(c.renova_em)) + '.') + '</p></div>' +
      '<div><button class="btn btn-secundario" type="button" id="btnCompleto">' + (dados.educador.interesse ? '✓ Você pediu o plano completo' : 'Quero o plano completo') + '</button></div></div>';
  }

  function cartaoAula(a) {
    const partes = [a.slides ? a.slides + (a.slides === 1 ? ' slide' : ' slides') : 'sem slides', a.atividades + (a.atividades === 1 ? ' atividade' : ' atividades')];
    const uso = a.vezes ? 'Usada ' + a.vezes + (a.vezes === 1 ? ' vez' : ' vezes') + (a.ultima_vez ? ', a última em ' + dataBR(a.ultima_vez) : '') : 'Ainda não foi usada ao vivo';
    return '<div class="cartao-aula ma-aula" data-id="' + a.id + '"><div>' +
      '<h3>' + esc(a.titulo) + '</h3>' +
      '<p class="meta" style="margin-top:6px">Código <span class="codigo">' + esc(codigoBonito(a.codigo)) + '</span> · ' + partes.join(' · ') + '</p>' +
      '<p class="meta" style="margin-top:4px">' + esc(uso) + '</p></div>' +
      '<div class="acoes"><a class="btn btn-principal btn-pequeno" href="' + esc(linkAula(a)) + '">Abrir</a>' +
      '<button class="btn btn-secundario btn-pequeno" type="button" data-acao="link">Link para o PowerPoint</button>' +
      '<button class="btn btn-secundario btn-pequeno" type="button" data-acao="copia">Fazer uma cópia</button>' +
      '<button class="btn btn-secundario btn-pequeno" type="button" data-acao="apagar">Apagar</button></div></div>';
  }

  function desenhar(bemvindo) {
    const e = dados.educador, c = dados.creditos, aulas = dados.aulas || [];
    $('btnSair').classList.remove('oculto');
    const primeiro = String(e.nome || '').split(' ')[0];
    raiz.innerHTML =
      '<h1 class="ma-ola">' + (bemvindo ? 'Bem-vindo(a), ' : 'Oi, ') + esc(primeiro) + '!</h1>' +
      '<p class="sub">' + (bemvindo ? 'Sua conta está pronta. Deixamos uma aula de exemplo para você ver como funciona: abra, clique em "Projetar os slides" e entre com o seu celular pelo QR code.'
        : 'Aqui ficam as suas aulas. Abra uma para montar os slides e as atividades, ou crie uma nova.') + '</p>' +
      cartaoPlano(c) +
      '<div class="ma-cab"><h2>Minhas aulas</h2><span class="espaco"></span><button class="btn btn-principal" type="button" id="btnNova">+ Nova aula</button></div>' +
      (aulas.length ? '<div class="grade-aulas">' + aulas.map(cartaoAula).join('') + '</div>'
        : '<div class="secao ma-vazio">Você ainda não tem aulas. Clique em "+ Nova aula" para criar a primeira.</div>') +
      (c && c.plano === 'gratis' ? '<p class="dica" style="margin-top:10px">O plano grátis guarda até ' + c.limite_salvas + ' aulas. Use "Fazer uma cópia" para repetir uma aula com outra turma.</p>' : '') +
      '<div class="grade-aulas" style="margin-top:26px">' +
      '<div class="secao" style="margin:0"><h2>Como funciona</h2><ol class="ma-passos">' +
      '<li><span>Abra a aula e envie os seus slides (PDF ou PowerPoint). Depois coloque as atividades entre eles: nuvem, quiz, votação, escala, exercício em grupo e mais.</span></li>' +
      '<li><span>Na hora da aula, clique em "Projetar os slides" e compartilhe a janela do telão no Zoom, Meet ou Teams, ou na TV da sala.</span></li>' +
      '<li><span>A turma entra pelo QR code ou pelo código, sem baixar nada, e responde pelo celular.</span></li></ol></div>' +
      '<div class="secao" style="margin:0"><h2>Também no PowerPoint</h2><div class="ma-pp"><img src="img/icone.svg" alt="">' +
      '<p class="dica" style="margin:0">Para quem apresenta direto do PowerPoint no Windows (Microsoft 365): as atividades abrem no celular da turma quando você chega no slide.</p>' +
      '<a class="btn btn-secundario btn-pequeno" href="/powerpoint/Dinamiquei-para-PowerPoint.zip" download="Dinamiquei para PowerPoint.zip">Baixar para o PowerPoint</a></div>' +
      '<p class="dica" style="margin-top:10px">Na pasta vem um manual passo a passo. No PowerPoint, cole o "Link para o PowerPoint" da aula que você quer usar.</p></div></div>' +
      (dados.historico && dados.historico.length ? '<div class="secao" style="margin-top:18px"><h2>Aulas que contaram</h2><div class="ma-hist">' +
        dados.historico.map(h => '<span><b>' + dataBR(h.dia) + '</b> · ' + esc(h.titulo || 'Aula') + ' · ' + h.pessoas + ' pessoas na sala</span>').join('') + '</div></div>' : '') +
      '<p class="dica" style="text-align:center;margin-top:28px">Conta de ' + esc(e.email) + ' · <a href="/presente/termos.html" style="color:inherit">Termos e privacidade</a></p>';

    $('btnNova').onclick = novaAula;
    const bc = $('btnCompleto');
    if (bc) bc.onclick = querCompleto;
    raiz.querySelectorAll('.ma-aula').forEach(el => {
      const a = aulas.find(x => x.id === el.dataset.id);
      // aulas do mês já usadas: o aviso aparece antes de abrir a aula (no navegador ou no PowerPoint)
      el.querySelector('a.btn-principal').onclick = ev => {
        const av = D.avisoLimite(c, a.ultima_vez === D.hojeBR());
        if (!av || av.tipo !== 'esgotado') return;
        ev.preventDefault();
        avisoAntes(av, 'Abrir para montar ou ensaiar', () => { location.href = linkAula(a); });
      };
      el.querySelector('[data-acao="link"]').onclick = () => {
        const av = D.avisoLimite(c, a.ultima_vez === D.hojeBR());
        if (av && av.tipo === 'esgotado') return avisoAntes(av, 'Copiar o link mesmo assim', () => copiar(linkAula(a), 'Link copiado! Cole no Dinamiquei do PowerPoint.'));
        copiar(linkAula(a), 'Link copiado! Cole no Dinamiquei do PowerPoint.');
      };
      el.querySelector('[data-acao="copia"]').onclick = () => fazerCopia(a);
      el.querySelector('[data-acao="apagar"]').onclick = () => apagar(a);
    });
    if (bemvindo && /bemvindo=1/.test(location.search)) history.replaceState(null, '', location.pathname);
  }

  // o aviso do limite antes de abrir a aula
  function avisoAntes(av, rotulo, seguir) {
    modal('<h2>' + esc(av.titulo) + '</h2><p class="dica" style="margin-bottom:12px">' + esc(av.texto) + '</p>' +
      '<div id="avResp"></div><div class="acoes"><button class="btn btn-secundario" data-quero>Quero aulas sem limite</button>' +
      '<button class="btn btn-principal" data-seguir>' + esc(rotulo) + '</button></div>', (f, fechar) => {
      f.querySelector('[data-seguir]').onclick = () => { fechar(); seguir(); };
      const q = f.querySelector('[data-quero]');
      if (dados.educador.interesse) { q.textContent = '✓ Você já pediu o plano completo'; q.disabled = true; }
      q.onclick = async () => {
        q.disabled = true;
        try {
          await D.interesse('aulas'); dados.educador.interesse = true;
          f.querySelector('#avResp').innerHTML = '<div class="aviso-mentorei">✓ Pronto! Avisamos a equipe da Mentorei e vamos falar com você pelo e-mail da sua conta.</div>';
          q.textContent = 'Interesse registrado';
        } catch (e) { f.querySelector('#avResp').innerHTML = '<div class="aviso">' + esc(e.message) + '</div>'; q.disabled = false; }
      };
    });
  }

  function novaAula() {
    modal('<h2>Nova aula</h2><div class="cad-campo"><label for="naTitulo">Nome da aula (aparece no telão e no celular da turma)</label>' +
      '<input id="naTitulo" maxlength="80" placeholder="Ex.: Comunicação para líderes · Encontro 1"></div>' +
      '<div id="naResp"></div><div class="acoes"><button class="btn btn-secundario" data-fechar>Cancelar</button><button class="btn btn-principal" id="naIr">Criar e abrir</button></div>', (f, fechar) => {
      const campo = f.querySelector('#naTitulo');
      setTimeout(() => campo.focus(), 50);
      const ir = async () => {
        const b = f.querySelector('#naIr'); b.disabled = true;
        try {
          const j = await D.api('nova_aula', { titulo: campo.value.trim() || 'Minha aula' });
          location.href = linkAula(j.aula);
        } catch (e) { f.querySelector('#naResp').innerHTML = '<div class="aviso">' + esc(e.message) + '</div>'; b.disabled = false; }
      };
      f.querySelector('#naIr').onclick = ir;
      campo.addEventListener('keydown', ev => { if (ev.key === 'Enter') ir(); });
    });
  }

  async function fazerCopia(a) {
    try { await D.api('duplicar', { sessao: a.id }); toast('Cópia pronta!'); carregar(); }
    catch (e) { toast(e.message, true); }
  }

  function apagar(a) {
    modal('<h2>Apagar a aula?</h2><p class="dica">"' + esc(a.titulo) + '" some da sua lista, com os slides, as atividades e as respostas. Não dá para desfazer.</p>' +
      '<div class="acoes"><button class="btn btn-secundario" data-fechar>Cancelar</button><button class="btn btn-perigo" id="apIr">Apagar</button></div>', (f, fechar) => {
      f.querySelector('#apIr').onclick = async ev => {
        ev.currentTarget.disabled = true;
        try { await D.api('apagar', { sessao: a.id }); fechar(); toast('Aula apagada.'); carregar(); }
        catch (e) { fechar(); toast(e.message, true); }
      };
    });
  }

  async function querCompleto() {
    try {
      await D.interesse('minhas_aulas');
      dados.educador.interesse = true;
      modal('<h2>Pronto!</h2><p class="dica">Avisamos a equipe da Mentorei. Vamos falar com você pelo e-mail da sua conta para contar como funciona o plano completo: a IA que monta as interações lendo os seus slides, aulas sem limite e turmas maiores.</p>' +
        '<div class="acoes"><button class="btn btn-principal" data-fechar>Combinado</button></div>');
      desenhar(false);
    } catch (e) { toast(e.message, true); }
  }

  $('btnSair').onclick = () => { D.sair(); telaEntrar('entrar', 'Você saiu da sua conta neste navegador.'); };

  const senha = location.hash.match(/senha=([A-Za-z0-9_-]{30,100})/);
  if (senha) telaSenhaNova(senha[1]);
  else carregar();
})();
