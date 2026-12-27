export const cadFields = [
  ["height", "Height", "m"],
  ["topX", "Top width", "m"],
  ["topZ", "Top depth", "m"],
  ["baseX", "Base width", "m"],
  ["baseZ", "Base depth", "m"],
  ["levels", "Ring levels", ""],
  ["legDiameter", "Leg diameter", "m"],
  ["legWall", "Leg wall", "mm"],
  ["braceDiameter", "Brace diameter", "m"],
  ["braceWall", "Brace wall", "mm"],
  ["mudmat", "Mudmat side", "m"],
  ["matThickness", "Plate thickness", "mm"],
  ["density", "Steel density", "t/m³"],
  ["slingLength", "Sling length", "m"],
] as const;
export const simFields = [
  ["daf", "Dynamic factor", "×"],
  ["current", "Current", "m/s"],
  ["hookLimit", "Hook limit", "t"],
  ["slingLimit", "Limit per sling", "t"],
  ["yieldMPa", "Yield strength", "MPa"],
  ["speedLimit", "Splash rate limit", "m/s"],
] as const;
