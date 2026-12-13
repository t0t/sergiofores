"""Capturas de la web 3D para el vault, dentro de una ventana de navegador con la dirección sergiofores.es: la entrada, cada
parada del menú de lugares y el móvil, en JPG con la fecha, a CEREBRO-DIGITAL/0/TEMAS/web-sergio-fores/.
Con la web servida en local (python3 -m http.server 8001).
Uso: python3 herramientas/capturas.py [http://localhost:8001/]"""
import asyncio, datetime, pathlib, re, sys, tempfile, unicodedata
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8001/'
DESTINO = pathlib.Path('/Users/a01234/CEREBRO-DIGITAL/0/TEMAS/web-sergio-fores')
FECHA = datetime.date.today().isoformat()
DIRECCION = 'sergiofores.es'
SF = '/System/Library/Fonts/SFNS.ttf'


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).strip('-')


def ventana(png, k, movil=False):
    """La captura dentro de una ventana de navegador oscura: en escritorio, barra con los tres botones, las flechas y la dirección;
    en el móvil, la barra de arriba con la dirección. `k`: px por punto (la escala de la captura)."""
    web = Image.open(png).convert('RGB')
    W, H = web.size
    barra = int((58 if movil else 44) * k)
    radio = int((22 if movil else 10) * k)
    lienzo = Image.new('RGBA', (W, H + barra), (0, 0, 0, 0))
    marco = Image.new('RGB', (W, H + barra), (32, 33, 36))
    marco.paste(web, (0, barra))
    d = ImageDraw.Draw(marco)
    letra = ImageFont.truetype(SF, int(14 * k))
    if movil:
        x0, x1, y0, y1 = int(14 * k), W - int(14 * k), int(10 * k), barra - int(10 * k)
        d.rounded_rectangle((x0, y0, x1, y1), radius=int(12 * k), fill=(56, 57, 61))
        tw = d.textlength(DIRECCION, font=letra)
        d.text(((W - tw) / 2, (y0 + y1) / 2), DIRECCION, font=letra, fill=(232, 234, 237), anchor='lm')
    else:
        for i, color in enumerate(((255, 95, 87), (254, 188, 46), (40, 200, 64))):
            cx, cy, r = int((18 + 20 * i) * k), barra // 2, int(6 * k)
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)
        gris = (154, 160, 166); g = int(1.6 * k); cy = barra // 2
        for x, sentido in ((88, -1), (114, 1)):  # atrás y adelante
            x = int(x * k); a = int(6 * k)
            d.line((x - a, cy, x + a, cy), fill=gris, width=g)
            p = x + sentido * a
            d.line((p, cy, p - sentido * int(4 * k), cy - int(4 * k)), fill=gris, width=g)
            d.line((p, cy, p - sentido * int(4 * k), cy + int(4 * k)), fill=gris, width=g)
        x, r = int(142 * k), int(6 * k)  # recargar
        d.arc((x - r, cy - r, x + r, cy + r), 40, 330, fill=gris, width=g)
        x0, x1, y0, y1 = int(168 * k), W - int(16 * k), int(7 * k), barra - int(7 * k)
        d.rounded_rectangle((x0, y0, x1, y1), radius=(y1 - y0) // 2, fill=(56, 57, 61))
        cx, r = x0 + int(16 * k), int(6 * k)  # el candado de «sitio seguro», como círculo con la i
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=gris, width=max(1, int(1.2 * k)))
        d.text((cx, cy), 'i', font=ImageFont.truetype(SF, int(9 * k)), fill=gris, anchor='mm')
        d.text((x0 + int(32 * k), cy), DIRECCION, font=letra, fill=(232, 234, 237), anchor='lm')
    mascara = Image.new('L', marco.size, 0)
    ImageDraw.Draw(mascara).rounded_rectangle((0, 0, W - 1, H + barra - 1), radius=radio, fill=255)
    lienzo.paste(marco, (0, 0), mascara)
    fondo = Image.new('RGB', lienzo.size, (255, 255, 255))  # JPG sin transparencia: las esquinas, en blanco
    fondo.paste(lienzo, (0, 0), lienzo)
    return fondo


async def abrir(b, vp, k, movil=False):
    ctx = await b.new_context(viewport=vp, device_scale_factor=k, is_mobile=movil, has_touch=movil)
    pg = await ctx.new_page()
    await pg.goto(URL, wait_until='load')
    await pg.wait_for_function('window.__estudioListo===true && window.__almadrava?.getState().playing', timeout=240000)
    await pg.add_style_tag(content='.guia{display:none!important}')  # la guía de teclas se va sola a los pocos segundos
    await pg.wait_for_timeout(5000)
    return pg


async def main():
    tmp = pathlib.Path(tempfile.mkdtemp())
    hechas = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        pg = await abrir(b, {'width': 1600, 'height': 900}, 2)
        await pg.screenshot(path=tmp / 'entrada.png'); hechas.append(('entrada', 2, False))
        for i, n in enumerate(await pg.evaluate('window.__almadrava.getPOIs().map(p=>p.name)')):
            await pg.evaluate(f'document.querySelector(\'[data-place="{i}"]\').click()')
            await pg.wait_for_timeout(5000)
            await pg.screenshot(path=tmp / f'{slug(n)}.png'); hechas.append((slug(n), 2, False))
        m = await abrir(b, {'width': 390, 'height': 844}, 3, True)
        await m.screenshot(path=tmp / 'movil-entrada.png'); hechas.append(('movil-entrada', 3, True))
        await b.close()
    for nombre, k, movil in hechas:
        destino = DESTINO / f'web-3d-{nombre}-{FECHA}-ventana.jpg'
        ventana(tmp / f'{nombre}.png', k, movil).save(destino, quality=88)
        print(destino)


asyncio.run(main())
