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
const selectedPeriod = ref('all')
const monthOptions = computed(() =>
  [
    { label: 'За весь час', value: 'all' },
    ...store.monthsSorted.map((month) => ({ label: monthLabel(month.month), value: month.month })),
  ],
)
const totals = computed(() => totalStats(store.data))
const isAllTime = computed(() => selectedPeriod.value === 'all')
const month = computed(() =>
  isAllTime.value
    ? undefined
    : store.data.months.find((item) => item.month === selectedPeriod.value),
)
const chartMonths = computed(() =>
  isAllTime.value ? store.data.months : month.value ? [month.value] : [],
)
const houseUtilities = computed(() =>
  isAllTime.value ? totals.value.houseUtilitiesCents : month.value ? monthUtilities(month.value) : 0,
)
const myShare = computed(() =>
  isAllTime.value ? totals.value.myUtilitiesCents : month.value ? monthUtilityShare(month.value, store.data.settings.residents) : 0,
)
const rentHouse = computed(() =>
  isAllTime.value ? totals.value.houseRentCents : month.value ? month.value.rentCents : 0,
)
const myRentShare = computed(() =>
  isAllTime.value ? totals.value.myRentShareCents : month.value ? monthRentShare(month.value, store.data.settings.residents) : 0,
)
const rentPaid = computed(() =>
  isAllTime.value
    ? totals.value.rentPaidCents
    : month.value ? monthPaymentsByType(month.value, 'rent', store.data.settings.residents) : 0,
)
const utilityPaid = computed(() =>
  isAllTime.value
    ? totals.value.utilityPaidCents
    : month.value ? monthPaymentsByType(month.value, 'utility', store.data.settings.residents) : 0,
)

const chartData = computed(() => ({
  labels: store.data.settings.categories
    .map((category) => category.name),
  datasets: [{
    data: store.data.settings.categories.map((category) =>
      chartMonths.value.reduce((sum, record) =>
        sum + record.entries
          .filter((entry) => entry.categoryId === category.id)
          .reduce((entrySum, entry) => entrySum + entryAmount(entry), 0),
      0) / 100,
    ),
    backgroundColor: store.data.settings.categories.map((category) => category.color),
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

const choosePeriod = (period: string) => {
  selectedPeriod.value = period
  if (period !== 'all') store.setSelectedMonth(period)
}
const monthDialog = ref(false)
const newMonth = ref('')
const addNextMonth = () => {
  const monthKey = nextMonth(month.value?.month ?? store.selectedMonth)
  store.setSelectedMonth(monthKey)
  selectedPeriod.value = monthKey
}
const openMonthDialog = () => {
  newMonth.value = previousMonth(month.value?.month ?? store.selectedMonth)
  monthDialog.value = true
}
const addMonth = () => {
  if (!newMonth.value) return
  const monthKey = newMonth.value.slice(0, 7)
  store.setSelectedMonth(monthKey)
  selectedPeriod.value = monthKey
  monthDialog.value = false
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ФІНАНСОВИЙ ОГЛЯД</p>
        <h1>{{ isAllTime ? 'За весь час' : month ? monthLabel(month.month) : 'Огляд' }}</h1>
      </div>
      <div class="header-actions">
        <Button v-if="!store.readOnly && !isAllTime" icon="pi pi-calendar-plus" rounded severity="secondary" aria-label="Додати місяць" @click="openMonthDialog" />
        <Select
          :model-value="selectedPeriod"
          :options="monthOptions"
          option-label="label"
          option-value="value"
          @update:model-value="choosePeriod"
          class="month-select"
        />
        <Button v-if="!store.readOnly && !isAllTime" icon="pi pi-plus" rounded aria-label="Створити наступний місяць" @click="addNextMonth" />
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

    <section class="dashboard-grid" :class="{ 'dashboard-grid-all-time': isAllTime }">
      <Card><template #title>Розподіл витрат</template><template #content>
        <div class="chart-wrap">
          <Doughnut v-if="houseUtilities > 0" :data="chartData" :options="{ responsive: true, maintainAspectRatio: false }" />
          <div v-else class="empty-state">{{ isAllTime ? 'Додайте витрати, щоб побачити розподіл' : 'Додайте витрати за цей місяць' }}</div>
        </div>
      </template></Card>
      <Card v-if="!isAllTime"><template #title>Порівняння з попереднім місяцем</template><template #content>
        <div v-if="changePercent !== null" class="comparison">
          <span :class="changePercent <= 0 ? 'positive' : 'negative'">
            {{ changePercent > 0 ? '+' : '' }}{{ changePercent }}%
          </span>
          <p>до {{ previous ? monthLabel(previous.month) : '' }}</p>
        </div>
        <div v-else class="empty-state">Немає попереднього місяця</div>
      </template></Card>
    </section>

    <Card v-if="!isAllTime" class="totals-card"><template #title>Накопичувальна статистика</template><template #content>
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
