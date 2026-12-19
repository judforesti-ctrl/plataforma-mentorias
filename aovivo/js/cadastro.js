/* Dinamiquei grátis · formulário de cadastro (usado na página do presente e em Minhas aulas) */
(function () {
  const D = window.Dinamiquei;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ATUACOES = [['professor', 'Professor(a)'], ['consultor', 'Consultor(a)'], ['mentor', 'Mentor(a)'], ['treinador', 'Treinador(a) ou facilitador(a)'],
    ['palestrante', 'Palestrante'], ['lider', 'Líder de equipe'], ['rh', 'RH ou T&D'], ['outro', 'Outro']];
  const ONDE = [['online', 'On-line'], ['presencial', 'Presencial'], ['ambos', 'Os dois']];
  const TURMAS = [['ate10', 'Até 10'], ['ate30', '10 a 30'], ['ate100', '30 a 100'], ['mais', 'Mais de 100']];

  function utm() {
    const q = new URLSearchParams(location.search), u = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref'].forEach(k => { if (q.get(k)) u[k] = q.get(k).slice(0, 120); });
    if (document.referrer && !document.referrer.startsWith(location.origin)) u.veio_de = document.referrer.slice(0, 120);
    return Object.keys(u).length ? u : null;
  }

  const chips = (nome, lista) => '<div class="cad-chips" role="radiogroup">' + lista.map(([v, t]) =>
    '<label class="cad-chip"><input type="radio" name="' + nome + '" value="' + v + '"><span>' + esc(t) + '</span></label>').join('') + '</div>';

  function montar(caixa, op) {
    op = op || {};
    caixa.innerHTML =
      '<form class="cad-form" novalidate>' +
      '<div class="cad-linha"><div class="cad-campo"><label for="cadNome">Seu nome</label><input id="cadNome" name="nome" autocomplete="name" maxlength="80" required></div>' +
      '<div class="cad-campo"><label for="cadZap">WhatsApp <small>(com DDD)</small></label><input id="cadZap" name="whatsapp" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(19) 99999-9999"></div></div>' +
      '<div class="cad-campo"><label for="cadEmail">E-mail</label><input id="cadEmail" name="email" type="email" autocomplete="email" maxlength="160" required></div>' +
      '<div class="cad-campo"><label for="cadSenha">Crie uma senha <small>(8 caracteres ou mais)</small></label><div class="cad-senha"><input id="cadSenha" name="senha" type="password" autocomplete="new-password" minlength="8" maxlength="200" required><button type="button" class="cad-ver" aria-label="Mostrar a senha">Mostrar</button></div></div>' +
      '<div class="cad-campo"><span class="cad-rotulo">Você atua como</span>' + chips('atuacao', ATUACOES) + '</div>' +
      '<div class="cad-campo"><label for="cadArea">Sobre o que você ensina? <small>(opcional)</small></label><input id="cadArea" name="area" maxlength="120" placeholder="Ex.: liderança, vendas, finanças, idiomas"></div>' +
      '<div class="cad-linha"><div class="cad-campo"><span class="cad-rotulo">Suas aulas são</span>' + chips('onde', ONDE) + '</div>' +
      '<div class="cad-campo"><span class="cad-rotulo">Tamanho da turma</span>' + chips('turma', TURMAS) + '</div></div>' +
      '<input type="text" name="bot" tabindex="-1" autocomplete="off" class="cad-bot" aria-hidden="true">' +
      '<label class="cad-check"><input type="checkbox" name="conteudos"><span>Quero receber da Mentorei dicas para aulas com mais participação, ferramentas e convites (dá para sair quando quiser).</span></label>' +
      '<label class="cad-check"><input type="checkbox" name="termos" required><span>Li e aceito os <a href="/presente/termos.html" target="_blank" rel="noopener">termos de uso e a privacidade</a>. O Dinamiquei é para turmas de adultos.</span></label>' +
      '<div class="cad-erro oculto" role="alert"></div>' +
      '<button class="btn btn-principal btn-bloco cad-enviar" type="submit">' + esc(op.botao || 'Criar minha conta grátis') + '</button>' +
      '<p class="cad-rodape">Já tem conta? <a href="/minhas-aulas.html">Entrar</a></p>' +
      '</form>';
    const f = caixa.querySelector('form');
    const erro = f.querySelector('.cad-erro');
    const ver = f.querySelector('.cad-ver');
    ver.onclick = () => { const s = f.senha; s.type = s.type === 'password' ? 'text' : 'password'; ver.textContent = s.type === 'password' ? 'Mostrar' : 'Esconder'; };
    f.onsubmit = async ev => {
      ev.preventDefault();
      erro.classList.add('oculto');
      const v = n => (f[n] && f[n].value || '').trim();
      const radio = n => { const r = f.querySelector('input[name="' + n + '"]:checked'); return r ? r.value : ''; };
      const falha = (msg, campo) => { erro.textContent = msg; erro.classList.remove('oculto'); if (campo && f[campo]) f[campo].focus(); };
      if (v('nome').length < 2) return falha('Escreva o seu nome.', 'nome');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))) return falha('Confira o e-mail.', 'email');
      if ((f.senha.value || '').length < 8) return falha('A senha precisa ter pelo menos 8 caracteres.', 'senha');
      if (!f.termos.checked) return falha('Para criar a conta, marque que leu e aceita os termos de uso.');
      const b = f.querySelector('.cad-enviar'); const txt = b.textContent;
      b.disabled = true; b.textContent = 'Criando a sua conta...';
      try {
        const j = await D.api('cadastrar', {
          nome: v('nome'), email: v('email'), whatsapp: v('whatsapp'), senha: f.senha.value,
          atuacao: radio('atuacao'), area: v('area'), onde: radio('onde'), turma: radio('turma'),
          conteudos: f.conteudos.checked, termos: f.termos.checked, bot: v('bot'), origem: op.origem || 'pagina-presente', utm: utm(),
        });
        if (!j.token) throw new Error('Não deu certo agora. Tente de novo.');
        D.entrou(j);
        if (op.aoCriar) op.aoCriar(j); else location.href = '/minhas-aulas.html?bemvindo=1';
      } catch (e) {
        falha(e.message);
        if (e.dados && e.dados.existe) erro.innerHTML = esc(e.message) + ' <a href="/minhas-aulas.html">Entrar agora</a>';
        b.disabled = false; b.textContent = txt;
      }
    };
    return f;
  }

  window.DinamiqueiCadastro = { montar };
})();
