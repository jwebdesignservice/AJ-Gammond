import { requireAdminPage, requireStaffPage } from '@/lib/admin'
import { ADMIN_STOCK_BASE, STOCK_BASE } from '@/lib/stock'

/**
 * The stock counter's two views share these page builders:
 * - the staff view (admin = false) at /dashboard/stock, for every signed-in
 *   member of staff, admins included, showing what operatives see;
 * - the admin view (admin = true) at /dashboard/admin/stock, admins only.
 *
 * Each page checks access itself rather than relying on the layout, because
 * Next.js renders layouts and pages separately.
 */
export async function stockPageAccess(admin: boolean) {
  const { supabase } = admin ? await requireAdminPage() : await requireStaffPage()
  return { supabase }
}

export const stockBase = (admin: boolean) => (admin ? ADMIN_STOCK_BASE : STOCK_BASE)
