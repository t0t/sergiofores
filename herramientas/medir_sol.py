"""Cuánto sol entra en el estudio según la altura del sol, para un acimut dado (grados desde el norte, hacia el este).

Lanza rayos hacia el sol desde una rejilla de puntos del suelo y de las paredes del estudio, sobre la escena de
horneado (escena.npz, la de hornear_luz.sh, en coordenadas de Blender), y cuenta los que llegan sin tropezar.
Uso: python3 herramientas/medir_sol.py escena.npz [acimut=180] [desde=8] [hasta=60] [paso=2]
"""
import sys
import numpy as np

D = np.load(sys.argv[1]); acimut = float(sys.argv[2]) if len(sys.argv) > 2 else 180.0
desde, hasta, paso = (float(sys.argv[k]) if len(sys.argv) > k else v for k, v in ((3, 8), (4, 60), (5, 2)))
T = np.vstack([D['ocl_P'][D['ocl_I']], D['obj_P'][D['obj_I']]]).astype(np.float64)       # (n, 3, 3)
SALA = dict(x0=-2.39, x1=5.81, y0=-8.77, y1=-4.65, z1=2.5)                                 # estudio de Sergio, cara interior
g = lambda a, b, p=.15: np.arange(a + p / 2, b, p)
suelo = np.array([(x, y, .03) for x in g(SALA['x0'], SALA['x1']) for y in g(SALA['y0'], SALA['y1'])])
paredes = np.array([(x, y, z) for z in g(0, SALA['z1']) for x, y in
                    [(x, SALA['y1'] - .03) for x in g(SALA['x0'], SALA['x1'])] + [(x, SALA['y0'] + .03) for x in g(SALA['x0'], SALA['x1'])] +
                    [(SALA['x1'] - .03, y) for y in g(SALA['y0'], SALA['y1'])] + [(SALA['x0'] + .18, y) for y in g(SALA['y0'], SALA['y1'])]])

def libres(P, d):
    """True donde el rayo P + t·d (t > 2 cm) no toca ningún triángulo."""
    lo, hi = T.min(1), T.max(1); fin = P + d * 80; a, b = np.minimum(P.min(0), fin.min(0)) - .1, np.maximum(P.max(0), fin.max(0)) + .1
    S = T[((hi >= a) & (lo <= b)).all(1)]
    v0, e1, e2 = S[:, 0], S[:, 1] - S[:, 0], S[:, 2] - S[:, 0]; h = np.cross(d, e2); det = (e1 * h).sum(1)
    ok = np.abs(det) > 1e-12; v0, e1, e2, h, inv = v0[ok], e1[ok], e2[ok], h[ok], 1 / det[ok]
    out = np.ones(len(P), bool)
    for i in range(0, len(P), 256):
        s = P[i:i + 256, None, :] - v0[None]; u = (s * h[None]).sum(2) * inv
        q = np.cross(s, e1[None]); v = (q @ d) * inv; t = (q * e2[None]).sum(2) * inv
        out[i:i + 256] = ~((u >= 0) & (v >= 0) & (u + v <= 1) & (t > .02)).any(1)
    return out

az = np.radians(acimut); print(f'acimut {acimut:g}° · puntos: suelo {len(suelo)}, paredes {len(paredes)} (0,0225 m² cada uno)')
for alt in np.arange(desde, hasta + .01, paso):
    e = np.radians(alt); d = np.array([np.sin(az) * np.cos(e), np.cos(az) * np.cos(e), np.sin(e)])
    s, p = libres(suelo, d), libres(paredes, d)
    # Flujo: lo que recibe cada punto pesa por el coseno con su superficie (suelo: sen altura; paredes: aprox. cos).
    print(f'altura {alt:4.0f}°  suelo {s.sum():4d}  paredes {p.sum():4d}  total {s.sum() + p.sum():4d}  m² {0.0225 * (s.sum() + p.sum()):5.2f}  flujo {0.0225 * (s.sum() * np.sin(e) + p.sum() * np.cos(e)):5.2f}')
