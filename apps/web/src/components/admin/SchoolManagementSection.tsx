import { useState } from 'react'
import { actions } from 'astro:actions'
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export interface School {
  id: string
  name: string
  createdAt: string
}

interface Props {
  initialSchools: School[]
}

export function SchoolManagementSection({ initialSchools }: Props) {
  const [schools, setSchools] = useState<School[]>(initialSchools)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = async () => {
    const { data } = await actions.schools.list()
    setSchools((data as { schools: School[] })?.schools ?? [])
  }

  const handleAdd = async () => {
    setError(null)
    const { error } = await actions.schools.create({ id: newId.trim(), name: newName.trim() })
    if (error) { setError(error.message); return }
    setNewId('')
    setNewName('')
    setShowAdd(false)
    await refresh()
  }

  const startEdit = (school: School) => {
    setEditingId(school.id)
    setEditName(school.name)
    setError(null)
  }

  const handleUpdate = async (id: string) => {
    setError(null)
    const { error } = await actions.schools.update({ id, name: editName.trim() })
    if (error) { setError(error.message); return }
    setEditingId(null)
    await refresh()
  }

  const handleDelete = async (id: string) => {
    if (!confirm(`Delete school "${id}"? This will fail if any tools reference it.`)) return
    setError(null)
    const { error } = await actions.schools.delete({ id })
    if (error) { setError(error.message); return }
    await refresh()
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Therapeutic Schools</CardTitle>
        <Button onClick={() => { setShowAdd(true); setError(null) }}>
          <Plus className="h-4 w-4" />
          Add School
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
        )}

        {showAdd && (
          <div className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50">
            <Input
              placeholder="id (e.g. cbt)"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className="w-40"
            />
            <Input
              placeholder="Name (e.g. CBT)"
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

        {schools.length === 0 && !showAdd ? (
          <p className="text-slate-500 text-center py-8">No schools yet.</p>
        ) : (
          <div className="space-y-2">
            {schools.map((school) => (
              <div key={school.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                {editingId === school.id ? (
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-sm text-slate-400 font-mono w-28 shrink-0">{school.id}</span>
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleUpdate(school.id)}
                      className="flex-1"
                      autoFocus
                    />
                    <Button size="sm" onClick={() => handleUpdate(school.id)} disabled={!editName.trim()}>
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div>
                      <span className="font-medium text-slate-900">{school.name}</span>
                      <span className="ml-2 text-xs text-slate-400 font-mono">{school.id}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => startEdit(school)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => handleDelete(school.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
