import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import Aura from '@primevue/themes/aura'
import ConfirmationService from 'primevue/confirmationservice'
import ToastService from 'primevue/toastservice'
import 'primeicons/primeicons.css'
import './style.css'
import App from './App.vue'
import { router } from './router'

createApp(App)
  .use(createPinia())
  .use(router)
  .use(PrimeVue, {
    license: import.meta.env.VITE_PRIMEUI_LICENSE_KEY,
    theme: {
      preset: Aura,
      options: { darkModeSelector: '.dark' },
    },
  })
  .use(ConfirmationService)
  .use(ToastService)
  .mount('#app')
