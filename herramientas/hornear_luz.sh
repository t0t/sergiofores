#!/bin/zsh
# Hornea la luz de la casa con el sol único de la web (norte, 26°; ver herramientas/meta_web.py) sobre la escena y
# las UV que dejó la cadena del tour en almadrava-juego/build/luz. Deja estudio3d/assets/luz.webp y
# herramientas/luz/luz.json (escala y sondas). Del tour solo se lee. Unos 2 min en GPU.
#   zsh herramientas/hornear_luz.sh [carpeta_de_trabajo]
set -e
RAIZ=${0:A:h:h}; J=${ALMADRAVA_JUEGO:-/Users/a01234/CLAUDE-ESPACIO/almadrava-juego}
C=${1:-$(mktemp -d)}; mkdir -p "$C"
B=/Applications/Blender.app/Contents/MacOS/Blender
SOL=0,0.43837,-0.89879; ISOL=4.6; ICIELO=0.3; MUESTRAS=1024; GIRO=-124.277; COLOR=1,0.879,0.716; RECORTE=10
cp "$J/build/luz/escena.npz" "$J/build/luz/plan.json" "$C/"; cp "$RAIZ/estudio3d/assets/daylight.hdr" "$C/daylight.hdr"
cd "$C"
PAGINAS=$(python3 -c "import json;print(json.load(open('plan.json'))['atlases'])")
nice -n 10 $B --factory-startup -b --python "$J/pipeline/luz_hornear.py" -- "$C" "$C/daylight.hdr" $SOL $ISOL $ICIELO $MUESTRAS $GIRO $COLOR $RECORTE < /dev/null > hornear.log 2>&1 || { tail -20 hornear.log; exit 1; }
$B --factory-startup -b --python "$J/pipeline/luz_ruido.py" -- "$C" "$PAGINAS" < /dev/null > ruido.log 2>&1 || { tail -20 ruido.log; exit 1; }
python3 "$J/pipeline/luz_aplicar.py" "$J/build/casa.glb" "$C" "$C/casa_luz.glb" "$C/luz.webp" "$C/luz.json" < /dev/null > aplicar.log
rm -f "$C/casa_luz.glb"
mkdir -p "$RAIZ/herramientas/luz"; cp luz.json "$RAIZ/herramientas/luz/luz.json"; cp luz.webp "$RAIZ/estudio3d/assets/luz.webp"
echo "luz horneada: escala $(python3 -c "import json;print(json.load(open('luz.json'))['escala'])")"
