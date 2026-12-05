<script setup lang="ts">
import { computed } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import { datePickerValueToString, dateStringToDate } from '../utils/date'

const props = defineProps<{
  modelValue: string
  selectedMonth: string
  availableMonths: string[]
  readOnly: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [period: string] }>()

const selectedDate = computed(() =>
  dateStringToDate(`${props.modelValue === 'all' ? props.selectedMonth : props.modelValue}-01`),
)

const chooseMonth = (value: Date | Array<Date | null> | null | undefined) => {
  const date = datePickerValueToString(value)
  if (!date) return
  const month = date.slice(0, 7)
  if (props.readOnly && !props.availableMonths.includes(month)) return
  emit('update:modelValue', month)
}
</script>

<template>
  <div class="header-actions">
    <Button
      label="За весь час"
      :severity="modelValue === 'all' ? 'primary' : 'secondary'"
      :outlined="modelValue !== 'all'"
      @click="emit('update:modelValue', 'all')"
    />
    <DatePicker
      :model-value="selectedDate"
      @update:model-value="chooseMonth"
      view="month"
      date-format="MM yy"
      show-icon
      icon-display="input"
      :manual-input="false"
      aria-label="Обрати місяць"
      class="month-select"
    />
  </div>
</template>
