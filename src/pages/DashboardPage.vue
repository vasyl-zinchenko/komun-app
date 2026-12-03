<script setup lang="ts">
import { computed, ref } from 'vue'
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js'
import { Doughnut } from 'vue-chartjs'
import Card from 'primevue/card'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import { useHousingStore } from '../stores/housing'
import { uah } from '../utils/money'
import { monthLabel, nextMonth, previousMonth } from '../utils/date'
import {
  monthUtilities,
  monthUtilityShare,
  monthRentShare,
  monthPaymentsByType,
  totalStats,
  entryAmount,
} from '../services/calculations'

ChartJS.register(ArcElement, Tooltip, Legend)

const store = useHousingStore()
const monthOptions = computed(() =>
  store.monthsSorted.map((month) => ({ label: monthLabel(month.month), value: month.month })),
)
const month = computed(() => store.selected)
const houseUtilities = computed(() => month.value ? monthUtilities(month.value) : 0)
const myShare = computed(() => month.value ? monthUtilityShare(month.value, store.data.settings.residents) : 0)
const rentHouse = computed(() => month.value ? month.value.rentCents : 0)
const myRentShare = computed(() => month.value ? monthRentShare(month.value, store.data.settings.residents) : 0)
const rentPaid = computed(() => month.value ? monthPaymentsByType(month.value, 'rent') : 0)
const utilityPaid = computed(() => month.value ? monthPaymentsByType(month.value, 'utility') : 0)
const totals = computed(() => totalStats(store.data))

const chartData = computed(() => ({
  labels: month.value?.entries.map((entry) =>
    store.data.settings.categories.find((category) => category.id === entry.categoryId)?.name ?? 'Інше',
  ) ?? [],
  datasets: [{
    data: month.value?.entries.map((entry) => entryAmount(entry) / 100) ?? [],
    backgroundColor: month.value?.entries.map((entry) =>
      store.data.settings.categories.find((category) => category.id === entry.categoryId)?.color ?? '#64748b',
    ) ?? [],
  }],
}))

const previous = computed(() => {
  if (!month.value) return undefined
  return store.data.months.find((item) => item.month === previousMonth(month.value!.month))
})
const changePercent = computed(() => {
  if (!previous.value) return null
  const old = monthUtilities(previous.value)
  return old ? Math.round(((houseUtilities.value - old) / old) * 100) : null
})

const chooseMonth = (monthKey: string) => store.setSelectedMonth(monthKey)
const monthDialog = ref(false)
const newMonth = ref('')
const addNextMonth = () => {
  const monthKey = month.value ? nextMonth(month.value.month) : nextMonth(store.selectedMonth)
  store.setSelectedMonth(monthKey)
}
const openMonthDialog = () => {
  newMonth.value = month.value ? previousMonth(month.value.month) : ''
  monthDialog.value = true
}
const addMonth = () => {
  if (!newMonth.value) return
  store.setSelectedMonth(newMonth.value.slice(0, 7))
  monthDialog.value = false
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ФІНАНСОВИЙ ОГЛЯД</p>
        <h1>{{ month ? monthLabel(month.month) : 'Огляд' }}</h1>
      </div>
      <div class="header-actions">
        <Button v-if="!store.readOnly" icon="pi pi-calendar-plus" rounded severity="secondary" aria-label="Додати місяць" @click="openMonthDialog" />
        <Select
          :model-value="store.selectedMonth"
          :options="monthOptions"
          option-label="label"
          option-value="value"
          @update:model-value="chooseMonth"
          class="month-select"
        />
        <Button v-if="!store.readOnly" icon="pi pi-plus" rounded aria-label="Створити наступний місяць" @click="addNextMonth" />
      </div>
    </header>

    <section class="metrics-grid">
      <Card class="metric-card"><template #content>
        <div class="metric-icon blue"><i class="pi pi-building"></i></div>
        <p>Комуналка будинку</p><strong>{{ uah(houseUtilities) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon violet"><i class="pi pi-user"></i></div>
        <p>Моя частка комуналки</p><strong>{{ uah(myShare) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon amber"><i class="pi pi-home"></i></div>
        <p>Оренда будинку</p><strong>{{ uah(rentHouse) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon amber"><i class="pi pi-user"></i></div>
        <p>Моя частка оренди</p><strong>{{ uah(myRentShare) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon green"><i class="pi pi-check-circle"></i></div>
        <p>Заплачено за комуналку</p><strong>{{ uah(utilityPaid) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon green"><i class="pi pi-check-circle"></i></div>
        <p>Заплачено за оренду</p><strong>{{ uah(rentPaid) }}</strong>
      </template></Card>
    </section>

    <section class="dashboard-grid">
      <Card><template #title>Розподіл витрат</template><template #content>
        <div class="chart-wrap">
          <Doughnut v-if="houseUtilities > 0" :data="chartData" :options="{ responsive: true, maintainAspectRatio: false }" />
          <div v-else class="empty-state">Додайте витрати за цей місяць</div>
        </div>
      </template></Card>
      <Card><template #title>Порівняння з попереднім місяцем</template><template #content>
        <div v-if="changePercent !== null" class="comparison">
          <span :class="changePercent <= 0 ? 'positive' : 'negative'">
            {{ changePercent > 0 ? '+' : '' }}{{ changePercent }}%
          </span>
          <p>до {{ previous ? monthLabel(previous.month) : '' }}</p>
        </div>
        <div v-else class="empty-state">Немає попереднього місяця</div>
      </template></Card>
    </section>

    <Card class="totals-card"><template #title>Накопичувальна статистика</template><template #content>
      <div class="totals-grid">
        <div><span>Комуналка будинку</span><strong>{{ uah(totals.houseUtilitiesCents) }}</strong></div>
        <div><span>Нараховано мені</span><strong>{{ uah(totals.myUtilitiesCents) }}</strong></div>
        <div><span>Я заплатив фактично</span><strong>{{ uah(totals.paidCents) }}</strong></div>
        <div><span>Оренда за весь період</span><strong>{{ uah(totals.rentCents) }}</strong></div>
        <div><span>Загалом проживання</span><strong>{{ uah(totals.personalCents) }}</strong></div>
      </div>
    </template></Card>

    <Dialog v-model:visible="monthDialog" modal header="Додати місяць" :style="{ width: 'min(420px, 92vw)' }">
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
  </div>
</template>
