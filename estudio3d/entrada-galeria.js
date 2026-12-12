// Entrada a la galería (Sergio, 11/12/2026: «no quiero marcos en las dos láminas de la entrada a mi estudio,
// simplemente tienen 4 pequeñas bisagras, dos por lama de vidrio»; 12/12/2026: «deben abrirse pivotando en los
// extremos (es decir se deben abrir por el centro)», que sustituye al eje en el centro de cada hoja del día 11).
// El modelo trae las dos hojas con perfil negro en el canto de la jamba y arriba y abajo. Aquí se sustituyen por
// dos hojas de vidrio de suelo a techo sin perfilería, que giran sobre un eje vertical junto a cada machón y se
// abren por el centro, hacia el patio: hacia dentro, la hoja este taparía el paso del vestíbulo al estudio. Tope a
// 85°, que es donde la hoja este deja de meterse en las plantas del parterre. Los cuatro pernos (arriba y abajo de
// cada eje) son los del modelo, llevados a su eje. Se abren al acercarse Sergio; abiertas dejan 1,8 m de paso.
import { vidrioRealista } from './vidrio.js';

const HUECO = { x0: -2.088, x1: -0.088, y: -4.5, z0: 0.0, z1: 2.5 };   // Blender, metros: entre los dos machones
const EJE = { oeste: -2.0515, este: -0.1245 };                         // eje de giro: a 3,65 cm de cada machón
const ABRE = 85, CERCA = 3.0, RAPIDEZ = 1.5;                           // grados; metros al eje para abrir; 1/s
const PERNO = /^pivote_ventanal_estudio_oeste_patio_(oeste|este)_/;    // los pernos del modelo, dos por hoja
const GRUESO = 0.012, HOLGURA = 0.004, JUNTA = 0.006;
const QUITAR = ['hoja_ventanal_estudio_oeste_patio_oeste', 'hoja_ventanal_estudio_oeste_patio_este'];

export default function ({ THREE, scene, house, matchesSourceName, colliders, cameraColliders, viewFaders, doors, makeSwingDoor }) {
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
  const copia = vidrio.clone(); delete copia.userData.vidrioRealista;   // clone() no copia el sombreador: se rehace
  const cristal = vidrioRealista(copia); cristal.name = 'cristal_hoja_entrada_galeria'; cristal.side = THREE.DoubleSide;

  const centro = (HUECO.x0 + HUECO.x1) / 2, alto = HUECO.z1 - HUECO.z0 - 2 * HOLGURA, hojas = [];
  for (const lado of [-1, 1]) {                       // −1: hoja oeste, con el canto en el machón oeste; +1: hoja este
    const xBisagra = lado < 0 ? HUECO.x0 : HUECO.x1;
    const xLibre = centro + lado * JUNTA / 2, xCanto = xBisagra - lado * HOLGURA;
    const ancho = Math.abs(xCanto - xLibre);
    const geo = new THREE.BoxGeometry(ancho, alto, GRUESO); geo.computeBoundsTree?.();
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
