// Tema claro u oscuro. Por defecto oscuro (como TexturePacker y Spine: ayuda a juzgar brillos y transparencias);
// la elección se guarda en el navegador.
import { ref, watch } from 'vue';

export type Theme = 'dark' | 'light';
const KEY = 'dpi-theme';

function initial(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export const theme = ref<Theme>(initial());

watch(
  theme,
  (t) => {
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* sin almacenamiento (p. ej. file:// en algunos navegadores): solo dura la sesión */
    }
  },
  { immediate: true },
);

export function toggleTheme(): void {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
}
