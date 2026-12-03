import type { RuleResult } from "./types";

/** Rules that mean verification itself did not happen. They are never waivable. */
export const UNWAIVABLE: ReadonlySet<string> = new Set(["plan-invalid", "verify-probe-failed"]);

export interface ExportOverride {
  /** Keys of the form `ruleId@subjectId`, one per error being accepted. No wildcards. */
  waive: string[];
  reason: string;
  approvedBy: string;
  /** Supplied by the caller. */
  at: string;
}

export type GateStatus = "pass" | "overridden" | "blocked";

export interface GateDecision {
  status: GateStatus;
  /** Errors that stop export (all errors when blocked, none otherwise). */
  blockedBy: string[];
  /** The override as recorded; present only when it was accepted. */
  override?: ExportOverride;
  /** Why a supplied override was refused. */
  problems: string[];
}

export function resultKey(r: RuleResult): string {
  return `${r.ruleId}@${r.subject.id}`;
}

export const MIN_REASON_LENGTH = 15;

/**
 * Export is allowed when there are no errors, or when every error is named in a valid override.
 * Warnings and notes never block.
 */
export function decideGate(results: RuleResult[], override?: ExportOverride): GateDecision {
  const errors = results.filter((r) => r.severity === "error");
  if (errors.length === 0) return { status: "pass", blockedBy: [], problems: [] };
  const keys = errors.map(resultKey);
  if (!override) return { status: "blocked", blockedBy: keys, problems: [] };

  const problems: string[] = [];
  if (override.reason.trim().length < MIN_REASON_LENGTH) {
    problems.push(`reason must be at least ${MIN_REASON_LENGTH} characters`);
  }
  if (override.approvedBy.trim().length === 0) problems.push("approvedBy is empty");
  if (override.at.trim().length === 0) problems.push("at is empty");
  const waived = new Set(override.waive);
  for (const e of errors) {
    if (UNWAIVABLE.has(e.ruleId)) problems.push(`${resultKey(e)} cannot be waived`);
  }
  const missing = keys.filter((k) => !waived.has(k));
  if (missing.length > 0) problems.push(`errors not named in the override: ${missing.join(", ")}`);
  if (problems.length > 0) return { status: "blocked", blockedBy: keys, problems };
  return { status: "overridden", blockedBy: [], override, problems: [] };
}
