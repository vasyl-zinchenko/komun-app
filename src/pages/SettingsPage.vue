<script setup lang="ts">
import { computed, ref } from 'vue'
import Card from 'primevue/card'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { useHousingStore } from '../stores/housing'
import { useCloudStore } from '../stores/cloud'
import type { UtilityCategory } from '../types'
import { centsToInput, inputToCents, uah } from '../utils/money'
import { monthLabel, nextMonth, previousMonth } from '../utils/date'
import { exportJson, exportHistoryCsv, validateAppData } from '../services/backup'
import { monthActualPayments, monthRentShare, monthUtilities, monthUtilityShare } from '../services/calculations'
import UtilityEntries from '../components/UtilityEntries.vue'

const store = useHousingStore()
const cloud = useCloudStore()
const toast = useToast()
const confirm = useConfirm()
const categoryDialog = ref(false)
const categoryForm = ref<UtilityCategory>({
  id: '', name: '', type: 'fixed', color: '#64748b', defaultTariffCents: 0,
})
const monthOptions = computed(() =>
  store.monthsSorted.map((month) => ({ label: monthLabel(month.month), value: month.month })),
)
const selected = computed(() => store.selected)
const monthDialog = ref(false)
const newMonth = ref('')

const dark = computed({
  get: () => store.data.settings.theme === 'dark',
  set: (value: boolean) => {
    store.data.settings.theme = value ? 'dark' : 'light'
    document.documentElement.classList.toggle('dark', value)
  },
})

const openCategory = () => {
  categoryForm.value = { id: crypto.randomUUID(), name: '', type: 'fixed', color: '#64748b', defaultTariffCents: 0 }
  categoryDialog.value = true
}

const saveCategory = () => {
  if (!categoryForm.value.name.trim()) return
  store.addCategory({ ...categoryForm.value, name: categoryForm.value.name.trim() })
  categoryDialog.value = false
  toast.add({ severity: 'success', summary: 'Категорію додано', life: 2500 })
}

const setResidents = (value: number | null) => {
  if (value && value > 0) store.data.settings.residents = Math.round(value)
}
const setRent = (value: number | null) => {
  if (value !== null) store.data.settings.rentCents = inputToCents(value)
  if (value !== null && selected.value) store.setRent(selected.value.month, inputToCents(value))
}
const setMyRentShare = (value: number | null) => {
  if (value !== null && selected.value) store.setMyRentShare(selected.value.month, inputToCents(value))
}
const setMyUtilityShare = (value: number | null) => {
  if (value !== null && selected.value) store.setMyUtilityShare(selected.value.month, inputToCents(value))
}
const setReportedUtilityTotal = (value: number | null) => {
  if (selected.value) {
    selected.value.reportedUtilityTotalCents = value === null ? undefined : inputToCents(value)
  }
}
const openMonthDialog = () => {
  newMonth.value = selected.value ? previousMonth(selected.value.month) : ''
  monthDialog.value = true
}
const addMonth = () => {
  if (!newMonth.value) return
  store.setSelectedMonth(newMonth.value.slice(0, 7))
  monthDialog.value = false
}
const addNextMonth = () => {
  store.setSelectedMonth(nextMonth(store.selectedMonth))
}
const landlordDifference = computed(() => {
  if (!selected.value || selected.value.reportedUtilityTotalCents == null) return null
  return monthUtilities(selected.value) - selected.value.reportedUtilityTotalCents
})

const signIn = async () => {
  try {
    await cloud.signIn(accountEmail.value.trim(), accountPassword.value)
    toast.add({ severity: 'success', summary: 'Вхід виконано', detail: 'Дані синхронізуються з хмарою.', life: 3000 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося увійти', detail: cloud.errorMessage, life: 5000 })
  }
}

const signUp = async () => {
  try {
    const signedIn = await cloud.signUp(accountEmail.value.trim(), accountPassword.value)
    toast.add({
      severity: signedIn ? 'success' : 'info',
      summary: signedIn ? 'Обліковий запис створено' : 'Перевірте пошту',
      detail: signedIn ? 'Дані буде скопійовано до вашого хмарного сховища.' : 'Підтвердіть адресу електронної пошти, потім увійдіть.',
      life: 5000,
    })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося створити обліковий запис', detail: cloud.errorMessage, life: 5000 })
  }
}

const signOut = async () => {
  try {
    await cloud.signOut()
    toast.add({ severity: 'info', summary: 'Ви вийшли з облікового запису', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося вийти', detail: cloud.errorMessage, life: 5000 })
  }
}

const createShareLink = async () => {
  try {
    await cloud.createOrRotateShareLink()
    toast.add({ severity: 'success', summary: 'Посилання створено', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося створити посилання', detail: cloud.errorMessage, life: 5000 })
  }
}

const revokeShareLink = async () => {
  try {
    await cloud.revokeShareLink()
    toast.add({ severity: 'success', summary: 'Доступ відкликано', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося відкликати доступ', detail: cloud.errorMessage, life: 5000 })
  }
}

const copyShareLink = async () => {
  if (!cloud.shareUrl) return
  try {
    await navigator.clipboard.writeText(cloud.shareUrl)
    toast.add({ severity: 'success', summary: 'Посилання скопійовано', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося скопіювати посилання', detail: 'Скопіюйте адресу вручну з поля.', life: 4000 })
  }
}

const accountEmail = ref('')
const accountPassword = ref('')

const handleImport = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const parsed: unknown = JSON.parse(await file.text())
    if (!validateAppData(parsed)) throw new Error('Некоректна структура даних')
    confirm.require({
      message: 'Поточні дані буде повністю замінено імпортованими.',
      header: 'Повний імпорт',
      acceptLabel: 'Імпортувати',
      rejectLabel: 'Скасувати',
      accept: () => {
        store.replaceData(parsed)
        toast.add({ severity: 'success', summary: 'Дані імпортовано', life: 2500 })
      },
    })
  } catch {
    toast.add({ severity: 'error', summary: 'Помилка імпорту', detail: 'Файл не є валідною резервною копією', life: 4000 })
  } finally {
    input.value = ''
  }
}

const exportCsv = () => {
  const rows = store.monthsSorted.map((month) => ({
    month: monthLabel(month.month),
    house: uah(monthUtilities(month)),
    share: uah(monthUtilityShare(month, store.data.settings.residents)),
    paid: uah(monthActualPayments(month)),
    rent: uah(month.rentCents),
    personal: uah(monthUtilityShare(month, store.data.settings.residents) + monthRentShare(month, store.data.settings.residents)),
  }))
  exportHistoryCsv(store.data, rows)
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div><p class="eyebrow">ОБЛІК ЗА МІСЯЦЬ</p><h1>Платежі</h1></div>
      <div class="header-actions">
        <Button icon="pi pi-calendar-plus" rounded severity="secondary" aria-label="Додати попередній місяць" @click="openMonthDialog" />
        <Select :model-value="store.selectedMonth" :options="monthOptions" option-label="label" option-value="value" @update:model-value="store.setSelectedMonth" class="month-select" />
        <Button icon="pi pi-plus" rounded aria-label="Створити наступний місяць" @click="addNextMonth" />
      </div>
    </header>

    <section class="settings-grid">
      <Card class="wide-card"><template #title>Спільний доступ</template><template #content>
        <p v-if="!cloud.configured" class="section-hint">
          Хмарне сховище ще не налаштоване. Додайте URL і publishable/anon key Supabase у змінні Vercel та застосуйте SQL із <code>supabase/schema.sql</code>.
        </p>
        <template v-else-if="!cloud.session">
          <p class="section-hint">Увійдіть як власник. Під час першого входу локальні дані буде перенесено в хмару, якщо запису ще немає.</p>
          <div class="form-grid cloud-login-form">
            <label>Електронна пошта
              <InputText v-model="accountEmail" type="email" autocomplete="email" fluid />
            </label>
            <label>Пароль
              <InputText v-model="accountPassword" type="password" autocomplete="current-password" fluid />
            </label>
          </div>
          <div class="backup-actions cloud-actions">
            <Button label="Увійти" icon="pi pi-sign-in" :loading="cloud.busy" :disabled="!accountEmail || !accountPassword" @click="signIn" />
            <Button label="Створити обліковий запис" icon="pi pi-user-plus" severity="secondary" :loading="cloud.busy" :disabled="!accountEmail || accountPassword.length < 8" @click="signUp" />
          </div>
        </template>
        <template v-else>
          <div class="cloud-owner-row">
            <div>
              <strong>{{ cloud.session.user.email }}</strong>
              <p class="section-hint cloud-status">
                Синхронізація:
                {{ cloud.syncStatus === 'syncing' ? 'зберігаю…' : cloud.syncStatus === 'synced' ? 'дані в хмарі актуальні' : cloud.syncStatus === 'error' ? 'помилка' : 'очікування' }}
              </p>
              <p v-if="cloud.errorMessage" class="cloud-error">{{ cloud.errorMessage }}</p>
            </div>
            <Button label="Вийти" icon="pi pi-sign-out" severity="secondary" text @click="signOut" />
          </div>
          <div class="cloud-share">
            <div>
              <strong>Посилання лише для перегляду</strong>
              <p class="section-hint">Будь-хто з посиланням зможе переглядати дані, але змінювати їх можна лише після входу у ваш обліковий запис.</p>
            </div>
            <div class="backup-actions">
              <Button :label="cloud.shareUrl ? 'Оновити посилання' : 'Створити посилання'" icon="pi pi-link" :loading="cloud.busy" @click="createShareLink" />
              <Button v-if="cloud.shareUrl" label="Скопіювати" icon="pi pi-copy" severity="secondary" @click="copyShareLink" />
              <Button v-if="cloud.shareUrl" label="Відкликати" icon="pi pi-ban" severity="danger" outlined @click="revokeShareLink" />
            </div>
            <InputText v-if="cloud.shareUrl" :model-value="cloud.shareUrl" readonly fluid />
            <small v-if="cloud.shareUrl" class="section-hint">Оновлення посилання одразу відкликає попереднє.</small>
          </div>
        </template>
      </template></Card>

      <Card><template #title>Основні параметри</template><template #content>
        <div class="form-grid">
          <label>Кількість мешканців
            <InputNumber :model-value="store.data.settings.residents" @update:model-value="setResidents" :min="1" fluid />
          </label>
          <label>Початкова дата обліку
            <InputText v-model="store.data.settings.startDate" type="date" fluid />
          </label>
          <label>Темна тема
            <ToggleSwitch v-model="dark" />
          </label>
        </div>
      </template></Card>

      <Card v-if="selected"><template #title>Розподіл за місяць</template><template #content>
        <div class="form-grid">
          <label>Загальна оренда за місяць, ₴
            <InputNumber :model-value="centsToInput(selected.rentCents)" @update:model-value="setRent" mode="decimal" :min-fraction-digits="2" fluid />
          </label>
          <label>Моя частка оренди, ₴
            <InputNumber :model-value="centsToInput(monthRentShare(selected, store.data.settings.residents))" @update:model-value="setMyRentShare" mode="decimal" :min-fraction-digits="2" fluid />
          </label>
          <label>Загальна комуналка, ₴
            <strong class="setting-total">{{ uah(monthUtilities(selected)) }}</strong>
          </label>
          <label>Моя частка комуналки, ₴
            <InputNumber :model-value="centsToInput(monthUtilityShare(selected, store.data.settings.residents))" @update:model-value="setMyUtilityShare" mode="decimal" :min-fraction-digits="2" fluid />
          </label>
        </div>
      </template></Card>

      <Card v-if="selected" class="wide-card"><template #title><div class="card-title-row"><span>Показники та розрахунок комуналки</span><Button label="Додати категорію" icon="pi pi-plus" severity="secondary" @click="openCategory" /></div></template><template #content>
        <p class="section-hint">Внесіть попередній і поточний показники. Сума розрахується за тарифом цього місяця; її можна вручну скоригувати.</p>
        <UtilityEntries />
      </template></Card>

      <Card v-if="selected" class="wide-card landlord-card"><template #title>Звірка з сумою від господарки</template><template #content>
        <div class="landlord-check">
          <label>Сума з рахунку господарки, ₴
            <InputNumber
              :model-value="selected.reportedUtilityTotalCents == null ? null : centsToInput(selected.reportedUtilityTotalCents)"
              @update:model-value="setReportedUtilityTotal"
              mode="decimal"
              :min-fraction-digits="2"
              fluid
            />
          </label>
          <div class="landlord-result">
            <span>За вашими розрахунками</span>
            <strong>{{ uah(monthUtilities(selected)) }}</strong>
          </div>
          <div v-if="landlordDifference !== null" class="landlord-result" :class="landlordDifference === 0 ? 'match' : 'mismatch'">
            <span>{{ landlordDifference === 0 ? 'Суми збігаються' : landlordDifference > 0 ? 'Ваш розрахунок більший' : 'Сума господарки більша' }}</span>
            <strong>{{ landlordDifference > 0 ? '+' : '' }}{{ uah(landlordDifference) }}</strong>
          </div>
          <div v-else class="landlord-result"><span>Введіть суму з рахунку для звірки</span></div>
        </div>
      </template></Card>

      <Card class="wide-card"><template #title>Резервне копіювання</template><template #content>
        <div class="backup-actions">
          <Button label="Експорт JSON" icon="pi pi-download" severity="secondary" @click="exportJson(store.data)" />
          <label class="import-button"><input type="file" accept=".json,application/json" @change="handleImport" /><Button label="Імпорт JSON" icon="pi pi-upload" as="span" /></label>
          <Button label="Експорт історії CSV" icon="pi pi-file-excel" severity="secondary" @click="exportCsv" />
        </div>
      </template></Card>
    </section>

    <Dialog v-model:visible="monthDialog" modal header="Додати попередній місяць" :style="{ width: 'min(420px, 92vw)' }">
      <div class="form-grid one-column">
        <label>Місяць
          <InputText v-model="newMonth" type="month" fluid />
        </label>
      </div>
      <template #footer>
        <Button label="Скасувати" text severity="secondary" @click="monthDialog = false" />
        <Button label="Додати" icon="pi pi-check" @click="addMonth" />
      </template>
    </Dialog>

    <Dialog v-model:visible="categoryDialog" modal header="Нова категорія" :style="{ width: 'min(480px, 92vw)' }">
      <div class="form-grid">
        <label class="full">Назва
          <InputText v-model="categoryForm.name" fluid />
        </label>
        <label>Тип розрахунку
          <Select v-model="categoryForm.type" :options="[{label:'Показники лічильника',value:'meter'}, {label:'Фіксована сума',value:'fixed'}]" option-label="label" option-value="value" fluid />
        </label>
        <label>Колір
          <InputText v-model="categoryForm.color" type="color" fluid />
        </label>
      </div>
      <template #footer>
        <Button label="Скасувати" text severity="secondary" @click="categoryDialog = false" />
        <Button label="Додати" icon="pi pi-plus" @click="saveCategory" />
      </template>
    </Dialog>
  </div>
</template>
