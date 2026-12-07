'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, PackagePlus, Pencil } from 'lucide-react'
import { COMMON_UNITS, StockCategory, StockItem, StockLocation, formatQty } from '@/lib/stock'
import { saveStockItem } from '../actions'
import Modal from './Modal'
import { BTN_PRIMARY, BTN_SECONDARY, ErrorNote, FIELD, LABEL } from './ui'
import { useStockAccess } from './StockAccess'

const NEW = '__new__'
const OTHER_UNIT = '__other__'

interface Props {
  /** Present when editing; absent when adding. */
  item?: StockItem
  categories: StockCategory[]
  locations: StockLocation[]
  onClose: () => void
  /** Called with the saved item's id. */
  onSaved?: (id: string) => void
}

/**
 * A select of existing options. Admins also get a "New…" choice that reveals
 * a text box; categories and locations are otherwise managed in Settings.
 */
function LookupField({
  label, value, onChange, newValue, onNewChange, options, placeholder, allowNew,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  newValue: string
  onNewChange: (v: string) => void
  options: { id: string; name: string }[]
  placeholder: string
  allowNew: boolean
}) {
  return (
    <div>
      <label className={LABEL}>{label}</label>
      <select className={FIELD} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">None</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
        {allowNew && <option value={NEW}>＋ New {label.toLowerCase()}…</option>}
      </select>
      {value === NEW && (
        <input
          className={`${FIELD} mt-2`}
          value={newValue}
          onChange={(e) => onNewChange(e.target.value)}
          placeholder={placeholder}
          autoFocus
        />
      )}
    </div>
  )
}

export default function ItemFormModal({ item, categories, locations, onClose, onSaved }: Props) {
  const router = useRouter()
  const { isAdmin } = useStockAccess()
  const editing = !!item
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  const [name, setName] = useState(item?.name ?? '')
  const [sku, setSku] = useState(item?.sku ?? '')
  const [categoryId, setCategoryId] = useState(item?.category_id ?? '')
  const [newCategory, setNewCategory] = useState('')
  const [locationId, setLocationId] = useState(item?.location_id ?? '')
  const [newLocation, setNewLocation] = useState('')
  const [unit, setUnit] = useState(item?.unit ?? 'each')
  // The dropdown shows the common units; anything else is typed under "Other…".
  const [unitChoice, setUnitChoice] = useState(
    COMMON_UNITS.includes(item?.unit ?? 'each') ? (item?.unit ?? 'each') : OTHER_UNIT
  )
  const [opening, setOpening] = useState('')
  const [minQuantity, setMinQuantity] = useState(item?.min_quantity?.toString() ?? '')
  const [unitCost, setUnitCost] = useState(item?.unit_cost?.toString() ?? '')
  const [supplier, setSupplier] = useState(item?.supplier ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    startTransition(async () => {
      const result = await saveStockItem({
        id: item?.id,
        name,
        sku,
        description,
        unit,
        categoryId: categoryId === NEW ? null : categoryId || null,
        newCategory: categoryId === NEW ? newCategory : '',
        locationId: locationId === NEW ? null : locationId || null,
        newLocation: locationId === NEW ? newLocation : '',
        minQuantity,
        // Only the admin view shows the cost field; leaving it out keeps the
        // saved cost as it is.
        unitCost: isAdmin ? unitCost : undefined,
        supplier,
        notes,
        openingQuantity: editing ? undefined : opening,
      })
      if (result.error) {
        setError(result.error)
        return
      }
      if (result.warning) alert(result.warning)
      router.refresh()
      onSaved?.(result.id!)
      onClose()
    })
  }

  return (
    <Modal
      title={editing ? `Edit ${item.name}` : 'Add stock item'}
      icon={editing ? Pencil : PackagePlus}
      onClose={onClose}
      width="sm:max-w-2xl"
      footer={
        <>
          <button type="button" className={BTN_SECONDARY} onClick={onClose} disabled={pending}>Cancel</button>
          <button type="submit" form="stock-item-form" className={BTN_PRIMARY} disabled={pending}>
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            {editing ? 'Save changes' : 'Add item'}
          </button>
        </>
      }
    >
      <form id="stock-item-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={LABEL}>Item name *</label>
            <input
              className={FIELD}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Trencher teeth – carbide"
              required
              autoFocus
            />
          </div>
          <div>
            <label className={LABEL}>Code / SKU</label>
            <input className={FIELD} value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Optional" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <LookupField
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            newValue={newCategory}
            onNewChange={setNewCategory}
            options={categories}
            placeholder="e.g. Cutting parts"
            allowNew={isAdmin}
          />
          <LookupField
            label="Location"
            value={locationId}
            onChange={setLocationId}
            newValue={newLocation}
            onNewChange={setNewLocation}
            options={locations}
            placeholder="e.g. Yard container 2"
            allowNew={isAdmin}
          />
        </div>

        <div className={`grid grid-cols-2 gap-4 ${isAdmin ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
          <div>
            <label className={LABEL}>Counted in</label>
            <select
              className={FIELD}
              value={unitChoice}
              onChange={(e) => {
                setUnitChoice(e.target.value)
                if (e.target.value !== OTHER_UNIT) setUnit(e.target.value)
                else setUnit('')
              }}
            >
              {COMMON_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              <option value={OTHER_UNIT}>Other…</option>
            </select>
            {unitChoice === OTHER_UNIT && (
              <input
                className={`${FIELD} mt-2`}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="e.g. sheet, length"
                autoFocus
              />
            )}
          </div>
          {editing ? (
            <div>
              <label className={LABEL}>In stock</label>
              <input className={FIELD} value={`${formatQty(item.quantity)} ${item.unit}`} disabled />
            </div>
          ) : (
            <div>
              <label className={LABEL}>Opening quantity</label>
              <input
                className={FIELD}
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
                inputMode="decimal"
                placeholder="0"
              />
            </div>
          )}
          <div>
            <label className={LABEL}>Reorder level</label>
            <input
              className={FIELD}
              value={minQuantity}
              onChange={(e) => setMinQuantity(e.target.value)}
              inputMode="decimal"
              placeholder="No alert"
            />
          </div>
          {isAdmin && (
            <div>
              <label className={LABEL}>Unit cost (£)</label>
              <input
                className={FIELD}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                inputMode="decimal"
                placeholder="Optional"
              />
            </div>
          )}
        </div>
        {editing && (
          <p className="-mt-2 text-xs text-gray-500">
            To change the quantity, use Receive, Use or Adjust, so every change is kept in the history.
          </p>
        )}

        <div>
          <label className={LABEL}>Supplier</label>
          <input className={FIELD} value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Optional" />
        </div>

        <div>
          <label className={LABEL}>Description</label>
          <input
            className={FIELD}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Size, spec, which machines it fits…"
          />
        </div>

        <div>
          <label className={LABEL}>Notes</label>
          <textarea
            className={`${FIELD} h-20 py-2 resize-y`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Anything else worth knowing"
          />
        </div>

        <ErrorNote message={error} />
      </form>
    </Modal>
  )
}
