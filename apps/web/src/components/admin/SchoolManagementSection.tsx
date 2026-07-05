import { useState, useMemo, forwardRef, useImperativeHandle, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { actions } from 'astro:actions'
import { type ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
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

export interface School {
  id: string
  name: string
  slug: string | null
  description: string | null
  createdAt: string
}

interface Props {
  initialSchools: School[]
}

interface FormValues {
  id: string
  name: string
  slug: string
  description: string
}

interface DialogState {
  open: boolean
  mode: 'add' | 'edit'
  item?: School
}

interface SchoolsTableHandle {
  startAdding: () => void
}

function slugify(val: string) {
  return val.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
}

const SchoolsTable = forwardRef<SchoolsTableHandle, { initialSchools: School[]; globalFilter: string }>(
  function SchoolsTable({ initialSchools, globalFilter }, ref) {
    const [schools, setSchools] = useState<School[]>(initialSchools)
    const [dialog, setDialog] = useState<DialogState>({ open: false, mode: 'add' })
    const [serverError, setServerError] = useState<string | null>(null)
    const [pendingDelete, setPendingDelete] = useState<string | null>(null)

    const form = useForm<FormValues>({ defaultValues: { id: '', name: '', slug: '', description: '' } })

    const refresh = async () => {
      const { data } = await actions.schools.list()
      setSchools((data as { schools: School[] })?.schools ?? [])
    }

    const openAdd = () => {
      form.reset({ id: '', name: '', slug: '', description: '' })
      setServerError(null)
      setDialog({ open: true, mode: 'add' })
    }

    const openEdit = (item: School) => {
      form.reset({ id: item.id, name: item.name, slug: item.slug ?? '', description: item.description ?? '' })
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
        const { error } = await actions.schools.create({
          id: values.id.trim(),
          name: values.name.trim(),
          slug: values.slug.trim(),
          description: values.description.trim() || undefined,
        })
        if (error) { setServerError(error.message); return }
      } else {
        const { error } = await actions.schools.update({
          id: dialog.item!.id,
          name: values.name.trim(),
          slug: values.slug.trim(),
          description: values.description.trim() || undefined,
        })
        if (error) { setServerError(error.message); return }
      }
      closeDialog()
      await refresh()
    }

    const confirmDelete = async () => {
      if (!pendingDelete) return
      const { error } = await actions.schools.delete({ id: pendingDelete })
      setPendingDelete(null)
      if (error) { setServerError(error.message); return }
      await refresh()
    }

    useImperativeHandle(ref, () => ({ startAdding: openAdd }))

    const columns = useMemo<ColumnDef<School>[]>(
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
          cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
          filterFn: 'includesString',
        },
        {
          accessorKey: 'slug',
          header: 'Slug',
          cell: ({ row }) => (
            <span className="font-mono text-xs text-muted-foreground">{row.original.slug ?? '—'}</span>
          ),
        },
        {
          accessorKey: 'description',
          header: 'Description',
          cell: ({ row }) => (
            <span className="text-xs text-muted-foreground line-clamp-1 max-w-xs">
              {row.original.description ?? '—'}
            </span>
          ),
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
                  <TooltipContent>Edit school</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger>
                    <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => setPendingDelete(row.original.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Delete school</TooltipContent>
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
          data={schools}
          filterValue={globalFilter}
          emptyMessage="No schools found."
        />

        <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete school?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete &quot;{pendingDelete}&quot;. This will fail if any tools reference it.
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
              <DialogTitle>{dialog.mode === 'add' ? 'Add School' : 'Edit School'}</DialogTitle>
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
                          <Input placeholder="e.g. cbt" {...field} />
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
                        <Input
                          placeholder="e.g. Cognitive Behavioural Therapy"
                          {...field}
                          onChange={(e) => {
                            field.onChange(e)
                            if (dialog.mode === 'add') {
                              form.setValue('slug', slugify(e.target.value))
                            }
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="slug"
                  rules={{ required: 'Slug is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Slug</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. cbt" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Brief description of this therapeutic approach…"
                          rows={3}
                          {...field}
                        />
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

export function SchoolManagementSection({ initialSchools }: Props) {
  const tableRef = useRef<SchoolsTableHandle>(null)
  const [globalFilter, setGlobalFilter] = useState('')

  return (
    <SectionHeader
      heading="Therapeutic Schools"
      actions={
        <Button onClick={() => tableRef.current?.startAdding()}>
          <Plus className="h-4 w-4" />
          Add School
        </Button>
      }
      filter={
        <Input
          placeholder="Filter schools..."
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          className="w-full"
        />
      }
    >
      <SchoolsTable ref={tableRef} initialSchools={initialSchools} globalFilter={globalFilter} />
    </SectionHeader>
  )
}
