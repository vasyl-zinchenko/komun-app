<script setup lang="ts">
import { computed } from 'vue'
import Card from 'primevue/card'
import Button from 'primevue/button'
import { useRouter } from 'vue-router'
import { useHousingStore } from '../stores/housing'
import { uah } from '../utils/money'
import { monthLabel } from '../utils/date'
import { monthActualPayments, monthRentShare, monthUtilities, monthUtilityShare } from '../services/calculations'

const store = useHousingStore()
const router = useRouter()
const rows = computed(() => store.monthsSorted.map((month) => {
  const utilityShare = monthUtilityShare(month, store.data.settings.residents)
  const rentShare = monthRentShare(month, store.data.settings.residents)
  return {
    month,
    label: monthLabel(month.month),
    house: monthUtilities(month),
    share: utilityShare,
    paid: monthActualPayments(month, store.data.settings.residents),
    rent: month.rentCents,
    personal: utilityShare + rentShare,
  }
}))

const openMonth = (month: string, path: string) => {
  store.setSelectedMonth(month)
  router.push(path)
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div><p class="eyebrow">ВСІ ПЕРІОДИ</p><h1>Історія витрат</h1></div>
    </header>
    <Card>
      <template #content>
        <div v-if="rows.length" class="responsive-table">
          <table>
            <thead><tr><th>Місяць</th><th>Комуналка будинку</th><th>Моя частка</th><th>Мої платежі</th><th>Оренда</th><th>Особисті витрати</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in rows" :key="row.month.month">
                <td><strong>{{ row.label }}</strong></td>
                <td>{{ uah(row.house) }}</td><td>{{ uah(row.share) }}</td>
                <td>{{ uah(row.paid) }}</td><td>{{ uah(row.rent) }}</td><td>{{ uah(row.personal) }}</td>
                <td v-if="!store.readOnly" class="table-actions">
                  <Button label="Комунальні" text size="small" @click="openMonth(row.month.month, '/utilities')" />
                  <Button label="Платежі" text size="small" @click="openMonth(row.month.month, '/payments')" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty-state">Історії ще немає</div>
      </template>
    </Card>
  </div>
</template>
