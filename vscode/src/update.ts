// Aviso de versión nueva: la extensión se reparte como .vsix en GitHub Releases (etiquetas "vscode-v1.2.3"),
// así que VS Code no la actualiza solo. Al arrancar (como mucho una vez al día) se mira si hay una release
// más nueva y se ofrece instalarla.
import * as vscode from 'vscode';

const REPO = 'AngelGCrz/convertertool';
const TAG_PREFIX = 'vscode-v';
const ASSET = 'dpi-viewer.vsix';
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
const LAST_CHECK_KEY = 'update.lastCheck';
const SKIPPED_KEY = 'update.skippedVersion';

export interface Release {
  version: string;
  vsixUrl: string;
  pageUrl: string;
}

/** Compara "1.2.3" con "1.10.0" por números. >0 si a es más nueva. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

interface GhRelease {
  tag_name: string;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; browser_download_url: string }[];
}

/** La release de la extensión más nueva (otras releases del repo, si las hay, se ignoran). */
export function newestRelease(list: GhRelease[]): Release | null {
  let best: Release | null = null;
  for (const r of list) {
    if (r.draft || r.prerelease || !r.tag_name.startsWith(TAG_PREFIX)) continue;
    const asset = r.assets.find((a) => a.name === ASSET);
    if (!asset) continue;
    const version = r.tag_name.slice(TAG_PREFIX.length);
    if (!best || compareVersions(version, best.version) > 0) best = { version, vsixUrl: asset.browser_download_url, pageUrl: r.html_url };
  }
  return best;
}

export async function fetchNewestRelease(): Promise<Release | null> {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'dpi-viewer-vscode' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
  return newestRelease((await res.json()) as GhRelease[]);
}

export function registerUpdates(context: vscode.ExtensionContext) {
  const current = String(context.extension.packageJSON.version);

  context.subscriptions.push(
    vscode.commands.registerCommand('dpiViewer.checkForUpdates', () => check(context, current, true)),
  );

  const enabled = vscode.workspace.getConfiguration('dpiViewer').get<boolean>('checkForUpdates', true);
  const last = context.globalState.get<number>(LAST_CHECK_KEY, 0);
  if (enabled && Date.now() - last > CHECK_EVERY_MS) {
    // Sin prisa: que no compita con el arranque de VS Code
    const timer = setTimeout(() => void check(context, current, false), 10000);
    context.subscriptions.push({ dispose: () => clearTimeout(timer) });
  }
}

/** @param manual lo pidió el usuario: se le dice también si no hay nada nuevo o si falla */
async function check(context: vscode.ExtensionContext, current: string, manual: boolean): Promise<void> {
  let release: Release | null;
  try {
    release = await fetchNewestRelease();
    await context.globalState.update(LAST_CHECK_KEY, Date.now());
  } catch (err) {
    if (manual) void vscode.window.showErrorMessage(`Visor DPI: no se pudo comprobar si hay versión nueva (${errorText(err)}).`);
    return;
  }

  if (!release || compareVersions(release.version, current) <= 0) {
    if (manual) void vscode.window.showInformationMessage(`Visor DPI: tienes la última versión (${current}).`);
    return;
  }
  if (!manual && context.globalState.get<string>(SKIPPED_KEY) === release.version) return;

  const UPDATE = 'Actualizar';
  const NOTES = 'Ver cambios';
  const LATER = 'Más tarde';
  const SKIP = 'No avisar de esta versión';
  const choice = await vscode.window.showInformationMessage(
    `Hay una versión nueva de Visor DPI: ${release.version} (tienes la ${current}).`,
    UPDATE,
    NOTES,
    LATER,
    SKIP,
  );
  if (choice === UPDATE) await install(context, release);
  else if (choice === NOTES) void vscode.env.openExternal(vscode.Uri.parse(release.pageUrl));
  else if (choice === SKIP) await context.globalState.update(SKIPPED_KEY, release.version);
}

async function install(context: vscode.ExtensionContext, release: Release): Promise<void> {
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Visor DPI: instalando la versión ${release.version}…` },
      async () => {
        const res = await fetch(release.vsixUrl, { headers: { 'User-Agent': 'dpi-viewer-vscode' }, signal: AbortSignal.timeout(120000) });
        if (!res.ok) throw new Error(`la descarga respondió ${res.status}`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        // Un .vsix es un ZIP: si no empieza por "PK", lo descargado no es la extensión
        if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('lo descargado no es un .vsix');
        await vscode.workspace.fs.createDirectory(context.globalStorageUri);
        const file = vscode.Uri.joinPath(context.globalStorageUri, `dpi-viewer-${release.version}.vsix`);
        await vscode.workspace.fs.writeFile(file, bytes);
        await vscode.commands.executeCommand('workbench.extensions.installExtension', file);
        await vscode.workspace.fs.delete(file).then(undefined, () => undefined);
      },
    );
  } catch (err) {
    const OPEN = 'Descargar a mano';
    const pick = await vscode.window.showErrorMessage(`Visor DPI: no se pudo instalar la versión ${release.version} (${errorText(err)}).`, OPEN);
    if (pick === OPEN) void vscode.env.openExternal(vscode.Uri.parse(release.pageUrl));
    return;
  }
  const RELOAD = 'Recargar ahora';
  const pick = await vscode.window.showInformationMessage(
    `Visor DPI ${release.version} instalado. Recarga la ventana para usarlo.`,
    RELOAD,
  );
  if (pick === RELOAD) void vscode.commands.executeCommand('workbench.action.reloadWindow');
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
