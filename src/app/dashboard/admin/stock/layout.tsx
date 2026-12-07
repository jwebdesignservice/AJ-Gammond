import StockShell from '@/app/dashboard/stock/_views/StockShell'

// Stock counter, admin view: costs, values and admin tools. Admins only.
export default function StockLayout({ children }: { children: React.ReactNode }) {
  return <StockShell admin>{children}</StockShell>
}
