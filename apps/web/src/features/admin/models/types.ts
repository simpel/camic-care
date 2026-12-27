/** Shared shapes between `/admin/models`'s server page and its client
 * components — pre-formatted/derived server-side (staleness, assignment
 * count) so client components stay simple prop consumers. */

export type LanguageModelOption = {
  id: string;
  name: string;
  provider: string;
  /** `lastSeenAt` older than ~48h (issue #165) — still selectable, just
   * flagged, since a sync *failure* also ages this without the model
   * actually being gone from the Gateway. */
  stale: boolean;
};

export type PresetRow = {
  id: string;
  name: string;
  gatewayModelId: string;
  modelLabel: string;
  marginPercent: number;
  isDefault: boolean;
  /** How many `FeatureModelAssignment` rows point at this preset — a
   * non-zero count (or `isDefault`) blocks deletion (issue #165). */
  assignmentCount: number;
  stale: boolean;
};
