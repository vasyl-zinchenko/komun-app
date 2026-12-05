<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { Bar, Doughnut } from 'vue-chartjs'
import Card from 'primevue/card'
import { useHousingStore } from '../stores/housing'
import { uah } from '../utils/money'
import { monthLabel } from '../utils/date'
import { monthRentShare, monthUtilities, monthUtilityShare, entryAmount } from '../services/calculations'
import PeriodPicker from '../components/PeriodPicker.vue'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Tooltip, Legend)

const store = useHousingStore()
const selectedPeriod = ref('all')
const isAllTime = computed(() => selectedPeriod.value === 'all')
const month = computed(() => store.data.months.find((record) => record.month === selectedPeriod.value))
const months = computed(() =>
  (isAllTime.value
    ? store.data.months
    : month.value ? [month.value] : []
  ).slice().sort((a, b) => a.month.localeCompare(b.month)),
)
const labels = computed(() => months.value.map((record) => monthLabel(record.month)))
const residentColors = ['#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#6366f1']

const houseChart = computed(() => ({
  labels: labels.value,
  datasets: [{
    label: 'Комунальні витрати',
    data: months.value.map((record) => monthUtilities(record) / 100),
    backgroundColor: '#3b82f6',
    borderRadius: 6,
  }],
}))

const residentChart = computed(() => ({
  labels: labels.value,
  datasets: store.data.settings.residentList.map((resident, index) => ({
    label: resident.name || `Мешканець ${index + 1}`,
    data: months.value.map((record) => (
      monthRentShare(record, store.data.settings.residents, resident.id, index) +
      monthUtilityShare(record, store.data.settings.residents, resident.id, index)
    ) / 100),
    backgroundColor: residentColors[index % residentColors.length],
    borderRadius: 6,
  })),
}))

const residentBreakdown = computed(() =>
  store.data.settings.residentList.map((resident, index) => {
    const rent = months.value.reduce(
      (sum, record) => sum + monthRentShare(record, store.data.settings.residents, resident.id, index),
      0,
    )
    const utilities = months.value.reduce(
      (sum, record) => sum + monthUtilityShare(record, store.data.settings.residents, resident.id, index),
      0,
    )
    return { resident, rent, utilities, total: rent + utilities }
  }),
)

const categoryChart = computed(() => {
  const totals = store.data.settings.categories.map((category) => {
    const sum = months.value.reduce((total, record) =>
      total + record.entries
        .filter((entry) => entry.categoryId === category.id)
        .reduce((sumEntry, entry) => sumEntry + entryAmount(entry), 0),
    0)
    return { category, sum }
  }).filter((item) => item.sum > 0)
  return {
    labels: totals.map((item) => item.category.name),
    datasets: [{ data: totals.map((item) => item.sum / 100), backgroundColor: totals.map((item) => item.category.color) }],
  }
})

const consumptionChart = computed(() => ({
  labels: labels.value,
  datasets: [
    {
      label: 'Газ',
      data: months.value.map((record) => {
        const entry = record.entries.find((item) => item.categoryId === 'gas')
        return entry?.previousReading !== null && entry?.currentReading != null
          ? Math.max(0, entry.currentReading - entry.previousReading!)
          : 0
      }),
      backgroundColor: '#f59e0b',
      borderRadius: 6,
    },
    {
      label: 'Електроенергія',
      data: months.value.map((record) => {
        const entry = record.entries.find((item) => item.categoryId === 'electricity')
        return entry?.previousReading !== null && entry?.currentReading != null
          ? Math.max(0, entry.currentReading - entry.previousReading!)
          : 0
      }),
      backgroundColor: '#3b82f6',
      borderRadius: 6,
    },
  ],
}))

const choosePeriod = (period: string) => {
  selectedPeriod.value = period
  if (period !== 'all') store.setSelectedMonth(period)
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div>
        <p class="eyebrow">АНАЛІТИКА</p>
        <h1>{{ isAllTime ? 'За весь час' : month ? monthLabel(month.month) : 'Статистика' }}</h1>
      </div>
      <PeriodPicker
        :model-value="selectedPeriod"
        :selected-month="store.selectedMonth"
        :available-months="store.data.months.map((record) => record.month)"
        :read-only="store.readOnly"
        @update:model-value="choosePeriod"
      />
    </header>

    <section class="stats-grid">
      <Card><template #title>Комунальні витрати будинку</template><template #content><div class="chart-wrap"><Bar :data="houseChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card><template #title>Витрати за мешканцями</template><template #content><div class="chart-wrap"><Bar :data="residentChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card><template #title>Витрати за категоріями</template><template #content><div class="chart-wrap"><Doughnut :data="categoryChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card><template #title>Споживання газу та електроенергії</template><template #content><div class="chart-wrap"><Bar :data="consumptionChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card class="wide-card"><template #title>Витрати за мешканцями</template><template #content>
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
    </section>
  </div>
</template>
