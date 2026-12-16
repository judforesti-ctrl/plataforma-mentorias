// Retrospectiva 2026 dentro da plataforma (script 93; pedido da Juliana, 16/12/2026: "quero que todos os mentores, na próxima vez
// que entrarem na plataforma, já recebam suas retrospectivas; a Cintia também, e as sócias também").
// A página de cada pessoa fica no site próprio (retrospectiva-mentorei.netlify.app/<nome>-<código>/); o endereço está em
// public.retrospectivas (cada um lê só a sua pela RLS). Na primeira tela depois do primeiro acesso, se ainda não viu, abre em tela
// cheia sozinha (marca visto_em pela rpc retrospectiva_vista). "Minimizar" (botão da própria página, que avisa por postMessage;
// no computador também o botão daqui, Esc ou o Voltar do celular) fecha, e o botão "✨ Retrospectiva 2026" no canto deixa rever.
// Sem o script 93, ou sem retrospectiva para a pessoa, nada aparece. Administração "vendo como" outra pessoa: nada abre nem grava.
import { sb, verComo, esc } from '../base.js';

const ANO = 2026;
const BOTAO_ATE = '2027-03-01';            // depois disso o botão do canto some (o endereço continua valendo)
const ORIGEM = 'https://retrospectiva-mentorei.netlify.app';

let estado = null;        // { url, visto_em } ou false (não tem) ou null (ainda não lido)
let lendo = null;
let aberta = null;        // { fundo, voltar }

async function ler(perfilId) {
  if (estado !== null) return estado;
  if (!lendo) {
    lendo = (async () => {
      try {
        const { data, error } = await sb.from('retrospectivas').select('url, visto_em')
          .eq('perfil_id', perfilId).eq('ano', ANO).eq('ativo', true).maybeSingle();
        estado = !error && data && data.url && data.url.startsWith(ORIGEM) ? data : false;
      } catch (_) { estado = false; } // sem o script 93
      return estado;
    })();
  }
  return lendo;
}

function marcarVista() {
  sb.rpc('retrospectiva_vista', { p_ano: ANO }).then(() => {}, () => {});
}

function botaoDoCanto() {
  if (document.querySelector('.retro-botao') || new Date().toISOString().slice(0, 10) >= BOTAO_ATE) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'retro-botao';
  b.setAttribute('aria-label', 'Ver a sua retrospectiva 2026');
  b.innerHTML = '<span aria-hidden="true">✨</span> Retrospectiva 2026';
  b.addEventListener('click', () => abrir(false));
  document.body.appendChild(b);
}

function fechar({ doVoltar = false } = {}) {
  if (!aberta) return;
  const { fundo, primeira } = aberta;
  aberta = null;
  fundo.remove();
  document.documentElement.classList.remove('retro-aberta');
  window.removeEventListener('message', aoMensagem);
  window.removeEventListener('popstate', aoVoltar);
  document.removeEventListener('keydown', aoTecla);
  // o "Voltar" do celular já tirou o passo do histórico; pelos botões, tira o passo que a abertura pôs
  if (!doVoltar && history.state && history.state.retrospectiva) history.back();
  const b = document.querySelector('.retro-botao');
  if (b) b.focus({ preventScroll: true });
  if (primeira && b) dica(b);
}

// depois da primeira vez: balão em cima do botão do canto (um aviso no pé da tela cobriria o botão no celular)
function dica(botao) {
  const d = document.createElement('div');
  d.className = 'retro-dica';
  d.setAttribute('role', 'status');
  d.textContent = 'Quando quiser rever a sua retrospectiva, é só tocar aqui.';
  document.body.appendChild(d);
  botao.classList.add('pulsa');
  const tirar = () => { d.remove(); botao.classList.remove('pulsa'); };
  setTimeout(tirar, 6000);
  botao.addEventListener('click', tirar, { once: true });
}

function aoMensagem(ev) {
  if (ev.origin !== ORIGEM) return;
  if (ev.data && ev.data.tipo === 'retrospectiva-minimizar') fechar();
}
function aoVoltar() { fechar({ doVoltar: true }); }
function aoTecla(ev) { if (ev.key === 'Escape') fechar(); }

function abrir(primeira) {
  if (aberta || !estado) return;
  const url = `${estado.url}${estado.url.includes('?') ? '&' : '?'}plataforma=1`;
  const fundo = document.createElement('div');
  fundo.className = 'retro-fundo';
  fundo.setAttribute('role', 'dialog');
  fundo.setAttribute('aria-modal', 'true');
  fundo.setAttribute('aria-label', 'Sua retrospectiva 2026 na Mentorei');
  fundo.innerHTML = `<iframe src="${esc(url)}" title="Sua retrospectiva 2026 na Mentorei"
      allow="web-share; clipboard-write; fullscreen" allowfullscreen></iframe>
    <button type="button" class="retro-fechar" aria-label="Minimizar a retrospectiva e voltar para a plataforma">Minimizar ✕</button>`;
  fundo.querySelector('.retro-fechar').addEventListener('click', () => fechar());
  document.body.appendChild(fundo);
  document.documentElement.classList.add('retro-aberta');
  aberta = { fundo, primeira };
  window.addEventListener('message', aoMensagem);
  try { history.pushState({ ...(history.state || {}), retrospectiva: true }, ''); } catch (_) { /* navegador sem histórico */ }
  window.addEventListener('popstate', aoVoltar);
  document.addEventListener('keydown', aoTecla);
  const quadro = fundo.querySelector('iframe');
  quadro.addEventListener('load', () => { try { quadro.focus(); } catch (_) { /* nada */ } }, { once: true });
  marcarVista();
}

// Chamada pelo app.js depois de abrir cada tela (fora do primeiro acesso).
export async function retrospectiva(ctx) {
  if (verComo || !ctx || !ctx.perfil) return;
  const r = await ler(ctx.perfil.id);
  if (!r) return;
  botaoDoCanto();
  if (!r.visto_em) {
    r.visto_em = new Date().toISOString();   // abre sozinha uma vez só
    abrir(true);
  }
}
