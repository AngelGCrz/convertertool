// Aviso por animación según sus modos de mezcla y el Transparency handling: qué se verá mal en el juego (pixi.js
// sin arreglos, ver settings.ts) y qué hacer. `short` va en la lista; `text`, en el detalle.
import { BLEND_LABEL, type BlendName, type SkeletonInfo } from '@/shared/spine/blend';
import { isMixedRegion } from './prepare';
import type { AlphaMode } from './settings';

export interface BlendAdvice {
  short: string;
  text: string;
}

/** «a», «b», «c» y 5 más */
export function nameList(names: string[], max = 3): string {
  const shown = names.slice(0, max).map((n) => `«${n}»`).join(', ');
  return names.length > max ? `${shown} y ${names.length - max} más` : shown;
}

const used = (info: SkeletonInfo, blends: BlendName[]) => blends.filter((b) => info.blends[b].length).map((b) => BLEND_LABEL[b]);

export function blendAdvice(info: SkeletonInfo | null | undefined, alpha: AlphaMode | null, forGame: boolean): BlendAdvice | null {
  if (!info || !alpha || alpha === 'discard') return null;
  if (alpha === 'premultiply') {
    const list = used(info, ['normal', 'additive']);
    if (!list.length) return null;
    return {
      short: 'Premultiply: cortes en el juego',
      text: `Con Premultiply alpha, en el juego los bordes suaves de los slots ${list.join(' y ')} se ven con cortes oscuros (pixi.js no lee el "pma" de los KTX2). Usa Reduce border artifacts con «Optimizar para Pixi».`,
    };
  }
  if (forGame) {
    const mixedNames = info.regions.filter(isMixedRegion).map((r) => r.name);
    if (!mixedNames.length) return null;
    return {
      short: 'Imagen en Normal y Multiply/Screen a la vez',
      text: `${nameList(mixedNames)}: ${mixedNames.length === 1 ? 'la usan' : 'las usan'} a la vez slots Multiply/Screen y Normal/Additive. En el juego no puede quedar bien en los dos (se prepara para Multiply/Screen). Pide al ilustrador una copia de la imagen para cada slot.`,
    };
  }
  const list = used(info, ['multiply', 'screen']);
  if (!list.length) return null;
  return {
    short: `Usa ${list.join(' y ')}: marca «Optimizar para Pixi»`,
    text: `Usa ${list.join(' y ')}: sin «Optimizar para Pixi», en el juego ${info.blends.multiply.length ? 'los slots Multiply muestran el recuadro de su imagen' : ''}${info.blends.multiply.length && info.blends.screen.length ? ' y ' : ''}${info.blends.screen.length ? 'los Screen oscurecen lo que hay debajo' : ''}.`,
  };
}

/** Nota informativa: slots que en el juego (KTX2) se ven más tenues mientras son semitransparentes */
export function fadedNote(info: SkeletonInfo | null | undefined): string {
  if (!info?.faded.length) return '';
  const names = nameList(info.faded);
  return `${names}: en el juego, con KTX2, se ${info.faded.length === 1 ? 've' : 'ven'} más tenue${info.faded.length === 1 ? '' : 's'} mientras ${info.faded.length === 1 ? 'es' : 'son'} semitransparente${info.faded.length === 1 ? '' : 's'} (pixi.js aplica dos veces su transparencia). Ningún ajuste lo evita; revísalo en Comparar.`;
}
