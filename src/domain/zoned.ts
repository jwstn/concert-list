const formatterFor = (timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

const part = (parts: Intl.DateTimeFormatPart[], type: string): number =>
  Number(parts.find((entry) => entry.type === type)?.value ?? 0)

/**
 * Converts a wall-clock date/time in a time zone to an ISO instant. Used only
 * when the source omits a `dateTime`.
 */
export const zonedDateTimeToIso = (
  localDate: string,
  localTime: string,
  timeZone = "Europe/Berlin",
): string => {
  const [year, month, day] = localDate.split("-").map(Number)
  const [hour, minute] = localTime.split(":").map(Number)
  const utcGuess = Date.UTC(year!, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0)
  const parts = formatterFor(timeZone).formatToParts(new Date(utcGuess))
  const asUtc = Date.UTC(
    part(parts, "year"),
    part(parts, "month") - 1,
    part(parts, "day"),
    part(parts, "hour") % 24,
    part(parts, "minute"),
  )
  return new Date(utcGuess - (asUtc - utcGuess)).toISOString()
}

export const localTimeFromIso = (iso: string, timeZone = "Europe/Berlin"): string | null => {
  const parsed = new Date(iso)
  if (!Number.isFinite(parsed.getTime())) return null
  const parts = formatterFor(timeZone).formatToParts(parsed)
  return `${String(part(parts, "hour") % 24).padStart(2, "0")}:${String(part(parts, "minute")).padStart(2, "0")}`
}
