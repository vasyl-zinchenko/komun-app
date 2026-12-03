import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/dashboard', component: () => import('../pages/DashboardPage.vue') },
    { path: '/utilities', redirect: '/settings' },
    { path: '/payments', redirect: '/settings' },
    { path: '/history', component: () => import('../pages/HistoryPage.vue') },
    { path: '/statistics', component: () => import('../pages/StatisticsPage.vue') },
    { path: '/settings', component: () => import('../pages/SettingsPage.vue') },
    { path: '/shared/:token', redirect: (to) => ({ name: 'shared-dashboard', params: to.params }) },
    {
      path: '/shared/:token/dashboard',
      name: 'shared-dashboard',
      component: () => import('../pages/DashboardPage.vue'),
      meta: { sharedView: true },
    },
    {
      path: '/shared/:token/history',
      name: 'shared-history',
      component: () => import('../pages/HistoryPage.vue'),
      meta: { sharedView: true },
    },
    {
      path: '/shared/:token/statistics',
      name: 'shared-statistics',
      component: () => import('../pages/StatisticsPage.vue'),
      meta: { sharedView: true },
    },
  ],
})
