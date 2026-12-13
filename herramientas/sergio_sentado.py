#!/usr/bin/env python3
"""Sergio sentado en el taburete del estudio: esqueleto y postura propios de la web.

Sergio, 13/12/2026: «Rediseña mejor el esqueleto y sobretodo las poses de sergio sentado, ahora se ve rígido con los
brazos tiesos, debe ser natural». Hasta entonces la figura era el modelo del tour con su postura de silla (`ChairSit`:
asiento de 45 cm con respaldo, manos juntas en el regazo), subida 20 cm para llegar al taburete.

Qué estaba mal y qué hace este guion:
1. Esqueleto. El del tour tiene las caderas a 0,85 m y las rodillas a 0,45: unos 7 y 5 cm por debajo de su sitio en
   un cuerpo de 1,78 (el pantalón ancho, con la entrepierna caída a 0,57, lo oculta de pie). Sentado, el cuerpo se
   doblaba por la entrepierna: tronco demasiado largo, muslos cortos y unos brazos que no llegaban a los muslos sin
   estirarse del todo. Aquí las caderas suben a 0,92 y las rodillas a 0,49, y el reparto de pesos de pelvis, muslo y
   pierna sube con ellas (cada vértice toma los pesos que había a la altura equivalente). La malla se enlaza antes en
   su postura de pie, para que mover articulaciones y pesos no cambie su forma.
2. Postura, hecha para este taburete (asiento a 65 cm sin respaldo, aro reposapiés a 28 cm): cadera sobre el asiento,
   pelvis algo caída hacia atrás y espalda redondeada hacia delante; el pie derecho en el aro y el izquierdo en el
   suelo; el antebrazo derecho descansa sobre el muslo, con la mano cerca de la rodilla, y la mano izquierda sobre el
   muslo izquierdo, con el codo abierto. Codos doblados, hombros sueltos, cabeza levantada.
3. Vida: respira, se mece apenas y mira a un lado y a otro sin prisa. Las manos y los pies no se mueven de su apoyo.

El origen del modelo es el suelo bajo el centro del asiento: la web lo coloca ahí sin medir nada.
Parte del esqueleto con dedos del tour (sin comprimir) y de sus funciones de huesos; el tour no se toca.

Uso: python3 herramientas/sergio_sentado.py [salida.glb.gz]
"""
import os, sys, json, struct, math, copy, gzip, subprocess, tempfile
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from scipy.spatial import cKDTree

RAIZ = Path(__file__).resolve().parents[1]
J = Path(os.environ.get('ALMADRAVA_JUEGO', '/Users/a01234/CLAUDE-ESPACIO/almadrava-juego'))
ORIGEN = J / 'source/exports/sergio-rig-dedos.glb'
RIG_WEB = RAIZ / '.trabajo/sergio-rig-web.glb'
CLIP, DURACION, MUESTRAS = 'Taburete', 12., 121

# --- 1. Esqueleto -----------------------------------------------------------------------------------------------
CADERA, RODILLA = 0.92, 0.49                                  # metros sobre el suelo, de pie
IZQ = dict(cadera=20, rodilla=19, tobillo=18); DER = dict(cadera=24, rodilla=23, tobillo=22)
CUERPO_BAJO = [27, 26, 25, 15, 20, 19, 18, 16, 17, 24, 23, 22, 21]   # pelvis, primera vértebra, piernas y pies
TALLE = 1.08                                                  # por encima de esta altura los pesos no cambian


def lee_glb(p):
    raw = Path(p).read_bytes(); n = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])


def escribe_glb(p, d, binario):
    binario = bytearray(binario); binario.extend(b'\0' * (-len(binario) % 4)); d['buffers'][0]['byteLength'] = len(binario)
    cab = json.dumps(d, separators=(',', ':'), ensure_ascii=False).encode(); cab += b' ' * (-len(cab) % 4)
    Path(p).write_bytes(struct.pack('<III', 0x46546c67, 2, 28 + len(cab) + len(binario)) + struct.pack('<II', len(cab), 0x4e4f534a) + cab
                        + struct.pack('<II', len(binario), 0x004e4942) + bytes(binario))


def huesos(rig):
    """Las funciones de huesos del tour (cinemática, alcance de dos huesos, manos) sobre el esqueleto que se le dé."""
    os.environ['AVATAR_RIG'] = str(rig)
    texto = (J / 'scripts/avatar_motion.py').read_text(); corte = "out=copy.deepcopy(d);out['animations']=[];"
    assert corte in texto, 'El guion de movimientos del tour ha cambiado'
    texto = texto.split(corte)[0]
    for linea in ("if not BACKUP.exists(): BACKUP.write_bytes(TARGET.read_bytes())", "BACKUP.parent.mkdir(parents=True,exist_ok=True)"):
        texto = texto.replace(linea, '')                       # de aquí no se escribe nada en el tour
    G = {'__name__': 'huesos', '__file__': str(J / 'scripts/avatar_motion.py')}
    exec(compile(texto, 'avatar_motion', 'exec'), G); return SimpleNamespace(**G)


def pon(d, binario, acc, datos):
    a = d['accessors'][acc]; v = d['bufferViews'][a['bufferView']]; assert 'byteStride' not in v
    datos = np.ascontiguousarray(datos); o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    assert datos.shape[0] == a['count']; binario[o:o + datos.nbytes] = datos.tobytes()


def esqueleto():
    S = huesos(ORIGEN); d, binario = lee_glb(ORIGEN)
    prim = d['meshes'][0]['primitives'][0]; piel = d['skins'][0]; art = piel['joints']; n = len(S.restVerts)
    # Enlace en la postura de pie: la malla queda como se ve en reposo y cada hueso, sin deformarla.
    M, _ = S.fk(S.empty()); sm = np.stack([M[h] @ S.ibms[j].reshape(4, 4).T for j, h in enumerate(art)])
    JN, W = S.attrs['JOINTS_0'], S.attrs['WEIGHTS_0']; normales = np.zeros((n, 3))
    for c in range(4): normales += np.einsum('nij,nj->ni', sm[JN[:, c]][:, :3, :3], S.attrs['NORMAL']) * W[:, c:c + 1]
    normales /= np.maximum(np.linalg.norm(normales, axis=1, keepdims=True), 1e-9)
    pos = S.restVerts.astype(np.float32)
    pon(d, binario, prim['attributes']['POSITION'], pos); pon(d, binario, prim['attributes']['NORMAL'], normales.astype(np.float32))
    d['accessors'][prim['attributes']['POSITION']].update(min=pos.min(0).tolist(), max=pos.max(0).tolist())
    # Caderas y rodillas, a su altura.
    N = {h: M[h].copy() for h in M}; antes = {}
    for lado in (IZQ, DER):
        for hueso, alto in ((lado['cadera'], CADERA), (lado['rodilla'], RODILLA)):
            antes[hueso] = M[hueso][1, 3] * S.scale; N[hueso][1, 3] = alto / S.scale
        for hueso in (lado['cadera'], lado['rodilla'], lado['tobillo']):   # el tobillo no se mueve: solo cambia de padre
            d['nodes'][hueso]['translation'] = (np.linalg.inv(N[S.parents[hueso]]) @ N[hueso])[:3, 3].tolist()
    pon(d, binario, piel['inverseBindMatrices'], np.stack([np.linalg.inv(N[h]).T.reshape(16) for h in art]).astype(np.float32))
    # Los pesos suben con las articulaciones: cada vértice del cuerpo bajo toma los que había a su altura equivalente.
    V = S.restVerts * S.scale; denso = np.zeros((n, len(art)), np.float32)
    for c in range(4): np.add.at(denso, (np.arange(n), JN[:, c]), W[:, c])
    bajo = denso[:, [S.jointidx[h] for h in CUERPO_BAJO]].sum(1) > 0.5
    suelo = M[IZQ['tobillo']][1, 3] * S.scale
    zona = bajo & (V[:, 1] > suelo) & (V[:, 1] < TALLE); y = V[zona, 1]; izq = V[zona, 0] >= 0
    equivalente = np.where(izq, np.interp(y, [suelo, RODILLA, CADERA, TALLE], [suelo, antes[IZQ['rodilla']], antes[IZQ['cadera']], TALLE]),
                           np.interp(y, [suelo, RODILLA, CADERA, TALLE], [suelo, antes[DER['rodilla']], antes[DER['cadera']], TALLE]))
    dist, ind = cKDTree(V[bajo]).query(np.column_stack([V[zona, 0], equivalente, V[zona, 2]]), k=6)
    a = 1 / (dist ** 2 + 1e-6); a /= a.sum(1, keepdims=True)
    denso[zona] = np.einsum('nk,nkj->nj', a, denso[bajo][ind])
    orden = np.argsort(-denso[zona], axis=1)[:, :4]; w4 = np.take_along_axis(denso[zona], orden, 1); w4 /= w4.sum(1, keepdims=True)
    JN = JN.copy(); W = W.copy(); JN[zona] = orden; W[zona] = w4
    pon(d, binario, prim['attributes']['JOINTS_0'], JN.astype(np.uint8)); pon(d, binario, prim['attributes']['WEIGHTS_0'], W.astype(np.float32))
    d['animations'] = []
    aclaradas = entrepierna(S, d, binario, V, bajo)
    RIG_WEB.parent.mkdir(exist_ok=True); escribe_glb(RIG_WEB, d, binario)
    return {'caderas_antes_m': [round(antes[IZQ['cadera']], 3), round(antes[DER['cadera']], 3)], 'rodillas_antes_m': [round(antes[IZQ['rodilla']], 3), round(antes[DER['rodilla']], 3)],
            'caderas_m': CADERA, 'rodillas_m': RODILLA, 'vertices_con_pesos_nuevos': int(zona.sum()), 'caras_de_entrepierna_aclaradas': aclaradas}, pos


def entrepierna(S, d, binario, V, bajo):
    """La costura de la entrepierna del pantalón viene casi negra en la textura (de pie queda escondida entre las
    piernas; sentado, con los muslos abiertos, se ve): toma el color del pantalón."""
    import io
    from PIL import Image, ImageDraw, ImageFilter
    imagen = d['images'][d['textures'][d['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
    v = d['bufferViews'][imagen['bufferView']]; o = v.get('byteOffset', 0)
    tex = Image.open(io.BytesIO(bytes(binario[o:o + v['byteLength']]))).convert('RGB'); px = np.asarray(tex).astype(np.float32); alto, ancho = px.shape[:2]
    caras = S.acc(S.prim['indices']).reshape(-1, 3); uv = S.attrs['TEXCOORD_0']; c = uv[caras].mean(1); centro = V[caras].mean(1)
    color = px[np.clip((c[:, 1] * alto).astype(int), 0, alto - 1), np.clip((c[:, 0] * ancho).astype(int), 0, ancho - 1)]; luz = color @ np.array([.299, .587, .114])
    pantalon = bajo[caras].all(1) & (centro[:, 1] > .3) & (centro[:, 1] < .8)
    costura = pantalon & (np.abs(centro[:, 0]) < .035) & (centro[:, 1] > .52) & (luz < 120)
    tono = np.median(color[pantalon & (luz > 140)], axis=0)
    mascara = Image.new('L', (ancho, alto), 0); pinta = ImageDraw.Draw(mascara)
    for tri in uv[caras[costura]]: pinta.polygon([(float(u) * ancho, float(w) * alto) for u, w in tri], fill=255, outline=255)
    m = (np.asarray(mascara.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255)[..., None]
    brillo = (px @ np.array([.299, .587, .114], dtype=np.float32))[..., None]
    claro = tono[None, None, :] * (.78 + .14 * np.clip(brillo / 150, 0, 1))           # conserva algo del pliegue
    falta = np.clip((150 - brillo) / 60, 0, 1) * m                                     # solo lo oscuro, solo en la costura
    salida = io.BytesIO(); Image.fromarray(np.clip(px * (1 - falta) + claro * falta, 0, 255).astype(np.uint8)).save(salida, 'JPEG', quality=92)
    binario.extend(b'\0' * (-len(binario) % 4)); d['bufferViews'].append({'buffer': 0, 'byteOffset': len(binario), 'byteLength': salida.tell()})
    binario.extend(salida.getvalue()); imagen['bufferView'] = len(d['bufferViews']) - 1
    return int(costura.sum())


# --- 2. Postura -------------------------------------------------------------------------------------------------
# El taburete, medido en el modelo de la web, en el marco de la figura (x a su izquierda, z hacia delante, metros).
try: ASIENTO = json.loads((RAIZ / 'estudio3d/assets/house-meta.json').read_text())['sergioSentado']['asiento'][2]
except Exception: ASIENTO = 0.651
TABURETE = dict(asiento=ASIENTO, radio=0.18, aro=0.287, radio_aro=0.17, patas=(30, 120, -150, -60))
SOBRE_ASIENTO = 0.09                         # del asiento al centro de la cadera, sentado
CADERA_Z = -0.01                             # la cadera, casi sobre el centro del asiento
# Cabeceo de cada tramo respecto a la vertical (radianes; positivo, hacia delante).
PELVIS, LUMBAR, DORSAL, PECHO, CUELLO, CABEZA = -0.10, 0.04, 0.15, 0.24, 0.07, -0.10
GIRO_PECHO, LADEO_PECHO = 0.07, -0.035       # el pecho mira un poco a su izquierda y carga hacia ese lado
GIRO_CABEZA, LADEO_CABEZA = 0.10, 0.03
HOMBRO_DELANTE, HOMBRO_ABAJO = 0.10, 0.10    # hombros sueltos: un poco adelantados y caídos
PIE_ARO = dict(angulo=-32, giro=-0.10, punta=0.14, bola=0.115)   # dónde pisa el aro el pie derecho y cómo
POLO_RODILLA_IZQ, POLO_RODILLA_DER = (.15, .25, 1.), (-.22, .2, 1.)   # hacia dónde apunta cada rodilla
PIE_SUELO = dict(x=0.11, z=0.335, giro=0.16)
MANO_DER = dict(tramo=0.68, dentro=0.012, alza=0.022, polo=(-0.3, -0.6, -0.75), dedos=0.42, pulgar=0.30, hacia_dentro=0.2)
MANO_IZQ = dict(tramo=0.34, dentro=0.0, alza=0.022, polo=(0.55, -0.4, -0.75), dedos=0.45, pulgar=0.35, hacia_dentro=0.0)
REPARTO_TORSION = 0.55                        # parte del giro de la mano que se lleva el antebrazo
BRAZOS = [(1, 6, 5, 4, 3, MANO_IZQ, IZQ), (-1, 10, 9, 8, 7, MANO_DER, DER)]   # signo, clavícula, hombro, codo, muñeca


def q_de_matriz(R):
    t = np.trace(R)
    if t > 0: s = math.sqrt(t + 1) * 2; q = [(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4]
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]: s = math.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; q = [s / 4, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s, (R[2, 1] - R[1, 2]) / s]
    elif R[1, 1] > R[2, 2]: s = math.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; q = [(R[0, 1] + R[1, 0]) / s, s / 4, (R[1, 2] + R[2, 1]) / s, (R[0, 2] - R[2, 0]) / s]
    else: s = math.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; q = [(R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, s / 4, (R[1, 0] - R[0, 1]) / s]
    return np.array(q)


class Postura:
    def __init__(self):
        self.S = S = huesos(RIG_WEB); self.m = 1 / S.scale
        n = len(S.restVerts); denso = np.zeros((n, len(S.joints)), np.float32)
        for c in range(4): np.add.at(denso, (np.arange(n), S.attrs['JOINTS_0'][:, c]), S.attrs['WEIGHTS_0'][:, c])
        self.pierna = {l['cadera']: np.where(denso[:, [S.jointidx[h] for h in (l['cadera'], l['rodilla'])]].sum(1) > 0.6)[0] for l in (IZQ, DER)}
        self.base = self._piernas(); self.apoyos = {}
        for signo, clav, hombro, codo, mun, cfg, lado in BRAZOS: self.apoyos[mun] = self._apoyo(signo, cfg, lado)

    # Tronco: cada tramo, con su cabeceo, giro y ladeo respecto a la vertical; los hombros, respecto al pecho.
    def _tronco(self, pose, resp=0., mece=0., mira=0., asiente=0.):
        S = self.S; X, Y, Z = [1, 0, 0], [0, 1, 0], [0, 0, 1]
        def tramo(h, cabeceo, giro=0., ladeo=0.): S.setq(pose, h, S.mul(S.aq(Y, giro), S.mul(S.aq(Z, ladeo), S.mul(S.aq(X, cabeceo), S.RESTWQ[h]))))
        tramo(15, LUMBAR, .3 * GIRO_PECHO, .3 * LADEO_PECHO)
        tramo(14, DORSAL - .006 * resp, .7 * GIRO_PECHO + .010 * mece, .7 * LADEO_PECHO + .004 * mece)
        tramo(13, PECHO - .012 * resp, GIRO_PECHO + .016 * mece, LADEO_PECHO + .006 * mece)
        pose['s'][14] = np.array([1 + .004 * resp, 1 + .002 * resp, 1 + .012 * resp])        # el pecho se llena
        tramo(2, CUELLO - .006 * resp + .5 * asiente, GIRO_PECHO + .4 * (GIRO_CABEZA + mira), .5 * LADEO_CABEZA)
        tramo(1, CABEZA + asiente, GIRO_PECHO + GIRO_CABEZA + mira, LADEO_CABEZA)
        _, q = S.fk(pose); pecho = S.mul(q[13], S.inv(S.RESTWQ[13]))
        for signo, clav, *_ in BRAZOS:
            suelto = S.mul(S.aq(Y, -signo * HOMBRO_DELANTE), S.aq(Z, -signo * (HOMBRO_ABAJO - .012 * resp)))
            S.setq(pose, clav, S.mul(pecho, S.mul(suelto, S.RESTWQ[clav])))

    # Pelvis sobre el asiento y piernas: la izquierda baja al suelo, la derecha recoge el pie en el aro.
    def _piernas(self):
        S, m, T = self.S, self.m, TABURETE; pose = S.empty()
        S.setq(pose, 27, S.mul(S.aq([1, 0, 0], PELVIS), S.RESTWQ[27]))
        M, _ = S.fk(pose); centro = (M[IZQ['cadera']][:3, 3] + M[DER['cadera']][:3, 3]) / 2
        destino = np.array([0, (T['asiento'] + SOBRE_ASIENTO) * m, CADERA_Z * m])
        pose['t'][27] = S.RESTT[27] + np.linalg.inv(M[S.parents[27]][:3, :3]) @ (destino - centro)
        pie = lambda h, giro, punta: S.setq(pose, h, S.mul(S.aq([0, 1, 0], giro), S.mul(S.aq([1, 0, 0], punta), S.RESTWQ[h])))
        izq, der = S.LEGS[0], S.LEGS[1]
        A = np.array([PIE_SUELO['x'], S.RESTM[izq['ankle']][1, 3] * S.scale, PIE_SUELO['z']]) * m
        for _ in range(4):
            S.ik(pose, izq['hip'], izq['knee'], izq['ankle'], A, S.unit(np.array(POLO_RODILLA_IZQ))); pie(izq['ankle'], PIE_SUELO['giro'], 0.)
            A[1] -= S.skinned(pose, izq['vertices'])[:, 1].min()
        ang = math.radians(PIE_ARO['angulo']); aro = np.array([math.sin(ang), 0, math.cos(ang)]) * T['radio_aro']
        adelante = np.array([math.sin(PIE_ARO['giro']), 0, math.cos(PIE_ARO['giro'])])
        B = (aro - adelante * PIE_ARO['bola'] + np.array([0, T['aro'] + .10, 0])) * m
        for _ in range(5):
            S.ik(pose, der['hip'], der['knee'], der['ankle'], B, S.unit(np.array(POLO_RODILLA_DER))); pie(der['ankle'], PIE_ARO['giro'], PIE_ARO['punta'])
            P = S.skinned(pose, der['vertices']) * S.scale; sobre = np.abs(np.hypot(P[:, 0], P[:, 2]) - T['radio_aro']) < .018
            assert sobre.any(), 'El pie derecho no pasa sobre el aro'
            B[1] += (T['aro'] - P[sobre, 1].min()) * m
        return pose

    # Dónde descansa cada mano: un punto de la cara de arriba del muslo, con su inclinación.
    def _apoyo(self, signo, cfg, lado):
        S, m = self.S, self.m; M, _ = S.fk(self.base)
        cad, rod = M[lado['cadera']][:3, 3] * S.scale, M[lado['rodilla']][:3, 3] * S.scale
        p = cad + (rod - cad) * cfg['tramo']; p[0] -= signo * cfg['dentro']
        V = S.skinned(self.base, self.pierna[lado['cadera']]) * S.scale
        cerca = V[np.hypot(V[:, 0] - p[0], V[:, 2] - p[2]) < .045]; cara = cerca[cerca[:, 1] > cerca[:, 1].max() - .035]
        c = cara.mean(0); _, _, vt = np.linalg.svd(cara - c); normal = vt[2] * (1 if vt[2][1] > 0 else -1)
        return dict(punto=c, normal=normal, muslo=S.unit(rod - cad))

    def _brazos(self, pose, dedos=0.):
        S, m = self.S, self.m; angulos = {}
        for signo, clav, hombro, codo, mun, cfg, lado in BRAZOS:
            ap = self.apoyos[mun]; destino = (ap['punto'] + ap['normal'] * cfg['alza']) * m
            S.ik(pose, hombro, codo, mun, destino, S.unit(np.array(cfg['polo'], dtype=float)))
            M, _ = S.fk(pose); antebrazo = S.unit(M[mun][:3, 3] - M[codo][:3, 3])
            # La mano sigue al antebrazo, tumbada sobre el muslo, con la palma hacia él.
            n = ap['normal']; hacia = S.unit(antebrazo - np.dot(antebrazo, n) * n)
            lateral = np.cross(n, hacia); hacia = S.unit(hacia + lateral * signo * cfg['hacia_dentro'])
            e = next(e for _, e in S.HAND[mun] if e['kind'] == 'finger')
            h = S.unit(np.array(e['handAxis'])); pl = np.array(e['palmAxis']); pl = S.unit(pl - np.dot(pl, h) * h)
            local = np.column_stack([h, pl, np.cross(h, pl)]); mundo = np.column_stack([hacia, -n, np.cross(hacia, -n)])
            # El giro de la mano no se queda todo en la muñeca (retorcería el puño): el antebrazo gira con ella.
            quiere = q_de_matriz(mundo @ local.T); _, q = S.fk(pose); r = S.mul(quiere, S.inv(q[mun]))
            if r[3] < 0: r = -r
            torsion = 2 * math.atan2(float(np.dot(r[:3], antebrazo)), float(r[3]))
            S.setq(pose, codo, S.mul(S.aq(antebrazo, REPARTO_TORSION * torsion), q[codo])); S.setq(pose, mun, quiere)
            S.hand_shape(pose, mun, cfg['dedos'] + dedos * (1 if signo < 0 else .5), cfg['pulgar'], .3)
            M, _ = S.fk(pose); a, b = M[hombro][:3, 3] - M[codo][:3, 3], M[mun][:3, 3] - M[codo][:3, 3]
            angulos[mun] = math.degrees(math.acos(np.clip(np.dot(S.unit(a), S.unit(b)), -1, 1)))
        return angulos

    def en(self, p):
        """La postura en la fase p del bucle (0 a 1)."""
        S = self.S; pose = copy.deepcopy(self.base); f = 2 * math.pi * p
        mira = S.curve(p, [(0, 0), (.10, 0), (.24, .22), (.40, .18), (.54, 0), (.66, -.38), (.80, -.32), (.93, 0), (1, 0)])
        asiente = S.curve(p, [(0, 0), (.24, -.02), (.40, -.02), (.54, 0), (.60, .05), (.66, 0), (1, 0)])
        self._tronco(pose, resp=math.sin(3 * f), mece=math.sin(f), mira=mira, asiente=asiente)
        self.codos = self._brazos(pose, dedos=.025 * math.sin(2 * f)); return pose


# --- 3. El modelo que viaja ---------------------------------------------------------------------------------------
TIPOS = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def construye():
    informe, _ = esqueleto(); P = Postura(); S = P.S
    poses = [P.en(i / (MUESTRAS - 1)) for i in range(MUESTRAS)]; poses[-1] = copy.deepcopy(poses[0])
    P.en(0); informe['codos_grados'] = {'izquierdo': round(180 - P.codos[3], 1), 'derecho': round(180 - P.codos[7], 1)}
    return P, poses, informe


def guarda(P, poses, informe, salida):
    S = P.S; d, binario = lee_glb(RIG_WEB); binario = bytearray(binario[:d['buffers'][0]['byteLength']])

    def anade(datos, ctipo, atipo, limites=False):
        binario.extend(b'\0' * (-len(binario) % 4)); datos = np.asarray(datos, dtype=TIPOS[ctipo])
        d['bufferViews'].append({'buffer': 0, 'byteOffset': len(binario), 'byteLength': datos.nbytes}); binario.extend(datos.tobytes())
        a = {'bufferView': len(d['bufferViews']) - 1, 'componentType': ctipo, 'count': len(datos), 'type': atipo}
        if limites: a.update(min=datos.min(axis=0).reshape(-1).tolist(), max=datos.max(axis=0).reshape(-1).tolist())
        d['accessors'].append(a); return len(d['accessors']) - 1

    clip = {'name': CLIP, 'channels': [], 'samplers': []}; tiempo = anade(np.linspace(0, DURACION, MUESTRAS).reshape(-1, 1), 5126, 'SCALAR', True)
    quietos = 0
    for clave, prop, atipo in (('q', 'rotation', 'VEC4'), ('t', 'translation', 'VEC3'), ('s', 'scale', 'VEC3')):
        for h in sorted({h for pose in poses for h in pose[clave]}):
            reposo = S.RESTQ[h] if clave == 'q' else S.RESTT[h] if clave == 't' else np.array(d['nodes'][h].get('scale', [1, 1, 1]), dtype=float)
            v = np.array([pose[clave].get(h, reposo) for pose in poses])
            if clave == 'q':
                for i in range(1, len(v)):
                    if np.dot(v[i - 1], v[i]) < 0: v[i] *= -1
            d['nodes'][h][prop] = [float(x) for x in v[0]]            # la postura queda también en el propio hueso
            if np.abs(v - v[0]).max() < 1e-5: quietos += 1; continue   # lo que no se mueve no lleva pista
            clip['channels'].append({'sampler': len(clip['samplers']), 'target': {'node': h, 'path': prop}})
            clip['samplers'].append({'input': tiempo, 'output': anade(v, 5126, atipo), 'interpolation': 'LINEAR'})
    d['animations'] = [clip]
    V = S.skinned(poses[0]) * S.scale
    caja = {'ancho': round(float(V[:, 0].max() - V[:, 0].min()), 2), 'alto': round(float(V[:, 1].max()), 2), 'fondo': round(float(V[:, 2].max() - V[:, 2].min()), 2),
            'delante': round(float((V[:, 2].max() + V[:, 2].min()) / 2), 2), 'izquierda': round(float((V[:, 0].max() + V[:, 0].min()) / 2), 2)}
    datos = {'clip': CLIP, 'duracion': DURACION, 'asiento': TABURETE['asiento'], 'caja': caja}
    raiz = d['scenes'][0]['nodes'][0]; d['nodes'][raiz].setdefault('extras', {})['sentado'] = datos
    informe.update(pistas=len(clip['channels']), huesos_quietos=quietos, caja=caja)
    with tempfile.TemporaryDirectory() as t:
        t = Path(t); escribe_glb(t / 'a.glb', d, binario)
        subprocess.run([sys.executable, str(J / 'scripts/avatar_pack.py'), str(t / 'a.glb'), str(t / 'b.glb')], check=True, capture_output=True)
        subprocess.run(['node', str(J / 'scripts/compress-scene-meshopt.mjs'), str(t / 'b.glb'), str(t / 'c.glb'), str(t / 'compresion.json')], check=True, capture_output=True)
        glb = (t / 'c.glb').read_bytes()
    with gzip.GzipFile(salida, 'wb', compresslevel=9, mtime=0) as f: f.write(glb)
    informe.update(bytes_glb=len(glb), bytes_gz=Path(salida).stat().st_size)
    return informe


if __name__ == '__main__':
    salida = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / 'estudio3d/assets/sergio-sentado.glb.gz'
    P, poses, informe = construye()
    print(json.dumps(guarda(P, poses, informe, salida), ensure_ascii=False, indent=1))
