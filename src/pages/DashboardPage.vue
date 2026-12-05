<script setup lang="ts">
import { computed, ref } from 'vue'
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js'
import { Doughnut } from 'vue-chartjs'
import Card from 'primevue/card'
import { useHousingStore } from '../stores/housing'
import { uah } from '../utils/money'
import { monthLabel, previousMonth } from '../utils/date'
import PeriodPicker from '../components/PeriodPicker.vue'
import {
  monthUtilities,
  monthUtilityShare,
  monthRentShare,
  entryAmount,
} from '../services/calculations'

ChartJS.register(ArcElement, Tooltip, Legend)

const store = useHousingStore()
const selectedPeriod = ref('all')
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
  chartMonths.value.reduce((sum, record) => sum + monthUtilities(record), 0),
)
const rentHouse = computed(() =>
  chartMonths.value.reduce((sum, record) => sum + record.rentCents, 0),
)
const residentBreakdown = computed(() =>
  store.data.settings.residentList.map((resident, index) => {
    const rent = chartMonths.value.reduce(
      (sum, record) => sum + monthRentShare(record, store.data.settings.residents, resident.id, index),
      0,
    )
    const utilities = chartMonths.value.reduce(
      (sum, record) => sum + monthUtilityShare(record, store.data.settings.residents, resident.id, index),
      0,
    )
    return { resident, rent, utilities, total: rent + utilities }
  }),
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
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ФІНАНСОВИЙ ОГЛЯД</p>
        <h1>{{ isAllTime ? 'За весь час' : month ? monthLabel(month.month) : 'Огляд' }}</h1>
      </div>
      <PeriodPicker
        :model-value="selectedPeriod"
        :selected-month="store.selectedMonth"
        :available-months="store.data.months.map((record) => record.month)"
        :read-only="store.readOnly"
        @update:model-value="choosePeriod"
      />
    </header>

    <section class="metrics-grid">
      <Card class="metric-card"><template #content>
        <div class="metric-icon blue"><i class="pi pi-building"></i></div>
        <p>Комуналка будинку</p><strong>{{ uah(houseUtilities) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon amber"><i class="pi pi-home"></i></div>
        <p>Оренда будинку</p><strong>{{ uah(rentHouse) }}</strong>
      </template></Card>
      <Card class="metric-card"><template #content>
        <div class="metric-icon violet"><i class="pi pi-wallet"></i></div>
        <p>Усього витрат</p><strong>{{ uah(houseUtilities + rentHouse) }}</strong>
      </template></Card>
    </section>

    <Card class="resident-summary"><template #title>Розподіл за мешканцями</template><template #content>
      <div class="responsive-table">
        <table>
          <thead><tr><th>Мешканець</th><th>Оренда</th><th>Комуналка</th><th>Разом</th></tr></thead>
          <tbody>
            <tr v-for="({ resident, rent, utilities, total }, index) in residentBreakdown" :key="resident.id">
              <td><strong>{{ resident.name || `Мешканець ${index + 1}` }}</strong></td>
              <td>{{ uah(rent) }}</td><td>{{ uah(utilities) }}</td><td><strong>{{ uah(total) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template></Card>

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

  </div>
</template>
