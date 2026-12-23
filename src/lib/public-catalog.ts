import { createClient } from "@supabase/supabase-js";
import { queryOptions } from "@tanstack/react-query";
import type { Database, Tables } from "@/integrations/supabase/types";
import { normalizeInventorySearch } from "@/lib/inventory-search";

export type CatalogItem = Tables<"public_catalog_items">;
let client: ReturnType<typeof createClient<Database>> | undefined;
// An isolated anonymous session never reads or changes the management session.
export function publicCatalogClient() {
  if (!client)
    client = createClient<Database>(
      import.meta.env["VITE_SUPABASE_URL"],
      import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
  return client;
}
export function catalogQueryOptions() {
  return queryOptions({
    queryKey: ["public-ft-catalog"],
    staleTime: 10_000,
    queryFn: async () => {
      const rows: CatalogItem[] = [];
      let offset = 0;
      for (;;) {
        const { data, error } = await publicCatalogClient()
          .from("public_catalog_items")
          .select("*")
          .eq("is_listed", true)
          .order("id")
          .range(offset, offset + 199);
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        offset += data.length;
      }
      return rows;
    },
  });
}
export function catalogCategory(value: string) {
  return normalizeInventorySearch(value) || "khac";
}
export function catalogCategories(items: CatalogItem[]) {
  const groups = new Map<string, { key: string; name: string; count: number }>();
  for (const item of items) {
    if (!item.is_listed) continue;
    const key = catalogCategory(item.category);
    const group = groups.get(key) ?? { key, name: item.category.trim() || "Khác", count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
}
export function filterCatalog(items: CatalogItem[], category: string, search: string) {
  const words = normalizeInventorySearch(search).split(/\s+/).filter(Boolean);
  return items.filter(
    (item) =>
      item.is_listed &&
      (!category || catalogCategory(item.category) === category) &&
      words.every((word) =>
        normalizeInventorySearch(
          [item.product_name, item.color, item.discount + "%", ...item.conditions].join(" "),
        ).includes(word),
      ),
  );
}
