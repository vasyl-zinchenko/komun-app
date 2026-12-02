<script setup lang="ts">
import { computed, ref } from 'vue'
import Card from 'primevue/card'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import { useConfirm } from 'primevue/useconfirm'
import { useHousingStore } from '../stores/housing'
import type { Payment } from '../types'
import { uah, centsToInput, inputToCents } from '../utils/money'
import { monthLabel } from '../utils/date'
import { monthActualPayments, monthUtilities } from '../services/calculations'

const store = useHousingStore()
const confirm = useConfirm()
const monthOptions = computed(() =>
  store.monthsSorted.map((month) => ({ label: monthLabel(month.month), value: month.month })),
)
const month = computed(() => store.selected)
const dialog = ref(false)
const form = ref<Payment>({ id: '', amountCents: 0, date: `${store.selectedMonth}-01`, category: 'Комунальні', comment: '' })

const calculatedShare = computed(() =>
  month.value
    ? Math.round((monthUtilities(month.value) + month.value.rentCents) / store.data.settings.residents)
    : 0,
)
const paid = computed(() => month.value ? monthActualPayments(month.value) : 0)
const status = computed(() => paid.value >= calculatedShare.value ? 'Оплачено' : paid.value > 0 ? 'Частково' : 'Не оплачено')

const openNew = () => {
  form.value = { id: crypto.randomUUID(), amountCents: 0, date: `${store.selectedMonth}-${new Date().getDate().toString().padStart(2, '0')}`, category: 'Комунальні', comment: '' }
  dialog.value = true
}
const openEdit = (payment: Payment) => {
  form.value = { ...payment }
  dialog.value = true
}
const save = () => {
  if (!month.value) return
  store.savePayment(month.value.month, form.value)
  dialog.value = false
}
const remove = (payment: Payment) => {
  if (!month.value) return
  confirm.require({
    message: 'Видалити цей платіж?',
    header: 'Підтвердження видалення',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Видалити',
    rejectLabel: 'Скасувати',
    accept: () => store.deletePayment(month.value!.month, payment.id),
  })
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div><p class="eyebrow">МОЇ ФІНАНСИ</p><h1>Особисті платежі</h1></div>
      <Select :model-value="store.selectedMonth" :options="monthOptions" option-label="label" option-value="value" @update:model-value="store.setSelectedMonth" class="month-select" />
    </header>

    <section v-if="month" class="payment-summary">
      <Card><template #content><span>Розрахункова частка</span><strong>{{ uah(calculatedShare) }}</strong></template></Card>
      <Card><template #content><span>Фактично заплачено</span><strong>{{ uah(paid) }}</strong></template></Card>
      <Card><template #content><span>Статус місяця</span><strong :class="status === 'Оплачено' ? 'status-paid' : ''">{{ status }}</strong></template></Card>
    </section>

    <Card v-if="month">
      <template #title><div class="card-title-row"><span>Платежі за місяць</span><Button label="Додати платіж" icon="pi pi-plus" @click="openNew" /></div></template>
      <template #content>
        <div v-if="month.payments.length" class="responsive-table">
          <table>
            <thead><tr><th>Дата</th><th>Сума</th><th>Категорія</th><th>Коментар</th><th>Дії</th></tr></thead>
            <tbody>
              <tr v-for="payment in month.payments" :key="payment.id">
                <td>{{ payment.date }}</td><td><strong>{{ uah(payment.amountCents) }}</strong></td>
                <td>{{ payment.category }}</td><td>{{ payment.comment || '—' }}</td>
                <td class="table-actions">
                  <Button icon="pi pi-pencil" rounded text @click="openEdit(payment)" />
                  <Button icon="pi pi-trash" rounded text severity="danger" @click="remove(payment)" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty-state">Платежів ще немає</div>
      </template>
    </Card>

    <Dialog v-model:visible="dialog" modal :header="form.id && month?.payments.some(p => p.id === form.id) ? 'Редагування платежу' : 'Новий платіж'" :style="{ width: 'min(520px, 92vw)' }">
      <div class="form-grid">
        <label>Сума, ₴
          <InputNumber :model-value="centsToInput(form.amountCents)" @update:model-value="form.amountCents = inputToCents($event ?? 0)" mode="decimal" :min-fraction-digits="2" fluid />
        </label>
        <label>Дата
          <InputText v-model="form.date" type="date" fluid />
        </label>
        <label class="full">Категорія
          <InputText v-model="form.category" fluid />
        </label>
        <label class="full">Коментар
          <Textarea v-model="form.comment" rows="3" fluid />
        </label>
      </div>
      <template #footer>
        <Button label="Скасувати" severity="secondary" text @click="dialog = false" />
        <Button label="Зберегти" icon="pi pi-check" @click="save" />
      </template>
    </Dialog>
  </div>
</template>
