// Acessos do RH (grupo RH do menu, só administração; pedido da Juliana em 08/12/2026: um lugar com tudo do RH).
// Lista as empresas que já tiveram trilha, mentoria ou acordo de ROI, com quem do RH acompanha cada uma e a situação do convite.
// "Gerenciar" abre a mesma janela do Painel (rh-acesso.js: cadastrar, convidar por e-mail ou WhatsApp, tirar o acesso).
import { sb, esc } from '../base.js';
import { janelaRh } from './rh-acesso.js';

export async function render(ctx, el) {
  if (!ctx.ehAdmin) { el.innerHTML = '<div class="vazio">Só a administração vê esta página.</div>'; return; }
  const [emp, rhs] = await Promise.all([sb.rpc('roi_minhas_empresas'), sb.from('empresa_rh').select('*, perfil:perfis!empresa_rh_perfil_id_fkey(termo_aceito_em)').order('nome')]);
  let empresas = Array.isArray(emp.data) ? emp.data : [];
  if (emp.error) {   // sem o script 89: as empresas com trilha ou mentoria
    const [t, p] = await Promise.all([sb.from('turmas').select('empresa:empresas(id,nome)'), sb.from('programas').select('empresa:empresas(id,nome)')]);
    const m = new Map([...(t.data || []), ...(p.data || [])].map((x) => x.empresa).filter(Boolean).map((e) => [e.id, e]));
    empresas = [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  if (rhs.error) { el.innerHTML = '<div class="aviso">Para dar acesso ao RH, falta rodar o script <b>49-presenca-rh-envios-lembretes.sql</b> no Supabase.</div>'; return; }
  const porEmpresa = new Map();
  for (const r of rhs.data || []) { if (!porEmpresa.has(r.empresa_id)) porEmpresa.set(r.empresa_id, []); porEmpresa.get(r.empresa_id).push(r); }
  const sit = (r) => (!r.ativo ? ['sem acesso', 'neutro'] : r.perfil && r.perfil.termo_aceito_em ? ['já entrou', 'ok'] : r.convidado_em ? ['convidado', 'alerta'] : ['não convidado', 'neutro']);
  const comRh = empresas.filter((e) => porEmpresa.has(e.id)), semRh = empresas.filter((e) => !porEmpresa.has(e.id));
  const linha = (e) => `<tr><td><b>${esc(e.nome)}</b></td>
    <td>${(porEmpresa.get(e.id) || []).map((r) => { const [t, c] = sit(r); return `${esc(r.nome)} <span class="selo ${c}">${t}</span>`; }).join('<br>') || '<span class="apagado peq">ninguém do RH cadastrado</span>'}</td>
    <td style="white-space:nowrap"><button class="btn peq pri" type="button" data-emp="${e.id}">Gerenciar</button> <a class="btn peq" href="#/rh/${e.id}">Ver como o RH vê</a></td></tr>`;
  el.innerHTML = `<div class="cab"><div><h1>Acessos do RH</h1>
      <p class="sub">Quem do RH de cada cliente entra na plataforma. O RH vê só os números da empresa dele e o ROI dos treinamentos (nunca as simulações).</p></div></div>
    <div class="grade g3">
      <div class="cartao numero"><b>${comRh.length}</b><span>empresas com RH cadastrado</span></div>
      <div class="cartao numero"><b>${(rhs.data || []).filter((r) => r.ativo && r.perfil && r.perfil.termo_aceito_em).length}</b><span>pessoas do RH que já entram</span></div>
      <div class="cartao numero"><b>${semRh.length}</b><span>empresas ainda sem RH cadastrado</span></div></div>
    <div class="cartao mt"><div class="linha"><h3 style="flex:1">Empresas</h3><input type="search" id="ra-busca" placeholder="Procurar empresa" style="max-width:280px"></div>
      <div class="tabela mt"><table id="ra-tab"><tr><th>Empresa</th><th>RH</th><th></th></tr>${[...comRh, ...semRh].map(linha).join('')}</table></div></div>`;
  el.querySelector('#ra-busca').addEventListener('input', (ev) => {
    const q = ev.target.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    el.querySelectorAll('#ra-tab tr').forEach((tr, i) => { if (i) tr.hidden = !!q && !tr.textContent.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q); });
  });
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-emp]'); if (!b) return;
    const e = empresas.find((x) => x.id === b.dataset.emp);
    await janelaRh(ctx, e);
    const fundo = document.querySelector('.janela-fundo:last-of-type');
    if (fundo) new MutationObserver((_, obs) => { if (!fundo.isConnected) { obs.disconnect(); render(ctx, el); } }).observe(document.body, { childList: true });
  });
}
