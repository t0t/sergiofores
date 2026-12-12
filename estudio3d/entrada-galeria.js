// Entrada a la galería (Sergio, 11/12/2026: «no quiero marcos en las dos láminas de la entrada a mi estudio,
// simplemente tienen 4 pequeñas bisagras, dos por lama de vidrio»; 12/12/2026: «deben abrirse pivotando en los
// extremos (es decir se deben abrir por el centro)», que sustituye al eje en el centro de cada hoja del día 11).
// El modelo trae las dos hojas con perfil negro en el canto de la jamba y arriba y abajo. Aquí se sustituyen por
// dos hojas de vidrio de suelo a techo sin perfilería, que giran sobre un eje vertical junto a cada machón y se
// abren por el centro, hacia el patio: hacia dentro, la hoja este taparía el paso del vestíbulo al estudio. Tope a
// 85°, que es donde la hoja este deja de meterse en las plantas del parterre. Los cuatro pernos (arriba y abajo de
// cada eje) son los del modelo, llevados a su eje. Se abren al acercarse Sergio; abiertas dejan 1,8 m de paso.
// Reflejo (Sergio, 12/12/2026: «revisa el reflejo del cristal de las puertas de entrada ya que no es correcto»):
// tomaban el reflejo de ambiente captado en la zona chill, a 5 m, y en la puerta salía un sillón colgante enorme;
// desde dentro reflejaban el patio. Ahora cada hoja refleja de verdad lo que tiene delante de la cara que se mira
// (reflejo plano: la escena pintada desde la cámara reflejada en el vidrio, a media resolución). Cerradas, las dos
// hojas comparten un solo reflejo; abiertas, cada una lleva el suyo. Solo se pinta mientras la hoja está en pantalla.
// Con la misma versión en la dirección que este módulo: sin ella el navegador servía un vidrio.js viejo de su caché.
const { vidrioRealista } = await import(new URL('./vidrio.js', import.meta.url).href + new URL(import.meta.url).search);

const HUECO = { x0: -2.088, x1: -0.088, y: -4.5, z0: 0.0, z1: 2.5 };   // Blender, metros: entre los dos machones
const EJE = { oeste: -2.0515, este: -0.1245 };                         // eje de giro: a 3,65 cm de cada machón
const ABRE = 85, CERCA = 3.0, RAPIDEZ = 1.5;                           // grados; metros al eje para abrir; 1/s
const PERNO = /^pivote_ventanal_estudio_oeste_patio_(oeste|este)_/;    // los pernos del modelo, dos por hoja
const GRUESO = 0.012, HOLGURA = 0.004, JUNTA = 0.006;
const ESCALA = 0.5, ALCANCE = 18;   // reflejo: fracción de la resolución de pantalla; metros hasta los que se pinta
const QUITAR = ['hoja_ventanal_estudio_oeste_patio_oeste', 'hoja_ventanal_estudio_oeste_patio_este'];

export default function ({ THREE, scene, renderer, camera, house, matchesSourceName, colliders, cameraColliders, viewFaders, doors, makeSwingDoor }) {
  let vidrio = null;
  house.traverse(m => {
    if (!m.isMesh || !QUITAR.some(n => matchesSourceName(m, n))) return;
    const material = [].concat(m.material)[0];
    if (/cristal|vidrio|glass/i.test(material.name)) vidrio ??= material;
    m.visible = false; m.castShadow = false;
    for (const lista of [colliders, cameraColliders, viewFaders]) { const i = lista.indexOf(m); if (i >= 0) lista.splice(i, 1); }
    const d = doors.findIndex(x => x.mesh === m); if (d >= 0) doors.splice(d, 1);
  });
  if (!vidrio) throw Error('No encuentro el vidrio de las hojas de la entrada');
  // --- Reflejo plano -----------------------------------------------------------------------------------------
  const espejos = [], camV = new THREE.PerspectiveCamera(), tam = new THREE.Vector2();
  const n = new THREE.Vector3(), c = new THREE.Vector3(), ojo = new THREE.Vector3(), mira = new THREE.Vector3(), giro = new THREE.Matrix4();
  const plano = new THREE.Plane(), corte = new THREE.Vector4(), q = new THREE.Vector4();
  let pintando = false, ultimo = null;
  function reflejar(E, cam) {
    const hoja = E.hoja;
    ojo.setFromMatrixPosition(cam.matrixWorld);
    n.setFromMatrixColumn(hoja.matrixWorld, 2).normalize(); c.setFromMatrixPosition(hoja.matrixWorld);
    if (ojo.clone().sub(c).dot(n) < 0) n.negate();            // la cara que se mira
    c.addScaledVector(n, GRUESO / 2);
    if (ojo.distanceTo(c) > ALCANCE) { E.u.activo.value = 0; return; }
    // Hojas en el mismo plano y misma cámara: vale el reflejo que acaba de pintar la otra.
    if (ultimo && ultimo.E !== E && ultimo.cam.equals(cam.matrixWorld) && ultimo.n.dot(n) > 0.99999 && Math.abs(ultimo.n.dot(c) - ultimo.d) < 0.002) {
      E.u.textura.value = ultimo.E.rt.texture; E.u.matriz.value.copy(ultimo.base).multiply(hoja.matrixWorld); E.u.activo.value = 1; E.reusados++; return;
    }
    renderer.getDrawingBufferSize(tam); const w = Math.max(256, Math.round(tam.x * ESCALA)), h = Math.max(256, Math.round(tam.y * ESCALA));
    E.rt ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    if (E.rt.width !== w || E.rt.height !== h) E.rt.setSize(w, h);
    // Cámara reflejada en el plano del vidrio, con el plano cercano sobre él: nada de detrás entra en el reflejo.
    giro.extractRotation(cam.matrixWorld);
    camV.position.copy(c).sub(ojo).reflect(n).negate().add(c);
    mira.set(0, 0, -1).applyMatrix4(giro).add(ojo); mira.subVectors(c, mira).reflect(n).negate().add(c);
    camV.up.set(0, 1, 0).applyMatrix4(giro).reflect(n); camV.lookAt(mira);
    camV.near = cam.near; camV.far = cam.far; camV.updateMatrixWorld(); camV.projectionMatrix.copy(cam.projectionMatrix);
    E.base.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(camV.projectionMatrix).multiply(camV.matrixWorldInverse);
    plano.setFromNormalAndCoplanarPoint(n, c).applyMatrix4(camV.matrixWorldInverse);
    corte.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant); const e = camV.projectionMatrix.elements;
    q.set((Math.sign(corte.x) + e[8]) / e[0], (Math.sign(corte.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    corte.multiplyScalar(2 / corte.dot(q)); e[2] = corte.x; e[6] = corte.y; e[10] = corte.z + 1; e[14] = corte.w;
    const destino = renderer.getRenderTarget(), sombras = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled;
    pintando = true; for (const x of espejos) x.hoja.visible = false;
    renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false;
    renderer.setRenderTarget(E.rt); renderer.state.buffers.depth.setMask(true); renderer.clear(); renderer.render(scene, camV);
    renderer.setRenderTarget(destino); renderer.shadowMap.autoUpdate = sombras; renderer.xr.enabled = xr;
    for (const x of espejos) x.hoja.visible = true; pintando = false;
    E.u.textura.value = E.rt.texture; E.u.matriz.value.copy(E.base).multiply(hoja.matrixWorld); E.u.activo.value = 1; E.pintados++;
    ultimo = { E, base: E.base, cam: (ultimo?.cam ?? new THREE.Matrix4()).copy(cam.matrixWorld), n: (ultimo?.n ?? new THREE.Vector3()).copy(n), d: n.dot(c) };
  }
  const cristalDeHoja = () => {
    const copia = vidrio.clone(); delete copia.userData.vidrioRealista;   // clone() no copia el sombreador: se rehace
    const u = { textura: { value: null }, matriz: { value: new THREE.Matrix4() }, activo: { value: 0 } };
    // Una sola cara por lado (la que mira a la cámara): con las dos, el reflejo y el velo salían dobles.
    const cristal = vidrioRealista(copia, undefined, u); cristal.name = 'cristal_hoja_entrada_galeria'; cristal.side = THREE.FrontSide;
    return { cristal, u };
  };

  const centro = (HUECO.x0 + HUECO.x1) / 2, alto = HUECO.z1 - HUECO.z0 - 2 * HOLGURA, hojas = [];
  for (const lado of [-1, 1]) {                       // −1: hoja oeste, con el canto en el machón oeste; +1: hoja este
    const xBisagra = lado < 0 ? HUECO.x0 : HUECO.x1;
    const xLibre = centro + lado * JUNTA / 2, xCanto = xBisagra - lado * HOLGURA;
    const ancho = Math.abs(xCanto - xLibre);
    const geo = new THREE.BoxGeometry(ancho, alto, GRUESO); geo.computeBoundsTree?.();
    const { cristal, u } = cristalDeHoja();
    const hoja = new THREE.Mesh(geo, cristal);
    hoja.name = 'hoja_entrada_galeria_' + (lado < 0 ? 'oeste' : 'este');
    hoja.userData.sourceName = hoja.name;
    hoja.position.set((xCanto + xLibre) / 2, HUECO.z0 + HOLGURA + alto / 2, -HUECO.y);   // three = (x, z, −y)
    hoja.castShadow = false; hoja.receiveShadow = false; hoja.renderOrder = 2;
    scene.add(hoja); hoja.updateMatrixWorld(true);
    colliders.push(hoja);
    const caja = new THREE.Box3().setFromObject(hoja);
    const puerta = { mesh: hoja, get material() { return this.mesh.material; }, opacity: cristal.opacity, center: caja.getCenter(new THREE.Vector3()), bounds: caja, rooms: [], occupied: false };
    doors.push(puerta);
    // Giro sobre la vertical por el eje junto a su machón; el canto libre sale hacia el patio.
    makeSwingDoor(puerta, { hinge: [lado < 0 ? EJE.oeste : EJE.este, HUECO.y], angle: lado < 0 ? ABRE : -ABRE, near: CERCA, speed: RAPIDEZ });
    hojas.push(hoja.name);
    const E = { hoja, u, rt: null, base: new THREE.Matrix4(), pintados: 0, reusados: 0 }; espejos.push(E); hoja.userData.espejo = E;
    hoja.onBeforeRender = (r, s, cam) => { if (!pintando && cam === camera) reflejar(E, cam); };
  }
  // Los pernos van en el eje de giro: el modelo los trae donde estaba el eje el día 11, en el centro de cada hoja.
  const pernos = [];
  house.traverse(m => {
    const lado = m.isMesh && PERNO.exec(m.userData.sourceName || m.name)?.[1];
    if (!lado) return;
    m.updateWorldMatrix(true, false);
    const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
    const mundo = new THREE.Matrix4().makeTranslation(EJE[lado] - c.x, 0, -HUECO.y - c.z).multiply(m.matrixWorld);
    (m.parent ? new THREE.Matrix4().copy(m.parent.matrixWorld).invert().multiply(mundo) : mundo).decompose(m.position, m.quaternion, m.scale);
    m.updateMatrixWorld(true); pernos.push(m.name);
  });
  if (pernos.length !== 4) console.warn('Entrada de la galería: esperaba 4 pernos y hay', pernos.length);
  return { hojas, pernos };
}
