import sample from "../samples/jacket-lift.seq.json";
import { parseProcedure, type Procedure } from "../src/core";

/** A fresh, mutable copy of the raw sample JSON. */
export function rawSample(): Record<string, any> {
  return structuredClone(sample) as Record<string, any>;
}

export function parsed(raw: unknown = rawSample()): Procedure {
  const r = parseProcedure(raw);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.procedure;
}
