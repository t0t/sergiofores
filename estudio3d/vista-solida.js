// Vista sólida (Sergio, 11/12/2026: «prueba a mostrar todo en vista de viewer sólida a excepción de la luz y los
// cuadros»). Como el visor sólido de Blender: toda pieza del modelo pasa al mismo gris mate, sin texturas, color
// ni brillo. Se conservan la luz (sol, luz horneada, sombras, cielo) y los cuadros, con su pintura. Lo transparente
// (vidrios, botes de aceite) y el agua siguen como estaban.
// Se apaga con ?solida=0 en la dirección o con vistaSolida = False en herramientas/meta_web.py.
const GRIS = 0.8;   // gris de objeto del visor sólido de Blender, en sRGB
const MAPAS = ['normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'specularMap', 'specularColorMap', 'specularIntensityMap', 'clearcoatMap', 'sheenColorMap'];

export default function ({ THREE, house, meta, meshName }) {
  if (!meta.vistaSolida || new URLSearchParams(location.search).get('solida') === '0') return { activa: false };
  meta.vistaSolidaActiva = true;   // suelo-estudio.js lo lee: en sólido el suelo no se pule
  const gris = new THREE.Color().setRGB(GRIS, GRIS, GRIS, THREE.SRGBColorSpace);
  const seQueda = o => /(?:^|\s)cuadro|agua|water/i.test(meshName(o));
  const opaco = t => (t.isMeshStandardMaterial || t.isMeshLambertMaterial || t.isMeshPhongMaterial) && !t.transparent && t.opacity > 0.6 && !(t.transmission > 0);
  const copias = new Map(), blancas = new Map();
  // La textura de color no se quita: se cambia por un punto blanco. El motor la lee en algunos materiales (grava,
  // hormigones repetidos) para variar su tono, y sin ella su sombreador no compila.
  const blanca = canal => {
    if (!blancas.has(canal)) { const b = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); b.channel = canal; b.colorSpace = THREE.SRGBColorSpace; b.needsUpdate = true; blancas.set(canal, b); }
    return blancas.get(canal);
  };
  const solida = t => {
    t.color.copy(gris);
    if (t.map && !(t.alphaTest > 0)) t.map = blanca(t.map.channel);   // un recorte por alfa conserva su silueta
    for (const k of MAPAS) if (t[k]) t[k] = null;
    t.emissive?.setScalar(0); t.vertexColors = false;
    if (t.isMeshStandardMaterial) { t.metalness = 0; t.roughness = 0.9; }
    if (t.isMeshPhysicalMaterial) { t.clearcoat = 0; t.sheen = 0; t.iridescence = 0; }
    t.userData.vistaSolida = true; t.needsUpdate = true;
  };
  const pasada = () => {
    const reservados = new Set(); let piezas = 0;
    house.traverse(o => { if (o.isMesh && seQueda(o)) for (const t of [].concat(o.material)) reservados.add(t); });
    const cambia = t => {
      if (!opaco(t) || t.userData.vistaSolida) return t;
      if (!reservados.has(t)) { solida(t); return t; }
      // Material que también lleva un cuadro (su canto): la pieza recibe una copia, con los ganchos de luz del motor.
      let c = copias.get(t);
      if (!c) { c = t.clone(); c.onBeforeCompile = t.onBeforeCompile; c.customProgramCacheKey = t.customProgramCacheKey; solida(c); copias.set(t, c); }
      return c;
    };
    house.traverse(o => {
      if (!o.isMesh || seQueda(o)) return;
      o.material = Array.isArray(o.material) ? o.material.map(cambia) : cambia(o.material); piezas++;
    });
    return piezas;
  };
  const piezas = pasada();   // antes de que el motor copie los materiales para la luz horneada: las copias ya nacen sólidas
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => { while (!listo()) await new Promise(r => setTimeout(r, 400)); pasada(); setTimeout(pasada, 3000); })();
  return { activa: true, piezas };
}
