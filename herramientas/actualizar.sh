#!/bin/zsh
# Refresca la demo 3D desde el tour de Almadrava (que a su vez sale del .blend vigente).
# Antes, si el modelo ha cambiado en Blender: guardar y lanzar `zsh pipeline/actualizar.sh` en el tour.
# No toca el tour ni el .blend: solo lee.
set -e
TOUR=${TOUR:-/Users/a01234/CLAUDE-ESPACIO/almadrava-juego}
AQUI=${0:A:h:h}
cd "$AQUI"
A=estudio3d/assets
cp "$TOUR"/dist/assets/{daylight.hdr,almadrava-landscape-360.webp,luz.webp,sergio.glb.gz} $A/
cp "$TOUR"/dist/assets/luz-*.webp $A/
python3 herramientas/recortar_zonas.py "$TOUR/dist/assets/house.glb" /tmp/estudio3d-house.glb herramientas/informes/recorte.json
mv /tmp/estudio3d-house.glb.gz $A/house.glb.gz; rm -f /tmp/estudio3d-house.glb
python3 herramientas/meta_web.py "$TOUR/dist/assets/house-meta.json" $A/house-meta.json
echo "Hecho. El motor (estudio3d/*.js) no se toca aquí: sus cambios respecto al tour están en docs/estudio-3d.md."
