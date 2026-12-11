// Entrada a la galería (Sergio, 11/12/2026: «no quiero marcos en las dos láminas de la entrada a mi estudio,
// simplemente tienen 4 pequeñas bisagras, dos por lama de vidrio»).
// El ventanal del modelo (un paño con marco, jambas y montante) se sustituye aquí por dos hojas de vidrio de
// suelo a techo, sin perfilería, cada una colgada de dos bisagras en su machón. Se abren al acercarse Sergio.
// Abren hacia el patio: hacia dentro, la hoja este cerraría el paso del recibidor al estudio (1,15 m de fondo).
// Solo en la web: el .blend sigue con el ventanal enmarcado.
import { vidrioRealista } from './vidrio.js';

const HUECO = { x0: -2.088, x1: -0.088, y: -4.5, z0: 0.0, z1: 2.5 };   // Blender, metros: entre los dos machones
const GRUESO = 0.012, HOLGURA = 0.004, JUNTA = 0.006;
const BISAGRA = { ancho: 0.055, alto: 0.09, fondo: 0.032, alturas: [0.22, 2.28] };
const QUITAR = ['ventanal_estudio_oeste_patio', 'jamba_ventanal_estudio_oeste_patio_1', 'jamba_ventanal_estudio_oeste_patio_2',
  'marco_inferior_ventanal_estudio_oeste_patio', 'marco_superior_ventanal_estudio_oeste_patio', 'montante_ventanal_estudio_oeste_patio_1'];

export default function ({ THREE, scene, house, matchesSourceName, colliders, cameraColliders, viewFaders, doors, makeSwingDoor }) {
  let vidrio = null, perfil = null;
  house.traverse(m => {
    if (!m.isMesh || !QUITAR.some(n => matchesSourceName(m, n))) return;
    const material = [].concat(m.material)[0];
    if (/cristal|vidrio|glass/i.test(material.name)) vidrio ??= material; else perfil ??= material;
    m.visible = false; m.castShadow = false;
    for (const lista of [colliders, cameraColliders, viewFaders]) { const i = lista.indexOf(m); if (i >= 0) lista.splice(i, 1); }
    const d = doors.findIndex(x => x.mesh === m); if (d >= 0) doors.splice(d, 1);
  });
  if (!vidrio) throw Error('No encuentro el vidrio del ventanal de la entrada');
  const copia = vidrio.clone(); delete copia.userData.vidrioRealista;   // clone() no copia el sombreador: se rehace
  const cristal = vidrioRealista(copia); cristal.name = 'cristal_hoja_entrada_galeria'; cristal.side = THREE.DoubleSide;
  const herraje = (perfil ?? new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.55, metalness: 0.6 })).clone();
  herraje.name = 'bisagra_entrada_galeria';

  const centro = (HUECO.x0 + HUECO.x1) / 2, alto = HUECO.z1 - HUECO.z0 - 2 * HOLGURA, hojas = [];
  for (const lado of [-1, 1]) {                       // −1: hoja oeste, bisagras en el machón oeste; +1: hoja este
    const xBisagra = lado < 0 ? HUECO.x0 : HUECO.x1;
    const xLibre = centro + lado * JUNTA / 2, xCanto = xBisagra - lado * HOLGURA;
    const ancho = Math.abs(xCanto - xLibre);
    const geo = new THREE.BoxGeometry(ancho, alto, GRUESO); geo.computeBoundsTree?.();
    const hoja = new THREE.Mesh(geo, cristal);
    hoja.name = 'hoja_entrada_galeria_' + (lado < 0 ? 'oeste' : 'este');
    hoja.userData.sourceName = hoja.name;
    hoja.position.set((xCanto + xLibre) / 2, HUECO.z0 + HOLGURA + alto / 2, -HUECO.y);   // three = (x, z, −y)
    hoja.castShadow = false; hoja.receiveShadow = false; hoja.renderOrder = 2;
    for (const z of BISAGRA.alturas) {
      const pieza = new THREE.Mesh(new THREE.BoxGeometry(BISAGRA.ancho, BISAGRA.alto, BISAGRA.fondo), herraje);
      pieza.name = hoja.name + '_bisagra';
      // Pinza sobre el canto del vidrio, pegada al machón.
      pieza.position.set(lado * (BISAGRA.ancho / 2 - ancho / 2 - HOLGURA) * -1, z - (HUECO.z0 + HOLGURA + alto / 2), 0);
      pieza.castShadow = true; hoja.add(pieza);
    }
    scene.add(hoja); hoja.updateMatrixWorld(true);
    colliders.push(hoja);
    const caja = new THREE.Box3().setFromObject(hoja);
    const puerta = { mesh: hoja, get material() { return this.mesh.material; }, opacity: cristal.opacity, center: caja.getCenter(new THREE.Vector3()), bounds: caja, rooms: [], occupied: false };
    doors.push(puerta);
    // Giro sobre la vertical como en Blender: +90° lleva la hoja oeste hacia el patio (+y); −90°, la este.
    makeSwingDoor(puerta, { hinge: [xBisagra, HUECO.y], angle: lado < 0 ? 90 : -90, near: 2.3, speed: 1.3 });
    hojas.push(hoja.name);
  }
  return { hojas };
}
