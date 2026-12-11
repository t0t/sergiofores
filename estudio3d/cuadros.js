// Cuadros a más resolución. En el glb viajan a 768 px; ya dentro del estudio se cambian por su versión de 1.536 px
// (herramientas/cuadros.py), de una en una y sin frenar la entrada. Los cuadros son el tema de la sala: llevan el
// filtrado más fino que da la tarjeta para que no se emborronen vistos en escorzo.
export default function ({ THREE, scene, renderer, ASSETS }) {
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => {
    const indice = await fetch(ASSETS + 'cuadros/indice.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
    while (!listo()) await new Promise(r => setTimeout(r, 400));          // después de reflejos y fundidos
    const cargador = new THREE.TextureLoader(), fino = renderer.capabilities.getMaxAnisotropy();
    for (const [nombre, dato] of Object.entries(indice)) {
      const usos = [];
      scene.traverse(o => { if (o.isMesh) for (const t of [].concat(o.material)) if (t.name === nombre && t.map && !usos.includes(t)) usos.push(t); });
      if (!usos.length) continue;
      try {
        const nueva = await cargador.loadAsync(ASSETS + dato.archivo), vieja = usos[0].map;
        for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel']) nueva[k] = vieja[k];
        nueva.offset.copy(vieja.offset); nueva.repeat.copy(vieja.repeat); nueva.rotation = vieja.rotation; nueva.center.copy(vieja.center);
        nueva.anisotropy = fino; nueva.needsUpdate = true;
        for (const t of usos) { t.map = nueva; t.needsUpdate = true; }
        vieja.dispose();
      } catch (error) { console.warn('Cuadro sin versión fina:', nombre, error); }
    }
  })();
}
