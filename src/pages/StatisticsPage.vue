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
import SelectButton from 'primevue/selectbutton'
import { useHousingStore } from '../stores/housing'
import { monthLabel } from '../utils/date'
import { monthActualPayments, monthUtilities, monthUtilityShare, entryAmount } from '../services/calculations'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Tooltip, Legend)

const store = useHousingStore()
const period = ref(6)
const periodOptions = [3, 6, 12]
const months = computed(() =>
  [...store.monthsSorted].sort((a, b) => a.month.localeCompare(b.month)).slice(-period.value),
)
const labels = computed(() => months.value.map((month) => monthLabel(month.month).replace(/\s20\d{2}/, '')))

const houseChart = computed(() => ({
  labels: labels.value,
  datasets: [{
    label: 'Комунальні витрати',
    data: months.value.map((month) => monthUtilities(month) / 100),
    backgroundColor: '#3b82f6',
    borderRadius: 6,
  }],
}))

const personalChart = computed(() => ({
  labels: labels.value,
  datasets: [
    { label: 'Моя частка', data: months.value.map((month) => monthUtilityShare(month, store.data.settings.residents) / 100), backgroundColor: '#8b5cf6', borderRadius: 6 },
    { label: 'Фактичні платежі', data: months.value.map((month) => monthActualPayments(month, store.data.settings.residents) / 100), backgroundColor: '#10b981', borderRadius: 6 },
  ],
}))

const categoryChart = computed(() => {
  const totals = store.data.settings.categories.map((category) => {
    const sum = months.value.reduce((total, month) =>
      total + month.entries.filter((entry) => entry.categoryId === category.id).reduce((sumEntry, entry) => sumEntry + entryAmount(entry), 0),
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
      data: months.value.map((month) => {
        const entry = month.entries.find((item) => item.categoryId === 'gas')
        return entry?.previousReading !== null && entry?.currentReading != null
          ? Math.max(0, entry.currentReading - entry.previousReading!)
          : 0
      }),
      backgroundColor: '#f59e0b',
      borderRadius: 6,
    },
    {
      label: 'Електроенергія',
      data: months.value.map((month) => {
        const entry = month.entries.find((item) => item.categoryId === 'electricity')
        return entry?.previousReading !== null && entry?.currentReading != null
          ? Math.max(0, entry.currentReading - entry.previousReading!)
          : 0
      }),
      backgroundColor: '#3b82f6',
      borderRadius: 6,
    },
  ],
}))
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div><p class="eyebrow">АНАЛІТИКА</p><h1>Статистика</h1></div>
      <SelectButton v-model="period" :options="periodOptions" :option-label="(value) => `${value} міс.`" />
    </header>

    <section class="stats-grid">
      <Card><template #title>Комунальні витрати будинку</template><template #content><div class="chart-wrap"><Bar :data="houseChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card><template #title>Мої витрати та платежі</template><template #content><div class="chart-wrap"><Bar :data="personalChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card><template #title>Витрати за категоріями</template><template #content><div class="chart-wrap"><Doughnut :data="categoryChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
      <Card><template #title>Споживання газу та електроенергії</template><template #content><div class="chart-wrap"><Bar :data="consumptionChart" :options="{ responsive: true, maintainAspectRatio: false }" /></div></template></Card>
    </section>
  </div>
</template>
