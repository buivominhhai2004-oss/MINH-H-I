ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS code text NOT NULL DEFAULT '';

COMMENT ON COLUMN public.inventory_items.code IS 'Ma vach hoac ma QR cua san pham, nhap tay hoac quet bang camera';

CREATE INDEX IF NOT EXISTS inventory_items_batch_code_idx
  ON public.inventory_items (batch_id, code)
  WHERE code <> '';

DROP FUNCTION IF EXISTS public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer);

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
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  saved_id uuid;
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

  INSERT INTO public.inventory_items AS current_item (
    owner_id, batch_id, product_name, category, color, discount, conditions, notes, quantity, code
  ) VALUES (
    auth.uid(), p_batch_id, btrim(p_product_name), COALESCE(btrim(p_category), ''),
    COALESCE(btrim(p_color), ''), p_discount,
    public.canonicalize_inventory_conditions(p_conditions), COALESCE(btrim(p_notes), ''), p_quantity,
    COALESCE(btrim(p_code), '')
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
  )
  DO UPDATE SET
    quantity = current_item.quantity + EXCLUDED.quantity,
    code = CASE WHEN current_item.code = '' THEN EXCLUDED.code ELSE current_item.code END,
    updated_at = now()
  RETURNING id INTO saved_id;

  RETURN saved_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer, text) TO authenticated, service_role;