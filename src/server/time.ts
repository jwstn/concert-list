const berlinDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export const todayInBerlin = (): string => berlinDate.format(new Date())

export const addMonths = (dateIso: string, months: number): string => {
  const [year, month, day] = dateIso.split("-").map(Number)
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1))
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString().slice(0, 10)
}

export const addDays = (dateIso: string, days: number): string => {
  const [year, month, day] = dateIso.split("-").map(Number)
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const daysAgoInstant = (days: number): string =>
  new Date(Date.now() - days * 86_400_000).toISOString()

export const relativeMinutes = (iso: string | null): number | null => {
  if (iso === null) return null
  const parsed = Date.parse(iso)
  return Number.isFinite(parsed) ? Math.floor((Date.now() - parsed) / 60_000) : null
}
