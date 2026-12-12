// Sergio, sentado en el taburete del estudio (Sergio, 13/12/2026: «añade el modelo de sergio sentado en el taburete
// del interior de mi estudio, al clicar en él debe mostrarse info sobre mi en otra pantalla que ocupará por defecto
// el ventanal sur»).
// El visitante sigue yendo en primera persona y sin cuerpo: esta es otra figura, quieta en su sitio. Su modelo es el
// del tour (3 MB) y no hace falta para entrar: se pide cuando el estudio ya está abierto y aparece al llegar.
// - Postura: la de silla del propio modelo (`ChairSit`, que respira), con el asiento a la altura del taburete; la
//   cadera se centra sobre él midiendo los huesos una vez puesta la postura.
// - El taburete deja de ser asiento del visitante y de poder empujarse: está ocupado.
// - Tocarle (clic o toque corto, sin muro por medio) abre la pantalla del ventanal sur (estudio3d/panel-ventana.js).
//   Mientras está abierta no se le pinta: sentado delante, quedaría cortado por ella.
const POSTURA = ['ChairSit', 'Sit'], ALTURA_DE_SILLA = 0.45;   // la postura está hecha para un asiento a 45 cm
const CERCA = 14;                                              // metros: más lejos no se anima

export default async function ({ THREE, scene, renderer, camera, meta, ASSETS, loader, colliders, probeAmbient, luzAmbiente, seatMeshes, movables }) {
  const cfg = meta.sergioSentado; if (!cfg) return;
  const [ax, ay, az] = cfg.asiento, sitio = new THREE.Vector3(ax, az, -ay);   // three = (x, z, −y)
  // El taburete, ocupado: ni asiento ni mueble que se empuja.
  const caja = new THREE.Box3(), c = new THREE.Vector3();
  const enElSitio = m => { caja.setFromObject(m).getCenter(c); return Math.hypot(c.x - sitio.x, c.z - sitio.z) < 0.3 && caja.max.y < sitio.y + 0.3; };
  for (let i = seatMeshes.length - 1; i >= 0; i--) if (enElSitio(seatMeshes[i])) seatMeshes.splice(i, 1);
  for (let i = movables.length - 1; i >= 0; i--) if (Math.hypot(movables[i].center.x - sitio.x, movables[i].center.z - sitio.z) < 0.3) movables.splice(i, 1);
  // Su bulto: una caja invisible del tamaño de la figura sentada (medida: 0,51 de ancho, 0,87 de fondo con las
  // rodillas por delante del asiento, cabeza a 1,66). Es lo que se toca y lo que para al visitante: no se le atraviesa.
  const giro = THREE.MathUtils.degToRad(cfg.giro ?? 0);
  const bulto = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.66, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
  bulto.name = 'sergio_sentado_bulto'; bulto.userData.sourceName = bulto.name; bulto.rotation.y = giro;
  bulto.position.set(sitio.x - Math.sin(giro) * 0.2, 0.83, sitio.z - Math.cos(giro) * 0.2); scene.add(bulto); bulto.updateMatrixWorld(true); colliders.push(bulto);
  const estado = { cargado: false, error: null };
  scene.userData.sergioSentado = estado;

  (async () => {
    while (!document.body.classList.contains('tour-active')) await new Promise(r => setTimeout(r, 300));   // primero se entra; sus 3 MB llegan después
    const r = await fetch(ASSETS + cfg.asset); if (!r.ok) throw Error('Modelo de Sergio no disponible');
    const bytes = cfg.asset.endsWith('.gz') ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await r.arrayBuffer();
    const gltf = await loader.parseAsync(bytes, ''), figura = gltf.scene; figura.name = 'sergio_sentado';
    const clip = POSTURA.map(n => gltf.animations.find(a => a.name === n)).find(Boolean); if (!clip) throw Error('El modelo no trae postura de sentado');
    const mezcla = new THREE.AnimationMixer(figura); mezcla.clipAction(clip).play(); mezcla.update(0);
    figura.rotation.y = giro; figura.position.set(sitio.x, sitio.y - ALTURA_DE_SILLA, sitio.z); figura.updateMatrixWorld(true);
    // La cadera, sobre el centro del asiento.
    const datos = []; figura.traverse(o => { if (o.userData?.locomotion) datos.push(o.userData.locomotion); });
    const hueso = n => n && (figura.getObjectByName(n) ?? figura.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n)));
    const caderas = [hueso(datos[0]?.leftHipBone), hueso(datos[0]?.rightHipBone)].filter(Boolean);
    if (caderas.length === 2) {
      const a = caderas[0].getWorldPosition(new THREE.Vector3()), b = caderas[1].getWorldPosition(new THREE.Vector3());
      figura.position.x += sitio.x - (a.x + b.x) / 2; figura.position.z += sitio.z - (a.z + b.z) / 2; estado.cadera = +(((a.y + b.y) / 2) - sitio.y).toFixed(3);
    }
    const luz = luzAmbiente(ax, ay, az + 0.5);
    figura.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt.isMeshStandardMaterial || mt.isMeshLambertMaterial) probeAmbient(mt, luz);
    });
    scene.add(figura); figura.updateMatrixWorld(true);
    // Respira solo cuando hay alguien cerca para verlo.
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
