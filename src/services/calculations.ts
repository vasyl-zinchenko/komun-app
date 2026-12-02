import type { AppData, MonthRecord, UtilityEntry } from '../types'

export const entryAmount = (entry: UtilityEntry): number =>
  entry.manualAmountCents ?? entry.calculatedAmountCents

export const recalculateEntry = (entry: UtilityEntry): UtilityEntry => {
  if (entry.previousReading !== null && entry.currentReading !== null) {
    const consumption = Math.max(0, entry.currentReading - entry.previousReading)
    return { ...entry, calculatedAmountCents: Math.round(consumption * entry.tariffCents) }
  }
  return entry
}

export const monthUtilities = (month: MonthRecord): number =>
  month.entries.reduce((sum, entry) => sum + entryAmount(entry), 0)

export const monthMyShare = (month: MonthRecord, residents: number): number =>
  Math.round((monthUtilities(month) + month.rentCents) / residents)

export const monthActualPayments = (month: MonthRecord): number =>
  month.payments.reduce((sum, payment) => sum + payment.amountCents, 0)

export const monthRentShare = (month: MonthRecord, residents: number): number =>
  month.myRentShareCents ?? Math.round(month.rentCents / residents)

export const monthUtilityShare = (month: MonthRecord, residents: number): number =>
  month.myUtilityShareCents ?? Math.round(monthUtilities(month) / residents)

export const monthPaymentsByType = (month: MonthRecord, type: 'rent' | 'utility'): number =>
  month.payments
    .filter((payment) => payment.type === type || (type === 'rent' && payment.category === 'Оренда') || (type === 'utility' && payment.category !== 'Оренда'))
    .reduce((sum, payment) => sum + payment.amountCents, 0)

export const monthHouseCost = (month: MonthRecord): number => monthUtilities(month)

export const monthPersonalCost = (month: MonthRecord): number =>
  month.rentCents + monthUtilities(month)

export const totalStats = (data: AppData) =>
  data.months.reduce(
    (total, month) => ({
      houseUtilitiesCents: total.houseUtilitiesCents + monthUtilities(month),
      myUtilitiesCents: total.myUtilitiesCents + monthUtilityShare(month, data.settings.residents),
      paidCents: total.paidCents + monthActualPayments(month),
      rentCents:
        total.rentCents + monthRentShare(month, data.settings.residents),
      personalCents:
        total.personalCents +
        monthUtilityShare(month, data.settings.residents) +
        monthRentShare(month, data.settings.residents),
    }),
    { houseUtilitiesCents: 0, myUtilitiesCents: 0, paidCents: 0, rentCents: 0, personalCents: 0 },
  )
