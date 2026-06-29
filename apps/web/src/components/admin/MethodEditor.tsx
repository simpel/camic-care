import { useEffect, useState } from 'react'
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
import { ParameterTable, type MethodParam } from './ParameterTable'

interface Method {
  id: string
  name: string
  school: string
  headline: string
  concept: string
  howItWorks: string
  whenToUse: string[]
  useCases: string[]
  examplePrompts: string[]
  notSuitableWhen?: string | null
  guide?: string | null
  intensity?: string | null
  sessionPhase?: string | null
  mcpDescription?: string | null
  enabled: number
  parameters: MethodParam[]
}

interface MethodEditorProps {
  methodId: string
}

const SCHOOLS = [
  'CBT', 'Psychodynamic', 'Humanistic', 'ACT', 'DBT',
  'Behavioral', 'Mindfulness', 'Somatic', 'Narrative', 'SFBT', 'Meta',
]
const INTENSITIES = ['low', 'medium', 'high']
const PHASES = ['opening', 'exploration', 'intervention', 'consolidation']

export function MethodEditor({ methodId }: MethodEditorProps) {
  const [method, setMethod] = useState<Method | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const [metaSaving, setMetaSaving] = useState(false)
  const [guideSaving, setGuideSaving] = useState(false)
  const [metaError, setMetaError] = useState('')
  const [guideError, setGuideError] = useState('')

  useEffect(() => {
    fetch(`/api/admin/methods/${methodId}`)
      .then((r) => r.json())
      .then((data: Method) => {
        setMethod(data)
        setIsLoading(false)
      })
      .catch(() => {
        setError('Failed to load method')
        setIsLoading(false)
      })
  }, [methodId])

  const patchMeta = async () => {
    if (!method) return
    setMetaSaving(true)
    setMetaError('')
    try {
      const res = await fetch(`/api/admin/methods/${methodId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: method.name,
          school: method.school,
          headline: method.headline,
          intensity: method.intensity,
          sessionPhase: method.sessionPhase,
          mcpDescription: method.mcpDescription,
          enabled: method.enabled === 1,
        }),
      })
      if (!res.ok) throw new Error()
    } catch {
      setMetaError('Failed to save metadata')
    } finally {
      setMetaSaving(false)
    }
  }

  const patchGuide = async () => {
    if (!method) return
    setGuideSaving(true)
    setGuideError('')
    try {
      const res = await fetch(`/api/admin/methods/${methodId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guide: method.guide }),
      })
      if (!res.ok) throw new Error()
    } catch {
      setGuideError('Failed to save guide')
    } finally {
      setGuideSaving(false)
    }
  }

  if (isLoading) return <div className='text-slate-500 p-8'>Loading…</div>
  if (error || !method) return <div className='text-red-600 p-8'>{error || 'Method not found'}</div>

  return (
    <div className='space-y-6'>
      <div className='flex items-center gap-4'>
        <a href='/admin/tools' className='flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900'>
          <ArrowLeft className='h-4 w-4' />
          Back to Tools
        </a>
        <h1 className='text-2xl font-bold text-slate-900'>{method.name}</h1>
        <span className='text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded font-mono'>{method.id}</span>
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
                value={method.name}
                onChange={(e) => setMethod((m) => m && { ...m, name: e.target.value })}
              />
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>School</label>
              <Select
                value={method.school}
                onValueChange={(v) => setMethod((m) => m && { ...m, school: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCHOOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <label className='text-xs font-medium text-slate-600'>Intensity</label>
              <Select
                value={method.intensity ?? ''}
                onValueChange={(v) => setMethod((m) => m && { ...m, intensity: v || null })}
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
                value={method.sessionPhase ?? ''}
                onValueChange={(v) => setMethod((m) => m && { ...m, sessionPhase: v || null })}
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
                value={method.mcpDescription ?? ''}
                onChange={(e) =>
                  setMethod((m) => m && { ...m, mcpDescription: e.target.value || null })
                }
              />
            </div>

            <div className='flex items-center gap-2'>
              <Switch
                checked={method.enabled === 1}
                onCheckedChange={(v) => setMethod((m) => m && { ...m, enabled: v ? 1 : 0 })}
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
                template={method.guide ?? ''}
                parameters={method.parameters}
              />
            ) : (
              <textarea
                className='w-full font-mono text-xs border border-slate-200 rounded-md px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-slate-900 h-[600px]'
                value={method.guide ?? ''}
                onChange={(e) => setMethod((m) => m && { ...m, guide: e.target.value })}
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
              methodId={methodId}
              params={method.parameters}
              onChange={(params) => setMethod((m) => m && { ...m, parameters: params })}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
