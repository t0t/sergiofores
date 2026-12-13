#!/bin/zsh
# Rehace los datos 3D de la web a partir de su propio modelo (modelo/casa-web.blend → herramientas/exportar_modelo.sh →
# herramientas/hornear_luz.sh). Del tour de Almadrava solo se leen guiones, Sergio, cielo y paisaje:
#   1. recorta el modelo sin comprimir a lo que enseña la web (herramientas/recortar_zonas.py),
#   2. le quita los triángulos que no se ven desde ningún sitio al que se llega (herramientas/visibilidad.py los mide,
#      unos minutos, solo si el modelo recortado ha cambiado; herramientas/quitar_ocultos.py los quita),
#   3. da materia de foto al hormigón de muros y suelo (herramientas/texturas_web.py) y lo comprime pieza a pieza
#      con meshopt (el compresor del propio tour) y gzip,
#   4. adapta los metadatos (herramientas/meta_web.py) y saca los cuadros a más resolución.
# Antes, si ha cambiado el .blend de la web: zsh herramientas/exportar_modelo.sh; y si ha cambiado la casa, el
# arreglo del estudio o el sol: zsh herramientas/hornear_luz.sh.
#   zsh herramientas/actualizar.sh
set -e
RAIZ=${0:A:h:h}; J=${ALMADRAVA_JUEGO:-/Users/a01234/CLAUDE-ESPACIO/almadrava-juego}
CUADROS=${CUADROS:-/Users/a01234/CEREBRO-DIGITAL/2/CASAS/casa-almadrava-blanes/blender/textures_cuadros}
T=$(mktemp -d); A="$RAIZ/estudio3d/assets"; cd "$RAIZ"
CASA="$RAIZ/.trabajo/casa_luz.glb"   # el modelo del tour con el estudio arreglado y la luz de la web (hornear_luz.sh)
[[ -f $CASA ]] || { echo "Falta $CASA: lanza antes zsh herramientas/hornear_luz.sh"; exit 1; }
[[ "$RAIZ/.trabajo/casa.glb" -nt $CASA ]] && echo "Aviso: el modelo de la web es más nuevo que la luz horneada; toca zsh herramientas/hornear_luz.sh"
python3 herramientas/recortar_zonas.py "$CASA" "$T/recorte.glb" herramientas/informes/recorte.json
# Lo que no se ve: la medida se guarda con la firma del modelo recortado y solo se repite si este cambia.
VIS="$RAIZ/.trabajo/visibles.json"; FIRMA=$(shasum "$T/recorte.glb" | cut -d' ' -f1)
if ! grep -q "\"firma\": \"$FIRMA\"" "$VIS" 2>/dev/null; then
  echo "Midiendo qué se ve (unos minutos)…"
  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --factory-startup -b --python herramientas/visibilidad.py -- "$T/recorte.glb" "$VIS" > "$RAIZ/.trabajo/visibilidad.log" 2>&1 || { tail -5 "$RAIZ/.trabajo/visibilidad.log"; exit 1; }
fi
python3 herramientas/quitar_ocultos.py "$T/recorte.glb" "$VIS" "$T/visible.glb" herramientas/informes/visibilidad.json
SOLO_COMPACTAR=1 python3 herramientas/recortar_zonas.py "$T/visible.glb" "$T/compacto.glb" "$T/compactado.json" > /dev/null
python3 herramientas/texturas_web.py "$T/compacto.glb" "$T/casa.glb" herramientas/informes/texturas.json   # materia de hormigón real en muros y suelo
node "$J/scripts/compress-scene-meshopt.mjs" "$T/casa.glb" "$T/house.glb" "$T/compresion.json" > /dev/null
gzip -9 -c "$T/house.glb" > "$A/house.glb.gz"
cp "$J/dist/assets/daylight.hdr" "$A/daylight.hdr"
# El paisaje de fondo (2048 × 1024) se recodifica: en el tour pesa 1,7 MB.
python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], 'WEBP', quality=82, method=6)" "$J/dist/assets/almadrava-landscape-360.webp" "$A/almadrava-landscape-360.webp"
python3 herramientas/movimientos.py "$J/dist/assets/sergio.glb.gz" "$A/movimientos.glb.gz" > /dev/null   # el visitante no lleva cuerpo: solo sus movimientos
python3 herramientas/meta_web.py "$J/dist/assets/house-meta.json" "$A/house-meta.json"
python3 herramientas/sergio_sentado.py "$A/sergio-sentado.glb.gz" > herramientas/informes/sergio-sentado.json   # la figura sentada en el taburete, con su esqueleto y su postura; lee la altura del asiento de los metadatos
python3 herramientas/cuadros.py "$A/house.glb.gz" "$CUADROS" "$A/cuadros"
rm -rf "$T"; du -sh "$A"
