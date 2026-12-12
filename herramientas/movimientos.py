#!/usr/bin/env python3
"""Los movimientos del visitante, sin cuerpo. La web es solo en primera persona (Sergio, 11/12/2026: «Sólo quiero la
opción en primera persona») y el personaje nunca se pinta, así que su modelo no viaja (Sergio, 13/12/2026: «podemos
eliminar el modelo de "sergio"»). El motor sigue necesitando de él lo que no se ve: los huesos con sus datos (pasos,
trepa, asientos) y la duración de cada movimiento (sentarse, levantarse, subir). Este guion parte del modelo del tour
y deja solo eso: quita malla, piel, materiales y texturas, y de cada animación conserva una pista, la más larga, que
es la que da su duración.

Uso: python3 herramientas/movimientos.py sergio.glb.gz movimientos.glb.gz
"""
import sys, json, gzip, struct

origen, destino = sys.argv[1:3]
raw = gzip.open(origen).read()
n = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + n]); BIN = raw[20 + n + 8:]
A, BV = J['accessors'], J['bufferViews']
MESHOPT = 'EXT_meshopt_compression'

# Animaciones: una pista por clip, la que llega más lejos en el tiempo.
for an in J.get('animations', []):
    fin = lambda c: A[an['samplers'][c['sampler']]['input']]['max'][0]
    c = max(an['channels'], key=fin); s = an['samplers'][c['sampler']]
    an['channels'] = [dict(c, sampler=0)]; an['samplers'] = [s]

# Fuera lo que se pinta.
for k in ('meshes', 'skins', 'materials', 'textures', 'images', 'samplers'): J.pop(k, None)
for nd in J['nodes']:
    nd.pop('mesh', None); nd.pop('skin', None)

# Solo los datos que siguen en uso, en el mismo formato (comprimidos tal cual venían).
usados = []
for an in J.get('animations', []):
    for s in an['samplers']:
        for k in ('input', 'output'):
            if s[k] not in usados: usados.append(s[k])
vistas = []
for a in usados:
    if A[a]['bufferView'] not in vistas: vistas.append(A[a]['bufferView'])
datos = bytearray(); hueco = 0; nuevas = []
for v in vistas:
    bv = json.loads(json.dumps(BV[v])); e = (bv.get('extensions') or {}).get(MESHOPT)
    if e:
        trozo = BIN[e.get('byteOffset', 0):e.get('byteOffset', 0) + e['byteLength']]
        e['byteOffset'] = len(datos); bv['byteOffset'] = hueco; hueco += (bv['byteLength'] + 3) // 4 * 4
    else:
        trozo = BIN[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]; bv['byteOffset'] = len(datos)
    datos += trozo; datos += b'\0' * (-len(datos) % 4); nuevas.append(bv)
J['bufferViews'] = nuevas
J['accessors'] = [dict(A[a], bufferView=vistas.index(A[a]['bufferView'])) for a in usados]
for an in J.get('animations', []):
    for s in an['samplers']: s['input'] = usados.index(s['input']); s['output'] = usados.index(s['output'])
for i, b in enumerate(J['buffers']):
    if ((b.get('extensions') or {}).get(MESHOPT) or {}).get('fallback'): b['byteLength'] = max(hueco, 4)
    else: b['byteLength'] = len(datos)

cab = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); cab += b' ' * (-len(cab) % 4)
glb = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(cab) + 8 + len(datos)) + struct.pack('<I4s', len(cab), b'JSON') + cab + struct.pack('<I4s', len(datos), b'BIN\0') + bytes(datos)
with gzip.GzipFile(destino, 'wb', compresslevel=9, mtime=0) as f: f.write(glb)
print(json.dumps({'antes': len(raw), 'despues': len(glb), 'animaciones': {an['name']: round(A_['max'][0], 2) for an in J.get('animations', []) for A_ in [J['accessors'][an['samplers'][0]['input']]]}, 'nodos': len(J['nodes'])}, ensure_ascii=False))
