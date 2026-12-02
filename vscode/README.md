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

O en un paso, siempre con la última versión:

```sh
curl -sLO https://github.com/AngelGCrz/convertertool/releases/latest/download/dpi-viewer.vsix && code --install-extension dpi-viewer.vsix
```

### Actualizaciones

Desde la 0.2.0, al abrir VS Code (como mucho una vez al día) la extensión mira en GitHub Releases si hay una versión nueva y avisa: **Actualizar** la descarga e instala, y después ofrece recargar la ventana. También se puede comprobar a mano con **Visor DPI: Buscar actualizaciones** en la paleta de comandos. El aviso se desactiva con el ajuste `dpiViewer.checkForUpdates`.

## Publicar una versión nueva

1. Sube `"version"` en `vscode/package.json` (p. ej. `0.2.1`).
2. Commit y push a `main`.
3. `git tag vscode-v0.2.1 && git push personal vscode-v0.2.1`: el workflow `vscode.yml` compila el `.vsix` y crea la release. Las extensiones instaladas avisarán de ella.

La etiqueta tiene que coincidir con la versión del `package.json`.

## Desarrollo

Desde la raíz del repositorio:

```sh
npm install && npm --prefix vscode install
npm run build:vscode    # compila el visor (vscode/media/viewer.html) y genera vscode/dpi-viewer.vsix
```

Para probar sin instalar: abre la carpeta `vscode/` en VS Code y pulsa `F5` (abre una ventana con la extensión cargada), después de haber compilado una vez con `npm run build:vscode`.

- `src/extension.ts`: comando, lectura de archivos y panel.
- `src/update.ts`: aviso de versión nueva (GitHub Releases).
- El visor es el de la web (`src/tools/viewer/ViewerTool.vue` en modo `embedded`), con su entrada en `src/vscode/`.
