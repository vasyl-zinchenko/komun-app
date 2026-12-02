export const uah = (cents: number): string =>
  new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency: 'UAH',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)

export const inputToCents = (value: number | string): number =>
  Math.round(Number(value || 0) * 100)

export const centsToInput = (cents: number): number => cents / 100
