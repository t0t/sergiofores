"""Inventario de las texturas de un modelo .glb(.gz): tamaño, formato, uso y memoria gráfica que ocupan sin comprimir.
Uso: python3 herramientas/texturas_inventario.py estudio3d/assets/house.glb.gz [--todas]
"""
import sys, gzip, json, struct, collections

def leer(p):
    raw = (gzip.open(p) if p.endswith('.gz') else open(p, 'rb')).read()
    n = struct.unpack_from('<I', raw, 12)[0]; return json.loads(raw[20:20 + n]), raw, 20 + n + 8

def medida(b):
    """(ancho, alto, formato) de una imagen PNG, JPEG, WebP o KTX2 a partir de sus bytes."""
    if b[:8] == b'\x89PNG\r\n\x1a\n': return struct.unpack_from('>II', b, 16) + ('png',)
    if b[:12] == b'\xabKTX 20\xbb\r\n\x1a\n': return struct.unpack_from('<II', b, 20) + ('ktx2',)
    if b[:4] == b'RIFF' and b[8:12] == b'WEBP':
        c = b[12:16]
        if c == b'VP8X': return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little'), 'webp'
        if c == b'VP8 ': return struct.unpack_from('<H', b, 26)[0] & 0x3fff, struct.unpack_from('<H', b, 28)[0] & 0x3fff, 'webp'
        v = int.from_bytes(b[21:25], 'little'); return (v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1, 'webp'
    if b[:2] == b'\xff\xd8':
        i = 2
        while i < len(b) - 9:
            if b[i] != 0xff: i += 1; continue
            m = b[i + 1]
            if m in (0xc0, 0xc1, 0xc2): h, w = struct.unpack_from('>HH', b, i + 5); return w, h, 'jpeg'
            i += 2 + (struct.unpack_from('>H', b, i + 2)[0] if m not in (0xd8, 0x01) and not 0xd0 <= m <= 0xd7 else 0)
    return 0, 0, '?'

def fuente(t):
    e = t.get('extensions', {})
    return t.get('source', e.get('KHR_texture_basisu', e.get('EXT_texture_webp', {})).get('source'))

def usos(J):
    """Por imagen, en qué papel la usan los materiales: baseColor, normal, metallicRoughness, emissive, occlusion…"""
    u = collections.defaultdict(set)
    def rec(o, ruta):
        if isinstance(o, dict):
            if isinstance(o.get('index'), int) and ruta and ruta[-1].lower().endswith('texture'): u[fuente(J['textures'][o['index']])].add(ruta[-1].replace('Texture', ''))
            for k, v in o.items(): rec(v, ruta + [k])
        elif isinstance(o, list):
            for v in o: rec(v, ruta)
    for m in J.get('materials', []): rec(m, [])
    return u

def inventario(p):
    J, raw, b0 = leer(p); u = usos(J); filas = []
    for i, im in enumerate(J.get('images', [])):
        bv = J['bufferViews'][im['bufferView']]; o = b0 + bv.get('byteOffset', 0); w, h, f = medida(raw[o:o + bv['byteLength']])
        filas.append({'i': i, 'nombre': im.get('name', ''), 'w': w, 'h': h, 'formato': f, 'bytes': bv['byteLength'], 'usos': sorted(u.get(i, [])), 'gpu': w * h * 4 * 4 / 3})
    return filas

if __name__ == '__main__':
    F = inventario(sys.argv[1]); todas = '--todas' in sys.argv
    for r in sorted(F, key=lambda r: -r['gpu'])[:None if todas else 14]:
        print(f"{r['w']:5d}x{r['h']:<5d} {r['formato']:5s} {r['bytes'] / 1e3:7.0f} KB  GPU {r['gpu'] / 1e6:5.1f} MB  {r['nombre'][:42]:42s} {','.join(r['usos'])}")
    lado = collections.Counter(max(r['w'], r['h']) for r in F); papel = collections.Counter(x for r in F for x in r['usos'])
    gpu = sum(r['gpu'] for r in F)
    print(f"{len(F)} imágenes · {sum(r['bytes'] for r in F) / 1e6:.1f} MB de descarga · por lado mayor {sorted(lado.items())} · {dict(papel)}")
    print(f"memoria gráfica: {gpu / 1e6:.0f} MB sin comprimir (RGBA con mipmaps) · {gpu / 4e6:.0f} MB a 8 bits por píxel (KTX2)")
