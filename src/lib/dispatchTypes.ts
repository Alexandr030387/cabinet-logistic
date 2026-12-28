export type JobType = "Installation" | "Delivery" | "Service";

export type JobStatus =
  | "Unassigned"
  | "Scheduled"
  | "Loaded"
  | "En Route"
  | "In Progress"
  | "Completed";

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface Truck {
  id: string;
  name: string;
  truckNumber: number;
  dailyCapacityHours: number;
  maxLoadUnits: number;
  status: "Available" | "Off duty";
}

export interface Job extends Coordinate {
  id: string;
  clientName: string;
  address: string;
  city: string;
  type: JobType;
  estimatedManHours: number;
  loadUnits: number;
  scheduledDate: string;
  assignedTruckId: string | null;
  sequenceOrder: number;
  status: JobStatus;
  notes: string;
}

export const DEPOT: Coordinate = {
  lat: 51.0048,
  lng: -113.9876,
};

export const DEMO_DATE = "2026-12-28";

export function orderedJobs(jobs: Job[], truckId: string, date: string): Job[] {
  return jobs
    .filter(
      (job) =>
        job.assignedTruckId === truckId && job.scheduledDate === date,
    )
    .sort((first, second) => first.sequenceOrder - second.sequenceOrder);
}

export function nextStatus(status: JobStatus): JobStatus {
  if (status === "Completed") return "Completed";
  if (status === "In Progress") return "Completed";
  if (status === "En Route") return "In Progress";
  return "En Route";
}

export function markLoaded(
  jobs: Job[],
  truckId: string,
  date: string,
  loaded: boolean,
): Job[] {
  return jobs.map((job) => {
    const belongsToTruck = job.assignedTruckId === truckId;
    const belongsToDate = job.scheduledDate === date;
    const canChangeStatus =
      job.status === "Scheduled" || job.status === "Loaded";

    if (!belongsToTruck || !belongsToDate || !canChangeStatus) {
      return job;
    }

    return {
      ...job,
      status: loaded ? "Loaded" : "Scheduled",
    };
  });
}
