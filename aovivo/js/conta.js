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

  window.Dinamiquei = { api, entrou, sair, eu, token: () => ler(CHAVE), interesse, nomeMes, diaRenova, textoCreditos };
})();
