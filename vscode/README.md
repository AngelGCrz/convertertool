# Visor DPI para VS Code

Reproduce dentro de VS Code lo mismo que el Visualizador de Herramientas DPI: animaciones de Spine 4.2 y 4.3, spritesheets, secuencias de fotogramas e imágenes PNG, WebP o KTX2.

## Uso

- Clic derecho en una **carpeta** del Explorador → **Abrir en Visor DPI**. Lista todo lo que hay dentro; si solo hay una animación, se abre directamente.
- Clic derecho en un **.atlas** o **.skel** → abre esa animación (carga también el resto de su carpeta).
- Se pueden seleccionar varios archivos o carpetas a la vez.
- Desde la paleta de comandos (`Cmd/Ctrl+Shift+P`): **Visor DPI: Abrir en Visor DPI**.
- **Recargar** vuelve a leer los archivos del disco (por ejemplo, después de exportar de nuevo desde Spine) y reabre lo que estaba abierto.

Funciona también en Remote-SSH, WSL, contenedores y Codespaces: se instala en el VS Code de cada uno y lee los archivos del servidor remoto.

## Instalar

1. Descarga `dpi-viewer.vsix` de la última versión en GitHub → *Releases*.
2. En VS Code: vista de Extensiones → menú `…` → **Install from VSIX…**, o en la terminal:
   ```sh
   code --install-extension dpi-viewer.vsix
   ```

Para actualizar, instala el `.vsix` nuevo encima.

## Desarrollo

Desde la raíz del repositorio:

```sh
npm install && npm --prefix vscode install
npm run build:vscode    # compila el visor (vscode/media/viewer.html) y genera vscode/dpi-viewer.vsix
```

Para probar sin instalar: abre la carpeta `vscode/` en VS Code y pulsa `F5` (abre una ventana con la extensión cargada), después de haber compilado una vez con `npm run build:vscode`.

- `src/extension.ts`: comando, lectura de archivos y panel.
- El visor es el de la web (`src/tools/viewer/ViewerTool.vue` en modo `embedded`), con su entrada en `src/vscode/`.
