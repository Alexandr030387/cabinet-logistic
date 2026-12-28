import pg from "pg";

const { Pool } = pg;

const pool = new Pool({
  connectionString:
    process.env["DATABASE_URL"] ??
    "postgresql://logistic:logistic@127.0.0.1:5433/logistic",
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

export async function withClient<T>(
  operation: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    return await operation(client);
  } finally {
    client.release();
  }
}

export default pool;
