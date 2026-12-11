# Rama estudio-3d · demo andable

Versión experimental de sergiofores.es en three.js. Rama local; no se publica.

## Qué es

`index.html` carga el estudio en 3D, con barra de carga real. Sergio aparece en la zona chill del patio, junto a la paella, anda hasta la entrada de la galería (dos hojas de vidrio sin marco, que se abren al acercarse) y entra al estudio. La página anterior queda en `clasica.html`.

## Hasta dónde anda Sergio

- Abajo: el patio (zona chill) y su estudio. Todo vidrio es pared; el salón, los dormitorios, el parking y el estudio de Noelia no se pisan.
- Arriba: solo la franja sur del techo, la que queda sobre los estudios. Se sube de un salto contra el muro sur del patio (el salto alcanza 3,9 m; dentro, la cabeza hace tope en el techo).
- El borde de lo permitido es una pared invisible (`meta.confinamiento`, en `herramientas/meta_web.py`).

## Qué viaja y qué no

- **Viaja:** la arquitectura de la casa sobre rasante, el patio con la zona chill y la piscina, el estudio de Sergio con todo su contenido y la cubierta.
- **No viaja:** sótano, coche, terreno, jardín, árboles, vallas, calle, placas solares y los muebles de todas las estancias que no se usan (ala norte, dormitorios, baños, garaje, estudio de Noelia).
- Los cristales del ala norte van tintados en negro. Los ventanales del estudio no llevan cristal ni marco; los dos únicos vidrios del ala de estudios son las hojas de la entrada, con dos bisagras cada una.
- La corredera entre los dos estudios y la cortina de la zona húmeda están corridas (cerradas).
- **Arreglo del estudio** (`herramientas/arreglo_estudio.py`, solo en la web): sin butaca, en su rincón un taburete (uno de los de la cocina del modelo); sin lienzo ni tela en el suelo; los cinco cuadros que estaban apoyados en el suelo, apilados dentro de la zona húmeda contra el tabique oeste, y el rollo de lino al pie de las bobinas; de las cuatro mesas de ruedas quedan dos, juntas bajo el ventanal, con lo que llevan encima.

## Cómo se ve

- **Vista sólida** (`estudio3d/vista-solida.js`): todo el modelo en el gris mate del visor sólido de Blender, sin texturas ni brillos. Conservan su aspecto la luz, los cuadros, lo transparente (vidrios, botes) y el agua. Se compara con la vista de materiales añadiendo `?solida=0` a la dirección; se apaga del todo con `vistaSolida = False` en `herramientas/meta_web.py`.
- **Solo primera persona:** no hay cámara detrás de Sergio ni tecla C.

## Luz

Un solo sol, del norte, a 26° sobre el horizonte: el ángulo que más superficie del estudio baña (medido con rayos sobre el modelo, de 8° a 50°). La luz rebotada está horneada con ese sol y con el estudio ya arreglado (`herramientas/hornear_luz.sh`, unos 5 min); el sol directo y su sombra van en vivo. Dentro del estudio la exposición se abre (zona propia). No hay cambio de hora.

## De dónde sale

- **Modelo:** el .blend vigente de Almadrava (`casa-almadrava-propuesta-qart.blend`), a través del tour de la casa (`/Users/a01234/CLAUDE-ESPACIO/almadrava-juego`), del que solo se lee.
- **Recorte:** `herramientas/recortar_zonas.py` parte del modelo del tour ya arreglado y con su luz (`.trabajo/casa_luz.glb`, que deja `hornear_luz.sh` y no se guarda en git), se queda con lo de arriba, quita las notas internas del modelo y da a cada pieza sus propios datos. Después lo comprime el compresor del tour. De 2,9 millones de triángulos a 274.000.
- **Metadatos:** `herramientas/meta_web.py`: lugares, sol, luz horneada, confinamiento, salto, módulos del estudio y versión de los datos (va también en las direcciones de `index.html`).
- **Cuadros:** viajan a 768 px en el modelo; `herramientas/cuadros.py` los saca a 1.536 px y `estudio3d/cuadros.js` los cambia ya dentro, sin alargar la carga.
- **Motor:** copia del visor del tour en `estudio3d/`. Lo propio de la web va en módulos aparte, que `game.js` carga según `meta.modulosEstudio`:
  - `vidrio.js`: vidrio por reflejo (Fresnel), tintado negro del ala norte y vidrio como pared.
  - `entrada-galeria.js`: las dos hojas de la entrada.
  - `corredera-estudios.js` y `cortina-zona-humeda.js`: corredera y cortina corridas.
  - `vista-solida.js`: vista sólida.
  - `suelo-estudio.js`: suelo pulido con el reflejo de la sala proyectado sobre su caja (no actúa en vista sólida).
  - `cuadros.js`: cuadros a más resolución.
- Cambios dentro de `game.js` respecto al tour: rutas de datos (`ASSETS`, `VER`), `meta.doorsOnlyListed`, trepa sin muro de entrada, barra de carga real, carga de módulos, tope de cabeza en el salto, confinamiento, un solo sol, menú único y solo primera persona.

## Actualizar tras cambiar el modelo

1. Guardar el .blend y lanzar `zsh pipeline/actualizar.sh` en el tour.
2. Aquí: `zsh herramientas/hornear_luz.sh` (arregla el estudio y hornea la luz) y después `zsh herramientas/actualizar.sh`. Si solo cambian metadatos o módulos, basta el segundo.

## Controles

W A S D o flechas, caminar · arrastrar, mirar · Shift, correr · Espacio, saltar · E, sentarse · M, menú · R, inicio. El menú es un único botón que se despliega al pasar el cursor. En móvil, mando táctil.

## Medido el 11/12/2026

- Descarga antes de entrar: unos 20 MB (modelo 12,4; Sergio 3,0; paisaje 1,8; cielo 1,4; metadatos 1,3; luz 0,4). Los cuadros finos, 5,9 MB más, llegan después.
- 8–10 ms por fotograma en estudio, patio y techo (Apple M2 Max, 1638 × 1228). Sin medir en móvil real.
- 520 llamadas de dibujo.

## Pendiente conocido

- Materiales del estudio: techo, paredes, madera de las mesas y linos siguen con color plano o tesela repetida; el listón (`docs/referencia/estudio-liston-de-calidad.webp`) pide texturas que el modelo no tiene.
- Luz horneada a 4 cm por texel y 8 bits: se nota al abrir la exposición dentro del estudio.
- Por los cristales claros del patio (dormitorios, estudio de Noelia) se ven las estancias vacías.
- Las sondas de luz de toda la casa viajan en los metadatos (1,3 MB) aunque solo se usan las del patio y el estudio.
