import { useState, useMemo, forwardRef, useImperativeHandle, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { actions } from 'astro:actions'
import { type ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/modal'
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
import { DataTable, SectionHeader } from '@/components/ui/data-table'

export interface Category {
  id: string
  name: string
  createdAt: string
}

interface Props {
  initialCategories: Category[]
}

interface FormValues {
  id: string
  name: string
}

interface DialogState {
  open: boolean
  mode: 'add' | 'edit'
  item?: Category
}

interface CategoriesTableHandle {
  startAdding: () => void
}

const CategoriesTable = forwardRef<CategoriesTableHandle, { initialCategories: Category[]; globalFilter: string }>(
  function CategoriesTable({ initialCategories, globalFilter }, ref) {
    const [categories, setCategories] = useState<Category[]>(initialCategories)
    const [dialog, setDialog] = useState<DialogState>({ open: false, mode: 'add' })
    const [serverError, setServerError] = useState<string | null>(null)
    const [pendingDelete, setPendingDelete] = useState<string | null>(null)

    const form = useForm<FormValues>({ defaultValues: { id: '', name: '' } })

    const refresh = async () => {
      const { data } = await actions.categories.list()
      setCategories((data as { categories: Category[] })?.categories ?? [])
    }

    const openAdd = () => {
      form.reset({ id: '', name: '' })
      setServerError(null)
      setDialog({ open: true, mode: 'add' })
    }

    const openEdit = (item: Category) => {
      form.reset({ id: item.id, name: item.name })
      setServerError(null)
      setDialog({ open: true, mode: 'edit', item })
    }

    const closeDialog = () => {
      setDialog((d) => ({ ...d, open: false }))
      form.reset()
      setServerError(null)
    }

    const onSubmit = async (values: FormValues) => {
      setServerError(null)
      if (dialog.mode === 'add') {
        const { error } = await actions.categories.create({ id: values.id.trim(), name: values.name.trim() })
        if (error) { setServerError(error.message); return }
      } else {
        const { error } = await actions.categories.update({ id: dialog.item!.id, name: values.name.trim() })
        if (error) { setServerError(error.message); return }
      }
      closeDialog()
      await refresh()
    }

    const confirmDelete = async () => {
      if (!pendingDelete) return
      const { error } = await actions.categories.delete({ id: pendingDelete })
      setPendingDelete(null)
      if (error) { setServerError(error.message); return }
      await refresh()
    }

    useImperativeHandle(ref, () => ({ startAdding: openAdd }))

    const columns = useMemo<ColumnDef<Category>[]>(
      () => [
        {
          accessorKey: 'id',
          header: 'ID',
          cell: ({ row }) => (
            <span className="font-mono text-xs text-muted-foreground">{row.original.id}</span>
          ),
        },
        {
          accessorKey: 'name',
          header: 'Name',
          cell: ({ row }) => (
            <span className="font-medium">{row.original.name}</span>
          ),
          filterFn: 'includesString',
        },
        {
          id: 'actions',
          header: '',
          cell: ({ row }) => (
            <TooltipProvider>
              <div className="flex items-center justify-end gap-2">
                <Tooltip>
                  <TooltipTrigger>
                    <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(row.original)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Edit category</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger>
                    <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => setPendingDelete(row.original.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Delete category</TooltipContent>
                </Tooltip>
              </div>
            </TooltipProvider>
          ),
        },
      ],
      []
    )

    return (
      <>
        {serverError && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2 mb-4">{serverError}</p>
        )}

        <DataTable
          columns={columns}
          data={categories}
          filterValue={globalFilter}
          emptyMessage="No categories found."
        />

        <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete category?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete &quot;{pendingDelete}&quot;. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant='destructive' onClick={confirmDelete}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog open={dialog.open} onOpenChange={(open) => !open && closeDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{dialog.mode === 'add' ? 'Add Category' : 'Edit Category'}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                {serverError && (
                  <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{serverError}</p>
                )}
                {dialog.mode === 'add' && (
                  <FormField
                    control={form.control}
                    name="id"
                    rules={{ required: 'ID is required' }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>ID</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. anxiety" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                <FormField
                  control={form.control}
                  name="name"
                  rules={{ required: 'Name is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Anxiety" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
                  <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? 'Saving...' : 'Save'}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </>
    )
  }
)

export function CategoryManagementSection({ initialCategories }: Props) {
  const tableRef = useRef<CategoriesTableHandle>(null)
  const [globalFilter, setGlobalFilter] = useState('')

  return (
    <SectionHeader
      heading="Categories"
      actions={
        <Button onClick={() => tableRef.current?.startAdding()}>
          <Plus className="h-4 w-4" />
          Add Category
        </Button>
      }
      filter={
        <Input
          placeholder="Filter categories..."
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          className="w-full"
        />
      }
    >
      <CategoriesTable ref={tableRef} initialCategories={initialCategories} globalFilter={globalFilter} />
    </SectionHeader>
  )
}
