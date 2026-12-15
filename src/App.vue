<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useHousingStore } from './stores/housing'
import { useCloudStore } from './stores/cloud'
import { router } from './router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'

const AccountDialog = defineAsyncComponent(() => import('./components/AccountDialog.vue'))

const store = useHousingStore()
const cloud = useCloudStore()
const initialized = ref(false)
const startupMessage = ref('')
const shareError = ref('')
const accountDialogOpen = ref(false)
const theme = ref<'light' | 'dark'>(
  localStorage.getItem('komunalka-theme') === 'dark' ? 'dark' : 'light',
)

const applyTheme = (nextTheme: 'light' | 'dark') => {
  theme.value = nextTheme
  document.documentElement.classList.toggle('dark', nextTheme === 'dark')
  try {
    localStorage.setItem('komunalka-theme', nextTheme)
  } catch {
    // Ignore storage errors
  }
}

onMounted(async () => {
  await router.isReady()
  await store.init()
  const routeToken = router.currentRoute.value.params.token
  if (typeof routeToken === 'string') {
    try {
      await cloud.openSharedView(routeToken, store)
    } catch (error) {
      shareError.value = error instanceof Error ? error.message : 'Не вдалося відкрити спільний доступ.'
    }
  } else {
    store.setReadOnly(false)
    try {
      await cloud.initialize(store)
    } catch (error) {
      startupMessage.value = error instanceof Error
        ? `Хмарна синхронізація недоступна: ${error.message}`
        : 'Хмарна синхронізація недоступна. Дані залишилися локально.'
    }
  }
  const savedTheme = localStorage.getItem('komunalka-theme')
  const initialTheme = savedTheme === 'dark' || savedTheme === 'light'
    ? savedTheme
    : store.data.settings.theme
  applyTheme(initialTheme)
  initialized.value = true
})

watch(
  () => router.currentRoute.value.path,
  (path) => {
    if (
      cloud.mode === 'read-only' &&
      cloud.activeToken &&
      !path.startsWith(`/shared/${cloud.activeToken}/`)
    ) {
      void router.replace({ name: 'shared-dashboard', params: { token: cloud.activeToken } })
    }
  },
)

const toggleTheme = () => {
  const nextTheme = theme.value === 'dark' ? 'light' : 'dark'
  applyTheme(nextTheme)
  if (!store.readOnly) {
    store.data.settings.theme = nextTheme
  }
}

const retrySync = () => {
  void cloud.syncNow().catch(() => {})
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark">₴</span><span>Комуналка</span></div>
      <nav v-if="initialized">
        <RouterLink :to="cloud.mode === 'read-only' ? { name: 'shared-dashboard', params: { token: cloud.activeToken } } : '/dashboard'"><i class="pi pi-home"></i><span>Огляд</span></RouterLink>
        <RouterLink :to="cloud.mode === 'read-only' ? { name: 'shared-history', params: { token: cloud.activeToken } } : '/history'"><i class="pi pi-history"></i><span>Історія</span></RouterLink>
        <RouterLink :to="cloud.mode === 'read-only' ? { name: 'shared-statistics', params: { token: cloud.activeToken } } : '/statistics'"><i class="pi pi-chart-bar"></i><span>Статистика</span></RouterLink>
        <RouterLink v-if="cloud.mode !== 'read-only'" to="/settings"><i class="pi pi-calendar"></i><span>Облік</span></RouterLink>
        <button
          v-if="cloud.configured && cloud.mode !== 'read-only'"
          class="account-menu-button"
          type="button"
          aria-label="Обліковий запис"
          title="Обліковий запис"
          @click="accountDialogOpen = true"
        >
          <i class="pi pi-user"></i>
          <span>Акаунт</span>
          <span
            v-if="cloud.mode === 'owner'"
            class="sync-dot"
            :class="`sync-dot--${cloud.syncStatus}`"
            :title="cloud.syncStatus === 'synced' ? 'Синхронізовано з хмарою' : cloud.syncStatus === 'syncing' ? 'Збереження у хмару…' : cloud.syncStatus === 'error' ? 'Помилка синхронізації' : 'Очікування'"
          ></span>
        </button>
      </nav>
      <button
        class="theme-button"
        type="button"
        aria-label="Перемкнути тему"
        title="Перемкнути тему"
        @click="toggleTheme"
      >
        <i :class="theme === 'dark' ? 'pi pi-sun' : 'pi pi-moon'"></i>
      </button>
    </aside>
    <main class="main-content">
      <Card v-if="!initialized" class="startup-card"><template #content>Завантажую дані…</template></Card>
      <Card v-else-if="shareError" class="startup-card share-error"><template #content>
        <h2>Посилання недоступне</h2><p>{{ shareError }}</p>
      </template></Card>
      <template v-else>
        <div v-if="startupMessage" class="startup-message">{{ startupMessage }}</div>
        <div v-if="cloud.mode === 'owner' && cloud.syncStatus === 'error'" class="readonly-banner sync-banner sync-banner--error">
          <div>
            Не вдалося зберегти дані у хмару: {{ cloud.errorMessage || 'перевірте інтернет-з’єднання.' }}
          </div>
          <Button label="Повторити" icon="pi pi-refresh" size="small" severity="danger" outlined @click="retrySync" />
        </div>
        <div v-if="cloud.mode === 'read-only'" class="readonly-banner">
          Спільний доступ — лише перегляд. Дані оновлюються автоматично.
          <span v-if="cloud.errorMessage">{{ cloud.errorMessage }}</span>
        </div>
        <RouterView />
      </template>
    </main>
    <Toast />
    <ConfirmDialog />
    <AccountDialog v-if="cloud.configured" v-model:visible="accountDialogOpen" />
  </div>
</template>
