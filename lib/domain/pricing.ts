/**
 * Cost sharing, never profit: the driver pays a share too, so the trip cost is divided
 * by (passenger seats + 1). All amounts are integer cents; the cost per km and rounding
 * step come from app_settings and are passed in, never hard-coded.
 */
export type PricingSettings = {
  costPerKmCents: number;
  roundingCents: number;
};

function roundTo(value: number, step: number): number {
  if (step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

/** Trip cost = distance (km) × cost per km. */
export function tripCostCents(distanceM: number, settings: PricingSettings): number {
  return (distanceM / 1000) * settings.costPerKmCents;
}

/** Suggested (and maximum) price per passenger for the whole route, rounded to the step. */
export function suggestedPricePerSeatCents(
  distanceM: number,
  passengerSeats: number,
  settings: PricingSettings,
): number {
  if (passengerSeats < 1) throw new Error("passengerSeats must be at least 1");
  return roundTo(tripCostCents(distanceM, settings) / (passengerSeats + 1), settings.roundingCents);
}

/** A driver may lower the price to 0 € but never raise it above the suggestion. */
export function isAllowedPrice(priceCents: number, maxPriceCents: number): boolean {
  return Number.isInteger(priceCents) && priceCents >= 0 && priceCents <= maxPriceCents;
}

/**
 * Price per seat for a passenger riding only part of the route, proportional to the
 * kilometres travelled, rounded to the step and never above the full-route price.
 */
export function partialPricePerSeatCents(
  pricePerSeatCents: number,
  segmentM: number,
  routeM: number,
  settings: PricingSettings,
): number {
  if (routeM <= 0) throw new Error("routeM must be positive");
  const share = Math.min(1, Math.max(0, segmentM / routeM));
  return Math.min(pricePerSeatCents, roundTo(pricePerSeatCents * share, settings.roundingCents));
}
