#!/bin/zsh
# Plantas del patio de la web: una por especie, con malla entera y optimizada (estudio3d/plantas.js las pone).
# Lee el .blend de la web (sin guardarlo) y los modelos originales de las plantas; deja estudio3d/assets/plantas.glb.gz.
#   zsh herramientas/plantas.sh
set -e
RAIZ=${0:A:h:h}; W="$RAIZ/.trabajo"; mkdir -p "$W"; cd "$RAIZ"
nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --factory-startup -b modelo/casa-web.blend --python herramientas/plantas_blend.py -- "$W/plantas_raw.glb" herramientas/informes/plantas-blend.json > "$W/plantas_blend.log" 2>&1 || { grep -A6 Traceback "$W/plantas_blend.log"; exit 1; }
node herramientas/plantas_web.mjs "$W/plantas_raw.glb" "$W/plantas.glb" herramientas/informes/plantas.json < /dev/null
gzip -9 -c "$W/plantas.glb" > estudio3d/assets/plantas.glb.gz
rm -f "$W/plantas_raw.glb"; ls -l estudio3d/assets/plantas.glb.gz | awk '{print "plantas de la web:", $5, "bytes"}'
