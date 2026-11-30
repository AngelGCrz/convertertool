import { describe, expect, it } from 'vitest';
import { readSkeletonVersion, toSupportedVersion } from './version';

describe('readSkeletonVersion', () => {
  it('lee la versión de un .json', () => {
    const data = new TextEncoder().encode('{"skeleton":{"hash":"x","spine":"4.2.43"},"bones":[]}');
    expect(readSkeletonVersion(data, true)).toBe('4.2.43');
  });
  it('lee la versión de un .skel', () => {
    const version = '4.3.39';
    const data = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, version.length + 1, ...[...version].map((c) => c.charCodeAt(0)), 0]);
    expect(readSkeletonVersion(data, false)).toBe('4.3.39');
  });
  it('devuelve null si no se puede leer', () => {
    expect(readSkeletonVersion(new TextEncoder().encode('no json'), true)).toBeNull();
    expect(readSkeletonVersion(new Uint8Array([0, 0]), false)).toBeNull();
  });
});

describe('toSupportedVersion', () => {
  it('acepta 4.2 y 4.3', () => {
    expect(toSupportedVersion('4.2.43')).toBe('4.2');
    expect(toSupportedVersion('4.3.1-beta')).toBe('4.3');
  });
  it('rechaza el resto', () => {
    expect(toSupportedVersion('4.1.20')).toBeNull();
    expect(toSupportedVersion(null)).toBeNull();
  });
});
