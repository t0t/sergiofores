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
    {'name': 'Estudio',     'pos': [1.6, -5.4, 0.02],  'look': [4.6, -8.6, 1.3]},   # de cara a los cuadros, no al ventanal
]
# Solo se abre la entrada de la galería; el resto de puertas de la casa quedan cerradas: Sergio (11/12/2026) no
# quiere que el personaje entre en el salón, las habitaciones juveniles, el parking ni el estudio de Noelia.
m['doors'] = []
m['doorsOnlyListed'] = True
m['slidingWindows'] = {'names': []}          # la entrada de la galería la pone estudio3d/entrada-galeria.js
m['modulosEstudio'] = ['vidrio.js', 'entrada-galeria.js', 'corredera-estudios.js', 'suelo-estudio.js', 'cuadros.js', 'panel-ventana.js', 'sergio-sentado.js', 'enredadera.js', 'plantas.js', 'muros-linea.js']
# Sergio, sentado en el taburete del estudio (Sergio, 13/12/2026): el asiento es el centro de la cara de arriba del
# taburete, donde lo deja el arreglo del estudio. Su modelo se pide con el estudio ya abierto.
_t = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'informes', 'arreglo.json')))['taburete']
m['wallLayerBias'] = 0   # los muros ya no llevan capas impresas (herramientas/texturas_web.py): su relieve se lee a toda definición
m['plantas'] = {'asset': 'plantas.glb.gz'}   # una planta por especie, con su malla entera (herramientas/plantas.sh, estudio3d/plantas.js)
m['sergioSentado'] = {'asset': 'sergio-sentado.glb.gz', 'asiento': [round((_t[0][0] + _t[1][0]) / 2, 3), round((_t[0][1] + _t[1][1]) / 2, 3), round(_t[1][2], 3)], 'giro': 0}
# Acabados propios de la web: el acero de la paella (herramientas/modelo_web.py) se pinta como metal, con sus
# reflejos, y no en color plano como el resto de lo que no es arquitectura.
m['architectureMaterialNames'] = sorted(set(m.get('architectureMaterialNames') or []) | {'blend_MAT_acero_paella_web'})
m['slidingDoors'] = []; m['swingDoors'] = []; m['sectionalDoors'] = []
m['entranceClimb'] = None; m['ladderClimbs'] = []
m.pop('tvScreen', None)
m['mapBounds'] = [-4.5, -9.5, 9, 5]
# Dentro del estudio la exposición se abre más que en el resto: 0,85 y tope 10, los valores que Sergio dio por buenos
# en el tour el 06/12 («los estudios se ven muy oscuros en el juego»).
# Interior del estudio (`interior_estudio` de herramientas/sol.json): su caja, cuánto se sube su luz ambiental en la
# luz horneada (herramientas/luz_ambiente.py; Sergio, 12/12/2026: «sube la luz ambiental dentro del estudio, se ve
# muy oscuro ahí») y hasta dónde se abre la exposición dentro. `ambiente` viaja para que la web suba igual la luz de
# lo que no lleva luz horneada (cuadros, muebles); la exposición se calcula con la luz sin subir: si no, se cerraría
# al haber más luz y las paredes quedarían igual.
import math
_s = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sol.json')))
_i = _s['interior_estudio']
m['lightmap']['zonas'] = [{'rect': _i['rect'], 'adaptation': _i['adaptacion'], 'maxAdaptation': _i['adaptacion_max']}]
m['lightmap']['ambiente'] = {'caja': _i['caja'], 'alto': _i['alto'], 'rampa': _i['rampa'], 'factor': _i['ambiente']}
# Los reflejos se captan desde dos lugares de la web (el tour los captaba desde el salón y el patio).
m['reflections'] = {**(m.get('reflections') or {}), 'zones': [{'name': 'interior', 'place': 'Estudio'}, {'name': 'patio', 'place': 'Zona chill'}]}
# Fuera las notas internas: no viajan en una web.
def sin_notas(o):
    if isinstance(o, dict): return {k: sin_notas(v) for k, v in o.items() if not (k.lower().startswith(('nota', 'cita', 'fuente', 'source')) or k.lower().endswith('note'))}
    if isinstance(o, list): return [sin_notas(v) for v in o]
    return o
for k in ('sourceFile', 'sourceCopy', 'sourceSHA256', 'sourceBytes', 'architectureSourceBlend', 'actualizacionDesdeBlend', 'optimization'): m.pop(k, None)
m = sin_notas(m)
# Sol (Sergio, 11/12/2026): «con un tipo de luz solar exterior es suficiente» y, después de probarlo del norte,
# «la luz la quiero desde el sur». Una sola luz, sin horas. Sus datos viven en herramientas/sol.json, de donde los
# toma también el horneado (herramientas/hornear_luz.sh). Sur exacto, a 48°: es la altura del sol que trae pintado
# el cielo HDR (mediodía de equinoccio), con lo que sol y cielo coinciden y el patio queda soleado salvo los 3 m
# junto al estudio. Desde la tarde del 11/12 el estudio tiene un ventanal al sur con celosía de cortén: por él entra
# sol directo (herramientas/medir_sol.py: 1,7 m² entre suelo y pared a 48°); el resto de la sala sigue con la luz
# de norte del ventanal al patio.
# Dirección en ejes de three.js (x, arriba, −y de Blender). El cielo gira con el sol: giro = acimut − el del sol del HDR.
_az, _al = math.radians(_s['acimut']), math.radians(_s['altura'])
SOL = {'acimut': _s['acimut'], 'altura': _s['altura'], 'giro_cielo': round(_s['acimut'] - _s['acimut_del_sol_del_hdr'], 3),
       'direccion': [round(math.sin(_az) * math.cos(_al), 5) + 0.0, round(math.sin(_al), 5), round(-math.cos(_az) * math.cos(_al), 5) + 0.0],
       'intensidad': _s['intensidad'], 'color': _s['color']}
m['photographicEnvironment']['sunDirection'] = SOL['direccion']
m['photographicEnvironment']['skyRotationDeg'] = SOL['giro_cielo']
m['lightPresets'] = [{'id': 'sol', 'name': 'Sol', 'sunDirection': SOL['direccion'], 'skyRotationDeg': SOL['giro_cielo'],
                      'sun': SOL['intensidad'], 'sunColorLinear': SOL['color'], 'clipHdrSun': _s['recorte_hdr'], 'lightmap': 'luz.webp'}]
m.pop('lightPresetsNote', None)
# Sol del norte (Sergio, 12/12/2026: «Debe haber sol del norte para iluminar correctamente la cara norte del estudio
# en el patio»; preguntado, se suma al del sur). Segundo sol, en `norte` de sol.json: el mismo sol reflejado al norte.
# El cielo no cambia: su sol pintado sigue al sur. En la web alumbra en tiempo real con sombra fija (configureNorthSun
# en estudio3d/motor/luz.js) y sus rebotes van horneados.
if _s.get('norte'):
    _n = _s['norte']; _a2, _e2 = math.radians(_n['acimut']), math.radians(_n['altura'])
    m['solNorte'] = {'sunDirection': [round(math.sin(_a2) * math.cos(_e2), 5) + 0.0, round(math.sin(_e2), 5), round(-math.cos(_a2) * math.cos(_e2), 5) + 0.0],
                     'sun': _n['intensidad'], 'sunColorLinear': _n.get('color', _s['color']), 'shadowMap': _n.get('mapa_sombra', 2048)}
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
# La cubierta va en dos zonas porque el tejado no es un rectángulo: sobre el garaje (x > 6,1) empieza en y −8,0 y
# acaba en x 11,6. Con un solo rectángulo, saltando el peto por ese lado se caía fuera de la casa.
m['confinamiento'] = {'suelo': [{'rect': [-3.6, -4.7, 8.3, 4.6], 'diagonal': [3.55, -0.27]}, {'rect': [-2.45, -8.9, 5.9, -4.4]}],
                      'cubierta': [{'rect': [-7.5, -8.5, 6.1, -4.34]}, {'rect': [6.1, -8.0, 11.55, -4.34]}], 'hueco': {'rect': [-3.44, -4.36, 8.14, 4.4], 'diagonal': [3.1, -0.27]}, 'alturaCubierta': 2.4}
m['pois'].append({'name': 'Techo', 'pos': [1.5, -6.6, 2.92], 'look': [2.5, 4.0, 2.0]})

# Salto: Sergio (11/12/2026) quiere subir a la cubierta de un salto. El borde del hueco del patio está a 3,2 m;
# con gravedad 13 m/s², 10,1 m/s suben 3,9 m y dan 0,65 s por encima del borde para pasarlo andando.
m['jumpSpeed'] = 10.1
gz = os.path.join(os.path.dirname(sys.argv[2]), 'house.glb.gz')
if os.path.exists(gz): m['houseBytesGz'] = os.path.getsize(gz)
# Sergio, 11/12/2026: «Sólo quiero la opción en primera persona» y «elimina el modo de andar rápido y por defecto
# quiero que solo haya una velocidad de movimiento rápida»: sin cámara detrás ni tecla C; siempre al paso de correr.
m['soloPrimeraPersona'] = True
m['velocidadUnica'] = True
# Sergio (12/12/2026): las flechas izquierda y derecha giran la vista; el paso lateral queda en A y D.
m['flechasGiran'] = True
# Inicio: de pie donde colgaba el sillón, de cara a la fachada norte del estudio. Antes se empezaba sentado en él
# (Sergio, 12/12/2026: «la web debe empezar con el jugador (siempre en primera persona) sentado en el sillón colgante»);
# los sillones salieron después (Sergio, 12/12/2026: «quita las 2 butacas colgantes…»).
m.pop('inicioSentado', None)
m['inicio'] = {'name': '', 'pos': [1.35, 1.4, 0.02], 'look': [1.35, -4.3, 1.4]}
# Sin modelo del personaje (Sergio, 13/12/2026: «podemos eliminar el modelo de "sergio"»): solo en primera persona no
# se pinta nunca. Viaja lo que el motor sí usa de él, huesos y duración de los movimientos (herramientas/movimientos.py).
m['avatarAsset'] = 'movimientos.glb.gz'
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
