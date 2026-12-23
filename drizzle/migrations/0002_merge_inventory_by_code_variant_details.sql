CREATE OR REPLACE FUNCTION public.normalize_inventory_code(p_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT left(regexp_replace(coalesce(p_code, ''), '\s+', '', 'g'), 120)
$$;

CREATE UNIQUE INDEX inventory_items_coded_variant_dedupe_idx
  ON public.inventory_items (
    owner_id,
    batch_id,
    (public.normalize_inventory_code(code)),
    (lower(btrim(color))),
    discount,
    (public.canonicalize_inventory_conditions(conditions)),
    notes
  )
  WHERE public.normalize_inventory_code(code) <> '';

CREATE UNIQUE INDEX inventory_items_uncoded_dedupe_idx
  ON public.inventory_items (
    owner_id,
    batch_id,
    lower(btrim(product_name)),
    category,
    color,
    discount,
    public.canonicalize_inventory_conditions(conditions),
    notes
  )
  WHERE public.normalize_inventory_code(code) = '';

DROP INDEX IF EXISTS public.inventory_items_dedupe_key_idx;

CREATE OR REPLACE FUNCTION public.add_inventory_item(
  p_batch_id uuid,
  p_product_name text,
  p_category text,
  p_color text,
  p_discount numeric,
  p_conditions text[],
  p_notes text,
  p_quantity integer,
  p_code text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  saved_id uuid;
  normalized_code text := public.normalize_inventory_code(p_code);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_quantity < 1 OR p_quantity > 1000000 THEN
    RAISE EXCEPTION 'Quantity must be between 1 and 1000000' USING ERRCODE = '22023';
  END IF;
  IF p_discount < 0 OR p_discount > 100 THEN
    RAISE EXCEPTION 'Discount must be between 0 and 100' USING ERRCODE = '22023';
  END IF;

  IF normalized_code <> '' THEN
    INSERT INTO public.inventory_items AS current_item (
      owner_id, batch_id, product_name, category, color, discount, conditions, notes, quantity, code
    ) VALUES (
      auth.uid(), p_batch_id, btrim(p_product_name), COALESCE(btrim(p_category), ''),
      COALESCE(btrim(p_color), ''), p_discount,
      public.canonicalize_inventory_conditions(p_conditions), COALESCE(btrim(p_notes), ''), p_quantity,
      normalized_code
    )
    ON CONFLICT (
      owner_id,
      batch_id,
      (public.normalize_inventory_code(code)),
      (lower(btrim(color))),
      discount,
      (public.canonicalize_inventory_conditions(conditions)),
      notes
    ) WHERE public.normalize_inventory_code(code) <> ''
    DO UPDATE SET
      quantity = current_item.quantity + EXCLUDED.quantity,
      updated_at = now()
    RETURNING id INTO saved_id;
  ELSE
    INSERT INTO public.inventory_items AS current_item (
      owner_id, batch_id, product_name, category, color, discount, conditions, notes, quantity, code
    ) VALUES (
      auth.uid(), p_batch_id, btrim(p_product_name), COALESCE(btrim(p_category), ''),
      COALESCE(btrim(p_color), ''), p_discount,
      public.canonicalize_inventory_conditions(p_conditions), COALESCE(btrim(p_notes), ''), p_quantity,
      ''
    )
    ON CONFLICT (
      owner_id,
      batch_id,
      (lower(btrim(product_name))),
      category,
      color,
      discount,
      (public.canonicalize_inventory_conditions(conditions)),
      notes
    ) WHERE public.normalize_inventory_code(code) = ''
    DO UPDATE SET
      quantity = current_item.quantity + EXCLUDED.quantity,
      updated_at = now()
    RETURNING id INTO saved_id;
  END IF;

  RETURN saved_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer, text) TO authenticated, service_role;