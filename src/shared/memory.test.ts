import { describe, expect, it } from 'vitest';
import { MEM_LIMIT, memReport, texMem } from './memory';

const MB = 1024 * 1024;

describe('texMem', () => {
  it('PNG/WebP: 4 bytes por píxel; en KTX2, 1', () => {
    const t = texMem('a.png', 1024, 1024, false);
    expect(t.bytes).toBe(4 * MB);
    expect(t.asKtx2).toBe(MB);
    expect(t.convertible).toBe(true);
  });
  it('KTX2: 1 byte por píxel y nada que convertir', () => {
    const t = texMem('a.ktx2', 1024, 1024, true);
    expect(t.bytes).toBe(MB);
    expect(t.asKtx2).toBe(MB);
    expect(t.convertible).toBe(false);
  });
  it('medidas no múltiplo de 4: no se puede convertir', () => {
    const t = texMem('a.png', 1022, 1024, false);
    expect(t.convertible).toBe(false);
    expect(t.asKtx2).toBe(t.bytes);
  });
});

describe('memReport', () => {
  it('por debajo del límite: sin aviso', () => {
    const r = memReport([texMem('a.png', 1024, 1024, false)], 'spine');
    expect(r.level).toBe('ok');
    expect(r.status).toBeNull();
    expect(r.tips).toEqual([]);
  });
  it('lo pasa, pero en KTX2 baja: warn y sugiere el conversor', () => {
    const r = memReport([texMem('a.png', 2048, 2048, false), texMem('b.png', 2048, 2048, false)], 'spine');
    expect(r.bytes).toBe(32 * MB);
    expect(r.asKtx2).toBe(8 * MB);
    expect(r.level).toBe('warn');
    expect(r.status).toContain('bajaría');
    expect(r.tips[0]).toContain('Conversor Spine KTX2');
  });
  it('lo pasa aun en KTX2: bad y sugiere reducir', () => {
    const frames = Array.from({ length: 20 }, (_, i) => texMem(`f${i}.png`, 1024, 1024, false));
    const r = memReport(frames, 'sequence');
    expect(r.asKtx2).toBeGreaterThan(MEM_LIMIT);
    expect(r.level).toBe('bad');
    expect(r.tips.some((t) => t.includes('menos fotogramas'))).toBe(true);
  });
  it('avisa de las imágenes que no se pueden convertir', () => {
    const r = memReport([texMem('a.png', 2050, 2050, false), texMem('b.png', 2048, 2048, false)], 'image');
    expect(r.tips.some((t) => t.includes('a.png (2050×2050)'))).toBe(true);
  });
  it('ya en KTX2 y aun así pesado: sin sugerir convertir', () => {
    const r = memReport([texMem('a.ktx2', 4096, 4096, true), texMem('b.ktx2', 2048, 2048, true)], 'spine');
    expect(r.level).toBe('bad');
    expect(r.status).not.toContain('KTX2');
    expect(r.tips.some((t) => t.includes('Conversor'))).toBe(false);
  });
});
