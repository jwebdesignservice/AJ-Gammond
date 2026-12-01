'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Archive, Loader2, Trash2 } from 'lucide-react'
import { StockItem } from '@/lib/stock'
import { deleteStockItem, setStockItemArchived } from '../actions'
import Modal from './Modal'
import { BTN_DANGER, BTN_SECONDARY, ErrorNote } from './ui'

interface Props {
  item: StockItem
  onClose: () => void
  /** Where to go after deleting (e.g. back to the list from a detail page). */
  redirectTo?: string
}

/** Delete with a gentler "archive instead" option that keeps the history. */
export default function DeleteItemModal({ item, onClose, redirectTo }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  const run = (action: () => Promise<{ error?: string }>) => {
    setError('')
    startTransition(async () => {
      const result = await action()
      if (result.error) {
        setError(result.error)
        return
      }
      if (redirectTo) router.push(redirectTo)
      router.refresh()
      onClose()
    })
  }

  return (
    <Modal
      title="Remove stock item"
      icon={Trash2}
      onClose={onClose}
      width="sm:max-w-md"
      footer={
        <>
          <button type="button" className={BTN_SECONDARY} onClick={onClose} disabled={pending}>Cancel</button>
          {!item.archived && (
            <button
              type="button"
              className={BTN_SECONDARY}
              disabled={pending}
              onClick={() => run(() => setStockItemArchived(item.id, true))}
            >
              <Archive className="w-4 h-4" />
              Archive instead
            </button>
          )}
          <button
            type="button"
            className={BTN_DANGER}
            disabled={pending}
            onClick={() => run(() => deleteStockItem(item.id))}
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            Delete
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-gray-600">
        <p>
          Delete <span className="font-semibold text-gray-900">{item.name}</span> and its full stock history?
          This cannot be undone.
        </p>
        {!item.archived && (
          <p>
            <span className="font-semibold text-gray-900">Archive</span> hides it from the stock list but keeps its
            history, and you can restore it at any time.
          </p>
        )}
        <ErrorNote message={error} />
      </div>
    </Modal>
  )
}
