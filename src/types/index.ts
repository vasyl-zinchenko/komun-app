export type CalculationType = 'meter' | 'fixed'

export interface UtilityCategory {
  id: string
  name: string
  type: CalculationType
  color: string
  defaultTariffCents: number
}

export interface UtilityEntry {
  id: string
  categoryId: string
  previousReading: number | null
  currentReading: number | null
  tariffCents: number
  calculatedAmountCents: number
  manualAmountCents: number | null
  date: string
  comment: string
}

export interface Payment {
  id: string
  amountCents: number
  date: string
  type: 'rent' | 'utility'
  category: string
  comment: string
}

export interface Resident {
  id: string
  name: string
}

export interface MonthRecord {
  month: string
  rentCents: number
  rentSharesCents?: Record<string, number>
  utilitySharesCents?: Record<string, number>
  myRentShareCents?: number
  myUtilityShareCents?: number
  myUtilitiesPaid?: boolean
  reportedUtilityTotalCents?: number
  entries: UtilityEntry[]
  payments: Payment[]
}

export interface AppSettings {
  residents: number
  residentList: Resident[]
  rentCents: number
  startDate: string
  theme: 'light' | 'dark'
  categories: UtilityCategory[]
}

export interface AppData {
  version: 1
  settings: AppSettings
  months: MonthRecord[]
}
