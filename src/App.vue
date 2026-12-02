<script setup lang="ts">
import { onMounted } from 'vue'
import { useHousingStore } from './stores/housing'
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'

const store = useHousingStore()

onMounted(async () => {
  await store.init()
  document.documentElement.classList.toggle('dark', store.data.settings.theme === 'dark')
})

const toggleTheme = () => {
  store.data.settings.theme =
    store.data.settings.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.classList.toggle('dark', store.data.settings.theme === 'dark')
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark">₴</span><span>Комуналка</span></div>
      <nav>
        <RouterLink to="/dashboard"><i class="pi pi-home"></i><span>Огляд</span></RouterLink>
        <RouterLink to="/utilities"><i class="pi pi-bolt"></i><span>Комунальні</span></RouterLink>
        <RouterLink to="/payments"><i class="pi pi-wallet"></i><span>Платежі</span></RouterLink>
        <RouterLink to="/history"><i class="pi pi-history"></i><span>Історія</span></RouterLink>
        <RouterLink to="/statistics"><i class="pi pi-chart-bar"></i><span>Статистика</span></RouterLink>
        <RouterLink to="/settings"><i class="pi pi-cog"></i><span>Налаштування</span></RouterLink>
      </nav>
      <button class="theme-button" type="button" @click="toggleTheme">
        <i :class="store.data.settings.theme === 'dark' ? 'pi pi-sun' : 'pi pi-moon'"></i>
      </button>
    </aside>
    <main class="main-content">
      <RouterView />
    </main>
    <Toast />
    <ConfirmDialog />
  </div>
</template>
