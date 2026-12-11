// Corredera entre los dos estudios (Sergio, 11/12/2026: «corre la corredera que separa los dos estudios»).
// En el modelo la hoja está a medio correr: tapa solo 43 cm del paso de 1 m que hay en el vestíbulo, entre la
// entrada y el tabique. Aquí se corre hasta cerrar el paso (y −5,65…−4,65 en Blender). Solo en la web.
const HOJA = 'puerta_corredera_estudio_noelia_estudio_sergio', PASO = { y0: -5.66, y1: -4.64 };

export default function ({ THREE, house, matchesSourceName }) {
  const piezas = []; house.traverse(m => { if (m.isMesh && matchesSourceName(m, HOJA)) piezas.push(m); });
  if (!piezas.length) throw Error('No encuentro la corredera de los estudios');
  const caja = new THREE.Box3(); for (const m of piezas) caja.expandByObject(m);
  const dz = -PASO.y1 - caja.min.z;                     // three: z = −y; se lleva el canto norte de la hoja al del paso
  for (const m of piezas) {
    m.updateMatrixWorld(true);
    const mundo = m.matrixWorld.clone().premultiply(new THREE.Matrix4().makeTranslation(0, 0, dz));
    const local = m.parent ? new THREE.Matrix4().copy(m.parent.matrixWorld).invert().multiply(mundo) : mundo;
    local.decompose(m.position, m.quaternion, m.scale); m.updateMatrixWorld(true);
  }
  return { piezas: piezas.length, corrida: +dz.toFixed(3) };
}
