// Mensajes entre la extensión de VS Code (vscode/src/extension.ts) y el visor que corre en su webview.
// La extensión tiene una copia de estos tipos: si cambian aquí, cámbialos también allí.

export interface WireFile {
  /** Ruta relativa a lo elegido, con "/" ("carpeta/sub/archivo.png") */
  path: string;
  bytes: Uint8Array;
}

export type ToWebview =
  | { type: 'load'; title: string; files: WireFile[]; focus?: string }
  | { type: 'loading' }
  | { type: 'error'; message: string };

export type FromWebview =
  /** El visor está listo para recibir archivos */
  | { type: 'ready' }
  /** Elegir otra carpeta o archivos */
  | { type: 'pick' }
  /** Volver a leer lo mismo del disco */
  | { type: 'reload' };
