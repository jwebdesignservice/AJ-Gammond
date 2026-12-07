'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Package, ClipboardCheck, History, Settings2 } from 'lucide-react'
import { useStockAccess } from './StockAccess'

const TABS = [
  { path: '',          label: 'Items',      icon: Package,        exact: false },
  { path: '/count',    label: 'Stock Take', icon: ClipboardCheck, exact: true },
  { path: '/history',  label: 'History',    icon: History,        exact: true },
  { path: '/settings', label: 'Settings',   icon: Settings2,      exact: true, adminOnly: true },
]

/** Sub-navigation inside the stock counter. "Items" also covers item detail pages. */
export default function StockNav() {
  const pathname = usePathname()
  const { isAdmin, base } = useStockAccess()
  const tabs = TABS
    .filter((t) => isAdmin || !('adminOnly' in t))
    .map((t) => ({ ...t, href: `${base}${t.path}` }))
  const others = tabs.filter((t) => t.exact).map((t) => t.href)

  return (
    <div className="flex items-center gap-5 sm:gap-7 border-b border-gray-200 overflow-x-auto print:hidden">
      {tabs.map(({ href, label, icon: Icon, exact }) => {
        const active = exact
          ? pathname === href
          : pathname.startsWith(href) && !others.some((o) => pathname.startsWith(o))
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`relative flex items-center gap-2 px-0.5 pb-3 text-sm font-semibold whitespace-nowrap transition-colors ${
              active ? 'text-[#1B4332]' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
            {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B4332]" />}
          </Link>
        )
      })}
    </div>
  )
}
