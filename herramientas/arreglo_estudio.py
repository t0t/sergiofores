"""Arreglo del estudio para la web, sobre el modelo del tour (del que solo se lee) y antes de hornear la luz.

Sergio, 11/12/2026: «reemplaza el sofá stressless por un taburete y quita los papeles o lienzos que hay sobre el
suelo, mueve y coloca los cuadros que no están colgados dentro de la zona húmeda. Elimina las mesas de ruedas que
estén repetidas, con una o dos mesas con sus elementos de pintura […] es suficiente».

- Butaca fuera; en su rincón, uno de los taburetes de la cocina (pieza del propio modelo; la cocina no viaja).
- Fuera el lienzo en proceso y la tela de protección del suelo. El rollo de lino pasa al cuarto de las bobinas.
- Los cinco cuadros apoyados en el suelo pasan a la zona húmeda, en una pila apoyada en el tabique oeste.
- De las cuatro mesas de ruedas quedan dos, juntas bajo el ventanal, con todo lo que llevan encima.
Solo cambia nodos (se quita la malla o se recoloca); los índices de nodo no se mueven. Coordenadas de Blender.
Uso: python3 herramientas/arreglo_estudio.py casa.glb salida.glb informe.json
"""
import sys, json, struct
import numpy as np

entrada, salida, informe = sys.argv[1:4]
raw = open(entrada, 'rb').read(); nj = struct.unpack_from('<I', raw, 12)[0]
J = json.loads(raw[20:20 + nj]); resto = raw[20 + nj:]; bin0 = 20 + nj + 8
N = J['nodes']; padre = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])   # glTF (Y arriba) -> Blender (Z arriba)
TIPO = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}

def local(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    x, y, z, w = n.get('rotation', [0, 0, 0, 1]); m = np.eye(4)
    m[:3, :3] = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]) * np.array(n.get('scale', [1, 1, 1]))
    m[:3, 3] = n.get('translation', [0, 0, 0]); return m
def mundo(i): return (mundo(padre[i]) if i in padre else np.eye(4)) @ local(N[i])
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; dt = np.dtype(TIPO[a['componentType']])
    paso = v.get('byteStride', dt.itemsize * w); o = bin0 + v.get('byteOffset', 0) + a.get('byteOffset', 0)
    if paso == dt.itemsize * w: return np.frombuffer(raw, dt, a['count'] * w, o).reshape(-1, w)
    return np.array([np.frombuffer(raw, dt, w, o + k * paso) for k in range(a['count'])])
def puntos(i):   # vértices en Blender, por primitiva
    Wb = C @ mundo(i); out = []
    for p in J['meshes'][N[i]['mesh']]['primitives']:
        P = acc(p['attributes']['POSITION']).astype(float); I = acc(p['indices']).reshape(-1, 3) if 'indices' in p else np.arange(len(P)).reshape(-1, 3)
        out.append(((np.c_[P, np.ones(len(P))] @ Wb.T)[:, :3], I, J['materials'][p['material']]['name'] if 'material' in p else ''))
    return out
def caja(i): P = np.vstack([p for p, _, _ in puntos(i)]); return P.min(0), P.max(0)

con_malla = [i for i, n in enumerate(N) if 'mesh' in n]
cajas = {i: caja(i) for i in con_malla}
def uno(nombre):
    r = [i for i in con_malla if N[i].get('name') == nombre]; assert len(r) == 1, (nombre, len(r)); return r[0]
def gemelos(i):   # copias exactas encima (las «GN Instance» del modelo)
    lo, hi = cajas[i]; return [k for k in con_malla if k != i and np.abs(cajas[k][0] - lo).max() < .003 and np.abs(cajas[k][1] - hi).max() < .003]

quitados, movidos = {}, {}
def quitar(i, por):
    for k in [i] + gemelos(i):
        if 'mesh' in N[k]: quitados[k] = (N[k].get('name', ''), por); del N[k]['mesh']
def mover(i, T):   # T: 4x4 en Blender, sobre la pose actual
    for k in [i] + gemelos(i):
        L = np.linalg.inv(mundo(padre[k]) if k in padre else np.eye(4)) @ np.linalg.inv(C) @ T @ C @ mundo(k)
        n = N[k]; antes = [v.round(3).tolist() for v in cajas[k]]
        for c in ('translation', 'rotation', 'scale', 'matrix'): n.pop(c, None)
        n['matrix'] = [float(v) for v in L.T.ravel()]
        cajas[k] = caja(k); movidos[n.get('name', str(k))] = {'antes': antes, 'despues': [v.round(3).tolist() for v in cajas[k]]}

def tras(v): m = np.eye(4); m[:3, 3] = v; return m
def giro(R, c): m = np.eye(4); m[:3, :3] = R; m[:3, 3] = np.asarray(c) - R @ np.asarray(c); return m
def marco(i):   # cara pintada: normal hacia fuera, «arriba» dentro del plano
    n = np.zeros(3)
    for P, I, mat in puntos(i):
        if mat.startswith('cuadro_cc_'): n += np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]).sum(0)
    assert np.linalg.norm(n) > .5, N[i].get('name'); n /= np.linalg.norm(n)
    if np.linalg.det((C @ mundo(i))[:3, :3]) < 0: n = -n
    u = np.array([0, 0, 1.]) - n[2] * n; u /= np.linalg.norm(u); return np.c_[n, u, np.cross(n, u)]

# 1. Butaca y telas del suelo.
for nombre in ('butaca_stressless_estudio_sergio', 'lienzo_lino_en_proceso_estudio_sergio', 'tela_proteccion_suelo_estudio_sergio'): quitar(uno(nombre), 'suelo despejado')

# 2. Mesas de ruedas: quedan la 01 y la 03 (juntas, bajo el ventanal, con el portátil). Con cada mesa se va lo que lleva.
for nombre in ('mesa_trabajo_estudio_sergio_02', 'mesa_trabajo_estudio_sergio_04'):
    m = uno(nombre); lo, hi = cajas[m]
    encima = [k for k in con_malla if k != m and 'mesh' in N[k] and (lo[:2] <= (cajas[k][0][:2] + cajas[k][1][:2]) / 2).all() and ((cajas[k][0][:2] + cajas[k][1][:2]) / 2 <= hi[:2]).all()
              and (cajas[k][0] >= lo - [.12, .12, .02]).all() and (cajas[k][1] <= hi + [.12, .12, .55]).all()]
    for k in [m] + encima: quitar(k, nombre)

# 3. Cuadros apoyados en el suelo -> zona húmeda (x −2,24…0,17; y −8,77…−5,75), en pila contra el tabique oeste,
#    entre la pica y el cuarto de bobinas. La pila de cuatro gira un cuarto de vuelta tal cual estaba.
PILA = [uno(n) for n in ('cuadro60_serie3_b_fachada_sergio_f3c2', 'cuadro60_lienzo_gris_rosa_fachada_sergio_f1c2', 'cuadro60_tela_amarillo_verde_fachada_sergio_f2c2', 'cuadro60_emuna_fachada_sergio_f2c1')]
lo = np.min([cajas[i][0] for i in PILA], 0); hi = np.max([cajas[i][1] for i in PILA], 0); c = (lo + hi) / 2
Rz = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.]])                      # −90° sobre la vertical: el lado del muro sur pasa al oeste
medio_x = (hi[1] - lo[1]) / 2                                            # tras el giro, el fondo de la pila queda en x
T = tras([-2.185 + medio_x - c[0], -7.20 - c[1], 0]) @ giro(Rz, c)
for i in PILA: mover(i, T)
# El quinto (estaba de pie contra el muro este) se suma a la pila, el de fuera, con la misma inclinación.
fuera = max(PILA, key=lambda i: cajas[i][1][0]); q = uno('cuadro60_oleo_azul_violeta_fachada_sergio_f2c3')
F5, Ft = marco(q), marco(fuera); R = Ft @ F5.T
cq = sum(cajas[q]) / 2; cf = sum(cajas[fuera]) / 2
mover(q, tras(cf + [.05 / Ft[0, 0], .06, 0] - cq) @ giro(R, cq))
mover(q, tras(Ft[:, 1] * (-cajas[q][0][2] / Ft[2, 1])))                 # hasta tocar el suelo, sin salir de su plano

# 4. Rollo de lino: al pie del tabique de las bobinas.
r = uno('rollo_lino_crudo_estudio_sergio'); lo, hi = cajas[r]
mover(r, tras([-1.25 - (lo[0] + hi[0]) / 2, -5.80 - hi[1], 0]))

# 5. Taburete en el rincón de la butaca.
t = uno('taburete_cocina_1'); lo, hi = cajas[t]
mover(t, tras([5.02 - (lo[0] + hi[0]) / 2, -7.92 - (lo[1] + hi[1]) / 2, -lo[2]]))

cab = json.dumps(J, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
with open(salida, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(cab) + len(resto))); f.write(struct.pack('<II', len(cab), 0x4E4F534A)); f.write(cab); f.write(resto)
json.dump({'quitados': sorted(f'{n} ({por})' for n, por in quitados.values()), 'movidos': movidos}, open(informe, 'w'), ensure_ascii=False, indent=1)
print(f'arreglo: {len(quitados)} piezas fuera, {len(movidos)} recolocadas')
