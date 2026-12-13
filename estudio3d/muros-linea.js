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
// + la tierra de la jardinera de la cubierta (Sergio, 13/12/2026: «la jardinera del techo sigue teniendo color marrón en lugar de blanco limpio»).
const SUELO = /^(grava_patio|hormigon_pulido_suelo|MAT_pavimento_hormigon|MAT_terreno_real_cercano)/i;
// «techo y suelo también blancos con línea blueprint»: MURO reúne todo lo que va en blanco y con línea.
const MURO = /^(hormigon_impreso|grava_patio|hormigon_pulido_suelo|MAT_pavimento_hormigon|MAT_hormigon_techo|MAT_dm_crudo|blanco_linea_)/i,   // + puerta del estudio de Noelia y cortina
      ANGULO = 25, TINTA = 0x111111, SOMBRA = 0.45, PROPIA = 0.42, TOPE = 1.25, GROSOR = 1.6;

const REGLAS = 1;   // se sube al cambiar las reglas de las líneas: invalida assets/lineas.json
const VERTICES = `
  uniform vec2 lienzo; uniform float grosor;
  attribute vec3 otro; attribute float lado;
  void main() {
    vec4 a = modelViewMatrix * vec4( position, 1.0 ), b = modelViewMatrix * vec4( otro, 1.0 );
    a.xyz -= normalize( a.xyz ) * 0.004; b.xyz -= normalize( b.xyz ) * 0.004;   // 4 mm hacia la cámara, a cualquier distancia: la línea no pelea con su muro y lo que queda 1 cm detrás de otra pieza no se transparenta de lejos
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

export default function ({ THREE, scene, meta }) {
  const listo = () => document.getElementById('loadStatus')?.textContent.startsWith('Todo listo');
  (async () => {
    while (!listo()) await new Promise(r => setTimeout(r, 400));
    const t0 = performance.now();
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

    // Las líneas viajan ya calculadas (Sergio, 13/12/2026: «tarda en cargar, el loading se queda parado al final»): el
    // cálculo son decenas de miles de rayos y paraba la página unos 20 s al acabar la carga. assets/lineas.json guarda
    // el resultado con la firma del modelo; si la firma no casa (modelo o reglas nuevas) se calcula aquí, a trozos, y hay
    // que volver a guardarlo: copy(await __almadrava._scene().userData.murosLinea.cocer()) → estudio3d/assets/lineas.json.
    const firma = [REGLAS, piezas.length, piezas.reduce((s, o) => s + o.geometry.getAttribute('position').count + (o.geometry.index?.count ?? 0), 0),
      ...Object.values(scene.userData.pantallas ?? {}).map(P => P.malla ? P.malla.getWorldPosition(new THREE.Vector3()).toArray().map(v => Math.round(v * 100)).join('_') : '')].join('|');
    let cocidas = null;
    try { const r = await fetch(new URL('./assets/lineas.json', import.meta.url).href + (meta?.version ? '?v=' + meta.version : '')); if (r.ok) { const j = await r.json(); if (j.firma === firma) cocidas = j; } } catch { /* sin archivo: se calcula */ }
    const calcular = async () => {
    // Aristas, en coordenadas del mundo: cada triángulo de muro apunta sus tres lados con su normal y su tercer vértice.
    const P = v => Math.round(v * 2000), lados = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    const clave = v => P(v.x) + ',' + P(v.y) + ',' + P(v.z);
    for (const o of piezas) {
      o.updateMatrixWorld(true);
      const g = o.geometry, pos = g.getAttribute('position'), idx = g.index, mats = [].concat(o.material);
      const tramos = Array.isArray(o.material) && g.groups.length ? g.groups.filter(gr => MURO.test(mats[gr.materialIndex].name)) : [{ start: 0, count: idx ? idx.count : pos.count }];
      for (const gr of tramos) { const mat = (gr.materialIndex === undefined ? mats[0] : mats[gr.materialIndex]).name; for (let i = gr.start; i < gr.start + gr.count; i += 3) {
        const v = [a, b, c].map((w, k) => w.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        const n = ab.subVectors(b, a).cross(ac.subVectors(c, a)); if (n.lengthSq() < 1e-12) continue; n.normalize();
        for (let k = 0; k < 3; k++) {
          const u = v[k], w = v[(k + 1) % 3], t = v[(k + 2) % 3], ku = clave(u), kw = clave(w); if (ku === kw) continue;
          const kk = ku < kw ? ku + '|' + kw : kw + '|' + ku; let e = lados.get(kk);
          if (!e) lados.set(kk, e = { a: u.clone(), b: w.clone(), caras: [] });
          e.caras.push({ n: n.clone(), t: t.clone(), mat });
        }
      } }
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
          const mat = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material; if (mat.name !== cara.mat) return false;   // el paño solo sigue si es del mismo material: de techo a dintel o de grava a solera hay línea
          if (!MURO.test(mat.name)) return false;
          return nn.copy(h.face.normal).applyMatrix3(m3.getNormalMatrix(h.object.matrixWorld)).normalize().dot(cara.n) > 0.98;
        });
        if (!ok) return false;
      }
      return true;
    };
    const TRAMO = 0.25, u = new THREE.Vector3(), w = new THREE.Vector3();
    // Coronación contra el cielo (Sergio, 13/12/2026: «en el patio exterior no necesitamos líneas en el skyline porque
    // la forma de los muros ya viene definida por el cielo»): arista horizontal de la que ninguna cara sube, sin nada
    // encima de ella ni encima del aire que tiene delante. El alféizar de un hueco tiene el dintel encima y se queda.
    const tapan = []; scene.traverse(o => { if (o.isMesh && o.visible && !o.userData.murosLinea && !/^(tmp|planta_|hiedra|enredadera|Cielo|Panorama|sombra)/i.test(o.name) && !/sergio/i.test(o.name)) tapan.push(o); });
    // Rendimiento (Sergio, 13/12/2026: «revisa rendimiento, optimiza el código»): este cálculo lanza decenas de miles de
    // rayos y bloqueaba la página unos 20 s al entrar. Ahora cada malla tiene su árbol de búsqueda (los rayos dejan de
    // recorrer todos los triángulos) y el trabajo cede el paso cada 12 ms para no congelar el paseo.
    let arboles = 0; for (const o of new Set([...tapan, ...piezas])) if (!o.isSkinnedMesh && o.geometry?.index !== undefined && !o.geometry.boundsTree && o.geometry.computeBoundsTree) { try { o.geometry.computeBoundsTree({ indirect: true }); arboles++; } catch { /* sin árbol: rayo normal */ } }
    let tic = performance.now(), trabajo = 0; const respiro = async () => { const ahora = performance.now(); if (ahora - tic > 12) { trabajo += ahora - tic; await new Promise(r => setTimeout(r)); tic = performance.now(); } };
    const alto = new THREE.Raycaster(), ARRIBA = new THREE.Vector3(0, 1, 0), frente = new THREE.Vector3(); alto.near = 0; alto.far = 60;
    const libre = q => { alto.set(q, ARRIBA); return !alto.intersectObjects(tapan, false).some(h => { const m = Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex ?? 0] : h.object.material; return m?.visible !== false; }); };
    const corona = e => {
      const cima = Math.max(e.a.y, e.b.y);
      if (Math.abs(e.a.y - e.b.y) > 0.3 * e.a.distanceTo(e.b) || e.caras.some(k => k.t.y > cima + 0.002)) return false;
      frente.set(0, 0, 0); for (const k of e.caras) if (Math.abs(k.n.y) < 0.5) frente.add(k.n);
      frente.y = 0; if (frente.lengthSq() > 1e-6) frente.normalize();
      return true;
    };
    const cielo = (e, f) => {
      medio.lerpVectors(e.a, e.b, f); p.copy(medio); p.y += 0.03; if (!libre(p)) return false;
      if (frente.lengthSq() < 0.5) return true;
      p.copy(medio).addScaledVector(frente, 0.05); p.y -= 0.02; return libre(p);
    };
    // Encuentros entre piezas (Sergio, 13/12/2026: «en el interior sí quiero líneas pero sin embargo hay tramos sin
    // línea»). Un muro baja por debajo del suelo o se mete en el muro vecino: su borde queda enterrado y el encuentro
    // que se ve (pie de muro, rincón) no es arista de ninguna malla. Desde cada borde se recorre su cara hacia dentro:
    // si se sale por la espalda de otra superficie blanca que la cruza, la línea va ahí, y solo si la cara está a la vista.
    const rayoE = new THREE.Raycaster(), dentro = new THREE.Vector3(), o3 = new THREE.Vector3(), q2 = new THREE.Vector3(); let encuentros = 0;
    const visibleDe = h => { const m = Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex ?? 0] : h.object.material; return m?.visible !== false ? m : null; };
    const haciaDentro = (e, cara) => { eje.subVectors(e.b, e.a).normalize(); dentro.crossVectors(eje, cara.n).normalize(); if (dentro.dot(p.subVectors(cara.t, e.a)) < 0) dentro.negate(); return dentro; };
    const encuentro = (e, cara, f) => {
      haciaDentro(e, cara); medio.lerpVectors(e.a, e.b, f); o3.copy(medio).addScaledVector(cara.n, 0.03);
      rayoE.near = 0; rayoE.far = 0.6; rayoE.set(o3, dentro);
      let hallado = null;   // el último cruce válido: el borde puede quedar detrás de varias superficies (losa y suelo, las dos caras de un muro)
      for (const h of rayoE.intersectObjects(piezas, false)) {
        if (!h.face || h.distance < 0.0015) continue;
        const mh = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material; if (!MURO.test(mh.name)) continue;
        if (nn.copy(h.face.normal).applyMatrix3(m3.getNormalMatrix(h.object.matrixWorld)).normalize().dot(dentro) < 0.9) continue;   // se sale por su espalda: el borde estaba enterrado
        q2.copy(medio).addScaledVector(dentro, h.distance + 0.03).addScaledVector(cara.n, 0.03); menosN.copy(cara.n).negate();
        alto.far = 0.06; alto.set(q2, menosN);
        const v = alto.intersectObjects(tapan, false).find(visibleDe); alto.far = 60;
        if (v && Math.abs(v.distance - 0.03) < 0.008 && MURO.test(visibleDe(v).name) && !libre(q2)) hallado = h.distance;   // a cielo abierto no se dibuja: en el patio la luz ya separa muro y suelo
      }
      return hallado;
    };
    const bisectriz = new THREE.Vector3();
    // A cielo abierto, ninguna línea (Sergio, 13/12/2026: «elimina las líneas también en el patio, quedan fatal»): las líneas son del interior.
    const aCielo = (e, f) => { medio.lerpVectors(e.a, e.b, f); return e.caras.some(k => libre(p.copy(medio).addScaledVector(k.n, 0.05))); };
    const puntos = [], puntosEnc = []; let preferidas = 0, juntas = 0, coronacion = 0, alCielo = 0, huecos = 0;
    // Cada arista se mide por tramos de TRAMO metros: se dibuja solo donde no es junta (una arista larga puede ser
    // junta en un trecho y borde de un hueco en otro).
    for (const e of lados.values()) {
      await respiro();
      if (e.caras.length === 2 && e.caras[0].n.dot(e.caras[1].n) > coseno) continue;   // paño liso o curva suave
      if (e.caras.length === 1 && Math.abs(e.caras[0].n.y) > 0.9 && SUELO.test(e.caras[0].mat)) continue;   // el borde suelto de un suelo de una sola cara queda bajo el muro: no es forma
      const n = Math.max(1, Math.ceil(e.a.distanceTo(e.b) / TRAMO)), arriba = corona(e), hondo = e.a.y < 0.0015 && e.b.y < 0.0015, enc = e.caras.map(() => ({ desde: -1, d: 0 })); let desde = -1;
      // Rincón entre dos muros (cóncavo): a cielo abierto tampoco se dibuja (Sergio, 13/12/2026: «sigo viendo líneas en el patio innecesarias»).
      const rincon = e.caras.length === 2 && Math.abs(e.caras[0].n.y) < 0.3 && Math.abs(e.caras[1].n.y) < 0.3 && p.subVectors(e.caras[0].t, e.a).dot(e.caras[1].n) > 0.001;
      if (rincon) bisectriz.addVectors(e.caras[0].n, e.caras[1].n).normalize();
      for (let i = 0; i <= n; i++) {
        let enterrada = false;
        e.caras.forEach((cara, k) => {
          const d = i < n ? encuentro(e, cara, (i + 0.5) / n) : null, st = enc[k]; if (d !== null) enterrada = true;
          if (st.desde >= 0 && (d === null || Math.abs(d - st.d) > 0.003)) {
            haciaDentro(e, cara); u.lerpVectors(e.a, e.b, st.desde / n).addScaledVector(dentro, st.d + 0.004).addScaledVector(cara.n, 0.004); w.lerpVectors(e.a, e.b, i / n).addScaledVector(dentro, st.d + 0.004).addScaledVector(cara.n, 0.004);   // 4 mm fuera del rincón: enterrada a ras, la línea asomaba a trozos al moverse
            puntosEnc.push(u.x, u.y, u.z, w.x, w.y, w.z); encuentros++; st.desde = -1;
          }
          if (d !== null && st.desde < 0) { st.desde = i; st.d = d; }
        });
        let forma = i < n && !enterrada && !hondo && !(rincon && (medio.lerpVectors(e.a, e.b, (i + 0.5) / n), libre(p.copy(medio).addScaledVector(bisectriz, 0.07)))) && !e.caras.some(cara => sigue(e, cara, (i + 0.5) / n));   // bajo el suelo no hay forma que se vea
        if (forma && arriba && (corona(e), cielo(e, (i + 0.5) / n))) { forma = false; coronacion++; }
        if (forma && aCielo(e, (i + 0.5) / n)) { forma = false; coronacion++; }
        if (forma && desde < 0) desde = i;
        if (!forma && desde >= 0) { u.lerpVectors(e.a, e.b, desde / n); w.lerpVectors(e.a, e.b, i / n); puntos.push(u.x, u.y, u.z, w.x, w.y, w.z); desde = -1; }
        if (!forma && i < n) juntas++;
      }
    }

    // Marco de las pantallas (Sergio, 13/12/2026: «eso es una ventana 3d pero arriba le falta la línea»). Donde el
    // hueco llega al techo, el techo sigue liso por encima y no hay arista que dibujar: si al contorno de la cara
    // encendida de una pantalla le falta algún lado en las líneas del muro, se dibuja el contorno de la pantalla.
    let marcos = 0;
    // Pasada de cielo, antes de los marcos de pantalla (Sergio, 13/12/2026: «sigo viendo líneas en el patio y muros del techo»): de todo lo dibujado solo queda lo
    // que está bajo techo. Se trocea cada línea y se quita el trozo que, 3 cm por encima, tiene cielo sobre él o a 6 cm
    // a cualquiera de sus cuatro lados. Así no depende de qué cara lo generó (pie de muro, canto de losa, cubierta).
    {
      const A = new THREE.Vector3(), B = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(), LADOS = [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]];
      // por encima del techo (2,50 m) todo es cubierta; se mira a dos alturas y a 6 y 20 cm
      // «quita también el resto de 20 cm de fuera de la casa»: estar bajo techo es tener algo a más de 1,90 m; una solera
      // o un escalón encima no es techo.
      const sinTecho = v => { alto.set(q.set(v.x, v.y + 0.03, v.z), ARRIBA); let tope = -Infinity; for (const h of alto.intersectObjects(tapan, false)) { const m = Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex ?? 0] : h.object.material; if (m?.visible !== false) tope = Math.max(tope, h.point.y); } return tope < 1.9; };
      const aire = v => v.y > 2.52 || v.y < -0.02 || sinTecho(v) || LADOS.some(([x, z]) => libre(q.set(v.x + x, v.y + 0.03, v.z + z)) || libre(q.set(v.x + x, v.y + 0.25, v.z + z)));
      for (const lista of [puntosEnc, puntos]) { const todos = lista.splice(0), puntos = lista;
      for (let i = 0; i < todos.length; i += 6) {
        await respiro();
        A.set(todos[i], todos[i + 1], todos[i + 2]); B.set(todos[i + 3], todos[i + 4], todos[i + 5]);
        const n = Math.max(1, Math.ceil(A.distanceTo(B) / 0.2)); let desde = -1;
        for (let k = 0; k <= n; k++) {
          const queda = k < n && !aire(c.lerpVectors(A, B, (k + 0.5) / n));
          if (queda && desde < 0) desde = k;
          if (!queda && desde >= 0) { u.lerpVectors(A, B, desde / n); w.lerpVectors(A, B, k / n); puntos.push(u.x, u.y, u.z, w.x, w.y, w.z); desde = -1; }
          if (!queda && k < n) alCielo++;
        }
      } }
      preferidas = puntosEnc.length / 6; puntos.unshift(...puntosEnc);   // las de encuentro, delante: están calculadas donde se ven
    }
    {
      const d = new THREE.Vector3(), q = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Vector3(), base = puntos.length;
      const cubierto = (A, B, fuera, hondo) => {
        const largo = A.distanceTo(B); d.subVectors(B, A).normalize(); let suma = 0;
        for (let i = 0; i < base; i += 6) {
          S.set(puntos[i], puntos[i + 1], puntos[i + 2]); E.set(puntos[i + 3], puntos[i + 4], puntos[i + 5]);
          if (Math.abs(q.subVectors(E, S).normalize().dot(d)) < 0.99) continue;
          q.subVectors(S, A); const prof = q.dot(fuera), t0 = q.dot(d); if (prof < -0.005 || prof > hondo) continue;
          if (q.addScaledVector(d, -t0).addScaledVector(fuera, -prof).length() > 0.06) continue;
          const t1 = E.sub(A).dot(d); suma += Math.max(0, Math.min(largo, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)));
        }
        return suma > 0.6 * largo;
      };
      for (const P of Object.values(scene.userData.pantallas ?? {})) {
        const m = P.malla; if (!m?.geometry || !Array.isArray(m.material)) continue;
        m.updateMatrixWorld(true); if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const bb = m.geometry.boundingBox;
        for (const [cara, z, sentido] of [[4, bb.max.z, 1], [5, bb.min.z, -1]]) {
          if (/_trasera$/.test(m.material[cara]?.name ?? '_trasera')) continue;
          const esq = [[bb.min.x, bb.min.y], [bb.max.x, bb.min.y], [bb.max.x, bb.max.y], [bb.min.x, bb.max.y]].map(([x, y]) => new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld));
          const fuera = new THREE.Vector3(0, 0, sentido).transformDirection(m.matrixWorld), lados4 = esq.map((A, k) => [A, esq[(k + 1) % 4]]);
          if (libre(esq[0].clone().add(esq[2]).multiplyScalar(0.5).addScaledVector(fuera, 0.1))) continue;   // cara al patio: sin línea
          // El hueco entero (Sergio, 13/12/2026: «sé coherente, sigue faltando alguna línea en el interior»): donde el hueco
          // llega al techo no hay arista de dintel, y las aristas de fondo caen en el grueso del muro, pegadas al exterior.
          // Se mide el fondo del hueco (de la pantalla a la cara del muro) y se dibujan las cuatro aristas de fondo y
          // los lados de la boca que falten.
          {
            const c0 = esq[0].clone().add(esq[2]).multiplyScalar(0.5); let fondo = 0;
            for (const [A, B] of [lados4[1], lados4[3]]) {   // los dos lados verticales
              const mm = A.clone().add(B).multiplyScalar(0.5); mm.add(q.subVectors(mm, c0).setLength(0.06)).addScaledVector(fuera, 0.8);
              rayoE.far = 0.8; rayoE.set(mm, q.copy(fuera).negate()); const h = rayoE.intersectObjects(piezas, false)[0];
              if (h && 0.8 - h.distance > fondo) fondo = 0.8 - h.distance;
            }
            if (fondo > 0.03 && fondo < 0.6) {
              const boca = esq.map(v => v.clone().addScaledVector(fuera, fondo));
              for (let k = 0; k < 4; k++) {
                puntos.push(esq[k].x, esq[k].y, esq[k].z, boca[k].x, boca[k].y, boca[k].z); huecos++;
                const A = boca[k], B = boca[(k + 1) % 4];
                if (!cubierto(A, B, fuera, 0.03)) { puntos.push(A.x, A.y, A.z, B.x, B.y, B.z); huecos++; }
              }
            }
          }
          if (lados4.every(([A, B]) => cubierto(A, B, fuera, 0.45))) continue;
          const centro = esq[0].clone().add(esq[2]).multiplyScalar(0.5), meter = v => v.clone().add(q.subVectors(centro, v).setLength(0.006)).addScaledVector(fuera, 0.002);   // 4 mm hacia dentro por lado: pegada al muro del hueco no se vería
          for (const [A, B] of lados4) if (!cubierto(A, B, fuera, 0.03)) { const A2 = meter(A), B2 = meter(B); puntos.push(A2.x, A2.y, A2.z, B2.x, B2.y, B2.z); marcos++; }
        }
      }
    }

    for (const [m, lado] of DS) m.side = lado;
    // Una sola línea por sitio (Sergio, 13/12/2026: «las líneas se mueven, como si otras líneas las superpusieran y
    // generaran grosores distintos»): dos líneas paralelas a menos de 1,2 cm que se solapan se funden en una.
    let fundidas = 0;
    {
      const segs = []; for (let i = 0; i < puntos.length; i += 6) { const A = new THREE.Vector3(puntos[i], puntos[i + 1], puntos[i + 2]), B = new THREE.Vector3(puntos[i + 3], puntos[i + 4], puntos[i + 5]); if (A.distanceTo(B) > 1e-4) segs.push({ A, B, L: A.distanceTo(B), c: i / 6 < preferidas ? 0 : 1 }); }
      segs.sort((x, y) => x.c - y.c || y.L - x.L);   // manda la que se ve (encuentro) y, después, la más larga
      const quedan = [], d = new THREE.Vector3(), r = new THREE.Vector3(), lejos = (s, P) => { r.subVectors(P, s.A); const t = r.dot(d); return [t, r.addScaledVector(d, -t).length()]; };
      for (const s of segs) {
        let puesto = false;
        for (const k of quedan) {
          d.subVectors(k.B, k.A).normalize();
          const [t0, l0] = lejos(k, s.A), [t1, l1] = lejos(k, s.B); if (l0 > 0.012 || l1 > 0.012) continue;
          const lo = Math.min(t0, t1), hi = Math.max(t0, t1), L = k.A.distanceTo(k.B); if (hi < -0.01 || lo > L + 0.01) continue;
          const A0 = k.A.clone(); if (hi > L) k.B.copy(A0).addScaledVector(d, hi); if (lo < 0) k.A.copy(A0).addScaledVector(d, lo);
          puesto = true; fundidas++; break;
        }
        if (!puesto) quedan.push(s);
      }
      puntos.length = 0; for (const s of quedan) puntos.push(s.A.x, s.A.y, s.A.z, s.B.x, s.B.y, s.B.z);
    }
      return { puntos: puntos.map(v => Math.round(v * 1000) / 1000), datos: { juntas, coronacion, marcos, encuentros, alCielo, huecos, fundidas, trabajo: Math.round(trabajo + performance.now() - tic), arboles } };
    };
    if (!cocidas) console.info('Líneas: se calculan ahora (lineas.json no casa con el modelo); firma', firma);
    const R = cocidas ?? await calcular(), puntos = R.puntos;
    const lienzo = new THREE.Vector2(1, 1);
    // Las líneas se pintan al final, con lo transparente: así no las aclara el resplandor de las pantallas ni otra veladura.
    const linea = new THREE.ShaderMaterial({ name: 'muros_linea', side: THREE.DoubleSide, toneMapped: false, transparent: true, depthWrite: false, vertexShader: VERTICES,
      uniforms: { lienzo: { value: lienzo }, grosor: { value: GROSOR }, tinta: { value: new THREE.Color(TINTA) } },
      fragmentShader: 'uniform vec3 tinta; void main() { gl_FragColor = vec4( tinta, 1.0 ); }' });
    const l = new THREE.Mesh(cintas(THREE, puntos), linea); l.name = 'muros_linea'; l.renderOrder = 900; l.raycast = () => {}; l.castShadow = l.receiveShadow = false; l.userData.murosLinea = true;
    l.onBeforeRender = r => { r.getDrawingBufferSize(lienzo); linea.uniforms.grosor.value = GROSOR * r.getPixelRatio(); tope.value = TOPE / Math.max(r.toneMappingExposure, 0.05); };
    scene.add(l);
    for (const o of piezas) o.userData.murosLinea = true;
    scene.userData.murosLinea = { piezas: piezas.length, materiales: blancos.size, segmentos: puntos.length / 6, ...R.datos, cocidas: !!cocidas, ms: Math.round(performance.now() - t0), cocer: () => JSON.stringify({ firma, puntos, datos: R.datos }) };
  })();
}
