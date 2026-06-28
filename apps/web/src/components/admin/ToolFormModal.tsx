import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface ToolFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: ToolFormData) => Promise<void>
  initialData?: ToolFormData
}

export interface ToolFormData {
  id: string
  name: string
  description: string
  category?: string
}

export function ToolFormModal({ isOpen, onClose, onSubmit, initialData }: ToolFormModalProps) {
  const [formData, setFormData] = useState<ToolFormData>(
    initialData || { id: '', name: '', description: '', category: '' }
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      await onSubmit(formData)
      onClose()
    } catch (err) {
      setError('Failed to save tool')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initialData ? 'Edit Tool' : 'Add New Tool'}</DialogTitle>
          <DialogDescription>
            {initialData ? 'Update the tool details' : 'Create a new tool for the registry'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className='space-y-4'>
          {error && <div className='bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded'>{error}</div>}

          <div className='space-y-2'>
            <label className='text-sm font-medium'>Tool ID</label>
            <Input
              name='id'
              placeholder='e.g., reframing'
              value={formData.id}
              onChange={handleChange}
              disabled={!!initialData}
              required
            />
            {!initialData && <p className='text-xs text-slate-500'>Unique identifier for the tool</p>}
          </div>

          <div className='space-y-2'>
            <label className='text-sm font-medium'>Name</label>
            <Input
              name='name'
              placeholder='e.g., Reframing'
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>

          <div className='space-y-2'>
            <label className='text-sm font-medium'>Description</label>
            <Input
              name='description'
              placeholder='Brief description of the tool'
              value={formData.description}
              onChange={handleChange}
              required
            />
          </div>

          <div className='space-y-2'>
            <label className='text-sm font-medium'>Category (Optional)</label>
            <Input
              name='category'
              placeholder='e.g., CBT, Psychodynamic'
              value={formData.category || ''}
              onChange={handleChange}
            />
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              Cancel
            </Button>
            <Button type='submit' disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Tool'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
