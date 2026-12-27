import type { InstallationTime } from "./installationTime";
// Fictional estimating inputs, USD. Net fabrication excludes steel supply.
export const exampleRates = {
  fabrication: 1200, freight: 2, distance: 150, spread: 240000,
  extraHours: 12, crane: 2500, workable: 20, mobilization: 150000,
};
export type Rates = typeof exampleRates;
export const rateFields: [keyof Rates, string][] = [
  ["fabrication", "Fabrication ($/t)"],
  ["freight", "Freight ($/t·nmi)"],
  ["distance", "Route (nmi)"],
  ["spread", "Offshore spread ($/day)"],
  ["extraHours", "Extra offshore hours"],
  ["crane", "Crane capacity (t)"],
  ["workable", "Weather · workable h/day"],
  ["mobilization", "Mob + demob ($)"],
];

export function validateRates(rates: Rates) {
  if (!(rates.workable > 0 && rates.workable <= 24))
    throw Error("No weather window or invalid availability. Enter more than 0 and at most 24 workable hours per day.");
  if (!(rates.crane > 0)) throw Error("Crane capacity must be positive.");
  if (rateFields.some(([k]) => !Number.isFinite(rates[k]) || rates[k] < 0))
    throw Error("Enter non-negative numbers for all installed cost inputs.");
}

export function installedCost(mass: number, length: number, time: InstallationTime,
  supply: {steel:number; sling:number}, rates: Rates) {
  validateRates(rates);
  const steel = mass * supply.steel;
  const rigging = 4 * length * supply.sling;
  const fabrication = mass * rates.fabrication;
  const transport = mass * rates.distance * rates.freight;
  const days = time.hours / 24;
  const offshore = rates.mobilization + days * rates.spread;
  const total = steel + rigging + fabrication + transport + offshore;
  if (![time.minutes, steel, rigging, days, total].every(n => Number.isFinite(n) && n >= 0))
    throw Error("Installed cost outside numeric range.");
  return { steel, rigging, fabrication, transport, offshore, total, time, days };
}
export type Breakdown = ReturnType<typeof installedCost>;
