export class SpotifyError extends Error {
  readonly status: number
  readonly retryAfter: number | null

  constructor(message: string, status = 0, retryAfter: number | null = null) {
    super(message)
    this.name = "SpotifyError"
    this.status = status
    this.retryAfter = retryAfter
  }
}

export class SourceError extends Error {
  readonly status: number
  readonly retryAfter: number | null

  constructor(message: string, status = 0, retryAfter: number | null = null) {
    super(message)
    this.name = "SourceError"
    this.status = status
    this.retryAfter = retryAfter
  }
}
