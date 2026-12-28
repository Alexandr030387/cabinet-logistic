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
