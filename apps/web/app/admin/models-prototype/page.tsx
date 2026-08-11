// PROTOTYPE route — wayfinder ticket #164 ("Prototype the /admin/models
// UI"). Throwaway, decided: real @tanstack/react-table for presets, Dialog
// + shadcn Form (react-hook-form + zod) for create/edit, "New preset" as
// PageIntro's primary CTA, default shown as a label next to the name.
// Mounted under /admin so it inherits the real admin auth/nav/chrome.
// Delete this route once the real /admin/models page is built from it —
// see the prototype skill's capture step.
import { VariantA } from "@/src/features/admin/models-prototype/variant-a-flat";

export default function ModelsPrototypePage() {
  return <VariantA />;
}
