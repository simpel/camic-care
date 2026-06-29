import { useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/toggle'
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

export interface MethodParam {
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
  methodId: string
  params: MethodParam[]
  onChange: (params: MethodParam[]) => void
}

const emptyRow = (): Omit<MethodParam, 'id'> => ({
  name: '',
  label: '',
  type: 'string',
  description: null,
  required: 0,
  placeholder: null,
  sortOrder: 0,
})

export function ParameterTable({ methodId, params, onChange }: ParameterTableProps) {
  const [adding, setAdding] = useState(false)
  const [newRow, setNewRow] = useState(emptyRow())
  const [saving, setSaving] = useState(false)

  const handleDelete = async (param: MethodParam) => {
    if (!param.id) {
      onChange(params.filter((p) => p !== param))
      return
    }
    if (!confirm(`Delete parameter "${param.name}"?`)) return
    const res = await fetch(`/api/admin/methods/${methodId}/parameters/${param.id}`, {
      method: 'DELETE',
    })
    if (res.ok) onChange(params.filter((p) => p.id !== param.id))
  }

  const handleAdd = async () => {
    if (!newRow.name || !newRow.label) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/methods/${methodId}/parameters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRow.name,
          label: newRow.label,
          type: newRow.type,
          description: newRow.description,
          required: newRow.required === 1,
          placeholder: newRow.placeholder,
          sortOrder: params.length,
        }),
      })
      if (res.ok) {
        const created = await res.json() as MethodParam
        onChange([...params, created])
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
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => handleDelete(param)}
                  className='h-7 w-7 p-0 text-slate-400 hover:text-red-600'
                >
                  <Trash2 className='h-3.5 w-3.5' />
                </Button>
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
                  onValueChange={(v) => setNewRow((p) => ({ ...p, type: v }))}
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
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => { setAdding(false); setNewRow(emptyRow()) }}
                  className='h-7 w-7 p-0 text-slate-400'
                >
                  ✕
                </Button>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {adding ? (
        <Button size='sm' onClick={handleAdd} disabled={saving}>
          {saving ? 'Adding…' : 'Add Parameter'}
        </Button>
      ) : (
        <Button variant='outline' size='sm' onClick={() => setAdding(true)}>
          <Plus className='h-3.5 w-3.5 mr-1' />
          Add Parameter
        </Button>
      )}
    </div>
  )
}
