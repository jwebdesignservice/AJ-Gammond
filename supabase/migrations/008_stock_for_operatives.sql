-- Migration: stock counter for operatives, with costs kept admin-only.
--
-- Operatives can see stock, add and edit items, receive / use / adjust stock
-- and apply stock takes. Only admins can see costs, archive or delete items,
-- import, export, or manage categories and locations.
--
-- Unit costs move out of stock_items into stock_item_costs, which only admins
-- can read, so operatives cannot see them even through the API.
--
-- Run in TWO steps, because the app that is live before this update still
-- reads and writes stock_items.unit_cost:
--   PART 1  before deploying the app update (the new app reads costs from
--           stock_item_costs).
--   PART 2  once the app update is live.
-- Both parts are safe to run more than once.


-- ════════════════════════════════════════════════════════════════════════════
-- PART 1
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.stock_item_costs (
  item_id    UUID PRIMARY KEY REFERENCES public.stock_items ON DELETE CASCADE,
  unit_cost  NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.stock_item_costs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage stock costs" ON public.stock_item_costs;
CREATE POLICY "Admins manage stock costs" ON public.stock_item_costs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.stock_item_costs (item_id, unit_cost)
SELECT id, unit_cost FROM public.stock_items WHERE unit_cost IS NOT NULL
ON CONFLICT (item_id) DO NOTHING;


-- ════════════════════════════════════════════════════════════════════════════
-- PART 2
-- ════════════════════════════════════════════════════════════════════════════

-- Pick up costs the old app saved since part 1, then remove the column.
DO $migrate$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stock_items' AND column_name = 'unit_cost'
  ) THEN
    INSERT INTO public.stock_item_costs (item_id, unit_cost)
    SELECT id, unit_cost FROM public.stock_items WHERE unit_cost IS NOT NULL
    ON CONFLICT (item_id) DO NOTHING;
    ALTER TABLE public.stock_items DROP COLUMN unit_cost;
  END IF;
END
$migrate$;

-- Anyone with a profile: operatives and admins.
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid())
$fn$;

REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;

-- True only while record_stock_movement / apply_stock_take are running, so
-- operatives cannot change quantities or write history any other way.
CREATE OR REPLACE FUNCTION public.in_stock_movement()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $fn$
  SELECT coalesce(current_setting('app.stock_movement', true), '') = 'on'
$fn$;

-- What operatives may not do to an item row, even though they can edit it.
-- Admins, and direct database work (no signed-in user), are not limited.
CREATE OR REPLACE FUNCTION public.guard_stock_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $fn$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.archived THEN
      RAISE EXCEPTION 'Only an administrator can archive items.';
    END IF;
    IF NEW.quantity <> 0 THEN
      RAISE EXCEPTION 'Add the item first, then record its opening stock.';
    END IF;
    NEW.created_by := auth.uid();
  ELSE
    IF NEW.archived IS DISTINCT FROM OLD.archived THEN
      RAISE EXCEPTION 'Only an administrator can archive or restore items.';
    END IF;
    IF NEW.quantity IS DISTINCT FROM OLD.quantity AND NOT public.in_stock_movement() THEN
      RAISE EXCEPTION 'Stock levels only change through Receive, Use, Adjust or a stock take.';
    END IF;
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS stock_items_guard ON public.stock_items;
CREATE TRIGGER stock_items_guard
  BEFORE INSERT OR UPDATE ON public.stock_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_stock_item();

-- The one way quantities change, now open to operatives too.
CREATE OR REPLACE FUNCTION public.record_stock_movement(
  p_item_id       UUID,
  p_type          TEXT,
  p_quantity      NUMERIC,
  p_note          TEXT DEFAULT NULL,
  p_reference     TEXT DEFAULT NULL,
  p_stock_take_id UUID DEFAULT NULL
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  v_current NUMERIC;
  v_unit    TEXT;
  v_change  NUMERIC;
  v_after   NUMERIC;
  v_row     public.stock_movements;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Please sign in to change stock.';
  END IF;
  PERFORM set_config('app.stock_movement', 'on', true);

  IF p_quantity IS NULL THEN
    RAISE EXCEPTION 'Please enter a quantity.';
  END IF;

  SELECT quantity, unit INTO v_current, v_unit
  FROM public.stock_items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'That stock item no longer exists.';
  END IF;

  IF p_type IN ('in', 'out') AND p_quantity <= 0 THEN
    RAISE EXCEPTION 'The quantity must be more than zero.';
  END IF;
  IF p_type IN ('count', 'initial') AND p_quantity < 0 THEN
    RAISE EXCEPTION 'A counted quantity cannot be negative.';
  END IF;

  v_change := CASE p_type
    WHEN 'in'      THEN p_quantity
    WHEN 'out'     THEN -p_quantity
    WHEN 'adjust'  THEN p_quantity
    WHEN 'count'   THEN p_quantity - v_current
    WHEN 'initial' THEN p_quantity - v_current
    ELSE NULL
  END;

  IF v_change IS NULL THEN
    RAISE EXCEPTION 'Unknown stock movement type: %', p_type;
  END IF;

  v_after := v_current + v_change;
  IF v_after < 0 THEN
    RAISE EXCEPTION 'Not enough in stock: only % % available.', trim_scale(v_current), v_unit;
  END IF;

  UPDATE public.stock_items SET quantity = v_after WHERE id = p_item_id;

  INSERT INTO public.stock_movements
    (item_id, type, change, quantity_after, note, reference, stock_take_id, created_by)
  VALUES
    (p_item_id, p_type, v_change, v_after,
     NULLIF(btrim(p_note), ''), NULLIF(btrim(p_reference), ''), p_stock_take_id, auth.uid())
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$fn$;

REVOKE ALL ON FUNCTION public.record_stock_movement(UUID, TEXT, NUMERIC, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_stock_movement(UUID, TEXT, NUMERIC, TEXT, TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.apply_stock_take(p_note TEXT, p_counts JSONB)
RETURNS public.stock_takes
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  v_take    public.stock_takes;
  v_entry   JSONB;
  v_move    public.stock_movements;
  v_counted INT := 0;
  v_changed INT := 0;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Please sign in to change stock.';
  END IF;
  PERFORM set_config('app.stock_movement', 'on', true);

  IF p_counts IS NULL OR jsonb_typeof(p_counts) <> 'array' OR jsonb_array_length(p_counts) = 0 THEN
    RAISE EXCEPTION 'Enter at least one count before applying the stock take.';
  END IF;

  INSERT INTO public.stock_takes (note, created_by)
  VALUES (NULLIF(btrim(p_note), ''), auth.uid())
  RETURNING * INTO v_take;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_counts) LOOP
    v_move := public.record_stock_movement(
      (v_entry->>'item_id')::UUID,
      'count',
      (v_entry->>'counted')::NUMERIC,
      p_note,
      NULL,
      v_take.id
    );
    v_counted := v_counted + 1;
    IF v_move.change <> 0 THEN
      v_changed := v_changed + 1;
    END IF;
  END LOOP;

  UPDATE public.stock_takes
  SET items_counted = v_counted, items_changed = v_changed
  WHERE id = v_take.id
  RETURNING * INTO v_take;

  RETURN v_take;
END;
$fn$;

REVOKE ALL ON FUNCTION public.apply_stock_take(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_stock_take(TEXT, JSONB) TO authenticated;

-- Operatives' access. The admin policies from 007 stay as they are.
DROP POLICY IF EXISTS "Staff view stock categories" ON public.stock_categories;
CREATE POLICY "Staff view stock categories" ON public.stock_categories
  FOR SELECT TO authenticated USING (public.is_staff());

DROP POLICY IF EXISTS "Staff view stock locations" ON public.stock_locations;
CREATE POLICY "Staff view stock locations" ON public.stock_locations
  FOR SELECT TO authenticated USING (public.is_staff());

DROP POLICY IF EXISTS "Staff view stock items" ON public.stock_items;
CREATE POLICY "Staff view stock items" ON public.stock_items
  FOR SELECT TO authenticated USING (public.is_staff());

DROP POLICY IF EXISTS "Staff add stock items" ON public.stock_items;
CREATE POLICY "Staff add stock items" ON public.stock_items
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff edit stock items" ON public.stock_items;
CREATE POLICY "Staff edit stock items" ON public.stock_items
  FOR UPDATE TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff view stock movements" ON public.stock_movements;
CREATE POLICY "Staff view stock movements" ON public.stock_movements
  FOR SELECT TO authenticated USING (public.is_staff());

DROP POLICY IF EXISTS "Staff add stock movements" ON public.stock_movements;
CREATE POLICY "Staff add stock movements" ON public.stock_movements
  FOR INSERT TO authenticated
  WITH CHECK (public.is_staff() AND public.in_stock_movement() AND created_by = auth.uid());

DROP POLICY IF EXISTS "Staff view stock takes" ON public.stock_takes;
CREATE POLICY "Staff view stock takes" ON public.stock_takes
  FOR SELECT TO authenticated USING (public.is_staff());

DROP POLICY IF EXISTS "Staff record stock takes" ON public.stock_takes;
CREATE POLICY "Staff record stock takes" ON public.stock_takes
  FOR INSERT TO authenticated WITH CHECK (public.is_staff() AND public.in_stock_movement());

DROP POLICY IF EXISTS "Staff finish stock takes" ON public.stock_takes;
CREATE POLICY "Staff finish stock takes" ON public.stock_takes
  FOR UPDATE TO authenticated
  USING (public.is_staff() AND public.in_stock_movement())
  WITH CHECK (public.is_staff() AND public.in_stock_movement());
