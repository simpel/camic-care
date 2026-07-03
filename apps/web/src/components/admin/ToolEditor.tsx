import { useEffect, useState } from 'react'
import { actions } from 'astro:actions'
import { ArrowLeft, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/toggle'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MarkdownPreview } from './MarkdownPreview'
import { ParameterTable, type ToolParam } from './ParameterTable'

interface Tool {
  id: string
  name: string
  schoolId: string | null
  schoolName: string | null
  headline?: string | null
  concept?: string | null
  howItWorks?: string | null
  whenToUse?: string[] | null
  useCases?: string[] | null
  examplePrompts?: string[] | null
  notSuitableWhen?: string | null
  prompt?: string | null
  intensity?: string | null
  sessionPhase?: string | null
  mcpDescription?: string | null
  enabled: number
  categoryIds: string[]
  parameters: ToolParam[]
}

interface LookupItem { id: string; name: string }

interface ToolEditorProps {
  toolId: string
  initialTool?: Tool
}

const INTENSITIES = ['low', 'medium', 'high']
const PHASES = ['opening', 'exploration', 'intervention', 'consolidation']

export function ToolEditor({ toolId, initialTool }: ToolEditorProps) {
  const [tool, setTool] = useState<Tool | null>(initialTool ?? null)
  const [schools, setSchools] = useState<LookupItem[]>([])
  const [categories, setCategories] = useState<LookupItem[]>([])
  const [isLoading, setIsLoading] = useState(!initialTool)
  const [error, setError] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const [metaSaving, setMetaSaving] = useState(false)
  const [guideSaving, setGuideSaving] = useState(false)
  const [metaError, setMetaError] = useState('')
  const [guideError, setGuideError] = useState('')

  useEffect(() => {
    const loadRefs = async () => {
      const [s, c] = await Promise.all([
        actions.schools.list(),
        actions.categories.list(),
      ])
      if (!s.error) setSchools((s.data as { schools: LookupItem[] }).schools ?? [])
      if (!c.error) setCategories((c.data as { categories: LookupItem[] }).categories ?? [])
    }
    loadRefs()

    if (initialTool) return
    const loadTool = async () => {
      const { data, error: err } = await actions.tools.get({ id: toolId })
      if (err) { setError('Failed to load tool'); setIsLoading(false); return }
      setTool(data as Tool)
      setIsLoading(false)
    }
    loadTool()
  }, [toolId])

  const patchMeta = async () => {
    if (!tool) return
    setMetaSaving(true)
    setMetaError('')
    const { error: err } = await actions.tools.updateMeta({
      id: toolId,
      name: tool.name,
      schoolId: tool.schoolId,
      categoryIds: tool.categoryIds,
      headline: tool.headline,
      intensity: tool.intensity,
      sessionPhase: tool.sessionPhase,
      mcpDescription: tool.mcpDescription,
      enabled: tool.enabled === 1,
    })
    if (err) setMetaError('Failed to save metadata')
    setMetaSaving(false)
  }

  const patchGuide = async () => {
    if (!tool) return
    setGuideSaving(true)
    setGuideError('')
    const { error: err } = await actions.tools.updatePrompt({ id: toolId, prompt: tool.prompt ?? null })
    if (err) setGuideError('Failed to save guide')
    setGuideSaving(false)
  }

  const toggleCategory = (catId: string) => {
    setTool((t) => {
      if (!t) return null
      const has = t.categoryIds.includes(catId)
      return { ...t, categoryIds: has ? t.categoryIds.filter((c) => c !== catId) : [...t.categoryIds, catId] }
    })
  }

  if (isLoading) return <div className='text-slate-500 p-8'>Loading…</div>
  if (error || !tool) return <div className='text-red-600 p-8'>{error || 'Tool not found'}</div>

  return (
    <div className='space-y-6'>
      <div className='flex items-center gap-4'>
        <a href='/admin/tools' className='flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900'>
          <ArrowLeft className='h-4 w-4' />
          Back to Tools
        </a>
        <h1 className='text-2xl font-bold text-slate-900'>{tool.name}</h1>
        <span className='text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded font-mono'>{tool.id}</span>
      </div>

      <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
        {/* Left: Metadata */}
        <Card>
          <CardHeader>
            <CardTitle className='text-base'>Metadata</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Name</label>
              <Input
                value={tool.name}
                onChange={(e) => setTool((t) => t ? { ...t, name: e.target.value } : null)}
              />
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>School</label>
              <Select
                value={tool.schoolId ?? ''}
                onValueChange={(v) => setTool((t) => t ? { ...t, schoolId: v || null } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder='Select school…' />
                </SelectTrigger>
                <SelectContent>
                  {schools.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Categories</label>
              {categories.length === 0 ? (
                <p className='text-xs text-slate-400'>No categories yet. Add some in Settings.</p>
              ) : (
                <div className='space-y-1'>
                  {categories.map((cat) => (
                    <label key={cat.id} className='flex items-center gap-2 cursor-pointer'>
                      <input
                        type='checkbox'
                        checked={tool.categoryIds.includes(cat.id)}
                        onChange={() => toggleCategory(cat.id)}
                        className='h-4 w-4 rounded border-slate-300'
                      />
                      <span className='text-sm text-slate-700'>{cat.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Intensity</label>
              <Select
                value={tool.intensity ?? ''}
                onValueChange={(v) => setTool((t) => t ? { ...t, intensity: v || null } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder='Select…' />
                </SelectTrigger>
                <SelectContent>
                  {INTENSITIES.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Session Phase</label>
              <Select
                value={tool.sessionPhase ?? ''}
                onValueChange={(v) => setTool((t) => t ? { ...t, sessionPhase: v || null } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder='Select…' />
                </SelectTrigger>
                <SelectContent>
                  {PHASES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>MCP Description</label>
              <textarea
                className='w-full text-sm border border-slate-200 rounded-md px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-slate-900'
                rows={4}
                value={tool.mcpDescription ?? ''}
                onChange={(e) =>
                  setTool((t) => t ? { ...t, mcpDescription: e.target.value || null } : null)
                }
              />
            </div>

            <div className='flex items-center gap-2'>
              <Switch
                checked={tool.enabled === 1}
                onCheckedChange={(v) => setTool((t) => t ? { ...t, enabled: v ? 1 : 0 } : null)}
              />
              <label className='text-sm text-slate-600'>Enabled</label>
            </div>

            {metaError && <p className='text-xs text-red-600'>{metaError}</p>}

            <Button onClick={patchMeta} disabled={metaSaving} className='w-full'>
              <Save className='h-4 w-4 mr-2' />
              {metaSaving ? 'Saving…' : 'Save Metadata'}
            </Button>
          </CardContent>
        </Card>

        {/* Centre: Guide editor */}
        <Card className='lg:col-span-1'>
          <CardHeader className='flex flex-row items-center justify-between'>
            <CardTitle className='text-base'>Guide Template</CardTitle>
            <div className='flex items-center gap-2 text-xs text-slate-500'>
              <span>Preview</span>
              <Switch checked={showPreview} onCheckedChange={setShowPreview} />
            </div>
          </CardHeader>
          <CardContent className='space-y-4'>
            {showPreview ? (
              <MarkdownPreview
                template={tool.prompt ?? ''}
                parameters={tool.parameters}
              />
            ) : (
              <textarea
                className='w-full font-mono text-xs border border-slate-200 rounded-md px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-slate-900 h-[600px]'
                value={tool.prompt ?? ''}
                onChange={(e) => setTool((t) => t ? { ...t, prompt: e.target.value } : null)}
                placeholder={'Use {{variableName}} for substitution\n{{#if variableName}}...{{/if}} for conditionals'}
              />
            )}

            <p className='text-xs text-slate-400'>
              Syntax: <code className='bg-slate-100 px-1'>{'{{varName}}'}</code> substitution ·{' '}
              <code className='bg-slate-100 px-1'>{'{{#if varName}}...{{/if}}'}</code> conditional
            </p>

            {guideError && <p className='text-xs text-red-600'>{guideError}</p>}

            <Button onClick={patchGuide} disabled={guideSaving} className='w-full'>
              <Save className='h-4 w-4 mr-2' />
              {guideSaving ? 'Saving…' : 'Save Guide'}
            </Button>
          </CardContent>
        </Card>

        {/* Right: Parameters */}
        <Card>
          <CardHeader>
            <CardTitle className='text-base'>Parameters</CardTitle>
          </CardHeader>
          <CardContent>
            <ParameterTable
              toolId={toolId}
              params={tool.parameters}
              onChange={(params) => setTool((t) => t ? { ...t, parameters: params } : null)}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
