import { forwardRef, useImperativeHandle, useState } from 'react'
import { actions } from 'astro:actions'
import { Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export interface ToolParam {
  id?: number
  name: string
  label: string
  type: string
  description: string | null
  required: number
  placeholder: string | null
  sortOrder?: number
}

interface ParameterTableProps {
  toolId: string
  params: ToolParam[]
  onChange: (params: ToolParam[]) => void
}

export interface ParameterTableHandle {
  startAdding: () => void
}

const emptyRow = (): Omit<ToolParam, 'id'> => ({
  name: '',
  label: '',
  type: 'string',
  description: null,
  required: 0,
  placeholder: null,
  sortOrder: 0,
})

export const ParameterTable = forwardRef<ParameterTableHandle, ParameterTableProps>(
function ParameterTable({ toolId, params, onChange }: ParameterTableProps, ref) {
  const [adding, setAdding] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ToolParam | null>(null)

  useImperativeHandle(ref, () => ({ startAdding: () => setAdding(true) }))
  const [newRow, setNewRow] = useState(emptyRow())
  const [saving, setSaving] = useState(false)

  const handleDelete = (param: ToolParam) => {
    if (!param.id) {
      onChange(params.filter((p) => p !== param))
      return
    }
    setPendingDelete(param)
  }

  const confirmDelete = async () => {
    if (!pendingDelete?.id) return
    const { error } = await actions.parameters.remove({ toolId, paramId: pendingDelete.id })
    if (!error) onChange(params.filter((p) => p.id !== pendingDelete.id))
    setPendingDelete(null)
  }

  const handleAdd = async () => {
    if (!newRow.name || !newRow.label) return
    setSaving(true)
    try {
      const { data, error } = await actions.parameters.add({
        toolId,
        name: newRow.name,
        label: newRow.label,
        type: newRow.type as 'string' | 'number' | 'boolean',
        description: newRow.description,
        required: newRow.required === 1,
        placeholder: newRow.placeholder,
        sortOrder: params.length,
      })
      if (!error && data) {
        onChange([...params, data as ToolParam])
        setAdding(false)
        setNewRow(emptyRow())
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='space-y-3'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Label</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Required</TableHead>
            <TableHead>Placeholder</TableHead>
            <TableHead className='w-10'></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {params.map((param) => (
            <TableRow key={param.id ?? param.name}>
              <TableCell className='font-mono text-xs'>{param.name}</TableCell>
              <TableCell className='text-sm'>{param.label}</TableCell>
              <TableCell className='text-xs text-slate-500'>{param.type}</TableCell>
              <TableCell>
                <span className={`text-xs ${param.required ? 'text-orange-600' : 'text-slate-400'}`}>
                  {param.required ? 'Yes' : 'No'}
                </span>
              </TableCell>
              <TableCell className='text-xs text-slate-500 max-w-[200px] truncate'>
                {param.placeholder ?? '—'}
              </TableCell>
              <TableCell>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        onClick={() => handleDelete(param)}
                        className='size-7 text-slate-400 hover:text-destructive'
                      >
                        <Trash2 className='h-3.5 w-3.5' />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Delete parameter</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </TableCell>
            </TableRow>
          ))}

          {adding && (
            <TableRow>
              <TableCell>
                <Input
                  className='h-7 text-xs font-mono'
                  placeholder='variableName'
                  value={newRow.name}
                  onChange={(e) => setNewRow((p) => ({ ...p, name: e.target.value }))}
                />
              </TableCell>
              <TableCell>
                <Input
                  className='h-7 text-xs'
                  placeholder='Human Label'
                  value={newRow.label}
                  onChange={(e) => setNewRow((p) => ({ ...p, label: e.target.value }))}
                />
              </TableCell>
              <TableCell>
                <Select
                  value={newRow.type}
                  onValueChange={(v) => setNewRow((p) => ({ ...p, type: v ?? p.type }))}
                >
                  <SelectTrigger className='h-7 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='string'>string</SelectItem>
                    <SelectItem value='number'>number</SelectItem>
                    <SelectItem value='boolean'>boolean</SelectItem>
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell>
                <Switch
                  checked={newRow.required === 1}
                  onCheckedChange={(v) => setNewRow((p) => ({ ...p, required: v ? 1 : 0 }))}
                />
              </TableCell>
              <TableCell>
                <Input
                  className='h-7 text-xs'
                  placeholder='e.g. shame, fear'
                  value={newRow.placeholder ?? ''}
                  onChange={(e) =>
                    setNewRow((p) => ({ ...p, placeholder: e.target.value || null }))
                  }
                />
              </TableCell>
              <TableCell>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        onClick={() => { setAdding(false); setNewRow(emptyRow()) }}
                        className='size-7 text-slate-400'
                      >
                        <X className='h-3.5 w-3.5' />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Cancel</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {adding && (
        <Button size='sm' onClick={handleAdd} disabled={saving}>
          {saving ? 'Adding…' : 'Confirm Add'}
        </Button>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete parameter?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete &quot;{pendingDelete?.name}&quot;. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant='destructive' onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
})
