# Rama estudio-3d · demo andable

Versión experimental de sergiofores.es en three.js. Rama local; no se publica.

## Qué es

`index.html` carga el estudio en 3D. Sergio aparece en la zona chill del patio, junto a la paella, anda hasta el ventanal de la galería, que se abre al acercarse, y entra al estudio. La página anterior queda en `clasica.html`.

## De dónde sale

- **Modelo:** el .blend vigente de Almadrava (`casa-almadrava-propuesta-qart.blend`), a través del tour de la casa (`/Users/a01234/CLAUDE-ESPACIO/almadrava-juego`), que lo exporta, reduce y hornea la luz.
- **Recorte:** `herramientas/recortar_zonas.py` se queda con el patio entero, el ala de estudios y la envolvente de la casa (muros, cubierta, ventanales). Fuera: interiores del resto de la casa, sótano, garaje, coche, calle y jardín. De 2,9 millones de triángulos a 353.000; de 88 MB a 16,6 MB comprimido.
- **Metadatos:** `herramientas/meta_web.py` deja tres lugares (Zona chill, Entrada de la galería, Estudio), cierra todas las puertas menos el ventanal de la galería y abre más la exposición dentro del estudio.
- **Motor:** copia del visor del tour en `estudio3d/`. Cambios respecto al tour, todos en `game.js`:
  1. Los modelos cuelgan del módulo (`ASSETS`), no de la página.
  2. `meta.doorsOnlyListed`: solo son puerta las que lista el metadato.
  3. La trepa admite que no haya muro de entrada.
  4. Botón «Lugares» en la barra y textos de la entrada.

## Actualizar tras cambiar el modelo

1. Guardar el .blend y lanzar `zsh pipeline/actualizar.sh` en el tour.
2. Aquí: `zsh herramientas/actualizar.sh`.

## Controles

W A S D o flechas, caminar · arrastrar, mirar · Shift, correr · Espacio, saltar · E, sentarse · C, cámara · M, lugares · L, hora del sol · R, inicio. En móvil, mando táctil.

## Medido el 11/12/2026

- Descarga inicial: unos 25 MB (modelo 16,6; Sergio 3,0; paisaje 1,8; cielo 1,4; luz 0,4; código 1,5).
- 8 ms por fotograma en el estudio y en el patio (Apple M2 Max, 1638 × 1228). Sin medir en móvil real.
- 550 llamadas de dibujo.

## Pendiente conocido

- La calidad de luz y materiales es la del tour, lejos del listón (`docs/referencia/estudio-liston-de-calidad.webp`).
- Por los ventanales del patio se ven vacías las demás estancias.
- Avisos de WebGL en consola («Mismatch between texture format and sampler type»); sin comprobar si vienen del tour.
