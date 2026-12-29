const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/

function localDate(year: number, month: number, day: number): Date {
  const date = new Date(0)
  date.setHours(12, 0, 0, 0)
  date.setFullYear(year, month, day)
  return date
}

export function dateKey(date: Date): string {
  const year = date.getFullYear()
  if (!Number.isInteger(year) || year < 0 || year > 9999) {
    throw new RangeError('Date is outside the supported range')
  }
  const month = date.getMonth() + 1
  const day = date.getDate()
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function todayKey(now = new Date()): string {
  return dateKey(now)
}

function readDateKey(value: string): Date | undefined {
  if (value.length !== 10) return
  const parts = DATE_PATTERN.exec(value)
  if (!parts) return
  const year = Number(parts[1])
  const month = Number(parts[2]) - 1
  const day = Number(parts[3])
  const check = new Date(0)
  check.setUTCFullYear(year, month, day)
  if (check.getUTCFullYear() === year && check.getUTCMonth() === month && check.getUTCDate() === day) {
    return localDate(year, month, day)
  }
}

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && readDateKey(value) !== undefined
}

export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && value.length === 7 && MONTH_PATTERN.test(value)
}

export function parseDateKey(key: string): Date {
  const date = readDateKey(key)
  if (!date) throw new RangeError('Invalid date key')
  return date
}

export function monthKey(date: string): string {
  return date.slice(0, 7)
}

export function addDays(key: string, days: number): string {
  const date = parseDateKey(key)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}

export function addMonths(key: string, months: number): string {
  const date = parseDateKey(key.length === 7 ? `${key}-01` : key)
  const month = date.getMonth() + months
  const lastDay = localDate(date.getFullYear(), month + 1, 0).getDate()
  return dateKey(localDate(date.getFullYear(), month, Math.min(date.getDate(), lastDay)))
}

export function weekDates(key: string): string[] {
  const weekday = parseDateKey(key).getDay()
  return Array.from({ length: 7 }, (_, day) => addDays(key, day - weekday))
}

// Preserve the month and day even on non-leap years so the diary can mark
// unavailable February 29 slots without substituting a different date.
export function fiveYears(date: string): string[] {
  const end = parseDateKey(date).getFullYear()
  const first = Math.max(1, end - 4)
  return Array.from({ length: end - first + 1 }, (_, i) => String(first + i).padStart(4, '0') + date.slice(4))
}

// Day keys inside a single month, without the leading and trailing calendar cells.
export function monthDays(month: string) {
  const end = localDate(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
  return Array.from({ length: end }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'))
}

export function monthDates(dateOrMonth: string): string[] {
  const first = `${monthKey(dateOrMonth)}-01`
  const start = parseDateKey(first)
  const previousDays = start.getDay()
  const days = localDate(start.getFullYear(), start.getMonth() + 1, 0).getDate()
  const cells = Math.ceil((previousDays + days) / 7) * 7
  return Array.from({ length: cells }, (_, day) => addDays(first, day - previousDays))
}

export function selectMonthDate(dateOrMonth: string, entryDates: Iterable<string>, through?: string): string {
  const month = monthKey(dateOrMonth)
  let selected = `${month}-01`
  for (const date of entryDates) {
    if (monthKey(date) === month && date > selected && (through === undefined || date <= through)) {
      selected = date
    }
  }
  return selected
}
