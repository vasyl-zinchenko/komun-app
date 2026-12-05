<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import DatePicker from 'primevue/datepicker'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import { useConfirm } from 'primevue/useconfirm'
import { useHousingStore } from '../stores/housing'
import type { UtilityEntry } from '../types'
import { uah, centsToInput, inputToCents } from '../utils/money'
import { datePickerValueToString, dateStringToDate } from '../utils/date'
import { entryAmount, recalculateEntry } from '../services/calculations'

const store = useHousingStore()
const confirm = useConfirm()
const month = computed(() => store.selected)
const dialog = ref(false)
const form = ref<UtilityEntry>({
  id: '', categoryId: '', previousReading: null, currentReading: null,
  tariffCents: 0, calculatedAmountCents: 0, manualAmountCents: null,
  date: `${store.selectedMonth}-01`, comment: '',
})

const categoryName = (categoryId: string) =>
  store.data.settings.categories.find((category) => category.id === categoryId)?.name ?? 'Категорія'

const openEdit = (entry: UtilityEntry) => {
  form.value = { ...entry }
  dialog.value = true
}

const isMeter = (categoryId: string) =>
  store.data.settings.categories.find((category) => category.id === categoryId)?.type === 'meter'

const consumption = (entry: UtilityEntry) =>
  entry.previousReading !== null && entry.currentReading !== null
    ? Math.max(0, entry.currentReading - entry.previousReading)
    : null

const save = () => {
  if (store.readOnly || !month.value) return
  let value = { ...form.value }
  const category = store.data.settings.categories.find((item) => item.id === value.categoryId)
  if (category?.type === 'fixed') {
    value.calculatedAmountCents = value.manualAmountCents ?? value.calculatedAmountCents
  } else {
    value = recalculateEntry(value)
  }
  store.saveEntry(month.value.month, value)
  dialog.value = false
}

const remove = (entry: UtilityEntry) => {
  if (store.readOnly || !month.value) return
  confirm.require({
    message: `Видалити запис «${categoryName(entry.categoryId)}»?`,
    header: 'Підтвердження видалення',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Видалити',
    rejectLabel: 'Скасувати',
    accept: () => store.deleteEntry(month.value!.month, entry.id),
  })
}
</script>

<template>
  <div>
    <div v-if="month">
        <div class="responsive-table">
          <table>
            <thead><tr><th>Категорія</th><th>Показники</th><th>Споживання</th><th>Тариф</th><th>Сума</th><th v-if="!store.readOnly">Дії</th></tr></thead>
            <tbody>
              <tr v-for="entry in month.entries" :key="entry.id">
                <td><strong>{{ categoryName(entry.categoryId) }}</strong></td>
                <td v-if="isMeter(entry.categoryId)">
                  {{ entry.previousReading ?? '—' }} → {{ entry.currentReading ?? '—' }}
                </td>
                <td v-else>Фіксований платіж</td>
                <td>{{ consumption(entry) ?? '—' }}</td>
                <td>{{ uah(entry.tariffCents) }}{{ entry.tariffCents ? ' / од.' : '' }}</td>
                <td>
                  <strong>{{ uah(entryAmount(entry)) }}</strong>
                  <span v-if="entry.manualAmountCents !== null" class="manual-badge">ручна</span>
                </td>
                <td v-if="!store.readOnly" class="table-actions">
                  <Button v-if="!store.readOnly" icon="pi pi-pencil" rounded text @click="openEdit(entry)" :aria-label="`Редагувати ${categoryName(entry.categoryId)}`" />
                  <Button v-if="!store.readOnly" icon="pi pi-trash" rounded text severity="danger" @click="remove(entry)" aria-label="Видалити" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

    <Dialog v-model:visible="dialog" modal header="Редагування витрати" :style="{ width: 'min(520px, 92vw)' }">
      <div class="form-grid">
        <label v-if="isMeter(form.categoryId)">
          Попередній показник
          <InputNumber v-model="form.previousReading" :use-grouping="false" fluid />
        </label>
        <label v-if="isMeter(form.categoryId)">
          Поточний показник
          <InputNumber v-model="form.currentReading" :use-grouping="false" fluid />
        </label>
        <label>
          Тариф, ₴
          <InputNumber :model-value="centsToInput(form.tariffCents)" @update:model-value="form.tariffCents = inputToCents($event ?? 0)" mode="decimal" :min-fraction-digits="2" fluid />
        </label>
        <label v-if="!isMeter(form.categoryId)">
          Фіксована сума, ₴
          <InputNumber :model-value="form.manualAmountCents === null ? centsToInput(form.calculatedAmountCents) : centsToInput(form.manualAmountCents)" @update:model-value="form.manualAmountCents = inputToCents($event ?? 0)" mode="decimal" :min-fraction-digits="2" fluid />
        </label>
        <label v-if="isMeter(form.categoryId)">
          Ручна сума, ₴ <small>(залиште порожньою для розрахунку)</small>
          <InputNumber :model-value="form.manualAmountCents === null ? null : centsToInput(form.manualAmountCents)" @update:model-value="form.manualAmountCents = $event == null ? null : inputToCents($event)" mode="decimal" :min-fraction-digits="2" fluid />
        </label>
        <label>
          Дата оплати
          <DatePicker
            :model-value="dateStringToDate(form.date)"
            @update:model-value="form.date = datePickerValueToString($event)"
            date-format="dd.mm.yy"
            show-icon
            icon-display="input"
            :manual-input="false"
            fluid
          />
        </label>
        <label class="full">
          Коментар
          <Textarea v-model="form.comment" rows="3" fluid />
        </label>
      </div>
      <template #footer>
        <Button label="Скасувати" severity="secondary" text @click="dialog = false" />
        <Button label="Зберегти" icon="pi pi-check" @click="save" />
      </template>
    </Dialog>
    </div>
  </div>
</template>
