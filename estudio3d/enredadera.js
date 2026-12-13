// Enredadera del muro del estudio al patio (Sergio, 13/12/2026: «si no puedes mejorar la definición y realismo de la
// enredadera quítala»). El modelo trae cada hoja como un pentágono plano con una textura de 256 px: de cerca se lee
// como papel doblado. Aquí esos pentágonos solo dicen dónde hay hoja y de qué tamaño; lo que se pinta son hojas de
// hiedra de verdad:
// - Silueta recortada: cuatro formas (cinco lóbulos, tres, casi entera, estrecha) con su pecíolo, pintadas en el
//   navegador a 512 px por hoja (no pesan en la descarga), con nervios claros, moteado y borde más oscuro.
// - Relieve: los nervios hundidos y la lámina ondulada, en un mapa de normales; con poca rugosidad, la hoja coge el
//   brillo de cera del cielo, que es lo que más dice «hiedra» en un muro a la sombra.
// - Cada hoja está curvada, cuelga con la punta hacia abajo y se despega del muro con su propio ángulo.
// - Espesor: por cada hoja del modelo van otras más pequeñas alrededor; las de debajo, más oscuras (las tapa la de
//   encima), las de fuera, más claras, y alguna amarillea.
// - Se mueven unos milímetros con la brisa, cada una a su compás. Con «reducir movimiento», nada.
// Va en cuatro dibujos (uno por forma de hoja), con instancias.
const PIEZAS = /^enredadera_web_muro_norte_estudio_/;
const SIN_HOJAS = /^enredadera_fachada_norte$/;   // lo que queda de la de la fachada norte: 244 triángulos sueltos de un solo verde, sin hojas que rehacer. Fuera.
const FUERA = [0, 0, -1];                      // hacia el patio (three.js)
const POR_HOJA = { fino: 1.5, tactil: 0.6 };   // hojas añadidas por cada hoja del modelo
const TAM = 1024, CELDA = TAM / 2;             // textura: 2 × 2 hojas
const MX = 0.9, MY0 = 0.03, MY = 0.94;         // la hoja dentro de su casilla
const BRISA = 0.07;                            // vaivén de la punta, en largos de hoja

// Media silueta derecha, del seno del pecíolo a la punta, en largos de hoja (x a la derecha, y hacia la punta), y
// adónde va cada nervio principal.
const FORMAS = [
  { borde: [[0, .13], [.10, .05], [.27, .02], [.33, .14], [.27, .27], [.49, .40], [.47, .44], [.30, .52], [.22, .60], [.12, .80], [.02, .99]], nervios: [[0, .96], [.44, .40], [.26, .06]] },
  { borde: [[0, .12], [.14, .04], [.34, .10], [.48, .30], [.46, .34], [.36, .42], [.24, .52], [.14, .76], [.02, .99]], nervios: [[0, .96], [.43, .31], [.24, .09]] },
  { borde: [[0, .12], [.16, .03], [.36, .10], [.44, .30], [.38, .50], [.24, .72], [.02, .99]], nervios: [[0, .96], [.38, .38], [.27, .10]] },
  { borde: [[0, .14], [.08, .06], [.22, .00], [.30, .10], [.22, .24], [.44, .30], [.46, .36], [.28, .46], [.16, .56], [.10, .78], [.02, .99]], nervios: [[0, .96], [.41, .33], [.22, .04]] },
];
const azar = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ── Textura ─────────────────────────────────────────────────────────────────────────────────────────────────────
function pintar(THREE, renderer) {
  const lienzo = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c.getContext('2d', { willReadFrequently: true }); };
  const color = lienzo(TAM), mascara = lienzo(TAM), alto = lienzo(TAM / 2), r = azar(11);
  const cada = (ctx, C, k, f) => { ctx.save(); ctx.translate((k % 2) * C, (k >> 1) * C); ctx.beginPath(); ctx.rect(0, 0, C, C); ctx.clip(); f(x => (0.5 + x * MX) * C, y => (1 - MY0 - y * MY) * C, C); ctx.restore(); };
  const contorno = (ctx, forma, X, Y) => {
    const p = [...forma.borde, ...forma.borde.slice(1).reverse().map(([x, y]) => [-x, y])], n = p.length, m = i => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
    ctx.beginPath(); ctx.moveTo(X(m(0)[0]), Y(m(0)[1]));
    for (let i = 1; i <= n; i++) { const q = p[i % n], s = m(i); ctx.quadraticCurveTo(X(q[0]), Y(q[1]), X(s[0]), Y(s[1])); }
    ctx.closePath();
  };
  // Un nervio: curva suave del pecíolo a su lóbulo, en tramos que se afinan.
  const nervio = (ctx, X, Y, a, b, comba, w0, w1, tramos = 14) => {
    const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * comba, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * comba, en = t => [(1 - t) * (1 - t) * a[0] + 2 * t * (1 - t) * mx + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * t * (1 - t) * my + t * t * b[1]];
    ctx.lineCap = 'round';
    for (let i = 0; i < tramos; i++) { const p = en(i / tramos), q = en((i + 1) / tramos); ctx.lineWidth = w0 + (w1 - w0) * (i / tramos); ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[1])); ctx.lineTo(X(q[0]), Y(q[1])); ctx.stroke(); }
    return en;
  };
  const nervios = (ctx, forma, X, Y, C, trazo) => {
    const o = forma.borde[0];
    for (const [tx, ty] of forma.nervios) for (const lado of tx ? [1, -1] : [1]) {
      const b = [tx * lado, ty], en = trazo.principal(() => nervio(ctx, X, Y, o, b, tx ? -0.06 * lado : 0, trazo.w0 * C, trazo.w1 * C));
      const L = Math.hypot(b[0] - o[0], b[1] - o[1]), ux = (b[0] - o[0]) / L, uy = (b[1] - o[1]) / L;
      [.2, .34, .48, .62, .76, .88].forEach((t, i) => {
        for (const s of tx ? [i % 2 ? 1 : -1] : [1, -1]) {
          const p = en(t), g = s * (0.85 + 0.2 * r()), l = L * (tx ? 0.34 : 0.3) * (1 - t * 0.75) * (0.8 + 0.4 * r());
          const d = [ux * Math.cos(g) - uy * Math.sin(g), ux * Math.sin(g) + uy * Math.cos(g)];
          trazo.secundario(() => nervio(ctx, X, Y, p, [p[0] + d[0] * l, p[1] + d[1] * l], 0.12 * s, trazo.w1 * C * 0.9, trazo.w1 * C * 0.35, 6));
        }
      });
    }
  };
  FORMAS.forEach((forma, k) => {
    // Color: verde hondo, algo más claro hacia el centro; moteado; borde oscuro; nervios claros.
    cada(color, CELDA, k, (X, Y, C) => {
      const [h, s, l] = [[104, 34, 22], [98, 36, 24], [110, 32, 20], [94, 38, 25]][k];
      color.fillStyle = `hsl(${h} ${s}% ${l}%)`; color.fillRect(0, 0, C, C);
      const g = color.createRadialGradient(X(0), Y(.42), C * .04, X(0), Y(.46), C * .62);
      g.addColorStop(0, `hsl(${h - 6} ${s + 6}% ${l + 7}%)`); g.addColorStop(1, `hsl(${h + 8} ${s}% ${l - 5}%)`); color.fillStyle = g; color.fillRect(0, 0, C, C);
      for (let i = 0; i < 420; i++) {
        color.globalAlpha = 0.035 + 0.05 * r(); color.fillStyle = r() < 0.5 ? `hsl(${h + 14} ${s}% ${l - 9}%)` : `hsl(${h - 14} ${s + 8}% ${l + 11}%)`;
        color.beginPath(); color.ellipse(r() * C, r() * C, C * (0.008 + 0.035 * r()), C * (0.006 + 0.02 * r()), r() * 3.14, 0, 6.3); color.fill();
      }
      contorno(color, forma, X, Y); color.strokeStyle = `hsl(${h + 10} ${s + 4}% ${l - 12}%)`;
      for (const w of [.12, .08, .05, .025]) { color.globalAlpha = 0.11; color.lineWidth = w * C; color.stroke(); }
      nervios(color, forma, X, Y, C, { w0: .034, w1: .012, principal: f => { color.globalAlpha = 0.13; color.strokeStyle = `hsl(${h - 22} ${s + 10}% ${l + 22}%)`; return f(); }, secundario: () => {} });
      nervios(color, forma, X, Y, C, { w0: .011, w1: .004,
        principal: f => { color.globalAlpha = 0.85; color.strokeStyle = `hsl(${h - 28} 36% ${l + 33}%)`; return f(); },
        secundario: f => { color.globalAlpha = 0.42; color.strokeStyle = `hsl(${h - 24} 32% ${l + 25}%)`; f(); } });
      color.globalAlpha = 1; color.strokeStyle = `hsl(${h - 24} 34% ${l + 20}%)`; color.lineWidth = .03 * C; color.lineCap = 'butt';
      color.beginPath(); color.moveTo(X(0), Y(forma.borde[0][1] + .03)); color.lineTo(X(0), Y(-.05)); color.stroke();
    });
    // Recorte: la lámina y su pecíolo.
    cada(mascara, CELDA, k, (X, Y, C) => {
      mascara.fillStyle = '#fff'; contorno(mascara, forma, X, Y); mascara.fill();
      mascara.strokeStyle = '#fff'; mascara.lineWidth = .026 * C; mascara.beginPath(); mascara.moveTo(X(0), Y(forma.borde[0][1] + .03)); mascara.lineTo(X(0), Y(-.05)); mascara.stroke();
    });
    // Altura: lámina ondulada, nervios hundidos, borde que cae.
    cada(alto, CELDA / 2, k, (X, Y, C) => {
      alto.fillStyle = 'rgb(150,150,150)'; alto.fillRect(0, 0, C, C);
      for (let i = 0; i < 26; i++) {
        const x = r() * C, y = r() * C, R = C * (0.07 + 0.12 * r()), g = alto.createRadialGradient(x, y, 0, x, y, R), v = r() < 0.5 ? 205 : 95;
        g.addColorStop(0, `rgba(${v},${v},${v},0.32)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); alto.fillStyle = g; alto.fillRect(x - R, y - R, 2 * R, 2 * R);
      }
      contorno(alto, forma, X, Y); alto.strokeStyle = 'rgb(60,60,60)'; for (const w of [.16, .10, .05]) { alto.globalAlpha = 0.16; alto.lineWidth = w * C; alto.stroke(); }
      nervios(alto, forma, X, Y, C, { w0: .06, w1: .03, principal: f => { alto.globalAlpha = 0.22; alto.strokeStyle = 'rgb(70,70,70)'; return f(); }, secundario: f => { alto.globalAlpha = 0.12; f(); } });
      nervios(alto, forma, X, Y, C, { w0: .02, w1: .008, principal: f => { alto.globalAlpha = 0.7; alto.strokeStyle = 'rgb(40,40,40)'; return f(); }, secundario: f => { alto.globalAlpha = 0.4; f(); } });
      alto.globalAlpha = 1;
    });
  });
  // Color y recorte, en una sola imagen: fuera de la hoja queda su verde (sin halo oscuro al alejarse).
  const c = color.getImageData(0, 0, TAM, TAM).data, m = mascara.getImageData(0, 0, TAM, TAM).data;
  for (let i = 3; i < c.length; i += 4) c[i] = m[i];
  const filtro = (t, espacio) => { t.colorSpace = espacio; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  const mapa = filtro(new THREE.DataTexture(new Uint8Array(c.buffer), TAM, TAM, THREE.RGBAFormat), THREE.SRGBColorSpace);
  // Normales, de la altura suavizada.
  const N = TAM / 2, a = alto.getImageData(0, 0, N, N).data; let h = new Float32Array(N * N), h2 = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) h[i] = a[i * 4] / 255;
  for (let pasada = 0; pasada < 2; pasada++) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h2[y * N + x] = (h[y * N + Math.max(0, x - 1)] + h[y * N + x] * 2 + h[y * N + Math.min(N - 1, x + 1)]) / 4;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = (h2[Math.max(0, y - 1) * N + x] + h2[y * N + x] * 2 + h2[Math.min(N - 1, y + 1) * N + x]) / 4;
  }
  const n = new Uint8Array(N * N * 4), F = 5.5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + Math.min(N - 1, x + 1)] - h[y * N + Math.max(0, x - 1)]) * F, dy = (h[Math.min(N - 1, y + 1) * N + x] - h[Math.max(0, y - 1) * N + x]) * F, l = 1 / Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    n[i] = (0.5 - 0.5 * dx * l) * 255; n[i + 1] = (0.5 - 0.5 * dy * l) * 255; n[i + 2] = (0.5 + 0.5 * l) * 255; n[i + 3] = 255;
  }
  return { mapa, normales: filtro(new THREE.DataTexture(n, N, N, THREE.RGBAFormat), THREE.NoColorSpace) };
}

// ── Hoja: una lámina de 3 × 3 puntos, curvada; el origen es el arranque del pecíolo ──────────────────────────────
function hoja(THREE, k) {
  const xs = [-.5, 0, .5], ys = [0, .45, 1], p = [], uv = [], idx = [];
  for (const y of ys) for (const x of xs) {
    p.push(x, y, -0.11 * (2 * x) ** 2 - 0.17 * y * y + 0.05 * y);
    uv.push(((k % 2) + 0.5 + x * MX) / 2, ((k >> 1) + 1 - MY0 - y * MY) / 2);
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ── Dónde hay hoja: cada pentágono del modelo (cinco vértices unidos), con su punta, su tamaño y su cara ─────────
function leer(THREE, piezas) {
  const hojas = [], v = i => new THREE.Vector3(), fuera = new THREE.Vector3(...FUERA);
  for (const o of piezas) {
    o.updateMatrixWorld(true);
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index; if (!P || !U || !I) continue;
    const de = new Int32Array(P.count).map((_, i) => i), raiz = i => { while (de[i] !== i) { de[i] = de[de[i]]; i = de[i]; } return i; };
    for (let i = 0; i < I.count; i += 3) { const a = raiz(I.getX(i)); de[raiz(I.getX(i + 1))] = a; de[raiz(I.getX(i + 2))] = a; }
    const grupos = new Map(); for (let i = 0; i < P.count; i++) { const q = raiz(i); (grupos.get(q) ?? grupos.set(q, []).get(q)).push(i); }
    for (const l of grupos.values()) {
      if (l.length !== 5) continue;
      const us = l.map(i => U.getX(i)), medio = (Math.min(...us) + Math.max(...us)) / 2, punta = l.reduce((a, i) => Math.abs(U.getX(i) - medio) < Math.abs(U.getX(a) - medio) ? i : a);
      const resto = l.filter(i => i !== punta).sort((a, b) => Math.abs(U.getY(b) - U.getY(punta)) - Math.abs(U.getY(a) - U.getY(punta)));
      const pt = i => v().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld), base = pt(resto[0]).add(pt(resto[1])).multiplyScalar(.5);
      const a = pt(punta).sub(base), largo = a.length(); if (largo < 1e-3) continue; a.divideScalar(largo);
      const t = pt(resto[2]).sub(pt(resto[3])).normalize(), n = new THREE.Vector3().crossVectors(t, a).normalize(); if (n.dot(fuera) < 0) n.negate();
      hojas.push({ c: base.addScaledVector(a, largo / 2), a, n, largo });
    }
  }
  return hojas;
}

// ── Tallos ──────────────────────────────────────────────────────────────────────────────────────────────────────
function tallar(THREE, modelo, r) {
  const G = 0.12, ALCANCE = 0.3, rejilla = new Map(), clave = (i, j) => i * 100003 + j, n = modelo.length;
  modelo.forEach((h, k) => { h.gi = Math.floor(h.pie.x / G); h.gj = Math.floor(h.pie.y / G); const q = clave(h.gi, h.gj); (rejilla.get(q) ?? rejilla.set(q, []).get(q)).push(k); });
  const madre = new Int32Array(n).fill(-1), R = Math.ceil(ALCANCE / G);
  modelo.forEach((h, k) => {
    let mejor = ALCANCE * ALCANCE;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= 0; j++) for (const q of rejilla.get(clave(h.gi + i, h.gj + j)) ?? []) {
      const o = modelo[q].pie, dy = h.pie.y - o.y; if (dy < 0.012) continue;
      const dx = o.x - h.pie.x, dz = o.z - h.pie.z, d = dx * dx * 2.2 + dy * dy + dz * dz * 4;   // mejor hacia abajo que de lado
      if (d < mejor) { mejor = d; madre[k] = q; }
    }
  });
  // Lo que cuelga de cada tramo, de arriba abajo.
  const peso = new Float32Array(n).fill(1), orden = [...modelo.keys()].sort((a, b) => modelo[b].pie.y - modelo[a].pie.y);
  for (const k of orden) if (madre[k] >= 0) peso[madre[k]] += peso[k];
  const p = [], c = [], idx = [], a = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Vector3(), eje = new THREE.Vector3(0, 0, 1);
  const grueso = k => Math.min(0.007, 0.0012 + 0.0005 * Math.sqrt(peso[k]));
  modelo.forEach((h, k) => {
    const m = madre[k]; if (m < 0) return;
    const A = h.pie, B = modelo[m].pie; a.subVectors(B, A); const largo = a.length(); if (largo < 1e-3) return; a.divideScalar(largo);
    u.crossVectors(a, eje); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize(); w.crossVectors(a, u);
    // Un tallo largo no va recto: hace una comba.
    const tono = 0.7 + 0.6 * r(), ra = grueso(k), rb = Math.max(ra, grueso(m) * 0.85), puntos = [[A, ra]];
    if (largo > 0.05) puntos.push([new THREE.Vector3().lerpVectors(A, B, 0.35 + 0.3 * r()).addScaledVector(u, (r() - 0.5) * 0.3 * largo).addScaledVector(w, (r() - 0.5) * 0.12 * largo), (ra + rb) / 2]);
    puntos.push([B, rb]);
    const base = p.length / 3;
    for (const [P, rad] of puntos) for (let i = 0; i < 3; i++) {
      const g = i * 2.0944 + 0.5; q.copy(P).addScaledVector(u, Math.cos(g) * rad).addScaledVector(w, Math.sin(g) * rad); p.push(q.x, q.y, q.z);
      c.push(0.075 * tono, 0.052 * tono, 0.036 * tono);
    }
    for (let s = 0; s < puntos.length - 1; s++) for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, b = base + s * 3; idx.push(b + i, b + j, b + 3 + j, b + i, b + 3 + j, b + 3 + i); }
  });
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export default function ({ THREE, scene, house, renderer, probeAmbient, luzAmbiente }) {
  const piezas = [], sueltas = []; house.traverse(o => { if (!o.isMesh) return; const n = o.name || o.userData?.name || ''; if (PIEZAS.test(n)) piezas.push(o); else if (SIN_HOJAS.test(n)) sueltas.push(o); });
  for (const o of sueltas) o.removeFromParent();
  const modelo = leer(THREE, piezas); if (!modelo.length) return;
  const r = azar(7), abajo = new THREE.Vector3(0, -1, 0), V = () => new THREE.Vector3();
  const extra = matchMedia('(pointer:coarse)').matches ? POR_HOJA.tactil : POR_HOJA.fino;
  // Las hojas: la del modelo y, alrededor, otras más pequeñas.
  const hojas = [];
  for (const h of modelo) {
    const t0 = V().crossVectors(h.a, h.n);
    const poner = (c, largo, joven) => {
      // Punta hacia abajo, con su desvío; despegada del muro; algo girada sobre su nervio.
      const caida = V().copy(abajo).addScaledVector(h.n, -abajo.dot(h.n)); if (caida.lengthSq() < .04) caida.copy(h.a);
      const a1 = caida.normalize().multiplyScalar(0.9).addScaledVector(h.a, 0.25 + 0.75 * r()).addScaledVector(t0, (r() - .5) * 1.1).normalize();
      const alza = 0.12 + 0.6 * r() * r(), a = V().copy(a1).multiplyScalar(Math.cos(alza)).addScaledVector(h.n, Math.sin(alza)), n = V().copy(h.n).multiplyScalar(Math.cos(alza)).addScaledVector(a1, -Math.sin(alza));
      const t = V().crossVectors(a, n), giro = (r() - .5) * 0.9; const t2 = V().copy(t).multiplyScalar(Math.cos(giro)).addScaledVector(n, Math.sin(giro)), n2 = V().crossVectors(t2, a);
      hojas.push({ c, a, t: t2, n: n2, largo, joven, comba: 0.25 + 1.3 * r(), forma: Math.floor(r() * 4) });
      return V().copy(c).addScaledVector(a, -largo / 2);
    };
    h.pie = poner(V().copy(h.c).addScaledVector(h.n, 0.012 * r()), h.largo * (0.78 + 0.34 * r()), 0).addScaledVector(h.n, -0.012);
    for (let k = extra + r(); k >= 1; k--) {
      const ang = r() * 6.283, d = 0.025 + 0.07 * r();
      poner(V().copy(h.c).addScaledVector(h.a, Math.cos(ang) * d).addScaledVector(t0, Math.sin(ang) * d).addScaledVector(h.n, -0.012 + 0.04 * r()), h.largo * (0.5 + 0.4 * r()), r());
    }
  }
  // Sombra propia: cuántas hojas tiene encima cada una (más afuera, a menos de 7 cm).
  const fuera = V().fromArray(FUERA), G = 0.07, rejilla = new Map(), clave = (i, j) => i * 100003 + j;
  hojas.forEach((h, k) => { h.d = h.c.dot(fuera); h.i = Math.floor(h.c.x / G); h.j = Math.floor(h.c.y / G); const q = clave(h.i, h.j); (rejilla.get(q) ?? rejilla.set(q, []).get(q)).push(k); });
  for (const h of hojas) {
    let encima = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of rejilla.get(clave(h.i + i, h.j + j)) ?? []) { const o = hojas[k]; if (o.d > h.d + 0.006 && (o.c.x - h.c.x) ** 2 + (o.c.y - h.c.y) ** 2 < G * G) encima++; }
    h.sombra = 1 - Math.min(0.62, 0.085 * encima);
  }
  // Material: recortado por la silueta (con suavizado de cobertura), satinado, a dos caras.
  const { mapa, normales } = pintar(THREE, renderer), tiempo = { value: 0 }, quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const material = new THREE.MeshStandardMaterial({ name: 'hoja_hiedra_recortada', map: mapa, normalMap: normales, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.5, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, envMapIntensity: 0.85 });
  if (!quieto) {
    material.onBeforeCompile = shader => {
      shader.uniforms.tiempoHiedra = tiempo;
      shader.vertexShader = 'uniform float tiempoHiedra;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 sitio = instanceMatrix[3].xyz; float fase = sitio.x * 7.3 + sitio.y * 5.1 + sitio.z * 3.7, racha = 0.35 + 0.65 * ( 0.5 + 0.5 * sin( tiempoHiedra * 0.4 + sitio.x * 0.23 ) );
        transformed.z += ( sin( tiempoHiedra * 1.9 + fase ) + 0.5 * sin( tiempoHiedra * 3.1 + fase * 1.7 ) ) * position.y * position.y * ${BRISA.toFixed(3)} * racha; }
      #endif`);
    };
    material.customProgramCacheKey = () => 'hiedra-brisa';
  }
  const medio = hojas.reduce((s, h) => s.add(h.c), V()).multiplyScalar(1 / hojas.length);
  probeAmbient?.(material, luzAmbiente?.(medio.x, -medio.z, medio.y) ?? 0.55);
  // Un dibujo por forma de hoja.
  const M = new THREE.Matrix4(), tinte = new THREE.Color(), mallas = [];
  for (let k = 0; k < 4; k++) {
    const mias = hojas.filter(h => h.forma === k), malla = new THREE.InstancedMesh(hoja(THREE, k), material, mias.length);
    mias.forEach((h, i) => {
      const L = h.largo, x = h.t, y = h.a, z = h.n, o = V().copy(h.c).addScaledVector(h.a, -L / 2);
      M.set(x.x * L, y.x * L, z.x * L * h.comba, o.x, x.y * L, y.y * L, z.y * L * h.comba, o.y, x.z * L, y.z * L, z.z * L * h.comba, o.z, 0, 0, 0, 1); malla.setMatrixAt(i, M);
      const s = h.sombra * (0.74 + 0.3 * r()), q = r();
      if (q < 0.012) tinte.setRGB(1.4 * s, 1.28 * s, 0.62 * s); else if (q < 0.018) tinte.setRGB(1.3 * s, 0.9 * s, 0.6 * s);
      else tinte.setRGB(s * (1 + 0.3 * h.joven), s * (1 + 0.42 * h.joven), s * (1 - 0.12 * h.joven));
      malla.setColorAt(i, tinte);
    });
    malla.name = 'hiedra_web_' + (k + 1); malla.castShadow = malla.receiveShadow = true; malla.instanceMatrix.needsUpdate = true; malla.instanceColor.needsUpdate = true;
    malla.computeBoundingBox(); malla.computeBoundingSphere(); scene.add(malla); mallas.push(malla);
  }
  if (!quieto) mallas[0].onBeforeRender = () => { tiempo.value = performance.now() / 1000; };
  // Tallos: cada hoja del modelo se une a la más cercana de las que tiene por debajo, y así hasta el suelo; el tallo
  // engorda con lo que cuelga de él. Entre las hojas apenas se ven; donde la mata clarea, las sostienen.
  const tallos = tallar(THREE, modelo, r);
  if (tallos) {
    const leno = new THREE.MeshStandardMaterial({ name: 'tallo_hiedra', vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    probeAmbient?.(leno, material.userData.probeAmbient?.value ?? 0.55);
    const malla = new THREE.Mesh(tallos, leno); malla.name = 'hiedra_web_tallos'; malla.castShadow = malla.receiveShadow = true; scene.add(malla); mallas.push(malla);
  }
  // Los pentágonos ya han dicho lo suyo: no se pintan.
  for (const o of piezas) o.removeFromParent();
  scene.userData.enredadera = { hojasDelModelo: modelo.length, hojas: hojas.length, triangulos: hojas.length * 8 + (tallos ? tallos.index.count / 3 : 0), mallas, material };
}
