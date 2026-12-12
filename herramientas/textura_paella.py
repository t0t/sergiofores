#!/usr/bin/env python3
"""Textura del arroz de la paella de la zona chill, pintada por programa (siempre sale igual): granos de arroz
azafranado, socarrat hacia el borde, judía verde, garrofó, tropezones dorados y dos ramas de romero, vista desde
arriba, a 640 px (algo más de un milímetro por punto). La pone en el modelo herramientas/modelo_web.py, que lanza este guion.
Uso: python3 herramientas/textura_paella.py carpeta_de_salida   → paella_arroz.jpg
"""
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DEST = sys.argv[1]; os.makedirs(DEST, exist_ok=True)
N = 2048; R = random.Random(80); rng = np.random.default_rng(80)   # se pinta grande y se reduce

def ruido(celdas, suave):
    a = Image.fromarray((rng.random((celdas, celdas)) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC).filter(ImageFilter.GaussianBlur(suave))
    return np.asarray(a, np.float32) / 255
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); r = np.hypot(xx - N / 2, yy - N / 2) / (N / 2)
tono, mancha = ruido(9, 40), ruido(28, 14)
soc = np.clip((r + (mancha - .5) * .30 - .70) / .30, 0, 1) ** 1.6            # socarrat: más tostado hacia el borde, a manchas
claro, tostado = np.array([232, 166, 34], np.float32), np.array([150, 94, 34], np.float32)
base = claro * (0.90 + 0.22 * tono[..., None]) * (1 - soc[..., None]) + tostado * (0.85 + 0.3 * mancha[..., None]) * soc[..., None]
color = Image.fromarray(np.clip(base * 0.62, 0, 255).astype(np.uint8))        # entre grano y grano, más oscuro
d = ImageDraw.Draw(color); B = np.clip(base, 0, 255)

def capsula(x0, y0, x1, y1, ancho, tinta):
    d.line((x0, y0, x1, y1), fill=tinta, width=ancho); q = ancho / 2
    for x, y in ((x0, y0), (x1, y1)): d.ellipse((x - q, y - q, x + q, y + q), fill=tinta)
def tinta(c, k): return tuple(int(max(0, min(255, v * k))) for v in c)

for _ in range(46000):                                                        # granos: 6 mm × 2,4 mm
    x, y = R.uniform(0, N), R.uniform(0, N); a = R.uniform(0, math.pi); L = R.uniform(14, 21) / 2; w = R.choice((6, 6, 7))
    dx, dy = math.cos(a) * L, math.sin(a) * L; c = B[int(y) % N, int(x) % N]; k = R.uniform(0.9, 1.16)
    capsula(x - dx + 2, y - dy + 2, x + dx + 2, y + dy + 2, w, tinta(c, 0.5))
    capsula(x - dx, y - dy, x + dx, y + dy, w, tinta(c, k))
    d.line((x - dx * .6 - 1, y - dy * .6 - 1, x + dx * .6 - 1, y + dy * .6 - 1), fill=tinta(c, k * 1.17), width=2)

def dentro(margen=0.86):
    while True:
        x, y = R.uniform(0, N), R.uniform(0, N)
        if math.hypot(x - N / 2, y - N / 2) < N / 2 * margen: return x, y
def poligono(cx, cy, rx, ry, giro, n=22, rizo=0.0):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n; k = 1 + R.uniform(-rizo, rizo); px, py = math.cos(t) * rx * k, math.sin(t) * ry * k
        pts.append((cx + px * math.cos(giro) - py * math.sin(giro), cy + px * math.sin(giro) + py * math.cos(giro)))
    return pts
def mover(pts, dx, dy): return [(x + dx, y + dy) for x, y in pts]

for _ in range(11):                                                           # tropezones dorados, 5–8 cm
    cx, cy = dentro(0.8); rad = R.uniform(70, 105); g = R.uniform(0, math.pi); p = poligono(cx, cy, rad, rad * R.uniform(.6, .85), g, 16, .22)
    d.polygon(mover(p, 7, 8), fill=(70, 42, 16)); d.polygon(p, fill=(168, 106, 50))
    for _ in range(7):
        q = poligono(cx + R.uniform(-.5, .5) * rad, cy + R.uniform(-.4, .4) * rad, rad * R.uniform(.12, .3), rad * R.uniform(.1, .22), R.uniform(0, 3), 10, .3)
        d.polygon(q, fill=R.choice(((120, 70, 30), (196, 142, 80), (150, 92, 40), (206, 160, 96))))
for _ in range(28):                                                           # judía verde, 4–6 cm
    cx, cy = dentro(); a = R.uniform(0, math.pi); L = R.uniform(110, 170) / 2; w = R.choice((22, 24, 26)); comba = R.uniform(-18, 18)
    dx, dy = math.cos(a) * L, math.sin(a) * L; mx, my = cx - math.sin(a) * comba, cy + math.cos(a) * comba
    for (ox, oy), ancho, col in (((6, 7), w + 2, (60, 44, 16)), ((0, 0), w, (84, 108, 40)), ((-2, -3), 7, (128, 148, 68))):
        for (x0, y0), (x1, y1) in (((cx - dx, cy - dy), (mx, my)), ((mx, my), (cx + dx, cy + dy))): capsula(x0 + ox, y0 + oy, x1 + ox, y1 + oy, ancho, col)
for _ in range(22):                                                           # garrofó, 2,5 × 1,7 cm
    cx, cy = dentro(); g = R.uniform(0, math.pi); p = poligono(cx, cy, 36, 24, g)
    d.polygon(mover(p, 5, 6), fill=(92, 60, 22)); d.polygon(p, fill=(232, 214, 170)); d.polygon(poligono(cx - 4, cy - 5, 22, 12, g), fill=(247, 236, 204))
for _ in range(2):                                                            # romero
    cx, cy = dentro(0.6); a = R.uniform(0, math.pi); L = 200; ux, uy = math.cos(a), math.sin(a)
    capsula(cx - ux * L, cy - uy * L, cx + ux * L, cy + uy * L, 6, (70, 62, 34))
    for i in range(44):
        t = -L + 2 * L * i / 43; lado = 1 if i % 2 else -1; b = a + lado * math.radians(R.uniform(40, 65)); l = R.uniform(22, 34)
        x0, y0 = cx + ux * t, cy + uy * t; capsula(x0, y0, x0 + math.cos(b) * l, y0 + math.sin(b) * l, 4, R.choice(((58, 82, 44), (72, 96, 52), (48, 70, 38))))

color.resize((640, 640), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.0, 50, 2)).save(os.path.join(DEST, 'paella_arroz.jpg'), quality=88)
print('arroz de la paella en', DEST)
