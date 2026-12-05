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

const defaultResidentShare = (totalCents: number, residents: number, index: number): number => {
  const count = Math.max(1, residents)
  const base = Math.floor(totalCents / count)
  return base + (index < totalCents % count ? 1 : 0)
}

export const monthRentShare = (
  month: MonthRecord,
  residents: number,
  residentId?: string,
  index = 0,
): number => {
  if (residentId) {
    return month.rentSharesCents?.[residentId] ??
      (index === 0 && month.myRentShareCents !== undefined
        ? month.myRentShareCents
        : defaultResidentShare(month.rentCents, residents, index))
  }
  return month.myRentShareCents ?? defaultResidentShare(month.rentCents, residents, 0)
}

export const monthUtilityShare = (
  month: MonthRecord,
  residents: number,
  residentId?: string,
  index = 0,
): number => {
  const total = monthUtilities(month)
  if (residentId) {
    return month.utilitySharesCents?.[residentId] ??
      (index === 0 && month.myUtilityShareCents !== undefined
        ? month.myUtilityShareCents
        : defaultResidentShare(total, residents, index))
  }
  return month.myUtilityShareCents ?? defaultResidentShare(total, residents, 0)
}

export const monthPaymentsByType = (
  month: MonthRecord,
  type: 'rent' | 'utility',
  _residents: number,
): number => {
  const recordedPayments = month.payments
    .filter((payment) => payment.type === type || (type === 'rent' && payment.category === 'Оренда') || (type === 'utility' && payment.category !== 'Оренда'))
    .reduce((sum, payment) => sum + payment.amountCents, 0)

  return recordedPayments
}

export const monthActualPayments = (month: MonthRecord, residents: number): number =>
  monthPaymentsByType(month, 'rent', residents) +
  monthPaymentsByType(month, 'utility', residents)

export const monthHouseCost = (month: MonthRecord): number => monthUtilities(month)

export const monthPersonalCost = (month: MonthRecord): number =>
  month.rentCents + monthUtilities(month)

export const totalStats = (data: AppData) =>
  data.months.reduce(
    (total, month) => ({
      houseUtilitiesCents: total.houseUtilitiesCents + monthUtilities(month),
      myUtilitiesCents: total.myUtilitiesCents + monthUtilityShare(month, data.settings.residents, data.settings.residentList[0]?.id),
      paidCents: total.paidCents + monthActualPayments(month, data.settings.residents),
      utilityPaidCents: total.utilityPaidCents + monthPaymentsByType(month, 'utility', data.settings.residents),
      houseRentCents: total.houseRentCents + month.rentCents,
      myRentShareCents: total.myRentShareCents + monthRentShare(month, data.settings.residents, data.settings.residentList[0]?.id),
      rentPaidCents: total.rentPaidCents + monthPaymentsByType(month, 'rent', data.settings.residents),
      rentCents:
        total.rentCents + monthRentShare(month, data.settings.residents, data.settings.residentList[0]?.id),
      personalCents:
        total.personalCents +
        monthUtilityShare(month, data.settings.residents, data.settings.residentList[0]?.id) +
        monthRentShare(month, data.settings.residents, data.settings.residentList[0]?.id),
    }),
    {
      houseUtilitiesCents: 0,
      myUtilitiesCents: 0,
      paidCents: 0,
      utilityPaidCents: 0,
      houseRentCents: 0,
      myRentShareCents: 0,
      rentPaidCents: 0,
      rentCents: 0,
      personalCents: 0,
    },
  )
