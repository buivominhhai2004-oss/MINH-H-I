CREATE TABLE public.liquidation_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  inventory_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.liquidation_batches TO authenticated;
GRANT ALL ON public.liquidation_batches TO service_role;
ALTER TABLE public.liquidation_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage their liquidation batches"
  ON public.liquidation_batches
  FOR ALL TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE FUNCTION public.canonicalize_inventory_conditions(p_conditions text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT COALESCE(array_agg(DISTINCT btrim(item) ORDER BY btrim(item)), ARRAY[]::text[])
  FROM unnest(COALESCE(p_conditions, ARRAY[]::text[])) AS items(item)
  WHERE btrim(item) <> ''
$$;

CREATE TABLE public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  batch_id uuid NOT NULL REFERENCES public.liquidation_batches(id) ON DELETE CASCADE,
  product_name text NOT NULL CHECK (char_length(btrim(product_name)) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT '' CHECK (char_length(category) <= 120),
  color text NOT NULL DEFAULT '' CHECK (char_length(color) <= 120),
  discount numeric NOT NULL CHECK (discount >= 0 AND discount <= 100),
  conditions text[] NOT NULL DEFAULT ARRAY[]::text[],
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  image_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage their inventory rows"
  ON public.inventory_items
  FOR ALL TO authenticated
  USING (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.liquidation_batches batch
      WHERE batch.id = inventory_items.batch_id AND batch.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.liquidation_batches batch
      WHERE batch.id = inventory_items.batch_id AND batch.owner_id = auth.uid()
    )
  );
CREATE INDEX liquidation_batches_owner_created_idx
  ON public.liquidation_batches (owner_id, created_at DESC);
CREATE INDEX inventory_items_owner_batch_idx
  ON public.inventory_items (owner_id, batch_id, created_at);
CREATE UNIQUE INDEX inventory_items_dedupe_key_idx
  ON public.inventory_items (
    owner_id,
    batch_id,
    lower(btrim(product_name)),
    category,
    color,
    discount,
    public.canonicalize_inventory_conditions(conditions),
    notes
  );

CREATE OR REPLACE FUNCTION public.add_inventory_item(
  p_batch_id uuid,
  p_product_name text,
  p_category text,
  p_color text,
  p_discount numeric,
  p_conditions text[],
  p_notes text,
  p_quantity integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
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
    owner_id, batch_id, product_name, category, color, discount, conditions, notes, quantity
  ) VALUES (
    auth.uid(), p_batch_id, btrim(p_product_name), COALESCE(btrim(p_category), ''),
    COALESCE(btrim(p_color), ''), p_discount,
    public.canonicalize_inventory_conditions(p_conditions), COALESCE(btrim(p_notes), ''), p_quantity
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
    updated_at = now()
  RETURNING id INTO saved_id;

  RETURN saved_id;
END;
$$;
REVOKE ALL ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer) TO authenticated;

CREATE POLICY "Users can read their liquidation images"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can upload their liquidation images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can update their liquidation images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can delete their liquidation images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);