import { ChevronRight, Package, PackageX } from "lucide-react";

import type { BatchRow, InventoryRow } from "@/lib/inventory-data";
import { findInventoryLocations } from "@/lib/inventory-search";

interface Props {
  query: string;
  items: InventoryRow[];
  batches: BatchRow[];
  isLoading: boolean;
  currentBatchId?: string;
  onSelectBatch: (batchId: string, searchQuery: string) => void;
}

export function CrossBatchResults({ query, items, batches, isLoading, currentBatchId, onSelectBatch }: Props) {
  const trimmed = query.trim();
  if (!trimmed) return null;

  if (isLoading) {
    return <p className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">Đang tìm ở tất cả các đợt…</p>;
  }

  const locations = findInventoryLocations(items, batches, trimmed);

  if (locations.length === 0) {
    return (
      <div role="status" className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
        <PackageX className="size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-destructive">Hết hàng</p>
          <p className="text-muted-foreground">Không tìm thấy “{trimmed}” ở đợt thanh lý nào.</p>
        </div>
      </div>
    );
  }

  const totalUnits = locations.reduce((sum, loc) => sum + loc.totalUnits, 0);

  return (
    <div role="region" aria-label="Gợi ý vị trí sản phẩm theo đợt" className="rounded-xl border bg-card p-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Package className="size-3.5 text-primary" aria-hidden="true" />
          Có tại {locations.length} đợt thanh lý · Tổng {totalUnits} sản phẩm
        </span>
      </div>
      <ul className="space-y-1.5">
        {locations.map(({ batch, items: matchedItems, totalUnits: batchUnits }) => {
          const isCurrent = batch.id === currentBatchId;
          return (
            <li key={batch.id}>
              <button
                type="button"
                onClick={() => onSelectBatch(batch.id, trimmed)}
                disabled={isCurrent}
                className="flex w-full items-start justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-left transition-colors hover:bg-accent disabled:cursor-default disabled:border-primary/40 disabled:bg-primary/5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-sm">{batch.name}</span>
                    {isCurrent && (
                      <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-medium text-primary">Đợt đang mở</span>
                    )}
                  </div>
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {matchedItems.slice(0, 4).map((item) => (
                      <li key={item.id} className="truncate">
                        <span className="font-medium text-foreground">{item.product_name}</span>
                        {item.code ? ` · ${item.code}` : ""}
                        {item.color ? ` · ${item.color}` : ""}
                        {` · ${item.discount}%`}
                        {` (×${item.quantity})`}
                      </li>
                    ))}
                    {matchedItems.length > 4 && (
                      <li>và {matchedItems.length - 4} dòng khác trong đợt này…</li>
                    )}
                  </ul>
                </div>
                <div className="flex shrink-0 items-center gap-1 pt-0.5">
                  <span className="rounded-md bg-primary/10 px-2 py-0.5 font-display text-sm font-bold text-primary">
                    ×{batchUnits}
                  </span>
                  {!isCurrent && <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}