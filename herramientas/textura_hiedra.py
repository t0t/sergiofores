#!/usr/bin/env python3
"""Textura de las hojas de la enredadera de la web, pintada por programa (siempre sale igual): cuatro hojas de hiedra
en cuatro verdes, cada una en su casilla (2 × 2), con la punta arriba, el pecíolo abajo en el centro, el nervio
central y los nervios que salen del pecíolo. La hoja llena su casilla: la silueta la da la malla
(herramientas/modelo_web.py, que lanza este guion). 256 px.
Uso: python3 herramientas/textura_hiedra.py carpeta_de_salida   → hoja_hiedra.jpg
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DEST = sys.argv[1]; os.makedirs(DEST, exist_ok=True)
M = 512; c = M // 2; rng = np.random.default_rng(7)
def tinta(col, k): return tuple(int(max(0, min(255, v * k))) for v in col)
hoja = Image.new('RGB', (M, M)); d = ImageDraw.Draw(hoja)
for k, verde in enumerate(((40, 74, 32), (56, 94, 38), (78, 108, 46), (34, 62, 40))):
    x0, y0 = (k % 2) * c, (k // 2) * c
    for y in range(c):                                                        # más oscura hacia el pecíolo
        d.line((x0, y0 + y, x0 + c - 1, y0 + y), fill=tinta(verde, 0.80 + 0.30 * (1 - y / c)))
    bx, by = x0 + c / 2, y0 + c * 0.94
    for ax, ay, w in ((0, -0.86, 5), (-0.36, -0.52, 3), (0.36, -0.52, 3), (-0.40, -0.10, 3), (0.40, -0.10, 3)):
        d.line((bx, by, bx + ax * c, by + ay * c), fill=tinta(verde, 1.55), width=w)
        for t in (0.35, 0.6, 0.8):                                            # nervios secundarios, a los dos lados
            px, py = bx + ax * c * t, by + ay * c * t; l = c * 0.13 * (1 - t * 0.5)
            for lado in (-1, 1): d.line((px, py, px + (ax * 0.5 - ay * lado) * l, py + (ay * 0.5 + ax * lado) * l), fill=tinta(verde, 1.3), width=2)
grano = np.asarray(Image.fromarray((rng.random((M, M)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
hoja = Image.fromarray(np.clip(np.asarray(hoja, np.float32) * (0.9 + 0.2 * grano[..., None]), 0, 255).astype(np.uint8))
hoja.resize((256, 256), Image.LANCZOS).save(os.path.join(DEST, 'hoja_hiedra.jpg'), quality=88)
print('hojas de hiedra en', DEST)
