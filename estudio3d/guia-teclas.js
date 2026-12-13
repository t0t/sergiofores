// Guía de controles al entrar (Sergio, 12/12/2026: «una pequeña animación minimalista con microanimaciones que dé al
// usuario la explicación de que puede usar las teclas del teclado y navegar por la web 3D»; 13/12/2026: «yo uso las 4
// flechas del teclado en lugar de WASD. No quedan claros los controles en la animación inicial. Además hay que tener en
// cuenta el dispositivo desde el que se entra a la web, por ejemplo un pc con ratón no navega igual que un ipad o un
// macbook con trackpad»).
// Enseña solo lo que sirve a quien entra, abajo y en el centro, cada grupo con su rótulo:
//   · teclado: ↑ ↓ caminar, ← → girar (W y S también caminan y encienden su flecha), y el puntero para mirar:
//     ratón (arrastrar) o trackpad (dos dedos);
//   · táctil: el círculo para caminar y el dedo que arrastra para mirar.
// De dónde sale: antes de que el visitante toque nada, de lo que declara el navegador (puntero fino o táctil); después,
// de lo que hace de verdad, que manda: una tecla pasa la guía a teclado (un iPad con teclado), un toque la pasa a
// táctil (un portátil con pantalla táctil) y el trackpad, que no se anuncia, se reconoce por cómo desplaza (en los dos
// ejes, o a pasos muy pequeños). Las piezas se mueven solas en bucle; cuando el visitante usa un control se enciende el
// suyo y poco después la guía se va. Si no toca nada, se va sola.
const BUCLE = 4.8, PASO = 0.5, ESPERA = 0.9;      // segundos: vuelta completa, entre tecla y tecla, antes de la primera
const TRAS_USO = 3200, SIN_USO = 16000, TRAS_CAMBIO = 9000;   // milisegundos hasta retirarse
const FLECHA = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';
const GESTOS = {
  raton: '<svg viewBox="0 0 40 28"><path d="M9 14H3m2.5-3L3 14l2.5 3M31 14h6m-2.5-3 2.5 3-2.5 3"/><g class="mueve"><rect x="14" y="3" width="12" height="22" rx="6"/><path class="lleno" d="M14 12V9a6 6 0 0 1 6-6v9z"/></g></svg>',
  trackpad: '<svg viewBox="0 0 40 28"><rect x="3" y="3" width="34" height="22" rx="3"/><g class="mueve"><circle class="lleno" cx="17" cy="14" r="2.4"/><circle class="lleno" cx="23" cy="14" r="2.4"/></g></svg>',
  circulo: '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="12"/><circle class="lleno sube" cx="14" cy="16" r="4.5"/></svg>',
  dedo: '<svg viewBox="0 0 40 28"><path d="M6 14h28" stroke-dasharray="1.5 3.5"/><circle class="lleno mueve largo" cx="20" cy="14" r="4.5"/></svg>',
};
const TECLAS = { ArrowUp: 'ArrowUp', KeyW: 'ArrowUp', ArrowDown: 'ArrowDown', KeyS: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };
const grupos = (modo, puntero) => modo === 'tactil'
  ? [{ gesto: 'circulo', rotulo: 'Caminar' }, { gesto: 'dedo', rotulo: 'Mirar' }]
  : [{ clase: 'guia-vertical', rotulo: 'Caminar', teclas: ['ArrowUp', 'ArrowDown'] }, { clase: 'guia-flechas', rotulo: 'Girar', teclas: ['ArrowLeft', 'ArrowRight'] }, { gesto: puntero, rotulo: 'Mirar' }];
const LECTOR = {
  tactil: s => `Mueve el círculo para ${s}caminar. Arrastra con un dedo para mirar.`,
  raton: s => `Flechas arriba y abajo para ${s}caminar, izquierda y derecha para girar. Arrastra con el ratón para mirar.`,
  trackpad: s => `Flechas arriba y abajo para ${s}caminar, izquierda y derecha para girar. Desliza dos dedos en el trackpad para mirar.`,
};
export const esTrackpad = e => e.deltaMode === 0 && !e.ctrlKey && (e.deltaX !== 0 || Math.abs(e.deltaY) < 30);
let guia = null;

export function mostrar({ sentado = false } = {}) {
  if (guia) return;
  const tactilDeEntrada = matchMedia('(pointer:coarse)').matches;
  const s = { modo: tactilDeEntrada ? 'tactil' : 'teclado', puntero: 'raton' };
  guia = document.createElement('div'); guia.className = 'guia'; guia.setAttribute('role', 'status');
  guia.style.setProperty('--bucle', BUCLE + 's');
  let teclas = new Map(), reloj;
  function pintar() {
    let n = 0;
    guia.classList.remove('usada'); guia.dataset.modo = s.modo; guia.dataset.puntero = s.puntero;
    guia.innerHTML = grupos(s.modo, s.puntero).map((g, i) => `<div class="guia-grupo"${g.gesto ? ` data-gesto="${g.gesto}"` : ''}>` + (g.gesto
      ? `<div class="gesto" aria-hidden="true" style="--e:${(n++ * 0.06).toFixed(2)}s">${GESTOS[g.gesto]}</div>`
      : `<div class="${g.clase}" aria-hidden="true">${g.teclas.map(codigo => `<span class="tecla" data-tecla="${codigo}" style="--e:${(n * 0.06).toFixed(2)}s;--d:${(ESPERA + n++ * PASO + i * 0.1).toFixed(2)}s">${FLECHA}</span>`).join('')}</div>`)
      + `<p aria-hidden="true" style="--e:${(n * 0.06).toFixed(2)}s">${g.rotulo}</p></div>`).join('')
      + `<span class="solo-lector">${LECTOR[s.modo === 'tactil' ? 'tactil' : s.puntero](sentado ? 'levantarte y ' : '')}</span>`;
    teclas = new Map([...guia.querySelectorAll('.tecla')].map(t => [t.dataset.tecla, t]));
  }
  const plazo = ms => { clearTimeout(reloj); reloj = setTimeout(retirar, ms); };
  function cambiar(cambio) { Object.assign(s, cambio); pintar(); plazo(TRAS_CAMBIO); }
  function usada() { if (!guia.classList.contains('usada')) { guia.classList.add('usada'); plazo(TRAS_USO); } }
  function gesto(nombre) { const g = guia.querySelector(`[data-gesto="${nombre}"]`); if (!g) return; g.classList.add('hecho'); usada(); }
  function retirar() {
    clearTimeout(reloj);
    for (const [t, f] of oyentes) removeEventListener(t, f, true);
    guia.classList.add('fuera'); const g = guia; setTimeout(() => g.remove(), 600);
  }
  function baja(e) {
    const codigo = TECLAS[e.code]; if (!codigo || e.metaKey || e.ctrlKey || e.altKey) return;
    if (s.modo !== 'teclado') cambiar({ modo: 'teclado' });
    teclas.get(codigo)?.classList.add('pulsada'); usada();
  }
  function sube(e) { teclas.get(TECLAS[e.code])?.classList.remove('pulsada'); }
  function suelta() { teclas.forEach(t => t.classList.remove('pulsada')); }
  function puntero(e) {
    if (e.pointerType === 'touch') {
      if (s.modo !== 'tactil') return cambiar({ modo: 'tactil' });
      gesto(e.target.closest?.('#joystick') ? 'circulo' : 'dedo');
    } else if (s.modo === 'tactil') cambiar({ modo: 'teclado' });
    else if (e.target.tagName === 'CANVAS') gesto(s.puntero);
  }
  function rueda(e) {
    if (s.modo !== 'teclado' || !esTrackpad(e)) return;
    if (s.puntero !== 'trackpad') return cambiar({ puntero: 'trackpad' });
    gesto('trackpad');
  }
  const oyentes = [['keydown', baja], ['keyup', sube], ['blur', suelta], ['pointerdown', puntero], ['wheel', rueda]];
  for (const [t, f] of oyentes) addEventListener(t, f, { capture: true, passive: true });
  pintar(); document.body.append(guia); plazo(SIN_USO);
}
