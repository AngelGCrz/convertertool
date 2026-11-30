import { createRouter, createWebHashHistory } from 'vue-router';
import { tools } from './tools';
import HomeView from './views/HomeView.vue';

// Historial con "#" para que funcione al abrir el HTML con doble clic (file://) y en cualquier hosting estático.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: 'Inicio' } },
    ...tools.map((t) => ({
      path: `/herramientas/${t.id}`,
      name: t.id,
      component: t.component,
      meta: { title: t.name },
    })),
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  document.title = title && to.name !== 'home' ? `${title} · Herramientas DPI` : 'Herramientas DPI';
});
