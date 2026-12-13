#!/usr/bin/env python3
"""Texturas con materia para lo que más se ve y más «3D» parecía (Sergio, 13/12/2026: «esos 3MB podemos emplearlos en
subir la calidad de las texturas que aun parecen 3d»; los 3 MB son los del modelo del personaje, que ya no viaja).

El hormigón de los muros y el del suelo salían del horneado del tour casi como un color liso (desviación de 5 y de 1
sobre 255). Aquí se les da la materia de una foto de hormigón real que ya estaba en la carpeta de la casa
(`propuesta-qart/texturas/ConcreteUsed01_*`, repetible sin costura): manchas, poros y chorreones. El color medio de
cada material no cambia: la foto solo aporta la variación, que se multiplica sobre el color que ya tenía.

- Muros (`hormigon_impreso_repetible`): hormigón de foto, liso, sin las capas de impresión (Sergio, 13/12/2026: «la
  textura de rayas horizontales de los muros no me gusta, prueba una textura de imagen de concreto con tiling»):
  color (2048 px), relieve (el mapa de normales de la propia foto, 1024 px, a media fuerza) y brillo (512 px), los
  tres repetidos cada 4 m. Con CON_CAPAS = True
  vuelve lo anterior: color a 2048 px cada 4 m, con el tono de cada capa impresa y su surco;
  relieve de capas a 1024 px cada metro, con un número entero de capas (128, de 7,8 mm, 8 px cada una) y calculado
  con sobremuestreo, que es lo que quita el muaré: el horneado anterior traía capas de 4,08 px que al bajar a 512 px
  quedaban en 2 px, el límite de lo representable, con bandas de batido ya dentro de la imagen; brillo con variación.
- Suelo (`hormigon_pulido_suelo_repetible`): color a 2048 px cada 4 m y brillo con zonas más y menos pulidas.

Cada textura dice cada cuántos metros se repite en `extras.tile` del material (fracción del lado de 2 m con el que
el modelo trae las coordenadas); el motor la lee. Si falta la foto, el modelo sale igual que entró.

Uso: python3 herramientas/texturas_web.py entrada.glb salida.glb informe.json
"""
import sys, os, io, json, struct
import numpy as np
from PIL import Image, ImageFilter

FOTO = os.environ.get('FOTO_HORMIGON', '/Users/a01234/CEREBRO-DIGITAL/2/CASAS/casa-almadrava-blanes/propuesta-qart/texturas/ConcreteUsed01_%s2K.tga')
entrada, salida, informe = sys.argv[1:4]
# Capas del hormigón impreso: el horneado del tour las traía de 8 mm (4,08 px de 1024 en 2 m). Aquí, 7,8125 mm, para
# que quepa un número entero en cada textura: 512 capas de 4 px en el color (4 m) y 128 de 8 px en el relieve (1 m).
CAPA_M, CAPAS, PX_CAPA, CORDON_M = 4.0 / 512, 128, 8, .0012
CON_CAPAS = False   # las rayas de las capas impresas en los muros
# Muros en blanco (Sergio, 13/12/2026: «tarda mucho en cargar, quiero todos los muros blancos con líneas negras que
# dibujen sus formas, tipo blueprint»): el hormigón de los muros viaja sin texturas, blanco y mate; las líneas las pone
# estudio3d/muros-linea.js. Con False vuelven la foto de hormigón y su relieve.
MUROS_BLANCOS = True
# «suelo también blanco sin textura» (Sergio, 13/12/2026): grava del patio y hormigón de los suelos, igual que los muros.
# Y «techo y suelo también blancos con línea blueprint».
SUELOS_BLANCOS = ('grava_patio', 'hormigon_pulido_suelo', 'MAT_pavimento_hormigon', 'MAT_hormigon_techo', 'MAT_dm_crudo')   # y «la puerta al estudio de Noelia sin textura»
# Piezas sueltas que pasan a blanco con línea aunque su material lo compartan otras (Sergio, 13/12/2026: «la cortina
# también en línea fina como el resto. sin textura»): reciben un material propio, `blanco_linea_<pieza>`.
PIEZAS_BLANCAS = ('cortina_',)
# «el terreno de la jardinera sin textura de imagen»: el material se queda con el color medio de su foto, liso.
COLOR_LISO = ('MAT_terreno_real_cercano',)
# «revisa y optimiza la resolución»: lado máximo de las imágenes de estos materiales (el resto, como viene).
LADO_MAX = {'MAT_corten_oxidado': 512, 'MAT_arroz_paella': 384, 'MAT_tela_exterior': (1024, 512), 'MAT_terreno_real_amplio': 256}   # (color, resto)
CALIDAD_WEBP = 80   # todas las texturas del modelo viajan en WebP (los relieves, a 90)
RELIEVE_LISO = .45   # fuerza del relieve de la foto en los muros: entero, a la luz rasante parece revoco rugoso y no hormigón


def jpg(a, q):
    b = io.BytesIO(); Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)).save(b, 'JPEG', quality=q, subsampling=0, optimize=True); return b.getvalue(), 'image/jpeg'

def variacion(foto, fuerza):
    """Lo que la foto tiene de distinto de su color medio, canal a canal: 1 = igual que la media."""
    return (foto / foto.mean(axis=(0, 1))) ** fuerza

def perfil_capa(n):
    """Altura del cordón impreso a lo largo de una capa (0–1), con el surco estrecho entre cordones."""
    t = (np.arange(n) + .5) / n
    return np.sin(np.pi * t) ** .6

def muros(media, color0, rug0):
    foto = np.asarray(Image.open(FOTO % 'Base_Color').convert('RGB')).astype(float)
    if not CON_CAPAS:
        c = variacion(foto, 1.0); c *= media / c.mean(axis=(0, 1))
        n = np.asarray(Image.open(FOTO % 'NormalGL').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float)
        rug = np.asarray(Image.open(FOTO % 'PBRset').convert('RGB').resize((512, 512), Image.LANCZOS)).astype(float)[..., 1]
        rug = np.clip(204 * (rug / rug.mean()) ** .9, 0, 255); mr = np.dstack([np.full_like(rug, 255), rug, np.zeros_like(rug)])
        return {'color': (jpg(c, 86), .5), 'normal': (jpg(n, 90), .5), 'mr': (jpg(mr, 85), .5), 'factor_rugosidad': rug0 / (204 / 255), 'fuerza_relieve': RELIEVE_LISO}
    lado = foto.shape[0]; px = lado * CAPA_M / 4.0; assert abs(px - round(px)) < 1e-6; px = round(px); capas = lado // px; rng = np.random.default_rng(7)
    tono = 1 + .016 * rng.standard_normal(capas)                         # cada capa, un punto más clara u oscura
    surco = 1 - .03 * (1 - perfil_capa(px)) ** 2                         # el surco entre capas, apenas más oscuro (más, bate a media distancia)
    filas = np.repeat(tono, px) * np.tile(surco, capas)
    c = variacion(foto, .9) * filas[:, None, None]; c *= media / c.mean(axis=(0, 1))
    # Relieve: 1024 px = 1 m, 128 capas de 8 px. Perfil de cordón con 8 muestras por píxel, más el grano de la foto.
    S = 8; fino = perfil_capa(PX_CAPA * S) * CORDON_M; paso = CAPA_M / (PX_CAPA * S)
    pend = np.gradient(np.concatenate([fino[-1:], fino, fino[:1]]), paso)[1:-1]
    # normal media de cada píxel (se promedian normales, no pendientes: así el surco no se pasa de fuerte)
    ny = (-pend / np.sqrt(1 + pend ** 2)).reshape(PX_CAPA, S).mean(1); nz = (1 / np.sqrt(1 + pend ** 2)).reshape(PX_CAPA, S).mean(1)
    lado_n = CAPAS * PX_CAPA; mpx = CAPAS * CAPA_M / lado_n
    alto = np.asarray(Image.open(FOTO % 'Height').convert('L').resize((lado_n, lado_n), Image.LANCZOS)).astype(float) / 255 * .0005
    gx = (np.roll(alto, -1, 1) - np.roll(alto, 1, 1)) / (2 * mpx); gy = (np.roll(alto, -1, 0) - np.roll(alto, 1, 0)) / (2 * mpx)
    sy = np.tile(-ny / nz, CAPAS)[:, None] + gy                          # pendiente hacia abajo de la imagen
    n = np.dstack([-gx, SIGNO_Y * sy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    rug = np.asarray(Image.open(FOTO % 'PBRset').convert('RGB').resize((512, 512), Image.LANCZOS)).astype(float)[..., 1]
    rug = np.clip(204 * (rug / rug.mean()) ** .8, 0, 255)
    mr = np.dstack([np.full_like(rug, 255), rug, np.zeros_like(rug)])
    return {'color': (jpg(c, 84), .5), 'normal': (jpg(n * 127.5 + 127.5, 90), 2.0 / (CAPAS * CAPA_M)), 'mr': (jpg(mr, 85), .5), 'factor_rugosidad': rug0 / (204 / 255)}

def suelo(media, color0, rug0):
    foto = np.rot90(np.asarray(Image.open(FOTO % 'Base_Color').convert('RGB')).astype(float))[:, ::-1]
    c = variacion(foto, .6); c *= media / c.mean(axis=(0, 1))
    rug = np.rot90(np.asarray(Image.open(FOTO % 'PBRset').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float)[..., 1])[:, ::-1]
    rug = np.clip(rug0 * 255 * (rug / rug.mean()) ** 1.3, 0, 255)
    mr = np.dstack([np.full_like(rug, 255), rug, np.zeros_like(rug)])
    return {'color': (jpg(c, 84), .5), 'mr': (jpg(mr, 85), .5), 'factor_rugosidad': 1.0}

# Banco de la zona chill (Sergio, 13/12/2026: «dale una textura real al banco de la zona chill y elimina los cojines»):
# tablones de madera de foto (brown_planks_09, repetible), con su relieve y su brillo; se repite cada 2 m.
TABLONES = os.environ.get('FOTO_TABLONES', '/Users/a01234/CEREBRO-DIGITAL/2/CASAS/casa-almadrava-blanes/blender/textures/brown_planks_09_%s_2k.jpg')
def banco(media, color0, rug0):
    foto = lambda k, modo: np.asarray(Image.open(TABLONES % k).convert(modo).resize((1024, 1024), Image.LANCZOS)).astype(float)
    rug = foto('rough', 'L'); mr = np.dstack([np.full_like(rug, 255), rug, np.zeros_like(rug)])
    return {'color': (jpg(foto('diff', 'RGB'), 86), 1.0), 'normal': (jpg(foto('nor_gl', 'RGB'), 90), 1.0), 'mr': (jpg(mr, 85), 1.0), 'factor_rugosidad': 1.0}

MATERIALES = {'hormigon_impreso_repetible': muros, 'hormigon_pulido_suelo_repetible': suelo}
if os.path.exists(TABLONES % 'diff'): MATERIALES['MAT_tela_exterior_ocre_rojizo_gastado_repetible'] = banco
SIGNO_Y = 1    # verde hacia arriba (convención de glTF), comprobado contra el relieve que horneó el tour

raw = open(entrada, 'rb').read()
nj = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + nj]); nb = struct.unpack_from('<I', raw, 20 + nj)[0]; BIN = raw[28 + nj:28 + nj + nb]
if not os.path.exists(FOTO % 'Base_Color'):
    open(salida, 'wb').write(raw); json.dump({'aviso': 'falta la foto de hormigón: texturas sin cambios'}, open(informe, 'w'), ensure_ascii=False); print('texturas: falta la foto, sin cambios'); sys.exit(0)
assert len(J['buffers']) == 1 and all(v['buffer'] == 0 for v in J['bufferViews']), 'se espera un modelo sin comprimir, de un solo búfer'
BV, IM, TX = J['bufferViews'], J['images'], J['textures']
trozos = [BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in BV]
def imagen_de(tex): return TX[tex['index']]['source']
def leer(i): return np.asarray(Image.open(io.BytesIO(trozos[IM[i]['bufferView']])).convert('RGB')).astype(float)
def nueva_imagen(datos, mime, nombre):
    trozos.append(datos); BV.append({'buffer': 0, 'byteLength': len(datos)}); IM.append({'bufferView': len(BV) - 1, 'mimeType': mime, 'name': nombre}); return len(IM) - 1
res, hechas = {}, {}
for nodo in J['nodes']:
    if 'mesh' in nodo and nodo.get('name', '').startswith(PIEZAS_BLANCAS):
        for pr in J['meshes'][nodo['mesh']]['primitives']:
            J['materials'].append({'name': 'blanco_linea_' + nodo['name'], 'doubleSided': J['materials'][pr['material']].get('doubleSided', True),
                                   'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'roughnessFactor': 1.0, 'metallicFactor': 0}})
            pr['material'] = len(J['materials']) - 1
for m in J['materials']:
    hacer = MATERIALES.get(m['name'])
    if m['name'].startswith(COLOR_LISO) and 'baseColorTexture' in m.get('pbrMetallicRoughness', {}):
        pb = m['pbrMetallicRoughness']; media = (leer(imagen_de(pb['baseColorTexture'])).reshape(-1, 3).mean(axis=0) / 255) ** 2.2 * np.array(pb.get('baseColorFactor', [1, 1, 1, 1])[:3])
        m['pbrMetallicRoughness'] = {'baseColorFactor': [round(float(v), 4) for v in media] + [1], 'roughnessFactor': 1.0, 'metallicFactor': 0}; m.pop('normalTexture', None); m.pop('occlusionTexture', None)
        m.setdefault('extras', {}).pop('tile', None); res[m['name']] = {'liso': True, 'antes_kb': 0, 'despues_kb': 0}; continue
    if MUROS_BLANCOS and m['name'].startswith(SUELOS_BLANCOS):
        m['pbrMetallicRoughness'] = {'baseColorFactor': [1, 1, 1, 1], 'roughnessFactor': 1.0, 'metallicFactor': 0}; m.pop('normalTexture', None); m.pop('occlusionTexture', None)
        m.setdefault('extras', {}).pop('tile', None); res[m['name']] = {'blanco': True, 'antes_kb': 0, 'despues_kb': 0}; continue
    if not hacer: continue
    if MUROS_BLANCOS and hacer is muros:
        m['pbrMetallicRoughness'] = {'baseColorFactor': [1, 1, 1, 1], 'roughnessFactor': 1.0, 'metallicFactor': 0}; m.pop('normalTexture', None); m.pop('occlusionTexture', None)
        m.setdefault('extras', {}).pop('tile', None); res[m['name']] = {'blanco': True, 'antes_kb': 0, 'despues_kb': 0}; continue
    p = m['pbrMetallicRoughness']; ic = imagen_de(p['baseColorTexture'])
    clave = (m['name'], hash(trozos[IM[ic]['bufferView']]), imagen_de(p['metallicRoughnessTexture']) is not None and hash(trozos[IM[imagen_de(p['metallicRoughnessTexture'])]['bufferView']]) if p.get('metallicRoughnessTexture') else None)
    antes = sum(len(trozos[IM[imagen_de(t)]['bufferView']]) for t in (p.get('baseColorTexture'), p.get('metallicRoughnessTexture'), m.get('normalTexture')) if t)
    if clave not in hechas:
        media = leer(ic).mean(axis=(0, 1))
        rug0 = p.get('roughnessFactor', 1.0) * (leer(imagen_de(p['metallicRoughnessTexture']))[..., 1].mean() / 255 if p.get('metallicRoughnessTexture') else 1.0)
        t = hacer(media, None, rug0); puesto = {}
        for k, ((datos, mime), tile) in ((k, v) for k, v in t.items() if isinstance(v, tuple)):
            puesto[k] = (nueva_imagen(datos, mime, f"{m['name']}_{k}_web"), tile, len(datos))
        hechas[clave] = (puesto, t['factor_rugosidad'], [round(float(x), 1) for x in media], round(float(rug0), 3), t.get('fuerza_relieve'))
    puesto, factor, media, rug0, fuerza = hechas[clave]
    muestra = TX[p['baseColorTexture']['index']].get('sampler')
    def textura(k):
        TX.append({'source': puesto[k][0], **({'sampler': muestra} if muestra is not None else {})}); return {'index': len(TX) - 1}
    p['baseColorTexture'] = textura('color'); tile = {'map': puesto['color'][1]}
    if 'normal' in puesto:
        m['normalTexture'] = textura('normal'); tile['normalMap'] = puesto['normal'][1]
        if fuerza is not None: m['normalTexture']['scale'] = fuerza
    if 'mr' in puesto:
        p['metallicRoughnessTexture'] = textura('mr'); p['roughnessFactor'] = round(factor, 4); p['metallicFactor'] = 0
        tile['roughnessMap'] = tile['metalnessMap'] = puesto['mr'][1]
    m.setdefault('extras', {})['tile'] = tile
    res[m['name']] = {'color_medio': media, 'rugosidad_media': rug0, 'antes_kb': round(antes / 1024), 'despues_kb': round(sum(v[2] for v in puesto.values()) / 1024), 'kb': {k: round(v[2] / 1024) for k, v in puesto.items()}}

# El banco, con sus UV rehechas (Sergio, 13/12/2026: «el banco de la zona chill tiene la textura mal mapeada»). Las UV
# repetibles que trae son una proyección en caja decidida vértice a vértice: en una pieza de cantos redondeados, los
# triángulos del canto tienen cada vértice proyectado por un eje distinto y la veta sale cruzada. Aquí la proyección
# se decide cara a cara (cada triángulo entero por el eje de su normal, con sus tres vértices propios), con los
# tablones a lo largo del banco arriba y tendidos en los costados.
AC = J['accessors']; TIPO = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; ANCHO = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = AC[i]; v = BV[a['bufferView']]; assert not v.get('byteStride') and 'sparse' not in a
    return np.frombuffer(trozos[a['bufferView']], TIPO[a['componentType']], a['count'] * ANCHO[a['type']], a.get('byteOffset', 0)).reshape(a['count'], -1)
def nuevo_acc(datos, de, objetivo=34962):
    trozos.append(np.ascontiguousarray(datos).tobytes()); BV.append({'buffer': 0, 'byteLength': len(trozos[-1]), 'target': objetivo})
    a = {k: de[k] for k in ('componentType', 'type', 'normalized') if k in de}; a.update(bufferView=len(BV) - 1, count=len(datos))
    if 'min' in de: a['min'] = datos.min(0).tolist(); a['max'] = datos.max(0).tolist()
    AC.append(a); return len(AC) - 1
remapeadas = 0
for me in J['meshes']:
    for p in me['primitives']:
        if J['materials'][p.get('material', 0)]['name'] != 'MAT_tela_exterior_ocre_rojizo_gastado_repetible': continue
        idx = acc(p['indices']).ravel().astype(np.int64) if 'indices' in p else np.arange(AC[p['attributes']['POSITION']]['count'])
        for k, i in list(p['attributes'].items()):
            if k != 'TEXCOORD_0': p['attributes'][k] = nuevo_acc(acc(i)[idx], AC[i])
        P = acc(p['attributes']['POSITION']).astype(np.float64).reshape(-1, 3, 3)
        nf = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); eje = np.repeat(np.abs(nf).argmax(1), 3); P = P.reshape(-1, 3)
        uv = np.empty((len(P), 2), np.float32)   # modelo con la Y hacia arriba: eje 1 = caras de arriba y de abajo
        m = eje == 1; uv[m, 0] = P[m, 0]; uv[m, 1] = P[m, 2]
        m = eje == 2; uv[m, 0] = P[m, 0]; uv[m, 1] = -P[m, 1]
        m = eje == 0; uv[m, 0] = P[m, 2]; uv[m, 1] = -P[m, 1]
        p['attributes']['TEXCOORD_0'] = nuevo_acc(uv / 2.0, {'componentType': 5126, 'type': 'VEC2'}); p.pop('indices', None); remapeadas += len(P) // 3

# Fuera las imágenes y texturas que ya no usa nadie; el resto, en el mismo orden.
usadas_tx = set()
def anota(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k.endswith('Texture') and isinstance(v, dict) and 'index' in v: usadas_tx.add(v['index'])
            else: anota(v)
    elif isinstance(o, list):
        for v in o: anota(v)
anota(J['materials'])
mapa_tx = {v: i for i, v in enumerate(sorted(usadas_tx))}; J['textures'] = [TX[v] for v in sorted(usadas_tx)]
def renum(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k.endswith('Texture') and isinstance(v, dict) and 'index' in v: v['index'] = mapa_tx[v['index']]
            else: renum(v)
    elif isinstance(o, list):
        for v in o: renum(v)
renum(J['materials'])
usadas_im = sorted({t['source'] for t in J['textures']}); mapa_im = {v: i for i, v in enumerate(usadas_im)}
for t in J['textures']: t['source'] = mapa_im[t['source']]
vistas_fuera = {IM[i]['bufferView'] for i in range(len(IM)) if i not in mapa_im}; J['images'] = [IM[i] for i in usadas_im]
quedan = [i for i in range(len(BV)) if i not in vistas_fuera]; mapa_bv = {v: i for i, v in enumerate(quedan)}
def renum_bv(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'bufferView' and isinstance(v, int): o[k] = mapa_bv[v]
            else: renum_bv(v)
    elif isinstance(o, list):
        for v in o: renum_bv(v)
J['bufferViews'] = [BV[i] for i in quedan]; trozos = [trozos[i] for i in quedan]
for k in J:
    if k != 'bufferViews': renum_bv(J[k])
# Todas las imágenes, en WebP si así pesan menos (EXT_texture_webp).
lado_de = {}
for m in J['materials']:
    tope = next((v for k, v in LADO_MAX.items() if m['name'].startswith(k)), None)
    if tope is None: continue
    pb = m.get('pbrMetallicRoughness', {})
    for es_color, tx in ((True, pb.get('baseColorTexture')), (False, pb.get('metallicRoughnessTexture')), (False, m.get('normalTexture'))):
        if tx: lado_de[J['textures'][tx['index']]['source']] = tope if isinstance(tope, int) else tope[0 if es_color else 1]
webp = {'imagenes': 0, 'antes_kb': 0, 'despues_kb': 0}; normales = {J['textures'][m['normalTexture']['index']]['source'] for m in J['materials'] if 'normalTexture' in m}
for i, im in enumerate(J['images']):
    b = trozos[im['bufferView']]
    if (im.get('mimeType') == 'image/webp' and i not in lado_de) or len(b) < 8000: continue
    foto = Image.open(io.BytesIO(b)); reducida = False
    if i in lado_de and max(foto.size) > lado_de[i]: foto = foto.resize((lado_de[i] * foto.size[0] // max(foto.size), lado_de[i] * foto.size[1] // max(foto.size)), Image.LANCZOS); reducida = True
    foto = foto.convert('RGBA' if foto.mode in ('RGBA', 'LA', 'P') and 'transparency' in foto.info or foto.mode == 'RGBA' else 'RGB')
    s = io.BytesIO(); foto.save(s, 'WEBP', quality=90 if i in normales else CALIDAD_WEBP, method=6)
    if reducida or s.tell() < len(b) * .92:
        webp['imagenes'] += 1; webp['antes_kb'] += len(b) // 1024; webp['despues_kb'] += s.tell() // 1024; trozos[im['bufferView']] = s.getvalue(); im['mimeType'] = 'image/webp'
for tx in J['textures']:
    if 'source' in tx and J['images'][tx['source']].get('mimeType') == 'image/webp': tx['extensions'] = {'EXT_texture_webp': {'source': tx.pop('source')}}
if webp['imagenes']:
    for k in ('extensionsUsed', 'extensionsRequired'): J[k] = sorted(set(J.get(k, [])) | {'EXT_texture_webp'})
datos = bytearray()
for v, t in zip(J['bufferViews'], trozos):
    v['byteOffset'] = len(datos); v['byteLength'] = len(t); datos += t; datos += b'\0' * (-len(datos) % 4)
J['buffers'][0]['byteLength'] = len(datos)
cab = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); cab += b' ' * (-len(cab) % 4)
with open(salida, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(cab) + 8 + len(datos)) + struct.pack('<I4s', len(cab), b'JSON') + cab + struct.pack('<I4s', len(datos), b'BIN\0') + bytes(datos))
res['total'] = {'antes_kb': sum(v['antes_kb'] for v in res.values()), 'despues_kb': sum(v['despues_kb'] for v in res.values()), 'imagenes': len(J['images'])}
res['banco_caras_remapeadas'] = remapeadas; res['webp'] = webp
json.dump(res, open(informe, 'w'), ensure_ascii=False, indent=1); print('texturas:', json.dumps(res['total']))
