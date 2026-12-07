// Utilidades de imagen: decodificar a RGBA sin pérdidas, premultiplicar alfa, reducir y miniaturas.

export interface RGBAImage {
  w: number;
  h: number;
  px: Uint8Array;
}

let glCtx: WebGLRenderingContext | WebGL2RenderingContext | false | null = null;
function getGL() {
  if (glCtx !== null) return glCtx;
  try {
    const c = document.createElement('canvas');
    glCtx =
      c.getContext('webgl2', { premultipliedAlpha: false }) ||
      c.getContext('webgl', { premultipliedAlpha: false }) ||
      false;
  } catch {
    glCtx = false;
  }
  return glCtx;
}

/**
 * Decodifica a RGBA sin premultiplicar. Usa WebGL porque el canvas 2D premultiplica internamente
 * y pierde precisión en los píxeles semitransparentes; si no hay WebGL, cae a canvas 2D.
 */
export async function decodeRGBA(file: Blob): Promise<RGBAImage> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch {
    bmp = await createImageBitmap(file);
  }
  const w = bmp.width;
  const h = bmp.height;
  const gl = getGL();
  try {
    if (gl) {
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      if (w <= maxTex && h <= maxTex) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb);
        gl.deleteTexture(tex);
        if (gl.getError() === gl.NO_ERROR) return { w, h, px };
      }
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('El navegador no permite leer la imagen.');
    ctx.drawImage(bmp, 0, 0);
    return { w, h, px: new Uint8Array(ctx.getImageData(0, 0, w, h).data.buffer) };
  } finally {
    bmp.close();
  }
}

/** Premultiplica el alfa en el sitio. */
export function premultiply(px: Uint8Array): void {
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3]!;
    if (a === 255) continue;
    px[i] = Math.round((px[i]! * a) / 255);
    px[i + 1] = Math.round((px[i + 1]! * a) / 255);
    px[i + 2] = Math.round((px[i + 2]! * a) / 255);
  }
}

/** Reduce a la mitad promediando bloques de 2×2. Correcto solo con alfa ya premultiplicado. */
export function halve(px: Uint8Array, w: number, h: number): Uint8Array {
  const nw = w / 2;
  const nh = h / 2;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const r0 = y * 2 * w * 4;
    const r1 = (y * 2 + 1) * w * 4;
    for (let x = 0; x < nw; x++) {
      const a = r0 + x * 8;
      const b = r1 + x * 8;
      const o = (y * nw + x) * 4;
      for (let c = 0; c < 4; c++) {
        out[o + c] = (px[a + c]! + px[a + 4 + c]! + px[b + c]! + px[b + 4 + c]! + 2) >> 2;
      }
    }
  }
  return out;
}

/** Deshace el premultiplicado en el sitio (los píxeles con alfa 0 quedan como están). */
export function unpremultiply(px: Uint8Array): void {
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3]!;
    if (a === 255 || a === 0) continue;
    px[i] = Math.min(255, Math.round((px[i]! * 255) / a));
    px[i + 1] = Math.min(255, Math.round((px[i + 1]! * 255) / a));
    px[i + 2] = Math.min(255, Math.round((px[i + 2]! * 255) / a));
  }
}

/**
 * Reduce a la mitad con alfa sin premultiplicar: el color se promedia ponderado por el alfa,
 * para que los píxeles transparentes no oscurezcan los bordes. Si los 4 son transparentes, media simple.
 */
export function halveStraight(px: Uint8Array, w: number, h: number): Uint8Array {
  const nw = w / 2;
  const nh = h / 2;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const r0 = y * 2 * w * 4;
    const r1 = (y * 2 + 1) * w * 4;
    for (let x = 0; x < nw; x++) {
      const idx = [r0 + x * 8, r0 + x * 8 + 4, r1 + x * 8, r1 + x * 8 + 4];
      const o = (y * nw + x) * 4;
      let sa = 0;
      for (const i of idx) sa += px[i + 3]!;
      for (let c = 0; c < 3; c++) {
        let s = 0;
        if (sa) {
          for (const i of idx) s += px[i + c]! * px[i + 3]!;
          out[o + c] = Math.round(s / sa);
        } else {
          for (const i of idx) s += px[i + c]!;
          out[o + c] = (s + 2) >> 2;
        }
      }
      out[o + 3] = (sa + 2) >> 2;
    }
  }
  return out;
}

/** Pone a negro el color de los píxeles con alfa 0. */
export function clearTransparent(px: Uint8Array): void {
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) px[i] = px[i + 1] = px[i + 2] = 0;
  }
}

/**
 * "Reduce border artifacts": da a cada píxel con alfa 0 el color medio de sus vecinos ya rellenos,
 * avanzando desde los bordes hacia fuera (búsqueda en anchura). El alfa no cambia.
 */
export function bleedTransparent(px: Uint8Array, w: number, h: number): void {
  const n = w * h;
  const filled = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if (px[i * 4 + 3]! > 0) {
      filled[i] = 1;
      queue[tail++] = i;
    }
  }
  if (tail === 0 || tail === n) return;
  while (head < tail) {
    const p = queue[head++]!;
    const px0 = p % w;
    const py0 = (p - px0) / w;
    for (let d = 0; d < 4; d++) {
      const qx = px0 + (d === 0 ? -1 : d === 1 ? 1 : 0);
      const qy = py0 + (d === 2 ? -1 : d === 3 ? 1 : 0);
      if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
      const q = qy * w + qx;
      if (filled[q]) continue;
      let r = 0, g = 0, b = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = qx + dx;
          const ny = qy + dy;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h && filled[ny * w + nx]) {
            const j = (ny * w + nx) * 4;
            r += px[j]!;
            g += px[j + 1]!;
            b += px[j + 2]!;
            k++;
          }
        }
      }
      const o = q * 4;
      px[o] = Math.round(r / k);
      px[o + 1] = Math.round(g / k);
      px[o + 2] = Math.round(b / k);
      filled[q] = 1;
      queue[tail++] = q;
    }
  }
}

/** Pone el alfa a 255. Devuelve true si la imagen tenía transparencia. */
export function discardAlpha(px: Uint8Array): boolean {
  let had = false;
  for (let i = 3; i < px.length; i += 4) {
    if (px[i] !== 255) {
      had = true;
      px[i] = 255;
    }
  }
  return had;
}

/** Lee las medidas y genera una miniatura (data URL) de lado máximo `size`. */
export async function probeImage(file: Blob, size = 112): Promise<{ w: number; h: number; thumb: string }> {
  const bmp = await createImageBitmap(file);
  try {
    const c = document.createElement('canvas');
    const s = size / Math.max(bmp.width, bmp.height);
    c.width = Math.max(1, Math.round(bmp.width * s));
    c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
    return { w: bmp.width, h: bmp.height, thumb: c.toDataURL() };
  } finally {
    bmp.close();
  }
}

/** Medidas de una imagen sin decodificarla entera cuando es posible (KTX2: se leen de la cabecera). */
export async function readImageSize(file: Blob, isKtx2: boolean): Promise<{ w: number; h: number }> {
  if (isKtx2) {
    const v = new DataView(await file.slice(0, 28).arrayBuffer());
    return { w: v.getUint32(20, true), h: v.getUint32(24, true) };
  }
  // PNG y WebP llevan las medidas en la cabecera: no hace falta decodificar la imagen entera
  const fast = imageSizeFromHeader(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
  if (fast) return fast;
  const bmp = await createImageBitmap(file);
  const size = { w: bmp.width, h: bmp.height };
  bmp.close();
  return size;
}

/** Medidas de un PNG o WebP a partir de sus primeros 30 bytes; null si no se reconoce. */
export function imageSizeFromHeader(b: Uint8Array): { w: number; h: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
  let size: { w: number; h: number } | null = null;
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 'PNG') && ascii(12, 'IHDR')) {
    size = { w: v.getUint32(16), h: v.getUint32(20) };
  } else if (b.length >= 30 && ascii(0, 'RIFF') && ascii(8, 'WEBP')) {
    if (ascii(12, 'VP8 ')) size = { w: v.getUint16(26, true) & 0x3fff, h: v.getUint16(28, true) & 0x3fff };
    else if (ascii(12, 'VP8L') && b[20] === 0x2f) {
      const bits = v.getUint32(21, true);
      size = { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
    } else if (ascii(12, 'VP8X')) {
      const u24 = (at: number) => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16);
      size = { w: u24(24) + 1, h: u24(27) + 1 };
    }
  }
  return size && size.w > 0 && size.h > 0 ? size : null;
}
