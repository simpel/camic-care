# Ticket 03: Core Exercise Component Library Architecture

Type: prototype
Status: open
Blocked by: 02

## Question

How should the React UI component architecture for exercise widgets (`packages/ui/src/exercises/`) be built using Base UI primitives, tailwind glassmorphism/dark mode tokens, micro-animations, and sonner/loading save states, starting with the Phase 1 priority exercises (`thought-record-matrix`, `breathing-pacer`, `grounding-54321-board`, `suds-distress-thermometer`)?

## Details

- **Owner**: UI Component Library (`packages/ui`, `@repo/ui/exercises`)
- **Key Requirements**:
  1. `ThoughtReframingMatrix`: Step-by-step wizard (Situation -> Automatic Thought -> Emotion Intensity 0-100 -> Distortion Selector -> Evidence For/Against -> Balanced Thought -> Re-rated Emotion).
  2. `Grounding54321Board`: Interactive cards stack (5 seen, 4 felt, 3 heard, 2 smelled, 1 tasted) with SVG animation & grounding pulse.
  3. `BreathingPacer`: Animated expanding/contracting SVG breath circle with timing controls (Box Breathing 4-4-4-4, Diaphragmatic 4-7-8) and audio/visual cues.
  4. `SudsDistressThermometer`: Vertical distress scale (0-100) with color zones, exposure timer, and distress drop visualization.
  5. Shared props interface (`ExerciseCardProps`) accepting `initialData`, `readOnly`, `onComplete`, and `threadId`.
