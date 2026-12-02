// Extensión "Visor DPI": abre en un panel el visualizador de Herramientas DPI (src/tools/viewer) con lo que se
// elija en el Explorador. Los archivos se leen con vscode.workspace.fs, así que también funciona en
// Remote-SSH, WSL, contenedores y Codespaces: el panel se dibuja en el ordenador de cada uno.
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { registerUpdates } from './update';

// Copia de src/vscode/messages.ts (el webview se compila aparte con Vite)
interface WireFile {
  path: string;
  bytes: Uint8Array;
}
type ToWebview =
  | { type: 'load'; title: string; files: WireFile[]; focus?: string }
  | { type: 'loading' }
  | { type: 'error'; message: string };
type FromWebview = { type: 'ready' } | { type: 'pick' } | { type: 'reload' };

const WANTED = /\.(atlas|json|skel|png|webp|ktx2|txt)$/i;
/** Carpetas que nunca tienen animaciones y pueden ser enormes */
const SKIP_DIR = /^(\.|node_modules$|__MACOSX$)/;
const MAX_FILES = 3000;
const MAX_BYTES = 1024 * 1024 * 1024;

/** Lo elegido en el Explorador o en el diálogo */
interface Selection {
  uris: vscode.Uri[];
}

export function activate(context: vscode.ExtensionContext) {
  registerUpdates(context);
  context.subscriptions.push(
    vscode.commands.registerCommand('dpiViewer.open', async (uri?: vscode.Uri, uris?: vscode.Uri[]) => {
      let picked = uris?.length ? uris : uri ? [uri] : await pick();
      if (!picked?.length) return;
      // Clic derecho en un .atlas o .skel: hacen falta también el esqueleto y las imágenes de su carpeta
      if (picked.length === 1 && /\.(atlas|skel)$/i.test(picked[0]!.path)) {
        openPanel(context, { uris: [vscode.Uri.joinPath(picked[0]!, '..')] }, picked[0]!);
        return;
      }
      openPanel(context, { uris: picked });
    }),
  );
}

export function deactivate() {}

async function pick(): Promise<vscode.Uri[] | undefined> {
  return vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: true,
    canSelectMany: true,
    openLabel: 'Abrir en Visor DPI',
    defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri,
  });
}

function nameOf(uri: vscode.Uri): string {
  return uri.path.split('/').filter(Boolean).pop() ?? 'archivos';
}

function openPanel(context: vscode.ExtensionContext, initial: Selection, focusUri?: vscode.Uri) {
  let selection = initial;
  let focus = focusUri;
  const panel = vscode.window.createWebviewPanel('dpiViewer', titleOf(selection), vscode.ViewColumn.Active, {
    enableScripts: true,
    // Sigue reproduciéndose al cambiar de pestaña, sin volver a leer todo
    retainContextWhenHidden: true,
    // Todo va dentro del HTML: el panel no necesita leer nada del disco por su cuenta
    localResourceRoots: [],
  });

  const post = (msg: ToWebview) => panel.webview.postMessage(msg);
  let loadId = 0;

  async function send() {
    const id = ++loadId;
    panel.title = titleOf(selection);
    void post({ type: 'loading' });
    try {
      const { files, base } = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Window, title: 'Visor DPI: leyendo archivos…' },
        () => readSelection(selection),
      );
      if (id !== loadId) return;
      const focusPath = focus ? relativeTo(base, focus) : undefined;
      await post({ type: 'load', title: titleOf(selection), files, focus: focusPath });
    } catch (err) {
      if (id === loadId) void post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }

  panel.webview.onDidReceiveMessage(
    async (msg: FromWebview) => {
      if (msg.type === 'ready' || msg.type === 'reload') {
        await send();
      } else if (msg.type === 'pick') {
        const uris = await pick();
        if (!uris?.length) return;
        selection = { uris };
        focus = undefined;
        await send();
      }
    },
    undefined,
    context.subscriptions,
  );

  void html(context, panel.webview).then(
    (h) => (panel.webview.html = h),
    (err) => vscode.window.showErrorMessage(`Visor DPI: no se pudo cargar el visor (${err}). ¿Se compiló con "npm run build:vscode"?`),
  );
}

function titleOf(sel: Selection): string {
  const first = sel.uris[0];
  if (!first) return 'Visor DPI';
  return sel.uris.length === 1 ? nameOf(first) : `${nameOf(first)} y ${sel.uris.length - 1} más`;
}

/** Carpeta común de lo elegido: las rutas que ve el visor son relativas a ella */
function baseOf(uris: vscode.Uri[]): vscode.Uri {
  const parents = uris.map((u) => vscode.Uri.joinPath(u, '..'));
  let base = parents[0]!;
  for (const p of parents.slice(1)) {
    while (!(p.path + '/').startsWith(base.path.replace(/\/$/, '') + '/') && base.path !== '/') base = vscode.Uri.joinPath(base, '..');
  }
  return base;
}

function relativeTo(base: vscode.Uri, uri: vscode.Uri): string {
  const b = base.path.replace(/\/$/, '') + '/';
  return uri.path.startsWith(b) ? uri.path.slice(b.length) : nameOf(uri);
}

async function readSelection(sel: Selection): Promise<{ files: WireFile[]; base: vscode.Uri }> {
  const base = baseOf(sel.uris);
  const found: vscode.Uri[] = [];

  async function walk(uri: vscode.Uri): Promise<void> {
    for (const [name, type] of await vscode.workspace.fs.readDirectory(uri)) {
      const child = vscode.Uri.joinPath(uri, name);
      if (type & vscode.FileType.Directory) {
        if (!SKIP_DIR.test(name)) await walk(child);
      } else if (type & vscode.FileType.File && WANTED.test(name)) {
        found.push(child);
      }
      if (found.length > MAX_FILES) throw new Error(`Hay más de ${MAX_FILES} archivos. Elige una carpeta más concreta.`);
    }
  }
  for (const uri of sel.uris) {
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.type & vscode.FileType.Directory) await walk(uri);
    else found.push(uri);
  }

  let total = 0;
  const files: WireFile[] = [];
  for (const uri of found) {
    const bytes = await vscode.workspace.fs.readFile(uri);
    total += bytes.byteLength;
    if (total > MAX_BYTES) throw new Error('Lo elegido ocupa más de 1 GB. Elige una carpeta más concreta.');
    // readFile devuelve un Buffer de Node, y VS Code solo pasa como binario los Uint8Array "de verdad"
    // (mira constructor.name): un Buffer llegaría al panel como JSON {type:'Buffer',data:[…]}.
    files.push({ path: relativeTo(base, uri), bytes: new Uint8Array(bytes) });
  }
  return { files, base };
}

/** El visor compilado (media/viewer.html) con su política de seguridad */
async function html(context: vscode.ExtensionContext, webview: vscode.Webview): Promise<string> {
  const raw = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(context.extensionUri, 'media', 'viewer.html')));
  const nonce = randomBytes(16).toString('base64');
  // - unsafe-eval: el decodificador KTX2 (libktx) y pixi.js generan código al vuelo
  // - wasm-unsafe-eval: libktx es WebAssembly
  // - blob:/data:: las imágenes y el worker de KTX2 se crean en memoria
  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} blob: data:`,
    "media-src blob: data:",
    "style-src 'unsafe-inline'",
    "font-src data:",
    `script-src 'nonce-${nonce}' 'unsafe-eval' 'wasm-unsafe-eval'`,
    'worker-src blob: data:',
    'connect-src blob: data:',
  ].join('; ');
  return raw
    .replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${csp}">`)
    // Solo la etiqueta del HTML: el código que lleva dentro no se toca
    .replace('<script type="module"', `<script nonce="${nonce}" type="module"`);
}
