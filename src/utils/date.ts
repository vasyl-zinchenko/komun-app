import dayjs from 'dayjs'
import 'dayjs/locale/uk'

dayjs.locale('uk')

export const currentMonth = (): string => dayjs().format('YYYY-MM')
export const monthLabel = (month: string): string =>
  dayjs(`${month}-01`).format('MMMM YYYY')
export const previousMonth = (month: string): string =>
  dayjs(`${month}-01`).subtract(1, 'month').format('YYYY-MM')
export const nextMonth = (month: string): string =>
  dayjs(`${month}-01`).add(1, 'month').format('YYYY-MM')

export const dateStringToDate = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, month, day)
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? date
    : null
}

export const datePickerValueToString = (
  value: Date | Array<Date | null> | null | undefined,
): string => {
  const date = Array.isArray(value) ? value[0] : value
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
