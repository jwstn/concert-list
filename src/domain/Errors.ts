import { Schema } from "effect"

export class BadRequest extends Schema.TaggedError<BadRequest>()(
  "BadRequest",
  { message: Schema.String },
  { httpApiStatus: 400 },
) {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  { message: Schema.String },
  { httpApiStatus: 401 },
) {}

export class NeedsReauth extends Schema.TaggedError<NeedsReauth>()(
  "NeedsReauth",
  { message: Schema.String },
  { httpApiStatus: 401 },
) {}

export class NotFound extends Schema.TaggedError<NotFound>()(
  "NotFound",
  { message: Schema.String },
  { httpApiStatus: 404 },
) {}

export class Conflict extends Schema.TaggedError<Conflict>()(
  "Conflict",
  { message: Schema.String },
  { httpApiStatus: 409 },
) {}

export class Upstream extends Schema.TaggedError<Upstream>()(
  "Upstream",
  { message: Schema.String },
  { httpApiStatus: 502 },
) {}

export class DatabaseCorrupt extends Schema.TaggedError<DatabaseCorrupt>()(
  "DatabaseCorrupt",
  { message: Schema.String },
  { httpApiStatus: 500 },
) {}

export const ApiError = Schema.Union([
  BadRequest,
  Unauthorized,
  NeedsReauth,
  NotFound,
  Conflict,
  Upstream,
  DatabaseCorrupt,
])
export type ApiError = typeof ApiError.Type
