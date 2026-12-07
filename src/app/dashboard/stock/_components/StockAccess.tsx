'use client'

import { createContext, useContext } from 'react'

/**
 * Whether the person using the stock counter is an admin. Operatives see the
 * same screens without costs, values, archive, delete, import or export.
 *
 * This only decides what is shown: the server actions and the database rules
 * enforce the same limits.
 */
const StockAccessContext = createContext({ isAdmin: false })

export function StockAccessProvider({ isAdmin, children }: { isAdmin: boolean; children: React.ReactNode }) {
  return <StockAccessContext.Provider value={{ isAdmin }}>{children}</StockAccessContext.Provider>
}

export function useStockAccess() {
  return useContext(StockAccessContext)
}
