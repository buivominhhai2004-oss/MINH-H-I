CREATE TABLE public.inventory_conditions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid(),
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (owner_id, name)
);
GRANT SELECT, INSERT ON public.inventory_conditions TO authenticated;
GRANT ALL ON public.inventory_conditions TO service_role;
ALTER TABLE public.inventory_conditions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read shared conditions" ON public.inventory_conditions FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Owners add shared conditions" ON public.inventory_conditions FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
INSERT INTO public.inventory_conditions (owner_id, name)
SELECT DISTINCT i.owner_id, btrim(c.name) FROM public.inventory_items i CROSS JOIN LATERAL unnest(i.conditions) AS c(name)
WHERE length(btrim(c.name)) BETWEEN 1 AND 200 ON CONFLICT (owner_id, name) DO NOTHING;
CREATE OR REPLACE FUNCTION public.remember_inventory_conditions() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.inventory_conditions (owner_id, name)
 SELECT DISTINCT NEW.owner_id, btrim(c.name) FROM unnest(NEW.conditions) AS c(name)
 WHERE length(btrim(c.name)) BETWEEN 1 AND 200
 ON CONFLICT (owner_id, name) DO NOTHING;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.remember_inventory_conditions() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER remember_inventory_conditions AFTER INSERT OR UPDATE OF conditions ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.remember_inventory_conditions();