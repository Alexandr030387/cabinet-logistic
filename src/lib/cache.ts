import Redis from "ioredis";

let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (redis) return redis;

  const url = process.env["REDIS_URL"];
  if (!url && process.env["NODE_ENV"] === "production") return null;

  redis = new Redis(url ?? "redis://127.0.0.1:6380", {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  redis.on("error", () => {
    // PostgreSQL remains authoritative if Redis is unavailable.
  });
  return redis;
}

export async function readCache(key: string): Promise<string | null> {
  const client = getRedis();
  if (!client) return null;
  try {
    await client.connect().catch(() => undefined);
    return await client.get(key);
  } catch {
    return null;
  }
}

export async function writeCache(key: string, value: string): Promise<void> {
  const client = getRedis();
  if (!client) return;
  try {
    await client.connect().catch(() => undefined);
    await client.set(key, value, "EX", 60);
  } catch {
    // Cache failures must not affect dispatch operations.
  }
}

export async function deleteCache(key: string): Promise<void> {
  const client = getRedis();
  if (!client) return;
  try {
    await client.connect().catch(() => undefined);
    await client.del(key);
  } catch {
    // Cache failures must not affect dispatch operations.
  }
}
