// Guía de teclas al entrar (Sergio, 12/12/2026: «una pequeña animación minimalista con microanimaciones que dé al
// usuario la explicación de que puede usar las teclas del teclado y navegar por la web 3D»).
// Dos grupos de teclas dibujadas abajo, en el centro: W A S D, caminar; ← →, mirar. Se pulsan solas, una tras otra,
// en bucle. En cuanto el visitante pulsa una de verdad, la demostración para y se enciende la tecla que él pulsa;
// poco después la guía se va. Si no toca nada, se va sola. Solo con teclado: en táctil sigue el aviso de texto.
const BUCLE = 5.4, PASO = 0.5, ESPERA = 0.9;      // segundos: vuelta completa, entre tecla y tecla, antes de la primera
const TRAS_USO = 2600, SIN_USO = 16000;           // milisegundos hasta retirarse
const FLECHA = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';
const GRUPOS = [
  { clase: 'guia-wasd', rotulo: 'Caminar', teclas: [['KeyW', 'W'], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D']] },
  { clase: 'guia-flechas', rotulo: 'Mirar', teclas: [['ArrowLeft', FLECHA], ['ArrowRight', FLECHA]] },
];
let guia = null;

export function mostrar({ sentado = false } = {}) {
  if (guia) return;
  guia = document.createElement('div'); guia.className = 'guia'; guia.setAttribute('role', 'status');
  let n = 0;
  guia.innerHTML = GRUPOS.map((g, i) => `<div class="guia-grupo"><div class="${g.clase}" aria-hidden="true">${g.teclas.map(([codigo, cara]) =>
    `<span class="tecla" data-tecla="${codigo}" style="--e:${(n * 0.06).toFixed(2)}s;--d:${(ESPERA + n++ * PASO + i * 0.1).toFixed(2)}s">${cara}</span>`).join('')}</div><p aria-hidden="true" style="--e:${(n * 0.06).toFixed(2)}s">${g.rotulo}</p></div>`).join('')
    + `<span class="solo-lector">W, A, S y D para ${sentado ? 'levantarte y ' : ''}caminar. Flechas izquierda y derecha, o arrastrar, para mirar.</span>`;
  guia.style.setProperty('--bucle', BUCLE + 's');
  document.body.append(guia);
  const teclas = new Map([...guia.querySelectorAll('.tecla')].map(t => [t.dataset.tecla, t]));
  let reloj = setTimeout(retirar, SIN_USO);
  function retirar() {
    clearTimeout(reloj); removeEventListener('keydown', baja); removeEventListener('keyup', sube); removeEventListener('blur', suelta);
    guia.classList.add('fuera'); setTimeout(() => guia.remove(), 600);
  }
  function baja(e) {
    const t = teclas.get(e.code); if (!t || e.metaKey || e.ctrlKey || e.altKey) return;
    t.classList.add('pulsada');
    if (!guia.classList.contains('usada')) { guia.classList.add('usada'); clearTimeout(reloj); reloj = setTimeout(retirar, TRAS_USO); }
  }
  function sube(e) { teclas.get(e.code)?.classList.remove('pulsada'); }
  function suelta() { teclas.forEach(t => t.classList.remove('pulsada')); }
  addEventListener('keydown', baja); addEventListener('keyup', sube); addEventListener('blur', suelta);
}
