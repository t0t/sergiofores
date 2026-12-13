"""Capturas de la web 3D para el vault: entrada, cada parada del menú de lugares (salvo «Zona chill», que encuadra el cartel cortado) y
el móvil, en JPG con la fecha, a 0/TEMAS/web-sergio-fores/. Con la web servida en http://localhost:8001 (python3 -m http.server 8001).
Uso: python3 herramientas/capturas.py"""
import asyncio, re, unicodedata, datetime, pathlib, subprocess, tempfile
from playwright.async_api import async_playwright
DESTINO=pathlib.Path(__file__).resolve().parents[3]/'0'/'TEMAS'/'web-sergio-fores'
FECHA=datetime.date.today().isoformat()
OUT=tempfile.mkdtemp()
SALTAR={'zona-chill'}
def slug(s): return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip('-')
async def abrir(b, vp, dpr, movil=False):
    ctx=await b.new_context(viewport=vp, device_scale_factor=dpr, is_mobile=movil, has_touch=movil)
    pg=await ctx.new_page()
    await pg.goto('http://localhost:8001/', wait_until='load')
    await pg.wait_for_function('window.__estudioListo===true && window.__almadrava?.getState().playing', timeout=240000)
    await pg.add_style_tag(content='.guia{display:none!important}')
    await pg.wait_for_timeout(5000)
    return pg
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'])
        pg=await abrir(b,{'width':1600,'height':900},2)
        await pg.screenshot(path=f'{OUT}/escritorio-entrada.png')
        pois=await pg.evaluate('window.__almadrava.getPOIs().map(p=>p.name)')
        for i,n in enumerate(pois):
            if slug(n) in SALTAR: continue
            await pg.evaluate(f'document.querySelector(\'[data-place="{i}"]\').click()')
            await pg.wait_for_timeout(5000)
            await pg.screenshot(path=f'{OUT}/escritorio-{slug(n)}.png'); print('ok',n)
        m=await abrir(b,{'width':390,'height':844},3,True)
        await m.screenshot(path=f'{OUT}/movil-entrada.png'); print('ok móvil')
        await b.close()
    for f in pathlib.Path(OUT).glob('*.png'):
        nombre=f.stem.replace('escritorio-','').replace('movil-','movil-')
        subprocess.run(['sips','-s','format','jpeg','-s','formatOptions','88',str(f),'--out',str(DESTINO/f'web-3d-{nombre}-{FECHA}.jpg')],check=True,capture_output=True)
    print('en', DESTINO)
asyncio.run(main())
