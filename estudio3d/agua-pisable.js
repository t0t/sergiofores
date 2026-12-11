// «Quiero que no se hunda en el agua» (Sergio, 11/12/2026). El agua de la piscina se pisa como un suelo más: su
// cara de arriba queda 3 cm por debajo del borde, así que se cruza andando, sin escalón. Las ondas del motor
// siguen saliendo alrededor de los pies.
export default function ({ house, meshName, groundColliders }) {
  let piezas = 0;
  house.traverse(m => {
    if (!m.isMesh || !/(?:^|\s)agua_piscina/i.test(meshName(m)) || groundColliders.includes(m)) return;
    if (!m.geometry.boundsTree) m.geometry.computeBoundsTree({ indirect: true });
    groundColliders.push(m); piezas++;
  });
  if (!piezas) throw Error('No encuentro el agua de la piscina');
  return { piezas };
}
