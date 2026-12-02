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
