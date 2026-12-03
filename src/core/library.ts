import type { ActionName, AssetKind } from "./schema";

/** Which Actions each Asset supports. A Step whose Action is not listed for its Actor's Asset gives a Finding. */
export const ASSET_ACTIONS: Record<AssetKind, readonly ActionName[]> = {
  "vessel.crane-vessel": ["attach", "hoist", "slew", "lower", "set-down", "release"],
  "vessel.cargo-barge": ["sail"],
  "structure.jacket": [],
  "rigging.sling-4": [],
};

export const LIBRARY_VERSION = "0.1.0";
