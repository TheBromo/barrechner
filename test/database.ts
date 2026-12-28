import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { DatabaseError, type Query } from "@/lib/db";

/** An in-memory Postgres with the real migrations, offering the same functions as `@/lib/db`. */
export async function testDatabase() {
  const database = new PGlite();
  for (const name of (await readdir("migrations")).sort()) await database.exec(await readFile(`migrations/${name}`, "utf8"));
  const run = (client: { query: PGlite["query"] }): Query => async <T>(text: string, values?: unknown[]) => {
    try {
      // Rows are converted by PGlite the same way as by `pg`.
      return (await client.query<T>(text, values as never[])).rows;
    } catch (error) {
      throw new DatabaseError(error);
    }
  };
  return {
    DatabaseError,
    query: run(database),
    transaction: <T>(work: (query: Query) => Promise<T>) => database.transaction((tx) => work(run(tx as unknown as PGlite))) as Promise<T>,
  };
}
