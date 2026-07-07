import { createRouter, createWebHashHistory } from 'vue-router';

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('../components/StoreList.vue')
    },
    {
      path: '/auth/:storeId',
      name: 'auth',
      component: () => import('../components/AuthPage.vue')
    }
  ]
});

export default router;
