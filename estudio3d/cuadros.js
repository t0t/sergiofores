// Cuadros a más resolución. En el glb viajan a 768 px; ya dentro del estudio se cambian por su versión de 1.536 px
// (herramientas/cuadros.py), de una en una y sin frenar la entrada. Los cuadros son el tema de la sala: llevan el
// filtrado más fino que da la tarjeta para que no se emborronen vistos en escorzo.
// Además llevan la trama del lino: un relieve fino de tafetán que se pinta aquí (no pesa en la descarga) y comparten
// todos; de cerca la luz rasante saca el tejido y de lejos se funde y no se nota.
// Y su sombra de contacto: un cuadro colgado deja en la pared un cerco oscuro, más marcado por abajo. Aquí es un
// marco de degradado pintado sobre la pared, detrás de cada lienzo (una sola pieza para todos; no pesa en la descarga).
const HILOS = 32, LADO = 256, VECES = 14, RELIEVE = .38;   // 14 repeticiones en un lienzo de 1,3 m: hilos de unos 3 mm
const SOMBRA = [[-.012, .26], [.028, .11], [.085, 0]], SOMBRA_CAE = .012, PARED_A = .15;   // [metros hacia fuera del canto, oscuridad]; cuánto cae; hasta dónde se busca la pared

function sombrasDeContacto(THREE, scene, colliders) {
  scene.updateMatrixWorld(true);
  const rayo = new THREE.Raycaster(); rayo.firstHitOnly = true;
  const pared = colliders.filter(o => o.isMesh && !/cuadro|lienzo|bastidor/i.test((o.userData.sourceName || o.name || '') + ' ' + [].concat(o.material).map(t => t.name).join(' ')));
  const pos = [], col = [], ind = [], ejes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], c = new THREE.Vector3(), t = new THREE.Vector3();
  let hechos = 0;
  scene.traverse(o => {
    if (!o.isMesh || !o.visible || ![].concat(o.material).some(m => m.name.startsWith('cuadro_cc_'))) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const lado = g.boundingBox.getSize(new THREE.Vector3()).toArray(), e = o.matrixWorld.elements;
    for (let i = 0; i < 3; i++) { ejes[i].set(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]); lado[i] *= ejes[i].length(); ejes[i].normalize(); }
    const fino = lado.indexOf(Math.min(...lado)), [a, b] = [0, 1, 2].filter(i => i !== fino), n = ejes[fino];
    g.boundingBox.getCenter(c).applyMatrix4(o.matrixWorld);
    let mejor = null;
    for (const s of [1, -1]) {
      rayo.set(c, t.copy(n).multiplyScalar(s)); rayo.far = lado[fino] / 2 + PARED_A;
      const h = rayo.intersectObjects(pared, false)[0]; if (h && (!mejor || h.distance < mejor.d)) mejor = { d: h.distance, s };
    }
    if (!mejor || Math.abs(n.y) > .5) return;                     // sin pared detrás (apoyado, en el suelo): sin cerco
    const centro = c.clone().addScaledVector(n, mejor.s * (mejor.d - .002)); centro.y -= SOMBRA_CAE;
    const base = pos.length / 3;
    for (const [fuera, oscuro] of SOMBRA) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      t.copy(centro).addScaledVector(ejes[a], x * (lado[a] / 2 + fuera)).addScaledVector(ejes[b], y * (lado[b] / 2 + fuera));
      pos.push(t.x, t.y, t.z); col.push(0, 0, 0, oscuro);
    }
    for (let k = 0; k < SOMBRA.length - 1; k++) for (let i = 0; i < 4; i++) {
      const p = base + k * 4 + i, q = base + k * 4 + (i + 1) % 4;
      ind.push(p, q, q + 4, p, q + 4, p + 4);
    }
    hechos++;
  });
  if (!hechos) return 0;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ind);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'sombra_contacto_cuadros', color: 0x000000, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.name = 'sombras_contacto_cuadros'; m.userData.sourceName = m.name; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 1; scene.add(m);
  return hechos;
}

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

export default function ({ THREE, scene, renderer, camera, ASSETS, colliders, meta, ligero }) {
  const V = meta?.version ? '?v=' + meta.version : '';   // con versión, el servidor los deja guardar un año (vercel.json)
  try { scene.userData.sombrasCuadros = sombrasDeContacto(THREE, scene, colliders); } catch (error) { console.warn('Sombras de los cuadros no aplicadas:', error); }
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => {
    const indice = await fetch(ASSETS + 'cuadros/indice.json' + V).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    while (!listo()) await new Promise(r => setTimeout(r, 400));          // después de reflejos y fundidos
    const cargador = new THREE.TextureLoader(), fino = renderer.capabilities.getMaxAnisotropy();
    const lienzos = new Set();
    scene.traverse(o => { if (o.isMesh) for (const t of [].concat(o.material)) if (t.name.startsWith('cuadro_cc_') && t.map && t.isMeshStandardMaterial) lienzos.add(t); });
    if (lienzos.size) {
      const lino = tramaDeLino(THREE, fino);
      for (const t of lienzos) { t.normalMap = lino; t.normalScale.set(RELIEVE, RELIEVE); t.needsUpdate = true; }
    }
    // Cada cuadro fino se descarga cuando se está a menos de CERCA metros, el más próximo primero (Sergio, 13/12/2026:
    // «revisa rendimiento, optimiza el código»): quien no pasea hasta el patio no baja sus cuadros. De lejos, el del
    // modelo ocupa en pantalla menos píxeles de los que tiene.
    // Perfil ligero (teléfonos): cada cuadro fino ocupa 12 MB de memoria gráfica y hay 19. Solo los TOPE más cercanos
    // están a la vez en fino; al cargar otro, el más lejano vuelve al del modelo, que de lejos se ve igual.
    const TOPE = ligero ? 4 : Infinity, finos = [];
    const CERCA = 7, donde = new Map(), p = new THREE.Vector3(), ojo = new THREE.Vector3();
    const lejos = nombre => Math.min(...donde.get(nombre).map(q => p.copy(q).sub(ojo).length()));
    scene.traverse(o => { if (o.isMesh) for (const t of [].concat(o.material)) if (lienzos.has(t)) { if (!donde.has(t.name)) donde.set(t.name, []); donde.get(t.name).push(o.getWorldPosition(new THREE.Vector3())); } });
    const faltan = Object.entries(indice).filter(([nombre]) => donde.has(nombre));
    scene.userData.cuadrosFinos = { total: faltan.length, cargados: 0 };
    while (faltan.length) {
      camera.getWorldPosition(ojo);
      let mejor = -1, d = CERCA;
      faltan.forEach(([nombre], i) => { for (const q of donde.get(nombre)) { const dq = p.copy(q).sub(ojo).length(); if (dq < d) { d = dq; mejor = i; } } });
      // Lleno: solo entra uno claramente más cercano que el más lejano de los finos (medio metro, para que no bailen).
      if (mejor >= 0 && finos.length >= TOPE && d > Math.max(...finos.map(f => lejos(f.nombre))) - .5) mejor = -1;
      if (mejor < 0) { await new Promise(r => setTimeout(r, 500)); continue; }
      const [nombre, dato] = faltan.splice(mejor, 1)[0], usos = [...lienzos].filter(t => t.name === nombre);
      try {
        const nueva = await cargador.loadAsync(ASSETS + dato.archivo + V), vieja = usos[0].map;
        for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel']) nueva[k] = vieja[k];
        nueva.offset.copy(vieja.offset); nueva.repeat.copy(vieja.repeat); nueva.rotation = vieja.rotation; nueva.center.copy(vieja.center);
        nueva.anisotropy = fino; nueva.needsUpdate = true;
        for (const t of usos) { t.map = nueva; t.needsUpdate = true; }
        scene.userData.cuadrosFinos.cargados++;
        if (!ligero) vieja.dispose();
        else {
          finos.push({ nombre, dato, usos, nueva, vieja });
          while (finos.length > TOPE) {
            const f = finos.reduce((a, b) => lejos(b.nombre) > lejos(a.nombre) ? b : a); finos.splice(finos.indexOf(f), 1);
            for (const t of f.usos) { t.map = f.vieja; t.needsUpdate = true; }
            f.nueva.dispose(); faltan.push([f.nombre, f.dato]); scene.userData.cuadrosFinos.cargados--;
          }
        }
      } catch (error) { console.warn('Cuadro sin versión fina:', nombre, error); }
    }
  })();
}
