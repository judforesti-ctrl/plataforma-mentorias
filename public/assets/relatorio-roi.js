// Relatório de 1 página para a diretoria (relatorio-roi.html?id=<acordo>), ROI dos treinamentos (script 89). Abre com o login
// (RH da empresa ou administração; a RLS decide). Mesmas contas do painel (roi-regras.js). "Baixar o PDF" = impressão do navegador.
import { sb, esc } from './base.js';
import * as R from './roi-regras.js';
import { carregarAcordo, nomeEmpresa } from './telas/roi-dados.js';
import { andares } from './telas/roi-painel.js';

const doc = document.getElementById('doc');
const id = new URLSearchParams(location.search).get('id') || '';
const FUSO = 'America/Sao_Paulo';
const dataCurta = (iso) => (iso ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const dataLonga = (d) => d.toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'long', year: 'numeric' });
document.getElementById('pdf').addEventListener('click', () => window.print());
document.getElementById('voltar').href = `/app.html#/roi/${encodeURIComponent(id)}`;

async function iniciar() {
  const { data: s } = await sb.auth.getSession();
  if (!s.session) { doc.innerHTML = '<p class="aviso">Entre na plataforma para ver o relatório. <a href="/">Entrar</a></p>'; return; }
  let d;
  try { d = await carregarAcordo(id); } catch (e) { doc.innerHTML = `<p class="aviso">Não foi possível abrir o relatório: ${esc(e.message || e)}</p>`; return; }
  if (!d) { doc.innerHTML = '<p class="aviso">Relatório não encontrado (ou sem permissão para ver).</p>'; return; }
  const A = d.acordo, c = R.calcularAcordo(A, d.medicoes, d.pesquisas), inv = c.investimento;
  const empresa = nomeEmpresa(A, d.empresas);
  const marca = !A.exibir_como && d.empresa.marca && d.empresa.marca.logo && d.empresa.marca.logo.caminho ? sb.storage.from('fotos').getPublicUrl(d.empresa.marca.logo.caminho).data.publicUrl : '';
  const temRes = c.comValor > 0;
  document.title = `ROI · ${A.titulo} · ${empresa}`;
  const linhas = c.numeros.map((x) => {
    const i = x.indicador, casas = R.numero(i.casas) ?? 0;
    if (x.horas) return `<tr><td><b>${esc(i.nome)}</b></td><td>${x.mediaPorPessoa != null ? `${R.fmt(x.mediaPorPessoa, 1)} h por semana por pessoa` : '—'}</td><td>${x.ganho ? `${R.fmt(x.ganho)} h (com ${R.pctTexto(x.certeza)} de certeza)` : '—'}</td><td class="v">${x.valor ? R.brl(x.valor) : '—'}</td></tr>`;
    return `<tr><td><b>${esc(i.nome)}</b></td><td>${x.momento ? `${R.fmt(x.base, casas)} → ${R.fmt(x.atual, casas)} <span style="color:var(--apagado)">(${esc(R.MOMENTO[x.momento].curto.toLowerCase())})</span>` : '—'}</td>
      <td>${x.usado ? `${R.fmt(x.ganho, Math.max(casas, x.usado === 'estimativa' ? 1 : 0))} ${esc(i.unidade)}` : '—'}</td><td class="v">${x.valor ? R.brl(x.valor) : i.entra_no_roi ? '—' : 'intangível'}</td></tr>`;
  }).join('');
  const percs = c.percepcoes.filter((p) => p.dif !== null).sort((a, b) => b.dif - a.dif).slice(0, 5);
  const eq = c.equilibrio;
  doc.innerHTML = `<section class="folha">
    <div class="topo"><img src="/assets/logo-escura.png" alt="Mentorei"><span>Retorno do investimento em treinamento · ${esc(empresa)}</span>${marca ? `<img class="cliente" src="${esc(marca)}" alt="${esc(empresa)}">` : ''}</div>
    ${A.simulacao ? '<div class="sim">SIMULAÇÃO: números de exemplo para mostrar como o relatório fica.</div>' : ''}
    <div class="sobre">Relatório para a diretoria</div>
    <h2>${esc(A.titulo)}</h2>
    <p class="linha-sub">${esc(A.fornecedor || 'Mentorei')}${A.participantes ? ` · ${A.participantes} participantes` : ''}${A.inicio ? ` · ${dataCurta(A.inicio)}${A.fim ? ` a ${dataCurta(A.fim)}` : ''}` : ''} · método: ${esc(R.METODOS[c.cfg.metodo].nome.replace(' (recomendado)', '').toLowerCase())}</p>
    <div class="numeros">
      <div class="numero escuro"><b>${temRes ? R.roiTexto(c.roi) : '—'}</b><span>ROI${temRes ? '' : ': aguardando os números'}</span></div>
      <div class="numero"><b>${R.brl(c.beneficio)}</b><span>benefício medido</span></div>
      <div class="numero"><b>${R.brl(inv.total)}</b><span>investimento total</span></div>
      <div class="numero"><b>${temRes && c.porReal != null ? R.brl(c.porReal, 2) : '—'}</b><span>para cada R$ 1 investido</span></div></div>
    <div class="recup"><span>Investimento recuperado</span><span class="trilho"><i style="width:${Math.max(0, Math.min(100, c.recuperado || 0)).toFixed(1)}%"></i></span><b>${c.recuperado != null ? R.pctTexto(c.recuperado) : '—'}</b></div>
    <h3>Os 5 andares do resultado</h3>
    <div class="andares">${andares(d, c).map((x) => `<div class="andar"><small>${x.n} · ${esc(x.nome)}</small><b>${esc(x.valor)}</b><p>${esc(x.texto)}</p></div>`).join('')}</div>
    <h3>O que o treinamento trouxe em números</h3>
    ${linhas ? `<table class="tab"><tr><th>Indicador</th><th>Antes → depois (participantes)</th><th>Ganho do treinamento</th><th>Valor</th></tr>${linhas}
      <tr class="total"><td colspan="3">Benefício total</td><td class="v">${R.brl(c.beneficio)}</td></tr></table>` : '<p>Os números ainda não foram lançados.</p>'}
    <div class="duas">
      <div class="bloco claro"><h4>Ganhos intangíveis (percepções de 1 a 5)</h4>
        ${percs.length ? `<div class="perc"><span></span><span class="c">antes</span><span class="c">agora</span><span class="c">mudou</span>
          ${percs.map((p) => `<span>${esc(p.indicador.nome)}</span><b>${R.fmt(p.base, 1)}</b><b>${R.fmt(p.atual, 1)}</b><b>${R.comSinal(p.dif, 1)}</b>`).join('')}</div>` : '<p>Aguardando as pesquisas (aparecem com 3 respostas ou mais).</p>'}</div>
      <div class="bloco escuro" style="margin-top:0"><h4>Como a conta foi feita</h4><ul>
        <li>Investimento: ${R.brl(inv.treinamento)} do treinamento${inv.horas ? ` + ${R.brl(inv.horas)} das horas dos participantes` : ''}${inv.estrutura + inv.outros ? ` + ${R.brl(inv.estrutura + inv.outros)} de estrutura e outros` : ''}.</li>
        <li>Só o que já aconteceu (até 12 meses), separando o efeito do treinamento e ficando com o número menor.</li>
        ${eq.length ? `<li>Se paga com ${eq.slice(0, 2).map((e) => `${R.fmt(e.unidades, e.unidades % 1 ? 1 : 0)} ${esc(e.indicador.unidade)} ${e.indicador.tipo === 'horas' ? 'ganhas' : e.indicador.sentido === 'cai' ? 'a menos' : 'a mais'} em ${esc(e.indicador.nome.toLowerCase())}`).join(', ou ')}.</li>` : ''}
        <li>Pesquisas anônimas, com 3 respostas ou mais.</li></ul></div></div>
    <div class="rodape-a4"><img src="/assets/logo-escura.png" alt="Mentorei"><span>Gerado pela plataforma Mentorei em ${esc(dataLonga(new Date()))}. Memória de cálculo completa na plataforma.</span></div>
  </section>`;
}
iniciar();
