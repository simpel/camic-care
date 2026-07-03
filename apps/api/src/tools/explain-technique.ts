import { eq } from 'drizzle-orm'
import { getDb } from '@therapy/db'
import { tools } from '@therapy/db'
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

function buildExplanation(row: typeof tools.$inferSelect): string {
  const whenToUse: string[] = row.whenToUse ? JSON.parse(row.whenToUse) : []
  const useCases: string[] = row.useCases ? JSON.parse(row.useCases) : []
  const examplePrompts: string[] = row.examplePrompts ? JSON.parse(row.examplePrompts) : []

  const sections: string[] = [
    `# ${row.name} — ${row.schoolId ? (SCHOOL_NAMES[row.schoolId] ?? row.schoolId) : 'Unknown'}`,
  ]

  if (row.headline) sections.push(`\n> ${row.headline}`)

  sections.push('\n---')

  if (row.concept) sections.push(`\n## Concept\n\n${row.concept}\n\n---`)
  if (row.howItWorks) sections.push(`\n## How It Works\n\n${row.howItWorks}\n\n---`)

  if (whenToUse.length > 0) {
    sections.push(`\n## When to Use It\n\n${whenToUse.map((item) => `- ${item}`).join('\n')}\n\n---`)
  }

  if (useCases.length > 0) {
    sections.push(`\n## Example Use Cases\n\n${useCases.map((item) => `- ${item}`).join('\n')}\n\n---`)
  }

  if (examplePrompts.length > 0) {
    sections.push(`\n## Example Prompts to Try\n\n${examplePrompts.map((p) => `- "${p}"`).join('\n')}\n\n---`)
  }

  sections.push('\n*This explanation is for informational purposes only and is not a substitute for professional mental health support. If you are in distress or crisis, please reach out to a qualified mental health professional or a crisis helpline in your country.*')

  return sections.join('\n')
}

registry.registerHandler('explain-technique', async (request) => {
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
      .from(tools)
      .where(eq(tools.id, techniqueId.trim()))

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
