import { useState } from 'react'

interface Param {
  name: string
  label: string
  placeholder?: string | null
}

interface MarkdownPreviewProps {
  template: string
  parameters: Param[]
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  let result = template

  result = result.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, name, inner) => {
    return vars[name] ? inner : ''
  })

  result = result.replace(/\{\{\{(\w+)\}\}\}/g, (_, name) => vars[name] ?? '')

  result = result.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    const val = vars[name] ?? ''
    return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  })

  return result.replace(/\n{3,}/g, '\n\n').trim()
}

export function MarkdownPreview({ template, parameters }: MarkdownPreviewProps) {
  const [sampleValues, setSampleValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    for (const p of parameters) {
      if (p.name !== 'sessionId') init[p.name] = p.placeholder ?? ''
    }
    return init
  })

  const rendered = renderTemplate(template, sampleValues)

  const visibleParams = parameters.filter((p) => p.name !== 'sessionId')

  return (
    <div className='space-y-4'>
      {visibleParams.length > 0 && (
        <div className='space-y-2'>
          <p className='text-xs font-medium text-muted-foreground uppercase tracking-wide'>Sample values</p>
          <div className='grid grid-cols-1 gap-2'>
            {visibleParams.map((p) => (
              <div key={p.name} className='flex items-center gap-2'>
                <label className='text-xs text-muted-foreground w-32 shrink-0'>{p.label}</label>
                <input
                  className='flex-1 text-xs border rounded px-2 py-1 font-mono bg-background text-foreground'
                  value={sampleValues[p.name] ?? ''}
                  placeholder={p.placeholder ?? p.name}
                  onChange={(e) =>
                    setSampleValues((prev) => ({ ...prev, [p.name]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className='border rounded-lg bg-muted p-4 overflow-auto max-h-[600px]'>
        <pre className='text-xs text-foreground whitespace-pre-wrap font-mono leading-relaxed'>
          {rendered || <span className='text-muted-foreground italic'>Template is empty</span>}
        </pre>
      </div>
    </div>
  )
}
