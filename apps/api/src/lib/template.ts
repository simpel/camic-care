/**
 * Minimal Handlebars-style template renderer for tool guide templates.
 * Supports:
 *   {{#if varName}}...{{/if}}          — conditional (truthy check)
 *   {{#eq varName "value"}}...{{/eq}}  — conditional (string equality)
 *   {{#gte varName number}}...{{/gte}} — conditional (numeric >=)
 *   {{varName}}                        — variable substitution (HTML-escaped)
 *   {{{varName}}}                      — variable substitution (unescaped, for markdown)
 */

function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function renderTemplate(template: string, vars: Record<string, unknown>): string {
  let result = template

  // {{#gte varName number}}...{{/gte}}
  result = result.replace(/\{\{#gte (\w+) ([\d.]+)\}\}([\s\S]*?)\{\{\/gte\}\}/g, (_, name, threshold, inner) => {
    const val = Number(vars[name] ?? 0)
    return val >= Number(threshold) ? inner : ''
  })

  // {{#eq varName "value"}}...{{/eq}}
  result = result.replace(/\{\{#eq (\w+) "([^"]*)"\}\}([\s\S]*?)\{\{\/eq\}\}/g, (_, name, expected, inner) => {
    return String(vars[name] ?? '') === expected ? inner : ''
  })

  // {{#if varName}}...{{/if}}
  result = result.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, name, inner) => {
    const val = vars[name]
    if (!val && val !== 0) return ''
    return inner
  })

  // {{{varName}}} — unescaped
  result = result.replace(/\{\{\{(\w+)\}\}\}/g, (_, name) => {
    const val = vars[name]
    return val != null ? String(val) : ''
  })

  // {{varName}} — escaped
  result = result.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    const val = vars[name]
    return val != null ? escape(String(val)) : ''
  })

  // Collapse runs of 3+ blank lines to 2
  result = result.replace(/\n{3,}/g, '\n\n')

  return result.trim()
}
