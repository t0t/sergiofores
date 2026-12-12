"""Cambios de geometría que solo lleva la web, sobre su propio .blend (modelo/casa-web.blend).

Sergio, 12/12/2026: «modifica la geometría del modelo 3d de la web (solo la web). Quiero que todos los ventanales
sean muro, excepto las ventanas y puerta principal de entrada al estudio. También elimina la piscina, quiero un suelo
todo de grava en web siempre. Y quita las 2 viseras de lamas cortén que no soportan las sillas colgantes». Y: «deberías
tener un blender para el juego, otro distinto para la web y otro distinto para el proyecto de arquitectura».

- Ventanales a muro: cada hueco se cierra con un paño `muro_web_<hueco>` de hormigón impreso, de 30 cm, sobre la
  planta del cabecero del ventanal y de su alféizar al techo; vidrios, marcos, jambas y carriles se ocultan.
  Quedan como están los dos huecos del estudio al patio, su ventana sur y las dos hojas de la entrada.
- Piscina: se ocultan agua, vaso, fondo, borde y playa, y el suelo de grava del patio deja de llevar su hueco.
- Visera: se ocultan las lamas 2 y 3; queda la 1, de la que cuelgan los dos sillones.
Nada se borra: lo que sale se oculta (visor y render) y lleva la propiedad `oculto_en_web`. Se puede repetir.
Uso: Blender --factory-startup -b modelo/casa-web.blend --python herramientas/modelo_web.py   (guarda el archivo)
"""
import bpy, bmesh, re, json
from mathutils import Vector

sc = bpy.data.scenes['CASA_ALMADRAVA']; vl = sc.view_layers['ViewLayer']
GROSOR, TECHO = .30, 2.5
NO = re.compile(r'^(celosia_|jardin_|meseta_|rejilla_|planta_|dintel_|antepecho_|mueble_|relleno_|muro_web_)')
# hueco: (lo que se oculta, cabeceros sobre cuya planta se levanta el paño)
HUECOS = {
 'patio_norte': (r'^(hoja_corredera_patio_(oeste|este)|hoja_fija_patio_\d+|cabecero_ventanal_patio|jamba_ventanal_patio_oeste|carril_ventanal_patio_(exterior|interior))$', ['cabecero_ventanal_patio']),
 'dormitorio_norte': (r'(ventanal_dormitorio_norte|hoja_corredera_dormitorio_patio)$|(ventanal_dormitorio_norte|hoja_corredera_dormitorio_patio)_\d$', ['marco_superior_ventanal_dormitorio_norte']),
 'dormitorio_sur': (r'ventanal_dormitorio_sur', ['marco_superior_ventanal_dormitorio_sur']),
 'estudio_noelia_esquina': (r'ventanal_estudio_noelia_esquina', ['marco_superior_ventanal_estudio_noelia_esquina_norte', 'marco_superior_ventanal_estudio_noelia_esquina_este']),
 'estudio_noelia_alto': (r'ventanal_horizontal_estudio_noelia', ['marco_superior_ventanal_horizontal_estudio_noelia']),
 'dormitorio_principal': (r'ventanal_dormitorio_principal', ['marco_superior_ventanal_dormitorio_principal']),
 'corredera_patio_4': (r'corredera_patio_4', ['marco_superior_corredera_patio_4']),
 'bano_principal': (r'ventanal_bano_principal', ['marco_superior_ventanal_bano_principal']),
 'recibidor_jardin': (r'ventanal_recibidor_jardin', ['marco_superior_ventanal_recibidor_jardin']),
 'norte_salon': (r'ventanal_norte_salon', ['marco_superior_ventanal_norte_salon']),
 'cocina': (r'ventana_cocina', ['marco_superior_ventana_cocina']),
 'distribuidor_oeste': (r'(ventanal|puerta)_distribuidor_oeste|montante_esquina_ventanales_distribuidor', ['marco_superior_ventanal_distribuidor_oeste', 'marco_superior_puerta_distribuidor_oeste']),
 'distribuidor_patio_servicio': (r'ventanal_distribuidor_patio_servicio', ['marco_superior_ventanal_distribuidor_patio_servicio']),
 'esquina_lavanderia': (r'ventanal_estrecho_esquina_lavanderia', ['marco_superior_ventanal_estrecho_esquina_lavanderia']),
 'bano_juvenil': (r'ventana_bano_juvenil', ['marco_superior_ventana_bano_juvenil']),
}
PISCINA = re.compile(r'^(agua_piscina|vaso_piscina|fondo_piscina|borde_piscina|playa_piscina_norte)$')
LAMAS = ['visera_lama_2', 'visera_lama_3']

def caja(o):
    p = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return Vector((min(q.x for q in p), min(q.y for q in p), min(q.z for q in p))), Vector((max(q.x for q in p), max(q.y for q in p), max(q.z for q in p)))
def ocultar(o, motivo):
    o.hide_viewport = True; o.hide_render = True; o['oculto_en_web'] = motivo
def visible(o): return o.name in vl.objects and o.visible_get(view_layer=vl)

informe = {'muros': {}, 'ocultos': {}}
for o in bpy.data.objects:   # se parte siempre de cero: lo que una pasada anterior ocultó vuelve a verse
    if o.get('oculto_en_web'): o.hide_viewport = False; o.hide_render = False; del o['oculto_en_web']
bpy.context.view_layer.update()
hormigon = bpy.data.materials['hormigon_impreso']
for hueco, (patron, cabeceros) in HUECOS.items():
    grupo = [o for o in sc.objects if re.search(patron, o.name) and not NO.match(o.name) and visible(o)]
    if not grupo: informe['muros'][hueco] = 'sin piezas'; continue
    z0 = max(0.0, round(min(caja(o)[0].z for o in grupo), 2)); z0 = 0.0 if z0 < .06 else z0
    for k, nombre in enumerate(cabeceros):
        cab = bpy.data.objects[nombre]
        # Planta del cabecero: su cara de abajo es un rectángulo (también en los muros oblicuos).
        zs = sorted({round((cab.matrix_world @ v.co).z, 4) for v in cab.data.vertices})
        pts = [cab.matrix_world @ v.co for v in cab.data.vertices if abs((cab.matrix_world @ v.co).z - zs[0]) < 1e-3]
        pts = [Vector((p.x, p.y)) for p in pts]; c = sum(pts, Vector((0, 0)))/len(pts)
        a = max(pts, key=lambda p: (p - pts[0]).length); u = (a - pts[0])
        # el lado largo: de los dos vecinos de pts[0], el más lejano que no sea la diagonal
        otros = sorted(pts[1:], key=lambda p: (p - pts[0]).length); u = (otros[-2] - pts[0]) if len(otros) >= 3 else u
        largo = u.length; u.normalize(); n = Vector((-u.y, u.x))
        nombre_muro = f'muro_web_{hueco}' + (f'_{k+1}' if len(cabeceros) > 1 else '')
        viejo = bpy.data.objects.get(nombre_muro)
        if viejo: bpy.data.meshes.remove(viejo.data)
        bm = bmesh.new(); vs = []
        for z in (z0, TECHO):
            for su, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = c + u*su*largo/2 + n*sn*GROSOR/2; vs.append(bm.verts.new((q.x, q.y, z)))
        for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(nombre_muro); bm.to_mesh(me); bm.free(); me.materials.append(hormigon)
        ob = bpy.data.objects.new(nombre_muro, me); ob.show_in_front = True; ob['solo_web'] = 'paño que cierra un ventanal (Sergio, 12/12/2026)'
        (cab.users_collection[0] if cab.users_collection else sc.collection).objects.link(ob)
        informe['muros'][nombre_muro] = {'largo': round(largo, 2), 'de_z': z0, 'centro': [round(c.x, 2), round(c.y, 2)]}
    for o in grupo: ocultar(o, f'ventanal a muro: {hueco}')
    informe['ocultos'][hueco] = sorted(o.name for o in grupo)

piscina = [o for o in sc.objects if PISCINA.match(o.name)]
for o in piscina: ocultar(o, 'sin piscina')
informe['ocultos']['piscina'] = sorted(o.name for o in piscina)
suelo = bpy.data.objects['suelo_patio']; md = suelo.modifiers.get('hueco_borde_piscina')
if md: md.show_viewport = False; md.show_render = False; suelo['hueco_piscina_apagado_en_web'] = True
# La malla del suelo de grava trae el hueco de la piscina ya cortado: se tapa con una losa de grava propia bajo la
# huella del borde de la piscina, 4 mm por debajo del suelo (donde ya hay grava queda tapada; no hay caras a ras).
viejo = bpy.data.objects.get('suelo_web_grava_piscina')
if viejo: bpy.data.meshes.remove(viejo.data)
(bx0, by0, _), (bx1, by1, _) = caja(bpy.data.objects['borde_piscina']); zt = caja(suelo)[1].z - .004
bm = bmesh.new(); vs = [bm.verts.new(q) for q in ((bx0 - .05, by0 - .05, zt), (bx1 + .05, by0 - .05, zt), (bx1 + .05, by1 + .05, zt), (bx0 - .05, by1 + .05, zt))]; bm.faces.new(vs)
me = bpy.data.meshes.new('suelo_web_grava_piscina'); bm.to_mesh(me); bm.free(); me.materials.append(bpy.data.materials['grava_patio_piedra_natural'])
ob = bpy.data.objects.new('suelo_web_grava_piscina', me); ob.show_in_front = True; ob['solo_web'] = 'grava donde estaba la piscina (Sergio, 12/12/2026)'
suelo.users_collection[0].objects.link(ob)
informe['grava_piscina'] = {'m2': round(me.polygons[0].area, 1), 'z': round(zt, 3), 'normal_z': round(me.polygons[0].normal.z, 1)}
for n in LAMAS: ocultar(bpy.data.objects[n], 'visera: lama que no sostiene los sillones')
informe['ocultos']['visera'] = LAMAS

# Lo que quedaba dentro del vaso (focos, escalera): se lista para decidir, no se toca.
lo, hi = Vector((-2.2, -1.1, -1.4)), Vector((6.3, 4.2, -.02))
bpy.context.view_layer.update()
informe['dentro_del_vaso'] = sorted(o.name for o in sc.objects if visible(o) and o.type in ('MESH', 'CURVE', 'LIGHT') and all(lo[i] <= caja(o)[0][i] and caja(o)[1][i] <= hi[i] for i in range(3)))
print('JSON' + json.dumps(informe, ensure_ascii=False))
bpy.ops.wm.save_mainfile()
