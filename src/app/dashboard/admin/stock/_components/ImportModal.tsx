'use client'

import { useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { csvCell, parseCsv } from '@/lib/stock'
import { importStockItems, ImportRow } from '../actions'
import Modal from './Modal'
import { BTN_PRIMARY, BTN_SECONDARY, ErrorNote } from './ui'

type Field = keyof ImportRow

/** Column headings we recognise, after lower-casing and removing spaces/symbols. */
const ALIASES: Record<Field, string[]> = {
  name:         ['name', 'item', 'itemname', 'product', 'productname', 'title'],
  sku:          ['sku', 'code', 'itemcode', 'productcode', 'partnumber', 'partno', 'part', 'ref', 'reference'],
  category:     ['category', 'type', 'group'],
  location:     ['location', 'store', 'storage', 'bin', 'where'],
  unit:         ['unit', 'units', 'uom'],
  quantity:     ['quantity', 'qty', 'stock', 'onhand', 'instock', 'count', 'level'],
  min_quantity: ['reorderlevel', 'reorder', 'reorderat', 'min', 'minimum', 'minquantity', 'minqty', 'minstock'],
  unit_cost:    ['unitcost', 'cost', 'price', 'unitprice', 'costeach'],
  supplier:     ['supplier', 'vendor', 'manufacturer'],
  description:  ['description', 'details', 'desc', 'spec'],
  notes:        ['notes', 'note', 'comments', 'comment'],
}

const TEMPLATE_HEADERS = ['Name', 'Code', 'Category', 'Location', 'Unit', 'Quantity', 'Reorder level', 'Unit cost', 'Supplier', 'Description', 'Notes']

const normalise = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '')

function mapHeaders(headers: string[]) {
  const map: Partial<Record<Field, number>> = {}
  headers.forEach((h, index) => {
    const key = normalise(h)
    for (const [field, names] of Object.entries(ALIASES) as [Field, string[]][]) {
      if (map[field] === undefined && names.includes(key)) {
        map[field] = index
        break
      }
    }
  })
  return map
}

function downloadTemplate() {
  const example = ['Trencher teeth – carbide', 'TT-100', 'Cutting parts', 'Yard container 1', 'each', '120', '40', '6.50', 'Vermeer', 'Fits T655', '']
  const csv = [TEMPLATE_HEADERS, example].map((r) => r.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'stock-import-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

export default function ImportModal({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [table, setTable] = useState<string[][] | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ created: number; skipped: { row: number; reason: string }[] } | null>(null)
  const [pending, startTransition] = useTransition()

  const parsed = useMemo(() => {
    if (!table || table.length === 0) return null
    const [headers, ...body] = table
    const map = mapHeaders(headers)
    const rows: ImportRow[] = body.map((cells) => {
      const row = { name: '' } as ImportRow
      for (const [field, index] of Object.entries(map) as [Field, number][]) {
        row[field] = cells[index] ?? ''
      }
      return row
    })
    const recognised = Object.keys(map) as Field[]
    const ignored = headers.filter((_, i) => !Object.values(map).includes(i))
    return { headers, rows, map, recognised, ignored }
  }, [table])

  const onFile = async (file: File | undefined) => {
    setError('')
    setResult(null)
    if (!file) return
    if (!/\.csv$/i.test(file.name)) {
      setError('Please choose a .csv file. In Excel use File → Save As → CSV.')
      return
    }
    setFileName(file.name)
    setTable(parseCsv(await file.text()))
  }

  const runImport = () => {
    if (!parsed) return
    setError('')
    startTransition(async () => {
      const res = await importStockItems(parsed.rows)
      if (res.error) {
        setError(res.error)
        return
      }
      setResult({ created: res.created ?? 0, skipped: res.skipped ?? [] })
      router.refresh()
    })
  }

  const missingName = parsed && parsed.map.name === undefined

  return (
    <Modal
      title="Import stock from a spreadsheet"
      icon={FileSpreadsheet}
      onClose={onClose}
      width="sm:max-w-3xl"
      footer={
        result ? (
          <button type="button" className={BTN_PRIMARY} onClick={onClose}>Done</button>
        ) : (
          <>
            <button type="button" className={BTN_SECONDARY} onClick={onClose} disabled={pending}>Cancel</button>
            <button
              type="button"
              className={BTN_PRIMARY}
              onClick={runImport}
              disabled={pending || !parsed || !!missingName || parsed.rows.length === 0}
            >
              {pending && <Loader2 className="w-4 h-4 animate-spin" />}
              Import {parsed ? `${parsed.rows.length} row${parsed.rows.length === 1 ? '' : 's'}` : ''}
            </button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-[3px] bg-green-50 border border-green-100 px-4 py-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
            <p className="text-sm text-green-800">
              <span className="font-bold">{result.created}</span> item{result.created === 1 ? '' : 's'} added.
              {result.skipped.length > 0 && ` ${result.skipped.length} row${result.skipped.length === 1 ? ' was' : 's were'} skipped.`}
            </p>
          </div>
          {result.skipped.length > 0 && (
            <div className="max-h-56 overflow-y-auto border border-gray-100 rounded-[3px] divide-y divide-gray-100 text-sm">
              {result.skipped.map((s) => (
                <div key={s.row} className="flex gap-3 px-3 py-2">
                  <span className="text-gray-400 w-16 flex-shrink-0">Row {s.row}</span>
                  <span className="text-gray-700">{s.reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Upload a CSV with one item per row. The first row must be column headings. Only <b>Name</b> is required;
            Code, Category, Location, Unit, Quantity, Reorder level, Unit cost, Supplier, Description and Notes are
            picked up if present. New categories and locations are created for you.
          </p>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={BTN_SECONDARY} onClick={() => fileRef.current?.click()}>
              <Upload className="w-4 h-4" />
              {fileName ? 'Choose a different file' : 'Choose CSV file'}
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={downloadTemplate}>
              <Download className="w-4 h-4" />
              Download template
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }}
            />
          </div>

          {parsed && (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">
                <span className="font-semibold">{fileName}</span>: {parsed.rows.length} row{parsed.rows.length === 1 ? '' : 's'} found.
              </p>
              {missingName ? (
                <ErrorNote message='No "Name" column was found. Add a column headed Name (or Item / Product).' />
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.recognised.map((f) => (
                      <span key={f} className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-green-50 text-green-700 border border-green-200">
                        {f.replace('_', ' ')}
                      </span>
                    ))}
                    {parsed.ignored.map((h) => (
                      <span key={h} className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-gray-100 text-gray-500 line-through" title="Not recognised, will be ignored">
                        {h}
                      </span>
                    ))}
                  </div>
                  <div className="overflow-x-auto border border-gray-100 rounded-[3px]">
                    <table className="w-full text-xs">
                      <thead className="bg-gray-50 text-gray-500">
                        <tr>
                          {parsed.recognised.map((f) => (
                            <th key={f} className="px-3 py-2 text-left font-semibold capitalize whitespace-nowrap">{f.replace('_', ' ')}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {parsed.rows.slice(0, 6).map((row, i) => (
                          <tr key={i}>
                            {parsed.recognised.map((f) => (
                              <td key={f} className="px-3 py-1.5 text-gray-700 whitespace-nowrap max-w-[180px] truncate">{row[f]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {parsed.rows.length > 6 && (
                    <p className="text-xs text-gray-400">Showing the first 6 rows.</p>
                  )}
                </>
              )}
            </div>
          )}

          <ErrorNote message={error} />
        </div>
      )}
    </Modal>
  )
}
