/**
 * PROTOTYPE — throwaway mock data for the /admin/models UI prototype
 * (wayfinder ticket #164). No real GatewayModel/ModelPreset/
 * FeatureModelAssignment Prisma models exist yet — this stands in for them.
 */

export type MockFeature =
  | "chat"
  | "insight_themes"
  | "insight_effectiveness"
  | "insight_patterns"
  | "report"
  | "summary"
  | "session_invite"
  | "checkin_tags"
  | "opening_greeting"
  | "formulation"
  | "intake_extraction";

export const FEATURE_LABELS: Record<MockFeature, string> = {
  chat: "In-app chat",
  insight_themes: "Insights — themes",
  insight_effectiveness: "Insights — effectiveness",
  insight_patterns: "Insights — patterns",
  report: "Progress reports",
  summary: "Session summaries",
  session_invite: "Session-invite copy",
  checkin_tags: "Check-in tag vocabulary",
  opening_greeting: "Opening greeting",
  formulation: "Intake formulation",
  intake_extraction: "Intake extraction",
};

export const ALL_FEATURES = Object.keys(FEATURE_LABELS) as MockFeature[];

export type MockGatewayModel = {
  id: string;
  name: string;
  provider: string;
  modelType: "language" | "image" | null;
  pricingInput: number | null;
  pricingOutput: number | null;
  lastSeenAt: string;
};

export const MOCK_CATALOG: MockGatewayModel[] = [
  { id: "amazon/nova-micro", name: "Nova Micro", provider: "amazon", modelType: "language", pricingInput: 0.035, pricingOutput: 0.14, lastSeenAt: "2026-08-11T04:00:00Z" },
  { id: "openai/gpt-5-mini", name: "GPT-5 Mini", provider: "openai", modelType: "language", pricingInput: 0.25, pricingOutput: 2.0, lastSeenAt: "2026-08-11T04:00:00Z" },
  { id: "openai/gpt-5", name: "GPT-5", provider: "openai", modelType: "language", pricingInput: 1.25, pricingOutput: 10.0, lastSeenAt: "2026-08-11T04:00:00Z" },
  { id: "anthropic/claude-haiku-4.5", name: "Claude Haiku 4.5", provider: "anthropic", modelType: "language", pricingInput: 1.0, pricingOutput: 5.0, lastSeenAt: "2026-08-11T04:00:00Z" },
  { id: "google/gemini-2.5-flash", name: "Gemini 2.5 Flash", provider: "google", modelType: "language", pricingInput: 0.3, pricingOutput: 2.5, lastSeenAt: "2026-08-11T04:00:00Z" },
  { id: "google/imagen-4.0-ultra-generate-001", name: "Imagen 4 Ultra", provider: "google", modelType: "image", pricingInput: null, pricingOutput: null, lastSeenAt: "2026-08-11T04:00:00Z" },
];

export const LANGUAGE_MODELS = MOCK_CATALOG.filter((m) => m.modelType === "language");

export type MockPreset = {
  id: string;
  name: string;
  gatewayModelId: string;
  marginPercent: number;
  isDefault: boolean;
};

export const initialPresets: MockPreset[] = [
  { id: "preset-extraction", name: "Extraction", gatewayModelId: "amazon/nova-micro", marginPercent: 100, isDefault: false },
  { id: "preset-conversation", name: "Conversation", gatewayModelId: "openai/gpt-5-mini", marginPercent: 100, isDefault: true },
];

export const initialAssignments: Record<MockFeature, string> = {
  chat: "preset-conversation",
  insight_themes: "preset-extraction",
  insight_effectiveness: "preset-extraction",
  insight_patterns: "preset-extraction",
  report: "preset-extraction",
  summary: "preset-extraction",
  session_invite: "preset-extraction",
  checkin_tags: "preset-extraction",
  opening_greeting: "preset-extraction",
  formulation: "preset-extraction",
  intake_extraction: "preset-extraction",
};

export function modelLabel(gatewayModelId: string): string {
  const model = MOCK_CATALOG.find((m) => m.id === gatewayModelId);
  return model ? `${model.name} (${model.provider})` : gatewayModelId;
}
