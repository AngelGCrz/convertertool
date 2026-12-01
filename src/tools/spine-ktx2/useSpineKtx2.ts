// Estado y acciones de la herramienta Spine → KTX2: cargar, revisar, convertir y descargar.
import { computed, reactive, ref, watch } from 'vue';
import { saveBlob } from '@/shared/download';
import { readBytes, rootFolderName, withoutSystemFiles, type FileEntry } from '@/shared/files';
import { errorMessage } from '@/shared/format';
import { decodeRGBA, probeImage } from '@/shared/image';
import { joinPath } from '@/shared/paths';
import { makeZip, type ZipFile } from '@/shared/zip';
import { isAtlasPath, parseAtlas } from '@/shared/spine/atlas';
import { getEncoderPool, type EncodeJob } from './encoder/pool';
import { outputAtlas, preparePixels } from './prepare';
import { emptySettings, isComplete, missingSettings, encodeParams, type CompleteSettings, type TextureSettings } from './settings';
import { applyMaxSize, summarize } from './stats';
import type { AtlasPage, SpineAnim } from './types';

export function useSpineKtx2() {
  const anims = ref<SpineAnim[]>([]);
  const rootName = ref('spine');
  /** Opciones de Texture: empiezan sin elegir */
  const settings = ref<TextureSettings>(emptySettings());
  const missing = computed(() => missingSettings(settings.value));
  /** Opciones con las que se convirtió lo que ya está convertido */
  let usedSettings: CompleteSettings | null = null;
  const loaded = ref(false);
  const busy = ref(false);
  const error = ref('');
  const progress = reactive({ visible: false, text: '', done: 0, total: 0 });
  const result = ref<{ title: string; text: string } | null>(null);
  const downloadNote = ref('');

  let zip: Promise<{ blob: Blob; name: string }> | null = null;

  const summary = computed(() => summarize(anims.value));

  // Si cambian las opciones, lo convertido deja de valer: vuelve a "Lista" para convertirlo de nuevo
  watch(
    settings,
    (s) => {
      let changed = false;
      for (const anim of anims.value) {
        for (const p of anim.pages) {
          if (p.status !== 'converted') continue;
          p.status = 'ready';
          p.out = null;
          p.note = '';
          changed = true;
        }
      }
      if (changed) {
        zip = null;
        result.value = null;
        downloadNote.value = '';
        usedSettings = null;
      }
      applyMaxSize(anims.value, s.maxWidth, s.maxHeight);
    },
  );

  async function load(rawEntries: FileEntry[]) {
    if (busy.value) return;
    error.value = '';
    const entries = withoutSystemFiles(rawEntries);
    const atlases = entries.filter((e) => isAtlasPath(e.path)).sort((a, b) => a.path.localeCompare(b.path));
    if (!atlases.length) {
      error.value =
        'No encontré ningún archivo .atlas. Elige la carpeta que exporta Spine: la que tiene el .atlas, el .json y las imágenes.';
      return;
    }

    const parsed: SpineAnim[] = [];
    for (const a of atlases) parsed.push(parseAtlas(a, await a.file.text(), entries));

    // Medidas y miniaturas
    for (const anim of parsed) {
      for (const p of anim.pages) {
        if (!p.file || p.ext === 'ktx2') continue;
        try {
          Object.assign(p, await probeImage(p.file));
        } catch {
          p.status = 'bad';
          p.note = 'No se pudo leer la imagen';
        }
      }
    }

    applyMaxSize(parsed, settings.value.maxWidth, settings.value.maxHeight);
    anims.value = parsed;
    rootName.value = rootFolderName(entries, 'spine');
    zip = null;
    result.value = null;
    downloadNote.value = '';
    progress.visible = false;
    loaded.value = true;
  }

  async function convertPage(
    anim: SpineAnim,
    p: AtlasPage,
    opts: CompleteSettings,
    encode: (job: EncodeJob) => Promise<Uint8Array<ArrayBuffer>>,
  ): Promise<{ out: Uint8Array<ArrayBuffer>; note: string }> {
    if (!p.file || !p.target) throw new Error('Página sin imagen o sin tamaño final');
    const { w, h, px, note } = preparePixels(await decodeRGBA(p.file), anim.pma, p.target, opts.alpha);
    const copy = px.byteOffset === 0 && px.byteLength === px.buffer.byteLength ? px : px.slice();
    const out = await encode({ rgba: copy.buffer as ArrayBuffer, width: w, height: h, params: encodeParams(opts.pixelFormat, opts.quality) });
    return { out, note };
  }

  /** Convierte las páginas pendientes de todas las animaciones, o solo de `only`. */
  async function convert(only?: SpineAnim) {
    if (busy.value) return;
    const current = settings.value;
    if (!isComplete(current)) {
      error.value = `Antes de convertir elige: ${missing.value.join(', ')}.`;
      return;
    }
    const opts: CompleteSettings = { ...current };
    usedSettings = opts;
    busy.value = true;
    error.value = '';
    result.value = null;
    zip = null;
    downloadNote.value = '';

    const jobs: { anim: SpineAnim; p: AtlasPage }[] = [];
    for (const anim of only ? [only] : anims.value) for (const p of anim.pages) if (p.status === 'ready') jobs.push({ anim, p });
    Object.assign(progress, { visible: true, text: 'Cargando el codificador…', done: 0, total: jobs.length });

    try {
      let encoders;
      try {
        encoders = await getEncoderPool();
      } catch (err) {
        throw new Error(`No se pudo cargar el codificador KTX2 (${errorMessage(err)}). Prueba con Chrome o Edge actualizados.`);
      }

      let next = 0;
      await Promise.all(
        encoders.map(async (encoder) => {
          while (next < jobs.length) {
            const { anim, p } = jobs[next++]!;
            p.status = 'working';
            progress.text = `Convirtiendo ${p.name}`;
            try {
              const { out, note } = await convertPage(anim, p, opts, (job) => encoder.encode(job));
              p.out = out;
              p.status = 'converted';
              p.note = note;
            } catch (err) {
              p.status = 'bad';
              p.note = `Error: ${errorMessage(err)}`;
            }
            progress.done++;
          }
        }),
      );

      progress.visible = false;
      // El ZIP se prepara cuando ya no queda nada pendiente (convertido todo de una vez o animación a animación)
      if (summary.value.toConvert === 0) finish();
    } catch (err) {
      progress.visible = false;
      error.value = errorMessage(err);
      for (const anim of anims.value) for (const p of anim.pages) if (p.status === 'working') p.status = 'ready';
    } finally {
      busy.value = false;
    }
  }

  function finish() {
    zip = buildZip();
    const pages = anims.value.flatMap((a) => a.pages);
    const converted = pages.filter((p) => p.status === 'converted').length;
    const failed = pages.filter((p) => p.status === 'bad' && p.note.startsWith('Error')).length;
    const n = anims.value.length;
    result.value = failed
      ? {
          title: `${converted} de ${converted + failed} imágenes convertidas`,
          text: 'Algunas imágenes dieron error y no van en el ZIP. Revisa la lista de abajo. El resto ya está listo para enviar.',
        }
      : {
          title: 'Conversión terminada',
          text: `Descarga el ZIP y envíaselo al equipo de desarrollo. Contiene ${n === 1 ? 'la animación' : `las ${n} animaciones`} con los .atlas actualizados.`,
        };
  }

  async function buildZip() {
    const files: ZipFile[] = [];
    // Varias animaciones en la misma carpeta comparten los .json/.skel de esa carpeta: cada archivo va una vez
    const written = new Set<string>();
    const push = (f: ZipFile) => {
      const key = f.path.toLowerCase();
      if (written.has(key)) return;
      written.add(key);
      files.push(f);
    };
    const enc = new TextEncoder();
    const alpha = usedSettings?.alpha;
    for (const anim of anims.value) {
      const atlas = alpha ? outputAtlas(anim, alpha, true) : anim.text;
      push({ path: anim.atlasPath, data: enc.encode(atlas) });
      for (const p of anim.pages) {
        if (p.status === 'converted' && p.out) push({ path: joinPath(anim.dir, `${p.base}.ktx2`), data: p.out });
        else if (p.file) push({ path: joinPath(anim.dir, p.name), data: await readBytes(p.file) });
      }
      for (const e of anim.extras) push({ path: e.path, data: await readBytes(e.file) });
    }
    return { blob: makeZip(files), name: `${rootName.value}_ktx2.zip` };
  }

  async function download() {
    if (!zip) return;
    downloadNote.value = '';
    try {
      const { blob, name } = await zip;
      downloadNote.value = await saveBlob(blob, name);
    } catch (err) {
      downloadNote.value = `No se pudo preparar el ZIP: ${errorMessage(err)}`;
    }
  }

  function reset() {
    if (busy.value) return;
    anims.value = [];
    zip = null;
    result.value = null;
    error.value = '';
    downloadNote.value = '';
    progress.visible = false;
    loaded.value = false;
  }

  /** Transparency handling con que se convirtió (para que el visor use el mismo .atlas) */
  const convertedAlpha = () => usedSettings?.alpha ?? null;

  return { anims, settings, missing, convertedAlpha, loaded, busy, error, progress, result, downloadNote, summary, load, convert, convertAll: () => convert(), download, reset };
}
