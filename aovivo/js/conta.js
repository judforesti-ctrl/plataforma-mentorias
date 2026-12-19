/* Dinamiquei grátis · conta do educador (e-mail e senha), guardada neste navegador.
   A conta não é o login da plataforma da Mentorei: tudo passa por /api/dinamiquei. */
(function () {
  const CHAVE = 'dinamiquei_token', EU = 'dinamiquei_eu';
  const ler = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const gravar = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };

  async function api(acao, dados) {
    let r;
    try {
      r = await fetch('/api/dinamiquei', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ acao, token: ler(CHAVE) || undefined }, dados || {})) });
    } catch (e) { throw new Error('Sem conexão com a internet. Confira e tente de novo.'); }
    let j = null;
    try { j = await r.json(); } catch (e) {}
    if (r.status === 429 && !(j && j.mensagem)) throw new Error('Muitos pedidos seguidos. Espere um minutinho e tente de novo.');
    if (!r.ok || !j || j.ok === false) {
      if (j && j.sair) sair(true);
      const er = new Error((j && j.mensagem) || 'Não deu certo agora. Tente de novo.');
      er.dados = j || {}; er.status = r.status;
      throw er;
    }
    return j;
  }

  function entrou(j) {
    if (j && j.token) gravar(CHAVE, j.token);
    if (j && j.educador) gravar(EU, JSON.stringify(j.educador));
  }
  function sair(soLocal) {
    const t = ler(CHAVE);
    gravar(CHAVE, null); gravar(EU, null);
    if (!soLocal && t) fetch('/api/dinamiquei', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'sair', token: t }) }).catch(() => {});
  }
  function eu() { try { return JSON.parse(ler(EU)) || null; } catch (e) { return null; } }

  // "quero o plano completo": registra uma vez por lugar e avisa a Mentorei (sem conta neste navegador, leva para Minhas aulas)
  async function interesse(onde) {
    if (!ler(CHAVE)) return false;
    await api('interesse', { onde });
    return true;
  }

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function nomeMes(aaaamm) { const m = Number(String(aaaamm || '').slice(5, 7)); return MESES[m - 1] || ''; }
  // "1º de janeiro" a partir de 2027-01-01
  function diaRenova(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return 'o mês que vem';
    const d = Number(m[3]);
    return (d === 1 ? '1º' : d) + ' de ' + MESES[Number(m[2]) - 1];
  }
  function textoCreditos(c) {
    if (!c || c.plano !== 'gratis') return '';
    const mes = nomeMes(c.mes);
    return c.usadas + ' de ' + c.limite + ' aulas ao vivo de ' + mes + ' usadas · até ' + c.limite_pessoas + ' pessoas por aula';
  }

  // hoje no horário de Brasília (AAAA-MM-DD), o mesmo dia que o banco usa para contar as aulas
  function hojeBR() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  // o aviso do limite ANTES da aula: 'esgotado' (as aulas do mês acabaram) ou 'ultima' (esta vai usar a última)
  // contouHoje: esta aula já contou hoje (então pode seguir sem aviso)
  function avisoLimite(c, contouHoje) {
    if (!c || c.plano !== 'gratis' || contouHoje || c.contou_hoje) return null;
    const mes = nomeMes(c.mes), volta = diaRenova(c.renova_em);
    if (c.esgotado || c.usadas >= c.limite) {
      return { tipo: 'esgotado', titulo: 'As aulas grátis de ' + mes + ' acabaram',
        texto: 'Você já usou as ' + c.limite + ' aulas ao vivo grátis de ' + mes + '. Até ' + volta + ', as suas aulas recebem só 2 pessoas: dá para montar e ensaiar, mas a turma não consegue entrar. Quem tentar vai ver no celular que a aula ainda não pode receber a turma.' };
    }
    if (c.limite - c.usadas === 1) {
      return { tipo: 'ultima', titulo: (c.limite === 1 ? 'Esta é a sua aula grátis de ' : 'Esta é a sua última aula grátis de ') + mes,
        texto: (c.usadas ? 'Você já usou ' + c.usadas + ' das ' + c.limite + ' aulas ao vivo grátis de ' + mes + '. ' : '') +
          'Esta aula vai contar assim que começar com 3 pessoas ou mais. Depois dela, até ' + volta + ', as próximas aulas recebem só 2 pessoas. Cada aula recebe até ' + c.limite_pessoas + ' pessoas.' };
    }
    return null;
  }

  window.Dinamiquei = { api, entrou, sair, eu, token: () => ler(CHAVE), interesse, nomeMes, diaRenova, textoCreditos, hojeBR, avisoLimite };
})();
