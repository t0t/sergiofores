#!/usr/bin/env python3
"""Adapta los metadatos del tour de Almadrava a la web: tres lugares, solo se abre la entrada de la galería
y se quita lo que la web no lleva (coche, trepa, tele). Uso: meta_web.py entrada.json salida.json"""
import sys, json
m = json.load(open(sys.argv[1]))
m['sceneLabel'] = 'Sergio Forés · Estudio'
# Lugares, en coordenadas de Blender (x, y, z). El primero es donde aparece Sergio.
m['pois'] = [
    {'name': 'Zona chill',  'pos': [3.3, -2.0, 0.02],  'look': [2.2, -2.9, 0.4]},
    {'name': 'Entrada de la galería', 'pos': [-1.6, -3.1, 0.02], 'look': [-1.1, -6.0, 1.2]},
    {'name': 'Estudio',     'pos': [3.0, -7.2, 0.02],  'look': [3.0, -5.0, 1.2]},
]
# Solo se abre el ventanal de entrada al estudio; el resto de puertas de la casa quedan cerradas.
m['doors'] = []
m['doorsOnlyListed'] = True
m['slidingWindows'] = {'names': ['ventanal_estudio_oeste_patio']}
m['slidingDoors'] = []; m['swingDoors'] = []; m['sectionalDoors'] = []
m['entranceClimb'] = None; m['ladderClimbs'] = []
m.pop('tvScreen', None)
m['mapBounds'] = [-4.5, -9.5, 9, 5]
# El estudio solo recibe luz del lado en sombra del patio: dentro, la exposición se abre más que en el resto.
m['lightmap']['zonas'] = [{'rect': [-2.45, -8.95, 5.9, -4.45], 'adaptation': 0.5, 'maxAdaptation': 7.0}]
json.dump(m, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print('lugares:', [p['name'] for p in m['pois']])
