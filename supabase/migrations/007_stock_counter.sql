-- Migration: Stock counter (admin only) + hiding a profile from the holiday planner
-- Run ONCE in the Supabase SQL Editor. Safe to run multiple times.
--
-- Every table here is admin-only: RLS has no policy for ordinary users, so an
-- operative cannot read or change stock even by calling the API directly.
--
-- Quantities only change through record_stock_movement(), which locks the
-- item row, applies the change and writes the history entry in one step, so
-- two admins counting at once cannot lose each other's updates.

-- ── Lookups ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.stock_categories (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(btrim(name)) > 0),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS stock_categories_name_key ON public.stock_categories (lower(btrim(name)));

CREATE TABLE IF NOT EXISTS public.stock_locations (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(btrim(name)) > 0),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS stock_locations_name_key ON public.stock_locations (lower(btrim(name)));

-- ── Items ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.stock_items (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name         TEXT NOT NULL CHECK (length(btrim(name)) > 0),
  sku          TEXT,
  description  TEXT,
  category_id  UUID REFERENCES public.stock_categories ON DELETE SET NULL,
  location_id  UUID REFERENCES public.stock_locations  ON DELETE SET NULL,
  unit         TEXT NOT NULL DEFAULT 'each',
  quantity     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  -- Reorder level: at or below this the item is flagged as low. NULL = no alert.
  min_quantity NUMERIC(12,2) CHECK (min_quantity IS NULL OR min_quantity >= 0),
  unit_cost    NUMERIC(12,2) CHECK (unit_cost IS NULL OR unit_cost >= 0),
  supplier     TEXT,
  notes        TEXT,
  archived     BOOLEAN NOT NULL DEFAULT FALSE,
  created_by   UUID REFERENCES public.profiles ON DELETE SET NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at   TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
-- Codes are optional, but two items must not share one.
CREATE UNIQUE INDEX IF NOT EXISTS stock_items_sku_key
  ON public.stock_items (lower(btrim(sku)))
  WHERE sku IS NOT NULL AND btrim(sku) <> '';
CREATE INDEX IF NOT EXISTS stock_items_category_idx ON public.stock_items(category_id);
CREATE INDEX IF NOT EXISTS stock_items_location_idx ON public.stock_items(location_id);

CREATE OR REPLACE FUNCTION public.touch_stock_item()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS stock_items_touch ON public.stock_items;
CREATE TRIGGER stock_items_touch
  BEFORE UPDATE ON public.stock_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_stock_item();

-- ── Stock takes (a full or partial count, applied in one go) ───────────────
CREATE TABLE IF NOT EXISTS public.stock_takes (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  note          TEXT,
  items_counted INT NOT NULL DEFAULT 0,
  items_changed INT NOT NULL DEFAULT 0,
  created_by    UUID REFERENCES public.profiles ON DELETE SET NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ── Movements: the permanent history of every quantity change ──────────────
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id        UUID REFERENCES public.stock_items ON DELETE CASCADE NOT NULL,
  type           TEXT NOT NULL CHECK (type IN ('initial', 'in', 'out', 'adjust', 'count')),
  change         NUMERIC(12,2) NOT NULL,
  quantity_after NUMERIC(12,2) NOT NULL,
  note           TEXT,
  reference      TEXT,
  stock_take_id  UUID REFERENCES public.stock_takes ON DELETE SET NULL,
  created_by     UUID REFERENCES public.profiles ON DELETE SET NULL,
  created_at     TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
CREATE INDEX IF NOT EXISTS stock_movements_item_idx    ON public.stock_movements(item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_created_idx ON public.stock_movements(created_at DESC);

-- ── The one way quantities change ──────────────────────────────────────────
-- p_type:
--   'in'      p_quantity received (positive), added to stock
--   'out'     p_quantity used or issued (positive), taken off stock
--   'adjust'  p_quantity is a signed correction (damaged, found, returned...)
--   'count'   p_quantity is what was physically counted; stock is set to it
--   'initial' opening quantity when an item is created
-- Runs as the caller, so RLS still applies; the admin check is for a clear message.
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
AS $$
DECLARE
  v_current NUMERIC;
  v_unit    TEXT;
  v_change  NUMERIC;
  v_after   NUMERIC;
  v_row     public.stock_movements;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an administrator can change stock.';
  END IF;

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
$$;

REVOKE ALL ON FUNCTION public.record_stock_movement(UUID, TEXT, NUMERIC, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_stock_movement(UUID, TEXT, NUMERIC, TEXT, TEXT, UUID) TO authenticated;

-- Applies a whole stock take at once: every counted item is set to its
-- counted quantity, or nothing changes if any one of them fails.
-- p_counts: [{ "item_id": "<uuid>", "counted": 12 }, ...]
-- Items counted correctly still get a zero-change 'count' entry, so the
-- history shows when each item was last checked.
CREATE OR REPLACE FUNCTION public.apply_stock_take(p_note TEXT, p_counts JSONB)
RETURNS public.stock_takes
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_take    public.stock_takes;
  v_entry   JSONB;
  v_move    public.stock_movements;
  v_counted INT := 0;
  v_changed INT := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an administrator can change stock.';
  END IF;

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
$$;

REVOKE ALL ON FUNCTION public.apply_stock_take(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_stock_take(TEXT, JSONB) TO authenticated;

-- ── RLS: admins only ───────────────────────────────────────────────────────
ALTER TABLE public.stock_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_locations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_takes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage stock categories" ON public.stock_categories;
CREATE POLICY "Admins manage stock categories" ON public.stock_categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage stock locations" ON public.stock_locations;
CREATE POLICY "Admins manage stock locations" ON public.stock_locations
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage stock items" ON public.stock_items;
CREATE POLICY "Admins manage stock items" ON public.stock_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage stock takes" ON public.stock_takes;
CREATE POLICY "Admins manage stock takes" ON public.stock_takes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- History is append-only: admins can read and add, never edit or delete.
DROP POLICY IF EXISTS "Admins view stock movements" ON public.stock_movements;
CREATE POLICY "Admins view stock movements" ON public.stock_movements
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Admins add stock movements" ON public.stock_movements;
CREATE POLICY "Admins add stock movements" ON public.stock_movements
  FOR INSERT WITH CHECK (public.is_admin());

-- ── Holiday planner: leave test / non-staff accounts out ───────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hide_from_holiday_planner BOOLEAN NOT NULL DEFAULT FALSE;

SELECT 'stock counter installed' AS result;
