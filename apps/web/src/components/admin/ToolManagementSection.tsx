import { useState } from 'react'
import { actions } from 'astro:actions'
import { Trash2, Plus, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/toggle'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ToolFormModal, type ToolFormData } from './ToolFormModal'

export interface Tool {
  id: string
  name: string
  description: string
  category?: string
  enabled: number | null
  internal?: boolean
}

interface Props {
  initialTools: Tool[]
}

export function ToolManagementSection({ initialTools }: Props) {
  const [tools, setTools] = useState<Tool[]>(initialTools)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingTool, setEditingTool] = useState<Tool | null>(null)

  const fetchTools = async () => {
    const { data, error } = await actions.tools.list()
    if (error) { console.error('Failed to fetch tools:', error); return }
    setTools(
      ((data as Record<string, unknown>[]) ?? []).map((m) => ({
        id: m.id as string,
        name: m.name as string,
        description: ((m.headline ?? m.concept ?? m.description ?? '') as string),
        category: (m.schoolName as string | undefined) ?? undefined,
        enabled: m.enabled as number | null,
        internal: m.internal === true,
      }))
    )
  }

  const handleAddTool = async (data: ToolFormData) => {
    const { error } = await actions.tools.updateMeta({ id: data.id, name: data.name })
    if (error) throw new Error('Failed to create tool')
    setIsModalOpen(false)
    await fetchTools()
  }

  const handleToggleTool = async (toolId: string) => {
    const tool = tools.find((t) => t.id === toolId)
    const { error } = await actions.tools.toggle({ id: toolId, enabled: tool?.enabled === 0 })
    if (error) throw new Error('Failed to toggle tool')
    await fetchTools()
  }

  const handleDeleteTool = async (toolId: string) => {
    if (!confirm('Are you sure you want to delete this tool?')) return
    const { error } = await actions.tools.delete({ id: toolId })
    if (error) throw new Error('Failed to delete tool')
    await fetchTools()
  }

  return (
    <>
      <Card>
        <CardHeader className='flex flex-row items-center justify-between'>
          <CardTitle>Manage Tools</CardTitle>
          <Button onClick={() => setIsModalOpen(true)} className='flex items-center gap-2'>
            <Plus className='h-4 w-4' />
            Add Tool
          </Button>
        </CardHeader>
        <CardContent>
          {tools.length === 0 ? (
            <p className='text-slate-500 text-center py-8'>No tools yet. Create one to get started.</p>
          ) : (
            <div className='space-y-3'>
              {tools.map((tool) => (
                <div
                  key={tool.id}
                  className={`flex items-center justify-between p-4 border border-slate-200 rounded-lg${tool.internal ? ' opacity-50' : ''}`}
                >
                  <div className='flex-1'>
                    <div className='flex items-center gap-2'>
                      <h3 className='font-medium text-slate-900'>{tool.name}</h3>
                      {tool.internal && (
                        <Badge variant='secondary' className='text-xs'>Internal</Badge>
                      )}
                    </div>
                    <p className='text-sm text-slate-600'>{tool.description}</p>
                    {tool.category && <p className='text-xs text-slate-500 mt-1'>{tool.category}</p>}
                  </div>
                  {!tool.internal && (
                    <div className='flex items-center gap-4'>
                      <div className='flex items-center gap-2'>
                        <label className='text-sm text-slate-600'>Enabled</label>
                        <Switch
                          checked={tool.enabled === 1}
                          onCheckedChange={() => handleToggleTool(tool.id)}
                        />
                      </div>
                      <a href={`/admin/tools/${tool.id}`}>
                        <Button variant='outline' size='sm'>
                          <Pencil className='h-3.5 w-3.5' />
                          Edit Content
                        </Button>
                      </a>
                      <Button
                        variant='destructive'
                        size='sm'
                        onClick={() => handleDeleteTool(tool.id)}
                      >
                        <Trash2 className='h-4 w-4' />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ToolFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setEditingTool(null)
        }}
        onSubmit={handleAddTool}
        initialData={editingTool || undefined}
      />
    </>
  )
}
