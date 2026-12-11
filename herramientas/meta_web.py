#!/usr/bin/env python3
"""Adapta los metadatos del tour de Almadrava a la web: tres lugares, solo se abre la entrada de la galería
y se quita lo que la web no lleva (coche, trepa, tele). Uso: meta_web.py entrada.json salida.json"""
import sys, json, os
m = json.load(open(sys.argv[1]))
m['sceneLabel'] = 'Sergio Forés · Estudio'
# Lugares, en coordenadas de Blender (x, y, z). El primero es donde aparece Sergio.
m['pois'] = [
    {'name': 'Zona chill',  'pos': [3.3, -2.0, 0.02],  'look': [2.2, -2.9, 0.4]},
    {'name': 'Entrada de la galería', 'pos': [-1.6, -3.1, 0.02], 'look': [-1.1, -6.0, 1.2]},
    {'name': 'Estudio',     'pos': [3.0, -7.2, 0.02],  'look': [3.0, -5.0, 1.2]},
]
# Solo se abre la entrada de la galería; el resto de puertas de la casa quedan cerradas: Sergio (11/12/2026) no
# quiere que el personaje entre en el salón, las habitaciones juveniles, el parking ni el estudio de Noelia.
m['doors'] = []
m['doorsOnlyListed'] = True
m['slidingWindows'] = {'names': []}          # la entrada de la galería la pone estudio3d/entrada-galeria.js
m['modulosEstudio'] = ['vidrio.js', 'entrada-galeria.js', 'corredera-estudios.js', 'cortina-zona-humeda.js', 'vista-solida.js', 'suelo-estudio.js', 'cuadros.js']
m['slidingDoors'] = []; m['swingDoors'] = []; m['sectionalDoors'] = []
m['entranceClimb'] = None; m['ladderClimbs'] = []
m.pop('tvScreen', None)
m['mapBounds'] = [-4.5, -9.5, 9, 5]
# El estudio solo recibe luz del lado en sombra del patio: dentro, la exposición se abre más que en el resto.
# Valores que Sergio dio por buenos en el tour el 06/12 («los estudios se ven muy oscuros en el juego»).
m['lightmap']['zonas'] = [{'rect': [-2.45, -8.95, 5.9, -4.45], 'adaptation': 0.85, 'maxAdaptation': 10.0}]
# Los reflejos se captan desde dos lugares de la web (el tour los captaba desde el salón y el patio).
m['reflections'] = {**(m.get('reflections') or {}), 'zones': [{'name': 'interior', 'place': 'Estudio'}, {'name': 'patio', 'place': 'Zona chill'}]}
# Fuera las notas internas: no viajan en una web.
def sin_notas(o):
    if isinstance(o, dict): return {k: sin_notas(v) for k, v in o.items() if not (k.lower().startswith(('nota', 'cita', 'fuente', 'source')) or k.lower().endswith('note'))}
    if isinstance(o, list): return [sin_notas(v) for v in o]
    return o
for k in ('sourceFile', 'sourceCopy', 'sourceSHA256', 'sourceBytes', 'architectureSourceBlend', 'actualizacionDesdeBlend', 'optimization'): m.pop(k, None)
m = sin_notas(m)
# Sol (Sergio, 11/12/2026): «con un tipo de luz solar exterior es suficiente, debe venir del norte e incidir con
# el ángulo idóneo para que llegue al interior del estudio lo máximo posible». Una sola luz, sin horas.
# El ángulo está medido sobre el modelo (rayos desde suelo y paredes del estudio hacia el sol, de 8° a 50°):
# con el sol en el norte exacto, a 26° sobre el horizonte baña más superficie que a ninguna otra altura: todo el
# fondo de la sala hasta tocar el muro sur. Más bajo, lo tapa el peto norte del patio; más alto, no llega al fondo.
# Dirección en ejes de three.js (x, arriba, −y de Blender). El cielo gira con él: giro = acimut − 124,277°.
SOL = {'acimut': 0.0, 'altura': 26.0, 'direccion': [0.0, 0.43837, -0.89879], 'giro_cielo': -124.277,
       'intensidad': 4.6, 'color': [1, 0.879, 0.716]}
m['photographicEnvironment']['sunDirection'] = SOL['direccion']
m['photographicEnvironment']['skyRotationDeg'] = SOL['giro_cielo']
m['lightPresets'] = [{'id': 'norte', 'name': 'Sol del norte', 'sunDirection': SOL['direccion'], 'skyRotationDeg': SOL['giro_cielo'],
                      'sun': SOL['intensidad'], 'sunColorLinear': SOL['color'], 'clipHdrSun': 10, 'lightmap': 'luz.webp'}]
m.pop('lightPresetsNote', None)
m['additionalAssets'] = {k: v for k, v in (m.get('additionalAssets') or {}).items() if not k.startswith('lightmap_')}
# La luz horneada con ese sol (herramientas/hornear_luz.sh la deja en herramientas/luz/luz.json y assets/luz.webp).
luz = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'luz', 'luz.json')
if os.path.exists(luz):
    r = json.load(open(luz))
    m['lightmap'].update({'asset': 'luz.webp', 'intensity': r['escala'], 'pages': r['paginas'], 'size': r['tamano_mapa'], 'meshes': r['mallas'], 'probes': r['sondas']})

# Hasta dónde anda (Sergio, 11/12/2026): «NO puede moverse más allá de la zona del estudio, chill y techo» y «no
# debe de poder caminar más allá de la zona sur del techo». Abajo: el patio (donde está la zona chill), recortado
# por la fachada en diagonal del salón, y su estudio. Arriba: solo la franja sur de la cubierta, la que queda
# sobre los estudios, con medio metro de retiro del borde exterior; «hueco» es el aire sobre el patio.
m['confinamiento'] = {'suelo': [{'rect': [-3.6, -4.7, 8.3, 4.6], 'diagonal': [3.55, -0.27]}, {'rect': [-2.45, -8.9, 5.9, -4.4]}],
                      'cubierta': {'rect': [-7.5, -8.5, 13.2, -4.34]}, 'hueco': {'rect': [-3.44, -4.36, 8.14, 4.4], 'diagonal': [3.1, -0.27]}, 'alturaCubierta': 2.4}
m['pois'].append({'name': 'Techo', 'pos': [1.5, -6.6, 2.92], 'look': [2.5, 4.0, 2.0]})

# Salto: Sergio (11/12/2026) quiere subir a la cubierta de un salto. El borde del hueco del patio está a 3,2 m;
# con gravedad 13 m/s², 10,1 m/s suben 3,9 m y dan 0,65 s por encima del borde para pasarlo andando.
m['jumpSpeed'] = 10.1
gz = os.path.join(os.path.dirname(sys.argv[2]), 'house.glb.gz')
if os.path.exists(gz): m['houseBytesGz'] = os.path.getsize(gz)
# Sergio, 11/12/2026: «Sólo quiero la opción en primera persona» y «prueba a mostrar todo en vista de viewer sólida a
# excepción de la luz y los cuadros» (estudio3d/vista-solida.js; se compara con ?solida=0 en la dirección).
m['soloPrimeraPersona'] = True
m['vistaSolida'] = True
import time
m['version'] = time.strftime('%Y%m%d%H%M')
json.dump(m, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print('lugares:', [p['name'] for p in m['pois']])
# La misma versión va en las direcciones de index.html, para que el navegador no sirva estilos o motor viejos.
import re
pagina = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
html = open(pagina).read()
html = re.sub(r'(estudio3d/(?:tour\.css|web\.css|game\.js))(?:\?v=\d+)?"', lambda x: f'{x.group(1)}?v={m["version"]}"', html)
open(pagina, 'w').write(html)
