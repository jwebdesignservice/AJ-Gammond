import StockShell from './_views/StockShell'

// Stock counter, staff view: what every operative sees. Admins see the same here.
export default function StockLayout({ children }: { children: React.ReactNode }) {
  return <StockShell admin={false}>{children}</StockShell>
}
