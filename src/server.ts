import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { withClient } from "./lib/database";
import { deleteCache, readCache, writeCache } from "./lib/cache";
import { initialJobs, initialTrucks } from "./lib/mockData";
import type { Job, Truck } from "./lib/dispatchTypes";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntry: ServerEntry | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (serverEntry) return serverEntry;
  const module = await import("@tanstack/react-start/server-entry");
  serverEntry = (module.default ?? module) as ServerEntry;
  return serverEntry;
}

function formatDatabaseDate(value: unknown): string {
  if (typeof value === "string") {
    const isoDate = value.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (isoDate) return isoDate;
  }

  if (value instanceof Date) {
    return [
      value.getUTCFullYear(),
      String(value.getUTCMonth() + 1).padStart(2, "0"),
      String(value.getUTCDate()).padStart(2, "0"),
    ].join("-");
  }

  return String(value).slice(0, 10);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function ensureSchema(): Promise<void> {
  await withClient(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS dispatch_trucks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        truck_number INTEGER NOT NULL,
        daily_capacity_hours NUMERIC NOT NULL,
        max_load_units INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('Available', 'Off duty'))
      );
      CREATE TABLE IF NOT EXISTS dispatch_jobs (
        id TEXT PRIMARY KEY,
        client_name TEXT NOT NULL,
        address TEXT NOT NULL,
        city TEXT NOT NULL,
        lat DOUBLE PRECISION NOT NULL,
        lng DOUBLE PRECISION NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('Installation', 'Delivery', 'Service')),
        estimated_man_hours NUMERIC NOT NULL,
        load_units INTEGER NOT NULL,
        scheduled_date DATE NOT NULL,
        assigned_truck_id TEXT REFERENCES dispatch_trucks(id) ON DELETE SET NULL,
        sequence_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('Unassigned', 'Scheduled', 'Loaded', 'En Route', 'In Progress', 'Completed')),
        notes TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS dispatch_jobs_scheduled_date_idx
        ON dispatch_jobs (scheduled_date);
    `);
  });
}

async function seedTrucks(): Promise<void> {
  await withClient(async (client) => {
    await client.query("BEGIN");
    try {
      for (const truck of initialTrucks) {
        await client.query(
          `INSERT INTO dispatch_trucks
            (id, name, truck_number, daily_capacity_hours, max_load_units, status)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [truck.id, truck.name, truck.truckNumber, truck.dailyCapacityHours, truck.maxLoadUnits, truck.status],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

async function seedDemoJobs(date: string): Promise<void> {
  await withClient(async (client) => {
    const count = await client.query(
      "SELECT COUNT(*)::int AS count FROM dispatch_jobs WHERE scheduled_date = $1",
      [date],
    );

    if (count.rows[0]?.count > 0) return;

    await client.query("BEGIN");
    try {
      for (const job of initialJobs) {
        await client.query(
          `INSERT INTO dispatch_jobs
            (id, client_name, address, city, lat, lng, type, estimated_man_hours,
             load_units, scheduled_date, assigned_truck_id, sequence_order, status, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           ON CONFLICT (id) DO UPDATE SET
             scheduled_date = EXCLUDED.scheduled_date,
             assigned_truck_id = EXCLUDED.assigned_truck_id,
             sequence_order = EXCLUDED.sequence_order,
             status = EXCLUDED.status,
             notes = EXCLUDED.notes`,
          [
            job.id,
            job.clientName,
            job.address,
            job.city,
            job.lat,
            job.lng,
            job.type,
            job.estimatedManHours,
            job.loadUnits,
            date,
            job.assignedTruckId,
            job.sequenceOrder,
            job.status,
            job.notes,
          ],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

async function getDispatch(date: string): Promise<{ jobs: Job[]; trucks: Truck[] }> {
  await ensureSchema();
  await seedTrucks();
  await seedDemoJobs(date);

  return withClient(async (client) => {
    const truckRows = await client.query(`
      SELECT id, name, truck_number, daily_capacity_hours, max_load_units, status
      FROM dispatch_trucks
      ORDER BY truck_number
    `);
    const jobRows = await client.query(`
      SELECT id, client_name, address, city, lat, lng, type, estimated_man_hours,
             load_units, scheduled_date, assigned_truck_id, sequence_order, status, notes
      FROM dispatch_jobs
      WHERE scheduled_date = $1
      ORDER BY id
    `, [date]);

    const trucks: Truck[] = truckRows.rows.map((row: Record<string, unknown>) => ({
      id: String(row["id"]),
      name: String(row["name"]),
      truckNumber: Number(row["truck_number"]),
      dailyCapacityHours: Number(row["daily_capacity_hours"]),
      maxLoadUnits: Number(row["max_load_units"]),
      status: row["status"] as Truck["status"],
    }));

    const jobs: Job[] = jobRows.rows.map((row: Record<string, unknown>) => ({
      id: String(row["id"]),
      clientName: String(row["client_name"]),
      address: String(row["address"]),
      city: String(row["city"]),
      lat: Number(row["lat"]),
      lng: Number(row["lng"]),
      type: row["type"] as Job["type"],
      estimatedManHours: Number(row["estimated_man_hours"]),
      loadUnits: Number(row["load_units"]),
      scheduledDate: formatDatabaseDate(row["scheduled_date"]),
      assignedTruckId: row["assigned_truck_id"] as string | null,
      sequenceOrder: Number(row["sequence_order"]),
      status: row["status"] as Job["status"],
      notes: String(row["notes"]),
    }));

    return { jobs, trucks };
  });
}

async function saveDispatch(date: string, jobs: Job[], trucks: Truck[]): Promise<void> {
  await ensureSchema();

  await withClient(async (client) => {
    await client.query("BEGIN");
    try {
      for (const truck of trucks) {
        await client.query(
          `INSERT INTO dispatch_trucks
            (id, name, truck_number, daily_capacity_hours, max_load_units, status)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             truck_number = EXCLUDED.truck_number,
             daily_capacity_hours = EXCLUDED.daily_capacity_hours,
             max_load_units = EXCLUDED.max_load_units,
             status = EXCLUDED.status`,
          [truck.id, truck.name, truck.truckNumber, truck.dailyCapacityHours, truck.maxLoadUnits, truck.status],
        );
      }

      await client.query("DELETE FROM dispatch_jobs WHERE scheduled_date = $1", [date]);

      for (const job of jobs) {
        await client.query(
          `INSERT INTO dispatch_jobs
            (id, client_name, address, city, lat, lng, type, estimated_man_hours,
             load_units, scheduled_date, assigned_truck_id, sequence_order, status, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           ON CONFLICT (id) DO UPDATE SET
             client_name = EXCLUDED.client_name,
             address = EXCLUDED.address,
             city = EXCLUDED.city,
             lat = EXCLUDED.lat,
             lng = EXCLUDED.lng,
             type = EXCLUDED.type,
             estimated_man_hours = EXCLUDED.estimated_man_hours,
             load_units = EXCLUDED.load_units,
             scheduled_date = EXCLUDED.scheduled_date,
             assigned_truck_id = EXCLUDED.assigned_truck_id,
             sequence_order = EXCLUDED.sequence_order,
             status = EXCLUDED.status,
             notes = EXCLUDED.notes`,
          [
            job.id,
            job.clientName,
            job.address,
            job.city,
            job.lat,
            job.lng,
            job.type,
            job.estimatedManHours,
            job.loadUnits,
            date,
            job.assignedTruckId,
            job.sequenceOrder,
            job.status,
            job.notes,
          ],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

async function handleDispatchApi(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/dispatch")) return null;

  try {
    const date = url.searchParams.get("date") ?? "2026-12-28";

    if (request.method === "GET") {
      const cacheKey = `dispatch:${date}`;
      const cached = await readCache(cacheKey);
      if (cached) return json(JSON.parse(cached));

      const dispatch = await getDispatch(date);
      await writeCache(cacheKey, JSON.stringify(dispatch));
      return json(dispatch);
    }

    if (request.method === "PUT") {
      const body = await request.json() as { jobs: Job[]; trucks: Truck[] };
      await saveDispatch(date, body.jobs ?? [], body.trucks ?? []);
      await deleteCache(`dispatch:${date}`);
      return json({ saved: true });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Dispatch storage failed" }, 500);
  }
}

async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error("h3 swallowed SSR error"));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const apiResponse = await handleDispatchApi(request);
      if (apiResponse) return apiResponse;

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
