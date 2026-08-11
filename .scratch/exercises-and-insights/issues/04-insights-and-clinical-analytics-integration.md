# Ticket 04: Insights & Clinical Analytics Integration

Type: grilling
Status: open
Blocked by: 01

## Question

How should exercise submission metrics (e.g. pre/post SUDs distress drop, emotion re-ratings, grounding usage frequency, values alignment shift) be aggregated in `@repo/ai/insights` and displayed on the user's `/insights` dashboard, progress reports, and check-in trends?

## Details

- **Owner**: Insights & Analytics Engine (`packages/ai/src/insights`, `apps/web/app/(authenticated)/insights`)
- **Key Requirements**:
  1. Add exercise metric metrics to `@repo/ai/insights/get-insight.ts` and `kinds.ts`.
  2. Compute key therapeutic metrics:
     - **Average Distress Drop**: Net decrease in SUDs ratings during exposure/breathing exercises across sessions (rendered using `@number-flow/react`).
     - **Cognitive Reframe Rate**: % of automatic thoughts successfully reframed to balanced thoughts.
     - **Exercise Frequency & Completion Streak**: Number of completed exercises per week and active practice streak.
  3. Render rich insight cards on `/insights` page:
     - Distress reduction trend chart.
     - Most effective exercises breakdown (e.g. "5-4-3-2-1 Grounding lowered your anxiety by an average of 34%").
     - Narrative progress summary generator inclusion.
