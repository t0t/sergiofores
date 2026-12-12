"""Qué triángulos del modelo de la web se ven desde algún sitio al que se llega.

Sergio, 12/12/2026: «elimina la geometría que no se ve o no es necesaria para aligerar la web». Con los ventanales
tapiados, el interior del resto de la casa no se ve desde ningún punto: sobran sus suelos, tabiques, puertas y las
caras de dentro de muros y techos. Aquí se mide, no se decide a ojo:
  1. puntos de vista: una rejilla sobre las zonas por las que se anda (las de `confinamiento` de meta_web.py:
     patio, estudio y franja sur de la cubierta), a varias alturas, hasta la del salto;
  2. desde cada punto se lanzan rayos en todas direcciones: el triángulo que para un rayo, se ve;
  3. cada triángulo que no ha parado ninguno se comprueba directamente (rayos a cuatro puntos suyos) contra una
     parte de los puntos de vista: así no se pierden triángulos pequeños entre dos rayos;
  4. por prudencia se quedan también los vecinos de lo que se ve, las piezas pequeñas enteras si se ve algo de ellas
     y todo el suelo pisable. Vidrio, plantas y piezas que se mueven no tapan: se quedan enteras si se ve su caja.
     La hiedra de los muros tampoco tapa, pero se comprueba hoja a hoja: la que cuelga por la otra cara no viaja.
Trabaja sobre el glb ya recortado (herramientas/recortar_zonas.py), con las mallas sin comprimir.
Uso: Blender -b --python herramientas/visibilidad.py -- entrada.glb visibles.json
"""
import sys, json, struct, base64, math, time, hashlib, re
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ENT, SAL = sys.argv[sys.argv.index('--') + 1:][:2]
# Por dónde se anda (Blender, metros): lo mismo que `confinamiento` en herramientas/meta_web.py.
SUELO = [dict(rect=(-3.6, -4.7, 8.3, 4.6), diagonal=(3.55, -0.27), z=(0.9, 1.3, 1.7, 2.3, 3.0, 3.8, 4.7, 5.6), paso=0.5),
         dict(rect=(-2.45, -8.9, 5.9, -4.4), z=(0.9, 1.3, 1.7, 2.2), paso=0.4)]
CUBIERTA = [dict(rect=(-7.5, -8.5, 6.1, -4.34)), dict(rect=(6.1, -8.0, 11.55, -4.34))]
Z_CUBIERTA, ALTOS_CUBIERTA, PASO_CUBIERTA = 2.92, (1.0, 1.7, 2.6, 3.6, 4.6, 5.6), 0.6
DIRECCIONES = 9000            # rayos por punto de vista
RAYOS_DIRECTOS = 1.4e8        # tope de rayos de la comprobación directa
PIEZA_PEQUENA = 300           # triángulos: por debajo, la pieza va entera si se ve algo
NO_TAPA = re.compile(r'hoja_ventanal_estudio_oeste|corredera|silla_huevo|cadena_silla|argolla_silla|cortina|tira_lino', re.I)
HIEDRA = re.compile(r'enredadera', re.I)   # la hiedra de un muro no tapa, pero no va entera: sus hojas se comprueban una a una (la de la fachada norte casi no se ve)

t0 = time.time()
raw = open(ENT, 'rb').read(); firma = hashlib.sha1(raw).hexdigest()
jl = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + jl]); BIN = memoryview(raw)[20 + jl + 8:]
N, M, A, BV, MAT = J['nodes'], J['meshes'], J['accessors'], J['bufferViews'], J.get('materials', [])
assert not any('EXT_meshopt_compression' in (v.get('extensions') or {}) for v in BV), 'mallas comprimidas: no previsto'
DT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def lee(i):
    a = A[i]; v = BV[a['bufferView']]; dt = np.dtype(DT[a['componentType']]); n = NC[a['type']]
    ini = v.get('byteOffset', 0) + a.get('byteOffset', 0); paso = v.get('byteStride', dt.itemsize * n)
    if paso == dt.itemsize * n: return np.frombuffer(BIN, dt, a['count'] * n, ini).reshape(a['count'], n)
    return np.stack([np.frombuffer(BIN, dt, n, ini + k * paso) for k in range(a['count'])])

padre = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
def local(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    x, y, z, w = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1]); t = n.get('translation', [0, 0, 0])
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4); m[:3, :3] = R * np.array(s); m[:3, 3] = t; return m
_w = {}
def mundo(i):
    if i not in _w: _w[i] = (mundo(padre[i]) @ local(N[i])) if i in padre else local(N[i])
    return _w[i]
def nombres(i):
    r = []
    while True:
        r.append(N[i].get('name', ''))
        if i not in padre: return ' '.join(r)
        i = padre[i]

# --- Triángulos en el mundo (ejes de Blender: x, −z, y) ---------------------------------------------------
P, QUIEN, TAPA, MIRAR, piezas = [], [], [], [], []       # vértices por triángulo; (pieza, primitiva, triángulo); ¿tapa?; ¿se comprueba hoja a hoja?
for i, n in enumerate(N):
    if 'mesh' not in n: continue
    W = mundo(i); nom = nombres(i); ex = n.get('extras') or {}
    planta = bool(ex.get('vegetation') or ex.get('gameVegetation')); suelta = planta or bool(NO_TAPA.search(nom)); hiedra = bool(HIEDRA.search(nom))
    k = len(piezas); piezas.append(dict(nodo=i, malla=n['mesh'], nombre=n.get('name', ''), entera=suelta and not hiedra, tris=0, ini=sum(len(x) for x in P)))
    for pi, p in enumerate(M[n['mesh']]['primitives']):
        v = lee(p['attributes']['POSITION']).astype(float); v = v @ W[:3, :3].T + W[:3, 3]; v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
        idx = lee(p['indices']).reshape(-1).astype(np.int64) if 'indices' in p else np.arange(len(v))
        t = v[idx[:len(idx) // 3 * 3]].reshape(-1, 3, 3)
        m = MAT[p['material']] if 'material' in p else {}
        claro = m.get('alphaMode', 'OPAQUE') != 'OPAQUE' or 'KHR_materials_transmission' in (m.get('extensions') or {}) or re.search(r'cristal|vidrio|glass', m.get('name', ''), re.I)
        P.append(t); QUIEN.append(np.column_stack([np.full(len(t), k), np.full(len(t), pi), np.arange(len(t))])); TAPA.append(np.full(len(t), not (suelta or claro)))
        MIRAR.append(np.full(len(t), hiedra and not claro))
        piezas[k]['tris'] += len(t)
        if claro: piezas[k]['entera'] = True
P = np.concatenate(P); QUIEN = np.concatenate(QUIEN); TAPA = np.concatenate(TAPA); MIRAR = np.concatenate(MIRAR); T = len(P)
print(f'{T} triángulos en {len(piezas)} piezas; tapan {int(TAPA.sum())}', flush=True)

tapan = np.flatnonzero(TAPA)
bvh = BVHTree.FromPolygons([tuple(q) for q in P[tapan].reshape(-1, 3)], [(3 * j, 3 * j + 1, 3 * j + 2) for j in range(len(tapan))], all_triangles=True)

# --- Puntos de vista --------------------------------------------------------------------------------------
def rejilla(r, paso):
    xs = np.arange(r[0] + paso / 2, r[2], paso); ys = np.arange(r[1] + paso / 2, r[3], paso)
    return [(x, y) for x in xs for y in ys]
vistas = []
for z in SUELO:
    for x, y in rejilla(z['rect'], z['paso']):
        if 'diagonal' in z and y > z['diagonal'][0] + z['diagonal'][1] * x: continue
        vistas += [(x, y, h) for h in z['z']]
for z in CUBIERTA:
    vistas += [(x, y, Z_CUBIERTA + h) for x, y in rejilla(z['rect'], PASO_CUBIERTA) for h in ALTOS_CUBIERTA]
vistas = [Vector(v) for v in vistas]
print(f'{len(vistas)} puntos de vista', flush=True)

# --- 1. Rayos en todas direcciones ------------------------------------------------------------------------
g = math.pi * (3 - math.sqrt(5)); dirs = []
for k in range(DIRECCIONES):
    zz = 1 - 2 * (k + .5) / DIRECCIONES; r = math.sqrt(1 - zz * zz); dirs.append(Vector((r * math.cos(g * k), r * math.sin(g * k), zz)))
visto = np.zeros(T, bool); golpes = set(); rc = bvh.ray_cast
for v in vistas:
    for d in dirs:
        h = rc(v, d)[2]
        if h is not None: golpes.add(h)
visto[tapan[np.fromiter(golpes, int)]] = True
print(f'1. rayos: {len(vistas) * DIRECCIONES:.3g}; vistos {int(visto.sum())}; {time.time() - t0:.0f} s', flush=True)

# --- 2. Comprobación directa de lo que queda ----------------------------------------------------------------
def se_ve(punto, lista):
    for v in lista:
        d = punto - v; L = d.length
        if L < 1e-6: return True
        h = rc(v, d / L, L - 0.004)
        if h[2] is None: return True
    return False
# Piezas enteras (vidrio, plantas, lo que se mueve): por su caja.
for pz in piezas:
    if not pz['entera']: continue
    t = P[pz['ini']:pz['ini'] + pz['tris']].reshape(-1, 3); lo, hi = t.min(0), t.max(0); c = (lo + hi) / 2
    pts = [Vector((x, y, z)) for x in (lo[0], c[0], hi[0]) for y in (lo[1], c[1], hi[1]) for z in (lo[2], c[2], hi[2])]
    pz['caja_vista'] = any(se_ve(q, vistas[::7]) for q in pts)
    visto[pz['ini']:pz['ini'] + pz['tris']] = pz['caja_vista']
resto = np.flatnonzero(~visto & (TAPA | MIRAR))
cada = max(1, math.ceil(len(vistas) * len(resto) * 4 / RAYOS_DIRECTOS)); sub = vistas[::cada]
print(f'2. directa: {len(resto)} triángulos contra {len(sub)} puntos de vista (1 de cada {cada})', flush=True)
nuevos = 0
for j in resto:
    a, b, c = P[j]; m = (a + b + c) / 3
    for q in (m, a + (m - a) * .15, b + (m - b) * .15, c + (m - c) * .15):
        if se_ve(Vector(q), sub): visto[j] = True; nuevos += 1; break
print(f'   vistos en directo {nuevos}; {time.time() - t0:.0f} s', flush=True)

# --- 3. Prudencia -------------------------------------------------------------------------------------------
# Suelo pisable: caras hacia arriba dentro de las zonas por las que se anda.
nrm = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); L = np.linalg.norm(nrm, axis=1); arriba = np.abs(nrm[:, 2]) > .7 * np.maximum(L, 1e-12)
cen = P.mean(1)
def dentro(r, m=.3): return (cen[:, 0] > r[0] - m) & (cen[:, 0] < r[2] + m) & (cen[:, 1] > r[1] - m) & (cen[:, 1] < r[3] + m)
pisable = np.zeros(T, bool)
for z in SUELO: pisable |= dentro(z['rect']) & (cen[:, 2] > -.3) & (cen[:, 2] < .6)
for z in CUBIERTA: pisable |= dentro(z['rect']) & (cen[:, 2] > 2.4) & (cen[:, 2] < 3.6)
visto |= pisable & arriba
# Vecinos de lo visto (comparten vértice en su primitiva) y piezas pequeñas enteras.
por_malla = {}
for k, pz in enumerate(piezas):
    s = slice(pz['ini'], pz['ini'] + pz['tris'])
    if pz['tris'] <= PIEZA_PEQUENA and visto[s].any(): visto[s] = True
    q = QUIEN[s]; mk = por_malla.setdefault(pz['malla'], {})
    for pi, p in enumerate(M[pz['malla']]['primitives']):
        sel = np.flatnonzero(q[:, 1] == pi) + pz['ini']
        if not len(sel): continue
        v = visto[sel]
        if 'indices' in p and v.any() and not v.all():
            idx = lee(p['indices']).reshape(-1).astype(np.int64); idx = idx[:len(idx) // 3 * 3].reshape(-1, 3)
            toca = np.zeros(int(idx.max()) + 1, bool); toca[idx[v].reshape(-1)] = True; v = toca[idx].any(1)
        mk[pi] = (mk[pi] | v) if pi in mk else v.copy()       # malla compartida: basta que se vea en una pieza

# --- Salida ---------------------------------------------------------------------------------------------------
total = sum(len(v) for mk in por_malla.values() for v in mk.values()); quedan = sum(int(v.sum()) for mk in por_malla.values() for v in mk.values())
detalle = []
for pz in piezas:
    mk = por_malla[pz['malla']]; n = sum(len(v) for v in mk.values()); q = sum(int(v.sum()) for v in mk.values())
    if q < n: detalle.append((n - q, n, pz['nombre']))
detalle.sort(reverse=True)
json.dump(dict(firma=firma, triangulos=total, quedan=quedan, puntos_de_vista=len(vistas), segundos=round(time.time() - t0),
               mallas={str(m): {str(pi): base64.b64encode(np.packbits(v).tobytes()).decode() for pi, v in mk.items()} for m, mk in por_malla.items()},
               quitado=[dict(pieza=nm, triangulos=n, fuera=f) for f, n, nm in detalle]), open(SAL, 'w'))
print(f'quedan {quedan} de {total} triángulos; {time.time() - t0:.0f} s', flush=True)
