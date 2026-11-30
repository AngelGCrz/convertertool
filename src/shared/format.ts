export function fmtMB(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1).replace('.', ',')} MB`;
}

export function fmtSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? fmtMB(bytes) : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);
