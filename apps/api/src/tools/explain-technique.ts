import { eq } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { methods } from '@therapy/db'
import { registry } from './registry.js'

const SCHOOL_NAMES: Record<string, string> = {
  cbt: 'CBT',
  psychodynamic: 'Psychodynamic',
  humanistic: 'Humanistic',
  act: 'ACT',
  dbt: 'DBT',
  behavioral: 'Behavioral',
  mindfulness: 'Mindfulness',
  somatic: 'Somatic',
  narrative: 'Narrative',
  sfbt: 'SFBT',
  meta: 'Meta',
}

function buildExplanation(row: typeof methods.$inferSelect): string {
  const whenToUse: string[] = JSON.parse(row.whenToUse)
  const useCases: string[] = JSON.parse(row.useCases)
  const examplePrompts: string[] = JSON.parse(row.examplePrompts)

  return `# ${row.name} — ${row.schoolId ? (SCHOOL_NAMES[row.schoolId] ?? row.schoolId) : 'Unknown'}

> ${row.headline}

---

## Concept

${row.concept}

---

## How It Works

${row.howItWorks}

---

## When to Use It

${whenToUse.map((item) => `- ${item}`).join('\n')}

---

## Example Use Cases

${useCases.map((item) => `- ${item}`).join('\n')}

---

## Example Prompts to Try

${examplePrompts.map((p) => `- "${p}"`).join('\n')}

---

*This explanation is for informational purposes only and is not a substitute for professional mental health support. If you are in distress or crisis, please reach out to a qualified mental health professional or a crisis helpline in your country.*`
}

registry.register(
  {
    id: 'explain-technique',
    name: 'Explain Technique',
    description:
      'Returns a detailed markdown explanation of a therapy technique — including its theoretical background, how it works, when to use it, and example prompts.',
    parameters: [
      {
        name: 'techniqueId',
        type: 'string',
        description:
          'The kebab-case identifier of the therapy technique to explain (e.g. "reframing", "body-scan", "empty-chair")',
        required: true,
      },
      {
        name: 'sessionId',
        type: 'string',
        description: 'Optional session identifier for tracking purposes',
        required: false,
      },
    ],
    school: 'Meta',
    intensity: 'low',
    sessionPhase: 'opening',
  },
  async (request) => {
    const techniqueId = (request.args['techniqueId'] as string | undefined) ?? ''

    if (!techniqueId.trim()) {
      return {
        toolId: 'explain-technique',
        success: false,
        data: null,
        error: "'techniqueId' is required to explain a technique.",
      }
    }

    const d1 = (request.env ?? {})['DB'] as D1Database | undefined
    if (!d1) {
      return {
        toolId: 'explain-technique',
        success: false,
        data: null,
        error: 'Database is not available.',
      }
    }
    const db = getDb(d1)

    const rows = await db
      .select()
      .from(methods)
      .where(eq(methods.id, techniqueId.trim()))

    if (rows.length === 0) {
      return {
        toolId: 'explain-technique',
        success: false,
        data: null,
        error: `No technique found with id "${techniqueId}". Check the id and try again.`,
      }
    }

    const explanation = buildExplanation(rows[0])

    return {
      toolId: 'explain-technique',
      success: true,
      data: {
        explanation,
      },
    }
  }
)
