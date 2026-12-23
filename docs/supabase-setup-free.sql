-- Script thiết lập toàn bộ cơ sở dữ liệu Thanh Lý FT trên project Supabase Free mới.
-- Cách dùng:
--   1. Tạo project mới miễn phí tại https://supabase.com
--   2. Tạo 1 bucket PRIVATE (KHÔNG public) tên là: liquidation-images
--   3. Mở SQL Editor -> New query -> Dán toàn bộ nội dung file này -> Run
--   4. Tạo tài khoản đăng nhập đầu tiên trên app (hoặc Authentication -> Users)
--   5. Nếu dùng trang xem hàng công khai /xem-hang, thay <YOUR_OWNER_UUID> ở cuối file
--      bằng User UID thật của tài khoản đó rồi chạy lại riêng phần trigger ở mục 5.

-- =========================================================
-- 1. Bảng đợt thanh lý & kiểm kê
-- =========================================================
CREATE TABLE IF NOT EXISTS public.liquidation_batches (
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

DROP POLICY IF EXISTS "Owners manage their liquidation batches" ON public.liquidation_batches;
CREATE POLICY "Owners manage their liquidation batches"
  ON public.liquidation_batches
  FOR ALL TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.canonicalize_inventory_conditions(p_conditions text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT COALESCE(array_agg(DISTINCT btrim(item) ORDER BY btrim(item)), ARRAY[]::text[])
  FROM unnest(COALESCE(p_conditions, ARRAY[]::text[])) AS items(item)
  WHERE btrim(item) <> ''
$$;

CREATE OR REPLACE FUNCTION public.normalize_inventory_code(p_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT left(regexp_replace(coalesce(p_code, ''), '\s+', '', 'g'), 120)
$$;

CREATE TABLE IF NOT EXISTS public.inventory_items (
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
  code text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage their inventory rows" ON public.inventory_items;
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

CREATE INDEX IF NOT EXISTS liquidation_batches_owner_created_idx
  ON public.liquidation_batches (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_items_owner_batch_idx
  ON public.inventory_items (owner_id, batch_id, created_at);
CREATE INDEX IF NOT EXISTS inventory_items_batch_code_idx
  ON public.inventory_items (batch_id, code)
  WHERE code <> '';

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_coded_variant_dedupe_idx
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

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_uncoded_dedupe_idx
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

-- =========================================================
-- 2. Hàm gộp số lượng add_inventory_item
-- =========================================================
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
REVOKE ALL ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, text, text, numeric, text[], text, integer, text) TO authenticated, service_role;

-- =========================================================
-- 3. Quyền Storage cho bucket private `liquidation-images`
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('liquidation-images', 'liquidation-images', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "Users can read their liquidation images" ON storage.objects;
CREATE POLICY "Users can read their liquidation images"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users can upload their liquidation images" ON storage.objects;
CREATE POLICY "Users can upload their liquidation images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users can update their liquidation images" ON storage.objects;
CREATE POLICY "Users can update their liquidation images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users can delete their liquidation images" ON storage.objects;
CREATE POLICY "Users can delete their liquidation images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'liquidation-images' AND (storage.foldername(name))[1] = auth.uid()::text);

-- =========================================================
-- 4. Bảng tình trạng / lỗi dùng chung giữa các đợt
-- =========================================================
CREATE TABLE IF NOT EXISTS public.inventory_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name)
);
GRANT SELECT, INSERT ON public.inventory_conditions TO authenticated;
GRANT ALL ON public.inventory_conditions TO service_role;
ALTER TABLE public.inventory_conditions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners read shared conditions" ON public.inventory_conditions;
CREATE POLICY "Owners read shared conditions"
  ON public.inventory_conditions FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners add shared conditions" ON public.inventory_conditions;
CREATE POLICY "Owners add shared conditions"
  ON public.inventory_conditions FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.remember_inventory_conditions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.inventory_conditions (owner_id, name)
  SELECT DISTINCT NEW.owner_id, btrim(c.name)
  FROM unnest(NEW.conditions) AS c(name)
  WHERE length(btrim(c.name)) BETWEEN 1 AND 200
  ON CONFLICT (owner_id, name) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.remember_inventory_conditions() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS remember_inventory_conditions ON public.inventory_items;
CREATE TRIGGER remember_inventory_conditions
  AFTER INSERT OR UPDATE OF conditions ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.remember_inventory_conditions();

-- =========================================================
-- 5. Trang xem hàng công khai chỉ đọc `/xem-hang`
--    LƯU Ý: Thay UUID bên dưới bằng User UID của tài khoản nguồn hàng công khai.
-- =========================================================
CREATE TABLE IF NOT EXISTS public.public_catalog_items (
  id uuid PRIMARY KEY,
  product_name text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '',
  discount numeric NOT NULL DEFAULT 0,
  conditions text[] NOT NULL DEFAULT '{}',
  image_path text,
  is_listed boolean NOT NULL DEFAULT true
);
GRANT SELECT ON public.public_catalog_items TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.public_catalog_items FROM anon, authenticated;
GRANT ALL ON public.public_catalog_items TO service_role;
ALTER TABLE public.public_catalog_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Visitors read public catalog only" ON public.public_catalog_items;
CREATE POLICY "Visitors read public catalog only"
  ON public.public_catalog_items FOR SELECT TO anon, authenticated
  USING (true);

CREATE INDEX IF NOT EXISTS public_catalog_image_idx
  ON public.public_catalog_items (image_path)
  WHERE is_listed;

DROP POLICY IF EXISTS "Visitors view listed catalog photos" ON storage.objects;
CREATE POLICY "Visitors view listed catalog photos"
  ON storage.objects FOR SELECT TO anon
  USING (
    bucket_id = 'liquidation-images'
    AND name IN (
      SELECT image_path FROM public.public_catalog_items
      WHERE is_listed AND image_path IS NOT NULL
    )
  );

-- Bỏ comment 1 dòng dưới sau khi đã bật Realtime trong Supabase (nếu chưa có trong publication):
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.public_catalog_items;

-- Sau khi có User UID (ví dụ từ Authentication -> Users), chạy đoạn dưới với UUID thật:
/*
CREATE OR REPLACE FUNCTION public.sync_ft_public_catalog()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  approved_owner uuid := 'YOUR_OWNER_UUID_HERE'::uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.owner_id = approved_owner THEN
      UPDATE public.public_catalog_items
      SET product_name='', category='', color='', discount=0, conditions='{}', image_path=NULL, is_listed=false
      WHERE id = OLD.id;
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.owner_id = approved_owner AND NEW.quantity > 0 THEN
    INSERT INTO public.public_catalog_items (id, product_name, category, color, discount, conditions, image_path, is_listed)
    VALUES (NEW.id, NEW.product_name, NEW.category, NEW.color, NEW.discount, NEW.conditions, NEW.image_path, true)
    ON CONFLICT (id) DO UPDATE SET
      product_name=EXCLUDED.product_name,
      category=EXCLUDED.category,
      color=EXCLUDED.color,
      discount=EXCLUDED.discount,
      conditions=EXCLUDED.conditions,
      image_path=EXCLUDED.image_path,
      is_listed=true;
  ELSE
    UPDATE public.public_catalog_items
    SET product_name='', category='', color='', discount=0, conditions='{}', image_path=NULL, is_listed=false
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_ft_public_catalog() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sync_ft_public_catalog ON public.inventory_items;
CREATE TRIGGER sync_ft_public_catalog
  AFTER INSERT OR UPDATE OR DELETE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.sync_ft_public_catalog();

INSERT INTO public.public_catalog_items (id, product_name, category, color, discount, conditions, image_path)
SELECT id, product_name, category, color, discount, conditions, image_path
FROM public.inventory_items
WHERE owner_id = 'YOUR_OWNER_UUID_HERE'::uuid AND quantity > 0
ON CONFLICT (id) DO NOTHING;
*/
