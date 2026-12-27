/** Shared shapes between `/admin/models`'s server page and its client
 * components — pre-formatted/derived server-side (model label, assignment
 * count) so client components stay simple prop consumers. */

export type LanguageModelOption = {
  /** The Azure deployment name. */
  id: string;
  name: string;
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
};
