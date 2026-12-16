// Números grandes que cabem no cartão (pedido da Viviane, 16/12/2026, print da Visão geral do Financeiro: "R$ 225.103,13" e
// "R$ 257.882,24" cortados no fim). Vale para TODO cartão de número da plataforma (.numero > b): se o número não cabe na
// largura do cartão, a letra diminui só o necessário (até 15 px); se cabe, fica com o tamanho de sempre. Refaz quando a tela
// muda (MutationObserver) e quando a janela muda de largura.
const MINIMO = 15;

// largura que o cartão oferece (sem o recuo) e largura que o texto do número ocupa
function espaco(b) {
  const c = b.parentElement;
  if (!c) return 0;
  const s = getComputedStyle(c);
  return c.clientWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0);
}
function largura(b) {
  const r = document.createRange();
  r.selectNodeContents(b);
  return r.getBoundingClientRect().width;
}

function caber(b) {
  b.style.fontSize = '';
  const cabe = espaco(b);
  if (cabe <= 0) return;
  let usa = largura(b);
  if (usa <= cabe + 1) return;
  const atual = parseFloat(getComputedStyle(b).fontSize) || 34;
  let tam = Math.max(MINIMO, Math.floor(atual * cabe / usa));
  b.style.fontSize = `${tam}px`;
  // a conta é aproximada (espaço entre as letras): acerta de 1 em 1 px
  usa = largura(b);
  while (tam > MINIMO && usa > cabe + 1) { tam -= 1; b.style.fontSize = `${tam}px`; usa = largura(b); }
}

export function ajustarNumeros(raiz = document) {
  raiz.querySelectorAll('.numero > b').forEach(caber);
}

// setTimeout (e não requestAnimationFrame): numa aba escondida o requestAnimationFrame fica parado e a conta não acontecia
let pedido = 0;
const agendar = () => { if (pedido) return; pedido = setTimeout(() => { pedido = 0; ajustarNumeros(); }, 40); };

export function ligarNumerosQueCabem() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('resize', agendar);
  document.addEventListener('visibilitychange', agendar);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(agendar).observe(document.documentElement);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(agendar);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', agendar);
  agendar();
}
