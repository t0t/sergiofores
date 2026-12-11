// Suelo de hormigón pulido del estudio: refleja la sala. El motor ya capta un cubo de reflejos desde el estudio;
// aquí ese cubo se proyecta sobre la caja de la sala (los reflejos caen donde está cada hueco y cada pared, no
// en el infinito) y el suelo pasa de mate a pulido. Sin pases extra de dibujo: es la misma lectura del cubo.
const SALA = { min: [-2.39, 0.0, -8.77], max: [5.81, 2.5, -4.65] };   // Blender: x, z, y
const PULIDO = { rugosidad: 0.34, fuerza: 0.55 };

export default function ({ THREE, scene, meta }) {
  if (meta.vistaSolidaActiva) return;   // en vista sólida (vista-solida.js) el suelo va mate como todo lo demás
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => {
    while (!listo()) await new Promise(r => setTimeout(r, 400));
    const zona = (typeof window.__almadrava?.reflections === 'object' ? window.__almadrava.reflections?.zones : null)?.find(z => z.name === 'interior');
    const centro = zona ? new THREE.Vector3(...zona.at) : new THREE.Vector3(3.0, 1.5, 7.2);
    // Caja en ejes de three.js: (x, arriba, −y).
    const bMin = new THREE.Vector3(SALA.min[0], SALA.min[1], -SALA.max[2]), bMax = new THREE.Vector3(SALA.max[0], SALA.max[1], -SALA.min[2]);
    const hechos = new Set();
    scene.traverse(o => {
      if (!o.isMesh) return;
      for (const t of [].concat(o.material)) {
        if (!t.envMap || !t.isMeshStandardMaterial || hechos.has(t) || !/hormigon_pulido_suelo/i.test(t.name)) continue;
        hechos.add(t);
        const previo = t.onBeforeCompile, clave = t.customProgramCacheKey?.() ?? '';
        t.roughness = PULIDO.rugosidad; t.roughnessMap = null; t.metalness = 0; t.metalnessMap = null; t.envMapIntensity = PULIDO.fuerza;
        t.onBeforeCompile = (shader, renderer) => {
          previo?.call(t, shader, renderer);
          shader.uniforms.cajaMin = { value: bMin }; shader.uniforms.cajaMax = { value: bMax }; shader.uniforms.cajaCentro = { value: centro };
          const trozo = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
            'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
            `vec3 pMundo = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
            if ( all( greaterThan( pMundo, cajaMin - 0.05 ) ) && all( lessThan( pMundo, cajaMax + 0.05 ) ) ) {
              vec3 a = ( cajaMax - pMundo ) / reflectVec, b = ( cajaMin - pMundo ) / reflectVec, lejos = max( a, b );
              reflectVec = normalize( pMundo + reflectVec * min( min( lejos.x, lejos.y ), lejos.z ) - cajaCentro );
            }
            vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );`);
          if (trozo === THREE.ShaderChunk.envmap_physical_pars_fragment) console.warn('Suelo del estudio: el sombreador de reflejos ha cambiado; va sin proyección de caja');
          shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', 'uniform vec3 cajaMin, cajaMax, cajaCentro;\n' + trozo);
        };
        t.customProgramCacheKey = () => 'suelo-estudio|' + clave;
        t.needsUpdate = true;
      }
    });
  })();
}
