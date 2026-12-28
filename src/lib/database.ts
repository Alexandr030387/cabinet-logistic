import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { initialJobs, initialTrucks } from "./mockData";
import type { Job, Truck } from "./dispatchTypes";

const databasePath =
  process.env["SQLITE_PATH"] ?? join(process.cwd(), "data", "cabinet-logistic.sqlite");

mkdirSync(dirname(databasePath), { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec("PRAGMA journal_mode = WAL");
database.exec("PRAGMA foreign_keys = ON");

database.exec(`
  CREATE TABLE IF NOT EXISTS dispatch_trucks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    truck_number INTEGER NOT NULL,
    daily_capacity_hours REAL NOT NULL,
    max_load_units INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Available', 'Off duty'))
  );

  CREATE TABLE IF NOT EXISTS dispatch_jobs (
    id TEXT PRIMARY KEY,
    client_name TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('Installation', 'Delivery', 'Service')),
    estimated_man_hours REAL NOT NULL,
    load_units INTEGER NOT NULL,
    scheduled_date TEXT NOT NULL,
    assigned_truck_id TEXT REFERENCES dispatch_trucks(id) ON DELETE SET NULL,
    sequence_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (
      status IN ('Unassigned', 'Scheduled', 'Loaded', 'En Route', 'In Progress', 'Completed')
    ),
    notes TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS dispatch_jobs_scheduled_date_idx
    ON dispatch_jobs (scheduled_date);
`);

function seedTrucks(): void {
  const insert = database.prepare(`
    INSERT INTO dispatch_trucks
      (id, name, truck_number, daily_capacity_hours, max_load_units, status)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);

  transaction(() => {
    for (const truck of initialTrucks) {
      insert.run(
        truck.id,
        truck.name,
        truck.truckNumber,
        truck.dailyCapacityHours,
        truck.maxLoadUnits,
        truck.status,
      );
    }
  });

}

function seedJobs(date: string): void {
  const count = database
    .prepare("SELECT COUNT(*) AS count FROM dispatch_jobs WHERE scheduled_date = ?")
    .get(date) as { count: number };

  if (count.count > 0) return;

  const insert = database.prepare(`
    INSERT INTO dispatch_jobs
      (id, client_name, address, city, lat, lng, type, estimated_man_hours,
       load_units, scheduled_date, assigned_truck_id, sequence_order, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  transaction(() => {
    for (const job of initialJobs) {
      insert.run(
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
      );
    }
  });

}

function transaction(operation: () => void): void {
  database.exec("BEGIN");
  try {
    operation();
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function getDispatch(date: string): { jobs: Job[]; trucks: Truck[] } {
  seedTrucks();
  seedJobs(date);

  const truckRows = database
    .prepare(`
      SELECT id, name, truck_number, daily_capacity_hours, max_load_units, status
      FROM dispatch_trucks
      ORDER BY truck_number
    `)
    .all() as Array<Record<string, unknown>>;

  const jobRows = database
    .prepare(`
      SELECT id, client_name, address, city, lat, lng, type, estimated_man_hours,
             load_units, scheduled_date, assigned_truck_id, sequence_order, status, notes
      FROM dispatch_jobs
      WHERE scheduled_date = ?
      ORDER BY id
    `)
    .all(date) as Array<Record<string, unknown>>;

  const trucks: Truck[] = truckRows.map((row) => ({
    id: String(row["id"]),
    name: String(row["name"]),
    truckNumber: Number(row["truck_number"]),
    dailyCapacityHours: Number(row["daily_capacity_hours"]),
    maxLoadUnits: Number(row["max_load_units"]),
    status: row["status"] as Truck["status"],
  }));

  const jobs: Job[] = jobRows.map((row) => ({
    id: String(row["id"]),
    clientName: String(row["client_name"]),
    address: String(row["address"]),
    city: String(row["city"]),
    lat: Number(row["lat"]),
    lng: Number(row["lng"]),
    type: row["type"] as Job["type"],
    estimatedManHours: Number(row["estimated_man_hours"]),
    loadUnits: Number(row["load_units"]),
    scheduledDate: String(row["scheduled_date"]),
    assignedTruckId: row["assigned_truck_id"] as string | null,
    sequenceOrder: Number(row["sequence_order"]),
    status: row["status"] as Job["status"],
    notes: String(row["notes"]),
  }));

  return { jobs, trucks };
}

export function saveDispatch(date: string, jobs: Job[], trucks: Truck[]): void {
  transaction(() => {
    const upsertTruck = database.prepare(`
      INSERT INTO dispatch_trucks
        (id, name, truck_number, daily_capacity_hours, max_load_units, status)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        truck_number = excluded.truck_number,
        daily_capacity_hours = excluded.daily_capacity_hours,
        max_load_units = excluded.max_load_units,
        status = excluded.status
    `);

    for (const truck of trucks) {
      upsertTruck.run(
        truck.id,
        truck.name,
        truck.truckNumber,
        truck.dailyCapacityHours,
        truck.maxLoadUnits,
        truck.status,
      );
    }

    database.prepare("DELETE FROM dispatch_jobs WHERE scheduled_date = ?").run(date);

    const insertJob = database.prepare(`
      INSERT INTO dispatch_jobs
        (id, client_name, address, city, lat, lng, type, estimated_man_hours,
         load_units, scheduled_date, assigned_truck_id, sequence_order, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const job of jobs) {
      insertJob.run(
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
      );
    }
  });

}
