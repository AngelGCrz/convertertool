# Herramientas DPI

Herramientas web para preparar recursos del juego. Todo se ejecuta en el navegador; no se sube nada a ningún servidor.

Herramientas actuales:

- **Visualizador**: reproduce animaciones de Spine (4.2 y 4.3, con imágenes PNG, WebP o KTX2), spritesheets (`.json` de TexturePacker/pixi con su imagen, también en varias partes y con sus animaciones), secuencias de fotogramas numerados (con FPS ajustables) e imágenes sueltas. Si se cargan varias cosas a la vez, muestra una lista para elegir. Muestra cuánta memoria de GPU ocupa cada cosa y el total (PNG/WebP = 4 bytes por píxel, KTX2 = 1), cuánto ocuparía en KTX2, el desglose por imagen y, si pasa de 15 MB, qué hacer para que pese menos. Se puede ordenar de mayor a menor peso.
- **Conversor Spine KTX2**: convierte las páginas `.webp`/`.png` de los `.atlas` de Spine a KTX2 (Basis Universal UASTC + Zstd) y actualiza el `.atlas`. Se puede convertir todo o animación a animación.
  - **Panel Texture** (como TexturePacker): *Max size* (ancho × alto, de 32 a 8192; las páginas más grandes se reducen a la mitad hasta caber), *Texture format*, *Pixel format* (BASISU/UASTC o BASISU/ETC1S), *Basis quality* (0–100; en UASTC 100 = sin RDO y más bajo = RDO con lambda de 0,25 a 10; en ETC1S se reparte en la calidad 1–255) y *Transparency handling* (Keep / Clear transparent pixels, Reduce border artifacts, Premultiply alpha, Discard alpha channel) con la casilla *Optimizar para Pixi*. Por defecto: 1024 × 1024, KTX2, BASISU/UASTC, 100, Reduce border artifacts y Optimizar para Pixi marcada. Cada animación guarda las opciones con las que se convirtió; *Convertir todas* aplica las elegidas a todas.
  - **Recomendado: Reduce border artifacts + Optimizar para Pixi.** Los juegos cargan los KTX2 con `pixi.js/ktx2` sin cambios, que los trata siempre como no premultiplicados e ignora el `pma` del `.atlas`. La casilla premultiplica solo las imágenes de los slots Multiply y Screen; las de Normal y Additive quedan sin premultiplicar (con el borde rellenado por Reduce border artifacts). El `.atlas` sale sin `pma`. No hace falta tocar el juego. La casilla solo actúa con Keep, Clear o Reduce.
  - Si el original viene con `pma: true`, se despremultiplica antes de convertir.
  - Con *Premultiply alpha* el juego muestra cortes oscuros en los bordes; con Keep/Clear/Reduce sin la casilla, los slots Multiply muestran el recuadro de su imagen y los Screen oscurecen el fondo. El conversor avisa en cada caso.
  - Límites que no se pueden arreglar en los datos: los slots Normal/Additive/Screen semitransparentes se ven más tenues en KTX2 (pixi aplica su transparencia dos veces), y una imagen usada a la vez por slots Multiply/Screen y Normal/Additive no puede quedar bien en los dos (el ilustrador debe duplicarla). El conversor lo indica.
  - Exportación recomendada para los ilustradores: *Bleed* activado y *Premultiply alpha* desactivado.
  - **Visor**: el botón ▶ de cada animación la reproduce. Antes de convertir muestra el original; después compara original y KTX2 sincronizados, lado a lado o con cortina. Usa pixi.js v8 + spine-pixi-v8 (runtimes 4.2 y 4.3, según la versión del `.json`/`.skel`) y carga el KTX2 con libktx como el `pixi.js/ktx2` del juego (siempre no premultiplicado), así que muestra lo mismo que se verá en el juego.

## Desarrollo

Requiere Node 20 o superior.

```sh
npm install
npm run dev           # servidor de desarrollo con recarga en caliente
npm test              # tests (Vitest)
npm run typecheck     # comprobación de tipos (vue-tsc)
npm run build         # build para el servidor web → dist/
npm run build:single  # un solo HTML para doble clic / sin internet → dist-single/Herramientas-DPI.html
npm run build:vscode  # extensión de VS Code con el Visualizador → vscode/dpi-viewer.vsix (antes: npm --prefix vscode install)
```

### Extensión de VS Code

`vscode/` contiene la extensión **Visor DPI** (clic derecho en una carpeta → *Abrir en Visor DPI*). Se reparte como `.vsix` por GitHub Releases: al subir una etiqueta `vscode-v0.2.0` el workflow `vscode.yml` la compila y la publica. Instrucciones de uso e instalación en [vscode/README.md](vscode/README.md).

### Publicar en el servidor

`npm run build` y sube **el contenido de `dist/`** a cualquier hosting estático (Apache, Nginx, S3, Netlify…). Funciona en la raíz o en una subcarpeta (`https://servidor/herramientas/`) sin configurar nada: las rutas son relativas y usan `#` (`#/herramientas/spine-ktx2`).

La página inicial pesa unos 100 kB. El encoder de Basis (3,3 MB), el visor (pixi + Spine, ~750 kB) y el lector de KTX2 (~900 kB) se descargan solo al usarlos y el navegador los guarda en caché. Conviene que el servidor sirva los `.wasm` con `Content-Type: application/wasm`.

### Archivo único

`npm run build:single` genera un HTML con todo dentro (~6,9 MB) que se abre con doble clic, sin servidor ni internet. Útil para enviarlo por correo o trabajar sin conexión.

## Estructura

```
src/
  main.ts, App.vue, router.ts   Shell: menú lateral y rutas
  views/HomeView.vue            Página de inicio con las herramientas
  tools/index.ts                Registro de herramientas (menú, inicio y rutas salen de aquí)
  tools/viewer/                 Visualizador (Spine, secuencias, imágenes)
  tools/spine-ktx2/             Conversor Spine → KTX2
    SpineKtx2Tool.vue           Pantalla
    useSpineKtx2.ts             Estado y acciones (cargar, convertir, ZIP, descargar)
    atlas.ts, sizing.ts, stats.ts  Lógica pura (con tests)
    encoder/                    Worker de Basis Universal y grupo de workers
  shared/                       Utilidades comunes: archivos, ZIP, imagen, descarga, DropZone
  shared/viewer/                Visor común (pixi.js): Spine 4.2/4.3, fotogramas, comparación lado a lado
  shared/spine/                 Lectura de .atlas y esqueletos de Spine
  shared/ktx2/                  Carga de .ktx2 como textura de pixi (libktx en un worker)
  styles/base.css               Tokens de color (claro/oscuro) y estilos comunes
  vendor/basis/                 Encoder de Basis Universal (Emscripten) + tipos
  vendor/libktx/                Transcodificador KTX2 de pixi.js (para funcionar sin internet)
  vscode/                       Entrada del visor para el webview de la extensión de VS Code (vscode/ en la raíz)
```

## Añadir una herramienta

1. Crea `src/tools/<id>/` con su componente principal (`MiHerramienta.vue`).
2. Añádela a la lista de `src/tools/index.ts` (id, nombre, descripción, categoría y `component: () => import(...)`).

El menú, la página de inicio y la ruta `#/herramientas/<id>` se generan solos.
