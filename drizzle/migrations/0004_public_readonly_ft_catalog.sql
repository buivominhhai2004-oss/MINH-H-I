CREATE TABLE public.public_catalog_items (id uuid PRIMARY KEY, product_name text NOT NULL DEFAULT '', category text NOT NULL DEFAULT '', color text NOT NULL DEFAULT '', discount numeric NOT NULL DEFAULT 0, conditions text[] NOT NULL DEFAULT '{}', image_path text, is_listed boolean NOT NULL DEFAULT true);
GRANT SELECT ON public.public_catalog_items TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.public_catalog_items FROM anon, authenticated;
GRANT ALL ON public.public_catalog_items TO service_role;
ALTER TABLE public.public_catalog_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visitors read public catalog only" ON public.public_catalog_items FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX public_catalog_image_idx ON public.public_catalog_items(image_path) WHERE is_listed;
CREATE FUNCTION public.sync_ft_public_catalog() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
  IF OLD.owner_id = 'a367932d-b156-45eb-af71-e1173bb3f0d6'::uuid THEN
   UPDATE public.public_catalog_items SET product_name='',category='',color='',discount=0,conditions='{}',image_path=NULL,is_listed=false WHERE id=OLD.id;
  END IF;
  RETURN OLD;
 END IF;
 IF NEW.owner_id = 'a367932d-b156-45eb-af71-e1173bb3f0d6'::uuid AND NEW.quantity > 0 THEN
  INSERT INTO public.public_catalog_items(id,product_name,category,color,discount,conditions,image_path,is_listed) VALUES (NEW.id,NEW.product_name,NEW.category,NEW.color,NEW.discount,NEW.conditions,NEW.image_path,true)
  ON CONFLICT(id) DO UPDATE SET product_name=EXCLUDED.product_name,category=EXCLUDED.category,color=EXCLUDED.color,discount=EXCLUDED.discount,conditions=EXCLUDED.conditions,image_path=EXCLUDED.image_path,is_listed=true;
 ELSE
  UPDATE public.public_catalog_items SET product_name='',category='',color='',discount=0,conditions='{}',image_path=NULL,is_listed=false WHERE id=NEW.id;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.sync_ft_public_catalog() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sync_ft_public_catalog AFTER INSERT OR UPDATE OR DELETE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.sync_ft_public_catalog();
INSERT INTO public.public_catalog_items(id,product_name,category,color,discount,conditions,image_path) SELECT id,product_name,category,color,discount,conditions,image_path FROM public.inventory_items WHERE owner_id='a367932d-b156-45eb-af71-e1173bb3f0d6' AND quantity > 0;
CREATE POLICY "Visitors view listed catalog photos" ON storage.objects FOR SELECT TO anon USING (bucket_id='liquidation-images' AND name IN (SELECT image_path FROM public.public_catalog_items WHERE is_listed AND image_path IS NOT NULL));
ALTER PUBLICATION supabase_realtime ADD TABLE public.public_catalog_items;