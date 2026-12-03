import { defineStore } from 'pinia'
import { computed, ref, toRaw, watch } from 'vue'
import dayjs from 'dayjs'
import type { AppData, MonthRecord, Payment, UtilityCategory, UtilityEntry } from '../types'
import { currentMonth } from '../utils/date'
import { recalculateEntry } from '../services/calculations'
import { loadAppData, saveAppData } from '../services/storage'

const defaultCategories: UtilityCategory[] = [
  { id: 'gas', name: 'Газ', type: 'meter', color: '#f59e0b', defaultTariffCents: 796 },
  { id: 'electricity', name: 'Електроенергія', type: 'meter', color: '#3b82f6', defaultTariffCents: 432 },
  { id: 'water', name: 'Вода', type: 'meter', color: '#06b6d4', defaultTariffCents: 0 },
  { id: 'internet', name: 'Інтернет', type: 'fixed', color: '#8b5cf6', defaultTariffCents: 0 },
  { id: 'other', name: 'Інші витрати', type: 'fixed', color: '#64748b', defaultTariffCents: 0 },
]

const initialData = (): AppData => {
  const month = currentMonth()
  return {
    version: 1,
    settings: {
      residents: 3,
      rentCents: 600000,
      startDate: dayjs().format('YYYY-MM-DD'),
      theme: 'light',
      categories: defaultCategories,
    },
    months: [createMonth(month, 600000, defaultCategories, undefined)],
  }
}

function createMonth(
  month: string,
  rentCents: number,
  categories: UtilityCategory[],
  previous?: MonthRecord,
): MonthRecord {
  return {
    month,
    rentCents,
    myRentShareCents: undefined,
    myUtilityShareCents: undefined,
    myUtilitiesPaid: false,
    reportedUtilityTotalCents: undefined,
    entries: categories.map((category) => {
      const old = previous?.entries.find((entry) => entry.categoryId === category.id)
      const base: UtilityEntry = {
        id: `${month}-${category.id}-${crypto.randomUUID()}`,
        categoryId: category.id,
        previousReading: old?.currentReading ?? null,
        currentReading: null,
        tariffCents: old?.tariffCents ?? category.defaultTariffCents,
        calculatedAmountCents: 0,
        manualAmountCents: null,
        date: `${month}-01`,
        comment: '',
      }
      return recalculateEntry(base)
    }),
    payments: [],
  }
}

export const useHousingStore = defineStore('housing', () => {
  const data = ref<AppData>(initialData())
  const selectedMonth = ref(currentMonth())
  const ready = ref(false)
  const readOnly = ref(false)

  const monthsSorted = computed(() =>
    [...data.value.months].sort((a, b) => b.month.localeCompare(a.month)),
  )

  const selected = computed(() =>
    data.value.months.find((month) => month.month === selectedMonth.value),
  )

  const init = async () => {
    const stored = await loadAppData()
    if (stored) data.value = stored
    if (!data.value.months.some((month) => month.month === selectedMonth.value)) {
      selectedMonth.value = monthsSorted.value[0]?.month ?? currentMonth()
    }
    ready.value = true
  }

  watch(data, (value) => void saveAppData(JSON.parse(JSON.stringify(toRaw(value)))), { deep: true })

  const ensureMonth = (month: string): MonthRecord => {
    let monthRecord = data.value.months.find((item) => item.month === month)
    if (monthRecord) return monthRecord
    const sorted = [...data.value.months].sort((a, b) => a.month.localeCompare(b.month))
    const older = sorted.filter((item) => item.month < month).at(-1)
    const nearest = older ?? sorted[0]
    monthRecord = createMonth(
      month,
      nearest?.rentCents ?? data.value.settings.rentCents,
      data.value.settings.categories,
      nearest,
    )
    data.value.months.push(monthRecord)
    return monthRecord
  }

  const setSelectedMonth = (month: string) => {
    if (readOnly.value && !data.value.months.some((item) => item.month === month)) return
    selectedMonth.value = month
    if (!readOnly.value) ensureMonth(month)
  }

  const saveEntry = (month: string, entry: UtilityEntry) => {
    if (readOnly.value) return
    const record = ensureMonth(month)
    const index = record.entries.findIndex((item) => item.id === entry.id)
    const recalculated = recalculateEntry(entry)
    if (index >= 0) record.entries[index] = recalculated
    else record.entries.push(recalculated)
  }

  const deleteEntry = (month: string, entryId: string) => {
    if (readOnly.value) return
    const record = ensureMonth(month)
    record.entries = record.entries.filter((entry) => entry.id !== entryId)
  }

  const savePayment = (month: string, payment: Payment) => {
    if (readOnly.value) return
    const record = ensureMonth(month)
    const index = record.payments.findIndex((item) => item.id === payment.id)
    if (index >= 0) record.payments[index] = payment
    else record.payments.push(payment)
  }

  const deletePayment = (month: string, paymentId: string) => {
    if (readOnly.value) return
    const record = ensureMonth(month)
    record.payments = record.payments.filter((payment) => payment.id !== paymentId)
  }

  const setRent = (month: string, cents: number) => {
    if (readOnly.value) return
    ensureMonth(month).rentCents = cents
  }

  const setMyRentShare = (month: string, cents: number) => {
    if (readOnly.value) return
    ensureMonth(month).myRentShareCents = cents
  }

  const setMyUtilityShare = (month: string, cents: number) => {
    if (readOnly.value) return
    ensureMonth(month).myUtilityShareCents = cents
  }

  const setReportedUtilityTotal = (month: string, cents: number) => {
    if (readOnly.value) return
    ensureMonth(month).reportedUtilityTotalCents = cents
  }

  const addCategory = (category: UtilityCategory) => {
    if (readOnly.value) return
    data.value.settings.categories.push(category)
    data.value.months.forEach((month) => {
      if (!month.entries.some((entry) => entry.categoryId === category.id)) {
        month.entries.push(recalculateEntry({
          id: `${month.month}-${category.id}-${crypto.randomUUID()}`,
          categoryId: category.id,
          previousReading: null,
          currentReading: null,
          tariffCents: category.defaultTariffCents,
          calculatedAmountCents: 0,
          manualAmountCents: null,
          date: `${month.month}-01`,
          comment: '',
        }))
      }
    })
  }

  const deleteCategory = (categoryId: string) => {
    if (readOnly.value) return
    data.value.settings.categories =
      data.value.settings.categories.filter((category) => category.id !== categoryId)
    data.value.months.forEach((month) => {
      month.entries = month.entries.filter((entry) => entry.categoryId !== categoryId)
    })
  }

  const replaceData = (next: AppData) => {
    data.value = next
    if (!data.value.months.some((month) => month.month === selectedMonth.value)) {
      selectedMonth.value = [...data.value.months]
        .sort((a, b) => b.month.localeCompare(a.month))[0]?.month ?? currentMonth()
    }
  }

  const setReadOnly = (value: boolean) => {
    readOnly.value = value
  }

  return {
    data,
    selectedMonth,
    ready,
    readOnly,
    monthsSorted,
    selected,
    init,
    ensureMonth,
    setSelectedMonth,
    saveEntry,
    deleteEntry,
    savePayment,
    deletePayment,
    setRent,
    setMyRentShare,
    setMyUtilityShare,
    setReportedUtilityTotal,
    addCategory,
    deleteCategory,
    replaceData,
    setReadOnly,
  }
})
