<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Card from 'primevue/card'
import DatePicker from 'primevue/datepicker'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { useHousingStore } from '../stores/housing'
import type { UtilityCategory } from '../types'
import { centsToInput, inputToCents, uah } from '../utils/money'
import { datePickerValueToString, dateStringToDate, monthLabel, nextMonth, previousMonth } from '../utils/date'
import { exportJson, exportHistoryCsv, validateAppData } from '../services/backup'
import { monthActualPayments, monthRentShare, monthUtilities, monthUtilityShare } from '../services/calculations'
import UtilityEntries from '../components/UtilityEntries.vue'

const store = useHousingStore()
const toast = useToast()
const confirm = useConfirm()
const categoryDialog = ref(false)
const categoryForm = ref<UtilityCategory>({
  id: '', name: '', type: 'fixed', color: '#64748b', defaultTariffCents: 0,
})
const selected = computed(() => store.selected)
const monthDialog = ref(false)
const newMonth = ref('')
const selectedDate = ref(`${store.selectedMonth}-01`)

watch(() => store.selectedMonth, (month) => {
  if (selectedDate.value.slice(0, 7) !== month) selectedDate.value = `${month}-01`
})

const selectDate = (value: Date | Array<Date | null> | null | undefined) => {
  const date = datePickerValueToString(value)
  if (!date) return
  const month = date.slice(0, 7)
  if (store.readOnly && !store.data.months.some((record) => record.month === month)) return
  selectedDate.value = date
  store.setSelectedMonth(month)
}

const openCategory = () => {
  categoryForm.value = { id: crypto.randomUUID(), name: '', type: 'fixed', color: '#64748b', defaultTariffCents: 0 }
  categoryDialog.value = true
}

const saveCategory = () => {
  if (store.readOnly || !categoryForm.value.name.trim()) return
  store.addCategory({ ...categoryForm.value, name: categoryForm.value.name.trim() })
  categoryDialog.value = false
  toast.add({ severity: 'success', summary: 'Категорію додано', life: 2500 })
}

const setResidents = (value: number | null) => {
  if (!store.readOnly && value && value > 0) store.setResidentCount(value)
}
const setRent = (value: number | null) => {
  if (store.readOnly) return
  if (value !== null) store.data.settings.rentCents = inputToCents(value)
  if (value !== null && selected.value) store.setRent(selected.value.month, inputToCents(value))
}
const setResidentShare = (residentId: string, type: 'rent' | 'utility', value: number | null) => {
  if (!store.readOnly && selected.value) {
    store.setResidentShare(
      selected.value.month,
      residentId,
      type,
      value === null ? undefined : inputToCents(value),
    )
  }
}
const setReportedUtilityTotal = (value: number | null) => {
  if (!store.readOnly && selected.value) {
    selected.value.reportedUtilityTotalCents = value === null ? undefined : inputToCents(value)
  }
}
const openMonthDialog = () => {
  newMonth.value = selected.value ? previousMonth(selected.value.month) : ''
  monthDialog.value = true
}
const addMonth = () => {
  if (store.readOnly || !newMonth.value) return
  store.setSelectedMonth(newMonth.value.slice(0, 7))
  monthDialog.value = false
}
const addNextMonth = () => {
  if (store.readOnly) return
  store.setSelectedMonth(nextMonth(store.selectedMonth))
}
const landlordDifference = computed(() => {
  if (!selected.value || selected.value.reportedUtilityTotalCents == null) return null
  return monthUtilities(selected.value) - selected.value.reportedUtilityTotalCents
})

const handleImport = async (event: Event) => {
  const input = event.target as HTMLInputElement
  if (store.readOnly) {
    input.value = ''
    return
  }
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
        if (store.readOnly) return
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
  const firstResidentId = store.data.settings.residentList[0]?.id
  const rows = store.monthsSorted.map((month) => ({
    month: monthLabel(month.month),
    house: uah(monthUtilities(month)),
    share: uah(monthUtilityShare(month, store.data.settings.residents, firstResidentId)),
    paid: uah(monthActualPayments(month, store.data.settings.residents)),
    rent: uah(month.rentCents),
    personal: uah(monthUtilityShare(month, store.data.settings.residents, firstResidentId) + monthRentShare(month, store.data.settings.residents, firstResidentId)),
  }))
  exportHistoryCsv(store.data, rows)
}
const confirmRemoveResident = (residentId: string, name: string) => {
  confirm.require({
    message: `Видалити мешканця «${name}» і його збережені частки за попередні місяці?`,
    header: 'Видалення мешканця',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Видалити',
    rejectLabel: 'Скасувати',
    accept: () => store.removeResident(residentId),
  })
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div><p class="eyebrow">МІСЯЧНІ ДАНІ</p><h1>Облік за місяць</h1></div>
      <div class="header-actions">
        <Button v-if="!store.readOnly" icon="pi pi-calendar-plus" rounded severity="secondary" aria-label="Додати попередній місяць" @click="openMonthDialog" />
        <DatePicker
          :model-value="dateStringToDate(selectedDate)"
          @update:model-value="selectDate"
          date-format="dd.mm.yy"
          show-icon
          icon-display="input"
          :manual-input="false"
          aria-label="Обрати дату"
          class="month-select"
        />
        <Button v-if="!store.readOnly" icon="pi pi-plus" rounded aria-label="Створити наступний місяць" @click="addNextMonth" />
      </div>
    </header>

    <section class="settings-grid">
      <Card><template #title>Основні параметри</template><template #content>
        <div class="form-grid">
          <label>Кількість мешканців
            <InputNumber :model-value="store.data.settings.residents" @update:model-value="setResidents" :min="1" :disabled="store.readOnly" fluid />
          </label>
          <label>Початкова дата обліку
            <DatePicker
              :model-value="dateStringToDate(store.data.settings.startDate)"
              @update:model-value="store.data.settings.startDate = datePickerValueToString($event)"
              date-format="dd.mm.yy"
              show-icon
              icon-display="input"
              :manual-input="false"
              :disabled="store.readOnly"
              fluid
            />
          </label>
          <div class="resident-list full">
            <div class="card-title-row"><strong>Мешканці</strong><Button v-if="!store.readOnly" label="Додати мешканця" icon="pi pi-plus" text size="small" @click="store.addResident()" /></div>
            <div v-for="resident in store.data.settings.residentList" :key="resident.id" class="resident-row">
              <InputText v-model="resident.name" :aria-label="`Ім'я мешканця ${resident.name}`" placeholder="Ім'я мешканця" :disabled="store.readOnly" fluid />
              <Button v-if="!store.readOnly" icon="pi pi-trash" rounded text severity="danger" :disabled="store.data.settings.residentList.length <= 1" :aria-label="`Видалити ${resident.name}`" @click="confirmRemoveResident(resident.id, resident.name)" />
            </div>
          </div>
        </div>
      </template></Card>

      <Card v-if="selected"><template #title>Розподіл за місяць</template><template #content>
        <div class="allocation-total">
          <label>Загальна оренда за місяць, ₴
            <InputNumber :model-value="centsToInput(selected.rentCents)" @update:model-value="setRent" mode="decimal" :min-fraction-digits="2" :disabled="store.readOnly" fluid />
          </label>
        </div>
        <p class="section-hint">За замовчуванням сума порівну ділиться між мешканцями. Змініть суму для кожної людини за потреби.</p>
        <div class="resident-allocation">
          <div v-for="(resident, index) in store.data.settings.residentList" :key="resident.id" class="allocation-row">
            <strong>{{ resident.name || `Мешканець ${index + 1}` }}</strong>
            <InputNumber
              :model-value="centsToInput(monthRentShare(selected, store.data.settings.residents, resident.id, index))"
              @update:model-value="setResidentShare(resident.id, 'rent', $event)"
              mode="decimal" :min-fraction-digits="2" :disabled="store.readOnly" fluid
            />
            <Button v-if="!store.readOnly" icon="pi pi-refresh" rounded text severity="secondary" :aria-label="`Скинути частку оренди для ${resident.name}`" @click="store.setResidentShare(selected.month, resident.id, 'rent', undefined)" />
          </div>
        </div>
        <div class="allocation-total utility-total">
          <span>Загальна комуналка</span><strong class="setting-total">{{ uah(monthUtilities(selected)) }}</strong>
        </div>
        <div class="resident-allocation">
          <div v-for="(resident, index) in store.data.settings.residentList" :key="resident.id" class="allocation-row">
            <strong>{{ resident.name || `Мешканець ${index + 1}` }}</strong>
            <InputNumber
              :model-value="centsToInput(monthUtilityShare(selected, store.data.settings.residents, resident.id, index))"
              @update:model-value="setResidentShare(resident.id, 'utility', $event)"
              mode="decimal" :min-fraction-digits="2" :disabled="store.readOnly" fluid
            />
            <Button v-if="!store.readOnly" icon="pi pi-refresh" rounded text severity="secondary" :aria-label="`Скинути частку комуналки для ${resident.name}`" @click="store.setResidentShare(selected.month, resident.id, 'utility', undefined)" />
          </div>
        </div>
      </template></Card>

      <Card v-if="selected" class="wide-card"><template #title><div class="card-title-row"><span>Показники та розрахунок комуналки</span><Button v-if="!store.readOnly" label="Додати категорію" icon="pi pi-plus" severity="secondary" @click="openCategory" /></div></template><template #content>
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
              :disabled="store.readOnly"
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
          <label v-if="!store.readOnly" class="import-button"><input type="file" accept=".json,application/json" @change="handleImport" /><Button label="Імпорт JSON" icon="pi pi-upload" as="span" /></label>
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
