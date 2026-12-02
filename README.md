# Herramientas DPI

Herramientas web para preparar recursos del juego. Todo se ejecuta en el navegador; no se sube nada a ningún servidor.

Herramientas actuales:

- **Visualizador**: reproduce animaciones de Spine (4.2 y 4.3, con imágenes PNG, WebP o KTX2), spritesheets (`.json` de TexturePacker/pixi con su imagen, también en varias partes y con sus animaciones), secuencias de fotogramas numerados (con FPS ajustables) e imágenes sueltas. Si se cargan varias cosas a la vez, muestra una lista para elegir.
- **Conversor Spine KTX2**: convierte las páginas `.webp`/`.png` de los `.atlas` de Spine a KTX2 (Basis Universal UASTC + Zstd) y actualiza el `.atlas`. Se puede convertir todo o animación a animación.
  - **Panel Texture** (como TexturePacker): *Max size* (ancho × alto, de 32 a 8192; las páginas más grandes se reducen a la mitad hasta caber), *Texture format*, *Pixel format* (BASISU/UASTC o BASISU/ETC1S), *Basis quality* (0–100; en UASTC 100 = sin RDO y más bajo = RDO con lambda de 0,25 a 10; en ETC1S se reparte en la calidad 1–255) y *Transparency handling* (Keep / Clear transparent pixels, Reduce border artifacts, Premultiply alpha, Discard alpha channel). No hay valores por defecto: no se puede convertir hasta elegirlas todas. Si se cambian después de convertir, lo convertido vuelve a quedar pendiente.
  - El `pma` de cada página convertida se ajusta en el `.atlas`: `pma: true` con Premultiply alpha, sin `pma` con Keep/Clear/Reduce, y sin cambios con Discard.
  - **Recomendado: Premultiply alpha.** Requiere que el juego cargue los KTX2 con el arreglo de abajo; el visor ya funciona así. Sin premultiplicar, pixi aplica dos veces la transparencia de los slots (brillos más oscuros) y los slots *multiply* muestran el recuadro de la región.

### Arreglo en el juego: respetar `pma: true` en KTX2

`pixi.js/ktx2` marca siempre los KTX2 como no premultiplicados. Este envoltorio (en lugar de `import 'pixi.js/ktx2'`) hace caso al `pma: true` del `.atlas`, igual que con PNG/WebP. Los KTX2 sin `pma` siguen igual.

```ts
import 'pixi.js/ktx2';
import { extensions, loadKTX2 } from 'pixi.js';

const loadKTX2Pma = {
  ...loadKTX2,
  extension: { ...loadKTX2.extension, name: 'loadKTX2Pma' },
  name: 'loadKTX2Pma',
  async load(url: string, asset: any, loader: any) {
    const texture = await loadKTX2.load(url, asset, loader);
    if (asset?.data?.alphaMode === 'premultiplied-alpha') texture.source.alphaMode = 'premultiplied-alpha';
    return texture;
  },
};
extensions.remove(loadKTX2);
extensions.add(loadKTX2Pma);
```
  - **Visor**: el botón ▶ de cada animación la reproduce. Antes de convertir muestra el original; después compara original y KTX2 sincronizados, lado a lado o con cortina. Usa pixi.js v8 + spine-pixi-v8 (runtimes 4.2 y 4.3, según la versión del `.json`/`.skel`) y carga el KTX2 con libktx, igual que el juego.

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
