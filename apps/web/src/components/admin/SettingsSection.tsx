import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { actions } from 'astro:actions'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'

export interface LookupItem {
  id: string
  name: string
}

interface Props {
  initialSchools: LookupItem[]
  initialCategories: LookupItem[]
}

const createSchema = z.object({ name: z.string().min(1, 'Name is required') })
type CreateForm = z.infer<typeof createSchema>

function deriveSlug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '-')
}

function LookupSection({
  title,
  items,
  onAdd,
  onDelete,
  deleteError,
}: {
  title: string
  items: LookupItem[]
  onAdd: (name: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  deleteError: string
}) {
  const form = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '' },
  })
  const [addError, setAddError] = useState('')

  const handleSubmit = async (data: CreateForm) => {
    setAddError('')
    try {
      await onAdd(data.name)
      form.reset()
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className='space-y-4'>
        {items.length === 0 ? (
          <p className='text-sm text-slate-500'>No {title.toLowerCase()} yet.</p>
        ) : (
          <div className='divide-y divide-slate-100'>
            {items.map((item) => (
              <div key={item.id} className='flex items-center justify-between py-2'>
                <div>
                  <span className='text-sm font-medium text-slate-900'>{item.name}</span>
                  <span className='ml-2 text-xs text-slate-400 font-mono'>{item.id}</span>
                </div>
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => onDelete(item.id)}
                  aria-label={`Delete ${item.name}`}
                >
                  <Trash2 className='h-4 w-4 text-slate-500' />
                </Button>
              </div>
            ))}
          </div>
        )}

        {deleteError && <p className='text-xs text-red-600'>{deleteError}</p>}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className='flex items-end gap-2'>
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem className='flex-1'>
                  <FormLabel className='text-xs'>Add new</FormLabel>
                  <FormControl>
                    <Input placeholder={`e.g. ${title === 'Schools' ? 'CBT' : 'Anxiety'}`} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' disabled={form.formState.isSubmitting}>
              <Plus className='h-4 w-4' />
              Add
            </Button>
          </form>
        </Form>

        {addError && <p className='text-xs text-red-600'>{addError}</p>}
      </CardContent>
    </Card>
  )
}

export function SettingsSection({ initialSchools, initialCategories }: Props) {
  const [schools, setSchools] = useState<LookupItem[]>(initialSchools)
  const [categories, setCategories] = useState<LookupItem[]>(initialCategories)
  const [schoolDeleteError, setSchoolDeleteError] = useState('')
  const [categoryDeleteError, setCategoryDeleteError] = useState('')

  const handleAddSchool = async (name: string) => {
    const { data, error } = await actions.schools.create({ id: deriveSlug(name), name })
    if (error) throw new Error(error.message)
    setSchools((prev) => [...prev, data as LookupItem].sort((a, b) => a.name.localeCompare(b.name)))
  }

  const handleDeleteSchool = async (id: string) => {
    setSchoolDeleteError('')
    const { error } = await actions.schools.delete({ id })
    if (error) { setSchoolDeleteError(error.message); return }
    setSchools((prev) => prev.filter((s) => s.id !== id))
  }

  const handleAddCategory = async (name: string) => {
    const { data, error } = await actions.categories.create({ id: deriveSlug(name), name })
    if (error) throw new Error(error.message)
    setCategories((prev) => [...prev, data as LookupItem].sort((a, b) => a.name.localeCompare(b.name)))
  }

  const handleDeleteCategory = async (id: string) => {
    setCategoryDeleteError('')
    const { error } = await actions.categories.delete({ id })
    if (error) { setCategoryDeleteError(error.message); return }
    setCategories((prev) => prev.filter((c) => c.id !== id))
  }

  return (
    <div className='space-y-6'>
      <LookupSection
        title='Schools'
        items={schools}
        onAdd={handleAddSchool}
        onDelete={handleDeleteSchool}
        deleteError={schoolDeleteError}
      />
      <LookupSection
        title='Categories'
        items={categories}
        onAdd={handleAddCategory}
        onDelete={handleDeleteCategory}
        deleteError={categoryDeleteError}
      />
    </div>
  )
}
