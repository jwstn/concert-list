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

export const monthBuckets = (
  from: string,
  to: string,
): ReadonlyArray<{ from: string; to: string }> => {
  const buckets: Array<{ from: string; to: string }> = []
  const [startYear, startMonth] = from.split("-").map(Number)
  const [endYear, endMonth] = to.split("-").map(Number)
  let year = startYear!
  let month = startMonth!
  while (year < endYear! || (year === endYear! && month <= endMonth!)) {
    const first = `${year}-${String(month).padStart(2, "0")}-01`
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    const last = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`
    buckets.push({
      from: first < from ? from : first,
      to: last > to ? to : last,
    })
    month += 1
    if (month === 13) {
      month = 1
      year += 1
    }
  }
  return buckets
}

export const daysAgoInstant = (days: number): string =>
  new Date(Date.now() - days * 86_400_000).toISOString()
