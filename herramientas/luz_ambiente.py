"""Sube la luz ambiental de un interior en la luz ya horneada (Sergio, 12/12/2026: «sube la luz ambiental dentro del
estudio, se ve muy oscuro ahí»).

Va entre el horneado y su aplicación (herramientas/hornear_luz.sh). Multiplica por un factor la luz horneada (cielo y
rebotes) de lo que queda dentro de la caja del interior: paredes, suelo y techo. Se decide texel a texel, por su
posición en la casa, no por pieza: el suelo y el techo son piezas que siguen fuera del estudio. Pasada la cara
interior de un muro el factor baja a 1 en el ancho de la rampa, para que el umbral de la entrada y las jambas de las
ventanas no enseñen un corte; fuera no cambia nada. Las sondas no se tocan: lo que toma su luz de ellas (cuadros,
muebles) la sube con el mismo factor en la web (`ambientBoost` en estudio3d/motor/luz.js) y la exposición se sigue
calculando con la luz sin subir. Los datos están en `interior_estudio` de herramientas/sol.json. Guarda el original de
cada página (…_sin_ambiente.npy) y parte siempre de él: se puede repetir con otro factor sin volver a hornear.
Uso: python3 luz_ambiente.py carpeta_del_horneado sol.json
"""
import sys, os, json
import numpy as np

carpeta, sol = sys.argv[1:3]
z = json.load(open(sol)).get('interior_estudio')
if not z or float(z.get('ambiente', 1)) == 1: print('ambiente: sin cambios'); sys.exit()
(x0, y0, x1, y1), alto, k = z['caja'], z['alto'], float(z['ambiente'])
rO, rS, rE, rN = z['rampa']; TOL, RZ = .02, .05   # la misma cuenta que ambientBoost en motor/luz.js

def factor(P):
    """Factor de cada punto (Blender, metros): k dentro de la caja, 1 a una rampa de distancia de sus caras."""
    x, y, h = P[..., 0], P[..., 1], P[..., 2]
    ux = np.maximum(np.maximum((x0 - TOL - x)/rO, (x - x1 - TOL)/rE), 0)
    uy = np.maximum(np.maximum((y0 - TOL - y)/rS, (y - y1 - TOL)/rN), 0)
    uz = np.maximum(np.maximum((-TOL - h)/RZ, (h - alto - TOL)/RZ), 0)
    t = np.minimum(1, np.sqrt(ux*ux + uy*uy + uz*uz))
    return 1 + (k - 1)*(1 - t*t*(3 - 2*t))

D = np.load(f'{carpeta}/escena.npz'); plan = json.load(open(f'{carpeta}/plan.json')); S, n = plan['atlas'], plan['atlases']
P = D['obj_P'][D['obj_I']].astype(np.float64); UV = D['obj_UV'].reshape(-1, 3, 2).astype(np.float64)*S; A = D['obj_A']
F = np.ones((n, S, S), np.float32); visto = np.zeros((n, S, S), bool)
# Solo los triángulos cuya caja toca la del interior con su rampa. Se mira la caja y no los vértices: el techo y el
# suelo son triángulos enormes que cubren el estudio con los tres vértices fuera.
lo = np.array([x0 - TOL - rO, y0 - TOL - rS, -TOL - RZ]); hi = np.array([x1 + TOL + rE, y1 + TOL + rN, alto + TOL + RZ])
for t in np.nonzero(((P.min(1) <= hi) & (P.max(1) >= lo)).all(1))[0]:
    (ax, ay), (bx, by), (cx, cy) = UV[t]; area = (bx - ax)*(cy - ay) - (cx - ax)*(by - ay)
    if abs(area) < 1e-9: continue
    j0, j1 = max(0, int(min(ax, bx, cx)) - 1), min(S, int(max(ax, bx, cx)) + 2)
    i0, i1 = max(0, int(min(ay, by, cy)) - 1), min(S, int(max(ay, by, cy)) + 2)
    X, Y = np.meshgrid(np.arange(j0, j1) + .5, np.arange(i0, i1) + .5)   # centro de cada texel; fila = v, como el .npy
    w1 = ((X - ax)*(cy - ay) - (cx - ax)*(Y - ay))/area; w2 = ((bx - ax)*(Y - ay) - (X - ax)*(by - ay))/area; w0 = 1 - w1 - w2
    dentro = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
    if not dentro.any(): continue
    pos = w0[..., None]*P[t, 0] + w1[..., None]*P[t, 1] + w2[..., None]*P[t, 2]
    f = factor(pos); zona = F[A[t], i0:i1, j0:j1]; v = visto[A[t], i0:i1, j0:j1]
    zona[dentro] = f[dentro]; v[dentro] = True
# Margen de las cartas (lo que el filtrado toma del borde): 4 px con el factor de su vecino ya resuelto.
for _ in range(4):
    Fp = np.pad(F, ((0, 0), (1, 1), (1, 1)), mode='edge'); Vp = np.pad(visto, ((0, 0), (1, 1), (1, 1)))
    suma = np.zeros_like(F); cuenta = np.zeros(F.shape, np.int32)
    for di, dj in ((0, 1), (2, 1), (1, 0), (1, 2)):
        vec = Vp[:, di:di+S, dj:dj+S]; suma += np.where(vec, Fp[:, di:di+S, dj:dj+S], 0); cuenta += vec
    nuevo = ~visto & (cuenta > 0); F[nuevo] = suma[nuevo]/cuenta[nuevo]; visto |= nuevo

for a in range(n):
    for nombre in (f'L{a}.npy', f'L{a}_limpio.npy'):
        ruta = f'{carpeta}/{nombre}'
        if not os.path.exists(ruta): continue
        copia = ruta.replace('.npy', '_sin_ambiente.npy')
        if not os.path.exists(copia): np.save(copia, np.load(ruta))
        L = np.load(copia); L *= F[a][..., None]; np.save(ruta, L)
print(json.dumps({'ambiente': k, 'texeles_subidos': int((F > 1.01).sum()), 'texeles_al_tope': int((F > k - .01).sum()), 'm2_subidos': round(float((F > 1.01).sum())*plan['texel']**2, 1)}))
