// Cortina de la zona húmeda del estudio (Sergio, 11/12/2026: «corre las cortinas de la zona húmeda de mi estudio»).
// En el modelo está recogida en el extremo sur de su barra (1 m de los 2,96 m). Aquí se corre: se extiende a lo
// largo de la barra hasta cerrar el cuarto de la pica y las bobinas. El extremo sur no se mueve. Solo en la web.
const CORTINA = 'cortina_lino_crudo_manchada_cuarto_bobinas', BARRA = 'varilla_cortina_cuarto_bobinas';

export default function ({ THREE, house, matchesSourceName }) {
  const telas = [], barra = new THREE.Box3(), tela = new THREE.Box3();
  house.traverse(m => { if (!m.isMesh) return; if (matchesSourceName(m, CORTINA)) { telas.push(m); tela.expandByObject(m); } else if (matchesSourceName(m, BARRA)) barra.expandByObject(m); });
  if (!telas.length || barra.isEmpty()) throw Error('No encuentro la cortina de la zona húmeda o su barra');
  // three: z = −y de Blender; el sur es z máximo. Se estira en z con el canto sur quieto.
  const sur = tela.max.z, k = (sur - (barra.min.z + 0.02)) / (tela.max.z - tela.min.z);
  const estira = new THREE.Matrix4().makeTranslation(0, 0, sur).multiply(new THREE.Matrix4().makeScale(1, 1, k)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -sur));
  for (const m of telas) {
    m.updateMatrixWorld(true);
    const mundo = m.matrixWorld.clone().premultiply(estira);
    m.matrixAutoUpdate = false; m.matrix.copy(m.parent ? new THREE.Matrix4().copy(m.parent.matrixWorld).invert().multiply(mundo) : mundo);
    m.matrix.decompose(m.position, m.quaternion, m.scale); m.updateMatrixWorld(true);
  }
  return { piezas: telas.length, factor: +k.toFixed(2) };
}
