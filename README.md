# AndeanBio-AI · Ensayo Moray 2026–2027

Plataforma web (Fase 1) para la caracterización agronómica, morfológica y fenológica de 100 entradas de tubérculos andinos (25 de papa nativa, 25 de oca, 25 de olluco y 25 de mashua) del banco de germoplasma CRIBA – UNSAAC, en Moray, Maras, Urubamba, Cusco.

## Archivos

```
andeanbio/
├── index.html            Estructura de la página
├── styles.css            Diseño (colores, tamaños, versión celular)
├── app.js                Lógica: lee el CSV, filtros, gráficos y fichas
└── datos/
    ├── datos_moray.csv   DATOS REALES del ensayo (plantilla con las 100 entradas)
    └── datos_demo.csv    Datos FICTICIOS solo para demostración
```

## Publicar en GitHub Pages

1. Crea un repositorio nuevo en GitHub (`andeanbio`).
2. Sube todos estos archivos respetando la carpeta `datos/`.
3. En el repositorio: **Settings → Pages → Source: Deploy from a branch → Branch: main / (root) → Save**.
4. En uno o dos minutos la página estará en `https://jwilliansu.github.io/andeanbio/`.

## Actualizar los datos

1. Llena tu Excel con los mismos encabezados de `datos/datos_moray.csv`.
2. Guárdalo como CSV (coma o punto y coma; decimales con punto o coma).
3. En GitHub, abre `datos/datos_moray.csv` → **Add file → Upload files** y reemplázalo.

Las celdas vacías aparecen como «Pendiente». No cambies los nombres de las columnas.

## Probar en tu computadora

Al abrir `index.html` con doble clic, el navegador bloquea la lectura del CSV. Opciones:

- Usar el botón **Cargar mi CSV** de la página, o
- Abrir una terminal en la carpeta y ejecutar `python -m http.server 8000`, luego entrar a `http://localhost:8000`.

## Antes de publicar datos completos

Coordina con el CRIBA – UNSAAC y tu asesor qué datos pueden ser públicos antes de la sustentación y de la publicación del artículo.

## Croquis y etiquetas QR

- Numeración de campo: de izquierda a derecha y de arriba abajo (M01–M25, U01–U25, P01–P25, O01–O25), en 8 sectores. Las columnas `sector`, `fila` y `columna` del CSV indican la ubicación de cada surco.
- Cada etiqueta lleva un QR que abre la ficha de la entrada: `DIRECCION_DE_LA_PAGINA#CRIBA-M01`.
- Para regenerar las etiquetas con la dirección de GitHub Pages (requiere Python y `pip install reportlab`):

```
cd herramientas
python generar_etiquetas.py "https://jwilliansu.github.io/andeanbio/"
```

## Idiomas (español / inglés)

Todos los textos están en `i18n.js`, en dos bloques (`es` y `en`). Para cambiar un texto, edítalo en los dos idiomas. El botón del menú cambia el idioma y la página recuerda la elección.

## App instalable (PWA)

Publicada en GitHub Pages, la página se puede instalar en el celular («Instalar app» o «Agregar a pantalla de inicio») y funciona sin internet con los últimos datos descargados. Archivos: `manifest.webmanifest`, `sw.js` e `iconos/`. Cuando cambies archivos, sube el número de `VERSION` en `sw.js` para que los celulares descarguen lo nuevo.

## Módulo 2 · Diversidad y siembra

- En la plataforma: dendrograma por especie (distancia de Gower + UPGMA), número de morfotipos según el umbral, parejas muy parecidas (posibles duplicados) y ranking de precocidad. Se calcula solo con los datos de `datos/datos_moray.csv`. Los datos de demostración incluyen duplicados simulados para probarlo.
- Para la tesis: `herramientas/analisis_diversidad.R` hace el mismo análisis en R (paquete `cluster`), con correlación cofenética, dendrogramas en PNG y tablas en `resultados/`.

## Módulo 1 · Identificar por foto

- Ya funciona en la plataforma: detecta el tubérculo en una foto con fondo claro y mide largo, ancho, relación largo/ancho, área y color (con escala marcada sobre la regla). Todo se procesa en el navegador.
- Identificación de la entrada: entrena el modelo con `herramientas/entrenar_identificador.ipynb` en Google Colab y sube `model.json`, los `.bin` y `etiquetas.json` a una carpeta `modelo/` del repositorio. La plataforma lo detecta sola y muestra las 3 entradas más probables.
