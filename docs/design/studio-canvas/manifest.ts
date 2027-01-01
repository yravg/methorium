/**
 * Methorium Wave 3G — Canvas Manifest Contract (`canvas-states.json`)
 *
 * Conforms strictly to the `/canvas-to-app` manifest schema:
 *   board, screen, features, markers, tickets, states, controls, later, hash
 */

import { createHash } from "node:crypto";
import type { BoardSpec } from "./boardTypes.js";

export type MarkerKind = "NEW" | "PARTIAL";
export type WaveId = "W3A" | "W3B" | "W3C" | "W3D" | "W3E";

export interface CanvasMarker {
  readonly kind: MarkerKind;
  readonly feature: string;
  readonly badge: string;
  readonly gap?: string;
}

export interface CanvasTicket {
  readonly id: string;
  readonly source: string;
  readonly status: "new" | "partial";
  readonly summary: string;
  readonly location: string;
  readonly does: string;
  readonly blockedBy: string;
  readonly accept: string;
}

export interface CanvasStateEntry {
  readonly state: string;
  readonly entry: string;
  readonly data: string;
}

export interface CanvasControl {
  readonly does: string;
  readonly feature: string;
}

export interface CanvasBoardManifestEntry {
  readonly board: string;
  readonly screen: string;
  readonly title: string;
  readonly wave: WaveId;
  readonly shippedWave?: string;
  readonly targetFile: string;
  readonly maxLoc: number;
  readonly features: readonly string[];
  readonly markers: readonly CanvasMarker[];
  readonly tickets: readonly CanvasTicket[];
  readonly states: readonly CanvasStateEntry[];
  readonly controls: readonly CanvasControl[];
  readonly later: readonly string[];
  readonly hash: string;
}

export interface CanvasStatesManifest {
  readonly schemaVersion: "1.0.0";
  readonly app: "methorium";
  readonly wave: "wave-3-studio-ui";
  readonly canvasRevision: "wave-3g-blueprint-cad";
  readonly defaultTheme: "dark";
  readonly generatedFrom: "docs/design/studio-canvas/build.ts";
  readonly totalBoards: number;
  readonly shippedBoards: number;
  readonly totalFeatures: number;
  readonly totalStates: number;
  readonly boards: readonly CanvasBoardManifestEntry[];
}

export function hashBoard(board: BoardSpec): string {
  const payload = JSON.stringify({
    revision: "w3g-blueprint-cad",
    screen: board.screen,
    title: board.title,
    wave: board.wave,
    shippedWave: board.shippedWave ?? null,
    targetFile: board.targetFile,
    markers: board.markers,
    tickets: board.tickets,
    states: board.states.map((s) => ({
      state: s.state,
      entry: s.entry,
      data: s.data,
      previewHtml: s.previewHtml,
    })),
    controls: board.controls,
    later: board.later,
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

export function buildManifest(boards: readonly BoardSpec[]): CanvasStatesManifest {
  const entries: CanvasBoardManifestEntry[] = boards.map((b) => ({
    board: `${b.screen}-${b.slug}.dc.html`,
    screen: b.screen,
    title: b.title,
    wave: b.wave,
    ...(b.shippedWave ? { shippedWave: b.shippedWave } : {}),
    targetFile: b.targetFile,
    maxLoc: b.maxLoc,
    features: b.tickets.map((t) => t.id),
    markers: b.markers,
    tickets: b.tickets,
    states: b.states.map((s) => ({
      state: s.state,
      entry: s.entry,
      data: s.data,
    })),
    controls: b.controls,
    later: b.later,
    hash: hashBoard(b),
  }));

  const featureIds = new Set(entries.flatMap((e) => e.features));
  const totalStates = entries.reduce((acc, e) => acc + e.states.length, 0);
  const shippedBoards = entries.filter((e) => Boolean(e.shippedWave)).length;

  return {
    schemaVersion: "1.0.0",
    app: "methorium",
    wave: "wave-3-studio-ui",
    canvasRevision: "wave-3g-blueprint-cad",
    defaultTheme: "dark",
    generatedFrom: "docs/design/studio-canvas/build.ts",
    totalBoards: entries.length,
    shippedBoards,
    totalFeatures: featureIds.size,
    totalStates,
    boards: entries,
  };
}

export function validateManifest(manifest: CanvasStatesManifest): string[] {
  const errors: string[] = [];
  const seenScreens = new Set<string>();
  const seenFeatures = new Set<string>();
  const seenHashes = new Set<string>();

  if (manifest.boards.length !== 18) {
    errors.push(`Expected 18 boards (W-S01..W-S18), found ${manifest.boards.length}.`);
  }

  for (const b of manifest.boards) {
    if (!/^W-S(0[1-9]|1[0-8])$/.test(b.screen)) {
      errors.push(`Invalid screen ID: ${b.screen}`);
    }
    if (seenScreens.has(b.screen)) {
      errors.push(`Duplicate screen ID: ${b.screen}`);
    }
    seenScreens.add(b.screen);

    if (!/^[0-9a-f]{16}$/.test(b.hash)) {
      errors.push(`${b.screen}: invalid SHA-256 hash ${b.hash}`);
    }
    if (seenHashes.has(b.hash)) {
      errors.push(`${b.screen}: duplicate hash ${b.hash}`);
    }
    seenHashes.add(b.hash);

    if (b.maxLoc > 800) {
      errors.push(`${b.screen} maxLoc (${b.maxLoc}) exceeds 800 LOC budget.`);
    }
    if (b.states.length === 0) {
      errors.push(`${b.screen} has no states.`);
    }
    if (b.tickets.length === 0) {
      errors.push(`${b.screen} has no tickets.`);
    }

    for (const t of b.tickets) {
      if (!/^FM-\d{2}$/.test(t.id)) {
        errors.push(`${b.screen}: invalid feature ID ${t.id}`);
      }
      if (seenFeatures.has(t.id)) {
        errors.push(`Duplicate feature ID across boards: ${t.id}`);
      }
      seenFeatures.add(t.id);
    }

    const boardFeatures = new Set(b.features);
    for (const m of b.markers) {
      if (!boardFeatures.has(m.feature)) {
        errors.push(`${b.screen}: marker ${m.feature} not declared in tickets.`);
      }
    }
    for (const c of b.controls) {
      if (!boardFeatures.has(c.feature)) {
        errors.push(`${b.screen}: control feature ${c.feature} not declared in tickets.`);
      }
    }
  }

  return errors;
}
