import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-node"
import { Layer } from "effect"
import { migration } from "./migrations.ts"

export const databasePath = process.env["DATABASE_PATH"] ?? "data/concert-list.sqlite"

export const makeDbLive = (filename: string) =>
  SqliteMigrator.layer({
    loader: SqliteMigrator.fromRecord({
      "0001_init": migration,
    }),
  }).pipe(
    Layer.provideMerge(
      SqliteClient.layer({
        filename,
        busyTimeout: "5 seconds",
      }),
    ),
  )

export const DbLive = makeDbLive(databasePath)
