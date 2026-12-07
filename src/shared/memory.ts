// Memoria que ocupan las texturas en la GPU y qué hacer cuando es demasiada.
//
// - PNG/WebP: se suben sin comprimir, RGBA8 = 4 bytes por píxel.
// - KTX2 (UASTC o ETC1S): se transcodifican a BC7/ASTC 4×4/ETC2 = 1 byte por píxel
//   (en un dispositivo sin ninguno de esos formatos, raro, serían 4 bytes por píxel).
// Sin mipmaps: ni el juego ni el conversor los generan.
import { fmtMB } from './format';

/** Memoria en GPU a partir de la cual una animación debe bajar de peso (pasar a KTX2, reducir…) */
export const MEM_LIMIT = 15 * 1024 * 1024;

export const limitLabel = (): string => fmtMB(MEM_LIMIT).replace(',0', '');

export interface TexMem {
  name: string;
  w: number;
  h: number;
  ktx2: boolean;
  /** Bytes en GPU tal como está */
  bytes: number;
  /** Bytes en GPU si se pasara a KTX2 (igual que `bytes` si ya es KTX2 o no se puede convertir) */
  asKtx2: number;
  /** No es KTX2 pero se puede convertir (ancho y alto múltiplos de 4, que exigen los bloques 4×4) */
  convertible: boolean;
}

export function texMem(name: string, w: number, h: number, ktx2: boolean): TexMem {
  const px = w * h;
  const convertible = !ktx2 && px > 0 && w % 4 === 0 && h % 4 === 0;
  const bytes = ktx2 ? px : px * 4;
  return { name, w, h, ktx2, bytes, asKtx2: ktx2 || convertible ? px : bytes, convertible };
}

/** ok: por debajo del límite · warn: lo pasa, pero en KTX2 bajaría · bad: lo pasa aun en KTX2 */
export type MemLevel = 'ok' | 'warn' | 'bad';

export type MemKind = 'spine' | 'sheet' | 'sequence' | 'image';

export interface MemReport {
  bytes: number;
  asKtx2: number;
  textures: TexMem[];
  level: MemLevel;
  /** Una línea con el peso frente al máximo, o null si no lo pasa */
  status: string | null;
  /** Qué hacer para que pese menos (vacío si no hace falta) */
  tips: string[];
}

export function memReport(textures: TexMem[], kind: MemKind): MemReport {
  const bytes = textures.reduce((n, t) => n + t.bytes, 0);
  const asKtx2 = textures.reduce((n, t) => n + t.asKtx2, 0);
  const max = limitLabel();
  if (bytes <= MEM_LIMIT) return { bytes, asKtx2, textures, level: 'ok', status: null, tips: [] };

  const tips: string[] = [];
  const convertible = textures.filter((t) => t.convertible);
  const stuck = textures.filter((t) => !t.ktx2 && !t.convertible);
  if (convertible.length) {
    tips.push(
      kind === 'spine'
        ? 'Pásala a KTX2 con el Conversor Spine KTX2.'
        : `Pasa ${convertible.length === 1 ? 'la imagen' : `las ${convertible.length} imágenes`} a KTX2.`,
    );
  }
  if (stuck.length) {
    const list = stuck.slice(0, 3).map((t) => `${t.name} (${t.w}×${t.h})`).join(', ');
    const more = stuck.length > 3 ? ` y ${stuck.length - 3} más` : '';
    tips.push(`No se pueden pasar a KTX2 porque el ancho o el alto no es múltiplo de 4: ${list}${more}. Reexporta con medidas múltiplo de 4.`);
  }
  const fixed = asKtx2 <= MEM_LIMIT;
  if (!fixed) {
    if (kind === 'sequence') tips.push('Usa menos fotogramas o fotogramas más pequeños (o pásala a spritesheet recortado).');
    else if (kind === 'spine') tips.push('Reduce el tamaño de las imágenes (Max size en el conversor, o escala menor al exportar de Spine).');
    else tips.push('Reduce el tamaño de las imágenes.');
  }
  const status = asKtx2 < bytes
    ? `Pesa ${fmtMB(bytes)} (máx. ${max}). En KTX2 ${fixed ? 'bajaría' : 'quedaría'} en ${fmtMB(asKtx2)}.`
    : `Pesa ${fmtMB(bytes)} (máx. ${max}).`;
  return { bytes, asKtx2, textures, level: fixed ? 'warn' : 'bad', status, tips };
}
