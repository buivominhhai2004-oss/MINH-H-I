import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type BatchRow = Tables<"liquidation_batches">;
export type InventoryRow = Tables<"inventory_items">;

export interface BatchSummary extends BatchRow {
  itemCount: number;
  totalUnits: number;
}

async function loadAllBatches() {
  const rows: BatchRow[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("liquidation_batches")
      .select("*")
      .order("created_at", { ascending: false })
      .range(offset, offset + 499);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 500) break;
  }
  return rows;
}

async function loadBatchItemCounts() {
  const counts = new Map<string, { itemCount: number; totalUnits: number }>();
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("inventory_items")
      .select("batch_id, quantity")
      .order("created_at", { ascending: true })
      .range(offset, offset + 499);
    if (error) throw error;
    for (const row of data ?? []) {
      const current = counts.get(row.batch_id) ?? { itemCount: 0, totalUnits: 0 };
      current.itemCount += 1;
      current.totalUnits += row.quantity;
      counts.set(row.batch_id, current);
    }
    if ((data ?? []).length < 500) break;
  }
  return counts;
}

async function loadBatchSummaries(): Promise<BatchSummary[]> {
  const [batches, counts] = await Promise.all([loadAllBatches(), loadBatchItemCounts()]);
  return batches.map((batch) => ({
    ...batch,
    ...(counts.get(batch.id) ?? { itemCount: 0, totalUnits: 0 }),
  }));
}

async function loadItems(batchId?: string): Promise<InventoryRow[]> {
  const rows: InventoryRow[] = [];
  for (let offset = 0; ; offset += 500) {
    let request = supabase
      .from("inventory_items")
      .select("*");
    if (batchId) request = request.eq("batch_id", batchId);
    const { data, error } = await request
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + 499);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 500) break;
  }
  return rows;
}

export function batchesQueryOptions() {
  return queryOptions({
    queryKey: ["liquidation-batches"],
    queryFn: loadBatchSummaries,
    staleTime: 15_000,
  });
}

export function itemsQueryOptions(batchId: string) {
  return queryOptions({
    queryKey: ["inventory-items", batchId],
    queryFn: () => loadItems(batchId),
    staleTime: 10_000,
  });
}

export function allItemsQueryOptions() {
  return queryOptions({
    queryKey: ["inventory-all-items"],
    queryFn: () => loadItems(),
    staleTime: 10_000,
  });
}

export function conditionsQueryOptions() {
  return queryOptions({
    queryKey: ["inventory-conditions"],
    queryFn: async () => {
      const names: string[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from("inventory_conditions").select("name").order("name").range(offset, offset + 499);
        if (error) throw error;
        names.push(...(data ?? []).map((row) => row.name));
        if ((data ?? []).length < 500) break;
      }
      return names;
    },
    staleTime: 10_000,
  });
}

export async function addSharedCondition(name: string) {
  const { error } = await supabase
    .from("inventory_conditions")
    .upsert({ name: name.trim() }, { onConflict: "owner_id,name", ignoreDuplicates: true });
  if (error) throw error;
}