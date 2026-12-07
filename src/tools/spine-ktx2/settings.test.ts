import { describe, expect, it } from 'vitest';
import { emptySettings, etc1sParams, isComplete, missingSettings, uastcParams } from './settings';

describe('opciones de Texture', () => {
  it('empiezan sin elegir y no permiten convertir', () => {
    const s = emptySettings();
    expect(isComplete(s)).toBe(false);
    expect(missingSettings(s)).toEqual(['Max size (ancho)', 'Max size (alto)', 'Texture format', 'Pixel format', 'Basis quality', 'Transparency handling']);
  });
  it('quality 0 cuenta como elegida', () => {
    expect(isComplete({ maxWidth: 2048, maxHeight: 2048, textureFormat: 'ktx2', pixelFormat: 'basisu-uastc', quality: 0, alpha: 'premultiply', forGame: true })).toBe(true);
  });
});

describe('uastcParams', () => {
  it('100 = sin RDO', () => expect(uastcParams(100)).toEqual({ rdo: false, lambda: 0, packLevel: 3 }));
  it('la lambda crece al bajar la calidad (0,25 → 10)', () => {
    expect(uastcParams(99).lambda).toBe(0.25);
    expect(uastcParams(0).lambda).toBe(10);
    expect(uastcParams(50).lambda).toBeGreaterThan(uastcParams(80).lambda);
  });
});

describe('etc1sParams', () => {
  it('reparte 0–100 en la calidad 1–255 de ETC1S', () => {
    expect(etc1sParams(0).qualityLevel).toBe(1);
    expect(etc1sParams(100).qualityLevel).toBe(255);
    expect(etc1sParams(50).qualityLevel).toBe(128);
  });
});
