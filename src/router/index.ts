import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/dashboard', component: () => import('../pages/DashboardPage.vue') },
    { path: '/utilities', component: () => import('../pages/UtilitiesPage.vue') },
    { path: '/payments', component: () => import('../pages/PaymentsPage.vue') },
    { path: '/history', component: () => import('../pages/HistoryPage.vue') },
    { path: '/statistics', component: () => import('../pages/StatisticsPage.vue') },
    { path: '/settings', component: () => import('../pages/SettingsPage.vue') },
  ],
})
