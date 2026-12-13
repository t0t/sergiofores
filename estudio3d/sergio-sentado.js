// Sergio, sentado en el taburete del estudio (Sergio, 13/12/2026: «añade el modelo de sergio sentado en el taburete
// del interior de mi estudio, al clicar en él debe mostrarse info sobre mi en otra pantalla que ocupará por defecto
// el ventanal sur»).
// El visitante sigue yendo en primera persona y sin cuerpo: esta es otra figura, quieta en su sitio. Su modelo
// (2,8 MB) no hace falta para entrar: se pide cuando el estudio ya está abierto y aparece al llegar.
// - Esqueleto y postura, propios de la web y hechos para este taburete (herramientas/sergio_sentado.py; Sergio,
//   13/12/2026: «ahora se ve rígido con los brazos tiesos, debe ser natural»): un pie en el aro y otro en el suelo,
//   las manos descansando en los muslos con los codos doblados; respira y mira a los lados sin prisa. El modelo trae
//   la postura puesta y su origen es el suelo bajo el centro del asiento: aquí solo se coloca.
// - El taburete deja de ser asiento del visitante y de poder empujarse: está ocupado.
// - Tocarle (clic o toque corto, sin muro por medio) abre la pantalla del ventanal sur (estudio3d/panel-ventana.js).
//   Mientras está abierta no se le pinta: sentado delante, quedaría cortado por ella.
const CERCA = 14;                                              // metros: más lejos no se anima

export default async function ({ THREE, scene, renderer, camera, meta, ASSETS, loader, colliders, probeAmbient, luzAmbiente, seatMeshes, movables }) {
  const cfg = meta.sergioSentado; if (!cfg) return;
  const [ax, ay, az] = cfg.asiento, sitio = new THREE.Vector3(ax, az, -ay);   // three = (x, z, −y)
  // El taburete, ocupado: ni asiento ni mueble que se empuja.
  const caja = new THREE.Box3(), c = new THREE.Vector3();
  const enElSitio = m => { caja.setFromObject(m).getCenter(c); return Math.hypot(c.x - sitio.x, c.z - sitio.z) < 0.3 && caja.max.y < sitio.y + 0.3; };
  for (let i = seatMeshes.length - 1; i >= 0; i--) if (enElSitio(seatMeshes[i])) seatMeshes.splice(i, 1);
  for (let i = movables.length - 1; i >= 0; i--) if (Math.hypot(movables[i].center.x - sitio.x, movables[i].center.z - sitio.z) < 0.3) movables.splice(i, 1);
  // Su bulto: una caja invisible del tamaño de la figura sentada (medida por herramientas/sergio_sentado.py: 0,52 de
  // ancho, 0,66 de fondo con las rodillas 19 cm por delante del asiento, gorra a 1,58). Es lo que se toca y lo que para
  // al visitante: no se le atraviesa.
  const giro = THREE.MathUtils.degToRad(cfg.giro ?? 0), suelo = sitio.y - (cfg.asiento[2] ?? 0.65);
  const bulto = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.6, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
  bulto.name = 'sergio_sentado_bulto'; bulto.userData.sourceName = bulto.name; bulto.rotation.y = giro;
  bulto.position.set(sitio.x - Math.sin(giro) * 0.19, suelo + 0.8, sitio.z - Math.cos(giro) * 0.19); scene.add(bulto); bulto.updateMatrixWorld(true); colliders.push(bulto);
  const estado = { cargado: false, error: null };
  scene.userData.sergioSentado = estado;

  (async () => {
    while (!document.body.classList.contains('tour-active')) await new Promise(r => setTimeout(r, 300));   // primero se entra; sus 3 MB llegan después
    const r = await fetch(ASSETS + cfg.asset + (meta?.version ? '?v=' + meta.version : '')); if (!r.ok) throw Error('Modelo de Sergio no disponible');
    const bytes = cfg.asset.endsWith('.gz') ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await r.arrayBuffer();
    const gltf = await loader.parseAsync(bytes, ''), figura = gltf.scene; figura.name = 'sergio_sentado';
    let datos = null; figura.traverse(o => { datos ??= o.userData?.sentado; });
    const clip = gltf.animations.find(a => a.name === datos?.clip) ?? gltf.animations[0]; if (!clip) throw Error('El modelo no trae postura de sentado');
    const mezcla = new THREE.AnimationMixer(figura); mezcla.clipAction(clip).play(); mezcla.update(0);
    // El origen del modelo es el suelo bajo el centro del asiento para el que está hecha la postura.
    figura.rotation.y = giro; figura.position.set(sitio.x, sitio.y - (datos?.asiento ?? cfg.asiento[2]), sitio.z); figura.updateMatrixWorld(true);
    const luz = luzAmbiente(ax, ay, az + 0.5);
    figura.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt.isMeshStandardMaterial || mt.isMeshLambertMaterial) probeAmbient(mt, luz);
    });
    scene.add(figura); figura.updateMatrixWorld(true);
    // Respira y mira solo cuando hay alguien cerca para verlo.
    let antes = performance.now(); const previo = scene.onBeforeRender;
    scene.onBeforeRender = (r3, s, cam, ...resto) => {
      previo?.call(scene, r3, s, cam, ...resto);
      if (cam !== camera) return;
      figura.visible = !(pantalla()?.estado.t > 0.3);   // con su pantalla abierta se aparta: sentado delante, la taparía a medias
      const ahora = performance.now(), dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
      if (camera.position.distanceToSquared(figura.position) < CERCA * CERCA) mezcla.update(dt);
    };
    Object.assign(estado, { cargado: true, postura: clip.name, figura, luz: +luz.toFixed(3) });
  })().catch(error => { estado.error = String(error); console.warn('Sergio sentado no cargado:', error); });

  // --- Tocarle -------------------------------------------------------------------------------------------------
  const lienzo = renderer.domElement, rayo = new THREE.Raycaster(), punto = new THREE.Vector2(); rayo.firstHitOnly = true;
  const dentro = () => document.body.classList.contains('tour-active'), pantalla = () => scene.userData.pantallas?.sur;
  let tapan = null; const obstaculos = () => tapan ??= colliders.filter(o => o.isMesh && o !== bulto && !/vidrio|cristal|hoja_|taburete/i.test(o.userData.sourceName || o.name || ''));
  function apunta(e) {
    const r = lienzo.getBoundingClientRect(); punto.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    rayo.setFromCamera(punto, camera); rayo.far = 12; const h = rayo.intersectObject(bulto, false)[0];
    if (!h) return false;
    rayo.far = h.distance - 0.01;                   // a través de un muro no se le toca
    return !obstaculos().some(o => rayo.intersectObject(o, false).length);
  }
  let toque = null, sobre = false;
  lienzo.addEventListener('pointerdown', e => { toque = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  lienzo.addEventListener('pointermove', e => {
    if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 8) toque = null;   // arrastrar es mirar
    if (e.pointerType !== 'mouse' || e.buttons || !dentro() || pantalla()?.estado.hacia === 1) return;
    const ahora = estado.cargado && apunta(e);
    if (ahora) lienzo.style.cursor = 'pointer'; else if (sobre) lienzo.style.cursor = ''; sobre = ahora;   // quita solo el cursor que puso
  });
  lienzo.addEventListener('pointerup', e => {
    const t = toque; toque = null;
    if (!t || !dentro() || performance.now() - t.t > 500 || !estado.cargado || pantalla()?.estado.hacia === 1) return;
    if (apunta(e)) pantalla()?.entrar();
  });
  estado.abrir = () => pantalla()?.entrar();   // para comprobarlo desde fuera
}
