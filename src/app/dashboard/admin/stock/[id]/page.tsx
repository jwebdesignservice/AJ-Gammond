export const dynamic = 'force-dynamic'

import ItemView from '@/app/dashboard/stock/_views/ItemView'

export default async function StockItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ItemView admin id={id} />
}
