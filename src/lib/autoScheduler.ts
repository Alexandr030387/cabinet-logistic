import { DEPOT, orderedJobs, type Job, type Truck } from './dispatchTypes';
import { haversineDistance } from './geoMath';
/** Deterministic greedy baseline: respect hours/load, balance work, favor nearby stops.
 * Existing assignments are preserved. Jobs that cannot fit stay in the queue.
 * TODO: Replace with VRP / 2-opt optimizer
 */
export function autoDispatch(jobs: Job[], trucks: Truck[], date: string): Job[] {
  const result = jobs.map(j => ({...j}));
  const pending = result.filter(j => !j.assignedTruckId && j.scheduledDate === date).sort((a,b) => b.estimatedManHours-a.estimatedManHours);
  for (const job of pending) {
    let chosen: Truck | undefined; let best = Infinity;
    for (const truck of trucks) {
      if (truck.status === 'Off duty' || truck.dailyCapacityHours <= 0) continue;
      const route = orderedJobs(result, truck.id, date);
      const hours = route.reduce((sum,j) => sum+j.estimatedManHours,0);
      const load = route.reduce((sum,j) => sum+j.loadUnits,0);
      if (hours+job.estimatedManHours > truck.dailyCapacityHours || load+job.loadUnits > truck.maxLoadUnits) continue;
      const proximity = route.length ? Math.min(...route.map(j => haversineDistance(j,job))) : haversineDistance(DEPOT,job)*.35;
      const score = hours / truck.dailyCapacityHours * 40 + proximity * .5;
      if (score < best) { best = score; chosen = truck; }
    }
    if (chosen) { job.assignedTruckId = chosen.id; job.status = 'Scheduled'; job.sequenceOrder = orderedJobs(result,chosen.id,date).length; }
  }
  // Order only future stops with a nearest-neighbor pass. Never move a working route.
  for (const truck of trucks) {
    const route = orderedJobs(result,truck.id,date);
    if (route.some(j => !['Scheduled','Unassigned'].includes(j.status))) continue;
    let previous = DEPOT; let sequence = 1; const remaining = [...route];
    while (remaining.length) { remaining.sort((a,b) => haversineDistance(previous,a)-haversineDistance(previous,b)); const nearest = remaining.shift(); if (!nearest) break; nearest.sequenceOrder=sequence++; previous=nearest; }
  }
  return result;
}
/** Manual assignment uses the same hard capacities as the automatic scheduler. */
export function assignJob(jobs: Job[], trucks: Truck[], jobId: string, truckId: string | null): { jobs: Job[]; error: string | null } {
  const job = jobs.find(j => j.id===jobId); if (!job) return { jobs, error: 'Job not found.' };
  if (truckId) {
    const truck = trucks.find(t => t.id===truckId); if (!truck || truck.status==='Off duty' || truck.dailyCapacityHours<=0) return { jobs, error: 'This installer is off duty.' };
    const others = jobs.filter(j => j.id!==jobId && j.assignedTruckId===truckId && j.scheduledDate===job.scheduledDate);
    if (others.reduce((s,j)=>s+j.estimatedManHours,0)+job.estimatedManHours>truck.dailyCapacityHours) return { jobs, error: 'This job exceeds the truck’s available hours.' };
    if (others.reduce((s,j)=>s+j.loadUnits,0)+job.loadUnits>truck.maxLoadUnits) return { jobs, error: 'This job exceeds the truck’s load capacity.' };
  }
  const sequence = jobs.filter(j=>j.id!==jobId && j.assignedTruckId===truckId && j.scheduledDate===job.scheduledDate).reduce((max,j)=>Math.max(max,j.sequenceOrder),0)+1;
  return { jobs: jobs.map(j => j.id===jobId ? {...j, assignedTruckId:truckId, sequenceOrder:truckId?sequence:0, status:truckId?'Scheduled':'Unassigned'} : j), error:null };
}
