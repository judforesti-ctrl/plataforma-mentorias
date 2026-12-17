// Validar e LIGAR (Vendas › Funis de e-mail › "Validar e ligar", rota #/vendas/funis/ligar). Pedido dela, 16/12/2026:
// "deixe todas as mensagens prontas para eu validar e apenas um botão LIGAR para todos os funis; eu clico e ele envia o primeiro disparo".
// Mostra cada funil com os seus e-mails exatamente como vão chegar, manda os e-mails de teste para ela e, no LIGAR, liga os funis
// marcados (/api/funis acao 'ligar'): o primeiro e-mail sai na hora, dentro do limite de hoje; o resto segue o ritmo de cada funil.
import { sb, esc, dataHoraBR, avisar } from '../base.js';
import { janela, api } from './agenda-dados.js';
import { montarEmail, DIAS_SEMANA, ferramentaDoEmail } from '../funis-regras.js';

const PUBLICO = { clientes: 'Clientes e conhecidos · conta principal do Brevo', frio: 'Lista fria · conta de marketing do Brevo' };
const ritmo = (f) => `${(f.dias_semana || []).slice().sort((a, b) => a - b).map((d) => DIAS_SEMANA[d]).join(', ')}, das ${f.hora_inicio}h às ${f.hora_fim}h`;
const dias = (n) => `${n} ${Number(n) === 1 ? 'dia' : 'dias'}`;
const quando = (e, i) => (i === 0 ? (e.dias_depois ? `${dias(e.dias_depois)} depois de entrar` : 'logo que a pessoa entra')
  : `${dias(e.dias_depois)} depois do anterior`);

export async function paginaLigar(ctx, el) {
  const [f, e, sit, hoje, cfg] = await Promise.all([
    sb.from('funis').select('*').eq('arquivado', false).order('criado_em'),
    sb.from('funil_emails').select('*').eq('ativo', true).order('ordem').order('criado_em'),
    api('/api/funis', { acao: 'situacao' }),
    api('/api/funis', { acao: 'hoje' }),
    sb.from('configuracoes').select('valor').eq('chave', 'funis').maybeSingle(),
  ]);
  if (f.error) throw f.error;
  // quantas pessoas estão em cada funil (contagem no banco: a lista pode passar de mil)
  const qtd = await Promise.all((f.data || []).map((fu) => sb.from('funil_membros').select('id', { count: 'exact', head: true }).eq('funil_id', fu.id).eq('status', 'ativo')));
  const contas = { principal: sit.ok && sit.principal.estado === 'ok', marketing: sit.ok && sit.marketing.estado === 'ok' };
  const lim = (cfg.data && cfg.data.valor) || {};
  const cabe = {
    principal: Math.max(0, ((hoje.limite && hoje.limite.principal) ?? lim.limite_principal ?? 150) - (hoje.principal || 0)),
    marketing: Math.max(0, ((hoje.limite && hoje.limite.marketing) ?? lim.limite_marketing ?? 280) - (hoje.marketing || 0)),
  };
  const funis = (f.data || []).map((fu, i) => {
    const emails = (e.data || []).filter((x) => x.funil_id === fu.id && x.assunto && (x.formato === 'html' ? x.html : x.corpo));
    const pessoas = qtd[i].count || 0;
    const conta = fu.publico === 'frio' ? 'marketing' : 'principal';
    const falta = !emails.length ? 'não tem e-mail pronto' : !contas[conta] ? (conta === 'marketing' ? 'falta ligar a conta de marketing do Brevo' : 'a conta principal do Brevo não respondeu') : '';
    return { ...fu, emails, pessoas, conta, falta };
  });
  const marcados = new Set(funis.filter((x) => !x.ativo && !x.falta).map((x) => x.id));
  const eu = { nome: ctx.perfil.nome || 'Juliana', empresa: 'Empresa Exemplo' };

  el.innerHTML = `
    <p class="peq apagado"><a href="#/vendas/funis">← Funis de e-mail</a></p>
    <h2 style="margin:6px 0 4px">Validar e ligar os funis</h2>
    <p class="apagado" style="max-width:820px">Abra cada e-mail e leia como ele vai chegar (aqui com o seu nome no lugar do nome da pessoa). Se quiser mudar algo,
      clique em <b>Editar</b>. Quando estiver tudo certo, clique em <b>LIGAR</b>: os funis marcados ligam e o primeiro e-mail sai na hora.</p>
    <div class="linha mt" style="gap:8px;flex-wrap:wrap">
      <button class="btn" type="button" id="teste-todos">📩 Mandar todos os e-mails para mim como teste</button>
      <span class="peq apagado">Vão para ${esc(ctx.perfil.email || 'o seu e-mail')}, com [TESTE] no assunto. Nenhum cliente recebe.</span></div>
    <div id="lg-lista" class="grade mt2" style="gap:16px"></div>
    <div class="cartao mt2" id="lg-rodape" style="position:sticky;bottom:10px;z-index:5;border:2px solid var(--petroleo);box-shadow:0 6px 24px rgba(9,18,22,.18)"></div>`;

  const lista = el.querySelector('#lg-lista');
  const desenhar = () => {
    lista.innerHTML = funis.map((fu) => `
      <section class="cartao" data-funil="${fu.id}">
        <div class="linha" style="gap:10px;align-items:flex-start;flex-wrap:wrap">
          <label class="check" style="flex:1;min-width:260px;align-items:flex-start">
            <input type="checkbox" data-marcar="${fu.id}"${marcados.has(fu.id) ? ' checked' : ''}${fu.ativo || fu.falta ? ' disabled' : ''}>
            <span><b style="font-size:17px">${esc(fu.nome)}</b><br><span class="peq apagado">${esc(PUBLICO[fu.publico] || '')} · envia ${esc(ritmo(fu))}</span></span></label>
          ${fu.ativo ? '<span class="selo ok">Já está ligado</span>' : fu.falta ? `<span class="selo alerta">Espera: ${esc(fu.falta)}</span>` : '<span class="selo">Pronto para ligar</span>'}
          <a class="btn peq" href="#/vendas/funis/${fu.id}/emails">Editar</a>
          <button class="btn peq" type="button" data-teste-funil="${fu.id}">📩 Teste deste funil</button>
        </div>
        <p class="peq mt"><b>${fu.pessoas}</b> ${fu.pessoas === 1 ? 'pessoa está' : 'pessoas estão'} no funil${fu.ativo ? '' : ' esperando o primeiro e-mail'} · ${fu.emails.length} e-mail(s) na sequência</p>
        ${fu.falta && fu.conta === 'marketing' ? '<p class="peq apagado">A lista fria sai por uma conta separada do Brevo, para uma reclamação de spam não atrapalhar os convites da plataforma. Assim que essa conta for ligada, este funil aparece aqui pronto para o LIGAR.</p>' : ''}
        <div class="lista mt" style="gap:6px">${fu.emails.map((x, i) => {
          const ferr = ferramentaDoEmail(x);
          return `<details class="lg-email" data-email="${x.id}" style="border:1px solid var(--linha);border-radius:10px;padding:8px 12px">
            <summary style="cursor:pointer"><b>E-mail ${i + 1}</b> · ${esc(quando(x, i))} · <span>${esc(x.assunto)}</span>${ferr ? ` <span class="peq apagado">· pula quem já fez "${esc(ferr)}"</span>` : ''}</summary>
            ${x.preheader ? `<p class="peq apagado mt">Frase que aparece ao lado do assunto: ${esc(x.preheader)}</p>` : ''}
            <iframe title="Prévia: ${esc(x.assunto)}" sandbox="" style="width:100%;height:560px;border:0;border-radius:10px;margin-top:8px;background:#EFE8DA"></iframe>
          </details>`;
        }).join('') || '<p class="apagado peq">Nenhum e-mail ainda.</p>'}</div>
      </section>`).join('');
    desenharRodape();
  };

  const rodape = el.querySelector('#lg-rodape');
  function desenharRodape() {
    const escolhidos = funis.filter((x) => marcados.has(x.id));
    const porConta = (c) => escolhidos.filter((x) => x.conta === c).reduce((s, x) => s + x.pessoas, 0);
    const p = porConta('principal'), mk = porConta('marketing');
    const sobra = Math.max(0, p - cabe.principal) + Math.max(0, mk - cabe.marketing);
    const ligados = funis.filter((x) => x.ativo).length;
    rodape.innerHTML = escolhidos.length ? `<div class="linha" style="gap:14px;flex-wrap:wrap;align-items:center">
        <div style="flex:1;min-width:260px"><b>${escolhidos.length} ${escolhidos.length === 1 ? 'funil marcado' : 'funis marcados'} · ${p + mk} pessoas</b>
          <p class="peq apagado" style="margin:2px 0 0">O primeiro e-mail sai agora${sobra ? `: hoje cabem ${Math.min(p, cabe.principal) + Math.min(mk, cabe.marketing)} (limite por dia do Brevo) e os outros ${sobra} saem no próximo horário de cada funil` : ' para todas'}. Os seguintes seguem o ritmo de cada funil.</p></div>
        <button class="btn pri" type="button" id="ligar" style="font-size:18px;padding:14px 34px;letter-spacing:.06em">LIGAR</button></div>`
      : `<p style="margin:0"><b>${ligados ? `${ligados} ${ligados === 1 ? 'funil já está ligado' : 'funis já estão ligados'}.` : 'Nenhum funil marcado.'}</b>
        <span class="peq apagado">${funis.some((x) => !x.ativo && x.falta) ? 'Os que faltam esperam o que está escrito ao lado deles.' : ''}</span></p>`;
    rodape.querySelector('#ligar')?.addEventListener('click', () => confirmarLigar(escolhidos, p + mk, sobra));
  }

  // prévia: desenha o e-mail só quando ele é aberto
  lista.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (!d.matches || !d.matches('details.lg-email') || !d.open) return;
    const fr = d.querySelector('iframe');
    if (fr.dataset.ok) return;
    const x = (e.data || []).find((y) => y.id === d.dataset.email);
    fr.srcdoc = montarEmail({ ...x, funil: funis.find((f) => f.id === x.funil_id) }, eu, { ler: '#', sair: '#' }).html;
    fr.dataset.ok = '1';
  }, true);
  lista.addEventListener('change', (ev) => {
    const c = ev.target.closest('[data-marcar]'); if (!c) return;
    if (c.checked) marcados.add(c.dataset.marcar); else marcados.delete(c.dataset.marcar);
    desenharRodape();
  });
  lista.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-teste-funil]'); if (!b) return;
    const fu = funis.find((x) => x.id === b.dataset.testeFunil);
    mandarTestes(fu.emails, b);
  });
  el.querySelector('#teste-todos').addEventListener('click', (ev) => mandarTestes(funis.flatMap((x) => x.emails), ev.currentTarget));

  async function mandarTestes(emails, botao) {
    if (!emails.length) return;
    if (!window.confirm(`Mandar ${emails.length} e-mail(s) de teste para ${ctx.perfil.email}?`)) return;
    const rotulo = botao.textContent;
    botao.disabled = true;
    let ok = 0; const erros = [];
    for (const [i, x] of emails.entries()) {
      botao.textContent = `Mandando ${i + 1} de ${emails.length}…`;
      const r = await api('/api/funis', { acao: 'teste', email_id: x.id, para: ctx.perfil.email, nome: eu.nome });
      if (r.ok) ok += 1; else erros.push(`${x.assunto}: ${r.mensagem || 'não consegui'}`);
    }
    botao.disabled = false; botao.textContent = rotulo;
    avisar(erros.length ? `${ok} enviado(s). Não consegui: ${erros.slice(0, 3).join(' · ')}` : `Pronto: ${ok} e-mail(s) de teste a caminho do seu e-mail.`, !!erros.length);
  }

  function confirmarLigar(escolhidos, total, sobra) {
    const j = janela('Ligar os funis e mandar o primeiro e-mail', `
      <p>Vou ligar ${escolhidos.length === 1 ? 'este funil' : `estes ${escolhidos.length} funis`}:</p>
      <ul class="peq" style="padding-left:18px">${escolhidos.map((x) => `<li><b>${esc(x.nome)}</b> · ${x.pessoas} pessoa(s)</li>`).join('')}</ul>
      <p class="mt">O primeiro e-mail sai <b>agora</b> para ${sobra ? `${total - sobra} pessoas; as outras ${sobra} recebem no próximo horário do funil, por causa do limite por dia do Brevo` : `as ${total} pessoas`}.
        Quem já pediu para sair da lista não recebe.</p>
      <div class="linha mt2" style="gap:8px"><button class="btn pri" type="button" id="sim">Sim, ligar e enviar</button><button class="btn" type="button" data-fechar>Ainda não</button></div>`, { largura: 560 });
    j.corpo.querySelector('#sim').addEventListener('click', async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'Ligando…';
      const r = await api('/api/funis', { acao: 'ligar', ids: escolhidos.map((x) => x.id) });
      if (!r.ok) { avisar(r.mensagem || 'Não consegui ligar.', true); ev.target.disabled = false; ev.target.textContent = 'Sim, ligar e enviar'; return; }
      j.corpo.innerHTML = `<div class="aviso ok"><b>${r.ligados.length} ${r.ligados.length === 1 ? 'funil ligado' : 'funis ligados'}.</b> Os e-mails estão saindo agora.</div>
        ${r.fora && r.fora.length ? `<p class="peq mt">Ficaram de fora: ${r.fora.map((x) => `${esc(x.nome)} (${esc(x.motivo)})`).join('; ')}.</p>` : ''}
        <p class="peq apagado mt" id="lg-acomp">Acompanhando o envio…</p>`;
      acompanhar(r.pedido_em, j.corpo.querySelector('#lg-acomp'));
      for (const x of r.ligados) { const fu = funis.find((y) => y.id === x.id); if (fu) fu.ativo = true; marcados.delete(x.id); }
      desenhar();
    });
  }

  // lê o resultado da rodada que o LIGAR pediu (configuracoes.funis_estado), por até 4 minutos
  async function acompanhar(desde, alvo) {
    for (let i = 0; i < 48 && alvo.isConnected; i += 1) {
      await new Promise((ok) => setTimeout(ok, 5000));
      const { data } = await sb.from('configuracoes').select('valor').eq('chave', 'funis_estado').maybeSingle();
      const v = data && data.valor;
      if (v && v.fim && v.fim > desde && v.ligar) {
        alvo.innerHTML = `<b>Primeiro disparo feito às ${esc(dataHoraBR(v.fim))}: ${v.enviados || 0} e-mail(s) enviado(s).</b>
          ${v.erros && v.erros.length ? `<br><span style="color:var(--erro)">${v.erros.map(esc).join('<br>')}</span>` : ''}
          <br>Quem abriu e clicou aparece em cada funil, em Vendas › Funis de e-mail.`;
        return;
      }
    }
    if (alvo.isConnected) alvo.textContent = 'O envio continua em segundo plano. Veja o resultado em Vendas › Funis de e-mail, no quadro "Envio dos e-mails".';
  }

  desenhar();
}

// Cartão no alto da lista de funis: leva para "Validar e ligar".
export function cartaoLigar(funis) {
  const parados = funis.filter((x) => !x.ativo);
  if (!parados.length) return '';
  return `<a class="cartao destaque" href="#/vendas/funis/ligar" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;text-decoration:none;margin-bottom:14px">
    <div style="flex:1;min-width:240px"><b style="font-size:17px">${parados.length} ${parados.length === 1 ? 'funil está pausado' : 'funis estão pausados'}, com os e-mails prontos para você validar</b>
      <p class="peq" style="margin:4px 0 0;opacity:.85">Leia cada e-mail, mande um teste para você e ligue tudo com um clique. O primeiro e-mail sai na hora.</p></div>
    <span class="btn pri" style="font-size:16px;padding:12px 26px">Validar e LIGAR</span></a>`;
}

