// Registro de herramientas. Para añadir una nueva: crea su carpeta en src/tools/ y añádela aquí.
// El menú, la página de inicio y las rutas se generan a partir de esta lista.
import type { Component } from 'vue';

export interface ToolDef {
  /** Se usa en la URL: #/herramientas/<id> */
  id: string;
  name: string;
  /** Una frase para el menú y la página de inicio */
  description: string;
  category: string;
  component: () => Promise<Component>;
}

export const tools: ToolDef[] = [
  {
    id: 'spine-ktx2',
    name: 'Conversor Spine KTX2',
    description: 'Pasa las imágenes .webp/.png de una animación de Spine a KTX2 y actualiza el .atlas.',
    category: 'Texturas',
    component: () => import('./spine-ktx2/SpineKtx2Tool.vue'),
  },
  {
    id: 'visor',
    name: 'Visualizador',
    description: 'Reproduce animaciones de Spine, secuencias de fotogramas e imágenes en PNG, WebP o KTX2, tal como se ven en el juego.',
    category: 'Animación',
    component: () => import('./viewer/ViewerTool.vue'),
  },
];
