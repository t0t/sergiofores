"""Saca del .blend de la web las plantas del patio que se quedan, una por especie, cada una en su sitio y con su malla
entera (Sergio, 13/12/2026: «las plantas no se ven realistas, tienen las mallas destrozadas, elimina las plantas
duplicadas y, las que queden, dales un mesh más completo, optimizado pero correcto»).

Filodendro, strelitzias y colocasia estaban reducidas en el propio .blend a 4.000 caras, con las hojas hechas trizas:
se toma su modelo original (57.000 triángulos) y se coloca con la matriz de la planta que se queda. Cordyline,
palmito, lentisco y hojas largas ya están enteras en el .blend. No guarda el .blend: solo exporta.

Uso: Blender -b modelo/casa-web.blend --python herramientas/plantas_blend.py -- salida.glb informe.json
"""
import bpy, sys, json, os
from math import pi
from mathutils import Vector, Matrix, kdtree

sal, inf = sys.argv[sys.argv.index('--') + 1:][:2]
ORIGEN = os.environ.get('PLANTAS_ORIGEN', '/Users/a01234/CEREBRO-DIGITAL/2/CASAS/casa-almadrava-blanes/propuesta-qart/modelos/patio-%s-modelo3d-20261206-01.glb')
# especie: (planta del .blend que se queda, modelo original si el del .blend está reducido)
QUEDAN = {
    'colocasia': ('colocasia_black_magic_patio_1_web', 'colocasia-black-magic'),
    'filodendro': ('filodendro_selloum_patio_2_web', 'filodendro-selloum'),
    'strelitzia_nicolai': ('strelitzia_nicolai_patio_1_web', 'strelitzia-nicolai'),
    'strelitzia_reginae': ('strelitzia_reginae_terraza_1_web', 'strelitzia-reginae'),
    'cordyline': ('cordyline_red_star_patio_02', None),
    # el palmito no viaja (Sergio, 13/12/2026: «elimina la planta que hay en medio de la puerta de entrada»)
    'lentisco': ('mata_lentisco_patio_01', None),
    'hojas_largas': ('planta_hojas_largas_04', None),
}
# Plantas que la web pone en otro sitio: metros en x e y (Blender) desde donde están en el .blend y giro en planta
# (grados, sobre su pie).
# Sergio, 13/12/2026: «reubica las plantas del lado este del patio en otro lugar y en esa pared cuelga 2 o 3 cuadros»:
# la strelitzia nicolai pasa del muro este al parterre de la entrada, contra el machón de hiedra que hay entre la
# entrada de la galería y la pantalla (girada para que su abanico siga ese muro); la cordyline, a la esquina
# suroeste, junto al filodendro. En el lado este no cabe sin tapar un cuadro o la corredera de corten.
MOVER = {'strelitzia_nicolai': (-6.805, -0.65, -90), 'cordyline': (-10.2, -1.9, 0)}
sc = bpy.context.scene; informe = {}; fuera = []

def caja(puntos):
    ps = list(puntos); return [round(min(p[k] for p in ps), 3) for k in range(3)] + [round(max(p[k] for p in ps), 3) for k in range(3)]

def encaje(reducida, entera, m0):
    """Matriz que lleva el modelo original al sitio de la malla reducida del .blend, que es él mismo escalado, con el
    origen en la base y quizá girado en planta: se prueba cada cuarto de vuelta, se ajusta caja con caja y se queda
    el giro que deja los vértices reducidos más cerca de los originales."""
    a = caja(v.co for v in reducida.vertices); mejor = None
    muestra = [v.co for v in reducida.vertices][::max(1, len(reducida.vertices) // 600)]
    for cuarto in range(4):
        g = Matrix.Rotation(cuarto * pi / 2, 4, 'Z') @ m0; b = caja(g @ v.co for v in entera.vertices)
        e = sum((a[k + 3] - a[k]) / (b[k + 3] - b[k]) for k in range(3)) / 3
        t = Vector(((a[k] + a[k + 3]) / 2 - e * (b[k] + b[k + 3]) / 2 for k in range(3)))
        m = Matrix.Translation(t) @ Matrix.Scale(e, 4) @ g
        kd = kdtree.KDTree(len(entera.vertices))
        for i, v in enumerate(entera.vertices): kd.insert(m @ v.co, i)
        kd.balance(); dist = sum(kd.find(p)[2] for p in muestra) / len(muestra)
        if mejor is None or dist < mejor[1]: mejor = (m, dist, cuarto * 90)
    return mejor[0], round(mejor[1], 4), mejor[2]

for especie, (nombre, original) in QUEDAN.items():
    o = bpy.data.objects[nombre]; dato = {'sitio': nombre, 'caras_blend': len(o.data.polygons)}
    if original:
        antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=ORIGEN % original)
        nuevos = [x for x in bpy.data.objects if x not in antes]; mallas = [x for x in nuevos if x.type == 'MESH']
        assert len(mallas) == 1, f'{original}: se esperaba una malla'
        d = mallas[0]; local, dato['desajuste_m'], dato['giro'] = encaje(o.data, d.data, d.matrix_world.copy())
        assert dato['desajuste_m'] < .012 * o.dimensions.z / max(o.scale.z, 1e-6), f'{especie}: el original no casa con la malla del .blend'
        d.parent = None; d.matrix_world = o.matrix_world @ local
        fuera += [x for x in nuevos if x is not d]
    else:
        d = o.copy(); sc.collection.objects.link(d)
    if especie in MOVER:
        dx, dy, giro = MOVER[especie]; pie = Matrix.Translation(o.matrix_world.translation)
        d.matrix_world = Matrix.Translation((dx, dy, 0)) @ pie @ Matrix.Rotation(giro * pi / 180, 4, 'Z') @ pie.inverted() @ d.matrix_world
    d.name = 'planta_web_' + especie; d.hide_viewport = False; d.hide_render = False; d.hide_set(False)
    dato['caras'] = len(d.data.polygons); dato['posicion'] = [round(x, 3) for x in d.matrix_world.translation]; dato['escala'] = [round(x, 3) for x in o.matrix_world.to_scale()]
    dato['materiales'] = [m.name for m in d.data.materials if m]; informe[especie] = dato

for x in bpy.data.objects:   # también lo oculto que el .blend guardó seleccionado: select_all no lo alcanza
    try: x.select_set(False)
    except RuntimeError: pass
for especie in QUEDAN: bpy.data.objects['planta_web_' + especie].select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects['planta_web_colocasia']
bpy.ops.export_scene.gltf(filepath=sal, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_animations=False, export_extras=False, export_cameras=False, export_lights=False)
json.dump(informe, open(inf, 'w'), ensure_ascii=False, indent=1); print('JSON' + json.dumps(informe))
