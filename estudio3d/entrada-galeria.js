// Entrada a la galería (Sergio, 11/12/2026: «no quiero marcos en las dos láminas de la entrada a mi estudio,
// simplemente tienen 4 pequeñas bisagras, dos por lama de vidrio»; y en el modelo, esa tarde: «dos lamas con
// pequeñas bisagras (4) en total […] La apertura es pivotante», «mueve el eje al centro»).
// El modelo trae ya las dos hojas pivotantes, con perfil negro en el canto de la jamba y arriba y abajo. Aquí se
// sustituyen por dos hojas de vidrio de suelo a techo sin perfilería, que giran sobre el eje central de cada una,
// como en el modelo: media hoja hacia el patio y media hacia dentro. Los cuatro pernos (arriba y abajo de cada
// eje) son los del modelo. Se abren al acercarse Sergio; abiertas dejan 0,98 m de paso entre las dos.
import { vidrioRealista } from './vidrio.js';

const HUECO = { x0: -2.088, x1: -0.088, y: -4.5, z0: 0.0, z1: 2.5 };   // Blender, metros: entre los dos machones
const EJE = { oeste: -1.5795, este: -0.5965 };                         // eje de giro de cada hoja en el modelo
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
    // Giro sobre la vertical por el eje central de la hoja, cada una hacia un lado.
    makeSwingDoor(puerta, { hinge: [lado < 0 ? EJE.oeste : EJE.este, HUECO.y], angle: lado < 0 ? 90 : -90, near: 2.3, speed: 1.3 });
    hojas.push(hoja.name);
  }
  return { hojas };
}
