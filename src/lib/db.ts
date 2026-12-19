import { Pool, type QueryResultRow } from "pg";
import type {
  EstimationResult,
  SavedScenario,
  ScenarioInput,
} from "@/lib/types";

interface ScenarioRow extends QueryResultRow {
  id: string;
  title: string;
  input_json: ScenarioInput;
  result_json: EstimationResult;
  created_at: Date | string;
}

const CREATE_SCENARIOS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  input_json JSONB NOT NULL,
  result_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
`;

const globalForPg = globalThis as typeof globalThis & {
  __cloudwisePgPool?: Pool;
  __cloudwiseSchemaPromise?: Promise<void>;
};

function shouldUseSsl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get("sslmode");
    if (sslMode === "disable") return false;
    if (sslMode === "require" || sslMode === "verify-full" || sslMode === "verify-ca") {
      return true;
    }
    const host = parsed.hostname.toLowerCase();
    return host !== "localhost" && host !== "127.0.0.1" && host !== "::1";
  } catch {
    return false;
  }
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Returns a singleton Postgres/Neon connection pool using DATABASE_URL.
 * Fails lazily when called rather than at module import time so builds stay green.
 */
export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Set DATABASE_URL in your environment to use Postgres persistence."
    );
  }

  if (!globalForPg.__cloudwisePgPool) {
    globalForPg.__cloudwisePgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: shouldUseSsl(connectionString)
        ? { rejectUnauthorized: false }
        : undefined,
    });
  }

  return globalForPg.__cloudwisePgPool;
}

/**
 * Idempotently creates the scenarios table if it does not exist.
 */
export async function ensureSchema(): Promise<void> {
  if (!globalForPg.__cloudwiseSchemaPromise) {
    const pool = getPool();
    globalForPg.__cloudwiseSchemaPromise = pool
      .query(CREATE_SCENARIOS_TABLE_SQL)
      .then(() => undefined)
      .catch((error) => {
        // Allow subsequent calls to retry after transient connectivity issues.
        globalForPg.__cloudwiseSchemaPromise = undefined;
        throw error;
      });
  }

  await globalForPg.__cloudwiseSchemaPromise;
}

function mapRow(row: ScenarioRow): SavedScenario {
  return {
    id: row.id,
    title: row.title,
    input: row.input_json,
    result: row.result_json,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

export async function saveScenario(params: {
  id: string;
  title: string;
  input: ScenarioInput;
  result: EstimationResult;
}): Promise<SavedScenario> {
  await ensureSchema();
  const pool = getPool();

  const { rows } = await pool.query<ScenarioRow>(
    `
      INSERT INTO scenarios (id, title, input_json, result_json)
      VALUES ($1, $2, $3::jsonb, $4::jsonb)
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        input_json = EXCLUDED.input_json,
        result_json = EXCLUDED.result_json
      RETURNING id, title, input_json, result_json, created_at;
    `,
    [
      params.id,
      params.title,
      JSON.stringify(params.input),
      JSON.stringify(params.result),
    ]
  );

  return mapRow(rows[0]);
}

export async function listScenarios(limit = 50): Promise<SavedScenario[]> {
  await ensureSchema();
  const pool = getPool();
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));

  const { rows } = await pool.query<ScenarioRow>(
    `
      SELECT id, title, input_json, result_json, created_at
      FROM scenarios
      ORDER BY created_at DESC
      LIMIT $1;
    `,
    [safeLimit]
  );

  return rows.map(mapRow);
}

export async function getScenarioById(id: string): Promise<SavedScenario | null> {
  await ensureSchema();
  const pool = getPool();

  const { rows } = await pool.query<ScenarioRow>(
    `
      SELECT id, title, input_json, result_json, created_at
      FROM scenarios
      WHERE id = $1
      LIMIT 1;
    `,
    [id]
  );

  return rows.length > 0 ? mapRow(rows[0]) : null;
}

export async function deleteScenario(id: string): Promise<boolean> {
  await ensureSchema();
  const pool = getPool();

  const result = await pool.query(
    `DELETE FROM scenarios WHERE id = $1;`,
    [id]
  );

  return (result.rowCount ?? 0) > 0;
}
