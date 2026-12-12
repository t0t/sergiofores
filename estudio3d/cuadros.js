// Cuadros a más resolución. En el glb viajan a 768 px; ya dentro del estudio se cambian por su versión de 1.536 px
// (herramientas/cuadros.py), de una en una y sin frenar la entrada. Los cuadros son el tema de la sala: llevan el
// filtrado más fino que da la tarjeta para que no se emborronen vistos en escorzo.
// Además llevan la trama del lino: un relieve fino de tafetán que se pinta aquí (no pesa en la descarga) y comparten
// todos; de cerca la luz rasante saca el tejido y de lejos se funde y no se nota.
const HILOS = 32, LADO = 256, VECES = 14, RELIEVE = .38;   // 14 repeticiones en un lienzo de 1,3 m: hilos de unos 3 mm

function tramaDeLino(THREE, fino) {
  const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = LADO;
  const g = lienzo.getContext('2d'), imagen = g.createImageData(LADO, LADO), alto = new Float32Array(LADO * LADO), paso = LADO / HILOS;
  // Tafetán: en cada cruce va encima el hilo de la urdimbre o el de la trama, alternos; cada hilo se abomba a lo
  // ancho y se hunde al pasar por debajo del siguiente.
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const u = (x % paso) / paso, v = (y % paso) / paso, encima = (Math.floor(x / paso) + Math.floor(y / paso)) % 2 === 0;
    const ancho = Math.sin(Math.PI * (encima ? u : v)), largo = Math.sin(Math.PI * (encima ? v : u));
    alto[y * LADO + x] = ancho * (.45 + .55 * largo);
  }
  const h = (x, y) => alto[((y + LADO) % LADO) * LADO + (x + LADO) % LADO];
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2, n = Math.hypot(dx, dy, 1), i = (y * LADO + x) * 4;
    imagen.data[i] = (-dx / n * .5 + .5) * 255; imagen.data[i + 1] = (dy / n * .5 + .5) * 255; imagen.data[i + 2] = (1 / n * .5 + .5) * 255; imagen.data[i + 3] = 255;
  }
  g.putImageData(imagen, 0, 0);
  const t = new THREE.CanvasTexture(lienzo); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(VECES, VECES); t.anisotropy = fino;
  return t;
}

export default function ({ THREE, scene, renderer, ASSETS }) {
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => {
    const indice = await fetch(ASSETS + 'cuadros/indice.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
    while (!listo()) await new Promise(r => setTimeout(r, 400));          // después de reflejos y fundidos
    const cargador = new THREE.TextureLoader(), fino = renderer.capabilities.getMaxAnisotropy();
    const lienzos = new Set();
    scene.traverse(o => { if (o.isMesh) for (const t of [].concat(o.material)) if (t.name.startsWith('cuadro_cc_') && t.map && t.isMeshStandardMaterial) lienzos.add(t); });
    if (lienzos.size) {
      const lino = tramaDeLino(THREE, fino);
      for (const t of lienzos) { t.normalMap = lino; t.normalScale.set(RELIEVE, RELIEVE); t.needsUpdate = true; }
    }
    for (const [nombre, dato] of Object.entries(indice)) {
      const usos = [...lienzos].filter(t => t.name === nombre);
      if (!usos.length) continue;
      try {
        const nueva = await cargador.loadAsync(ASSETS + dato.archivo), vieja = usos[0].map;
        for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel']) nueva[k] = vieja[k];
        nueva.offset.copy(vieja.offset); nueva.repeat.copy(vieja.repeat); nueva.rotation = vieja.rotation; nueva.center.copy(vieja.center);
        nueva.anisotropy = fino; nueva.needsUpdate = true;
        for (const t of usos) { t.map = nueva; t.needsUpdate = true; }
        vieja.dispose();
      } catch (error) { console.warn('Cuadro sin versión fina:', nombre, error); }
    }
  })();
}
