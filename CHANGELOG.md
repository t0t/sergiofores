# CHANGELOG — sergiofores.es

---

## [2026-12-13] — Menos memoria gráfica en teléfonos

Restaurar el estado previo: `git reset --hard pre-memoria-movil-20261213`.

Sergio: «revisa y optimiza el riesgo real en móvil: la memoria gráfica».

### Rendimiento
- Medido: tras recorrer todos los lugares la web ocupaba unos 520 MB de memoria gráfica (398 de texturas, 121 de mapas de sombra), suficiente para que un teléfono modesto cierre la pestaña.
- Perfil ligero, solo en teléfonos y tabletas pequeñas (puntero táctil y lado corto de pantalla hasta 820 px): unos 290 MB, 225 menos.
  - Mapas de sombra más pequeños (2.048, 2.048 y 1.024 px), con la penumbra ajustada para que mida lo mismo.
  - Como mucho 4 cuadros en su versión fina a la vez, los más cercanos; el resto, el del modelo, que de lejos se ve igual.
- El escritorio no cambia.

### Comprobado
- En pantalla de teléfono emulada (375 × 812), seis vistas con perfil completo y con perfil ligero: difieren lo mismo que dos cargas iguales entre sí. Sin errores de consola.
- Sin medir en un teléfono real.

### Técnico
- `?ligero` y `?completo` fuerzan el perfil, para comparar. Los módulos del estudio reciben `ligero`.

---

## [2026-12-13] — Motor troceado en módulos

Restaurar el estado previo: `git reset --hard 8328206` (lo publicado antes del troceo, con las pantallas navegables). `pre-modulos-20261213` es el punto de partida del troceo, anterior a esas pantallas.

Sergio: «revisa rendimiento, optimiza el código». No cambia nada de lo que se ve ni de cómo se maneja.

### Técnico
- `estudio3d/game.js` pasa de 133 KB en un archivo a un punto de entrada de 4 KB que compone 13 módulos de `estudio3d/motor/` (120 KB entre todos): estado, colisiones, puertas, jugador, cámara, asientos, casa, dibujo, luz, reflejos, interfaz, carga y depuración.
- El estado que compartían todas las partes es ahora un objeto explícito, `E` (`motor/estado.js`), que se entrega a cada módulo. Cómo se componen y cómo añadir uno: `docs/estudio-3d.md`.
- Todo el código propio se pide con versión, también `locomotion.js`, `postproceso.js`, `real-environment.js` y `movimientos.glb.gz`, que iban sin ella: se cierra el pendiente de `postproceso.js`.
- El modelo sigue empezando a bajar en cuanto llegan los metadatos; los módulos llegan mientras tanto.

### Quitado (confirmado sin uso)
- Sillones colgantes y tumbonas: el modelo de la web no tiene ninguno.
- Cámara detrás del visitante, cuerpo animado y casa abierta (quitar el techo): la web es solo en primera persona. De `movimientos.glb.gz` ya solo se lee cuánto dura sentarse y las medidas del asiento.
- Datos incrustados en la página (`window.__ASSETS__`): la web siempre los pide por red.

### Comprobado
- `node --check` en los 14 archivos; carga limpia sin errores de consola, en escritorio y en móvil emulado (375 × 812).
- Mismo recorrido con el motor de antes y con el de ahora (andar, girar, moverse de lado, saltar, saltar andando por el patio, sentarse y levantarse dos veces en el banco): la cámara coincide al milímetro, salvo los 4 mm de la respiración.
- Las cinco vistas (inicio, zona chill, entrada, estudio, techo) difieren de las de antes menos que dos cargas seguidas del motor de antes entre sí.
- `murosLinea.segmentos` 428 y `cocidas` true. Teclado, arrastre, rueda, menú, lugares, ayuda, botones táctiles y pantallas responden.

### Sin tocar
- Siguen en el código, sin uso con el modelo actual: espejos, valla, televisor, horas del sol (hay una sola) y hojas correderas de vidrio. No estaban en el encargo.
- Los avisos de WebGL en consola («Mismatch between texture format and sampler type») ya salían antes del troceo.
- El taburete del estudio no es un asiento: lo ocupa la figura de Sergio (`sergio-sentado.js` lo retira de los asientos). Donde se puede sentar el visitante es en el banco de la zona chill.

---

## [2026-12-13] — Pantallas navegables desde la escena

Restaurar el estado previo: `git reset --hard pre-pantallas-directas-20261213`.

Sergio: «haz el camino 1 mixto en las pantallas».

### Cambiado
- Tocar un título del menú de la pantalla cambia la página ahí mismo, sin acercar la cámara; el botón «<» de cada página vuelve al menú en la misma posición (`estudio3d/panel-ventana.js`).
- La cámara solo se acerca al tocar el contenido de una página (vídeo, texto largo) o la pantalla de Sergio. Lo demás, igual: Esc, moverse o arrastrar la cierran.

---

## [2026-12-13] — Motor más ligero: fuera lo que la web no usa

Restaurar el estado previo: `git reset --hard pre-optimizacion-20261213`.

Sergio: «no usamos "El coche" ni muchos elementos que al no usarse nunca no deberían estar en la web».

### Quitado
- Coche (`vehicle.js`), escalada (`climbing.js`), entorno antiguo (`environment.js`), puertas de garaje y correderas, lamas del patio y agua de piscina. El motor (`estudio3d/game.js`) baja de 157 a 133 KB y la página pide tres archivos menos.

### Rendimiento
- La sombra cercana del sol (mapa de 3072 px) solo se repinta cuando el visitante o el sol se mueven; quieto, deja de dibujarse (con un refresco cada 20 fotogramas).
- Los módulos del estudio se piden todos a la vez, mientras baja el modelo, y se aplican en su orden.
- Los cuadros finos se descargan al estar a menos de 7 m, el más cercano primero (desde el inicio, 8 de 19).

### Medido y descartado
- El modelo ya está limpio: probado desde 2.400 puntos de vista de la zona caminable, solo 3.700 de 334.000 triángulos no se ven nunca, y ninguna textura viaja sin usarse.
- El cielo (`daylight.hdr`) es el fondo visible: no se puede reducir sin que se note.
- Trocear `game.js` en módulos queda pendiente: comparte estado entre todas sus partes y pide reescritura propia.

---

## [2026-12-13] — Caché larga de lo versionado

Restaurar el estado previo: `git reset --hard pre-cache-20261213`.

### Técnico
- `vercel.json`: todo lo que se pide con `?v=` se guarda un año en el navegador (`immutable`); la segunda visita no vuelve a preguntar por ello. La versión cambia en cada publicación, así que nunca sirve algo viejo.
- Cuadros, figura sentada, cielo y paisaje pasan a pedirse con versión (antes no la llevaban). Quedan sin ella el código de terceros (`vendor/`), `house-meta.json` (es quien da la versión) y `movimientos.glb.gz`.

---

## [2026-12-13] — Carga sin parón y barra animada

Restaurar el estado previo: `git reset --hard pre-rendimiento-20261213`.

### Corregido
- La página se quedaba parada unos 20 s en «Cargando 100 %»: el dibujo de las líneas se calculaba en ese momento (decenas de miles de rayos). Ahora las líneas viajan ya calculadas en `estudio3d/assets/lineas.json` (15 KB) y se ponen en 0,1 s.
- La barra de carga no daba señal de vida cuando el número no avanzaba: ahora la recorre un destello continuo y el porcentaje late.

### Técnico
- `lineas.json` lleva la firma del modelo. Si no casa (modelo o reglas nuevas), las líneas se calculan en el navegador a trozos, sin congelar, y hay que volver a guardarlas (ver `docs/estudio-3d.md`).
- Medido: el fotograma cuesta unos 5 ms (277 llamadas de dibujo); ahí no había nada que arreglar.
- `scene.userData.tiempos` guarda lo que tarda cada módulo del estudio; `__almadrava._renderer()` da acceso a las cifras de dibujo.

---

## [2026-12-13] — Huecos de pantalla completos en el interior

Restaurar el estado previo: `git reset --hard pre-huecos-completos-20261213`.

### Corregido
- Al hueco de las pantallas, visto desde dentro, le faltaban el canto de arriba y las aristas de fondo de las esquinas. Ahora se dibuja el hueco entero.
- Las líneas del interior temblaban al moverse: estaban dobladas. Ahora hay una sola por sitio (de 860 tramos a 428).
- Fuera el último resto de línea exterior: bajo techo es tener algo a más de 1,90 m encima.

---

## [2026-12-13] — Patio y cubierta sin ninguna línea

Restaurar el estado previo: `git reset --hard pre-patio-sin-lineas-20261213`.

### Corregido
- Seguían saliendo líneas al pie de los muros del patio y en los muros de la cubierta. Pasada de cielo sobre todo lo dibujado: fuera lo que tiene cielo encima o al lado y todo lo que pasa de 2,52 m.

---

## [2026-12-13] — Líneas solo en el interior, suelo del patio de una sola cara y una planta menos

Restaurar el estado previo: `git reset --hard pre-lineas-coherentes-20261213` (el modelo de antes: `.trabajo/casa-web.antes-suelo-limpio.blend`).

### Cambiado
- Pantallas: marco completo. Donde el hueco llega al techo faltaba la línea de arriba; ahora se dibuja el contorno de la pantalla.
- Patio: ninguna línea. A cielo abierto no se dibuja nada (ni coronación, ni rincones, ni pie de muro, ni marco de pantalla).
- Interior: línea también donde se encuentran dos piezas (pie de muro, rincones), que no son arista de ninguna malla.
- Tierra de la jardinera de la cubierta, en blanco.
- Patio: se quita el palmito de delante del ventanal. La descarga de plantas lleva la versión (el navegador servía el archivo antiguo).
- Las líneas se pintan al final: ya no las aclara el resplandor de las pantallas. Entre materiales distintos (techo y dintel, grava y solera) hay línea.
- Suelo del patio: una sola cara de cuatro vértices (antes 22 vértices y 29 caras, con el hueco de la piscina tapado por una losa más baja que dejaba ver su contorno y una franja de terreno al pie del muro norte).

---

## [2026-12-13] — Cortina, puerta y jardinera sin textura; carga, transición y blanco de las pantallas

Restaurar el estado previo: `git reset --hard pre-linea-y-carga-20261213`.

### Cambiado
- Cortina del cuarto de bobinas y puerta al estudio de Noelia: blancas con línea. Tierra de la jardinera: color liso, sin imagen.
- Descargas antes de entrar: modelo de la casa de 3,3 a 2,1 MB (cortén, banco y paella a menos resolución); paisaje de fondo de 1,7 MB a 0,3; cuadros finos de 6,1 a 4,0 MB.
- Al terminar la carga, la portada se funde y la cámara se acerca (1,8 s); respeta «reducir movimiento».
- Pantallas: ya no se encienden al abrirse; el fondo de la página es el blanco que tienen en la escena (`--pantalla-fondo`, #d9d8d7).

---

## [2026-12-13] — Muros, suelo y techo en blanco con línea; carga más ligera

Restaurar el estado previo: `git reset --hard pre-muros-blueprint-20261213`.

### Cambiado
- Muros, suelos y techo: blancos, sin textura, con sus aristas en línea negra (`estudio3d/muros-linea.js`; `MUROS_BLANCOS` en `herramientas/texturas_web.py`). Las juntas entre piezas de un mismo paño no se dibujan.
- Modelo de la casa: de 9,5 a 3,3 MB (fuera las texturas de hormigón y grava; el resto, en WebP).
- Vídeos de las pantallas: controles debajo del vídeo (reproducir o parar, y ver en grande a pantalla completa).

---

## [2026-12-13] — Reel en 01234 y vídeos con un solo botón

Restaurar el estado previo: `git reset --hard pre-video-boton-20261213` · producción anterior al estudio 3D: tag `pre-deploy-estudio-3d-20261213`.

### Cambiado
- «Me doy cuenta de 01234» enseña el reel «Lo que las palabras dicen» (540 × 960); su .srt queda junto al vídeo, sin cargarse (los subtítulos van dentro de la imagen).
- Vídeos de las pantallas: sin controles nativos; un botón reproduce o para y vuelve a la carátula.
- Desplegado en producción (main).
- Portada sin `noindex`.

---

## [2026-12-13] — Sin corredera de cortén y banco bien mapeado

Restaurar el estado previo: `git reset --hard pre-sin-corten-y-banco-20261213` (y el modelo: `.trabajo/casa-web.antes-sin-corten.blend` sobre `modelo/casa-web.blend`).

### Cambiado
- Esquina sureste del patio: fuera la corredera de cortén; su hueco es ahora muro, a ras de la fachada del estudio.
- Banco de la zona chill: UV rehechas cara a cara (la veta salía cruzada en los cantos redondeados).

---

## [2026-12-13] — Guía de controles por dispositivo y pantallas con flechas

Restaurar el estado previo: `git reset --hard pre-guia-por-dispositivo-20261213`

### Cambiado
- Guía al entrar: ↑ ↓ caminar, ← → girar y el puntero para mirar (ratón o trackpad, según se use); en táctil, el círculo y el dedo. Cambia sola a lo que el visitante usa.
- Mirar con dos dedos en el trackpad (y con la rueda).
- Pantallas: ← → pasan de página; degradado bajo el texto que tiene más por debajo; la × sin marco de foco.

---

## [2026-12-13] — Muro este con cuadros, plantas reubicadas y banco de madera

Restaurar el estado previo: `git reset --hard pre-pared-este-y-banco-20261213` (y el modelo: `.trabajo/casa-web.antes-pared-este.blend` sobre `modelo/casa-web.blend`).

### Cambiado
- Muro este del patio: tres cuadros de 1,30 m (los que quedaban guardados).
- La strelitzia nicolai pasa al parterre de la entrada, entre la entrada de la galería y la pantalla; la cordyline, a la esquina suroeste.
- Banco de la zona chill: tablones de madera de foto; sin cojines.
- Las plantas ya no dejan sombra horneada (la da el sol en vivo).
- «Desarrollo con IA»: animación de una interfaz que se construye (HTML y CSS, en blanco, negro y grises, sin fondo).
- Pantallas: su blanco, dentro de la escena, baja a un gris claro que casa con la luz; al abrirse vuelve al blanco.

---

## [2026-12-13] — Pantalla: vídeo «Corriente de formas» y sin botones «Menú»

Restaurar el estado previo: `git reset --hard pre-video-corriente-20261213`.

### Cambiado
- «Creo con la palabra» enseña el reel «Corriente de formas» en versión web (540 × 960, 15 MB) en vez del vídeo del diálogo.
- Las páginas ya no llevan botón «Menú»: al salir con la ×, la pantalla vuelve al menú.

---

## [2026-12-13] — Pantalla del patio: cada botón abre su contenido

Restaurar el estado previo: `git reset --hard pre-botones-con-contenido-20261213`.

### Cambiado
- Tocar un título del menú en la pantalla de la escena abre directamente su página (antes se abría otra vez el menú).
- Cada página enseña su contenido, el de la web clásica: diagrama de 01234, vídeo del diálogo, imagen y textos de pintura. «Desarrollo con IA» sigue solo con título y línea: no hay material.

---

## [2026-12-13] — Pantalla de Sergio: el nombre, una sola vez

Restaurar el estado previo: `git reset --hard pre-nombre-una-vez-20261213`.

### Cambiado
- La pantalla del ventanal sur ya no repite el nombre («SERGIOFORES» arriba y «Sergio Forés» de título): queda solo SERGIOFORES en grande, con la letra de la marca, y la frase debajo.

---

## [2026-12-13] — Plantas: una por especie, con la malla entera

Restaurar el estado previo: `git reset --hard pre-plantas-20261213`.

### Cambiado
- Quedan ocho plantas, una por especie (colocasia, filodendro, strelitzia nicolai, strelitzia reginae, cordyline, palmito, lentisco y hojas largas); se van las repetidas del patio y la fila de la jardinera de la cubierta.
- Sus mallas salen del modelo original de cada planta, reducidas con cuidado (10.000–16.000 triángulos las de hoja grande; antes 4.000, con las hojas rotas), con su imagen de color y su relieve. Palmito, lentisco y hojas largas dejan de ser manchas de un color.
- Viajan en su archivo (`assets/plantas.glb.gz`, 1,8 MB) y las pone `estudio3d/plantas.js`. Solo en la web; el `.blend` no cambia.

### Añadido
- `herramientas/plantas.sh` (con `plantas_blend.py` y `plantas_web.mjs`).

---

## [2026-12-13] — Muros de hormigón liso, sin rayas

Restaurar el estado previo: `git reset --hard pre-muros-sin-rayas-20261213`.

### Cambiado
- Los muros dejan las rayas horizontales de las capas impresas: hormigón de foto repetido cada 4 m, con el relieve y el brillo de la propia foto. Mismo color medio. El modelo pesa 0,5 MB más (10,5 MB). Solo en la web; el `.blend` no cambia.

---

## [2026-12-13] — Pantalla abierta, sin el canto del hueco

Restaurar el estado previo: `git reset --hard pre-pantalla-sin-bisel-20261213`.

### Cambiado
- Con la pantalla abierta, la capa HTML llega hasta la cara del muro y tapa el canto del hueco de la ventana, que se veía como un bisel alrededor. El contenido no cambia de tamaño. En las dos pantallas y por los dos lados.

---

## [2026-12-13] — Enredadera con hojas de verdad

Restaurar el estado previo: `git reset --hard pre-enredadera-20261213`.

### Cambiado
- La enredadera del muro del estudio al patio deja los pentágonos planos (textura de 256 px) por hojas de hiedra recortadas, con nervios, relieve y brillo, curvadas y colgando con la punta hacia abajo; más espesor (14.200 hojas), tallos que las sostienen, sombra propia y brisa. `estudio3d/enredadera.js`; nada nuevo que descargar.
- El resto suelto de la enredadera de la fachada norte (244 triángulos de un solo verde) deja de pintarse.

---

## [2026-12-13] — Copy: «Desarrollo con IA»

Restaurar el estado previo: `git reset --hard pre-copy-desarrollo-con-ia-20261213`.

### Cambiado
- Cuarto título: «Desarrollo con IA» (antes «Diseño y programo»), con la línea «diseño y programo aplicaciones» (antes «aplicaciones con la IA»). En el menú de la pantalla del estudio 3D y en la cuarta celda de la portada clásica. La frase de presentación no cambia.

---

## [2026-12-13] — Sergio sentado: esqueleto y postura nuevos

Restaurar el estado previo: `git reset --hard pre-pose-sergio-sentado-20261213`.

### Cambiado
- Sergio sentado deja la postura de silla del tour (brazos rectos, manos juntas en el regazo) por una propia del taburete: un pie en el aro y otro en el suelo, manos en los muslos con los codos doblados, espalda suelta; respira y mira a los lados.
- Esqueleto: caderas y rodillas a su altura (0,92 y 0,49 m), con sus pesos; el giro de la mano se reparte con el antebrazo.
- Modelo propio de la web, `estudio3d/assets/sergio-sentado.glb.gz` (2,8 MB), hecho por `herramientas/sergio_sentado.py`; sale `sergio.glb.gz`, la copia del modelo del tour.
- La costura de la entrepierna del pantalón, casi negra en la textura, toma el color del pantalón.

---

## [2026-12-13] — Copy: diseño y programo aplicaciones con la IA

Restaurar el estado previo: `git reset --hard pre-copy-aplicaciones-20261213`.

### Cambiado
- Cuarto título: «Diseño y programo», «aplicaciones con la IA». En el menú de la pantalla del estudio 3D y en la cuarta celda de la portada clásica, que estaba en blanco. En la clásica aún no tiene imágenes propias: su título no apaga los otros tres.
- «Pinto» pasa a «Pinto cuadros».
- Frase de presentación (pantalla de Sergio, descripción de `index.html`, meta y og de `clasica.html`, `site.webmanifest`): «Me doy cuenta de 01234. Pinto cuadros de cuatro campos de color, capa tras capa. Con la IA hago mis vídeos y diseño y programo aplicaciones.»
- Pantalla del estudio: el título de una página se parte al ancho también en el lienzo («Me doy cuenta de 01234» se salía por la derecha durante el acercamiento).

---

## [2026-11-28] — Textos al día, portada con fotos reales y espacios cuadrados

Restaurar el estado previo: `git reset --hard pre-imagenes-20261128`.

### Cambiado
- Textos contrastados con el vault vigente (pintura.md, 01234-nucleo.md). Portada: «mi forma de mirar lo que Es», «hago mis vídeos con la IA», «cuatro campos de color». Pinto: «Cuatro campos», «Los encuentros», cierre «En el estudio». Fuera «Orquesto tránsitos de fase», «campos de color puros», «fuego, presión, resistencia», «No salgo a predicar». Meta, og y alt descriptivos.
- Portada: las imágenes de IA pasan a fotos reales de estudio (bolas, rótulo 0+1234, caja 01234, caligrafía, pincel, carta de ajuste, mano con bola). El fotograma de espera del reel es uno real del vídeo. S1: mano con bola violeta. Los cuadros de los sliders se mantienen (no hay aún fotos de calidad de los cuatro campos).
- Cuarto cuadrante en blanco: Sergio ya no diseña webs. La celda solo aloja las imágenes de los otros tres títulos y en móvil no se muestra.
- Cada celda del hero lleva su tarjeta móvil propia (`data-src="movil"`): las imágenes del hover ya no dependen de las tarjetas.
- Espacios: Pinto termina a un módulo del pie (antes se sumaban sección + relleno del pie); S4 empieza a un módulo de su texto y crece hasta la base de su columna (antes el hueco variaba 90–280px); títulos de cada fila del hero alineados.

### Pendiente
- Borradas (sin uso): bolas-2343, bolas-oleo-solido, dialogo-poster, proceso-cognitivo-poster. Se quedan gesto-primordial, proceso-creativo, exploracion-tactil, sergio-arte-plastica y proceso-cognitivo.webm: las usa `data.js` de la web canvas archivada (`index_canvas.html`).
- Cambiar los cuadros de los sliders por los de cuatro campos cuando haya fotos de calidad.

---

## [2026-11-28] — Ritmo vertical v2: la línea de texto como unidad

Restaurar el estado previo: `git reset --hard pre-ritmo-v2-20261128`.

### Cambiado
- Unidad única `--linea` (≈28px). Item ↔ item ¼ de línea; etiqueta → lista ½; h3 → texto 0,618 del h3; h2 → texto 0,75 del h2; párrafo ↔ párrafo y texto ↔ su imagen 1 línea; módulo ↔ módulo 2–3 líneas; sección ↔ sección 2 módulos.
- Pinto: cada texto se apoya en el borde de su imagen; el único vacío grande es el desfase asimétrico deliberado.
- Hero: textos centrados en su celda, títulos en dos líneas equilibradas, frase separada del título; nada se corta en 1366×768.
- Móvil: Pinto con aire de sección arriba y abajo (el último texto ya no toca el pie); banda agrupada.

---

## [2026-11-28] — Ritmo vertical

Restaurar el estado previo: `git reset --hard pre-ritmo-vertical-20261128`.

### Cambiado
- Todo el aire vertical sale de cuatro niveles (`--ritmo-1..4` en `css/tokens.css`, del design system v3.3): título ↔ texto 8px; párrafo ↔ párrafo y texto ↔ su imagen ~21px; bloque ↔ bloque = `--gap`; sección ↔ sección = 2 × `--gap`.
- Móvil: los párrafos y los títulos ya no se tocan; cada texto del hero queda pegado a su imagen y separado de la tarjeta siguiente; la banda apilada separa sus tres imágenes; hero → Pinto y Pinto → pie con aire de sección.
- Escritorio: la última imagen ya no toca el pie; «Óleo sólido» no llega al borde de la ventana; «No salgo a predicar» se alinea al borde de su columna, como «Óleo sólido».
- Redes del pie: si saltan de línea, 8px entre filas.

### Pendiente
- `css/tokens.css` de la web no está sincronizado con el del design system (v3.2 cambió pesos y tamaños); solo se ha copiado el bloque de ritmo.

---

## [2026-11-28] — Auditoría: fallos de móvil y lote rápido

Restaurar el estado previo: `git reset --hard pre-mejoras-auditoria-20261128`.

### Corregido
- Móvil: el fundido del hero lo dejaba invisible a 400px de scroll y el hero apilado mide ~1.700px; el fundido solo actúa con el hero a pantalla completa (≥48em).
- Móvil: el nombre se partía («SERGIOFORE / S») por `word-break: break-all`; ahora `nowrap` y tamaño que cabe desde 320px.
- «Pinto» sin margen: su `.c-hero__text` es un `<a>` inline; `display: block` en base.
- Botón TOP oculto por debajo de 48em: pisaba el texto.
- Hover de «Creo»: la misma imagen salía dos veces. Entran `exploracion-tactil` y `proceso-creativo` (este, también en la tarjeta móvil de «Creo»). Alt corregidos.
- Coma final en «Fabricando mis pinturas».

### Mejorado
- Sliders: botones reales (foco y teclado), flechas del teclado, deslizar en táctil y recálculo al cambiar el ancho.
- Peso: banda s5–s7 reducida a 1080px de ancho (6,0 → 2,9 MB); vídeos con `preload="none"` y fotograma fijo. Primera vista móvil ~3,4 → ~1,2 MB.
- `width`/`height` en las 41 imágenes: sin saltos de maquetación al cargar.
- Meta descripción, canonical y Open Graph con `img/og-sergiofores.jpg` (1200×630).

---

## [2026-04-12] — Sección pinto: responsive y sistema de naming

### Añadido
- Convención de naming por cuadrante: `.a-` `.b-` `.c-` `.d-` mapean a los cuatro cuadrantes del hero. La `c` de `.c-pinto__*` no es prefijo BEM genérico, es coordenada de contenido.
- Aspect-ratio uniforme 16/9 para todas las imágenes en mobile (<48em). En desktop cada imagen mantiene su ratio específico.

### Corregido
- s5/s6/s7 (banda de 3 sliders) no tenían aspect-ratio en mobile — se disparaban a 1440–1920px de altura. Fix: `aspect-ratio: 16/9; height: auto` en base (anula `height: 100%` heredado de `.c-pinto__slider`).

---

## [2026-04-12] — Sección pinto: tipografía, sliders, mobile padding

### Añadido
- Tipografía global en selectores de elemento (`h2`, `h3`, `p`) — sin repetición en clases BEM.
- S1 convertida de slider a imagen fija (`s1-04.webp`).
- Padding horizontal mobile: `var(--gap)` en todos los bloques de texto por debajo de 48em.
- `prettier` aplicado al HTML (print-width 120, tab-width 2).

### Corregido
- Slider JS: `translateX` en px absolutos (`slider.offsetWidth`) en lugar de porcentajes — evita ambigüedad en grid con `span 2` + `margin-top: 30%`.
- `object-fit: cover` en slides — elimina espacio en blanco con imágenes portrait.
- CSS: `padding: 0` en base sobreescribía el breakpoint mobile. Reestructurado: base con padding, desktop lo anula.

---

## [2026-04-08] — Web canvas (proyecto anterior, archivado)

La web era un canvas 2D infinito tipo mesa de trabajo. Reemplazado por la arquitectura actual de página con secciones.
