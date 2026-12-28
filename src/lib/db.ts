import "server-only";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, type QueryResultRow } from "pg";

type Row = QueryResultRow;
type Client = { query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }> };

/** Runs one statement and returns its rows. */
export type Query = <T extends Row = Row>(text: string, values?: unknown[]) => Promise<T[]>;

/** Keeps driver messages apart from our own `Error`s, whose text is shown to users. */
export class DatabaseError extends Error {
  readonly code?: string;
  readonly constraint?: string;

  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "Datenbankfehler", { cause });
    this.name = "DatabaseError";
    const { code, constraint } = (cause ?? {}) as { code?: string; constraint?: string };
    this.code = code;
    this.constraint = constraint;
  }
}

let pool: Pool | undefined;

function getPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new DatabaseError(new Error("DATABASE_URL fehlt. Siehe .env.example."));
  pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  // An idle connection the database closed must not crash the process; the pool opens a new one.
  pool.on("error", () => {});
  // Closes idle connections before Vercel suspends the function.
  attachDatabasePool(pool);
  return pool;
}

/** Runs a statement and records its duration. Only the text with its placeholders is recorded, never the values. */
async function run<T extends Row>(client: Client, text: string, values?: unknown[]): Promise<T[]> {
  const attributes = { "db.system.name": "postgresql", "db.query.text": text };
  return trace.getTracer("barrechner").startActiveSpan(`db ${text.trim().split(/\s+/, 1)[0]}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
    try {
      return (await client.query(text, values)).rows as T[];
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw new DatabaseError(error);
    } finally {
      span.end();
    }
  });
}

export const query: Query = (text, values) => run(getPool(), text, values);

/** Commits when `work` resolves and rolls back when it throws. */
export async function transaction<T>(work: (query: Query) => Promise<T>): Promise<T> {
  const client = await getPool().connect().catch((error) => { throw new DatabaseError(error); });
  let broken = false;
  try {
    await run(client, "begin");
    const result = await work((text, values) => run(client, text, values));
    await run(client, "commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => { broken = true; });
    throw error;
  } finally {
    client.release(broken);
  }
}
