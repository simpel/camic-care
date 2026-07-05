import { forwardRef, useImperativeHandle, useMemo, useState } from 'react'
import { actions } from 'astro:actions'
import { Trash2, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { DataTable } from '@/components/ui/data-table'
import type { ColumnDef } from '@tanstack/react-table'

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
  const [dialogParam, setDialogParam] = useState<Omit<ToolParam, 'id'> & { id?: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ToolParam | null>(null)

  useImperativeHandle(ref, () => ({ startAdding: () => setDialogParam(emptyRow()) }))

  const openEdit = (param: ToolParam) => setDialogParam({ ...param })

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

  const handleSave = async () => {
    if (!dialogParam || !dialogParam.name || !dialogParam.label) return
    setSaving(true)
    try {
      const common = {
        toolId,
        name: dialogParam.name,
        label: dialogParam.label,
        type: dialogParam.type as 'string' | 'number' | 'boolean',
        description: dialogParam.description,
        required: dialogParam.required === 1,
        placeholder: dialogParam.placeholder,
      }
      if (dialogParam.id) {
        const { data, error } = await actions.parameters.update({
          ...common,
          paramId: dialogParam.id,
          sortOrder: params.find(p => p.id === dialogParam.id)?.sortOrder ?? params.length,
        })
        if (!error && data) {
          onChange(params.map(p => p.id === dialogParam.id ? data as ToolParam : p))
          setDialogParam(null)
        }
      } else {
        const { data, error } = await actions.parameters.add({
          ...common,
          sortOrder: params.length,
        })
        if (!error && data) {
          onChange([...params, data as ToolParam])
          setDialogParam(null)
        }
      }
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<ColumnDef<ToolParam>[]>(() => [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.name}</span>
      ),
    },
    {
      accessorKey: 'label',
      header: 'Label',
      cell: ({ row }) => (
        <span className="text-sm">{row.original.label}</span>
      ),
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{row.original.type}</span>
      ),
    },
    {
      accessorKey: 'required',
      header: 'Required',
      cell: ({ row }) => (
        <span className={`text-xs ${row.original.required ? 'text-orange-600' : 'text-muted-foreground'}`}>
          {row.original.required ? 'Yes' : 'No'}
        </span>
      ),
    },
    {
      accessorKey: 'placeholder',
      header: 'Placeholder',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground truncate block max-w-[200px]">
          {row.original.placeholder ?? '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex gap-1">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openEdit(row.original)}
                    className="size-7 text-muted-foreground hover:text-foreground"
                  />
                }
              >
                <Pencil className="h-3.5 w-3.5" />
              </TooltipTrigger>
              <TooltipContent>Edit parameter</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => { e.stopPropagation(); handleDelete(row.original) }}
                    className="size-7 text-muted-foreground hover:text-destructive"
                  />
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </TooltipTrigger>
              <TooltipContent>Delete parameter</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      ),
    },
  ], [params])

  return (
    <div className="space-y-4">
      <DataTable
        columns={columns}
        data={params}
        emptyMessage="No parameters yet."
        getRowId={(row) => String(row.id ?? row.name)}
      />

      <Dialog open={!!dialogParam} onOpenChange={(open) => !open && setDialogParam(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogParam?.id ? 'Edit parameter' : 'Add parameter'}</DialogTitle>
          </DialogHeader>
          {dialogParam && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input
                  className="font-mono text-sm"
                  placeholder="variableName"
                  value={dialogParam.name}
                  onChange={(e) => setDialogParam((p) => p ? { ...p, name: e.target.value } : p)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Label</Label>
                <Input
                  placeholder="Human Label"
                  value={dialogParam.label}
                  onChange={(e) => setDialogParam((p) => p ? { ...p, label: e.target.value } : p)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Input
                  placeholder="Short description (optional)"
                  value={dialogParam.description ?? ''}
                  onChange={(e) => setDialogParam((p) => p ? { ...p, description: e.target.value || null } : p)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={dialogParam.type}
                  onValueChange={(v) => v !== null && setDialogParam((p) => p ? { ...p, type: v } : p)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="string">string</SelectItem>
                    <SelectItem value="number">number</SelectItem>
                    <SelectItem value="boolean">boolean</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Placeholder</Label>
                <Input
                  placeholder="e.g. shame, fear"
                  value={dialogParam.placeholder ?? ''}
                  onChange={(e) => setDialogParam((p) => p ? { ...p, placeholder: e.target.value || null } : p)}
                />
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  id="required-switch"
                  checked={dialogParam.required === 1}
                  onCheckedChange={(v) => setDialogParam((p) => p ? { ...p, required: v ? 1 : 0 } : p)}
                />
                <Label htmlFor="required-switch">Required</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogParam(null)}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={saving || !dialogParam?.name || !dialogParam?.label}
            >
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
})
