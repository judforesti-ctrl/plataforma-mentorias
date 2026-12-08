// Pesquisas de resultado de um acordo (aba do painel do ROI, script 89). Cada pesquisa é um link público e anônimo
// (pesquisa.html?t=<código>) para um público (participantes, gestores, equipes, áreas parceiras, mentores) e um momento.
// "Antes e agora na mesma resposta" (retro) serve para o piloto com treinamento que já aconteceu: a pessoa diz como era antes
// (lembrando) e como está hoje. As respostas só aparecem no painel com 3 ou mais. Link, QR code e mensagem pronta de WhatsApp.
import { sb, esc, dataBR, avisar, explicarErro } from '../base.js';
import * as R from '../roi-regras.js';
import { linkPesquisa } from './roi-dados.js';

export async function render(ctx, el, d, recarregar) {
  const A = d.acordo, cfg = d.cfg;
  const precisa = new Set(cfg.indicadores.filter((i) => i.tipo === 'percepcao').flatMap((i) => i.avaliadores || []));
  if (cfg.indicadores.some((i) => i.tipo === 'horas') || cfg.indicadores.some((i) => i.tipo === 'numero')) { precisa.add('participante'); precisa.add('gestor'); }
  const jaPassou = A.fim && A.fim < new Date().toISOString().slice(0, 10);
  const momentoSugerido = jaPassou ? (R.MOMENTOS_PESQUISA.filter((m) => m.id !== 'inicio' && R.dataDoMomento(A, m.id) && R.dataDoMomento(A, m.id) <= new Date().toISOString().slice(0, 10)).pop() || { id: 'fim' }).id : 'inicio';
  const perguntas = (pub) => { const q = R.perguntasDaPesquisa(cfg, pub); return [q.criterios.length && `${q.criterios.length} ${q.criterios.length === 1 ? 'critério' : 'critérios'} de comportamento`, q.horas && 'horas ganhas', q.atribuicao && 'quanto veio do treinamento e certeza', q.aplicacao && 'aplicação', q.barreiras && 'o que atrapalhou', q.exemplo && 'exemplo de resultado'].filter(Boolean).join(', '); };

  el.innerHTML = `<div class="cartao"><h3>Nova pesquisa</h3>
      <p class="peq apagado">Anônima: ninguém se identifica. O painel mostra as respostas a partir de 3 pessoas. ${precisa.size ? `Este acordo precisa de pesquisa com: <b>${[...precisa].map((p) => R.PUBLICOS[p].nome.toLowerCase()).join(', ')}</b>.` : ''}</p>
      <div class="grade g4 mt">
        <div class="campo"><label for="pq-pub">Para quem</label><select id="pq-pub">${Object.entries(R.PUBLICOS).map(([k, v]) => `<option value="${k}"${k === [...precisa][0] ? ' selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></div>
        <div class="campo"><label for="pq-mom">Momento</label><select id="pq-mom">${R.MOMENTOS_PESQUISA.map((m) => `<option value="${m.id}"${m.id === momentoSugerido ? ' selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></div>
        <div class="campo"><label for="pq-fecha">Fecha em (opcional)</label><input id="pq-fecha" type="date"></div>
        <label class="check" style="align-self:end"><input type="checkbox" id="pq-retro"${jaPassou ? ' checked' : ''}> Perguntar "antes" e "agora" na mesma resposta</label>
      </div>
      <p class="peq apagado mt" id="pq-perg"></p>
      <div class="linha mt"><button class="btn pri" type="button" id="pq-criar">Criar a pesquisa</button></div></div>
    <div id="pq-lista" class="mt"></div>`;
  const $ = (s) => el.querySelector(s);
  const mostrarPerguntas = () => { const t = perguntas($('#pq-pub').value); $('#pq-perg').textContent = t ? `Perguntas: ${t}.` : 'Esta pesquisa ficaria só com o exemplo de resultado: marque, no acordo, quem avalia cada percepção.'; };
  $('#pq-pub').addEventListener('change', mostrarPerguntas);
  mostrarPerguntas();
  $('#pq-criar').addEventListener('click', async (ev) => {
    ev.currentTarget.disabled = true;
    const { error } = await sb.from('roi_pesquisas').insert({ acordo_id: A.id, publico: $('#pq-pub').value, momento: $('#pq-mom').value, retro: $('#pq-retro').checked, fecha_em: $('#pq-fecha').value || null });
    if (error) { avisar(explicarErro(error), true); ev.currentTarget.disabled = false; return; }
    avisar('Pesquisa criada. Copie o link ou mande pelo WhatsApp.');
    recarregar();
  });

  const lista = d.pesquisas;
  $('#pq-lista').innerHTML = !lista.length ? '<div class="vazio">Nenhuma pesquisa ainda.</div>' : `<div class="grade g2">${lista.map((p) => `<div class="cartao roi-pq">
      <div class="linha"><h3 style="flex:1">${esc(R.PUBLICOS[p.publico].nome)}</h3><span class="selo ${p.aberta ? 'ok' : 'neutro'}">${p.aberta ? 'Aberta' : 'Fechada'}</span></div>
      <p class="peq apagado">${esc(R.MOMENTO_PESQUISA[p.momento].nome)}${p.retro ? ' · pergunta antes e agora' : ''}${p.fecha_em ? ` · fecha em ${dataBR(p.fecha_em)}` : ''} · criada em ${dataBR(p.criado_em)}</p>
      <div class="linha mt"><div class="numero"><b>${p.n}</b><span>${p.n === 1 ? 'resposta' : 'respostas'}${p.n < R.MINIMO_RESPOSTAS ? ' (aparecem a partir de 3)' : ''}</span></div><canvas width="120" height="120" data-qr="${esc(p.token)}" aria-label="QR code da pesquisa" style="margin-left:auto;border-radius:8px"></canvas></div>
      <div class="linha mt"><button class="btn peq pri" type="button" data-copiar="${esc(p.token)}">Copiar o link</button>
        <button class="btn peq" type="button" data-whats="${p.id}">WhatsApp</button>
        <a class="btn peq" href="${esc(linkPesquisa(p.token))}" target="_blank" rel="noopener">Ver como fica</a>
        <button class="btn peq" type="button" data-qrb="${esc(p.token)}" data-nome="${esc(R.PUBLICOS[p.publico].nome)}">Baixar o QR code</button>
        <button class="btn peq" type="button" data-abrir="${p.id}" data-v="${p.aberta ? '0' : '1'}">${p.aberta ? 'Fechar' : 'Reabrir'}</button>
        ${p.n === 0 || ctx.ehAdmin ? `<button class="btn peq perigo" type="button" data-apagar="${p.id}" data-n="${p.n}">Apagar</button>` : ''}</div></div>`).join('')}</div>`;

  const { desenharQr } = await import('./avaliacao-modulo.js');
  el.querySelectorAll('[data-qr]').forEach((c) => desenharQr(c, linkPesquisa(c.dataset.qr), 120).catch(() => null));
  el.querySelector('#pq-lista').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.copiar) { const l = linkPesquisa(b.dataset.copiar); try { await navigator.clipboard.writeText(l); avisar('Link copiado.'); } catch (_) { prompt('Copie o link:', l); } return; }
    if (b.dataset.whats) {
      const p = lista.find((x) => x.id === b.dataset.whats);
      const { janelaWhatsApp } = await import('./equipe.js');
      const texto = mensagem(p);
      janelaWhatsApp({ titulo: `Pesquisa · ${R.PUBLICOS[p.publico].nome}`, nota: 'Mande no grupo ou para cada pessoa. A pesquisa é anônima e leva uns 3 minutos.', texto });
      return;
    }
    if (b.dataset.qrb) {
      const c = document.createElement('canvas'); c.width = 900; c.height = 1050;
      const g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 900, 1050);
      g.fillStyle = '#091216'; g.textAlign = 'center'; g.font = '800 54px Manrope, Arial, sans-serif'; g.fillText('Pesquisa de resultado', 450, 90);
      g.fillStyle = '#5F686D'; g.font = '500 30px Inter, Arial, sans-serif'; g.fillText(`${b.dataset.nome} · anônima · 3 minutos`, 450, 140);
      await desenharQr(c, linkPesquisa(b.dataset.qrb), 760, 70, 190);
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `QR pesquisa ${b.dataset.nome}.png`; a.click();
      return;
    }
    if (b.dataset.abrir) {
      const { error } = await sb.from('roi_pesquisas').update({ aberta: b.dataset.v === '1' }).eq('id', b.dataset.abrir);
      if (error) { avisar(explicarErro(error), true); return; }
      recarregar(); return;
    }
    if (b.dataset.apagar) {
      if (!confirm(Number(b.dataset.n) ? `Apagar esta pesquisa e as ${b.dataset.n} respostas dela? Não dá para desfazer.` : 'Apagar esta pesquisa?')) return;
      const { error } = await sb.from('roi_pesquisas').delete().eq('id', b.dataset.apagar);
      if (error) { avisar(explicarErro(error), true); return; }
      recarregar();
    }
  });

  function mensagem(p) {
    const link = linkPesquisa(p.token);
    const sobre = { participante: 'sobre o treinamento que você fez', gestor: 'sobre a pessoa da sua equipe que fez o treinamento', equipe: 'sobre o seu líder, que fez o treinamento', pares: 'sobre a pessoa de outra área que fez o treinamento', mentor: 'sobre a turma' }[p.publico];
    return `Olá! Queremos ouvir você ${sobre} "${A.titulo}". São uns 3 minutos e a pesquisa é anônima: ninguém sabe quem respondeu.\n\n${link}\n\nObrigado!`;
  }
}
