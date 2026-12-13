// Plantas del patio para la web: de la exportación del .blend (herramientas/plantas_blend.py) deja una malla por
// especie, soldada y reducida con cuidado (meshoptimizer, que conserva la forma de cada hoja; el .blend las traía
// reducidas a 4.000 caras con las hojas rotas), y sus imágenes a tamaño de web: color y, donde lo hay, relieve.
// Sale ya comprimido (enteros + meshopt + WebP).
// Uso: node herramientas/plantas_web.mjs entrada.glb salida.glb informe.json
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const G = '/Users/a01234/.npm-packages/lib/node_modules/@gltf-transform/cli/node_modules';
const {NodeIO} = await import(`${G}/@gltf-transform/core/dist/index.modern.js`);
const {ALL_EXTENSIONS, EXTTextureWebP, EXTMeshoptCompression} = await import(`${G}/@gltf-transform/extensions/dist/index.modern.js`);
const {prune, simplifyPrimitive, weld, reorder, quantize} = await import(`${G}/@gltf-transform/functions/dist/functions.modern.js`);
const {MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder} = await import(`${G}/meshoptimizer/index.js`);

// triangulos: tope por especie (null: la malla del .blend ya es ligera). color, relieve: lado de la imagen en px.
const ESPECIES = {
  colocasia:          {triangulos: 12000, color: 1024, relieve: 512, rugosidad: .5},
  filodendro:         {triangulos: 16000, color: 1024, relieve: 512, rugosidad: .5},
  strelitzia_nicolai: {triangulos: 16000, color: 1024, relieve: 512, rugosidad: .5},
  strelitzia_reginae: {triangulos: 12000, color: 1024, relieve: 512, rugosidad: .55},
  cordyline:          {triangulos: 10000, color: 1024, relieve: 512, rugosidad: .5},
  lentisco:           {triangulos: null, color: 768, relieve: 0, rugosidad: .8},
  palmito:            {triangulos: null, color: 768, relieve: 0, rugosidad: .75},
  hojas_largas:       {triangulos: null, color: 1024, relieve: 512, rugosidad: .6, recorte: true},
};
const PREFIJO = 'planta_web_', ERROR = .02;
const [entrada, salida, informeRuta] = process.argv.slice(2);
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder}), doc = await io.read(entrada), raiz = doc.getRoot();

// Imagen a su tamaño de web (Pillow), en WebP: con transparencia donde la hoja se recorta.
const PY = `import sys, io
from PIL import Image
lado, formato, calidad = int(sys.argv[1]), sys.argv[2], int(sys.argv[3])
im = Image.open(io.BytesIO(sys.stdin.buffer.read())); im = im.convert(formato)
if max(im.size) > lado: im = im.resize((lado, lado * im.size[1] // im.size[0]), Image.LANCZOS)
b = io.BytesIO(); im.save(b, 'WEBP', quality=calidad, method=6); sys.stdout.buffer.write(b.getvalue())`;
const hechas = new Map();
function imagen(tex, lado, formato, calidad) {
  if (!tex) return 0;
  if (!hechas.has(tex)) {
    const datos = execFileSync('python3', ['-c', PY, String(lado), formato, String(calidad)], {input: Buffer.from(tex.getImage()), maxBuffer: 1 << 28, timeout: 120000});
    tex.setImage(new Uint8Array(datos)).setMimeType('image/webp'); hechas.set(tex, datos.length);
  }
  return Math.round(hechas.get(tex) / 1024);
}

for (const n of raiz.listNodes()) if (!n.getName().startsWith(PREFIJO) || !ESPECIES[n.getName().slice(PREFIJO.length)]) n.dispose();
await doc.transform(prune(), weld());
const informe = {};
for (const n of raiz.listNodes()) {
  const especie = n.getName().slice(PREFIJO.length), cfg = ESPECIES[especie], malla = n.getMesh(), dato = informe[especie] = {};
  malla.setName(especie);
  for (const prim of malla.listPrimitives()) {
    const antes = prim.getIndices().getCount() / 3; dato.triangulos_antes = (dato.triangulos_antes ?? 0) + antes;
    if (cfg.triangulos && antes > cfg.triangulos) simplifyPrimitive(prim, {simplifier: MeshoptSimplifier, ratio: cfg.triangulos / antes, error: ERROR});
    dato.triangulos = (dato.triangulos ?? 0) + prim.getIndices().getCount() / 3; dato.vertices = (dato.vertices ?? 0) + prim.getAttribute('POSITION').getCount();
    const m = prim.getMaterial(); m.setName('planta_' + especie);
    dato.color_kb = imagen(m.getBaseColorTexture(), cfg.color, cfg.recorte ? 'RGBA' : 'RGB', 80);
    if (cfg.relieve) dato.relieve_kb = imagen(m.getNormalTexture(), cfg.relieve, 'RGB', 84); else m.setNormalTexture(null);
    m.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setMetallicFactor(0).setRoughnessFactor(cfg.rugosidad);
    if (cfg.recorte) m.setAlphaMode('MASK').setAlphaCutoff(.5).setDoubleSided(true); else m.setAlphaMode('OPAQUE');
  }
}
doc.createExtension(EXTTextureWebP).setRequired(true);
// Vértices en enteros (posición 14 bits, normal 8, UV 12) y comprimidos con meshopt, como el modelo de la casa.
await doc.transform(prune(), reorder({encoder: MeshoptEncoder}), quantize({quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12}));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE});
await io.write(salida, doc);
informe.total = {triangulos: Object.values(informe).reduce((s, d) => s + d.triangulos, 0), kb: Math.round(fs.statSync(salida).size / 1024)};
fs.writeFileSync(informeRuta, JSON.stringify(informe, null, 1)); console.log('plantas:', JSON.stringify(informe.total));
