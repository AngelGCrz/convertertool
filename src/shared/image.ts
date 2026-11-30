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
  const bmp = await createImageBitmap(file);
  const size = { w: bmp.width, h: bmp.height };
  bmp.close();
  return size;
}
