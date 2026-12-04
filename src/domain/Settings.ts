import { Schema } from "effect"
import { DEFAULT_CITY_ID } from "./cities.ts"

export class Settings extends Schema.Class<Settings>("Settings")({
  cityId: Schema.String,
  radiusKm: Schema.Number,
}) {}

export const defaultSettings = (): Settings =>
  new Settings({ cityId: DEFAULT_CITY_ID, radiusKm: 100 })

export const isValidRadius = (value: number): boolean =>
  Number.isFinite(value) && value >= 10 && value <= 250 && value % 10 === 0
