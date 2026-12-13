// Plantas del patio (Sergio, 13/12/2026: «las plantas no se ven realistas, tienen las mallas destrozadas, elimina las
// plantas duplicadas y, las que queden, dales un mesh más completo, optimizado pero correcto»).
// Queda una planta por especie, cada una en el sitio de una de las que había: colocasia, filodendro, strelitzia
// nicolai, strelitzia reginae, cordyline, lentisco y hojas largas (el palmito se quitó: «elimina la planta que hay
// en medio de la puerta de entrada»). Sus mallas vienen de su modelo original
// (57.000 triángulos), reducidas con cuidado a 10.000–16.000, y no de la copia del .blend, que estaba reducida a
// 4.000 caras con las hojas rotas. Viajan en su propio archivo (herramientas/plantas.sh → assets/plantas.glb.gz),
// ya colocadas; las del modelo de la casa no viajan (herramientas/que_viaja.py) y, si un modelo antiguo las trae,
// se quitan aquí.
const DE_LA_CASA = /^(?:colocasia|filodendro|strelitzia|cordyline|palmito|mata_palmito|mata_lentisco|planta_hojas_largas)_/i;

export default async function ({ THREE, scene, house, meta, ASSETS, loader, probeAmbient, luzAmbiente, brisa }) {
  const cfg = meta.plantas; if (!cfg?.asset) return null;
  const r = await fetch(ASSETS + cfg.asset + (meta.version ? '?v=' + meta.version : ''));   // con la versión: sin ella el navegador servía el archivo antiguo if (!r.ok) throw Error('Plantas no disponibles');
  const bytes = cfg.asset.endsWith('.gz') ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await r.arrayBuffer();
  const gltf = await loader.parseAsync(bytes, ''), grupo = gltf.scene; grupo.name = 'plantas_web';

  const viejas = []; house.traverse(o => { if (o.isMesh && DE_LA_CASA.test(o.userData.sourceName || o.name)) viejas.push(o); });
  for (const o of viejas) o.removeFromParent();

  scene.add(grupo); grupo.updateMatrixWorld(true);
  const caja = new THREE.Box3(), medio = new THREE.Vector3(), especies = []; let triangulos = 0;
  grupo.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material; o.castShadow = o.receiveShadow = true;
    // Hojas con grueso: se pintan por las dos caras por si la reducción dejó alguna vuelta; las de recorte, con el
    // borde suavizado por el antialias.
    m.side = m.shadowSide = THREE.DoubleSide; m.envMapIntensity = 0.7;
    if (m.alphaTest > 0) m.alphaToCoverage = true;
    if (m.map) m.map.anisotropy = 8;
    caja.setFromObject(o).getCenter(medio);
    probeAmbient?.(m, luzAmbiente?.(medio.x, -medio.z, medio.y) ?? 0.6);   // luz de ambiente del sitio donde está (coordenadas de Blender)
    brisa?.(o);
    especies.push(o.name); triangulos += o.geometry.index.count / 3;
  });
  return scene.userData.plantas = { grupo, especies, triangulos, quitadas: viejas.length };
}
