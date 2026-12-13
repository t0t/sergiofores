# Rama estudio-3d · demo andable

Versión experimental de sergiofores.es en three.js. Rama local; no se publica.

## Qué es

`index.html` carga el estudio en 3D, con barra de carga real. Al terminar la carga se abre solo, sin botón (Sergio, 12/12/2026: «tras cargarse la pagina debe abrirse automaticamente en lugar de tener que clicar en un boton ENTRAR»); el botón de la portada solo sale si algo falla, como Recargar o Web clásica. Se entra de pie en el patio, donde colgaba el sillón, de cara a la fachada norte del estudio (`meta.inicio`). Antes se entraba sentado en el sillón colgante (Sergio, 12/12/2026: «la web debe empezar con el jugador (siempre en primera persona) sentado en el sillón colgante»); los sillones salieron después (Sergio, 12/12/2026: «quita las 2 butacas colgantes y la lamina corten de la visera y ahi cuelga mas cuadros»). Desde ahí se anda hasta la entrada de la galería y se entra al estudio. El botón Inicio y la tecla R devuelven al sillón (`meta.inicioSentado`, `startSeated` en `game.js`).

La entrada son dos hojas de vidrio sin marco que giran junto a su machón y se abren por el centro, hacia el patio, al acercarse (Sergio, 12/12/2026: «deben abrirse pivotando en los extremos (es decir se deben abrir por el centro)»; el día 11 giraban sobre su eje central). Hacia dentro, la hoja este taparía el paso del vestíbulo al estudio. Tope a 85°: a 90° la hoja este se mete en las plantas del parterre. Abiertas dejan 1,75 m de paso. La página anterior queda en `clasica.html`.

## Hasta dónde anda Sergio

- Abajo: el patio (zona chill) y su estudio. El patio es todo de grava: en la web no hay piscina. El salón, los dormitorios, el parking y el estudio de Noelia no se pisan.
- Arriba: solo la franja sur del techo, la que queda sobre los estudios y el garaje; va en dos zonas porque el tejado no es un rectángulo, y así el borde invisible coincide con el peto también saltando. Se sube de un salto contra el muro sur del patio (el salto alcanza 3,9 m; dentro, la cabeza hace tope en el techo).
- El borde de lo permitido es una pared invisible (`meta.confinamiento`, en `herramientas/meta_web.py`).

## Qué viaja y qué no

- **Viaja:** la arquitectura de la casa sobre rasante, el patio con la zona chill, el estudio de Sergio con todo su contenido y la cubierta.
- **No viaja:** sótano, coche, terreno, jardín, árboles, vallas, calle, placas solares y los muebles de todas las estancias que no se usan (ala norte, dormitorios, baños, garaje, estudio de Noelia).
- **Geometría propia de la web** (Sergio, 12/12/2026: «quiero que todos los ventanales sean muro, excepto las ventanas y puerta principal de entrada al estudio. También elimina la piscina, quiero un suelo todo de grava en web siempre. Y quita las 2 viseras de lamas cortén que no soportan las sillas colgantes»). Vive en el .blend de la web y la aplica `herramientas/modelo_web.py`: 17 paños `muro_web_*` de hormigón impreso cierran todos los ventanales de la casa menos los del estudio de Sergio; la piscina no está y una losa de grava (`suelo_web_grava_piscina`) tapa su hueco, que la malla del suelo del patio trae cortado; la visera de cortén y los dos sillones colgantes no están (Sergio, 12/12/2026: «quita las 2 butacas colgantes y la lamina corten de la visera y ahi cuelga mas cuadros»). Nada se borra en el .blend: lo que sale queda oculto con la propiedad `oculto_en_web`.
- **Exposición en el patio** (Sergio, 12/12/2026: «cuelga los cuadros que tenemos guardados en las paredes del patio, será una exposición»): once lienzos guardados (seis del bastidor del almacén de obras del sótano y dos del garaje y el parking, que la web no enseña), con el centro a 1,55 m, a 6 mm del muro y 70 cm entre uno y otro. En el muro oeste, de norte a sur: azul-naranja-verde-carmín, primarios con lila y carmín-petróleo-miel-hueso. En el muro norte, de oeste a este: arena-turquesa-fucsia-chartreuse, petróleo-miel-lavanda-siena, chartreuse-violeta-frambuesa-gris-agua y carmín-limón-cian-gris-lavanda (los dos donde colgaban los sillones) y naranja-cobalto-transparencia (1,15 m; los demás, 1,30). Uno por imagen: los dos lienzos que la repiten siguen en el almacén. En el muro este (Sergio, 13/12/2026: «en esa pared cuelga 2 o 3 cuadros de 130cm, los que quepan»), de norte a sur, los tres de 1,30 m que quedaban guardados: cerúleo-ciruela-ocre-gris-salvia, carmín-verde-transparencia y miel-índigo-gris-musgo-orquídea; caben tres en sus 5,8 m, con 47,5 cm entre ellos y a los extremos. Lista y sitio, en `EXPO` de `herramientas/modelo_web.py`, que busca la cara del muro con rayos y avisa si algo queda delante.
- **Más definición en lo que se mira de cerca** (Sergio, 12/12/2026: «mejora la definición y realismo de las geometrías más importantes, por ejemplo la paella, los cuadros y las plantas. Procura no pasarte de peso»). Todo en `herramientas/modelo_web.py`, salvo la trama de los cuadros:
- **Pantallas** (`estudio3d/panel-ventana.js`): «Desarrollo con IA» lleva una animación propia (Sergio, 13/12/2026: «una animación con el fondo blanco o transparente en blanco, negro y grises con motiongraphics donde animadamente se vea simulación de interacción en una UI donde se van creando elementos html, layouts, css»): HTML y CSS (`.pantalla-ui` en `web.css`), 12 s en bucle. El blanco de la pantalla dentro de la escena se baja (`BLANCO_EN_ESCENA`; Sergio: «demasiado quemado […] un blanco más gris claro») y vuelve al blanco entero al acercarse.
- **Guía de controles por dispositivo** (`estudio3d/guia-teclas.js`; Sergio, 13/12/2026: «yo uso las 4 flechas del teclado en lugar de WASD […] hay que tener en cuenta el dispositivo desde el que se entra a la web»): arranca con lo que declara el navegador (`pointer:coarse` → táctil; si no, teclado y ratón) y cambia a lo que el visitante hace: una tecla → teclado, un toque → táctil, desplazamiento en dos ejes o a pasos pequeños → trackpad. Teclado: ↑ ↓ caminar, ← → girar, puntero para mirar; táctil: círculo y dedo. `game.js` mira también con la rueda y el trackpad. En las pantallas con menú, ← → pasan de página (en rueda); la caja de texto lleva `con-mas` (degradado) mientras quede texto por debajo.
- **Sin corredera de cortén** (Sergio, 13/12/2026: «quita el muro corten de la esquina sureste y el hueco debe desaparecer, en su lugar debe ser también continuación de pared»): `modelo_web.py` oculta la hoja y su guía y cierra el hueco con el paño `muro_web_corredera_corten`, a ras de la fachada del estudio; la piel del muro este ya no entra en ningún retranqueo. Solo web.
- **Banco de la zona chill** (Sergio, 13/12/2026: «dale una textura real al banco de la zona chill y elimina los cojines»): tablones de madera de foto (`brown_planks_09`, con su relieve y su brillo, cada 2 m), puestos en `herramientas/texturas_web.py` sobre el material del banco, que además le rehace las UV cara a cara (la proyección en caja vértice a vértice que trae cruza la veta en los cantos redondeados); los tres cojines no viajan (`FUERA` en `que_viaja.py`). Solo web.
- **Paredes del patio enrasadas** (Sergio, 13/12/2026: «la pared norte del patio tiene un escalón, quiero paredes enrasadas perfectas, lisas, sin cambios que marquen líneas de relieve»): los tres muros ciegos (norte, oeste, este) llevan delante una piel de un solo plano, `piel_web_patio_<muro>`, 1 cm por delante de la pieza más saliente (`PIEL` en `herramientas/modelo_web.py`); los cuadros cuelgan sobre ella. La del este baja en L por el retranqueo de la corredera. La fachada del estudio ya estaba enrasada.
- **Hormigón de foto en muros y suelo** (Sergio, 13/12/2026: «subir la calidad de las texturas que aún parecen 3D»): `herramientas/texturas_web.py` cambia, ya en el modelo recortado, el color de `hormigon_impreso_repetible` y del suelo pulido por una foto de hormigón real sin costura (2.048 px cada 4 m), conservando su color y su rugosidad medios. Los muros van lisos, sin las capas de impresión (Sergio, 13/12/2026: «la textura de rayas horizontales de los muros no me gusta, prueba una textura de imagen de concreto con tiling»): color, relieve (el mapa de normales de la propia foto, 1.024 px, a fuerza 0,45: entero parecía revoco rugoso) y brillo, repetidos cada 4 m; `CON_CAPAS = True` en el script devuelve las capas. Cada mapa lleva su repetición en `extras.tile`. En `game.js` el muro suma una variación amplia de tono; `meta.wallLayerBias` queda en 0 (era el desenfoque que evitaba el muaré de las capas). Solo web: el `.blend` conserva su hormigón impreso. Pesa 1,9 MB más que el horneado original. Sin hacer: la grava (las hojas de la hiedra, hechas el 13/12: ver «Enredadera»).
- **Ventanal sur del estudio, sin láminas** (Sergio, 13/12/2026: «Elimina las láminas corten de ese ventanal, ya no las necesitamos»): `celosia_ventanal_sur_estudio_sergio` queda oculta en el modelo de la web; el hueco es de la pantalla de Sergio.
  - **Plantas del patio: una por especie, con su malla entera** (Sergio, 13/12/2026: «las plantas no se ven realistas, tienen las mallas destrozadas, elimina las plantas duplicadas y, las que queden, dales un mesh más completo, optimizado pero correcto»). Quedan ocho: colocasia (junto a la entrada de la galería), filodendro (muro oeste), strelitzia reginae (terraza), palmito y lentisco (parterre de la entrada) y hojas largas (al este de la pantalla del patio), cada una en el sitio de una de las que había; y las dos del lado este, reubicadas para dejar ese muro a los cuadros (Sergio, 13/12/2026: «reubica las plantas del lado este del patio en otro lugar»; `MOVER` en `plantas_blend.py`): la strelitzia nicolai, en el parterre de la entrada, contra el machón de hiedra que hay entre la entrada de la galería y la pantalla del patio, girada para que su abanico siga el muro (en el lado este no cabe sin tapar un cuadro o la corredera de corten); la cordyline, en la esquina suroeste, junto al filodendro. Se van las repetidas: 4 filodendros, 2 strelitzias nicolai, 1 reginae, 1 cordyline, 1 palmito y 5 hojas largas del patio, y la fila de la jardinera de la cubierta (6 cordylines y 12 palmitos), que queda con su tierra.
    - El fallo: filodendro, strelitzias y colocasia estaban reducidos en el propio `.blend` a 4.000 caras, con las hojas hechas trizas; palmito, lentisco y hojas largas llegaban a la web en 380–1.229 triángulos de un solo color.
    - `herramientas/plantas.sh` saca las ocho del `.blend` de la web sin guardarlo (`plantas_blend.py`): para las cuatro reducidas toma su modelo original (57.000 triángulos, en `propuesta-qart/modelos/` de la casa) y lo encaja sobre la planta que se queda, midiendo escala, origen y giro; las otras ya están enteras en el `.blend`. `plantas_web.mjs` las suelda y reduce con meshoptimizer, que conserva cada hoja (colocasia y reginae 12.000 triángulos; filodendro y nicolai 16.000; cordyline 10.000; palmito y lentisco 4.500; hojas largas 2.000, con su recorte por transparencia), pasa color (1.024 px) y relieve (512 px) a WebP y comprime los vértices. Sale `assets/plantas.glb.gz`: 77.000 triángulos, 1,8 MB.
    - `estudio3d/plantas.js` las pone, ya colocadas, con sombra, luz de ambiente de su sitio y brisa (`brisa`, que el motor presta a los módulos). Las plantas del modelo de la casa no viajan ni entran en el horneado de la luz (`PLANTAS_APARTE` en `que_viaja.py`): su sombra la da el sol en vivo.
    - Solo web: el `.blend` de la casa conserva todas sus plantas.
  - **Paella:** el arroz lleva su textura (`herramientas/textura_paella.py`, pintada por programa: granos, socarrat, judía, garrofó y romero); bandeja y asas son acero con reflejos (`MAT_acero_paella_web`, que `meta_web.py` añade a los materiales con acabado) y el borde lleva su cordón.
  - **Enredadera del muro del estudio al patio** (Sergio, 13/12/2026: «si no puedes mejorar la definición y realismo de la enredadera quítala»): se queda, rehecha en `estudio3d/enredadera.js`. El modelo sigue trayendo sus 5.671 pentágonos (`herramientas/modelo_web.py`: una hoja de cada siete, en tres piezas), pero ya no se pintan: solo dicen dónde hay hoja y de qué tamaño.
    - Hoja: silueta de hiedra recortada (cuatro formas, con su pecíolo), nervios claros, moteado y borde oscuro, a 512 px por hoja; relieve de nervios y lámina en un mapa de normales; satinada, coge el brillo del cielo. Todo pintado en el navegador: no pesa en la descarga.
    - Cada hoja es una lámina curvada de 8 triángulos, cuelga con la punta hacia abajo y se despega del muro con su propio ángulo.
    - Espesor: por cada hoja del modelo van 1,5 más pequeñas alrededor (0,6 en táctil): 14.200 hojas (9.150 en táctil). Las de debajo, más oscuras; las de fuera, más claras; alguna amarillea.
    - Tallos: cada hoja del modelo se une a la más cercana de las que tiene por debajo; el tallo engorda con lo que cuelga de él. Sostienen las hojas donde la mata clarea.
    - Brisa de unos milímetros, cada hoja a su compás; con «reducir movimiento», nada. Echa y recibe sombra.
    - Cuatro dibujos de hojas con instancias y uno de tallos; 163.000 triángulos (antes 17.000).
    - Lo que quedaba de la enredadera de la fachada norte (`enredadera_fachada_norte`, 244 triángulos sueltos de un solo verde) no tiene hojas que rehacer: no se pinta.
    - Solo web: el `.blend` no cambia.
  - **Cuadros:** trama de lino en relieve (`estudio3d/cuadros.js`), pintada en el navegador y compartida por todos: no pesa en la descarga.
- Los ventanales del estudio no llevan cristal ni marco; tampoco el ventanal sur, que conserva su celosía de cortén. Los dos únicos vidrios del ala de estudios son las hojas de la entrada, con los pernos del modelo arriba y abajo de cada una, en el eje de giro.
- La corredera entre los dos estudios y la cortina de la zona húmeda están corridas (cerradas).
- **Arreglo del estudio** (`herramientas/arreglo_estudio.py`, solo en la web). El estudio viene del modelo tal como está en Blender: los cuadros colgados, el rollo de lino al pie de las bobinas y el suelo sin telas ni lienzos. La web cambia tres cosas que el modelo no recoge: la butaca no viaja, ni su bandeja ni el portátil, y en su sitio queda un taburete (uno de los de la cocina del modelo); de las cuatro mesas de ruedas quedan dos, en fila detrás de la cortina de la zona húmeda con lo que llevan encima; y esa cortina va corrida.
- Qué viaja y qué no lo deciden las reglas de `herramientas/que_viaja.py`, las mismas para hornear la luz y para preparar la descarga.

## Pantallas

La ventana del estudio al patio es una pantalla (Sergio, 12/12/2026: «la ventana que da al patio será un panel donde mostraremos información, textos, animaciones, gráficas y/o menú principal»; «opaco, menú principal al llegar, pantalla encendida»). `estudio3d/panel-ventana.js`.

- **En la escena:** una pantalla encendida y opaca llena el hueco (2,63 × 1,50 m). Se pinta en un lienzo 2D y viaja como textura; se repinta solo cuando cambia. Su brillo no depende de la exposición de la cámara. Está encendida por las dos caras, la del patio y la del estudio (Sergio, 12/12/2026: «desde dentro del estudio también debe verse html en la pantalla de la ventana»). Es pared (no se entra por ella) y tapa el sol directo del norte. La luz rebotada del estudio sigue horneada con la ventana abierta: no se ha rehecho.
- **Se navega desde donde se esté** (Sergio, 13/12/2026: «haz el camino 1 mixto en las pantallas»): tocar un título del menú cambia la página en la propia pantalla de la escena, sin mover la cámara; el botón «<» de cada página, arriba a la derecha, vuelve al menú en la misma posición. La cámara solo se acerca al tocar el contenido de una página (vídeo, texto) o una pantalla sin menú, como la de Sergio.
- **Al acercarse** (tocar el contenido de una página, o «Pantalla» en el menú): la cámara se pone delante y encima sale el mismo contenido en HTML real, ajustado al hueco, con botones de verdad. Vale por las dos caras: la cámara se pone del lado desde el que se toca. A través de un muro no se toca. Sergio no se mueve del sitio. Esc, la ×, arrastrar o moverse la cierran.
- **Abierta, sin canto de hueco** (Sergio, 13/12/2026: «no quiero el marco del hueco de la ventana en 3d, lo quiero sin ese bisel horrible»): la pantalla está metida en el muro (5 cm desde el patio, 21 desde el estudio) y de cerca se veía el canto del hueco alrededor. La capa HTML llega ahora hasta la boca del hueco en la cara del muro (`ras` en `PANTALLAS`) y lo tapa: el contenido sigue midiendo lo que la pantalla y lo de más es borde del mismo color. Vale para las dos pantallas y por los dos lados; el alféizar inclinado del ventanal sur se sigue viendo por debajo.
- **Contenido:** `PAGINAS` en el módulo. Al llegar, el menú principal, con los cuatro títulos de la portada clásica (Sergio, 13/12/2026: «te falta añadir que diseño y programo aplicaciones con ia»; «"Me doy cuenta de 01234" me encanta»; «Pinto cuadros»; «Desarrollo con IA»): Me doy cuenta de 01234 · Creo con la palabra · Pinto cuadros · Desarrollo con IA (línea: «diseño y programo aplicaciones»). Cada uno abre su página, que por ahora solo lleva título y línea; un título que no cabe en un renglón se parte igual en el lienzo y en la capa HTML. Con cuatro entradas, el paso entre ellas es 0,18 y la primera va a 0,30 del alto (`C` en el módulo y `.pantalla-menu` en `web.css`, a la par).
  - **Cada botón abre su contenido** (Sergio, 13/12/2026: «al clicar en los botones de la pantalla debe abrirse el contenido del botón que he clicado no otra pantalla igual»): tocar un título del menú en la pantalla de la escena lleva ya a su página, sin pasar otra vez por el menú. La página lleva título y línea a la izquierda y, a la derecha, el material que ese título tiene en la web clásica: el diagrama de 01234; el reel «Corriente de formas», con sus controles (Sergio, 13/12/2026: «sustituye este video por el de corrientes de formas optimizado para carga web»; `img/corriente-formas_web.mp4`, 540 × 960, 15 MB, sacado del máster de 154 MB y descargado solo al reproducir); la mano con la bola de óleo y los textos de pintura (se desplazan). «Desarrollo con IA» aún no tiene material propio: solo título y línea. Las páginas no llevan botón «Menú» (Sergio, 13/12/2026: «elimina los botones "MENU" de debajo»): se sale con la × y la pantalla vuelve sola al menú. El lienzo de la escena pinta lo mismo (texto e imagen; del vídeo, su póster).
- **Composición:** las medidas van en fracciones del alto de la pantalla, las mismas en el lienzo (`C` en el módulo) y en la hoja de estilos (`.pantalla` en `web.css`, `--u`), para que una releve a la otra sin salto. Colores, los de la portada (`--color-bg`, `--color-fg`).
- En teléfono de pie la pantalla ocupa casi todo el ancho, pero queda en unos 350 × 200 px: las líneas pequeñas no se leen bien.
- **Pantalla de Sergio, en el ventanal sur** (Sergio, 13/12/2026: «al clicar en él debe mostrarse info sobre mí en otra pantalla que ocupará por defecto el ventanal sur»): la misma pieza (`PANTALLAS` en el módulo: hueco, caras encendidas, cuánto puede retirarse la cámara, página inicial). Llena el hueco (2,24 × 1,25 m), delante del vidrio, encendida solo hacia el estudio. Lleva una única página, `SOBRE`: el nombre y la frase con la que se presenta la web, la misma de la descripción de `index.html`, la de `clasica.html` (meta y og) y `site.webmanifest`: «Me doy cuenta de 01234. Pinto cuadros de cuatro campos de color, capa tras capa. Con la IA hago mis vídeos y diseño y programo aplicaciones.» Si cambia, cambia en los cuatro sitios. Se abre tocándola o tocando a Sergio. Abrir una pantalla cierra la otra. No tiene entrada en el menú.
  - Su nombre sale una sola vez, como la marca en grande (Sergio, 13/12/2026: «no repitas mi nombre, debe aparecer una sola vez con la tipo SERGIOFORES en grande»): la página lleva `marca: true`, que quita el rótulo pequeño de arriba y pinta el título con la letra de la marca (700, espaciada 0,35), al mayor tamaño que cabe en un renglón; debajo, la frase.

## Sergio en el estudio

Sergio está sentado en el taburete del estudio, de espaldas al ventanal sur (Sergio, 13/12/2026: «añade el modelo de sergio sentado en el taburete del interior de mi estudio»). `estudio3d/sergio-sentado.js`; sitio y giro en `meta.sergioSentado` (el asiento sale de `herramientas/informes/arreglo.json`).

- Es otra figura: el visitante sigue en primera persona y sin cuerpo (`movimientos.glb.gz`).
- Su modelo es propio de la web (`sergio-sentado.glb.gz`, 2,8 MB) y se pide después de entrar: no alarga la carga. Lo hace `herramientas/sergio_sentado.py` a partir del esqueleto con dedos del tour, que no se toca; `actualizar.sh` lo rehace y deja sus medidas en `herramientas/informes/sergio-sentado.json`.
- Esqueleto y postura rehechos (Sergio, 13/12/2026: «Rediseña mejor el esqueleto y sobretodo las poses de sergio sentado, ahora se ve rígido con los brazos tiesos, debe ser natural»):
  - Esqueleto: las caderas suben de 0,85 a 0,92 m y las rodillas de 0,45 a 0,49 (el pantalón ancho escondía que estaban bajas: sentado se doblaba por la entrepierna, con el tronco largo, los muslos cortos y los brazos sin llegar a los muslos). Los pesos de pelvis, muslo y pierna suben con ellas. El giro de la mano se reparte entre muñeca y antebrazo (55 %), para no retorcer el puño.
  - Postura para este taburete (asiento a 65 cm, aro a 28): pelvis algo caída y espalda redondeada, pie derecho en el aro e izquierdo en el suelo, las manos descansando en los muslos (la derecha cerca de la rodilla) con los codos doblados 47° y 68°, hombros sueltos y cabeza levantada.
  - Vida, en un bucle de 12 s: tres respiraciones, un balanceo mínimo y una mirada lenta a cada lado (22° a su izquierda, 11° a su derecha). Manos y pies no se mueven de su apoyo. Solo se anima a menos de 14 m.
  - La costura de la entrepierna venía casi negra en la textura (de pie queda escondida): toma el color del pantalón.
  - El origen del modelo es el suelo bajo el centro del asiento y trae la postura puesta en los huesos: el módulo solo lo coloca. Todos los ajustes son constantes con nombre al principio del apartado «Postura» del guion.
- El taburete deja de ser asiento y de poder empujarse. Una caja invisible del tamaño de la figura para al visitante y es lo que se toca.
- Tocarle (clic o toque corto, sin muro por medio) abre su pantalla. Mientras está abierta no se le pinta: sentado delante, quedaría cortado por ella.

## Guía de teclas

Al entrar con teclado, en vez del aviso de texto sale una animación (Sergio, 12/12/2026: «una pequeña animación minimalista con microanimaciones»). `estudio3d/guia-teclas.js`, estilos `.guia` en `web.css`.

- Abajo, en el centro: W A S D con «Caminar» y ← → con «Mirar». Las teclas aparecen una tras otra y luego se pulsan solas en bucle.
- En cuanto el visitante pulsa una, la demostración para y se enciende la tecla que pulsa; a los 2,6 s la guía se va. Sin tocar nada, se va a los 16 s.
- Se aparta mientras están abiertas la pantalla de la ventana o la ayuda. Con «reducir movimiento» activado en el sistema, sale quieta.
- En táctil sigue el aviso de texto.

## Carga y avisos

- Si el navegador no puede abrir el estudio (sin WebGL 2 o sin descompresión), la portada lo dice, no descarga nada y ofrece la web clásica. Si falla una descarga o el motor no arranca, lo dice y ofrece recargar. Lo decide un script corto en `index.html`, antes del motor.
- Tras la portada, que es opaca, no se dibuja: solo unos fotogramas al terminar la carga, para que entrar no dé tirón.
- Al entrar sale una vez cómo moverse (teclado o mando táctil, según el aparato); si se está sentado, dice además cómo levantarse. «Pulsa E para sentarte» solo sale donde E sienta de verdad.
- Si el aparato pierde la imagen (móvil al volver de segundo plano), se avisa y la página se recarga sola.
- La ayuda cuenta el teclado o el mando táctil según con qué se maneje. Sin pantalla completa en el navegador (iPhone), su botón no sale.
- El estado de la carga lo oye un lector de pantalla; la barra dice su avance.

## Cámara y movimiento

- **Solo primera persona:** no hay cámara detrás de Sergio ni tecla C, ni vista aérea con la tecla T.
- **Una sola velocidad:** siempre al paso rápido; Shift no hace nada.
- **Las flechas ← → giran la vista** (Sergio, 12/12/2026: arrastrar todo el rato para encarar mientras se avanza cansa): el paso lateral queda en A y D, y ↑ ↓ siguen avanzando y retrocediendo, así que se recorre todo solo con las flechas. El giro empieza despacio y se acelera si se mantiene la tecla: un toque corto corrige unos 5° y, mantenida, llega en medio segundo a 125° por segundo (`turnWithArrows` en `game.js`, `meta.flechasGiran`). Arrastrar sigue mirando, también arriba y abajo. Girar no levanta a Sergio si está sentado.
- Los atajos del navegador (Cmd o Ctrl con una letra) no mueven nada en la web.
- El lugar «Estudio» abre de cara a los cuadros.
- **La cámara respira:** 4 mm arriba y abajo (`meta.breathM`).

## Objetivo, brisa y sombras de contacto

Pasada de realismo sobre el mismo motor (13/12/2026). Con «reducir movimiento» en el sistema no hay respiración, estela, brisa ni grano que se mueva.

- **Objetivo** (`estudio3d/postproceso.js`, en la pasada final; fuerzas en `POST_DEFAULTS`): caída de luz hacia las esquinas (`vignette` .16), grano de película (`grain` .014) y estela al girar la cámara (`motionBlur` .5 del fotograma, con tope `motionBlurMax`): cuatro lecturas más de la imagen solo mientras se gira.
- **Brisa en las plantas** (`addWind` en `motor/dibujo.js`): cada hoja se mueve hasta 6 mm (`meta.windM`) con rachas que cruzan el patio; lo que está a ras de la base de su pieza no se mueve (peso por vértice según su altura, atributo `wind`). 123 mallas, 98.000 vértices.
- **Sombra de contacto de los cuadros** (`estudio3d/cuadros.js`): un cerco de degradado pintado en la pared detrás de cada cuadro colgado, algo caído; una sola pieza para los 21.
- **Nubes: no se mueven.** El cielo es una foto de 360° con el paisaje dentro; girarla movería también el horizonte y el sol.

## Móvil

- **Vista de pie:** con la pantalla más alta que ancha, 62° de campo vertical dejan 31° de horizontal y solo se ve una franja de muro. El campo vertical se abre hasta 90° para conservar el horizontal (49,6° en un teléfono de 375 × 812). Tumbado no cambia. Se recalcula al girar el aparato (`fovFor` en `motor/estado.js`).
- **Saltar y sentarse responden al tocar**, no al «click»: con un dedo en el mando, el toque de otro dedo no genera click en ningún navegador, y no se podía saltar andando ni subir al techo. El click queda para teclado y lector de pantalla (`alTocar`).
- **Mirar:** arrastra un dedo cada vez; un segundo dedo en la escena ni lo sustituye ni lo suelta.
- **Menú:** donde no hay cursor solo lo abre y lo cierra el toque (en táctil el «hover» y el foco lo dejaban abierto tras elegir). Con el teléfono tumbado, la lista llega hasta los botones de saltar y sentarse: se retiran mientras está abierta.
- Mandos y menú se apartan de la muesca y de la barra de inicio (`env(safe-area-inset-*)`). Dos toques seguidos no amplían la página, mantener el dedo no selecciona texto y arrastrar hacia abajo no recarga.
- Probado en teléfono emulado (375 × 812 y 740 × 360). Sin Xcode en el equipo no hay simulador de iPhone; falta un teléfono real: con el servidor local en marcha, `http://<IP del Mac>:8003` desde la misma wifi.

## Luz

Todos los valores están en `herramientas/sol.json`. No hay cambio de hora.

- **Dos soles**, a 48° sobre el horizonte, iguales en fuerza y color. El del sur es el del cielo HDR, mediodía de equinoccio: deja soleado el patio salvo los 3 m pegados al estudio y entra por el ventanal sur a través de su celosía (`herramientas/medir_sol.py`: 1,7 m² entre suelo y pared). El del norte (`norte`) se suma desde el 12/12/2026 (Sergio: «Debe haber sol del norte para iluminar correctamente la cara norte del estudio en el patio»; el día 11 había pedido la luz desde el sur, y eligió sumar los dos): da de lleno en la fachada del estudio al patio y entra por sus huecos hasta unos 2,2 m. No es un sol real: aquí el sol no pasa por el norte, y el cielo de la foto sigue con el suyo al sur.
- **Sombras en vivo:** la del sur en dos capas (una sigue a Sergio, la otra cubre la casa); la del norte, fija, de 2.048 px sobre toda la casa.
- **Luz rebotada:** horneada con los dos soles, con el estudio ya arreglado y solo con lo que viaja (`herramientas/hornear_luz.sh`, unos 5 min).
- **Interior del estudio** (`interior_estudio`): su luz ambiental va multiplicada por 4 (Sergio, 12/12/2026: «sube la luz ambiental dentro del estudio, se ve muy oscuro ahí»). `herramientas/luz_ambiente.py` sube la luz horneada de paredes, suelo y techo dentro de la caja del estudio, punto a punto, y la deja igual fuera; pasada la cara interior de un muro baja a 1 en 25 cm, para que el umbral y las jambas no enseñen un corte. Cuadros y muebles, que no llevan luz horneada, suben con el mismo factor en la web (`ambientBoost` en `game.js`). El sol directo no cambia, así que sus manchas se marcan menos. La exposición se sigue abriendo dentro como antes (zona propia, calculada con la luz sin subir). Para cambiar el factor: `ambiente` en `sol.json`, hornear y actualizar.

## De dónde sale

- **Modelo:** el .blend propio de la web, `modelo/casa-web.blend` (fuera de git, 264 MB). Sergio, 12/12/2026: «deberías tener un blender para el juego, otro distinto para la web y otro distinto para el proyecto de arquitectura». Es copia del de arquitectura (`casa-almadrava-propuesta-qart.blend`) del 12/12 con los cambios de `herramientas/modelo_web.py`; un cambio de arquitectura no llega solo. `herramientas/exportar_modelo.sh` lo exporta con la cadena del tour (`/Users/a01234/CLAUDE-ESPACIO/almadrava-juego`, del que solo se lee) y deja `.trabajo/casa.glb`.
- **Lo que no se ve, fuera** (Sergio, 12/12/2026: «elimina la geometría que no se ve o no es necesaria para aligerar la web»): `herramientas/visibilidad.py` lanza rayos desde una rejilla de puntos de vista sobre las zonas por las que se anda (patio, estudio y franja sur de la cubierta, hasta la altura del salto) y `herramientas/quitar_ocultos.py` quita los triángulos que no se ven desde ninguno. Lo hace `actualizar.sh`; la medida (unos 5 min) solo se repite si cambia el modelo. Informe: `herramientas/informes/visibilidad.json`. El 12/12 salieron 35 piezas enteras (tabiques, puertas y suelos de las estancias cerradas, y la fachada norte) y 5.800 triángulos; el archivo baja poco (9,99 → 9,88 MB) porque 8 MB son imágenes. La hiedra de los muros se comprueba hoja a hoja, no por su caja: de la que cubre la fachada norte por fuera viajan 244 triángulos de 18.595.
- **Reflejo de las hojas de la entrada** (Sergio, 12/12/2026: «revisa el reflejo del cristal de las puertas de entrada ya que no es correcto»): reflejo plano real, pintado desde la cámara reflejada en el vidrio a media resolución (`estudio3d/entrada-galeria.js`); antes tomaban la captura de ambiente de la zona chill y salía un sillón colgante enorme. Cerradas comparten un reflejo; abiertas, uno por hoja. Cuesta pintar la escena una o dos veces más mientras las hojas están en pantalla.
- **Recorte:** `herramientas/recortar_zonas.py` parte de ese modelo ya arreglado y con su luz (`.trabajo/casa_luz.glb`, que deja `hornear_luz.sh` y no se guarda en git), se queda con lo de arriba, quita las notas internas del modelo y da a cada pieza sus propios datos. Después lo comprime el compresor del tour. De 2,9 millones de triángulos a 162.100.
- **Metadatos:** `herramientas/meta_web.py`: lugares, punto de inicio, soles e interior del estudio (de `sol.json`), luz horneada, confinamiento, salto, módulos del estudio y versión de los datos (va también en las direcciones de `index.html`).
- **Cuadros:** viajan a 768 px en el modelo; `herramientas/cuadros.py` los saca a 1.536 px (los originales que no siguen el nombre habitual, en su tabla `OTROS`) y `estudio3d/cuadros.js` los cambia ya dentro, sin alargar la carga, y les pone la trama del lino.
- **Motor:** nació como copia del visor del tour; desde el 13/12/2026 está troceado en módulos (Sergio: «revisa rendimiento, optimiza el código»). `estudio3d/game.js` es solo el punto de entrada: lee los metadatos, pide a la vez el modelo y todos los módulos, compone el motor y lleva el bucle de dibujo. Las piezas, en `estudio3d/motor/`:
  - `estado.js`: el estado compartido, un solo objeto `E` con lo que se pinta (renderer, escena, cámara, luces base), las listas que rellena la casa (colisiones, suelos, puertas, asientos) y lo que cambia y tocan varios módulos (dónde está el visitante, hacia dónde mira, si está sentado, la luz).
  - `colisiones.js` (qué hay cerca, suelo, resbalar contra muros, confinamiento, sillas que se empujan), `puertas.js` (correderas y batientes), `jugador.js` (aparecer, andar, saltar, caer), `camara.js` (la vista en primera persona), `asientos.js` (sentarse y levantarse).
  - `casa.js` (materiales y papel de cada pieza del modelo), `dibujo.js` (brisa, mallas fundidas, piezas pequeñas), `luz.js` (soles, sombras, luz horneada, sondas, exposición), `reflejos.js` (espejos y capturas de ambiente).
  - `interfaz.js` (teclado, ratón, táctil, menú, HUD), `carga.js` (de la portada al paseo) y `depuracion.js` (`window.__almadrava`; `_estado()` da el estado entero).
- **Cómo se componen:** cada módulo exporta `crear(E)`, saca de `E` lo fijo, lee y escribe lo que cambia como `E.algo` y devuelve sus funciones, que se suman a `E`. El orden de la lista `MOTOR` de `game.js` importa: un módulo solo puede sacar de `E` lo que han puesto los anteriores. Los módulos no se importan entre sí: `game.js` los pide con la versión (`?v=`) y un `import` directo pediría otra copia, sin versión y con su propio estado. Módulo nuevo: archivo en `motor/` con su `crear(E)` y su nombre en `MOTOR`.
- **Versión:** todo lo nuestro se pide con `?v=` de `house-meta.json` (también `locomotion.js`, `postproceso.js`, `real-environment.js` y `movimientos.glb.gz`, que antes iban sin ella). Sin versión quedan el código de terceros (`vendor/`) y `house-meta.json`. Tras cambiar código: subir `version` en `house-meta.json` y el `?v=` de `index.html`, a la vez.
- **Solo primera persona:** el motor ya no tiene cámara detrás ni cuerpo. De `movimientos.glb.gz` se lee lo que hace falta para sentarse: cuánto dura `ChairDown` y las medidas del asiento.
- **Módulos del estudio:** lo propio de la web va aparte, en `estudio3d/`, y `carga.js` lo aplica según `meta.modulosEstudio`:
  - `vidrio.js`: vidrio por reflejo (Fresnel) y vidrio como pared.
  - `entrada-galeria.js`: las dos hojas de la entrada (toma el vidrio de las hojas del modelo, que oculta, las hace sin marco, pone su eje junto al machón y lleva ahí los pernos).
  - `corredera-estudios.js`: corredera corrida.
  - `suelo-estudio.js`: suelo pulido con el reflejo de la sala proyectado sobre su caja.
  - `cuadros.js`: cuadros a más resolución, trama de lino y sombra de contacto.
  - `panel-ventana.js`: las dos pantallas (ventana al patio y ventanal sur).
  - `sergio-sentado.js`: Sergio en el taburete; tocarle abre su pantalla.
  - `enredadera.js`: las hojas y los tallos de la enredadera del muro del estudio al patio.
  - `plantas.js`: las plantas del patio, una por especie, desde `assets/plantas.glb.gz` (`zsh herramientas/plantas.sh` si cambian de sitio en el `.blend` o cambia su modelo).
- Cambios del motor respecto al tour: rutas de datos (`ASSETS`, `VER`), `meta.doorsOnlyListed`, trepa sin muro de entrada, barra de carga real, carga de módulos, tope de cabeza en el salto, confinamiento, sol del sur en dos capas de sombra y sol del norte con sombra fija, luz subida del interior del estudio para lo que toma su luz de las sondas, punto de inicio propio (`meta.inicio`), menú único, solo primera persona, una sola velocidad, giro de la vista con las flechas, avisos de carga y de cómo moverse, y pausa del dibujo tras la portada. Móvil: campo de visión según la proporción de la pantalla, botones táctiles que responden al tocar y arrastre de un solo dedo.

## Actualizar tras cambiar el modelo

1. Guardar `modelo/casa-web.blend` (si se rehace desde el de arquitectura: copiarlo ahí y pasarle `herramientas/modelo_web.py`).
2. `zsh herramientas/exportar_modelo.sh`, `zsh herramientas/hornear_luz.sh` (arregla el estudio y hornea la luz) y `zsh herramientas/actualizar.sh`. Si solo cambian metadatos o módulos, basta el último.

## Líneas ya calculadas

Sergio, 13/12/2026: «tarda en cargar, el loading se queda parado al final, no indica visualmente que algo está cargando con una animación»; «revisa rendimiento, optimiza el código».

- `estudio3d/assets/lineas.json` guarda los tramos de línea ya calculados, con la firma del modelo (`REGLAS`, número de piezas de muro, vértices e índices, posición de las pantallas). `muros-linea.js` lo carga y dibuja en 0,1 s.
- Si la firma no casa, calcula las líneas en el navegador (unos 10 s, a trozos, sin congelar) y avisa en la consola. Entonces hay que volver a guardarlas: en la consola, `copy(__almadrava._scene().userData.murosLinea.cocer())` y pegar en `estudio3d/assets/lineas.json`.
- Toca regenerarlo tras cambiar el modelo (`house.glb`) o las reglas de las líneas; al cambiar reglas, subir `REGLAS` en `muros-linea.js`.
- `scene.userData.murosLinea.cocidas` dice si vinieron del archivo; `scene.userData.tiempos`, lo que tarda cada módulo.

## Controles

W A S D, caminar · flechas ↑ ↓, avanzar y retroceder · flechas ← →, girar la vista · arrastrar, mirar · Espacio, saltar · E, sentarse · M, menú · R, inicio · clic en una pantalla o en Sergio, abrirla · Esc, cerrarla. El menú es un único botón, un icono de tres rayas (Sergio, 13/12/2026: «convierte el botón MENÚ en un icono»; 20 px, trazo 1,5, casilla de 44 px), que se despliega al pasar el cursor. En móvil, mando táctil.

## Medido el 13/12/2026

- Descarga antes de entrar: 14,2 MB (modelo 8,82; plantas 1,76; paisaje 1,78; cielo 1,45; luz 0,22; metadatos 0,15; movimientos 0,02). Ya dentro llegan Sergio (3,04 MB) y los cuadros finos (5,96 MB).
- Por fotograma (Apple M2 Max, 1.638 × 1.228 px), esperando a la tarjeta: inicio 9,5 ms; exposición 4,4; estudio 4,4; delante de Sergio 6,5. Solo procesador: 5,6 / 1,6 / 1,6 y techo 2,0, como antes de la pasada.
- Móvil emulado (375 × 812): carga, entra, el icono mide 44 px y tocar a Sergio abre su pantalla (353 × 197 px, línea de 11 px). Sin medir en teléfono real.

## Medido el 11/12/2026

- Descarga antes de entrar: unos 12 MB (modelo 8,5; paisaje 1,8; cielo 1,4; luz 0,2; metadatos 0,2). El modelo del personaje no viaja (Sergio, 13/12/2026: «ya te dije que no íbamos a usar tercera persona, de modo que podemos eliminar el modelo de "sergio"»): en primera persona no se pinta nunca. En su lugar va `movimientos.glb.gz` (19 KB), que saca `herramientas/movimientos.py` del modelo del tour: los huesos con sus datos y la duración de cada movimiento (sentarse, levantarse, subir), que el motor sigue usando. Los cuadros finos, 5,8 MB más (18, con los cinco nuevos de la exposición), llegan después. La pasada de definición del 12/12 no sube el peso: lo que añaden plantas, paella y hiedra de hojas (1,6 MB) lo devuelve la hiedra de la fachada norte, que viajaba entera (1,2 MB) y casi no se ve.
- 6–10 ms por fotograma en estudio, patio y techo (Apple M2 Max). El primer fotograma tras la carga cuesta cerca de 1 s y se da tras la portada; entrar, 10 ms. Sin medir en móvil real.
- Entre 300 y 600 llamadas de dibujo según el sitio.

## Pendiente conocido

- Materiales del estudio: techo, paredes, madera de las mesas y linos siguen con color plano o tesela repetida; el listón (`docs/referencia/estudio-liston-de-calidad.webp`) pide texturas que el modelo no tiene.
- Luz horneada a 4 cm por texel y 8 bits: se nota al abrir la exposición dentro del estudio.
- Desde lo alto de un salto se ve la mitad baja de la foto del paisaje donde estaban el terreno, la calle y los vecinos, que no viajan. A pie no se nota. Devolver el terreno pegado a la casa (unos 0,7 MB) o bajar el salto en la cubierta lo decide Sergio.
- La página no enlaza a nada (ni a `clasica.html`, salvo cuando el estudio no puede abrirse) Es la portada del dominio desde el 13/12/2026 y los buscadores pueden indexarla (Sergio: «quita el noindex de la portada»).
- Móvil, memoria gráfica (Sergio, 13/12/2026: «revisa y optimiza el riesgo real en móvil: la memoria gráfica»). Medido en el navegador el 13/12/2026, tras recorrer todos los lugares: 398 MB de texturas (luz horneada 43; 19 cuadros finos de 1.536 px a 12 MB cada uno; plantas, telas y figura de Sergio a 1.024 px, 53; cuadros del modelo a 768 px; pantallas 14; reflejos 18; paisaje 11) y 121 MB de mapas de sombra: unos 520 MB. Las cifras de texturas del modelo anteriores (254 MB) eran de antes de quitar las texturas de muros y suelos.
  - **Perfil ligero** (`E.ligero`, en `motor/estado.js`): se activa solo con puntero táctil y lado corto de pantalla hasta 820 px (teléfonos y tabletas pequeñas). Mapas de sombra a 2.048, 2.048 y 1.024 px en vez de 3.072, 4.096 y 2.048, con la penumbra reducida en la misma proporción para que mida lo mismo en el suelo (`motor/luz.js`); y como mucho 4 cuadros finos a la vez, los más cercanos: al cargar otro, el más lejano vuelve al del modelo (`cuadros.js`). Queda en unos 290 MB (257 de texturas y 36 de sombras), 225 MB menos. En pantalla de teléfono, las seis vistas comparadas difieren del perfil completo lo mismo que dos cargas iguales entre sí.
  - `?ligero` y `?completo` en la dirección fuerzan uno u otro, para comparar. El escritorio no cambia.
  - Sin medir en un teléfono real: las cifras son las de las texturas y sombras que crea el motor, no lo que reserva cada navegador.
  - Lo siguiente, si hiciera falta: texturas comprimidas para la tarjeta (KTX2: las de 1.024 y 768 px bajarían a una cuarta parte; pide descargar el codificador de Khronos) y la luz horneada a la mitad de resolución (43 → 11 MB), que sí se notaría.
- Desde el punto de inicio la entrada de la galería queda a la derecha, medio tapada por las plantas del parterre.
- Sol del norte: sin medir lo que cuesta por fotograma (un mapa de sombra más y una tercera sombra por píxel), ni en escritorio ni en móvil.

## Muros, suelo y techo en blanco con línea

- Sergio, 13/12/2026: «quiero todos los muros blancos con líneas negras que dibujen sus formas, tipo blueprint»; «suelo también blanco sin textura»; «techo y suelo también blancos con línea blueprint».
- `herramientas/texturas_web.py`: con `MUROS_BLANCOS`, el hormigón de muros, suelos y techo y la grava viajan sin texturas (`SUELOS_BLANCOS` lista los demás materiales). El resto de imágenes del modelo va en WebP (`EXT_texture_webp`). Con `MUROS_BLANCOS = False` vuelve la materia.
- `estudio3d/muros-linea.js` (último de `modulosEstudio`): blanco mate neutro, limitado a `TOPE` para no quemar; aristas en cintas de `GROSOR` píxeles. Una arista se dibuja solo en los tramos donde no hay paño coplanario al otro lado (tolerancia 3 cm), así las juntas entre piezas no salen.
- El suelo pulido del estudio conserva su reflejo (`suelo-estudio.js`).
- Solo web: el modelo de Blender no cambia de materiales.
- Piezas sueltas en blanco con línea: `PIEZAS_BLANCAS` (por nombre de pieza, con material propio `blanco_linea_<pieza>`; hoy, la cortina). Color liso sin imagen: `COLOR_LISO` (tierra de la jardinera). Lado máximo de las imágenes por material: `LADO_MAX`.
- El paisaje de fondo se recodifica en `actualizar.sh` (WebP con alfa, calidad 82); los cuadros finos salen a calidad 80.

## Entrada y blanco de las pantallas

- Sergio, 13/12/2026: «añade animación cuando termina el loading de transición al entorno 3d»: `transicionEntrada()` en `motor/camara.js` y `.intro.saliendo` en `web.css`.
- «los fondos de las pantallas html deben tener el mismo tono de gris/blanco que el entorno 3d al abrirse»: la pantalla mantiene `BLANCO_EN_ESCENA` también abierta, y `--pantalla-fondo` es ese blanco medido en el lienzo. Si cambia `BLANCO_EN_ESCENA`, `LUZ` o el posproceso, se vuelve a medir.

## Coherencia de las líneas

- Sergio, 13/12/2026: «eso es una ventana 3d pero arriba le falta la línea, revisa todo con coherencia»: si al contorno de la cara encendida de una pantalla le falta algún lado entre las líneas del muro, `muros-linea.js` dibuja el contorno de la pantalla.
- «en el patio exterior no necesitamos líneas en el skyline porque la forma de los muros ya viene definida por el cielo»: no se dibuja la arista horizontal de la que ninguna cara sube y que no tiene nada encima (`corona` y `cielo`).
- «meshes limpios por favor, si una superficie es un plano ¿por qué hay más puntos y vértices de los mínimos imprescindibles?»: el suelo del patio es una sola cara (`modelo_web.py`, «Suelo del patio limpio»). Toda superficie plana nueva del modelo de la web nace con los vértices mínimos y sin losas de parche a otra cota.
- No se dibujan aristas bajo el suelo ni juntas entre paños del mismo material.
- «elimina las líneas también en el patio, quedan fatal»: a cielo abierto no se dibuja ninguna línea (`aCielo`: si desde 5 cm delante de alguna de las caras de la arista no hay nada encima, fuera; tampoco el marco de una pantalla que da al patio). Las líneas son del interior.
- «en el interior sí quiero líneas pero sin embargo hay tramos sin línea»: faltaban donde se encuentran dos piezas distintas (muro con suelo, muro con muro), que no son arista de ninguna malla. `encuentro` las busca (borde enterrado en otra superficie blanca) y las dibuja en el punto donde se cruzan, solo bajo techo.
- «sigo viendo líneas en el patio y muros del techo»: la regla anterior dependía de qué cara generaba cada arista y dejaba pies de muro y la cubierta. Ahora hay una pasada de cielo sobre todo lo dibujado, antes de los marcos de pantalla: se trocea cada línea cada 20 cm y se quita el trozo que está por encima de 2,52 m o que tiene cielo encima, o a 6 o 20 cm a sus lados (`aire`). Comprobación: ningún segmento con cielo encima en el patio ni en la cubierta.
- «quita también el resto de 20 cm de fuera de la casa»: bajo techo es tener algo a más de 1,90 m de altura encima (`sinTecho`); una solera o un escalón no cuenta.
- «sé coherente, sigue faltando alguna línea en el interior» (hueco de la pantalla del patio visto desde el estudio): cada pantalla interior dibuja su hueco entero. Se mide el fondo del hueco (de la pantalla a la cara del muro) y se añaden las cuatro aristas de fondo y los lados de la boca que falten, entre ellos el de arriba cuando el hueco llega al techo (`huecos`).
- «las líneas desde dentro del estudio se mueven, como si otras líneas las superpusieran y generaran grosores distintos»: había líneas dobladas (la misma arista en dos piezas, o la de encuentro sobre la de malla) y las de encuentro quedaban a ras del rincón. Al final se funden en una las paralelas a menos de 1,2 cm que se solapan (manda la de encuentro, que está donde se ve; `fundidas`), y las de encuentro van 4 mm fuera del rincón.
- Las líneas van 4 mm hacia la cámara, fijo a cualquier distancia; el marco de pantalla, 6 mm hacia dentro del hueco.
- «la jardinera del techo sigue teniendo color marrón en lugar de blanco limpio»: `MAT_terreno_real_cercano` entra en los suelos blancos.
- «elimina la planta que hay en medio de la puerta de entrada»: el palmito no viaja (`plantas_blend.py`); quedan siete plantas.

