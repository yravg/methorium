// Fictional estimating inputs, USD. Net fabrication excludes steel supply.
export const exampleRates = {
  fabrication: 1200, freight: 2, distance: 150, spread: 240000,
  extraHours: 12, weather: 20, mobilization: 150000,
};
export type Rates = typeof exampleRates;
export const rateFields: [keyof Rates, string][] = [
  ["fabrication", "Fabrication ($/t)"],
  ["freight", "Freight ($/t·nmi)"],
  ["distance", "Route (nmi)"],
  ["spread", "Offshore spread ($/day)"],
  ["extraHours", "Extra offshore hours"],
  ["weather", "Weather time (%)"],
  ["mobilization", "Mob + demob ($)"],
];

export function validateRates(rates: Rates) {
  if (rateFields.some(([k]) => !Number.isFinite(rates[k]) || rates[k] < 0))
    throw Error("Enter non-negative numbers for all installed cost inputs.");
}

export function installedCost(mass: number, length: number, minutes: number,
  supply: {steel:number; sling:number}, rates: Rates) {
  validateRates(rates);
  const steel = mass * supply.steel;
  const rigging = 4 * length * supply.sling;
  const fabrication = mass * rates.fabrication;
  const transport = mass * rates.distance * rates.freight;
  const days = (minutes / 60 + rates.extraHours) * (1 + rates.weather / 100) / 24;
  const offshore = rates.mobilization + days * rates.spread;
  const total = steel + rigging + fabrication + transport + offshore;
  if (![minutes, steel, rigging, days, total].every(n => Number.isFinite(n) && n >= 0))
    throw Error("Installed cost outside numeric range.");
  return { steel, rigging, fabrication, transport, offshore, total, minutes, days };
}
export type Breakdown = ReturnType<typeof installedCost>;
