import { describe, expect, it } from 'vitest';

import { assignJob, autoDispatch } from '@/lib/autoScheduler';
import { DEPOT, DEMO_DATE, markLoaded, nextStatus } from '@/lib/dispatchTypes';
import { coordinateToSvg, estimatedDriveTime, haversineDistance } from '@/lib/geoMath';
import { initialJobs, initialTrucks } from '@/lib/mockData';

describe('Coordinate engine', () => {
  it('calculates great-circle distance in kilometers', () => {
    expect(haversineDistance({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(
      111.195,
      2,
    );
    expect(haversineDistance(DEPOT, DEPOT)).toBe(0);
  });

  it('applies the 1.3 road multiplier at the selected speed', () => {
    expect(estimatedDriveTime(50, 50)).toBe(78);
  });

  it('places the Calgary SE depot at the SVG center', () => {
    expect(coordinateToSvg(DEPOT, 1000, 640)).toEqual({ x: 500, y: 320 });
  });
});

describe('Dispatch rules', () => {
  it('balances unassigned work without exceeding daily hours or cabinet load', () => {
    const result = autoDispatch(initialJobs, initialTrucks, DEMO_DATE);

    expect(result.filter((job) => !job.assignedTruckId).length).toBeLessThan(10);

    for (const truck of initialTrucks) {
      const route = result.filter((job) => job.assignedTruckId === truck.id);

      expect(route.reduce((sum, job) => sum + job.estimatedManHours, 0)).toBeLessThanOrEqual(8);
      expect(route.reduce((sum, job) => sum + job.loadUnits, 0)).toBeLessThanOrEqual(
        truck.maxLoadUnits,
      );
      expect(new Set(route.map((job) => job.sequenceOrder)).size).toBe(route.length);
    }

    expect(initialJobs.filter((job) => !job.assignedTruckId)).toHaveLength(10);
  });

  it('preserves existing truck assignments', () => {
    const result = autoDispatch(initialJobs, initialTrucks, DEMO_DATE);

    for (const job of initialJobs.filter((item) => item.assignedTruckId)) {
      expect(result.find((item) => item.id === job.id)?.assignedTruckId).toBe(
        job.assignedTruckId,
      );
    }
  });

  it('never dispatches to an off-duty or zero-capacity truck', () => {
    const trucks = initialTrucks.map((truck) => ({
      ...truck,
      dailyCapacityHours: 0,
    }));

    expect(autoDispatch(initialJobs, trucks, DEMO_DATE).filter((job) => !job.assignedTruckId)).toHaveLength(
      10,
    );
    expect(assignJob(initialJobs, trucks, initialJobs[20]!.id, 'truck-1').error).toContain(
      'off duty',
    );
  });

  it('does not dispatch jobs from a different day', () => {
    expect(autoDispatch(initialJobs, initialTrucks, '2026-12-29')).toEqual(initialJobs);
  });

  it('rejects manual assignments that exceed man-hours', () => {
    const job = {
      ...initialJobs[20]!,
      estimatedManHours: 8,
    };

    const result = assignJob(
      [...initialJobs.filter((item) => item.id !== job.id), job],
      initialTrucks,
      job.id,
      'truck-1',
    );

    expect(result.error).toContain('hours');
  });

  it('rejects manual assignments that exceed cabinet load capacity', () => {
    const job = {
      ...initialJobs[20]!,
      estimatedManHours: 0.5,
      loadUnits: 41,
    };

    const result = assignJob(
      [...initialJobs.filter((item) => item.id !== job.id), job],
      initialTrucks,
      job.id,
      'truck-1',
    );

    expect(result.error).toContain('load capacity');
  });

  it('marks only the selected truck and day loaded, without regressing working jobs', () => {
    const jobs = initialJobs.map((job) =>
      job.id === initialJobs[0]!.id
        ? { ...job, status: 'In Progress' as const }
        : job,
    );

    const result = markLoaded(jobs, 'truck-1', DEMO_DATE, true);

    expect(result[0]!.status).toBe('In Progress');
    expect(result[10]!.status).toBe('Loaded');
    expect(result[1]!.status).toBe('Scheduled');
    expect(markLoaded(jobs, 'truck-1', '2026-12-29', true)).toEqual(jobs);
  });

  it('progresses from driving to working to completed and stays completed', () => {
    expect(nextStatus('Loaded')).toBe('En Route');
    expect(nextStatus('En Route')).toBe('In Progress');
    expect(nextStatus('In Progress')).toBe('Completed');
    expect(nextStatus('Completed')).toBe('Completed');
  });
});
