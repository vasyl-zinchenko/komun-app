import type { AppData } from '../types'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const validateAppData = (value: unknown): value is AppData => {
  if (!isObject(value) || value.version !== 1) return false
  if (!isObject(value.settings) || !Array.isArray(value.settings.categories)) return false
  if (!Array.isArray(value.months)) return false
  if (
    typeof value.settings.residents !== 'number' ||
    typeof value.settings.rentCents !== 'number' ||
    typeof value.settings.startDate !== 'string'
  )
    return false
  if (
    'residentList' in value.settings &&
    (!Array.isArray(value.settings.residentList) ||
      !value.settings.residentList.every((resident) =>
        isObject(resident) &&
        typeof resident.id === 'string' &&
        typeof resident.name === 'string',
      ))
  )
    return false
  return value.settings.categories.every((category) =>
    isObject(category) &&
    typeof category.id === 'string' &&
    typeof category.name === 'string' &&
    (category.type === 'meter' || category.type === 'fixed') &&
    typeof category.defaultTariffCents === 'number',
  ) && value.months.every((month) =>
    isObject(month) &&
    typeof month.month === 'string' &&
    typeof month.rentCents === 'number' &&
    (!('rentSharesCents' in month) || isObject(month.rentSharesCents)) &&
    (!('utilitySharesCents' in month) || isObject(month.utilitySharesCents)) &&
    (!('myUtilitiesPaid' in month) || typeof month.myUtilitiesPaid === 'boolean') &&
    Array.isArray(month.entries) &&
    Array.isArray(month.payments),
  )
}

export const exportJson = (data: AppData): void => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `комуналка-${new Date().toISOString().slice(0, 10)}.json`)
}

export const exportHistoryCsv = (_data: AppData, rows: Array<Record<string, string>>): void => {
  const header = ['Місяць', 'Загальні витрати будинку', 'Моя частка', 'Мої платежі', 'Оренда', 'Особисті витрати']
  const csv = [header, ...rows.map((row) => [
    row.month,
    row.house,
    row.share,
    row.paid,
    row.rent,
    row.personal,
  ])].map((line) => line.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n')
  downloadBlob(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), 'історія-витрат.csv')
}

export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
