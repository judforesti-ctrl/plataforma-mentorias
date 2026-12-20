// Navegação da plataforma: confere o login, monta o menu de cada papel e abre a tela pedida no endereço (#/...).
import { sb, sessaoAtual, meuPerfil, registrarAcesso, sair, esc, explicarErro, verComo, sairDoVerComo } from './base.js';
import { montarMenu } from './menu.js';
import { ligarBuscaNosSelects } from './busca-select.js';
import { ligarNumerosQueCabem } from './numeros-cabem.js';
import { temMarca } from './marca.js';
import { aplicarMarca } from './telas/area-aluno.js';
import { VERSAO as CONTRATO_VERSAO, LIBERADO as CONTRATO_LIBERADO, liberadoSemAssinar } from './contrato-mentor.js';

const tela = document.getElementById('tela');
ligarBuscaNosSelects();   // caixas de empresa e listas compridas ganham pesquisa (busca-select.js)
ligarNumerosQueCabem();   // número grande que não cabe no cartão diminui a letra (numeros-cabem.js, pedido da Viviane 16/12/2026)

const sessao = await sessaoAtual();
if (!sessao) {
  // ferramenta aberta ao público (QR code de app.html#/ferramenta/<id>): quem não tem login vai direto para a versão aberta
  const f = location.hash.match(/^#\/ferramenta\/([\w-]+)/);
  const o = f && (await import('./ferramentas-online.js')).ONLINE[f[1]];
  // link direto para uma tela (ex.: o pedido de aprovação do WhatsApp): depois de entrar, a pessoa volta para ela
  const volta = /^#\/[\w/-]+$/.test(location.hash) ? `/?volta=${encodeURIComponent(`/app.html${location.hash}`)}` : '/';
  location.replace(o && o.publica ? o.url : volta); throw new Error('sem login');
}

let perfil;
try { perfil = await meuPerfil(); } catch (e) { tela.innerHTML = `<div class="aviso erro">${esc(explicarErro(e))}</div>`; throw e; }

if (!perfil) {
  tela.innerHTML = `<div class="cartao" style="max-width:560px;margin:40px auto">
    <h2>Seu acesso ainda não foi liberado</h2>
    <p class="mt apagado">O e-mail ${esc(sessao.user.email)} não tem convite ativo na plataforma. Fale com a administração da Mentorei.</p>
    <button class="btn mt" id="sair2">Sair</button></div>`;
  document.getElementById('sair2').onclick = sair;
  throw new Error('sem perfil');
}
if (!perfil.ativo) {
  tela.innerHTML = `<div class="cartao" style="max-width:560px;margin:40px auto"><h2>Acesso desativado</h2>
    <p class="mt apagado">Fale com a administração da Mentorei.</p><button class="btn mt" id="sair2">Sair</button></div>`;
  document.getElementById('sair2').onclick = sair;
  throw new Error('inativo');
}

// vendo como o mentor vê (administração): não conta como entrada dele
if (!verComo) registrarAcesso(perfil.id);

// Contrato de prestação de serviço (script 55): só o mentor parceiro (papel 'mentor') assina. Pendente = ainda não assinou a versão
// atual. Sem o script 55, nada muda. Liberado pela administração sem assinar (contrato-mentor.js) = não está pendente.
let contratoPendente = null;
if (perfil.papel === 'mentor' && CONTRATO_LIBERADO) {
  try {
    const { data, error } = await sb.from('contratos_mentor').select('aceito_em, visto_em, adiado_em').eq('perfil_id', perfil.id).eq('versao', CONTRATO_VERSAO).maybeSingle();
    if (!error && !(data && data.aceito_em) && !liberadoSemAssinar(data)) contratoPendente = { visto_em: data ? data.visto_em : null };
  } catch (_) { /* sem o script 55 */ }
}
const contratoAdiado = () => { try { return sessionStorage.getItem('mentorei.contratoDepois') === CONTRATO_VERSAO; } catch (_) { return false; } };

const ehAdmin = perfil.papel === 'admin';
const atende = perfil.papel === 'mentor' || perfil.tambem_mentor;
// tipo de atendimento: individual (padrão) e/ou mentoria em grupo
const individual = atende && perfil.atende_individual !== false;
const grupo = atende && perfil.atende_grupo === true;

const mentorado = perfil.papel === 'mentorado';
// aluno de turma (script 44); um mentorado individual que também faz uma trilha ganha "Minha trilha" no menu
const aluno = perfil.papel === 'aluno';
let trilhas = [];
if (aluno || mentorado) {
  try { const { data } = await sb.rpc('minhas_trilhas'); trilhas = Array.isArray(data) ? data : []; } catch (_) { /* sem o script 44 */ }
}
const temTrilha = aluno || trilhas.length > 0;
// Planejamento 2027 (script 72): administração sempre; mentor só se a administração incluiu (planejamento_membros)
let noPlanejamento = ehAdmin;
if (!ehAdmin && atende) {
  try { const { data } = await sb.rpc('planejamento_nivel'); noPlanejamento = !!data; } catch (_) { /* sem o script 72 */ }
}
// Aprovações (script 97): a administração sempre; o mentor só depois de ser marcado em algum pedido
let nasAprovacoes = ehAdmin;
if (!ehAdmin && atende) {
  try { const { count } = await sb.from('aprovacao_pessoas').select('aprovacao_id', { count: 'exact', head: true }).eq('perfil_id', perfil.id); nasAprovacoes = (count || 0) > 0; } catch (_) { /* sem o script 97 */ }
}
// RH da empresa cliente (script 49): só o painel da empresa (números) e os dados dele; as cores do cliente vêm na própria tela
const rh = perfil.papel === 'rh';
if (rh) { document.documentElement.classList.add('area-aluno'); document.documentElement.dataset.menu = 'lateral'; }
// Aluno e mentorado (opção A, 28/10/2026): menu sempre na lateral, sem a escolha do formato, e com as cores do cliente
// (empresas.marca: a do programa do mentorado ou a da trilha; sem marca = cores da Mentorei) no menu e nas telas.
if (aluno || mentorado) {
  document.documentElement.classList.add('area-aluno');
  document.documentElement.dataset.menu = 'lateral';
  let marca = trilhas[0] && trilhas[0].marca;
  if (mentorado) {
    const { data } = await sb.from('mentorados').select('programa:programas(empresa:empresas(marca))').eq('perfil_id', perfil.id).maybeSingle();
    const m = data && data.programa && data.programa.empresa && data.programa.empresa.marca;
    if (temMarca(m)) marca = m;
  }
  aplicarMarca(marca);
}

// Menu: UMA lista (grupo → itens com nome, ícone, rota e quem pode ver), usada pelos dois formatos (topo e lateral) e pelo celular.
// As permissões são as mesmas do menu antigo; grupo sem nenhum item visível some. O mentorado continua com os 3 itens dele
// (Minha mentoria, Ferramentas, Meus dados), todos em Mentoria.
// Grupo RH (pedido da Juliana, 08/12/2026: "assim como temos Mentoria, Gestão e Negócio, quero outro para o RH, com tudo que o RH
// precisa"): painel da empresa, ROI dos treinamentos (Acordo de Resultados, números, pesquisas) e, só para a administração, os
// acessos do RH de cada cliente. Para o RH do cliente ele vem primeiro; para a administração, depois de Operações (ex-Negócio).
const GRUPO_RH = { id: 'rh', nome: 'RH', icone: 'building-2', itens: [
  { nome: 'Painel da empresa', icone: 'layout-dashboard', rota: '#/rh', pode: rh || ehAdmin },
  { nome: 'ROI dos treinamentos', icone: 'target', rota: '#/roi', pode: rh || ehAdmin },
  { nome: 'Pesquisas de resultado', icone: 'clipboard-list', rota: '#/roi/pesquisas', pode: rh || ehAdmin },
  { nome: 'Acessos do RH', icone: 'key-round', rota: '#/rh-acessos', pode: ehAdmin },
] };
const GRUPOS = [
  ...(rh ? [GRUPO_RH] : []),
  { id: 'mentoria', nome: aluno || mentorado || rh ? 'Minha área' : 'Mentoria', icone: 'compass', itens: [
    // Meu perfil no alto de Mentoria (pedido da Juliana, 18/12/2026; antes ficava no fim de Gestão)
    { nome: 'Meu perfil', icone: 'circle-user', rota: '#/perfil', pode: !mentorado && !aluno && !rh },
    { nome: 'Mentorados', icone: 'users', rota: '#/mentorados', pode: ehAdmin },
    { nome: 'Meus mentorados', icone: 'user-check', rota: '#/meus', pode: individual },
    { nome: ehAdmin ? 'Turmas' : 'Minhas turmas', icone: 'layers', rota: '#/turmas', pode: ehAdmin || grupo },
    { nome: ehAdmin ? 'Agenda' : 'Minha agenda', icone: 'calendar', rota: '#/agenda', pode: ehAdmin || atende },
    { nome: 'Arsenal', icone: 'wrench', rota: '#/arsenal', pode: ehAdmin || atende },
    { nome: 'Minha mentoria', icone: 'compass', rota: '#/minha-area', pode: mentorado },
    { nome: 'Minha trilha', icone: 'layers', rota: '#/trilha', pode: temTrilha },
    { nome: 'Ferramentas', icone: 'wrench', rota: '#/biblioteca', pode: mentorado },
    { nome: 'Meus dados', icone: 'circle-user', rota: '#/perfil', pode: mentorado || aluno || rh },
    { nome: 'Meu contrato', icone: 'file-signature', rota: '#/contrato', pode: perfil.papel === 'mentor' && CONTRATO_LIBERADO },
    { nome: 'Notas fiscais', icone: 'wallet', rota: '#/notas', pode: perfil.papel === 'mentor' },
    { nome: 'Tutoriais', icone: 'circle-play', rota: '#/tutoriais', pode: true },
  ] },
  { id: 'gestao', nome: 'Gestão', icone: 'sliders-horizontal', itens: [
    { nome: 'Painel', icone: 'layout-dashboard', rota: '#/painel', pode: ehAdmin },
    { nome: 'Mentores', icone: 'graduation-cap', rota: '#/mentores', pode: ehAdmin },
    { nome: 'Planejamento 2027', icone: 'compass', rota: '/planejamento.html', pode: noPlanejamento },
    // Estudo de novos investimentos (pedido da Juliana, 18/12/2026): simular curso, formação, contratação… com os números do Financeiro
    { nome: 'Estudo de investimentos', icone: 'calculator', rota: '#/investimentos', pode: ehAdmin },
    // Lançamentos (pedido da Juliana, 19/12/2026, script 108): painel de cada lançamento (site, redes, peças, comercial, dinheiro, decisões)
    { nome: 'Lançamentos', icone: 'rocket', rota: '#/lancamentos', pode: ehAdmin },
    { nome: 'Aulas ao vivo', icone: 'radio', rota: '#/aulas-ao-vivo', pode: ehAdmin },
    { nome: 'Avaliações', icone: 'star', rota: '#/avaliacoes', pode: ehAdmin },
    // Perfis de liderança (pedido da Juliana, 20/12/2026, script 111): resultados do "Qual é o seu perfil de líder?", link e QR por turma, mapa
    { nome: 'Perfis de liderança', icone: 'users-round', rota: '#/perfis-lider', pode: ehAdmin },
  ] },
  // Comercial (pedido da Juliana, 18/12/2026: "onde colocar para não poluir o módulo de vendas, mas conectado com todo o restante"):
  // o dia a dia de quem vende. Painel do consultor (a casa de quem vende), Conversas (WhatsApp, Instagram e Messenger, script 101)
  // e Vendas, que saiu de Negócio no mesmo dia ("já que temos uma aba Comercial, vamos colocar Vendas embaixo dela"; as telas de
  // Vendas não mudaram). Por enquanto só a administração (sócias e Cintia).
  { id: 'comercial', nome: 'Comercial', icone: 'headset', itens: [
    { nome: 'Painel do consultor', icone: 'gauge', rota: '#/comercial', pode: ehAdmin },
    { nome: 'Conversas', icone: 'messages-square', rota: '#/conversas', pode: ehAdmin },
    { nome: 'Vendas', icone: 'trending-up', rota: '#/vendas', pode: ehAdmin },
  ] },
  // Operações (era "Negócio"; pedido da Juliana, 18/12/2026): relatórios, cadastro dos clientes, financeiro, equipe e, vindos de
  // Gestão no mesmo dia, convites, contrato dos mentores, checklist, aprovações, certificados e importar planilha.
  // Checklist e Aprovações continuam aparecendo para o mentor (as mesmas permissões de antes).
  { id: 'operacoes', nome: 'Operações', icone: 'briefcase', itens: [
    { nome: 'Relatórios', icone: 'bar-chart-3', rota: '#/relatorios', pode: ehAdmin },
    { nome: 'Cadastro dos clientes', icone: 'contact', rota: '#/clientes', pode: ehAdmin },
    { nome: 'Financeiro', icone: 'wallet', rota: '#/financeiro', pode: ehAdmin },
    { nome: 'Equipe', icone: 'users-round', rota: '#/equipe', pode: ehAdmin },
    { nome: 'Convites', icone: 'mail', rota: '#/convites', pode: ehAdmin },
    { nome: 'Contrato dos mentores', icone: 'file-signature', rota: '#/contrato', pode: ehAdmin },
    { nome: 'Checklist', icone: 'list-checks', rota: '#/checklist', pode: ehAdmin || atende },
    { nome: 'Aprovações', icone: 'vote', rota: '#/aprovacoes', pode: nasAprovacoes },
    { nome: 'Emitir certificados', icone: 'award', rota: '#/certificados', pode: ehAdmin },
    { nome: 'Importar planilha', icone: 'file-up', rota: '#/importar', pode: ehAdmin },
  ] },
  ...(rh ? [] : [GRUPO_RH]),
];
// papel de quem está usando, em letra pequena embaixo do nome (ex.: "Admin · Mentor(a)")
const papelTexto = [ehAdmin && 'Admin', atende && 'Mentor(a)', mentorado && 'Mentorado(a)', aluno && 'Aluno(a)', rh && 'RH da empresa'].filter(Boolean).join(' · ');
const menu = montarMenu(document.getElementById('navegacao'), { grupos: GRUPOS, usuario: { nome: perfil.nome, papel: papelTexto, foto: perfil.foto_url }, aoSair: sair });

const inicio = ehAdmin ? '#/painel' : individual ? '#/meus' : grupo ? '#/turmas' : atende ? '#/perfil' : aluno ? '#/trilha' : rh ? '#/rh' : '#/minha-area';

// telas: cada uma é um módulo com render(ctx, elemento, parametros)
const ROTAS = {
  'primeiro-acesso': () => import('./telas/primeiro-acesso.js'),
  painel: () => import('./telas/admin.js'),
  equipe: () => import('./telas/equipe.js'),
  importar: () => import('./telas/importar.js'),
  mentorados: () => import('./telas/mentorados.js'),
  meus: () => import('./telas/mentorados.js'),
  mentorado: () => import('./telas/ficha.js'),
  mentores: () => import('./telas/mentores.js'),
  perfil: () => import('./telas/perfil.js'),
  'minha-area': () => import('./telas/minha-area.js'),
  biblioteca: () => import('./telas/biblioteca.js'),
  arsenal: () => import('./telas/arsenal.js'),
  'carregar-arsenal': () => import('./telas/carregar-arsenal.js'),
  sessao: () => import('./telas/sessao.js'),
  relatorios: () => import('./telas/relatorios.js'),
  ferramenta: () => import('./telas/ferramenta-online.js'),
  pessoa: () => import('./telas/perfil.js'),
  turmas: () => import('./telas/turmas.js'),
  turma: () => import('./telas/turmas.js'),
  modulo: () => import('./telas/turmas.js'),
  'importar-proposta': () => import('./telas/importar-proposta.js'),
  agenda: () => import('./telas/agenda.js'),
  vendas: () => import('./telas/vendas.js'),
  comercial: () => import('./telas/comercial.js'),
  conversas: () => import('./telas/conversas.js'),
  financeiro: () => import('./telas/financeiro.js'),
  investimentos: () => import('./telas/investimentos.js'),
  lancamentos: () => import('./telas/lancamentos.js'),
  clientes: () => import('./telas/clientes.js'),
  checklist: () => import('./telas/checklist.js'),
  aprovacoes: () => import('./telas/aprovacoes.js'),
  'relatorio-turmas': () => import('./telas/relatorio-turmas.js'),
  'relatorio-mentorado': () => import('./telas/relatorio-mentorado.js'),
  'relatorio-empresa': () => import('./telas/relatorio-empresa.js'),
  'horas-mentores': () => import('./telas/horas-mentores.js'),
  avaliacoes: () => import('./telas/avaliacoes.js'),
  'perfis-lider': () => import('./telas/perfis-lider.js'),
  'aulas-ao-vivo': () => import('./telas/aulas-ao-vivo.js'),
  convites: () => import('./telas/convites.js'),
  certificados: () => import('./telas/certificados.js'),
  trilha: () => import('./telas/minha-trilha.js'),
  rh: () => import('./telas/painel-rh.js'),
  roi: () => import('./telas/roi.js'),
  'rh-acessos': () => import('./telas/rh-acessos.js'),
  contrato: () => import('./telas/contrato.js'),
  notas: () => import('./telas/notas-mentor.js'),
  tutoriais: () => import('./telas/tutoriais.js'),
};

// Marca no menu a página atual e devolve o caminho "Grupo › Página" (escondido no primeiro acesso, quando o menu fica escondido).
function montarTopo(atual, restrito) {
  const achado = menu.atualizar({ rota: `#/${atual}`, restrito, nome: ctx.perfil.nome });
  const caminho = document.createElement('nav');
  caminho.className = 'mn-caminho';
  caminho.setAttribute('aria-label', 'Você está em');
  if (achado) caminho.innerHTML = `<span>${esc(achado.grupo.nome)}</span><span aria-hidden="true">›</span><b>${esc(achado.item.nome)}</b>`;
  else caminho.hidden = true;
  return caminho;
}

const ctx = { perfil, ehAdmin, atende, temTrilha, contratoPendente, recarregarPerfil: async () => { perfil = await meuPerfil(); ctx.perfil = perfil; return perfil; } };

// "Ver como o mentor vê": faixa no alto de toda tela, com o caminho de volta para a visão da administração
function faixaVerComo() {
  const f = document.createElement('div');
  f.className = 'ver-como';
  f.innerHTML = `<span>👁 Você está vendo a plataforma como <b>${esc(verComo.nome || perfil.nome)}</b> vê. Nada do que fizer aqui é gravado.</span>
    <button class="btn peq" type="button">Voltar para a minha visão</button>`;
  f.querySelector('button').addEventListener('click', (ev) => { ev.currentTarget.disabled = true; sairDoVerComo(); });
  return f;
}

let telaAtual = null;
async function abrir() {
  const precisaPrimeiroAcesso = !verComo && (!ctx.perfil.termo_aceito_em || !ctx.perfil.dados_completos);
  let [rota, ...params] = location.hash.replace(/^#\/?/, '').split('/');
  if (precisaPrimeiroAcesso) rota = 'primeiro-acesso';
  else if (ctx.contratoPendente && !verComo && !contratoAdiado() && rota !== 'contrato') rota = 'contrato';
  if (!rota || !ROTAS[rota]) { location.replace(inicio); return; }
  if (telaAtual && telaAtual.sair) telaAtual.sair();
  const caminho = montarTopo(rota === 'mentorado' || rota === 'sessao' ? (ehAdmin ? 'mentorados' : 'meus') : rota === 'carregar-arsenal' ? 'arsenal'
    : rota === 'ferramenta' ? (params[1] ? (ehAdmin || atende ? 'turmas' : 'trilha') : perfil.papel === 'mentorado' ? 'minha-area' : 'arsenal') : rota === 'pessoa' ? (params[1] === 'mentores' ? 'mentores' : 'equipe') : rota === 'turma' || rota === 'modulo' || rota === 'importar-proposta' || (rota === 'trilha' && (ehAdmin || atende)) ? 'turmas' : rota === 'relatorio-turmas' || rota === 'relatorio-mentorado' || rota === 'relatorio-empresa' || rota === 'horas-mentores' ? 'relatorios' : rota === 'roi' ? (params[0] === 'pesquisas' ? 'roi/pesquisas' : 'roi') : rota,
  precisaPrimeiroAcesso);
  // cada tela nasce num elemento novo, para os cliques de uma tela não se acumularem na outra
  const alvo = document.createElement('div');
  alvo.innerHTML = '<p class="carregando">Carregando…</p>';
  tela.replaceChildren(...(verComo ? [faixaVerComo()] : []), caminho, alvo);
  try {
    const mod = await ROTAS[rota]();
    telaAtual = (await mod.render({ ...ctx, rota }, alvo, params)) || null;
    // quem ainda está sem foto vê o convite para colocar, logo abaixo do título da tela
    // contrato deixado para depois: faixa no alto de toda tela até assinar
    if (ctx.contratoPendente && rota !== 'contrato' && !precisaPrimeiroAcesso) {
      const faixa = document.createElement('div');
      faixa.className = 'aviso';
      faixa.style.margin = '0 0 14px';
      faixa.innerHTML = 'Falta assinar o seu <b>contrato de prestação de serviço</b> com a Mentorei. <a href="#/contrato">Ler e assinar</a>';
      const cab = alvo.querySelector('.cab');
      if (cab) cab.after(faixa); else alvo.prepend(faixa);
    }
    // primeira tela de quem ainda não viu os vídeos da série dele (script 63): faixa "Comece por aqui"
    if (`#/${rota}` === inicio && !precisaPrimeiroAcesso && !ehAdmin) {
      const { lembreteTutoriais } = await import('./telas/tutoriais.js');
      const faixa = await lembreteTutoriais(ctx);
      const cab = faixa && alvo.querySelector('.cab');
      if (faixa) { if (cab) cab.after(faixa); else alvo.prepend(faixa); }
    }
    // Retrospectiva 2026 (script 93): abre sozinha uma vez em tela cheia e deixa o botão do canto para rever (telas/retrospectiva.js)
    if (!precisaPrimeiroAcesso) import('./telas/retrospectiva.js').then((m) => m.retrospectiva(ctx)).catch(() => {});
    if (!ctx.perfil.foto_url && !precisaPrimeiroAcesso) {
      const { lembreteFoto } = await import('./telas/foto-lembrete.js');
      const faixa = lembreteFoto(ctx, rota);
      const cab = faixa && alvo.querySelector('.cab');
      if (faixa) { if (cab) cab.after(faixa); else alvo.prepend(faixa); }
    }
  } catch (e) {
    console.error(e);
    alvo.innerHTML = `<div class="aviso erro">Não foi possível abrir esta tela: ${esc(explicarErro(e))}</div>`;
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', abrir);
// foto nova de quem está usando (Meu perfil, primeiro acesso ou a faixa de lembrete): vale na hora, no menu e nas telas
window.addEventListener('mentorei:foto', (ev) => { ctx.perfil.foto_url = ev.detail; menu.foto(ev.detail); });
ctx.irPara = (h) => { if (location.hash === h) abrir(); else location.hash = h; };
// Aprovações esperando a resposta de quem está usando: número no item do menu (atualiza ao responder e a cada 5 minutos)
async function contarAprovacoes() {
  if (!nasAprovacoes || verComo) return;
  try { const { quantosEsperando } = await import('./telas/aprovacoes.js'); const r = await quantosEsperando(perfil.id); menu.contador('#/aprovacoes', r.n); } catch (_) { /* sem o script 97 */ }
}
window.addEventListener('mentorei:aprovacoes', contarAprovacoes);
setInterval(contarAprovacoes, 300000);
contarAprovacoes();
// Conversas esperando resposta (script 101): número no item Conversas = as da pessoa + as sem dono (a cada minuto e quando a tela avisa)
async function contarConversas() {
  if (!ehAdmin || verComo) return;
  try {
    const { count, error } = await sb.from('conversas').select('id', { count: 'exact', head: true }).eq('situacao', 'aberta').eq('esperando', true).or(`responsavel_id.eq.${perfil.id},responsavel_id.is.null`);
    if (!error) menu.contador('#/conversas', count || 0);
  } catch (_) { /* sem o script 101 */ }
}
window.addEventListener('mentorei:conversas', contarConversas);
setInterval(contarConversas, 60000);
contarConversas();
// Clientes passados para quem está usando e ainda não aceitos (script 103): número no item Vendas (Meu dia mostra os pedidos)
async function contarRepasses() {
  if (!ehAdmin || verComo) return;
  try {
    const { count, error } = await sb.from('repasses').select('id', { count: 'exact', head: true }).eq('situacao', 'pendente').eq('para_id', perfil.id);
    if (!error) menu.contador('#/vendas', count || 0);
  } catch (_) { /* sem o script 103 */ }
}
window.addEventListener('mentorei:repasses', contarRepasses);
setInterval(contarRepasses, 300000);
contarRepasses();
ctx.inicio = inicio;
// a tela recebe uma cópia do ctx: assinar o contrato precisa limpar o pendente do original
ctx.contratoAssinado = () => { ctx.contratoPendente = null; };
abrir();
