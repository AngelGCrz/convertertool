// Visor dentro de la extensión de VS Code. Se compila con `npm run build:vscode` a vscode/media/viewer.html.
import { createApp } from 'vue';
import '@/styles/base.css';
import VsCodeApp from './VsCodeApp.vue';

// Tema claro u oscuro según el de VS Code (pone vscode-light / vscode-dark / vscode-high-contrast… en <body>)
function syncTheme() {
  const c = document.body.classList;
  const light = c.contains('vscode-light') || c.contains('vscode-high-contrast-light');
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
}
syncTheme();
// VS Code pone un margen a los lados del webview; el visor ocupa todo el panel
document.body.style.padding = '0';
new MutationObserver(syncTheme).observe(document.body, { attributes: true, attributeFilter: ['class'] });

createApp(VsCodeApp).mount('#app');
