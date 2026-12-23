import type { BatchRow, InventoryRow } from "@/lib/inventory-data";

export function normalizeInventorySearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
}

export function matchesInventorySearch(item: Pick<InventoryRow, "product_name" | "code" | "category" | "color" | "discount" | "conditions" | "notes">, query: string) {
  const percentages: number[] = [];
  const text = normalizeInventorySearch(query).replace(/(\d+(?:[.,]\d+)?)\s*%/g, (_match, value: string) => {
    percentages.push(Number(value.replace(",", ".")));
    return " ";
  });
  if (percentages.some((value) => value !== item.discount)) return false;
  const haystack = normalizeInventorySearch([
    item.product_name, item.code, item.category, item.color,
    String(item.discount), ...item.conditions, item.notes,
  ].join(" "));
  return text.split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

export function findInventoryLocations(items: InventoryRow[], batches: BatchRow[], query: string) {
  if (!query.trim()) return [];
  const matches = items.filter((item) => item.quantity > 0 && matchesInventorySearch(item, query));
  return batches.flatMap((batch) => {
    const rows = matches.filter((item) => item.batch_id === batch.id);
    return rows.length ? [{ batch, items: rows, totalUnits: rows.reduce((sum, item) => sum + item.quantity, 0) }] : [];
  });
}