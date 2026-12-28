import { DEPOT, type Coordinate, type Job } from './dispatchTypes';
const radians = (degrees: number) => degrees * Math.PI / 180;
/** Great-circle distance. No road network or third-party map service is used. */
export function haversineDistance(a: Coordinate, b: Coordinate): number {
  const dLat = radians(b.lat-a.lat), dLng = radians(b.lng-a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(radians(a.lat))*Math.cos(radians(b.lat))*Math.sin(dLng/2)**2;
  return 6371 * 2 * Math.atan2(Math.sqrt(Math.min(1,h)), Math.sqrt(Math.max(0,1-h)));
}
/** Drive minutes at 50 km/h by default, with the specified 1.3 road factor. */
export function estimatedDriveTime(distanceKm: number, averageSpeed = 50): number {
  if (averageSpeed <= 0) throw new Error('Average speed must be positive');
  return distanceKm * 1.3 / averageSpeed * 60;
}
export function routeMetrics(stops: Coordinate[], depot: Coordinate = DEPOT) {
  let previous = depot, km = 0;
  for (const stop of stops) { km += haversineDistance(previous,stop); previous = stop; }
  if (stops.length) km += haversineDistance(previous,depot);
  return { km, minutes: estimatedDriveTime(km) };
}
/** Equal scale in kilometers; depot stays at canvas center. */
export function coordinateToSvg(point: Coordinate, width: number, height: number, kmPerPixel = .22, center: Coordinate = DEPOT) {
  return { x: width/2 + (point.lng-center.lng)*111.32*Math.cos(radians(center.lat))/kmPerPixel, y: height/2 - (point.lat-center.lat)*111.32/kmPerPixel };
}
export function legMetrics(job: Job, previous: Coordinate = DEPOT) { const km = haversineDistance(previous,job); return { km, minutes: estimatedDriveTime(km) }; }
export function formatMinutes(minutes: number) { const rounded = Math.round(minutes); return rounded >= 60 ? `${Math.floor(rounded/60)}h ${rounded%60}m` : `${rounded} min`; }
