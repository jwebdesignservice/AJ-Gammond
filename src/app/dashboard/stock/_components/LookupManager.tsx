'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, MapPin, Pencil, Plus, Tag, Trash2, X } from 'lucide-react'
import { createLookup, deleteLookup, renameLookup } from '../actions'
import { BTN_PRIMARY, ErrorNote, FIELD } from './ui'

export interface LookupEntry {
  id: string
  name: string
  itemCount: number
}

interface Props {
  table: 'stock_categories' | 'stock_locations'
  title: string
  description: string
  placeholder: string
  entries: LookupEntry[]
}

/** Add, rename and remove categories or locations. */
export default function LookupManager({ table, title, description, placeholder, entries }: Props) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const Icon = table === 'stock_categories' ? Tag : MapPin
  const noun = table === 'stock_categories' ? 'category' : 'location'

  const run = (action: () => Promise<{ error?: string }>, after?: () => void) => {
    setError('')
    startTransition(async () => {
      const result = await action()
      if (result.error) {
        setError(result.error)
        return
      }
      after?.()
      router.refresh()
    })
  }

  const remove = (entry: LookupEntry) => {
    const message = entry.itemCount
      ? `Remove "${entry.name}"? ${entry.itemCount} item${entry.itemCount === 1 ? '' : 's'} will be left without a ${noun}; the items themselves are kept.`
      : `Remove "${entry.name}"?`
    if (confirm(message)) run(() => deleteLookup(table, entry.id))
  }

  return (
    <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] h-fit">
      <div className="px-4 py-3 border-b border-gray-100">
        <h3 className="flex items-center gap-2 font-bold text-gray-900 text-sm">
          <Icon className="w-4 h-4 text-gray-400" />
          {title}
          <span className="text-gray-400 font-normal">({entries.length})</span>
        </h3>
        <p className="text-xs text-gray-500 mt-0.5">{description}</p>
      </div>

      <form
        className="flex gap-2 p-4 border-b border-gray-50"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => createLookup(table, name), () => setName(''))
        }}
      >
        <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} />
        <button type="submit" className={BTN_PRIMARY} disabled={pending || !name.trim()}>
          {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Add
        </button>
      </form>

      {error && <div className="px-4 pt-3"><ErrorNote message={error} /></div>}

      {entries.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-gray-500">No {noun === 'category' ? 'categories' : 'locations'} yet.</p>
      ) : (
        <ul className="divide-y divide-gray-50">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2 px-4 py-2.5">
              {editingId === entry.id ? (
                <form
                  className="flex flex-1 items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    run(() => renameLookup(table, entry.id, editName), () => setEditingId(null))
                  }}
                >
                  <input className={`${FIELD} h-9`} value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                  <button type="submit" className="p-2 rounded-[3px] text-green-700 hover:bg-green-50" aria-label="Save name" disabled={pending}>
                    <Check className="w-4 h-4" />
                  </button>
                  <button type="button" className="p-2 rounded-[3px] text-gray-400 hover:bg-gray-100" aria-label="Cancel" onClick={() => setEditingId(null)}>
                    <X className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="flex-1 text-sm font-medium text-gray-900 truncate">{entry.name}</span>
                  <span className="text-xs text-gray-400 whitespace-nowrap">
                    {entry.itemCount} item{entry.itemCount === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    className="p-2 rounded-[3px] text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                    aria-label={`Rename ${entry.name}`}
                    onClick={() => { setEditingId(entry.id); setEditName(entry.name); setError('') }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    className="p-2 rounded-[3px] text-gray-400 hover:text-red-600 hover:bg-red-50"
                    aria-label={`Remove ${entry.name}`}
                    onClick={() => remove(entry)}
                    disabled={pending}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
