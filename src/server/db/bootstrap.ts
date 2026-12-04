import { copyFileSync, existsSync, mkdirSync, renameSync, statSync } from "node:fs"
import { dirname } from "node:path"
import { DatabaseSync } from "node:sqlite"

export interface DatabasePreparation {
  readonly path: string
  readonly reset: boolean
}

/**
 * Creates the data directory and verifies the SQLite file before the Effect
 * layer opens it. A corrupt file is renamed, never silently reused.
 */
export const prepareDatabase = (path: string): DatabasePreparation => {
  mkdirSync(dirname(path), { recursive: true })
  if (!existsSync(path) || statSync(path).size === 0) {
    return { path, reset: false }
  }

  try {
    const db = new DatabaseSync(path)
    const row = db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined
    db.close()
    if (row?.integrity_check === "ok") {
      const backup = `${path}.backup`
      if (!existsSync(backup)) {
        try {
          copyFileSync(path, backup)
        } catch {
          // A backup is best-effort; never block startup on it.
        }
      }
      return { path, reset: false }
    }
    throw new Error(`integrity_check returned ${row?.integrity_check ?? "nothing"}`)
  } catch {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    renameSync(path, `${path}.corrupt-${stamp}`)
    return { path, reset: true }
  }
}
