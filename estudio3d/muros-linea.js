// Muros blancos con línea negra (Sergio, 13/12/2026: «quiero todos los muros blancos con líneas negras que dibujen sus
// formas, tipo blueprint»). El hormigón de los muros ya llega sin texturas y en blanco (herramientas/texturas_web.py,
// MUROS_BLANCOS); aquí se asegura el blanco mate y se dibujan sus aristas en línea negra.
//
// Blanco: la luz horneada pesa SOMBRA (0 = blanco plano, 1 = toda la sombra) y el resto lo da una luz propia; el
// resultado se pasa a gris neutro (sin el azul del cielo) y se limita a TOPE (ya con la exposición), para que el muro
// al sol o bajo los focos no queme ni vele los cuadros.
//
// Líneas: solo las aristas que dibujan una forma. Se descartan las que quedan dentro de un paño liso (dos caras con el
// mismo plano, de la misma pieza o de piezas contiguas: las juntas entre piezas de un mismo muro no son forma). Son
// cintas de GROSOR píxeles de pantalla, porque las líneas de WebGL miden siempre un píxel y no se ven.
// «suelo también blanco sin textura» (Sergio, 13/12/2026): los suelos reciben el mismo blanco, sin líneas.
const SUELO = /^(grava_patio|hormigon_pulido_suelo|MAT_pavimento_hormigon)/i;
// «techo y suelo también blancos con línea blueprint»: MURO reúne todo lo que va en blanco y con línea.
const MURO = /^(hormigon_impreso|grava_patio|hormigon_pulido_suelo|MAT_pavimento_hormigon|MAT_hormigon_techo|MAT_dm_crudo|blanco_linea_)/i,   // + puerta del estudio de Noelia y cortina
      ANGULO = 25, TINTA = 0x111111, SOMBRA = 0.45, PROPIA = 0.42, TOPE = 1.25, GROSOR = 1.6;

const VERTICES = `
  uniform vec2 lienzo; uniform float grosor;
  attribute vec3 otro; attribute float lado;
  void main() {
    vec4 a = modelViewMatrix * vec4( position, 1.0 ), b = modelViewMatrix * vec4( otro, 1.0 );
    a.xyz *= 0.9985; b.xyz *= 0.9985;   // un pelo hacia la cámara (1,5 mm por metro): la línea no pelea con el muro ni con el suelo
    float cerca = -0.05;
    if ( a.z > cerca && b.z > cerca ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
    if ( a.z > cerca ) a = mix( b, a, ( cerca - b.z ) / ( a.z - b.z ) );
    if ( b.z > cerca ) b = mix( a, b, ( cerca - a.z ) / ( b.z - a.z ) );
    vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
    vec2 d = ( cb.xy / cb.w - ca.xy / ca.w ) * lienzo; float largo = length( d ); d = largo > 1e-5 ? d / largo : vec2( 1.0, 0.0 );
    gl_Position = ca; gl_Position.xy += vec2( - d.y, d.x ) * lado * grosor / lienzo * ca.w;
  }`;

// De pares de puntos a cintas: cuatro vértices por arista, cada uno con su otro extremo y su lado.
function cintas(THREE, puntos) {
  const n = puntos.length / 6, pos = new Float32Array(n * 12), otro = new Float32Array(n * 12), lado = new Float32Array(n * 4), idx = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const A = puntos.slice(i * 6, i * 6 + 3), B = puntos.slice(i * 6 + 3, i * 6 + 6);
    [[A, B, 1], [A, B, -1], [B, A, -1], [B, A, 1]].forEach(([u, v, l], k) => { pos.set(u, (i * 4 + k) * 3); otro.set(v, (i * 4 + k) * 3); lado[i * 4 + k] = l; });
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('otro', new THREE.BufferAttribute(otro, 3)); g.setAttribute('lado', new THREE.BufferAttribute(lado, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export default function ({ THREE, scene }) {
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => {
    while (!listo()) await new Promise(r => setTimeout(r, 400));
    const piezas = [], blancos = new Set(), tope = { value: TOPE };
    scene.traverse(o => { if (o.isMesh && !o.userData.murosLinea && [].concat(o.material).some(m => MURO.test(m.name))) piezas.push(o); });
    if (!piezas.length) return;

    // Blanco mate, neutro y sin quemar.
    const deBlanco = []; scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if ((MURO.test(m.name) || SUELO.test(m.name)) && m.emissive) deBlanco.push(m); });
    for (const m of deBlanco) {
      if (blancos.has(m)) continue;
      blancos.add(m); m.color.set(0xffffff); m.map = m.normalMap = null; if (m.isMeshStandardMaterial) { m.roughnessMap = m.metalnessMap = null; m.metalness = 0; }
      if (!/hormigon_pulido_suelo/i.test(m.name)) { m.roughness = 1; m.envMapIntensity = 0; }   // el suelo pulido del estudio conserva su reflejo (suelo-estudio.js)
      m.lightMapIntensity = (m.lightMapIntensity ?? 1) * SOMBRA; m.emissive.set(0xffffff); m.emissiveMap = null; m.emissiveIntensity = PROPIA;
      const previo = m.onBeforeCompile, clave = m.customProgramCacheKey?.() ?? '';
      m.onBeforeCompile = (shader, r) => {
        previo?.call(m, shader, r);
        shader.uniforms.topeBlanco = tope;
        shader.fragmentShader = 'uniform float topeBlanco;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
          'outgoingLight = vec3( min( dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ), topeBlanco ) );\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'muro-blanco|' + clave;
      m.needsUpdate = true;
    }

    // Aristas, en coordenadas del mundo: cada triángulo de muro apunta sus tres lados con su normal y su tercer vértice.
    const P = v => Math.round(v * 2000), lados = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    const clave = v => P(v.x) + ',' + P(v.y) + ',' + P(v.z);
    for (const o of piezas) {
      o.updateMatrixWorld(true);
      const g = o.geometry, pos = g.getAttribute('position'), idx = g.index, mats = [].concat(o.material);
      const tramos = Array.isArray(o.material) && g.groups.length ? g.groups.filter(gr => MURO.test(mats[gr.materialIndex].name)) : [{ start: 0, count: idx ? idx.count : pos.count }];
      for (const gr of tramos) for (let i = gr.start; i < gr.start + gr.count; i += 3) {
        const v = [a, b, c].map((w, k) => w.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        const n = ab.subVectors(b, a).cross(ac.subVectors(c, a)); if (n.lengthSq() < 1e-12) continue; n.normalize();
        for (let k = 0; k < 3; k++) {
          const u = v[k], w = v[(k + 1) % 3], t = v[(k + 2) % 3], ku = clave(u), kw = clave(w); if (ku === kw) continue;
          const kk = ku < kw ? ku + '|' + kw : kw + '|' + ku; let e = lados.get(kk);
          if (!e) lados.set(kk, e = { a: u.clone(), b: w.clone(), caras: [] });
          e.caras.push({ n: n.clone(), t: t.clone() });
        }
      }
    }
    // ¿Sigue el paño, en el mismo plano, al otro lado de la arista? Un rayo corto contra los muros lo dice.
    const rayo = new THREE.Raycaster(); rayo.near = 0; rayo.far = 0.1;
    const DS = new Map(); for (const o of piezas) for (const m of [].concat(o.material)) { DS.set(m, m.side); m.side = THREE.DoubleSide; }   // durante la medida, las caras cuentan por los dos lados
    const coseno = Math.cos(ANGULO * Math.PI / 180), m3 = new THREE.Matrix3(), nn = new THREE.Vector3(), eje = new THREE.Vector3(), s = new THREE.Vector3(), medio = new THREE.Vector3(), p = new THREE.Vector3(), menosN = new THREE.Vector3();
    const sigue = (e, cara, f) => {
      eje.subVectors(e.b, e.a).normalize(); s.crossVectors(eje, cara.n).normalize();
      if (s.dot(p.subVectors(cara.t, e.a)) > 0) s.negate();   // s: en el plano de la cara, hacia fuera de ella
      menosN.copy(cara.n).negate();
      {
        medio.lerpVectors(e.a, e.b, f); p.copy(medio).addScaledVector(s, 0.03).addScaledVector(cara.n, 0.05);
        rayo.set(p, menosN);
        const ok = rayo.intersectObjects(piezas, false).some(h => {
          if (Math.abs(h.distance - 0.05) > 0.03 || !h.face) return false;   // hasta 3 cm de desajuste entre piezas: sigue siendo el mismo paño
          const mat = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material; if (!MURO.test(mat.name)) return false;
          return nn.copy(h.face.normal).applyMatrix3(m3.getNormalMatrix(h.object.matrixWorld)).normalize().dot(cara.n) > 0.98;
        });
        if (!ok) return false;
      }
      return true;
    };
    const puntos = []; let juntas = 0;
    // Cada arista se mide por tramos de TRAMO metros: se dibuja solo donde no es junta (una arista larga puede ser
    // junta en un trecho y borde de un hueco en otro).
    const TRAMO = 0.25, u = new THREE.Vector3(), w = new THREE.Vector3();
    for (const e of lados.values()) {
      if (e.caras.length === 2 && e.caras[0].n.dot(e.caras[1].n) > coseno) continue;   // paño liso o curva suave
      const n = Math.max(1, Math.ceil(e.a.distanceTo(e.b) / TRAMO)); let desde = -1;
      for (let i = 0; i <= n; i++) {
        const forma = i < n && !e.caras.some(cara => sigue(e, cara, (i + 0.5) / n));
        if (forma && desde < 0) desde = i;
        if (!forma && desde >= 0) { u.lerpVectors(e.a, e.b, desde / n); w.lerpVectors(e.a, e.b, i / n); puntos.push(u.x, u.y, u.z, w.x, w.y, w.z); desde = -1; }
        if (!forma && i < n) juntas++;
      }
    }

    for (const [m, lado] of DS) m.side = lado;
    const lienzo = new THREE.Vector2(1, 1);
    const linea = new THREE.ShaderMaterial({ name: 'muros_linea', side: THREE.DoubleSide, toneMapped: false, vertexShader: VERTICES,
      uniforms: { lienzo: { value: lienzo }, grosor: { value: GROSOR }, tinta: { value: new THREE.Color(TINTA) } },
      fragmentShader: 'uniform vec3 tinta; void main() { gl_FragColor = vec4( tinta, 1.0 ); }' });
    const l = new THREE.Mesh(cintas(THREE, puntos), linea); l.name = 'muros_linea'; l.renderOrder = 1; l.raycast = () => {}; l.castShadow = l.receiveShadow = false; l.userData.murosLinea = true;
    l.onBeforeRender = r => { r.getDrawingBufferSize(lienzo); linea.uniforms.grosor.value = GROSOR * r.getPixelRatio(); tope.value = TOPE / Math.max(r.toneMappingExposure, 0.05); };
    scene.add(l);
    for (const o of piezas) o.userData.murosLinea = true;
    scene.userData.murosLinea = { piezas: piezas.length, materiales: blancos.size, segmentos: puntos.length / 6, juntas };
  })();
}
