// Descarga de archivos. Dentro de claude.ai usa la capacidad "downloads"; fuera, un enlace normal.

interface ClaudeDownloads {
  save(opts: { filename: string; data: Blob }): Promise<void>;
}
interface ClaudeRuntime {
  use(name: 'downloads'): Promise<ClaudeDownloads | null | undefined>;
}
declare global {
  interface Window {
    claude?: ClaudeRuntime;
  }
}

/** Descarga el blob y devuelve un mensaje para mostrar al usuario. */
export async function saveBlob(blob: Blob, filename: string): Promise<string> {
  const runtime = window.claude;
  if (runtime && typeof runtime.use === 'function') {
    const downloads = await runtime.use('downloads');
    if (!downloads) return 'Esta vista no permite descargar archivos. Abre la herramienta en el navegador de un ordenador.';
    try {
      await downloads.save({ filename, data: blob });
      return `Guardado como ${filename}.`;
    } catch (err) {
      return (err as { code?: string } | null)?.code === 'declined'
        ? 'Descarga cancelada. Pulsa el botón de descarga para intentarlo otra vez.'
        : 'No se pudo descargar el archivo aquí. Abre la herramienta en el navegador de un ordenador.';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return `Descargado como ${filename}. Revisa tu carpeta de Descargas.`;
}
