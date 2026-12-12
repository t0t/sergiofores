#!/bin/zsh
# Exporta el modelo de la web desde su propio .blend (modelo/casa-web.blend) con la cadena del tour, del que solo
# se lee (su exportador, y su casa ya procesada para reutilizar las mallas que no han cambiado).
# Deja .trabajo/casa.glb, de donde parte herramientas/hornear_luz.sh. Unos minutos.
#   zsh herramientas/exportar_modelo.sh [otro.blend]
set -e
RAIZ=${0:A:h:h}; J=${ALMADRAVA_JUEGO:-/Users/a01234/CLAUDE-ESPACIO/almadrava-juego}
BLEND=${1:-$RAIZ/modelo/casa-web.blend}; W="$RAIZ/.trabajo"; mkdir -p "$W"
B=/Applications/Blender.app/Contents/MacOS/Blender
[[ -f $BLEND ]] || { echo "Falta $BLEND"; exit 1; }
[[ -d "$W/materiales-repetibles" ]] || cp -R "$J/materiales-repetibles" "$W/materiales-repetibles"   # texturas ya horneadas por el tour: copia propia
nice -n 15 $B --factory-startup -b "$BLEND" --python "$J/pipeline/exportar.py" -- "$W/raw.glb" "$J/estado/juego.glb" "$W/materiales-repetibles" > "$W/export.log" 2>&1 || { tail -20 "$W/export.log"; exit 1; }
grep '^JSON' "$W/export.log" | cut -c5- | cut -c1-300
( cd "$J" && python3 pipeline/fusionar.py "$W/raw.glb" "$J/estado/base.glb" "$J/estado/juego.glb" "$W/fusion.glb" "$W/fusion.json" "$W/materiales-repetibles" | tail -3
  node pipeline/simplificar.mjs "$W/fusion.glb" "$W/casa.glb" "$W/simplificar.json" | tail -2
  cd pipeline && python3 comprobar_posiciones.py "$W/raw.glb" "$W/casa.glb" "$W/posiciones.json" | tail -2 ) || { echo "Fallo al procesar: ver $W"; exit 1; }
rm -f "$W/raw.glb" "$W/fusion.glb"; ls -lh "$W/casa.glb" | awk '{print "modelo de la web:", $5}'
