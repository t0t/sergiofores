#!/usr/bin/env python3
"""Cuadros a más resolución para la web. El glb del tour los lleva a 768 px como mucho; aquí se sacan del original
del modelo (textures_cuadros) a 1.536 px en WebP y estudio3d/cuadros.js los cambia en caliente, ya dentro del
estudio, sin alargar la carga inicial. Escribe estudio3d/assets/cuadros/<nombre>.webp y su índice.

Uso: python3 herramientas/cuadros.py house.glb.gz carpeta_textures_cuadros estudio3d/assets/cuadros [lado]
"""
import sys, os, json, gzip, struct
from PIL import Image
glb, origen, destino = sys.argv[1:4]; LADO = int(sys.argv[4]) if len(sys.argv) > 4 else 1536
raw = gzip.open(glb).read(); n = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + n])
# Originales que no siguen el nombre cuatro-campos_<clave>.jpg (ruta desde la carpeta de originales): los lienzos del
# garaje y el parking, que en la web cuelgan en la exposición del patio.
OTROS = {'chartreuse-violeta-frambuesa-gris-agua': '../../propuesta-qart/texturas/c1.png',
         'carmin-limon-cian-gris-lavanda': '../../propuesta-qart/texturas/c4.png'}
os.makedirs(destino, exist_ok=True); indice = {}
for m in J['materials']:
    nombre = m['name']
    if not nombre.startswith('cuadro_cc_'): continue
    clave = nombre[len('cuadro_cc_'):]; f = os.path.join(origen, f'cuatro-campos_{clave}.jpg')
    if not os.path.exists(f) and clave in OTROS: f = os.path.normpath(os.path.join(origen, OTROS[clave]))
    if not os.path.exists(f): continue
    im = Image.open(f).convert('RGB')
    if max(im.size) > LADO: im.thumbnail((LADO, LADO), Image.LANCZOS)
    im.save(os.path.join(destino, clave + '.webp'), 'WEBP', quality=86, method=6)
    indice[nombre] = {'archivo': f'cuadros/{clave}.webp', 'lado': list(im.size)}
json.dump(indice, open(os.path.join(destino, 'indice.json'), 'w'), ensure_ascii=False, indent=1)
print(len(indice), 'cuadros;', sum(os.path.getsize(os.path.join(destino, f)) for f in os.listdir(destino)) // 1024, 'KB')
