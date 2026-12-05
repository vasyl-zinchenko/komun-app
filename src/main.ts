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
    locale: {
      firstDayOfWeek: 1,
      dayNames: ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', 'п’ятниця', 'субота'],
      dayNamesShort: ['нед', 'пон', 'вів', 'сер', 'чет', 'пт', 'суб'],
      dayNamesMin: ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
      monthNames: ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'],
      monthNamesShort: ['січ', 'лют', 'бер', 'квіт', 'трав', 'черв', 'лип', 'серп', 'вер', 'жовт', 'лист', 'груд'],
      fileSizeTypes: ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ', 'ПБ', 'ЕБ', 'ЗБ', 'ЙБ'],
      today: 'Сьогодні',
      clear: 'Очистити',
      chooseDate: 'Обрати дату',
      chooseMonth: 'Обрати місяць',
      chooseYear: 'Обрати рік',
      prevMonth: 'Попередній місяць',
      nextMonth: 'Наступний місяць',
      weekHeader: 'Тиж',
    },
    theme: {
      preset: Aura,
      options: { darkModeSelector: '.dark' },
    },
  })
  .use(ConfirmationService)
  .use(ToastService)
  .mount('#app')
