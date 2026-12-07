import { describe, expect, it } from 'vitest';
import { imageSizeFromHeader } from './image';

const bytes = (n: number, set: (b: Uint8Array, v: DataView) => void) => {
  const b = new Uint8Array(n);
  set(b, new DataView(b.buffer));
  return b;
};
const put = (b: Uint8Array, at: number, s: string) => [...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));

describe('imageSizeFromHeader', () => {
  it('PNG', () => {
    const b = bytes(32, (b, v) => {
      b[0] = 0x89; put(b, 1, 'PNG'); put(b, 12, 'IHDR'); v.setUint32(16, 965); v.setUint32(20, 1008);
    });
    expect(imageSizeFromHeader(b)).toEqual({ w: 965, h: 1008 });
  });
  it('WebP con pérdida (VP8)', () => {
    const b = bytes(32, (b, v) => {
      put(b, 0, 'RIFF'); put(b, 8, 'WEBP'); put(b, 12, 'VP8 '); v.setUint16(26, 512, true); v.setUint16(28, 256, true);
    });
    expect(imageSizeFromHeader(b)).toEqual({ w: 512, h: 256 });
  });
  it('WebP sin pérdida (VP8L)', () => {
    const b = bytes(32, (b, v) => {
      put(b, 0, 'RIFF'); put(b, 8, 'WEBP'); put(b, 12, 'VP8L'); b[20] = 0x2f; v.setUint32(21, (2047) | (1023 << 14), true);
    });
    expect(imageSizeFromHeader(b)).toEqual({ w: 2048, h: 1024 });
  });
  it('WebP extendido (VP8X)', () => {
    const b = bytes(32, (b) => {
      put(b, 0, 'RIFF'); put(b, 8, 'WEBP'); put(b, 12, 'VP8X'); b[24] = 0xff; b[25] = 0x0f; b[27] = 0xff; b[28] = 0x07;
    });
    expect(imageSizeFromHeader(b)).toEqual({ w: 4096, h: 2048 });
  });
  it('otro formato: null', () => {
    expect(imageSizeFromHeader(new Uint8Array(32))).toBeNull();
  });
});
