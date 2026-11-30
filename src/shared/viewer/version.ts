// Lee la versión de Spine con la que se exportó el esqueleto (.json o .skel).

export type SpineVersion = '4.2' | '4.3';
export const SUPPORTED_VERSIONS: SpineVersion[] = ['4.2', '4.3'];

/** Versión completa ("4.2.43") o null si no se puede leer. */
export function readSkeletonVersion(data: Uint8Array, isJson: boolean): string | null {
  if (isJson) {
    try {
      const json = JSON.parse(new TextDecoder().decode(data)) as { skeleton?: { spine?: unknown } };
      return typeof json.skeleton?.spine === 'string' ? json.skeleton.spine : null;
    } catch {
      return null;
    }
  }
  // .skel: hash (2 × int32) y después la versión como cadena con longitud varint (longitud + 1)
  let pos = 8;
  let len = 0;
  for (let shift = 0; shift <= 28; shift += 7) {
    const b = data[pos++];
    if (b === undefined) return null;
    len |= (b & 0x7f) << shift;
    if (!(b & 0x80)) break;
  }
  if (len <= 1 || len > 32 || pos + len - 1 > data.length) return null;
  return String.fromCharCode(...data.subarray(pos, pos + len - 1));
}

/** "4.2.43" → "4.2" si está soportada; null si no. */
export function toSupportedVersion(full: string | null): SpineVersion | null {
  const m = /^(\d+\.\d+)/.exec(full ?? '');
  const v = m?.[1] as SpineVersion | undefined;
  return v && SUPPORTED_VERSIONS.includes(v) ? v : null;
}
