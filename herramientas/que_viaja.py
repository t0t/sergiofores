"""Qué enseña la web del modelo de la casa: las reglas, en un solo sitio.

Las usan herramientas/arreglo_estudio.py (antes de hornear la luz: lo que no viaja tampoco da sombra ni rebote)
y herramientas/recortar_zonas.py (al preparar el modelo que se descarga). Coordenadas de Blender, en metros.
"""
import re

# Sergio (11/12/2026): «se puede mostrar el resto de la casa»; el personaje solo anda por el patio, su estudio y
# el techo. Y: «el terreno de la zona norte y elementos no visibles ni transitables como los árboles deberían
# desaparecer para no cargar tanto el peso de la web». Viaja la casa sobre rasante y la meseta en la que se
# apoya. Fuera: sótano, coche, terreno, jardín, árboles, vallas y calle; y lo que hay dentro del garaje y del ala
# norte, que no se ve desde ningún sitio al que se llega.
CASA = (-8.2, -9.3, 13.9, 10.0)                    # huella de la casa
APOYO = re.compile(r'^(suelo_meseta_casa|plataforma_aplanamiento|solera_acceso_exterior)', re.I)
# La enredadera del garaje nace en el terreno, que no viaja: sin esta regla quedaban tres matas sueltas en lo alto.
# El relleno de tierra al pie de la celosía del ventanal sur es terreno: sin el resto quedaba una losa de campo en el aire.
FUERA = re.compile(r'coche_tesla|escalera_sotano|relleno_bajo_|^relleno_terreno_|^calle_|^terreno_|^valla_|^pino_|^seto_|^placas?_solar'
                   r'|^sotano_|dintel_instalaciones|enredadera_fachada_sur_garaje'
                   r'|^cojin_banco_chill', re.I)   # Sergio, 13/12/2026: «elimina los cojines» (del banco de la zona chill)
# Plantas (Sergio, 13/12/2026: «elimina las plantas duplicadas y, las que queden, dales un mesh más completo»): las
# del modelo de la casa no viajan; la web pone una por especie, con su malla entera, desde su propio archivo
# (herramientas/plantas.sh → estudio3d/plantas.js). Tampoco entran en el horneado de la luz: la web las pone en otro
# sitio y su sombra la da el sol en vivo.
PLANTAS_APARTE = re.compile(r'^(?:colocasia|filodendro|strelitzia|cordyline|palmito|mata_palmito|mata_lentisco|planta_hojas_largas)_', re.I)
# Huecos del estudio (Sergio, 11/12/2026): «quita los marcos negros de los ventanales del estudio y también los
# cristales, los únicos 2 cristales serán los de la entrada a los estudios». El ventanal al patio (sobre su
# antepecho) y el ventanal grande del sur quedan como huecos limpios en el muro; del sur viaja la celosía de
# cortén, que no es marco ni vidrio. De la entrada se va la perfilería fija; sus dos hojas viajan porque
# estudio3d/entrada-galeria.js toma de ellas el material del vidrio.
HUECOS = re.compile(r'^(?:(?:ventanal|jamba_ventanal|marco_(?:inferior|superior)_ventanal|montante_ventanal|travesano_seguridad_ventanal)_estudio_patio'
                    r'|ventanal_sur_estudio_sergio'
                    r'|(?:jamba_ventanal|marco_(?:inferior|superior)_ventanal|montante_ventanal)_estudio_oeste_patio)(?:_\d+)?$', re.I)
# Ala norte (salón, comedor, cocina y servicios): «elimina en la web los muebles del salón, recuerda que toda esa
# parte no se usará en la web» (Sergio, 11/12/2026). Queda la arquitectura; sus cristales van tintados en negro
# (estudio3d/vidrio.js), así que dentro no se ve nada. La fachada del salón al patio es una diagonal:
# pasa por (−3,4; 4,4) y (8,3; 1,3), es decir y = 3,55 − 0,27·x.
ARQ = re.compile(r'muro|fachada|tabique|solera|techo|cubierta|peto|ventanal|ventana|jamba|marco|montante|machon|antepecho|'
                 r'suelo|dintel|pilar|corredera|puerta|hoja_|fijo_|visera|lama|brisol|umbral|pavimento|forjado|losa|alero|remate|'
                 r'albardilla|vierteaguas|zocalo|celosia|guia_|acabado', re.I)
NO_ARQ = re.compile(r'planta_|mueble|armario|estante|encimera|isla_|cama_|sofa|mesa_|silla|lampara|cortina|espejo|alfombra|cuadro|nevera|puerta_armario|hoja_armario', re.I)
# Interiores que no se usan (Sergio, 11/12/2026): «quita las placas solares de la web también y los muebles de las
# habitaciones, baño, etc. que no se van a usar en la web». Solo conservan su contenido el patio y el estudio de
# Sergio; del resto de estancias queda la arquitectura (muros, suelos, puertas, ventanas).
PATIO = (-3.75, -4.65, 8.45, 4.6); ESTUDIO = (-2.42, -8.8, 5.84, -4.4)
def se_usa(c):
    en = lambda r: r[0] <= c[0] <= r[2] and r[1] <= c[1] <= r[3]
    return en(ESTUDIO) or (en(PATIO) and c[1] < 3.55 - 0.27 * c[0] + 0.45)
def interior_sin_uso(c, lo, hi):
    return CASA[0] <= c[0] <= CASA[2] and CASA[1] <= c[1] <= CASA[3] and lo[2] < 2.6 and not se_usa(c)   # lo que arranca por debajo de la cubierta


def destino(propio, raiz, lo, hi):
    """Qué pasa con una pieza: 'casa' o 'apoyo' si viaja; si no, por qué se queda fuera."""
    c = [(lo[k] + hi[k]) / 2 for k in range(3)]; nombre = propio + ' ' + raiz
    if hi[2] < -0.3 and not re.search(r'piscina', nombre): return 'sotano'
    if FUERA.search(nombre): return 'fuera'
    if HUECOS.search(propio): return 'hueco'
    # El mueble manda sobre sus piezas: lo que cuelga de un mueble se va con él aunque su nombre suene a obra.
    if interior_sin_uso(c, lo, hi) and (NO_ARQ.search(nombre) or not ARQ.search(propio)): return 'vaciado'
    dentro = CASA[0] <= c[0] <= CASA[2] and CASA[1] <= c[1] <= CASA[3]
    if not dentro and not APOYO.search(propio): return 'lejos'
    return 'casa' if dentro else 'apoyo'
