#!/bin/zsh
# Hornea la luz de la casa de la web con sus soles (herramientas/sol.json: el del sur y, en `norte`, el segundo).
# Parte del modelo propio de la web (.trabajo/casa.glb, que deja herramientas/exportar_modelo.sh). Del tour solo se
# leen sus guiones.
#   1. arregla el estudio sobre ese modelo (herramientas/arreglo_estudio.py: qué se quita y qué se recoloca),
#   2. le hace las UV de luz y hornea con la cadena del tour (pipeline/luz_*.py),
#      y sube la luz ambiental del interior del estudio (herramientas/luz_ambiente.py),
#   3. deja estudio3d/assets/luz.webp, herramientas/luz/luz.json (escala y sondas) y el modelo con sus UV de luz
#      en .trabajo/casa_luz.glb, de donde parte herramientas/actualizar.sh. Unos 5 min.
#   zsh herramientas/hornear_luz.sh [carpeta_de_trabajo]
set -e
RAIZ=${0:A:h:h}; J=${ALMADRAVA_JUEGO:-/Users/a01234/CLAUDE-ESPACIO/almadrava-juego}
C=${1:-$(mktemp -d)}; mkdir -p "$C"
B=/Applications/Blender.app/Contents/MacOS/Blender
read SOL ISOL ICIELO MUESTRAS GIRO COLOR RECORTE SOL2 <<< $(python3 -c "
import json,math;s=json.load(open('$RAIZ/herramientas/sol.json'));a,e=math.radians(s['acimut']),math.radians(s['altura'])
n=s.get('norte');a2,e2=(math.radians(n['acimut']),math.radians(n['altura'])) if n else (0,0)
print(f'{math.sin(a)*math.cos(e):.5f},{math.sin(e):.5f},{-math.cos(a)*math.cos(e):.5f}',s['intensidad'],s['intensidad_cielo'],s['muestras'],round(s['acimut']-s['acimut_del_sol_del_hdr'],3),','.join(map(str,s['color'])),s['recorte_hdr'],
      f\"{math.sin(a2)*math.cos(e2):.5f},{math.sin(e2):.5f},{-math.cos(a2)*math.cos(e2):.5f};{n['intensidad']};{','.join(map(str,n.get('color',s['color'])))}\" if n else '-')")
W="$RAIZ/.trabajo"; mkdir -p "$W" "$RAIZ/herramientas/informes"
[[ -f "$W/casa.glb" ]] || { echo "Falta $W/casa.glb: lanza antes zsh herramientas/exportar_modelo.sh"; exit 1; }
python3 "$RAIZ/herramientas/arreglo_estudio.py" "$W/casa.glb" "$C/casa_web.glb" "$RAIZ/herramientas/informes/arreglo.json"
python3 "$J/pipeline/luz_uv.py" "$C/casa_web.glb" "$C" > "$C/uv.log"
cp "$RAIZ/estudio3d/assets/daylight.hdr" "$C/daylight.hdr"
cd "$C"
PAGINAS=$(python3 -c "import json;print(json.load(open('plan.json'))['atlases'])")
nice -n 10 $B --factory-startup -b --python "$J/pipeline/luz_hornear.py" -- "$C" "$C/daylight.hdr" $SOL $ISOL $ICIELO $MUESTRAS $GIRO $COLOR $RECORTE "$SOL2" < /dev/null > hornear.log 2>&1 || { tail -20 hornear.log; exit 1; }
$B --factory-startup -b --python "$J/pipeline/luz_ruido.py" -- "$C" "$PAGINAS" < /dev/null > ruido.log 2>&1 || { tail -20 ruido.log; exit 1; }
python3 "$RAIZ/herramientas/luz_ambiente.py" "$C" "$RAIZ/herramientas/sol.json"   # sube la luz ambiental del interior del estudio
python3 "$J/pipeline/luz_aplicar.py" "$C/casa_web.glb" "$C" "$W/casa_luz.glb" "$C/luz.webp" "$C/luz.json" < /dev/null > aplicar.log
rm -f "$C/casa_web.glb"
mkdir -p "$RAIZ/herramientas/luz"; cp luz.json "$RAIZ/herramientas/luz/luz.json"; cp luz.webp "$RAIZ/estudio3d/assets/luz.webp"
echo "luz horneada: escala $(python3 -c "import json;print(json.load(open('luz.json'))['escala'])")"
