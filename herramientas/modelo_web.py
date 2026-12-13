"""Cambios de geometría que solo lleva la web, sobre su propio .blend (modelo/casa-web.blend).

Sergio, 12/12/2026: «modifica la geometría del modelo 3d de la web (solo la web). Quiero que todos los ventanales
sean muro, excepto las ventanas y puerta principal de entrada al estudio. También elimina la piscina, quiero un suelo
todo de grava en web siempre. Y quita las 2 viseras de lamas cortén que no soportan las sillas colgantes». Y: «deberías
tener un blender para el juego, otro distinto para la web y otro distinto para el proyecto de arquitectura».

- Ventanales a muro: cada hueco se cierra con un paño `muro_web_<hueco>` de hormigón impreso, de 30 cm, sobre la
  planta del cabecero del ventanal y de su alféizar al techo; vidrios, marcos, jambas y carriles se ocultan.
  Quedan como están los dos huecos del estudio al patio, su ventana sur y las dos hojas de la entrada.
- Piscina: se ocultan agua, vaso, fondo, borde y playa, y el suelo de grava del patio deja de llevar su hueco.
- Visera y sillones colgantes: fuera. Primero salieron las lamas 2 y 3; después (Sergio, 12/12/2026: «quita las 2
  butacas colgantes y la lamina corten de la visera y ahi cuelga mas cuadros») la lama 1 y los dos sillones con sus
  cadenas y argollas. En ese tramo del muro norte del patio siguen los cuadros de la exposición.
Nada se borra: lo que sale se oculta (visor y render) y lleva la propiedad `oculto_en_web`. Se puede repetir.

Sergio, 12/12/2026: «cuelga los cuadros que tenemos guardados en las paredes del patio, será una exposición» y «mejora
la definición y realismo de las geometrías más importantes, por ejemplo la paella, los cuadros y las plantas. Procura
no pasarte de peso».

- Paredes del patio enrasadas: una piel `piel_web_patio_<muro>` por muro ciego (norte, oeste, este), del suelo a la
  coronación del peto, sin escalones ni juntas.
- Ventanal sur del estudio: sin sus láminas de cortén; el hueco es de la pantalla de información.
- Exposición: los lienzos del bastidor del almacén de obras del sótano se cuelgan en los muros oeste y norte del
  patio (`EXPO`), con el centro a 1,55 m y a 6 mm de la cara del muro, que se busca con rayos. Uno por imagen: los
  dos que repiten imagen se quedan en el almacén. Lo anterior de cada lienzo queda en `matriz_antes_exposicion` y
  `oculto_antes_exposicion`.
- Plantas del patio: de filodendros, strelitzias y colocasia (las de hoja grande) se hace una copia `<planta>_web`
  con una copia de su malla y de su material (`…_web`); la original se oculta. Con nombres que el tour no conoce, su
  cadena las trata como escaneadas: viajan con su malla entera, sus UV y su imagen (reducida a `LADO_PLANTA`), sin
  relieve ni rugosidad pintados, que pesan más de lo que dan en una hoja. Con el nombre de siempre heredarían el
  material de baldosa repetida que el tour les tiene asignado por objeto.
- Paella: el arroz lleva UV desde arriba y su textura (herramientas/textura_paella.py); bandeja y asas, acero propio
  (`MAT_acero_paella_web`, que la web pinta como metal: herramientas/meta_web.py) y un cordón en el borde.
- Enredadera del muro del estudio al patio: hojas enteras. De las ~40.000 hojas del modelo se toma una de cada
  siete, algo mayor, como pentágono con su textura (herramientas/textura_hiedra.py), en piezas de 2.000 hojas
  (`enredadera_web_muro_norte_estudio_<n>`); la original se oculta. Así la cadena no la deshace en triángulos sueltos.
Los materiales puestos en un objeto (paella) se anotan en `materiales_antes_web`; las piezas nuevas llevan `solo_web`.
Uso: Blender --factory-startup -b modelo/casa-web.blend --python herramientas/modelo_web.py   (guarda el archivo;
con SIN_GUARDAR=1 solo informa)
"""
import bpy, bmesh, re, json, os, math, subprocess
from mathutils import Vector, Matrix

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
LAMAS = ['visera_lama_1', 'visera_lama_2', 'visera_lama_3']
CELOSIA_SUR = 'celosia_ventanal_sur_estudio_sergio'
SILLONES = re.compile(r'^(silla|cadena_silla|argolla_silla)_huevo_mimbre_patio(_02)?$')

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
# Suelo del patio limpio (Sergio, 13/12/2026: «línea extraña de 3d en el suelo del muro norte… meshes limpios por favor,
# si una superficie es un plano ¿por qué hay más puntos y vértices de los mínimos imprescindibles?»). La malla del suelo
# de grava traía el hueco de la piscina cortado y se tapaba con una losa 4 mm más baja: se veía su contorno y, junto al
# muro norte, una franja del terreno de debajo. Ahora el suelo es una sola cara: el contorno convexo de su cara de
# arriba, sin puntos alineados de más. La malla anterior queda guardada (`malla_antes_suelo_limpio`).
viejo = bpy.data.objects.get('suelo_web_grava_piscina')
if viejo: bpy.data.meshes.remove(viejo.data)
for md in suelo.modifiers: md.show_viewport = False; md.show_render = False
if not suelo.get('malla_antes_suelo_limpio'): suelo['malla_antes_suelo_limpio'] = suelo.data.name; suelo.data.use_fake_user = True
antes = bpy.data.meshes[suelo['malla_antes_suelo_limpio']]; zt = max(v.co.z for v in antes.vertices)
arriba = [v.co.copy() for v in antes.vertices if abs(v.co.z - zt) < 1e-4]
from mathutils.geometry import convex_hull_2d
cerco = [arriba[k] for k in convex_hull_2d([q.xy for q in arriba])]
def alineado(a, b, c_): return abs((b - a).xy.cross((c_ - b).xy)) < 1e-4 * max((b - a).length * (c_ - b).length, 1e-9)
cerco = [q for k, q in enumerate(cerco) if not alineado(cerco[k - 1], q, cerco[(k + 1) % len(cerco)])]
limpia = bpy.data.meshes.get('suelo_patio_web_limpio')
if limpia: bpy.data.meshes.remove(limpia) if limpia.users == 0 else None
bm = bmesh.new(); fa = bm.faces.new([bm.verts.new((q.x, q.y, zt)) for q in cerco]); fa.normal_update()
if fa.normal.z < 0: fa.normal_flip()
limpia = bpy.data.meshes.new('suelo_patio_web_limpio'); bm.to_mesh(limpia); bm.free(); limpia.materials.append(bpy.data.materials['grava_patio_piedra_natural'])
suelo.data = limpia
informe['suelo_patio'] = {'vertices': len(limpia.vertices), 'caras': len(limpia.polygons), 'antes': [len(antes.vertices), len(antes.polygons)], 'm2': round(limpia.polygons[0].area, 1), 'z': round(zt, 3),
                          'contorno': [[round(c_, 3) for c_ in (suelo.matrix_world @ v.co)[:2]] for v in limpia.vertices]}
for n in LAMAS: ocultar(bpy.data.objects[n], 'visera de cortén: fuera')
informe['ocultos']['visera'] = LAMAS
# Láminas de cortén del ventanal sur del estudio (Sergio, 13/12/2026: «Elimina las laminas corten de ese ventanal, ya no
# las necesitamos»): el hueco lo ocupa la pantalla de información (estudio3d/panel-ventana.js).
ocultar(bpy.data.objects[CELOSIA_SUR], 'láminas de cortén del ventanal sur: fuera, ahí va la pantalla'); informe['ocultos']['celosia_sur'] = [CELOSIA_SUR]
sillones = [o for o in sc.objects if SILLONES.match(o.name)]
for o in sillones: ocultar(o, 'sillón colgante: fuera, ahí van cuadros')
informe['ocultos']['sillones'] = sorted(o.name for o in sillones)

# Lo que quedaba dentro del vaso (focos, escalera): se lista para decidir, no se toca.
lo, hi = Vector((-2.2, -1.1, -1.4)), Vector((6.3, 4.2, -.02))
bpy.context.view_layer.update()
informe['dentro_del_vaso'] = sorted(o.name for o in sc.objects if visible(o) and o.type in ('MESH', 'CURVE', 'LIGHT') and all(lo[i] <= caja(o)[0][i] and caja(o)[1][i] <= hi[i] for i in range(3)))

# ── Exposición, plantas, paella y enredadera ────────────────────────────────────────────────────────────────────
AQUI = os.path.dirname(os.path.abspath(__file__)); TEX = os.path.join(os.path.dirname(AQUI), 'modelo', 'texturas')
EXPO_Z, SEPARA = 1.55, .006
# muro: (un punto de su línea, sentido a lo largo); hacia el patio queda a la derecha de ese sentido
MUROS_EXPO = {'oeste': (Vector((-3.45, 0, 0)), Vector((0, 1, 0))), 'norte': (Vector((-3.4, 4.45, 0)), Vector((11.5, -3.3, 0)).normalized()),
              'este': (Vector((8.146, 0, 0)), Vector((0, -1, 0)))}
EXPO = [  # lienzo, muro, metros a lo largo de la línea del muro
 ('cuadro130_beraja_fachada_norte', 'oeste', 2.95),
 ('cuadro130_tela_amarillo_verde_fachada_norte', 'oeste', 0.95),
 ('cuadro130_beraja_paso_patio_dormitorio_principal', 'oeste', -1.05),
 ('cuadro60_emuna_fachada_sergio_f2c1', 'norte', 1.35),
 ('cuadro60_tela_amarillo_verde_fachada_sergio_f2c2', 'norte', 3.35),
 ('cuadro130_chartreuse_violeta_frambuesa_gris_agua_garaje', 'norte', 5.35),   # donde colgaban los sillones
 ('cuadro130_carmin_limon_cian_gris_lavanda_parking', 'norte', 7.35),
 ('cuadro_naranja_rojo_cocina', 'norte', 9.275),                               # 1,15 m: mismo hueco de 70 cm que los demás
 # Muro este (Sergio, 13/12/2026: «en esa pared cuelga 2 o 3 cuadros de 130cm, los que quepan»): caben tres en sus
 # 5,8 m (de la esquina con el muro norte a la corredera de corten), con 47,5 cm entre ellos y a los extremos.
 ('cuadro130_ceruleo_ciruela_ocre_gris_salvia_garaje', 'este', 0.02),
 ('cuadro_multicolor_recibidor', 'este', 1.795),
 ('cuadro130_miel_indigo_gris_musgo_orquidea_parking', 'este', 3.57),
]
# Paredes del patio enrasadas: muro: (un punto de su línea, sentido a lo largo, tramo en el que se mide). Hacia el patio
# queda a la derecha del sentido.
PIEL = {'norte': (Vector((-3.4, 4.45, 0)), Vector((11.5, -3.3, 0)).normalized(), (1.0, 11.5)),
        'oeste': (Vector((-3.45, 0, 0)), Vector((0, 1, 0)), (-4.0, 3.4)),
        'este': (Vector((8.146, 0, 0)), Vector((0, -1, 0)), (-0.8, 4.0))}
PIEL_DELANTE, PIEL_PETO, PIEL_Z = .010, 'peto_hueco_patio', (.3, 1.2, 2.2, 2.6, 2.8, 3.1)
NO_ES_MURO = re.compile(r'filodendro|strelitzia|colocasia|alocasia|lentisco|palmito|cordyline|planta_|mata_|pampa|enredadera|silla|sillon|mesa|banco|cuadro|maceta|farol|lampara', re.I)
PLANTAS = re.compile(r'filodendro|strelitzia|colocasia', re.I)   # las de hoja grande; lentisco y palmito pesan 0,35 MB cada uno y apenas se nota
PATIO = (-3.8, -4.8, 8.8, 4.7)      # x0, y0, x1, y1: las plantas de dentro son las que ganan definición
LADO_PLANTA, RUG_HOJA = 640, .5
HOJAS, ESCALA_HOJA, POR_PIEZA = 6000, 1.75, 2000

# Se parte de cero: lo que una pasada anterior colgó, cambió de material o creó vuelve a como estaba.
for o in list(bpy.data.objects):
    if 'matriz_antes_exposicion' in o:
        o.matrix_world = Matrix(json.loads(o['matriz_antes_exposicion'])); oc = json.loads(o['oculto_antes_exposicion'])
        o.hide_set(bool(oc[0]), view_layer=vl); o.hide_render = bool(oc[1]); del o['matriz_antes_exposicion']; del o['oculto_antes_exposicion']
    if 'materiales_antes_web' in o:
        for i, enlace, _ in json.loads(o['materiales_antes_web']): o.material_slots[i].link = enlace
        del o['materiales_antes_web']
    if o.get('solo_web') and (o.name.startswith(('enredadera_web_', 'piel_web_')) or o.name == 'zona_chill_paella_borde_web'): bpy.data.meshes.remove(o.data)
    elif o.get('solo_web') and o.name.endswith('_web') and PLANTAS.search(o.name): bpy.data.objects.remove(o)
for me in list(bpy.data.meshes):
    if me.get('solo_web') and me.name.endswith('_web'): bpy.data.meshes.remove(me)
for f, guion in (('paella_arroz.jpg', 'textura_paella.py'), ('hoja_hiedra.jpg', 'textura_hiedra.py')):
    if not os.path.exists(os.path.join(TEX, f)): subprocess.run(['python3', os.path.join(AQUI, guion), TEX], check=True)

def material_nuevo(nombre, de=None):
    viejo = bpy.data.materials.get(nombre)
    if viejo: bpy.data.materials.remove(viejo)
    m = de.copy() if de else bpy.data.materials.new(nombre); m.name = nombre; m.use_nodes = True; m.use_backface_culling = False
    return m, next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def imagen(ruta):
    im = bpy.data.images.load(ruta, check_existing=True); im.reload(); return im
def material_imagen(nombre, ruta, rugosidad):
    m, b = material_nuevo(nombre); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = imagen(ruta)
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rugosidad; b.inputs['Metallic'].default_value = 0
    return m
def poner(o, cambio):
    """Pone en el objeto (no en la malla) el material que da `cambio` para cada hueco; anota lo anterior."""
    nota = []
    for i, sl in enumerate(o.material_slots):
        nuevo = cambio(sl.material)
        if nuevo: nota.append([i, sl.link, sl.material.name]); sl.link = 'OBJECT'; sl.material = nuevo
    if nota: o['materiales_antes_web'] = json.dumps(nota)
    return nota
def nueva_pieza(nombre, bm, material, junto_a, motivo, liso=True):
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free(); me.materials.append(material)
    for p in me.polygons: p.use_smooth = liso
    ob = bpy.data.objects.new(nombre, me); ob.show_in_front = True; ob['solo_web'] = motivo
    (junto_a.users_collection[0] if junto_a.users_collection else sc.collection).objects.link(ob); return ob

# 0. Paredes del patio enrasadas (Sergio, 13/12/2026: «la pared norte del patio tiene un escalon, quiero paredes
# enrasadas perfectas, lisas, sin cambios que marquen lineas de relieve»). Cada muro ciego del patio (norte, oeste y
# este) es una suma de piezas (paños que cierran ventanales, machones, canto del forjado, peto) que no están en el
# mismo plano: en el norte el forjado y el peto vuelan 5 cm sobre el paño. Se cubre cada uno con una sola piel
# `piel_web_patio_<muro>` de hormigón impreso, del suelo a la coronación del peto, 1 cm por delante de lo que más
# sobresale y paralela al peto; en las esquinas las pieles se encuentran a inglete, y la del este entra por abajo en
# el retranqueo de la corredera de corten. Lo de detrás deja de verse y la medida de visibilidad lo retira. La
# fachada del estudio (lado sur) tiene los ventanales y ya está enrasada a 1 mm: no lleva piel.
# Corredera de cortén de la esquina sureste del patio (Sergio, 13/12/2026: «quita el muro corten de la esquina sureste
# y el hueco debe desaparecer, en su lugar debe ser también continuación de pared»): la hoja y su guía se ocultan y el
# hueco se cierra con un paño de hormigón impreso `muro_web_corredera_corten`, del ancho y el fondo del umbral
# (`solera_casa_2`), del suelo al techo y a ras de la fachada del estudio. La piel del muro este ya no entra en él.
for n in ('corredera_corten_patio', 'guia_corredera_corten_patio'): ocultar(bpy.data.objects[n], 'corredera de cortén del patio: fuera, ahí sigue el muro')
informe['ocultos']['corredera_corten'] = ['corredera_corten_patio', 'guia_corredera_corten_patio']
viejo = bpy.data.objects.get('muro_web_corredera_corten')
if viejo: bpy.data.meshes.remove(viejo.data)
lo, hi = caja(bpy.data.objects['solera_casa_2']); bm = bmesh.new()
vs = [bm.verts.new((x, y, z)) for z in (0.0, TECHO) for x, y in ((lo.x, lo.y), (hi.x, lo.y), (hi.x, hi.y), (lo.x, hi.y))]
for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([vs[i] for i in f])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
nueva_pieza('muro_web_corredera_corten', bm, bpy.data.materials['hormigon_impreso'], bpy.data.objects['solera_casa_2'], 'paño que cierra el hueco de la corredera de cortén (Sergio, 13/12/2026)', liso=False)
informe['muros']['corredera_corten'] = {'de': [round(lo.x, 3), round(lo.y, 3)], 'a': [round(hi.x, 3), round(hi.y, 3)], 'alto': TECHO}
with bpy.context.temp_override(scene=sc, view_layer=vl):
    bpy.context.view_layer.update(); dg0 = bpy.context.evaluated_depsgraph_get()
def golpe(O, d, lejos):
    """Primer muro en esa dirección: (distancia, pieza); lo que no es muro se atraviesa."""
    hecho = 0.0
    while hecho < lejos:
        ok, pt, _, _, ob, _ = sc.ray_cast(dg0, O + d * hecho, d, distance=lejos - hecho)
        if not ok: return None
        hecho = (pt - O).length
        if NO_ES_MURO.search(ob.name): hecho += .01; continue
        return hecho, ob.name
    return None
def corte(P1, u1, P2, u2):
    """Cruce de dos líneas en planta."""
    den = u1.x * u2.y - u1.y * u2.x; d = P2 - P1; t = (d.x * u2.y - d.y * u2.x) / den
    return P1 + u1 * t
z_peto = caja(bpy.data.objects[PIEL_PETO])[1].z; frentes = {}; informe['pieles'] = {}
for muro, (A, u, (t0, t1)) in PIEL.items():
    n = Vector((u.y, -u.x, 0)); pasos = [t0 + k * .25 for k in range(int((t1 - t0) / .25) + 1)]
    # la línea del peto: dos puntos de su cara, en los extremos del tramo
    pp = []
    for t in (pasos[0], pasos[-1]):
        g = golpe(A + u * t + n * 1.5 + Vector((0, 0, z_peto - .1)), -n, 3)
        assert g and g[1] == PIEL_PETO, f'piel {muro}: no encuentro el peto en {t}'
        pp.append(A + u * t + n * (1.5 - g[0]))
    up = (pp[1] - pp[0]).normalized(); np_ = Vector((up.y, -up.x, 0)); sale, piezas = 0.0, {}
    for t in pasos:
        for z in PIEL_Z:
            O = A + u * t + n * 1.5 + Vector((0, 0, z)); g = golpe(O, -n, 3)
            if not g: continue
            d = ((O - n * g[0]) - pp[0]).dot(np_)          # + = por delante de la línea del peto
            if d < -.35: continue                            # un hueco: no es la cara del muro
            piezas[g[1]] = [min(piezas.get(g[1], [d, d])[0], d), max(piezas.get(g[1], [d, d])[1], d)]; sale = max(sale, d)
    frentes[muro] = (pp[0] + np_ * (sale + PIEL_DELANTE), up, np_, sale)
    informe['pieles'][muro] = {'sobresale_mm': round(sale * 1000, 1), 'piezas_mm': {k: [round(v[0] * 1000), round(v[1] * 1000)] for k, v in sorted(piezas.items())}}
def extremo_sur(muro):
    """Donde la piel topa con la fachada del estudio, siguiendo su cara: arriba (peto) y abajo. Si abajo hay un
    retranqueo (el de la corredera de corten), devuelve también hasta dónde entra y la altura de su techo."""
    P, up, np_, _ = frentes[muro]; d = up if up.y < 0 else -up; O = P + up * ((Vector((P.x, -2.0, 0)) - P).dot(up)) + np_ * .004
    gs = [golpe(O + Vector((0, 0, z)), d, 6) for z in (.3, 1.5, 3.0)]
    informe['pieles'][muro]['tope_sur'] = [g and [round(g[0], 3), g[1]] for g in gs]
    alto, bajo = gs[2][0], min(gs[0][0], gs[1][0]); O -= np_ * .004
    if bajo < alto + .02: return O + d * min(alto, bajo), None, None
    ok, pt, _, _, ob, _ = sc.ray_cast(dg0, O + d * (alto + bajo) / 2 + np_ * .05 + Vector((0, 0, 1)), Vector((0, 0, 1)), distance=4)
    assert ok, f'piel {muro}: el retranqueo no tiene techo'
    informe['pieles'][muro]['retranqueo'] = {'entra': round(bajo - alto, 3), 'techo': [ob.name, round(pt.z, 3)]}
    return O + d * alto, O + d * bajo, pt.z
hormigon_piel = bpy.data.materials['hormigon_impreso']
for muro, (P, up, np_, sale) in frentes.items():
    bajo = zc = None
    if muro == 'norte': E = [corte(P, up, *frentes['oeste'][:2]), corte(P, up, *frentes['este'][:2])]
    else: sur, bajo, zc = extremo_sur(muro); E = [sur, corte(P, up, *frentes['norte'][:2])]
    fondo = sale + PIEL_DELANTE + .03; zt = z_peto - .001; bm = bmesh.new()
    def cara(pts):
        fa = bm.faces.new([bm.verts.new(p) for p in pts]); fa.normal_update(); return fa
    if bajo: fr = cara([(bajo.x, bajo.y, -.05), (E[1].x, E[1].y, -.05), (E[1].x, E[1].y, zt), (E[0].x, E[0].y, zt), (E[0].x, E[0].y, zc), (bajo.x, bajo.y, zc)])
    else: fr = cara([(E[0].x, E[0].y, -.05), (E[1].x, E[1].y, -.05), (E[1].x, E[1].y, zt), (E[0].x, E[0].y, zt)])
    if fr.normal.dot(np_) < 0: fr.normal_flip()
    B = [e - np_ * fondo for e in E]   # la tapa, hasta dentro del peto
    tp = cara([(E[0].x, E[0].y, zt), (E[1].x, E[1].y, zt), (B[1].x, B[1].y, zt), (B[0].x, B[0].y, zt)])
    if tp.normal.z < 0: tp.normal_flip()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    ob = nueva_pieza(f'piel_web_patio_{muro}', bm, hormigon_piel, bpy.data.objects[PIEL_PETO], 'piel que enrasa el muro del patio (Sergio, 13/12/2026)', liso=False)
    informe['pieles'][muro].update({'de': [round(c, 3) for c in E[0]][:2], 'a': [round(c, 3) for c in E[1]][:2], 'largo': round((E[1] - E[0]).length, 2), 'alto': round(zt + .05, 2)})
with bpy.context.temp_override(scene=sc, view_layer=vl):
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()

# 1. Exposición en el patio.
informe['exposicion'] = {}
for nombre, muro, s in EXPO:
    o = bpy.data.objects[nombre]; A, u = MUROS_EXPO[muro]; n = Vector((u.y, -u.x, 0)); ancho, grueso, alto = o.dimensions
    Q = A + u * s; dist, delante, caras = [], set(), set()
    for du, dz in ((0, 0), (-.45, -.45), (.45, -.45), (-.45, .45), (.45, .45)):
        O = Q + n * 1.6 + u * du * ancho + Vector((0, 0, EXPO_Z + dz * alto)); hecho = 0.0
        while hecho < 3:   # lo que no es muro (plantas, muebles) se anota y se atraviesa
            ok, pt, _, _, ob, _ = sc.ray_cast(dg, O - n * hecho, -n, distance=3 - hecho)
            if not ok: break
            hecho = (O - pt).length
            if NO_ES_MURO.search(ob.name): delante.add(ob.name); hecho += .01; continue
            dist.append(hecho); caras.add(ob.name); break
    assert len(dist) == 5, f'{nombre}: no hay muro detrás en {muro} {s}'
    centro = Q + n * (1.6 - min(dist) + grueso / 2 + SEPARA) + Vector((0, 0, EXPO_Z))
    cc = [p for p in o.data.polygons if o.data.materials[p.material_index].name.startswith('cuadro_cc_')]
    f = max(cc, key=lambda p: p.area).normal; uvs = o.data.uv_layers.active.data; lazos = list(max(cc, key=lambda p: p.area).loop_indices)
    arriba = o.data.vertices[o.data.loops[max(lazos, key=lambda l: uvs[l].uv.y)].vertex_index].co.z > o.data.vertices[o.data.loops[min(lazos, key=lambda l: uvs[l].uv.y)].vertex_index].co.z
    assert abs(f.y) > .9, f'{nombre}: la cara pintada no es la del grueso'
    o['matriz_antes_exposicion'] = json.dumps([list(r) for r in o.matrix_world]); o['oculto_antes_exposicion'] = json.dumps([o.hide_get(view_layer=vl), o.hide_render])
    Y = n * (1 if f.y > 0 else -1); Z = Vector((0, 0, 1 if arriba else -1)); X = Y.cross(Z); esc = o.matrix_world.to_scale()
    M = Matrix((X, Y, Z)).transposed().to_4x4() @ Matrix.Diagonal((*esc, 1))
    M.translation = centro - M @ (sum((Vector(c) for c in o.bound_box), Vector()) / 8)
    o.matrix_world = M; o.hide_set(False, view_layer=vl); o.hide_viewport = False; o.hide_render = False
    informe['exposicion'][nombre] = {'muro': muro, 'centro': [round(c, 3) for c in centro], 'lado': round(ancho, 2), 'imagen': cc[0] and o.data.materials[cc[0].material_index].name[10:],
                                     'cara_del_muro': sorted(caras), 'desnivel_mm': round((max(dist) - min(dist)) * 1000, 1), 'delante': sorted(delante), 'escala': [round(e, 3) for e in esc]}

# 2. Plantas del patio: una copia de cada una, con nombre de la web, su malla entera y su material propio.
hechos, texturas_plantas = {}, {}
def material_planta(m):
    if not m or not m.use_nodes: return None
    if m.name in hechos: return hechos[m.name]
    b = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    if not b or not b.inputs['Base Color'].is_linked or b.inputs['Base Color'].links[0].from_node.type != 'TEX_IMAGE': return None
    mw, b = material_nuevo(m.name[:56] + '_web', m); nt = mw.node_tree; nodo = b.inputs['Base Color'].links[0].from_node; im = nodo.image
    ruta = os.path.join(TEX, 'planta_' + re.sub(r'[^A-Za-z0-9_-]', '_', m.name) + '.jpg')
    copia = im.copy(); k = min(1.0, LADO_PLANTA / max(im.size)); copia.scale(round(im.size[0] * k), round(im.size[1] * k))
    copia.file_format = 'JPEG'; copia.save(filepath=ruta, quality=90); bpy.data.images.remove(copia)
    nodo.image = imagen(ruta); texturas_plantas[os.path.basename(ruta)] = [list(nodo.image.size), os.path.getsize(ruta) // 1024]
    for entrada in ('Normal', 'Roughness', 'Metallic', 'Alpha'):
        for l in list(b.inputs[entrada].links): nt.links.remove(l)
    b.inputs['Roughness'].default_value = RUG_HOJA; b.inputs['Metallic'].default_value = 0; b.inputs['Alpha'].default_value = 1
    m.use_fake_user = True; hechos[m.name] = mw; return mw
informe['plantas'] = {}; mallas_web = {}
for o in list(sc.objects):
    if o.type != 'MESH' or not visible(o) or not PLANTAS.search(o.name) or o.get('solo_web'): continue
    a, b_ = caja(o); c = (a + b_) / 2
    if not (PATIO[0] <= c.x <= PATIO[2] and PATIO[1] <= c.y <= PATIO[3] and c.z < 3): continue
    me = o.data
    if me.name not in mallas_web:
        mats = [material_planta(m) for m in me.materials]; mallas_web[me.name] = None
        if any(mats):
            copia = me.copy(); copia.name = me.name + '_web'; copia['solo_web'] = True; mallas_web[me.name] = copia
            for k, m in enumerate(mats):
                if m: copia.materials[k] = m
    if not mallas_web[me.name]: continue
    d = o.copy(); d.data = mallas_web[me.name]; d.name = o.name + '_web'; d['solo_web'] = 'planta con su malla y su textura (Sergio, 12/12/2026)'
    for col in o.users_collection: col.objects.link(d)
    ocultar(o, f'planta con su malla y su textura: {d.name}')
    informe['plantas'][d.name] = {'malla': d.data.name, 'caras': len(me.polygons), 'material': [m.name for m in d.data.materials]}
informe['texturas_plantas'] = texturas_plantas

# 3. Paella: arroz con textura, acero propio y cordón en el borde.
arroz, bandeja, asas = (bpy.data.objects[x] for x in ('zona_chill_paella_arroz', 'zona_chill_paella_80cm', 'zona_chill_paella_asas'))
me = arroz.data; capa = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; D = max(max(xs) - min(xs), max(ys) - min(ys))
for l in me.loops:
    v = me.vertices[l.vertex_index].co; capa.data[l.index].uv = ((v.x - cx) / D + .5, (v.y - cy) / D + .5)
mat_arroz = material_imagen('MAT_arroz_paella_web', os.path.join(TEX, 'paella_arroz.jpg'), .62)
acero, b = material_nuevo('MAT_acero_paella_web'); b.inputs['Base Color'].default_value = (.78, .78, .76, 1); b.inputs['Metallic'].default_value = .98; b.inputs['Roughness'].default_value = .28   # con 1 el exportador calla el metal y la cadena lo lee como 0
poner(arroz, lambda m: mat_arroz); poner(bandeja, lambda m: acero); poner(asas, lambda m: acero)
lo_p, hi_p = caja(bandeja); cp = (lo_p + hi_p) / 2; Rb = (hi_p.x - lo_p.x) / 2 - .002; rb = .006; NU, NV = 96, 5
bm = bmesh.new(); anillos = [[bm.verts.new((cp.x + (Rb + rb * math.cos(2 * math.pi * j / NV)) * math.cos(2 * math.pi * i / NU), cp.y + (Rb + rb * math.cos(2 * math.pi * j / NV)) * math.sin(2 * math.pi * i / NU), hi_p.z - .001 + rb * math.sin(2 * math.pi * j / NV))) for j in range(NV)] for i in range(NU)]
for i in range(NU):
    for j in range(NV): bm.faces.new((anillos[i][j], anillos[(i + 1) % NU][j], anillos[(i + 1) % NU][(j + 1) % NV], anillos[i][(j + 1) % NV]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
borde = nueva_pieza('zona_chill_paella_borde_web', bm, acero, bandeja, 'cordón del borde de la paella (Sergio, 12/12/2026)')
borde.parent = bandeja; borde.matrix_parent_inverse = bandeja.matrix_world.inverted(); borde.lock_location = borde.lock_rotation = borde.lock_scale = (True, True, True)
informe['paella'] = {'arroz_m': round(D, 3), 'radio_cordon': round(Rb, 3), 'z_cordon': round(hi_p.z - .001, 3), 'caras_cordon': NU * NV}

# 4. Enredadera del muro del estudio al patio: hojas enteras.
orig = bpy.data.objects['enredadera_muro_norte_estudio_sergio']; ev = orig.evaluated_get(dg); me = ev.to_mesh(); mw = ev.matrix_world.copy(); m3 = mw.to_3x3()
paso = max(1, round(len(me.polygons) / HOJAS)); fuera = Vector((0, 1, 0)); hojas = []; largos = []
FORMA = ((0, 1), (.5, .55), (.38, 0), (-.38, 0), (-.5, .55))   # punta, hombros y lóbulos de la base, en largos de hoja
for k in range(0, len(me.polygons), paso):
    p = me.polygons[k]; c = mw @ p.center; n = (m3 @ p.normal).normalized(); vs = [mw @ me.vertices[i].co for i in p.vertices]
    punta = max(vs, key=lambda v: (v - c).length_squared); a = punta - c; L = a.length
    if L < 1e-4: continue
    if n.dot(fuera) < 0: n = -n
    a = (a - n * a.dot(n)).normalized(); t = n.cross(a); largo = 2 * L * ESCALA_HOJA; largos.append(2 * L)
    hojas.append((c.x, [c + a * (y - .5) * largo + t * x * largo for x, y in FORMA], k))
ev.to_mesh_clear(); hojas.sort(key=lambda h: h[0])
mat_hoja = material_imagen('hoja_hiedra_web', os.path.join(TEX, 'hoja_hiedra.jpg'), .65); piezas = []
for q in range(0, len(hojas), POR_PIEZA):
    bm = bmesh.new(); uvc = bm.loops.layers.uv.new('UVMap')
    for _, pts, k in hojas[q:q + POR_PIEZA]:
        cara = bm.faces.new([bm.verts.new(v) for v in pts]); casilla = (k * 7919) % 4
        for lazo, (x, y) in zip(cara.loops, FORMA): lazo[uvc].uv = ((casilla % 2) * .5 + .5 * (.08 + .84 * (x + .5)), (casilla // 2) * .5 + .5 * (.08 + .84 * y))
    piezas.append(nueva_pieza(f'enredadera_web_muro_norte_estudio_{q // POR_PIEZA + 1}', bm, mat_hoja, orig, 'enredadera con hojas enteras (Sergio, 12/12/2026)', liso=False).name)
ocultar(orig, 'enredadera con hojas enteras: enredadera_web_muro_norte_estudio_*')
informe['enredadera'] = {'hojas_del_modelo': len(largos) * paso, 'hojas': len(hojas), 'largo_medio_cm': round(sum(largos) / len(largos) * 100, 1), 'largo_en_web_cm': round(sum(largos) / len(largos) * 100 * ESCALA_HOJA, 1), 'piezas': piezas}

with bpy.context.temp_override(scene=sc, view_layer=vl): bpy.context.view_layer.update()
informe['exposicion_visible'] = {n_: [visible(bpy.data.objects[n_]), [[round(x, 2) for x in c] for c in caja(bpy.data.objects[n_])]] for n_, _, _ in EXPO}
print('JSON' + json.dumps(informe, ensure_ascii=False))
if not os.environ.get('SIN_GUARDAR'): bpy.ops.wm.save_mainfile()
