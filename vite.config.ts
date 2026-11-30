/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Alias } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Dos builds:
//   npm run build         → dist/          Para el servidor web: archivos separados que se cargan cuando hacen falta.
//   npm run build:single  → dist-single/   Un solo HTML con todo dentro, para abrirlo con doble clic o usarlo sin internet.
export default defineConfig(({ mode }) => {
  const single = mode === 'single';

  const aliases: Alias[] = [{ find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) }];
  // En el archivo único los workers tienen que ir dentro del HTML
  if (single) aliases.push({ find: /^(.+\.worker)\?worker$/, replacement: '$1?worker&inline' });

  return {
    // Rutas relativas: funciona en la raíz del servidor o en una subcarpeta
    base: './',
    plugins: [vue(), ...(single ? [viteSingleFile({ outputFileName: 'Herramientas-DPI.html' })] : [])],
    resolve: { alias: aliases },
    // El visor (pixi + Spine) pesa ~750 kB, pero solo se descarga al abrirlo
    build: { outDir: single ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1000 },
    // Workers clásicos: los de tipo módulo no arrancan al abrir el HTML con doble clic (file://)
    worker: { format: 'iife' },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
