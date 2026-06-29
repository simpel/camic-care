/**
 * Minimal Handlebars-style template renderer for method guide templates.
 * Supports:
 *   {{#if varName}}...{{/if}}   — conditional block (renders if var is truthy)
 *   {{varName}}                 — variable substitution (HTML-escaped)
 *   {{{varName}}}               — variable substitution (unescaped, for markdown content)
 */

function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function renderTemplate(template: string, vars: Record<string, unknown>): string {
  let result = template

  // Replace {{#if varName}}...{{/if}} blocks
  result = result.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, name, inner) => {
    const val = vars[name]
    if (!val && val !== 0) return ''
    return inner
  })

  // Replace {{{varName}}} — unescaped
  result = result.replace(/\{\{\{(\w+)\}\}\}/g, (_, name) => {
    const val = vars[name]
    return val != null ? String(val) : ''
  })

  // Replace {{varName}} — escaped
  result = result.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    const val = vars[name]
    return val != null ? escape(String(val)) : ''
  })

  // Collapse runs of 3+ blank lines to 2
  result = result.replace(/\n{3,}/g, '\n\n')

  return result.trim()
}
