#!/bin/zsh
# Rehace los datos 3D de la web a partir del tour de Almadrava (del que solo se lee):
#   1. recorta su modelo sin comprimir a lo que enseña la web (herramientas/recortar_zonas.py),
#   2. lo comprime pieza a pieza con meshopt (el compresor del propio tour) y gzip,
#   3. adapta los metadatos (herramientas/meta_web.py) y saca los cuadros a más resolución.
# La luz del sol de la web se hornea aparte: zsh herramientas/hornear_luz.sh (solo si cambia el sol o la casa).
#   zsh herramientas/actualizar.sh
set -e
RAIZ=${0:A:h:h}; J=${ALMADRAVA_JUEGO:-/Users/a01234/CLAUDE-ESPACIO/almadrava-juego}
CUADROS=${CUADROS:-/Users/a01234/CEREBRO-DIGITAL/2/CASAS/casa-almadrava-blanes/blender/textures_cuadros}
T=$(mktemp -d); A="$RAIZ/estudio3d/assets"; cd "$RAIZ"
python3 herramientas/recortar_zonas.py "$J/build/luz/casa_luz.glb" "$T/casa.glb" herramientas/informes/recorte.json
node "$J/scripts/compress-scene-meshopt.mjs" "$T/casa.glb" "$T/house.glb" "$T/compresion.json" > /dev/null
gzip -9 -c "$T/house.glb" > "$A/house.glb.gz"
for f in sergio.glb.gz daylight.hdr almadrava-landscape-360.webp; do cp "$J/dist/assets/$f" "$A/$f"; done
python3 herramientas/meta_web.py "$J/dist/assets/house-meta.json" "$A/house-meta.json"
python3 herramientas/cuadros.py "$A/house.glb.gz" "$CUADROS" "$A/cuadros"
rm -rf "$T"; du -sh "$A"
