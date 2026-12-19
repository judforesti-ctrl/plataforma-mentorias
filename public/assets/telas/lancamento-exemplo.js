// Gestão › Lançamentos: o lançamento de exemplo (pessoas e números inventados) para mostrar às sócias como funciona.
// Os dados vêm de ../lancamento-exemplo-dados.js. Aqui ficam: a faixa que avisa que é exemplo, as respostas de mentira no lugar do
// servidor (Drive e Meta), e criar ou começar o exemplo de novo.
import { sb, avisar, explicarErro, hojeISO } from '../base.js';
import { montarExemplo, arquivosExemplo, linhasIguais } from '../lancamento-exemplo-dados.js';

export const ehExemplo = (l) => !!(l && l.config && l.config.exemplo);

// no lugar do /api/lancamento: nada sai da plataforma
export function respostaExemplo(corpo) {
  const hoje = hojeISO();
  switch (corpo.acao) {
    case 'listar': return { ok: true, arquivos: arquivosExemplo(corpo.pasta, hoje), completo: true };
    case 'pastas': return { ok: true };
    case 'situacao': return { ok: true, exemplo: true };
    case 'meta': return { ok: false, exemplo: true, mensagem: 'No exemplo, os números não vêm da Meta. No lançamento de verdade, este botão traz sozinho os números dos anúncios e dos posts, quando a conta da Meta estiver ligada.' };
    case 'subir': return { ok: false, exemplo: true, mensagem: 'No exemplo, o arquivo não vai para o Drive. No lançamento de verdade, ele sobe para a pasta do lançamento e aparece aqui.' };
    case 'acesso': return { ok: false, exemplo: true, mensagem: 'No exemplo, ninguém recebe acesso de verdade. No lançamento de verdade, a pessoa passa a poder subir e mudar arquivos na pasta do Drive.' };
    default: return { ok: false, exemplo: true, mensagem: 'No exemplo, isso não é feito de verdade.' };
  }
}

// faixa no alto de cada página do exemplo
export function faixaExemplo() {
  return `<div class="aviso lc-exemplo mb"><b>Lançamento de exemplo.</b> As pessoas, os números e os arquivos são inventados, para mostrar como o painel funciona.
    Pode clicar e mexer à vontade: nada daqui vai para o Financeiro, o Checklist, as Aprovações, as Vendas, o Drive ou a Meta.
    <span class="linha mt" style="gap:8px;margin-top:8px"><button class="btn peq" type="button" data-exemplo-recomecar>Começar o exemplo de novo</button>
    <button class="btn-link peq" type="button" data-exemplo-tirar>Tirar o exemplo da lista</button></span></div>`;
}

// explica o que o botão faz no lançamento de verdade
export function soNoDeVerdade(texto) {
  avisar(`No exemplo, nada é criado. ${texto}`);
}

async function idsDosExemplos() {
  const r = await sb.from('lancamentos').select('id').not('config->exemplo', 'is', null);
  if (r.error) throw r.error;
  return (r.data || []).map((x) => x.id);
}

// apaga os exemplos (o banco apaga junto as pessoas, peças, posts, decisões e visitas deles)
export async function tirarExemplos() {
  const ids = await idsDosExemplos();
  if (!ids.length) return;
  const r = await sb.from('lancamentos').delete().in('id', ids);
  if (r.error) throw r.error;
}

export async function criarExemplo() {
  const eq = await sb.from('perfis').select('id, nome, email, tambem_mentor').eq('papel', 'admin').eq('ativo', true).order('nome');
  if (eq.error) throw eq.error;
  const x = montarExemplo({ equipe: eq.data || [], hoje: hojeISO() });
  const passos = [['lancamentos', [x.lancamento]], ['lancamento_pecas', x.pecas], ['lancamento_posts', x.posts], ['lancamento_pessoas', x.pessoas],
    ['lancamento_decisoes', x.decisoes], ['lancamento_visitas', x.visitas]];
  for (const [tabela, linhas] of passos) {
    if (!linhas.length) continue;
    const r = await sb.from(tabela).insert(linhasIguais(linhas));
    if (r.error) { if (tabela !== 'lancamentos') await sb.from('lancamentos').delete().eq('id', x.lancamento.id); throw r.error; }
  }
  return x.lancamento.id;
}

// os dois botões da faixa valem em qualquer página do exemplo
let ligado = false;
export function ligarBotoesExemplo() {
  if (ligado) return;
  ligado = true;
  document.addEventListener('click', async (ev) => {
    const recomecar = ev.target.closest('[data-exemplo-recomecar]');
    const tirar = ev.target.closest('[data-exemplo-tirar]');
    if (!recomecar && !tirar) return;
    if (recomecar && !confirm('Começar o exemplo de novo? O que foi mexido no exemplo some e ele volta como no começo, com as datas contadas a partir de hoje.')) return;
    if (tirar && !confirm('Tirar o exemplo da lista de lançamentos? Dá para criar de novo quando quiser, pelo link no fim da lista.')) return;
    const b = recomecar || tirar; b.disabled = true;
    try {
      await tirarExemplos();
      if (recomecar) { const id = await criarExemplo(); avisar('Exemplo pronto, como novo.'); location.hash = `#/lancamentos/${id}`; }
      else { avisar('Exemplo tirado da lista.'); location.hash = '#/lancamentos'; }
    } catch (e) { avisar(explicarErro(e), true); b.disabled = false; }
  });
}

export const linkCriarExemplo = () => '<p class="peq apagado mt2">Quer mostrar para alguém como funciona? <button class="btn-link peq" type="button" id="lc-criar-exemplo">Criar um lançamento de exemplo</button> (pessoas e números inventados; nada sai da plataforma).</p>';
export function ligarCriarExemplo(el) {
  const b = el.querySelector('#lc-criar-exemplo');
  if (!b) return;
  b.addEventListener('click', async () => {
    b.disabled = true;
    try { const id = await criarExemplo(); location.hash = `#/lancamentos/${id}`; } catch (e) { avisar(explicarErro(e), true); b.disabled = false; }
  });
}

