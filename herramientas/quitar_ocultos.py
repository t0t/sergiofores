#!/usr/bin/env python3
"""Quita del glb recortado los triángulos que no se ven (los mide herramientas/visibilidad.py).

De cada primitiva se quedan los triángulos vistos y solo los vértices que usan; la primitiva o la pieza que se
queda sin ninguno, desaparece. Los datos viejos quedan sin dueño: los barre después recortar_zonas.py.
Uso: quitar_ocultos.py entrada.glb visibles.json salida.glb informe.json
"""
import sys, json, struct, base64, hashlib
import numpy as np

ENT, VIS, SAL, INF = sys.argv[1:5]
raw = open(ENT, 'rb').read(); V = json.load(open(VIS))
assert V['firma'] == hashlib.sha1(raw).hexdigest(), 'la medida de lo que se ve no es de este modelo: rehacerla'
jl = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + jl]); bo = 20 + jl
BIN = bytearray(raw[bo + 8: bo + 8 + struct.unpack_from('<I', raw, bo)[0]])
N, M, A, BV = J['nodes'], J['meshes'], J['accessors'], J['bufferViews']
TAM = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}

def filas(i):
    """Los elementos de un accesor, como matriz de bytes (uno por fila)."""
    a = A[i]; v = BV[a['bufferView']]; el = TAM[a['componentType']] * NUM[a['type']]
    ini = v.get('byteOffset', 0) + a.get('byteOffset', 0); paso = v.get('byteStride', el)
    b = np.frombuffer(BIN, np.uint8, (a['count'] - 1) * paso + el, ini)
    return np.lib.stride_tricks.as_strided(b, (a['count'], el), (paso, 1)) if paso != el else b.reshape(a['count'], el)
def nuevo(datos, molde, extra=None, target=None):
    while len(BIN) % 4: BIN.append(0)
    v = {'buffer': 0, 'byteOffset': len(BIN), 'byteLength': len(datos)}
    if target: v['target'] = target
    BIN.extend(datos); BV.append(v)
    a = {k: x for k, x in molde.items() if k not in ('bufferView', 'byteOffset', 'count', 'min', 'max')}
    a.update(bufferView=len(BV) - 1, **(extra or {})); A.append(a); return len(A) - 1

antes = despues = 0; sin_primitiva = 0
for mi, m in enumerate(M):
    mk = V['mallas'].get(str(mi))
    if mk is None: continue
    prims = []
    for pi, p in enumerate(m['primitives']):
        idx = filas(p['indices']) if 'indices' in p else None
        if idx is not None: idx = np.ascontiguousarray(idx).view({1: np.uint8, 2: np.uint16, 4: np.uint32}[idx.shape[1]]).reshape(-1).astype(np.int64)
        else: idx = np.arange(A[p['attributes']['POSITION']]['count'], dtype=np.int64)
        tri = idx[:len(idx) // 3 * 3].reshape(-1, 3); antes += len(tri)
        ve = np.unpackbits(np.frombuffer(base64.b64decode(mk[str(pi)]), np.uint8))[:len(tri)].astype(bool)
        if ve.all() or (p.get('targets') and ve.any()): prims.append(p); despues += len(tri); continue   # con formas mezcladas, entera
        if not ve.any(): sin_primitiva += 1; continue
        tri = tri[ve]; usados = np.unique(tri); mapa = np.zeros(int(idx.max()) + 1, np.int64); mapa[usados] = np.arange(len(usados)); tri = mapa[tri]
        for k, ai in list(p['attributes'].items()):
            d = np.ascontiguousarray(filas(ai)[usados]); extra = {'count': len(usados)}
            if k == 'POSITION':
                assert A[ai]['componentType'] == 5126
                f = d.view(np.float32).reshape(-1, 3); extra.update(min=[float(x) for x in f.min(0)], max=[float(x) for x in f.max(0)])
            p['attributes'][k] = nuevo(d.tobytes(), A[ai], extra, 34962)
        dt, ct = (np.uint16, 5123) if len(usados) <= 65535 else (np.uint32, 5125)
        p['indices'] = nuevo(tri.astype(dt).tobytes(), {'type': 'SCALAR'}, {'componentType': ct, 'count': tri.size}, 34963)
        prims.append(p); despues += len(tri)
    m['primitives'] = prims
vacias = {mi for mi, m in enumerate(M) if not m['primitives']}; piezas_fuera = []
for n in N:
    if n.get('mesh') in vacias: piezas_fuera.append(n.get('name', '')); del n['mesh']
for mi in vacias: M[mi]['primitives'] = []
# Mallas vacías: fuera de la lista (ya nadie las usa) y se renumera.
quedan = [mi for mi in range(len(M)) if mi not in vacias]; num = {old: new for new, old in enumerate(quedan)}
for n in N:
    if 'mesh' in n: n['mesh'] = num[n['mesh']]
J['meshes'] = [M[mi] for mi in quedan]
while len(BIN) % 4: BIN.append(0)
J['buffers'][0]['byteLength'] = len(BIN)
js = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4)
open(SAL, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(BIN)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(BIN)) + b'BIN\x00' + bytes(BIN))
inf = dict(triangulos_antes=antes, triangulos_despues=despues, primitivas_fuera=sin_primitiva, piezas_fuera=sorted(piezas_fuera),
           puntos_de_vista=V['puntos_de_vista'], mas_recortado=V['quitado'][:40])
json.dump(inf, open(INF, 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k: (v if not isinstance(v, list) else len(v)) for k, v in inf.items()}, ensure_ascii=False))
