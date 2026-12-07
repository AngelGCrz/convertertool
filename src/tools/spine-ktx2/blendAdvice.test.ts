import { describe, expect, it } from 'vitest';
import type { RegionUse, SkeletonInfo } from '@/shared/spine/blend';
import { blendAdvice, fadedNote } from './blendAdvice';

const info = (blends: Partial<SkeletonInfo['blends']>, regions: RegionUse[] = [], faded: string[] = []): SkeletonInfo => ({
  blends: { normal: [], additive: [], multiply: [], screen: [], ...blends },
  layers: [],
  regions,
  faded,
});
const region = (name: string, blends: RegionUse['blends']): RegionUse => ({ page: 'p.png', name, u: 0, v: 0, u2: 1, v2: 1, blends });

describe('blendAdvice', () => {
  it('Optimizar para Pixi: nada que avisar si cada imagen tiene un solo tipo de mezcla', () => {
    expect(blendAdvice(info({ normal: ['a'], multiply: ['s'] }, [region('a', ['normal']), region('s', ['multiply'])]), 'bleed', true)).toBeNull();
  });
  it('Optimizar para Pixi: avisa de una imagen compartida por Normal y Screen (burst_explosion)', () => {
    expect(blendAdvice(info({ normal: ['a'], screen: ['b'] }, [region('explosion_0001', ['normal', 'screen'])]), 'bleed', true)?.text).toContain('«explosion_0001»');
  });
  it('Premultiply avisa de cortes en Normal y Additive', () => {
    expect(blendAdvice(info({ normal: ['a'] }), 'premultiply', true)?.short).toContain('cortes');
  });
  it('sin Optimizar para Pixi avisa solo si hay Multiply o Screen', () => {
    expect(blendAdvice(info({ additive: ['a'] }), 'bleed', false)).toBeNull();
    expect(blendAdvice(info({ multiply: ['s'] }), 'keep', false)?.text).toContain('recuadro');
  });
  it('nota de slots semitransparentes', () => {
    expect(fadedNote(info({}))).toBe('');
    expect(fadedNote(info({}, [], ['hand_1']))).toContain('«hand_1»');
  });
});
