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
import type { UtilityCategory } from '../types'
import { centsToInput, inputToCents, uah } from '../utils/money'
import { monthLabel } from '../utils/date'
import { exportJson, exportHistoryCsv, validateAppData } from '../services/backup'
import { monthActualPayments, monthUtilities, monthUtilityShare } from '../services/calculations'
import { recalculateEntry } from '../services/calculations'

const store = useHousingStore()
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

const removeCategory = (category: UtilityCategory) => {
  if (['gas', 'electricity', 'water', 'internet', 'other'].includes(category.id)) {
    toast.add({ severity: 'warn', summary: 'Базову категорію видаляти не можна', life: 3000 })
    return
  }
  confirm.require({
    message: `Видалити категорію «${category.name}» та її записи?`,
    header: 'Підтвердження',
    acceptLabel: 'Видалити',
    rejectLabel: 'Скасувати',
    accept: () => store.deleteCategory(category.id),
  })
}

const updateCategoryTariff = (categoryId: string, cents: number) => {
  const category = store.data.settings.categories.find((item) => item.id === categoryId)
  if (category) category.defaultTariffCents = cents
  if (selected.value) {
    const entry = selected.value.entries.find((item) => item.categoryId === categoryId)
    if (entry) store.saveEntry(selected.value.month, recalculateEntry({ ...entry, tariffCents: cents }))
  }
}

const setResidents = (value: number | null) => {
  if (value && value > 0) store.data.settings.residents = Math.round(value)
}
const setRent = (value: number | null) => {
  if (value !== null) store.data.settings.rentCents = inputToCents(value)
  if (value !== null && selected.value) store.setRent(selected.value.month, inputToCents(value))
}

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
    personal: uah(monthUtilityShare(month, store.data.settings.residents) + Math.round(month.rentCents / store.data.settings.residents)),
  }))
  exportHistoryCsv(store.data, rows)
}
</script>

<template>
  <div class="page">
    <header class="page-header"><div><p class="eyebrow">СИСТЕМНІ ПАРАМЕТРИ</p><h1>Налаштування</h1></div></header>

    <section class="settings-grid">
      <Card><template #title>Основні параметри</template><template #content>
        <div class="form-grid">
          <label>Кількість мешканців
            <InputNumber :model-value="store.data.settings.residents" @update:model-value="setResidents" :min="1" fluid />
          </label>
          <label>Оренда за місяць, ₴
            <InputNumber :model-value="centsToInput(store.data.settings.rentCents)" @update:model-value="setRent" mode="decimal" :min-fraction-digits="2" fluid />
          </label>
          <label>Початкова дата обліку
            <InputText v-model="store.data.settings.startDate" type="date" fluid />
          </label>
          <label>Темна тема
            <ToggleSwitch v-model="dark" />
          </label>
        </div>
      </template></Card>

      <Card><template #title><div class="card-title-row"><span>Категорії витрат</span><Button icon="pi pi-plus" rounded @click="openCategory" /></div></template><template #content>
        <div class="category-list">
          <div v-for="category in store.data.settings.categories" :key="category.id" class="category-row">
            <span class="category-dot" :style="{ background: category.color }"></span>
            <strong>{{ category.name }}</strong>
            <span>{{ category.type === 'meter' ? 'Лічильник' : 'Фіксована сума' }}</span>
            <Button icon="pi pi-trash" text rounded severity="danger" @click="removeCategory(category)" />
          </div>
        </div>
      </template></Card>

      <Card class="wide-card"><template #title><div class="card-title-row"><span>Тарифи за місяць</span><Select :model-value="store.selectedMonth" :options="monthOptions" option-label="label" option-value="value" @update:model-value="store.setSelectedMonth" /></div></template><template #content>
        <div v-if="selected" class="tariff-list">
          <div v-for="category in store.data.settings.categories" :key="category.id" class="tariff-row">
            <div><span class="category-dot" :style="{ background: category.color }"></span><strong>{{ category.name }}</strong></div>
            <InputNumber v-if="category.type === 'meter'" :model-value="centsToInput(selected.entries.find(e => e.categoryId === category.id)?.tariffCents ?? category.defaultTariffCents)" @update:model-value="updateCategoryTariff(category.id, inputToCents($event ?? 0))" mode="decimal" :min-fraction-digits="2" suffix=" ₴" />
            <span v-else>Фіксована сума</span>
          </div>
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
