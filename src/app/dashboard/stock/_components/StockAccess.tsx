'use client'

import { createContext, useContext } from 'react'
import { STOCK_BASE } from '@/lib/stock'

/**
 * Which view of the stock counter is showing.
 *
 * isAdmin is true only in the admin panel's view (/dashboard/admin/stock),
 * which shows costs, values, archive, delete, import, export and settings.
 * The staff view (/dashboard/stock) never shows them, even to an admin, so an
 * admin sees exactly what operatives see there.
 *
 * base is where this view's links point, so you stay in the view you opened.
 *
 * This only decides what is shown: the server actions and the database rules
 * enforce who may do what.
 */
const StockAccessContext = createContext({ isAdmin: false, base: STOCK_BASE })

export function StockAccessProvider({
  isAdmin, base, children,
}: { isAdmin: boolean; base: string; children: React.ReactNode }) {
  return <StockAccessContext.Provider value={{ isAdmin, base }}>{children}</StockAccessContext.Provider>
}

export function useStockAccess() {
  return useContext(StockAccessContext)
}
