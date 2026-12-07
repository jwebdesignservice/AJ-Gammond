'use client'

import { useEffect } from 'react'
import type { LucideIcon } from 'lucide-react'
import { X } from 'lucide-react'

interface Props {
  title: string
  icon?: LucideIcon
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
  /** Tailwind max-width class for the dialog on larger screens. */
  width?: string
}

/** Bottom sheet on phones, centred dialog from tablet up. Escape or the backdrop closes it. */
export default function Modal({ title, icon: Icon, onClose, children, footer, width = 'sm:max-w-lg' }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <div className={`relative w-full ${width} max-h-[92vh] flex flex-col bg-white rounded-t-[3px] sm:rounded-[3px] shadow-xl`}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <h2 className="flex items-center gap-2 font-bold text-gray-900 min-w-0">
            {Icon && <Icon className="w-5 h-5 text-[#1B4332] flex-shrink-0" />}
            <span className="truncate">{title}</span>
          </h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 bg-gray-50/60 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
