export const dirname = (p: string): string => {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
};
export const basename = (p: string): string => p.slice(p.lastIndexOf('/') + 1);
export const stripExt = (n: string): string => n.replace(/\.[^.]+$/, '');
export const joinPath = (d: string, n: string): string => (d ? `${d}/${n}` : n);
