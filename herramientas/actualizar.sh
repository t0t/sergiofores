#!/bin/zsh
# Rehace los datos 3D de la web a partir de su propio modelo (modelo/casa-web.blend → herramientas/exportar_modelo.sh →
# herramientas/hornear_luz.sh). Del tour de Almadrava solo se leen guiones, Sergio, cielo y paisaje:
#   1. recorta el modelo sin comprimir a lo que enseña la web (herramientas/recortar_zonas.py),
#   2. lo comprime pieza a pieza con meshopt (el compresor del propio tour) y gzip,
#   3. adapta los metadatos (herramientas/meta_web.py) y saca los cuadros a más resolución.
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
python3 herramientas/recortar_zonas.py "$CASA" "$T/casa.glb" herramientas/informes/recorte.json
node "$J/scripts/compress-scene-meshopt.mjs" "$T/casa.glb" "$T/house.glb" "$T/compresion.json" > /dev/null
gzip -9 -c "$T/house.glb" > "$A/house.glb.gz"
for f in sergio.glb.gz daylight.hdr almadrava-landscape-360.webp; do cp "$J/dist/assets/$f" "$A/$f"; done
python3 herramientas/meta_web.py "$J/dist/assets/house-meta.json" "$A/house-meta.json"
python3 herramientas/cuadros.py "$A/house.glb.gz" "$CUADROS" "$A/cuadros"
rm -rf "$T"; du -sh "$A"
