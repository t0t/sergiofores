#!/usr/bin/env python3
"""Recorta el glb del tour de Almadrava a lo que enseña la web: la casa sobre rasante y lo que la rodea de cerca.

Trabaja sobre el JSON del glb, sin descodificar mallas ni texturas: quita la malla de los nodos que no
entran, descarta lo que ya nadie usa y compacta el búfer. La compresión meshopt, los UV de la luz horneada
y los nombres de los nodos quedan intactos.

Uso: recortar_zonas.py entrada.glb salida.glb informe.json
"""
import sys, json, struct, re, gzip, collections

ENT, SAL, INF = sys.argv[1:4]

# --- Qué se enseña, en coordenadas de Blender (x, y, z) en metros --------------------------------------
# Sergio (11/12/2026): «se puede mostrar el resto de la casa»; el personaje solo anda por el patio, su estudio y
# el techo. Y: «el terreno de la zona norte y elementos no visibles ni transitables como los árboles deberían
# desaparecer para no cargar tanto el peso de la web». Viaja la casa sobre rasante y la meseta en la que se
# apoya. Fuera: sótano, coche, terreno, jardín, árboles, vallas y calle; y lo que hay dentro del garaje y del ala
# norte, que no se ve desde ningún sitio al que se llega.
CASA = (-8.2, -9.3, 13.9, 10.0)                    # huella de la casa
APOYO = re.compile(r'^(suelo_meseta_casa|plataforma_aplanamiento|solera_acceso_exterior)', re.I)
FUERA = re.compile(r'coche_tesla|escalera_sotano|relleno_bajo_|^calle_|^terreno_|^valla_|^pino_|^seto_|^placas?_solar', re.I)
# Huecos del estudio (Sergio, 11/12/2026): «quita los marcos negros de los ventanales del estudio y también los
# cristales, los únicos 2 cristales serán los de la entrada a los estudios». El ventanal al patio, la rendija alta
# del sur y la de la pica quedan como huecos limpios en el muro. De la entrada se va la perfilería; su vidrio
# viaja porque estudio3d/entrada-galeria.js toma de él el material de las dos hojas.
HUECOS = re.compile(r'^(?:(?:ventanal|jamba_ventanal|marco_(?:inferior|superior)_ventanal|montante_ventanal|travesano_seguridad_ventanal)'
                    r'_(?:estudio_patio|horizontal_estudio_sergio|horizontal_pica)'
                    r'|(?:jamba_ventanal|marco_(?:inferior|superior)_ventanal|montante_ventanal)_estudio_oeste_patio)(?:_\d+)?$', re.I)
# Ala norte (salón, comedor, cocina y servicios): «elimina en la web los muebles del salón, recuerda que toda esa
# parte no se usará en la web» (Sergio, 11/12/2026). Queda la arquitectura; sus cristales van tintados en negro
# (estudio3d/vidrio.js), así que dentro no se ve nada. La fachada del salón al patio es una diagonal:
# pasa por (−3,4; 4,4) y (8,3; 1,3), es decir y = 3,55 − 0,27·x.
ARQ = re.compile(r'muro|fachada|tabique|solera|techo|cubierta|peto|ventanal|ventana|jamba|marco|montante|machon|antepecho|'
                 r'suelo|dintel|pilar|corredera|puerta|hoja_|fijo_|visera|lama|brisol|umbral|pavimento|forjado|losa|alero|remate|'
                 r'albardilla|vierteaguas|zocalo|celosia|guia_|acabado', re.I)
NO_ARQ = re.compile(r'planta_|mueble|armario|estante|encimera|isla_|cama_|sofa|mesa_|silla|lampara|cortina|espejo|alfombra|cuadro|nevera|puerta_armario|hoja_armario', re.I)
# Interiores que no se usan (Sergio, 11/12/2026): «quita las placas solares de la web también y los muebles de las
# habitaciones, baño, etc. que no se van a usar en la web». Solo conservan su contenido el patio y el estudio de
# Sergio; del resto de estancias queda la arquitectura (muros, suelos, puertas, ventanas).
PATIO = (-3.75, -4.65, 8.45, 4.6); ESTUDIO = (-2.42, -8.8, 5.84, -4.4)
def se_usa(c):
    en = lambda r: r[0] <= c[0] <= r[2] and r[1] <= c[1] <= r[3]
    return en(ESTUDIO) or (en(PATIO) and c[1] < 3.55 - 0.27 * c[0] + 0.45)
def interior_sin_uso(c, lo, hi):
    return CASA[0] <= c[0] <= CASA[2] and CASA[1] <= c[1] <= CASA[3] and lo[2] < 2.6 and not se_usa(c)   # lo que arranca por debajo de la cubierta

# --- Lectura ------------------------------------------------------------------------------------------
raw = open(ENT, 'rb').read()
assert raw[:4] == b'glTF'
jl = struct.unpack_from('<I', raw, 12)[0]
J = json.loads(raw[20:20 + jl])
bo = 20 + jl
bl = struct.unpack_from('<I', raw, bo)[0]
BIN = raw[bo + 8: bo + 8 + bl]
N, M, A, BV = J['nodes'], J['meshes'], J['accessors'], J['bufferViews']
assert not J.get('skins') and not J.get('animations'), 'escena con huesos o animación: no previsto'

padre = {c: i for i, n in enumerate(N) for c in n.get('children', [])}

def mat4(n):
    if 'matrix' in n:
        m = n['matrix']; return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    x, y, z, w = n.get('rotation', [0, 0, 0, 1]); sx, sy, sz = n.get('scale', [1, 1, 1]); t = n.get('translation', [0, 0, 0])
    r = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
         [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    return [[r[0][0] * sx, r[0][1] * sy, r[0][2] * sz, t[0]], [r[1][0] * sx, r[1][1] * sy, r[1][2] * sz, t[1]],
            [r[2][0] * sx, r[2][1] * sy, r[2][2] * sz, t[2]], [0, 0, 0, 1]]

def mul(a, b): return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]
_w = {}
def mundo(i):
    if i not in _w: _w[i] = mul(mundo(padre[i]), mat4(N[i])) if i in padre else mat4(N[i])
    return _w[i]

def caja(i):
    """Caja del nodo en coordenadas de Blender (x, -z, y de glTF)."""
    W = mundo(i); lo = [1e9] * 3; hi = [-1e9] * 3
    for p in M[N[i]['mesh']]['primitives']:
        a = A[p['attributes']['POSITION']]
        for cx in (a['min'][0], a['max'][0]):
            for cy in (a['min'][1], a['max'][1]):
                for cz in (a['min'][2], a['max'][2]):
                    g = [W[r][0] * cx + W[r][1] * cy + W[r][2] * cz + W[r][3] for r in range(3)]
                    b = (g[0], -g[2], g[1])
                    for k in range(3): lo[k] = min(lo[k], b[k]); hi[k] = max(hi[k], b[k])
    return lo, hi

def raiz(i):
    while i in padre: i = padre[i]
    return i

def tris(mi): return sum((A[p['indices']]['count'] if 'indices' in p else A[p['attributes']['POSITION']]['count']) // 3 for p in M[mi]['primitives'])

# --- Qué se queda -------------------------------------------------------------------------------------
quedan, motivo, vaciado, huecos = set(), collections.Counter(), collections.Counter(), []
for i, n in enumerate(N):
    if 'mesh' not in n: continue
    lo, hi = caja(i); c = [(lo[k] + hi[k]) / 2 for k in range(3)]
    nombre = n.get('name', '') + ' ' + N[raiz(i)].get('name', '')
    if hi[2] < -0.3 and not re.search(r'piscina', nombre): continue          # sótano
    if FUERA.search(nombre): continue
    propio = n.get('name', '')
    if HUECOS.search(propio): huecos.append(propio); continue
    if interior_sin_uso(c, lo, hi) and (NO_ARQ.search(propio) or not ARQ.search(propio)): vaciado[propio] += tris(n['mesh']); continue
    dentro = CASA[0] <= c[0] <= CASA[2] and CASA[1] <= c[1] <= CASA[3]
    if not dentro and not APOYO.search(propio): continue
    quedan.add(i); motivo['casa' if dentro else 'apoyo'] += tris(n['mesh'])

quitados = collections.Counter()
for i, n in enumerate(N):
    if 'mesh' in n and i not in quedan:
        quitados[N[raiz(i)].get('name', '')] += tris(n['mesh']); del n['mesh']

# --- Descartar lo que ya nadie usa y renumerar ----------------------------------------------------------
def renum(usados): return {old: new for new, old in enumerate(sorted(usados))}

mm = renum({n['mesh'] for n in N if 'mesh' in n})
for n in N:
    if 'mesh' in n: n['mesh'] = mm[n['mesh']]
J['meshes'] = [M[i] for i in sorted(mm)]

usa_mat, usa_acc = set(), set()
for m in J['meshes']:
    for p in m['primitives']:
        usa_acc.update(p['attributes'].values())
        if 'indices' in p: usa_acc.add(p['indices'])
        if 'material' in p: usa_mat.add(p['material'])
        for t in p.get('targets', []): usa_acc.update(t.values())
ma = renum(usa_mat); ac = renum(usa_acc)
for m in J['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: ac[v] for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = ac[p['indices']]
        if 'material' in p: p['material'] = ma[p['material']]
        if 'targets' in p: p['targets'] = [{k: ac[v] for k, v in t.items()} for t in p['targets']]
J['accessors'] = [A[i] for i in sorted(ac)]
J['materials'] = [J['materials'][i] for i in sorted(ma)]

def texturas(o, fn):
    """Aplica fn a cada referencia de textura ({'index': n}) dentro de un material, extensiones incluidas."""
    if isinstance(o, dict):
        for k, v in o.items():
            if isinstance(v, dict) and 'index' in v and k.lower().endswith('texture'): v['index'] = fn(v['index'])
            else: texturas(v, fn)
    elif isinstance(o, list):
        for v in o: texturas(v, fn)

usa_tex = set(); texturas(J['materials'], lambda t: (usa_tex.add(t), t)[1])
tx = renum(usa_tex); texturas(J['materials'], lambda t: tx[t])
T = J.get('textures', []); J['textures'] = [T[i] for i in sorted(tx)]

def fuentes(t):
    yield t, 'source'
    for e in (t.get('extensions') or {}).values():
        if isinstance(e, dict) and 'source' in e: yield e, 'source'
usa_img = {d[k] for t in J['textures'] for d, k in fuentes(t) if k in d}
usa_smp = {t['sampler'] for t in J['textures'] if 'sampler' in t}
im = renum(usa_img); sm = renum(usa_smp)
for t in J['textures']:
    for d, k in fuentes(t):
        if k in d: d[k] = im[d[k]]
    if 'sampler' in t: t['sampler'] = sm[t['sampler']]
I = J.get('images', []); J['images'] = [I[i] for i in sorted(im)]
if 'samplers' in J: J['samplers'] = [J['samplers'][i] for i in sorted(sm)]

usa_bv = {a['bufferView'] for a in J['accessors'] if 'bufferView' in a} | {i['bufferView'] for i in J['images'] if 'bufferView' in i}
for a in J['accessors']:
    assert 'sparse' not in a, 'accessor disperso: no previsto'
bm = renum(usa_bv)
for a in J['accessors']:
    if 'bufferView' in a: a['bufferView'] = bm[a['bufferView']]
for i in J['images']:
    if 'bufferView' in i: i['bufferView'] = bm[i['bufferView']]
J['bufferViews'] = [BV[i] for i in sorted(bm)]

# --- Fuera las notas internas del modelo: solo viajan las propiedades que el motor lee ----------------------
PROPIAS = {'vegetation', 'gameVegetation', 'gameCategory', 'sourceName', 'name', 'rest', 'fenceCollider', 'walkableTerrain',
           'decorative', 'poolWater', 'poolBasin', 'ripples', 'gravelMacro', 'architecture', 'textureRepeatMeters',
           'obra', 'escaneado', 'categoria', 'mapaLuz'}
notas = 0
for grupo in ('nodes', 'meshes', 'materials', 'scenes', 'textures', 'images'):
    for o in J.get(grupo, []):
        e = o.get('extras')
        if not isinstance(e, dict): continue
        limpio = {k: v for k, v in e.items() if k in PROPIAS and '/Users/' not in json.dumps(v)}
        notas += len(e) - len(limpio)
        if limpio: o['extras'] = limpio
        else: del o['extras']
J.pop('extras', None)
if isinstance(J.get('asset'), dict): J['asset'] = {k: v for k, v in J['asset'].items() if k in ('version', 'minVersion')}

# --- Vistas compartidas: cada accesor se lleva solo sus bytes ------------------------------------------------
# Lo que el tour añadió sin comprimir vive en vistas enormes compartidas por cientos de mallas: con que quedara
# una, viajaba la vista entera (12 MB tras quitar el entorno). Cada accesor pasa a su propia vista ajustada.
BIN = bytearray(BIN)
TAM = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}
viejas, nuevas, donde, partidas = J['bufferViews'], [], {}, {}
def conserva(i):
    if i not in donde: donde[i] = len(nuevas); nuevas.append(viejas[i])
    return donde[i]
for a in J['accessors']:
    assert 'sparse' not in a, 'accesor disperso: no previsto'
    if 'bufferView' not in a: continue
    v = viejas[a['bufferView']]; el = TAM[a['componentType']] * NUM[a['type']]; paso = v.get('byteStride', el)
    if 'EXT_meshopt_compression' in (v.get('extensions') or {}) or (a.get('byteOffset', 0) == 0 and paso == el and a['count'] * el == v['byteLength']):
        a['bufferView'] = conserva(a['bufferView']); continue
    ini = v.get('byteOffset', 0) + a.get('byteOffset', 0); k = (ini, a['count'], el, paso, v.get('target'))
    if k not in partidas:
        datos = BIN[ini:ini + a['count'] * el] if paso == el else b''.join(BIN[ini + j * paso:ini + j * paso + el] for j in range(a['count']))
        while len(BIN) % 4: BIN.append(0)
        nv = {'buffer': 0, 'byteOffset': len(BIN), 'byteLength': len(datos)}
        if 'target' in v: nv['target'] = v['target']
        BIN.extend(datos); partidas[k] = len(nuevas); nuevas.append(nv)
    a['bufferView'] = partidas[k]; a.pop('byteOffset', None)
for im in J['images']:
    if 'bufferView' in im: im['bufferView'] = conserva(im['bufferView'])
J['bufferViews'] = nuevas

# --- Compactar el búfer 0 (los datos reales; el otro búfer es el respaldo vacío de meshopt) ------------
nuevo = bytearray(); visto = {}
def copia(off, ln):
    k = (off, ln)
    if k not in visto:
        while len(nuevo) % 4: nuevo.append(0)
        visto[k] = len(nuevo); nuevo.extend(BIN[off:off + ln])
    return visto[k]
for v in J['bufferViews']:
    e = (v.get('extensions') or {}).get('EXT_meshopt_compression')
    if e:
        assert e['buffer'] == 0
        e['byteOffset'] = copia(e.get('byteOffset', 0), e['byteLength'])
    else:
        assert v['buffer'] == 0, 'vista sin comprimir fuera del búfer 0'
        v['byteOffset'] = copia(v.get('byteOffset', 0), v['byteLength'])
while len(nuevo) % 4: nuevo.append(0)
J['buffers'][0]['byteLength'] = len(nuevo)
# El respaldo de meshopt solo declara tamaño: basta con que cubra la vista más lejana.
for bi, b in enumerate(J['buffers']):
    if bi == 0: continue
    fin = max([v.get('byteOffset', 0) + v['byteLength'] for v in J['bufferViews'] if v['buffer'] == bi] or [0])
    assert fin <= b['byteLength']

# --- Escritura ----------------------------------------------------------------------------------------
js = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode()
js += b' ' * (-len(js) % 4)
out = b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(nuevo)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(nuevo)) + b'BIN\x00' + bytes(nuevo)
open(SAL, 'wb').write(out)
gz = gzip.compress(out, 9); open(SAL + '.gz', 'wb').write(gz)

inf = dict(entrada=ENT, bytes_entrada=len(raw), bytes_salida=len(out), bytes_gz=len(gz),
           nodos_con_malla=len(quedan), triangulos=dict(motivo), triangulos_total=sum(motivo.values()),
           notas_quitadas=notas, huecos_estudio=sorted(huecos), interiores_vaciados=dict(objetos=len(vaciado), triangulos=sum(vaciado.values())), mallas=len(J['meshes']), materiales=len(J['materials']), texturas=len(J['textures']), imagenes=len(J['images']),
           quitado_mas_pesado=quitados.most_common(25))
json.dump(inf, open(INF, 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k: v for k, v in inf.items() if k != 'quitado_mas_pesado'}, ensure_ascii=False))
