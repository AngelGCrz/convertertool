import { describe, expect, it } from 'vitest';
import { blendSummary, layersNote, screenLayers, type AttachmentSize, type SkeletonInfo } from './blend';

const info = (over: Partial<SkeletonInfo['blends']> = {}, layers: string[] = []): SkeletonInfo => ({
  blends: { normal: [], additive: [], multiply: [], screen: [], ...over },
  layers,
  regions: [],
  faded: [],
});

const att = (slot: string, blend: AttachmentSize['blend'], regionW: number, regionH: number, drawnW: number, drawnH: number): AttachmentSize => ({
  slot, blend, regionW, regionH, drawnW, drawnH,
});

describe('screenLayers', () => {
  // Medidas reales de G456 35x (Spine 4.3)
  const x35 = [
    att('negro', 'normal', 71, 109, 2686, 2700),
    att('blanco', 'normal', 99, 144, 2738, 2696),
    att('part_purple_1', 'additive', 105, 105, 1845, 1268),
    att('dragon_1', 'additive', 298, 298, 1931, 1852),
  ];
  it('detecta los rectángulos de color estirados a pantalla completa (negro y blanco de 35x)', () => {
    expect(screenLayers(x35)).toEqual(['negro', 'blanco']);
  });
  it('no cuenta las partículas additive aunque estén estiradas', () => {
    expect(screenLayers(x35)).not.toContain('part_purple_1');
  });
  it('no cuenta un relleno estirado más pequeño que el resto', () => {
    expect(screenLayers([att('sombra', 'normal', 50, 50, 1200, 1200), att('arte', 'normal', 1024, 1024, 2048, 2048)])).toEqual([]);
  });
  it('no confunde arte grande dibujado a su tamaño', () => {
    expect(screenLayers([att('fondo', 'normal', 1024, 1024, 2926, 2926)])).toEqual([]);
  });
  it('no confunde una imagen pequeña estirada pero pequeña en pantalla', () => {
    expect(screenLayers([att('punto', 'normal', 4, 4, 200, 200)])).toEqual([]);
  });
});

describe('resumen', () => {
  it('lista solo los modos usados', () => {
    expect(blendSummary(info({ normal: ['a', 'b'], additive: ['c'] }))).toBe('Normal (2) · Additive (1)');
  });
  it('explica las capas de pantalla', () => {
    expect(layersNote(info())).toBe('');
    expect(layersNote(info({}, ['negro']))).toContain('«negro»: capa que cubre');
  });
});
