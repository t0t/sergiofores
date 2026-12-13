// Panel de la ventana del estudio al patio (Sergio, 12/12/2026: «la ventana que da al patio será un panel donde
// mostraremos información, textos, animaciones, gráficas y/o menú principal»; preguntado: «opaco, menú principal al
// llegar, pantalla encendida»).
// Dos capas con el mismo contenido:
//   · en la escena, una pantalla encendida que llena el hueco, por sus dos caras, la del patio y la del estudio
//     (Sergio, 12/12/2026: «desde dentro del estudio también debe verse html en la pantalla de la ventana»): se pinta
//     en un lienzo 2D y viaja como textura; las plantas la tapan, se refleja en las hojas de la entrada y no deja
//     pasar a nadie ni el sol;
//   · al acercarse (o «Pantalla» en el menú), la cámara se pone delante y encima sale el mismo contenido en HTML de
//     verdad, ajustado al hueco: texto nítido, botones y enlaces reales. Moverse, arrastrar o Esc lo cierran.
// Se navega desde donde se esté (Sergio, 13/12/2026: «haz el camino 1 mixto en las pantallas»): tocar un título del
// menú cambia la página en la propia pantalla de la escena, sin mover la cámara, y el botón «<» de cada página vuelve al menú.
// Acercarse queda para lo que lo necesita (el vídeo, leer el texto): se toca el contenido de la página.
// El contenido vive en PAGINAS: la primera pantalla es el menú principal; cada entrada abre su página.
//
// Segunda pantalla, en el ventanal sur del estudio (Sergio, 13/12/2026: «al clicar en él debe mostrarse info sobre mi
// en otra pantalla que ocupará por defecto el ventanal sur»): la misma pieza, con una sola página, la de Sergio. Se
// llega tocándola o tocando a Sergio, sentado delante (estudio3d/sergio-sentado.js). Solo se ve desde el estudio.
const GRUESO = 0.04, LLENA = 0.8, LLENA_DE_PIE = 0.94;   // fracción de la ventana del navegador que ocupa la pantalla al acercarse (teléfono de pie: casi todo el ancho)
const FONDO_ESTUDIO = 3.9;                        // metros que la cámara puede retirarse dentro del estudio sin salirse por la fachada de enfrente
const LUZ = 2.0, ENTRA = 0.9, SALE = 0.45;        // brillo de la pantalla (lo blanco, tras la exposición); segundos
// Colores: los de la portada (css/tokens.css), leídos de la página; estos son el respaldo.
const token = (nombre, respaldo) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim() || respaldo;
// Blanco de la pantalla dentro de la escena (Sergio, 13/12/2026: «el fondo blanco de las pantallas está demasiado
// quemado, no está engamado con la iluminación de la escena, debería ser un blanco más roto […] un blanco más gris
// claro»): la pantalla no recibe luz, así que su blanco se baja a este tanto para que case con el hormigón que la
// rodea; al acercarse vuelve al blanco entero, que es el de la página que se abre encima.
const BLANCO_EN_ESCENA = 0.62;
const FONDO = token('--color-bg', '#f0f0f0'), TINTA = token('--color-fg', '#111111'), TENUE = token('--color-text-secondary', '#767676');
// Los cuatro títulos de la portada de la web clásica, con su línea y su contenido (Sergio, 13/12/2026: «al clicar en
// los botones de la pantalla debe abrirse el contenido del botón que he clicado no otra pantalla igual»). El
// contenido es el que ya tiene cada título en la web clásica (clasica.html): su imagen o su vídeo y, en la pintura,
// sus textos. «Desarrollo con IA» lleva una animación propia (ANIMACION_UI).
export const PAGINAS = [
  { titulo: 'Me doy cuenta de 01234', linea: 'mi forma de mirar lo que Es', imagen: { src: 'img/lo-que-las-palabras-dicen-poster.webp', alt: 'Vídeo: Lo que las palabras dicen', entera: true, video: 'img/lo-que-las-palabras-dicen_web.mp4' } },   // Sergio, 13/12/2026: «en lugar de la imagen muestra este reel optimizado para web […] con su .srt al lado»: 540 × 960 (18 MB). Lleva los subtítulos dentro de la imagen: el .srt queda junto al vídeo, sin cargarse como pista («los subtítulos aparecen duplicados»)
  { titulo: 'Creo con la palabra', linea: 'hago mis vídeos con la IA', imagen: { src: 'img/corriente-formas-poster.webp', alt: 'Vídeo: Corriente de formas', entera: true, video: 'img/corriente-formas_web.mp4' } },   // el reel, a 540 × 960 para la web (15 MB; se descarga al darle a reproducir)
  { titulo: 'Pinto cuadros', linea: 'cuatro campos de color', imagen: { src: 'img/obras/pinto/s1-mano-bola.webp', alt: 'Mano con una bola de óleo violeta sobre el lienzo' },
    texto: [
      ['El color lo tengo en la palma', 'lo peso con los dedos, lo siento en la piel'],
      ['Los encuentros', 'Mi búsqueda es ir hacia ellos.', 'Un campo cambia con el que tiene al lado. Mis grises guardan un tono escondido, y el vecino lo despierta o lo calla. Creo que un gris así está vivo, porque guarda dos colores dentro.',
        'Sello cada capa con calor y la superficie queda lisa, con un brillo sutil. En el lino quiero que el color pierda materia y se acerque a la luz.',
        'El concepto de mis cuadros es 01234: el camino que hace cada uno, del lienzo vacío a la pintura terminada. Se explica por pasos, pero en la tela pasa todo a la vez.'],
      ['En el estudio', 'Ahora tengo unos cincuenta cuadros curándose, a la espera de otra veladura. Todavía no toca enseñarlos.'],
    ] },
  { titulo: 'Desarrollo con IA', linea: 'diseño y programo aplicaciones', ui: true },   // su contenido es la animación de abajo
];
// La página de Sergio: la frase con la que ya se presenta la web (la descripción de la portada). Su nombre sale una
// sola vez, como la marca en grande (Sergio, 13/12/2026: «no repitas mi nombre, debe aparecer una sola vez con la
// tipo SERGIOFORES en grande»): `marca` quita el rótulo pequeño de arriba y pinta el título con su letra.
export const SOBRE = [{ titulo: 'SERGIOFORES', marca: true, linea: 'Me doy cuenta de 01234. Pinto cuadros de cuatro campos de color, capa tras capa. Con la IA hago mis vídeos y diseño y programo aplicaciones.' }];
// Animación de «Desarrollo con IA» (Sergio, 13/12/2026: «añade una animación con el fondo blanco o transparente en
// blanco, negro y grises con motiongraphics donde animadamente se vea simulación de interacción en una UI donde se
// van creando elementos html, layouts, css, etc»). Es HTML y CSS de verdad (web.css, .pantalla-ui), sin fondo: a la
// izquierda se escribe el código y a la derecha aparece lo que crea (barra, lateral, rejilla de tarjetas, botón); el
// cursor pulsa el botón y nace otra tarjeta. Dura 12 s y vuelve a empezar. La vista se reparte en tantos por ciento
// del recuadro, para que el cursor acierte con cada pieza a cualquier tamaño. `--d`: segundo en que entra cada pieza.
const CODIGO_UI = [[0.2, '&lt;header&gt;'], [1.4, '&lt;nav&gt;'], [2.6, '&lt;main&gt;'], [3.0, 'display: grid', 'c'], [3.5, '&lt;article&gt;', 's'], [4.7, '&lt;article&gt;', 's'],
  [5.6, '&lt;button&gt;'], [6.4, 'border: 1px solid', 'c'], [7.6, 'crear()', 'c'], [8.1, '&lt;article&gt;', 's']];
const tarjeta = (d, clase = '') => `<div class="ui-tarjeta${clase}" style="--d:${d}s"><i></i><b></b><b></b></div>`;
const ANIMACION_UI = '<figure class="pantalla-medio pantalla-ui" role="img" aria-label="Animación: una interfaz que se va construyendo, con su código"><div class="ui-codigo">'
  + CODIGO_UI.map(([d, linea, clase]) => `<span${clase ? ` class="${clase}"` : ''} style="--d:${d}s">${linea}</span>`).join('') + '</div><div class="ui-vista">'
  + '<div class="ui-barra" style="--d:.7s"><i></i><b></b><b></b><b></b></div><div class="ui-lado" style="--d:1.9s"><b></b><b></b><b></b><b></b></div>'
  + `<div class="ui-rejilla">${tarjeta(3.9)}${tarjeta(5.1)}${tarjeta(8.5, ' ui-nueva')}</div><div class="ui-boton" style="--d:6.1s">Crear</div></div>`
  + '<svg class="ui-cursor" viewBox="0 0 12 16" aria-hidden="true"><path d="M1 1v12l3.2-3 2 4.6 1.9-.8-2-4.5H11z" fill="#111" stroke="#fff" stroke-width=".8"/></svg></figure>';
// hueco: Blender, metros; y: cara de la pantalla. fondo: cuánto puede retirarse la cámara a cada lado (−1, al norte
// de la pantalla; +1, al sur). caras: por cuáles se ve encendida. inicio: página con la que nace (null: el menú).
// ras: la cara del muro a cada lado (y). Con la pantalla abierta, la capa HTML llega hasta ahí y tapa el canto
// del hueco; el alféizar inclinado del ventanal sur queda a la vista por debajo (Sergio, 13/12/2026: «no quiero el marco del hueco
// de la ventana en 3d, lo quiero sin ese bisel horrible»).
const PANTALLAS = [
  { clave: 'patio', id: 'pantalla', nombre: 'pantalla_ventana_estudio', rotulo: 'Pantalla del estudio', boton: 'pantallaBtn', paginas: PAGINAS, inicio: null,
    hueco: { x0: 1.912, x1: 4.537, z0: 1.002, z1: 2.5, y: -4.40 }, ras: { '-1': { y: -4.351 }, '1': { y: -4.651 } }, fondo: { '-1': Infinity, '1': FONDO_ESTUDIO }, caras: [4, 5] },   // 5 cm dentro del muro
  { clave: 'sur', id: 'pantallaSur', nombre: 'pantalla_ventanal_sur_estudio', rotulo: 'Pantalla de Sergio', paginas: SOBRE, inicio: 0,
    hueco: { x0: 3.572, x1: 5.812, z0: 1.25, z1: 2.5, y: -8.98 }, ras: { '-1': { y: -8.765 } }, fondo: { '-1': FONDO_ESTUDIO, '1': 0 }, caras: [5] },             // delante del vidrio
];
const todas = [];
// Composición, en fracciones del alto de la pantalla; la usan igual el lienzo y la hoja de estilos (web.css, --u).
const C = { volver: 0.09, volverX: 0.07, volverY: 0.06, margen: 0.09, marca: 0.042, entrada: 0.105, linea: 0.042, paso: 0.18, primera: 0.3, titulo: 0.15,
  // Página con contenido: texto a la izquierda (hasta `corte` del ancho) y su imagen a la derecha.
  arriba: 0.2, abajo: 0.09, corte: 0.5, medio: 0.54, tituloPagina: 0.085, apartado: 0.05, parrafo: 0.036 };

export default async function (motor3d) {
  const pantallas = {}; for (const cfg of PANTALLAS) pantallas[cfg.clave] = crear(motor3d, cfg);
  motor3d.scene.userData.pantallas = pantallas;   // la de Sergio la abre también estudio3d/sergio-sentado.js
  return pantallas.patio;
}

function crear({ THREE, scene, renderer, camera, colliders, cameraColliders }, cfg) {
  const HUECO = cfg.hueco, PAGINAS = cfg.paginas, unica = cfg.inicio !== null && PAGINAS.length === 1;
  const ancho = HUECO.x1 - HUECO.x0, alto = HUECO.z1 - HUECO.z0;
  const estado = { pagina: cfg.inicio, sobre: -1, t: 0, hacia: 0 }, VOLVER = -2;   // sobre: título del menú bajo el puntero, VOLVER (el botón «<») o −1
  // --- La pantalla en la escena ---------------------------------------------------------------------------
  const lienzo = document.createElement('canvas'); lienzo.height = 880; lienzo.width = Math.round(lienzo.height * ancho / alto);
  const ctx = lienzo.getContext('2d'), U = lienzo.height;
  const textura = new THREE.CanvasTexture(lienzo); textura.colorSpace = THREE.SRGBColorSpace; textura.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const letra = (peso, tam, espacio = '0em') => { ctx.font = `${peso} ${Math.round(tam * U)}px Montserrat, sans-serif`; if ('letterSpacing' in ctx) ctx.letterSpacing = espacio; };
  // Imágenes de las páginas, para el lienzo (la capa HTML carga las suyas).
  const fotos = PAGINAS.map(p => { if (!p.imagen) return null; const im = new Image(); im.onload = () => pintar(); im.src = p.imagen.src; return im; });
  function pintarPagina(p, x) {
    const W = lienzo.width, tope = (p.imagen || p.ui ? C.corte * W : W - x) - x, fin = (1 - C.abajo) * U;
    const partir = texto => {
      const renglones = []; let renglon = '';
      for (const palabra of texto.split(' ')) {
        if (renglon && ctx.measureText(renglon + ' ' + palabra).width > tope) { renglones.push(renglon); renglon = palabra; }
        else renglon = renglon ? renglon + ' ' + palabra : palabra;
      }
      renglones.push(renglon); return renglones;
    };
    let y = C.arriba * U;
    const escribe = (texto, color, tam, alto, antes) => {   // como lo compone la hoja de estilos: margen, tamaño e interlínea
      y += antes * U; ctx.fillStyle = color; letra(500, tam);
      for (const r of partir(texto)) { if (y + tam * alto * U <= fin) ctx.fillText(r, x, y + tam * (alto / 2 + 0.36) * U); y += tam * alto * U; }
    };
    escribe(p.titulo, TINTA, C.tituloPagina, 1.1, 0); escribe(p.linea, TENUE, C.linea, 1.3, 0.03);
    for (const [cabeza, ...parrafos] of p.texto ?? []) { escribe(cabeza, TINTA, C.apartado, 1.2, 0.06); for (const q of parrafos) escribe(q, TENUE, C.parrafo, 1.4, 0.02); }
    if (p.ui) {   // la animación, quieta y ya construida
      const rx = C.medio * W, ry = C.arriba * U, rw = W - x - rx, rh = (1 - C.margen - C.arriba) * U, l = Math.max(1, .003 * U), vx = rx + .38 * rw, vw = .62 * rw;
      ctx.strokeStyle = TINTA; ctx.lineWidth = l; ctx.strokeRect(rx, ry, rw, rh);
      ctx.fillStyle = '#d0d0d0'; ctx.fillRect(vx, ry, l, rh);
      ctx.fillStyle = '#999'; for (let i = 0; i < 10; i++) ctx.fillRect(rx + .02 * rw + (i > 3 && i < 6 || i > 8 ? .03 * rw : 0), ry + (.07 + i * .058) * rh, (.12 + (i * 7 % 5) * .035) * rw, .012 * rh);
      ctx.strokeRect(vx + .05 * vw, ry + .05 * rh, .9 * vw, .07 * rh); ctx.fillStyle = '#e4e4e4'; ctx.fillRect(vx + .05 * vw, ry + .16 * rh, .2 * vw, .5 * rh);
      [[.29, 0], [.62, 0], [.29, 1]].forEach(([fx, fila], i) => { const a = [vx + fx * vw, ry + (.16 + fila * .27) * rh, .3 * vw, .23 * rh]; if (i === 2) { ctx.fillStyle = TINTA; ctx.fillRect(...a); } else ctx.strokeRect(...a); });
      ctx.fillStyle = TINTA; ctx.fillRect(vx + .29 * vw, ry + .74 * rh, .22 * vw, .07 * rh);
    }
    const im = fotos[PAGINAS.indexOf(p)];
    if (im?.complete && im.naturalWidth) {
      const rx = C.medio * W, ry = C.arriba * U, rw = W - x - rx, rh = (1 - C.margen - C.arriba) * U, a = im.naturalWidth / im.naturalHeight;
      if (p.imagen.entera) { const w = Math.min(rw, rh * a), h = w / a; ctx.drawImage(im, rx + (rw - w) / 2, ry + (rh - h) / 2, w, h); }
      else { const sw = Math.min(im.naturalWidth, im.naturalHeight * rw / rh), sh = sw * rh / rw; ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, rx, ry, rw, rh); }
    }
  }
  function pintar() {
    ctx.fillStyle = FONDO; ctx.fillRect(0, 0, lienzo.width, U);
    ctx.textBaseline = 'alphabetic'; const x = C.margen * U;
    const enGrande = estado.pagina !== null && PAGINAS[estado.pagina].marca;
    if (!enGrande) { ctx.fillStyle = TINTA; letra(700, C.marca, '0.35em'); ctx.fillText('SERGIOFORES', x, (C.margen + C.marca) * U); }
    // Botón «<» de las páginas, donde la capa HTML lleva su «×» (Sergio, 13/12/2026: «debe haber un botón "<" para
    // volver al menú en la misma posición 3d»): vuelve al menú sin mover la cámara.
    if (estado.pagina !== null && cfg.inicio === null) {
      const w = lienzo.width, bx = w - (C.volverX + C.volver * 0.6) * U, by = (C.volverY + C.volver * 0.82) * U;
      ctx.fillStyle = TINTA; letra(500, C.volver); ctx.fillText('<', bx, by);
      if (estado.sobre === VOLVER) ctx.fillRect(bx, by + 0.012 * U, ctx.measureText('<').width, Math.max(2, 0.006 * U));
    }
    if (estado.pagina === null) {
      PAGINAS.forEach((p, i) => {
        const y = (C.primera + i * C.paso) * U;
        ctx.fillStyle = TINTA; letra(500, C.entrada); ctx.fillText(p.titulo, x, y);
        if (estado.sobre === i) ctx.fillRect(x, y + 0.02 * U, ctx.measureText(p.titulo).width, Math.max(2, 0.006 * U));
        ctx.fillStyle = TENUE; letra(500, C.linea); ctx.fillText(p.linea, x, y + 0.06 * U);
      });
    } else {
      const p = PAGINAS[estado.pagina];
      if (!p.marca) { pintarPagina(p, x); textura.needsUpdate = true; return; }
      // Título y línea, partidos al ancho de la pantalla como los parte la capa HTML («Me doy cuenta de 01234» no cabe en un renglón).
      const tope = lienzo.width - 2 * x;
      const partir = texto => {
        const renglones = []; let renglon = '';
        for (const palabra of texto.split(' ')) {
          if (renglon && ctx.measureText(renglon + ' ' + palabra).width > tope) { renglones.push(renglon); renglon = palabra; }
          else renglon = renglon ? renglon + ' ' + palabra : palabra;
        }
        renglones.push(renglon); return renglones;
      };
      let y = 0.5 * U;
      ctx.fillStyle = TINTA;
      if (p.marca) {   // la marca, tan grande como quepa en un renglón
        letra(700, C.titulo, '0.35em'); estado.marca = Math.min(C.titulo, C.titulo * tope / ctx.measureText(p.titulo).width);
        letra(700, estado.marca, '0.35em');
      } else letra(500, C.titulo);
      partir(p.marca ? p.titulo.replace(/ /g, '\u00a0') : p.titulo).forEach((r, i) => { if (i) y += C.titulo * 1.1 * U; ctx.fillText(r, x, y); });
      ctx.fillStyle = TENUE; letra(500, C.linea * 1.3); y += 0.1 * U;
      for (const r of partir(p.linea)) { ctx.fillText(r, x, y); y += C.linea * 1.3 * 1.3 * U; }
    }
    textura.needsUpdate = true;
  }
  pintar();
  Promise.all([document.fonts.load('500 40px Montserrat'), document.fonts.load('700 40px Montserrat')]).then(() => { pintar(); montar(); }, () => {});

  const encendida = new THREE.MeshBasicMaterial({ name: cfg.nombre, map: textura });
  const trasera = new THREE.MeshStandardMaterial({ name: cfg.nombre + '_trasera', color: 0x1c1c1c, roughness: 0.85 });
  const caja = new THREE.BoxGeometry(ancho, alto, GRUESO); caja.computeBoundsTree?.();
  const pantalla = new THREE.Mesh(caja, [0, 1, 2, 3, 4, 5].map(i => cfg.caras.includes(i) ? encendida : trasera));   // cantos oscuros; caras +z (sur) y −z (norte)
  pantalla.name = cfg.nombre; pantalla.userData.sourceName = pantalla.name;
  const centro = new THREE.Vector3((HUECO.x0 + HUECO.x1) / 2, (HUECO.z0 + HUECO.z1) / 2, -HUECO.y);   // three = (x, z, −y)
  pantalla.position.copy(centro).add(new THREE.Vector3(0, 0, GRUESO / 2)); pantalla.castShadow = true;
  scene.add(pantalla); pantalla.updateMatrixWorld(true); colliders.push(pantalla); cameraColliders.push(pantalla);
  // Una pantalla no se aclara ni se apaga con la exposición de la cámara: su brillo en imagen es siempre el mismo.
  // Sergio, 13/12/2026: «los fondos de las pantallas html deben tener el mismo tono de gris/blanco que el entorno 3d al
  // abrirse»: la pantalla ya no se enciende al acercarse; su blanco en la escena es el fondo de la página (--pantalla-fondo, en web.css).
  pantalla.onBeforeRender = () => encendida.color.setScalar(LUZ * BLANCO_EN_ESCENA / Math.max(renderer.toneMappingExposure, 0.05));

  // --- El mismo contenido en HTML ---------------------------------------------------------------------------
  const capa = document.createElement('section'); capa.id = cfg.id; capa.className = 'pantalla'; capa.hidden = true;
  capa.setAttribute('aria-label', cfg.rotulo);
  const contenido = p => p.ui ? ANIMACION_UI : !p.imagen ? '' : `<figure class="pantalla-medio${p.imagen.entera ? ' pantalla-medio--entera' : ''}${p.imagen.video ? ' pantalla-medio--video' : ''}">` + (p.imagen.video
    ? `<video src="${p.imagen.video}" poster="${p.imagen.src}" playsinline preload="none" aria-label="${p.imagen.alt}"></video><div class="pantalla-controles"><button class="pantalla-play" data-video="play" aria-label="Reproducir"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M7 4l13 8-13 8z"/><rect class="i-stop" x="5" y="5" width="14" height="14"/></svg></button><button class="pantalla-grande" data-video="grande" aria-label="Ver en grande"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></button></div>`
    : `<img src="${p.imagen.src}" alt="${p.imagen.alt}">`) + '</figure>';
  function montar() {
    const p = estado.pagina === null ? null : PAGINAS[estado.pagina];
    capa.innerHTML = (p?.marca ? '' : '<p class="pantalla-marca">SERGIOFORES</p>') + (p
      ? (p.marca ? '' : contenido(p)) + `<div class="pantalla-pagina${p.marca ? '' : ' pantalla-pagina--contenido' + (p.imagen || p.ui ? '' : ' pantalla-pagina--ancha')}"><h2${p.marca ? ` class="pantalla-nombre" style="font-size:calc(var(--u)*${(estado.marca ?? C.titulo).toFixed(4)})"` : ''}>${p.titulo}</h2><p>${p.linea}</p>${(p.texto ?? []).map(([cabeza, ...parrafos]) => `<h3>${cabeza}</h3>` + parrafos.map(q => `<p class="pantalla-parrafo">${q}</p>`).join('')).join('')}</div>`
      : '<nav class="pantalla-menu" aria-label="Menú principal">' + PAGINAS.map((q, i) => `<button data-ir="${i}"><span>${q.titulo}</span><small>${q.linea}</small></button>`).join('') + '</nav>')
      + '<button class="pantalla-salir" data-ir="salir" aria-label="Salir de la pantalla">×</button>';
  }
  // Texto que no cabe (Sergio, 13/12/2026: «cuando haya scroll pon un degradado abajo en blanco que aclare la parte
  // inferior de la caja de texto que tiene scroll»): la caja lleva `con-mas` mientras quede texto por debajo.
  function fundido() { const caja = capa.querySelector('.pantalla-pagina--contenido'); caja?.classList.toggle('con-mas', caja.scrollHeight - caja.clientHeight - caja.scrollTop > 2); }
  for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { const video = capa.querySelector('video'); if (video) video.controls = (document.fullscreenElement ?? document.webkitFullscreenElement) === video; });
  for (const t of ['play', 'pause', 'ended', 'emptied']) capa.addEventListener(t, e => {
    const b = capa.querySelector('.pantalla-play'); if (!b || e.target.tagName !== 'VIDEO') return;
    if (t === 'ended') e.target.load();
    const suena = t === 'play'; b.classList.toggle('suena', suena); b.setAttribute('aria-label', suena ? 'Parar' : 'Reproducir');
  }, true);
  capa.addEventListener('scroll', fundido, true); new ResizeObserver(fundido).observe(capa);
  function ir(pagina) { estado.pagina = pagina; estado.sobre = -1; pintar(); montar(); fundido(); if (!capa.hidden) capa.querySelector('button')?.focus({ preventScroll: true }); }
  capa.addEventListener('click', e => {
    // Vídeo sin controles nativos (Sergio, 13/12/2026: «el reel no debe mostrar los controles nativos sino un botón para
    // play/stop»): un botón que reproduce o para y devuelve el vídeo a su carátula. Van debajo del vídeo, no encima
    // («los controles de los vídeos deben estar fuera del vídeo»).
    const v = e.target.closest('[data-video]');
    if (v) {
      const video = capa.querySelector('video');
      // «añade otro botón para ver los vídeos en grande»: pantalla completa, con los controles del navegador mientras dura.
      if (v.dataset.video === 'grande') { (video.requestFullscreen ?? video.webkitRequestFullscreen ?? video.webkitEnterFullscreen)?.call(video); if (video.paused) video.play(); }
      else if (video.paused) video.play(); else { video.pause(); video.load(); }
      return;
    }
    const b = e.target.closest('[data-ir]'); if (!b) return;
    if (b.dataset.ir === 'salir') salir(); else ir(b.dataset.ir === 'menu' ? null : +b.dataset.ir);
  });
  // La animación de la interfaz vuelve a empezar cuando acaba su cursor.
  capa.addEventListener('animationend', e => { if (e.animationName === 'ui-cursor') { const f = capa.querySelector('.pantalla-ui'); f?.replaceWith(f.cloneNode(true)); } });
  montar(); document.body.append(capa);

  // --- Acercarse: la cámara se pone delante; el motor sigue llevando a Sergio --------------------------------
  const lienzo3d = renderer.domElement, rayo = new THREE.Raycaster(), punto = new THREE.Vector2(); rayo.firstHitOnly = true;
  const motor = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, ancla = new THREE.Vector3(), ojo = new THREE.Vector3(), giro = new THREE.Quaternion();
  const miraAlSur = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)));
  const miraAlNorte = new THREE.Quaternion();   // la cámara, sin girar, mira a −z
  let lado = -1;                                // −1: se mira desde el patio; +1: desde el estudio
  const dentro = () => document.body.classList.contains('tour-active');
  function entrar() { if (!dentro() || estado.hacia === 1) return; for (const otra of todas) if (otra !== salir) otra(); estado.hacia = 1; ancla.copy(camera.position); lado = camera.position.z > centro.z + GRUESO / 2 ? 1 : -1; lienzo3d.style.cursor = ''; }
  // Sin botón «Menú» (Sergio, 13/12/2026: «elimina los botones "MENU" de debajo»): al salir, la pantalla vuelve a su inicio.
  function salir() { if (estado.hacia === 0) return; estado.hacia = 0; capa.hidden = true; if (estado.pagina !== cfg.inicio) ir(cfg.inicio); lienzo3d.focus({ preventScroll: true }); }
  const suave = t => t * t * (3 - 2 * t);
  let antes = performance.now(), ultimoRect = '';
  const previoAntes = scene.onBeforeRender, previoDespues = scene.onAfterRender;
  scene.onBeforeRender = (r, s, cam, ...resto) => {
    previoAntes?.call(scene, r, s, cam, ...resto);
    if (cam !== camera) return;
    const ahora = performance.now(), dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
    motor.p.copy(camera.position); motor.q.copy(camera.quaternion);
    // Si Sergio se mueve (anda, salta, cambia de lugar), se sale de la pantalla.
    if (estado.hacia === 1 && motor.p.distanceTo(ancla) > 0.2) salir();
    estado.t = THREE.MathUtils.clamp(estado.t + (estado.hacia ? dt / ENTRA : -dt / SALE), 0, 1);
    if (estado.t <= 0) return;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2, cabe = Math.max(ancho / 2 / (Math.tan(vf) * camera.aspect), alto / 2 / Math.tan(vf)) / (camera.aspect < 1 ? LLENA_DE_PIE : LLENA);
    const d = Math.min(cabe, cfg.fondo[lado]), cara = centro.z + (lado > 0 ? GRUESO : 0);
    const k = suave(estado.t); ojo.set(centro.x, centro.y, cara + lado * d);
    camera.position.lerpVectors(motor.p, ojo, k); camera.quaternion.copy(giro.copy(motor.q).slerp(lado > 0 ? miraAlNorte : miraAlSur, k)); camera.updateMatrixWorld();
    const llegado = estado.t >= 1 && estado.hacia === 1;
    if (llegado) {
      const a = new THREE.Vector3(HUECO.x1, HUECO.z1, cara).project(camera), b = new THREE.Vector3(HUECO.x0, HUECO.z0, cara).project(camera);
      const w = lienzo3d.clientWidth, h = lienzo3d.clientHeight, x0 = (Math.min(a.x, b.x) + 1) / 2 * w, x1 = (Math.max(a.x, b.x) + 1) / 2 * w, y0 = (1 - Math.max(a.y, b.y)) / 2 * h, y1 = (1 - Math.min(a.y, b.y)) / 2 * h;
      // El contenido ocupa la pantalla; el fondo de la capa sigue, como borde, hasta la boca del hueco en la cara
      // del muro, y tapa su canto.
      const R = cfg.ras?.[lado], zr = R ? -R.y : cara, c = new THREE.Vector3(HUECO.x1, HUECO.z1, zr).project(camera), e = new THREE.Vector3(HUECO.x0, HUECO.z0, zr).project(camera);
      const X0 = Math.min(x0, (Math.min(c.x, e.x) + 1) / 2 * w), X1 = Math.max(x1, (Math.max(c.x, e.x) + 1) / 2 * w), Y0 = Math.min(y0, (1 - Math.max(c.y, e.y)) / 2 * h), Y1 = Math.max(y1, (1 - Math.min(c.y, e.y)) / 2 * h);
      const rect = [X0, Y0, X1, Y1, x0, y0, x1, y1].map(v => v.toFixed(1)).join();
      if (rect !== ultimoRect) {
        ultimoRect = rect; Object.assign(capa.style, { left: X0 + 'px', top: Y0 + 'px', width: X1 - X0 + 'px', height: Y1 - Y0 + 'px', borderWidth: [y0 - Y0, X1 - x1, Y1 - y1, x0 - X0].map(v => v.toFixed(2) + 'px').join(' ') });
        capa.style.setProperty('--u', (y1 - y0) + 'px');
      }
      if (capa.hidden) { capa.hidden = false; capa.querySelector('button')?.focus({ preventScroll: true }); }
    }
  };
  scene.onAfterRender = (r, s, cam, ...resto) => {
    previoDespues?.call(scene, r, s, cam, ...resto);
    if (cam === camera && estado.t > 0) { camera.position.copy(motor.p); camera.quaternion.copy(motor.q); camera.updateMatrixWorld(); }   // el motor sigue con su cámara
  };

  // --- Tocar la pantalla --------------------------------------------------------------------------------------
  function apunta(e) {
    const r = lienzo3d.getBoundingClientRect(); punto.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    rayo.setFromCamera(punto, camera); rayo.far = 25; const h = rayo.intersectObject(pantalla, false)[0];
    if (!h || !cfg.caras.includes(h.face.materialIndex)) return null;
    rayo.far = h.distance - 0.01;                   // a través de un muro no se toca
    return obstaculos().some(o => rayo.intersectObject(o, false).length) ? null : h;
  }
  let tapan = null; const obstaculos = () => tapan ??= colliders.filter(o => o !== pantalla && o.isMesh && !/vidrio|cristal|hoja_/i.test(o.userData.sourceName || o.name || ''));
  // Qué título del menú hay bajo el puntero (−1: ninguno, o la pantalla no está en el menú).
  const titulo = h => estado.pagina === null && !unica ? PAGINAS.findIndex((p, i) => Math.abs((1 - h.uv.y) - (C.primera + i * C.paso - 0.02)) < C.paso / 2) : -1;
  // ¿Está el puntero sobre el botón «<» de una página? (esquina de arriba a la derecha de la imagen, con holgura)
  const volver = h => estado.pagina !== null && cfg.inicio === null
    && 1 - h.uv.y < C.volverY + C.volver * 1.5 && (1 - h.uv.x) * lienzo.width < (C.volverX + C.volver * 1.3) * U;
  let toque = null, encima = false;
  lienzo3d.addEventListener('pointerdown', e => { toque = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  lienzo3d.addEventListener('pointermove', e => {
    if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 8) { toque = null; if (estado.hacia === 1) salir(); }   // arrastrar es mirar
    if (e.pointerType !== 'mouse' || e.buttons || !dentro() || estado.hacia === 1) return;
    const h = apunta(e); if (h) lienzo3d.style.cursor = 'pointer'; else if (encima) lienzo3d.style.cursor = ''; encima = !!h;   // cada pantalla quita solo el cursor que puso
    const sobre = !h ? -1 : volver(h) ? VOLVER : titulo(h);
    if (sobre !== estado.sobre) { estado.sobre = sobre; pintar(); }
  });
  lienzo3d.addEventListener('pointerup', e => {
    const t = toque; toque = null;
    if (!t || !dentro() || performance.now() - t.t > 500 || estado.hacia === 1) return;
    // Tocar un título del menú cambia la página ahí mismo, sin acercarse; tocar el botón «<» vuelve al menú; tocar
    // otra parte de la pantalla (el contenido de una página, el vídeo, el texto) acerca la cámara.
    const h = apunta(e); if (!h) return;
    const i = titulo(h); if (i >= 0) { ir(i); return; }
    if (volver(h)) { ir(cfg.inicio); return; }
    entrar();
  });
  // Con la pantalla abierta, ← y → pasan de una página a otra (Sergio, 13/12/2026: «añade navegación con las teclas
  // ">" "<"»): en rueda, y desde el menú → abre la primera y ← la última. Las demás teclas de moverse la cierran.
  addEventListener('keydown', e => {
    if (estado.hacia !== 1) return;
    if (e.code === 'Escape') { e.preventDefault(); salir(); }
    else if (cfg.inicio === null && /^Arrow(Left|Right)$/.test(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(VIDEO|INPUT)$/.test(e.target.tagName)) {
      e.preventDefault(); e.stopImmediatePropagation();
      const n = PAGINAS.length, d = e.code === 'ArrowRight' ? 1 : -1;
      ir(estado.pagina === null ? (d > 0 ? 0 : n - 1) : (estado.pagina + d + n) % n);
    } else if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/.test(e.code) && !capa.contains(e.target)) salir();   // moverse cierra la pantalla
  }, true);
  todas.push(salir);
  const boton = cfg.boton && document.getElementById(cfg.boton); if (boton) boton.onclick = () => { document.getElementById('menu')?.classList.remove('abierto'); entrar(); };
  pantalla.userData.panel = { estado, entrar, salir, ir };   // para comprobarlo desde fuera
  return { pantalla: pantalla.name, malla: pantalla, entrar, salir, ir, estado };
}
