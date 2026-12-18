export type LngLat = { lng: number; lat: number };

const EARTH_RADIUS_M = 6_371_008.8;

/** Great-circle distance in metres. */
export function haversineMeters(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Road distance estimate used when no routing service is configured (DECISIONS.md). */
export const ROAD_DISTANCE_FACTOR = 1.3;

/** Estimated road distance along consecutive points, in whole metres. */
export function estimateRouteMeters(points: readonly LngLat[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1] as LngLat, points[i] as LngLat);
  }
  return Math.round(total * ROAD_DISTANCE_FACTOR);
}

/** Estimated cumulative distance at each point (first point = 0), in whole metres. */
export function estimateCumulativeMeters(points: readonly LngLat[]): number[] {
  const cumulative = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1] as LngLat, points[i] as LngLat);
    cumulative.push(Math.round(total * ROAD_DISTANCE_FACTOR));
  }
  return cumulative;
}
