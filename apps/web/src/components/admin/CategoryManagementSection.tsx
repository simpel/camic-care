import { useState, useMemo } from 'react'
import { actions } from 'astro:actions'
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table'
import { Plus, Pencil, Trash2, Check, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export interface Category {
  id: string
  name: string
  createdAt: string
}

interface Props {
  initialCategories: Category[]
}

export function CategoryManagementSection({ initialCategories }: Props) {
  const [categories, setCategories] = useState<Category[]>(initialCategories)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [globalFilter, setGlobalFilter] = useState('')
  const [error, setError] = useState<string | null>(null)

  const refresh = async () => {
    const { data } = await actions.categories.list()
    setCategories((data as { categories: Category[] })?.categories ?? [])
  }

  const handleAdd = async () => {
    setError(null)
    const { error } = await actions.categories.create({ id: newId.trim(), name: newName.trim() })
    if (error) { setError(error.message); return }
    setNewId('')
    setNewName('')
    setShowAdd(false)
    await refresh()
  }

  const startEdit = (category: Category) => {
    setEditingId(category.id)
    setEditName(category.name)
    setError(null)
  }

  const handleUpdate = async (id: string) => {
    setError(null)
    const { error } = await actions.categories.update({ id, name: editName.trim() })
    if (error) { setError(error.message); return }
    setEditingId(null)
    await refresh()
  }

  const handleDelete = async (id: string) => {
    if (!confirm(`Delete category "${id}"?`)) return
    setError(null)
    const { error } = await actions.categories.delete({ id })
    if (error) { setError(error.message); return }
    await refresh()
  }

  const columns = useMemo<ColumnDef<Category>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-500">{row.original.id}</span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => {
          const cat = row.original
          if (editingId === cat.id) {
            return (
              <div className="flex items-center gap-2">
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleUpdate(cat.id)}
                  className="h-8"
                  autoFocus
                />
                <Button size="sm" onClick={() => handleUpdate(cat.id)} disabled={!editName.trim()}>
                  <Check className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )
          }
          return <span className="font-medium text-slate-900">{cat.name}</span>
        },
        filterFn: 'includesString',
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const cat = row.original
          if (editingId === cat.id) return null
          return (
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => startEdit(cat)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button variant="destructive" size="sm" onClick={() => handleDelete(cat.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )
        },
      },
    ],
    [editingId, editName]
  )

  const table = useReactTable({
    data: categories,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  })

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Categories</CardTitle>
        <Button onClick={() => { setShowAdd(true); setError(null) }}>
          <Plus className="h-4 w-4" />
          Add Category
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
        )}

        {showAdd && (
          <div className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50">
            <Input
              placeholder="id (e.g. anxiety)"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className="w-44"
            />
            <Input
              placeholder="Name (e.g. Anxiety)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            />
            <Button size="sm" onClick={handleAdd} disabled={!newId.trim() || !newName.trim()}>
              <Check className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setShowAdd(false); setNewId(''); setNewName(''); setError(null) }}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Input
            placeholder="Filter categories..."
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            className="max-w-xs"
          />
          <span className="text-sm text-slate-500 ml-auto">
            {table.getFilteredRowModel().rows.length} of {categories.length}
          </span>
        </div>

        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead key={header.id}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-8 text-slate-500">
                  No categories found.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-500">
            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
