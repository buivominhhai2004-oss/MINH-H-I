import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CloudOff, FileSpreadsheet, Pencil, Plus, ScanLine, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CodeScanner, type CodeScanResult } from "@/components/inventory/code-scanner";
import { CrossBatchResults } from "@/components/inventory/cross-batch-results";
import { ItemForm, type ItemFormValues } from "@/components/inventory/item-form";
import { ItemImage } from "@/components/inventory/item-image";
import { supabase } from "@/integrations/supabase/client";
import {
  addSharedCondition, allItemsQueryOptions, conditionsQueryOptions, itemsQueryOptions,
  type BatchRow, type InventoryRow,
} from "@/lib/inventory-data";
import { exportInventoryWorkbook } from "@/lib/inventory-export";
import { compressInventoryImage } from "@/lib/image-compress";
import { normalizeProductCode, productCodeMatches, totalQuantity } from "@/lib/inventory-rules";
import { matchesInventorySearch } from "@/lib/inventory-search";
import { isNetworkError, removeInventoryImages, uploadInventoryImage } from "@/lib/inventory-storage";
import {
  listPendingInventory, removePendingInventory, savePendingInventory,
  type PendingInventoryItem,
} from "@/lib/offline-queue";
import { cn } from "@/lib/utils";

const selectClass = "h-10 rounded-md border border-input bg-background px-2 text-sm";

async function attachPhotoIfMissing(itemId: string, photo: Blob, ownerId: string, batchId: string) {
  const { data, error } = await supabase.from("inventory_items").select("image_path").eq("id", itemId).single();
  if (error) throw error;
  if (data.image_path) return false;
  const file = photo instanceof File ? photo : new File([photo], "anh.jpg", { type: photo.type || "image/jpeg" });
  const path = await uploadInventoryImage(file, ownerId, batchId, itemId);
  const { error: updateError } = await supabase.from("inventory_items").update({ image_path: path }).eq("id", itemId);
  if (updateError) { await removeInventoryImages([path]).catch(() => undefined); throw updateError; }
  return true;
}

interface BatchViewProps {
  batch: BatchRow;
  batches: BatchRow[];
  ownerId: string;
  initialSearch?: string;
  onSelectBatch: (batchId: string, search?: string) => void;
  onBack: () => void;
}

export function BatchView({ batch, batches, ownerId, initialSearch = "", onSelectBatch, onBack }: BatchViewProps) {
  const queryClient = useQueryClient();
  const { data: items = [], isLoading, isError, refetch } = useQuery(itemsQueryOptions(batch.id));
  const { data: allItems = [], isLoading: allItemsLoading } = useQuery(allItemsQueryOptions());
  const { data: sharedConditions = [] } = useQuery(conditionsQueryOptions());
  const [search, setSearch] = useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [discountFilter, setDiscountFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryRow | null>(null);
  const [deleting, setDeleting] = useState<InventoryRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pending, setPending] = useState<PendingInventoryItem[]>([]);
  const [scanOpen, setScanOpen] = useState(false);
  const [initialCode, setInitialCode] = useState("");
  const [initialItem, setInitialItem] = useState<InventoryRow | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["inventory-items", batch.id] });
    await queryClient.invalidateQueries({ queryKey: ["inventory-all-items"] });
    await queryClient.invalidateQueries({ queryKey: ["liquidation-batches"] });
    await queryClient.invalidateQueries({ queryKey: ["inventory-conditions"] });
  }, [queryClient, batch.id]);

  const loadPending = useCallback(async () => {
    try { setPending(await listPendingInventory(ownerId, batch.id)); } catch { setPending([]); }
  }, [ownerId, batch.id]);

  const syncPending = useCallback(async () => {
    const queue = await listPendingInventory(ownerId, batch.id).catch(() => []);
    if (queue.length === 0) return;
    let synced = 0;
    for (const entry of queue) {
      try {
        let itemId = entry.savedItemId;
        if (!itemId) {
          const { data, error } = await supabase.rpc("add_inventory_item", {
            p_batch_id: entry.input.batchId, p_product_name: entry.input.productName, p_category: entry.input.category,
            p_color: entry.input.color, p_discount: entry.input.discount, p_conditions: entry.input.conditions,
            p_notes: entry.input.notes, p_quantity: entry.input.quantity, p_code: entry.input.code ?? "",
          });
          if (error) throw error;
          itemId = data;
          await savePendingInventory({ ...entry, savedItemId: itemId });
        }
        if (entry.photo) await attachPhotoIfMissing(itemId, entry.photo, ownerId, batch.id);
        await removePendingInventory(entry.id);
        synced += 1;
      } catch (error) {
        if (isNetworkError(error)) break;
        toast.error(`Không đồng bộ được “${entry.input.productName}”. Sẽ thử lại sau.`);
      }
    }
    await loadPending();
    if (synced > 0) { toast.success(`Đã đồng bộ ${synced} mục lưu tạm.`); await refresh(); }
  }, [ownerId, batch.id, loadPending, refresh]);

  useEffect(() => {
    void loadPending();
    if (navigator.onLine) void syncPending();
    const onOnline = () => void syncPending();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [loadPending, syncPending]);

  const categories = useMemo(() => [...new Set(items.map((i) => i.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi")), [items]);
  const colors = useMemo(() => [...new Set(items.map((i) => i.color).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi")), [items]);
  const discounts = useMemo(() => [...new Set(items.map((i) => i.discount))].sort((a, b) => a - b), [items]);
  const extraConditions = useMemo(
    () => [...new Set([...sharedConditions, ...items.flatMap((i) => i.conditions)])],
    [sharedConditions, items],
  );

  const filtered = useMemo(() => {
    return items.filter((item) =>
      (!search.trim() || matchesInventorySearch(item, search)) &&
      (!categoryFilter || item.category === categoryFilter) &&
      (!colorFilter || item.color === colorFilter) &&
      (!discountFilter || String(item.discount) === discountFilter));
  }, [items, search, categoryFilter, colorFilter, discountFilter]);

  const handleAddCondition = useCallback(async (name: string) => {
    try {
      await addSharedCondition(name);
      await queryClient.invalidateQueries({ queryKey: ["inventory-conditions"] });
    } catch {
      // Offline hoặc lỗi mạng: trigger DB vẫn lưu khi đồng bộ sản phẩm.
    }
  }, [queryClient]);

  async function handleSubmit(values: ItemFormValues): Promise<boolean> {
    setSaving(true);
    try {
      const preparedPhoto = values.photo ? await compressInventoryImage(values.photo) : null;
      if (editing) {
        let imagePath = editing.image_path;
        const oldPath = editing.image_path;
        if (preparedPhoto) imagePath = await uploadInventoryImage(preparedPhoto, ownerId, batch.id, editing.id);
        else if (values.removePhoto) imagePath = null;
        const { error } = await supabase.from("inventory_items").update({
          product_name: values.productName, code: values.code, category: values.category, color: values.color, discount: values.discount,
          conditions: values.conditions, notes: values.notes, quantity: values.quantity, image_path: imagePath,
          updated_at: new Date().toISOString(),
        }).eq("id", editing.id);
        if (error) {
          if (preparedPhoto && imagePath) await removeInventoryImages([imagePath]).catch(() => undefined);
          if (error.code === "23505") { toast.error("Đã có một dòng khác cùng thông tin nhận diện này trong đợt."); return false; }
          throw error;
        }
        if (oldPath && oldPath !== imagePath) await removeInventoryImages([oldPath]).catch(() => undefined);
        toast.success("Đã lưu thay đổi.");
        setFormOpen(false);
        await refresh();
        return true;
      }

      const input = { batchId: batch.id, productName: values.productName, category: values.category, color: values.color,
        discount: values.discount, conditions: values.conditions, notes: values.notes, quantity: values.quantity, code: values.code };
      const { data: itemId, error } = await supabase.rpc("add_inventory_item", {
        p_batch_id: input.batchId, p_product_name: input.productName, p_category: input.category, p_color: input.color,
        p_discount: input.discount, p_conditions: input.conditions, p_notes: input.notes, p_quantity: input.quantity,
        p_code: input.code,
      });
      if (error) {
        if (isNetworkError(error)) {
          await savePendingInventory({ id: crypto.randomUUID(), ownerId, batchId: batch.id, input, photo: preparedPhoto, savedItemId: null, addedAt: Date.now() });
          await loadPending();
          toast.warning("Mất kết nối: đã lưu tạm trên thiết bị, sẽ tự đồng bộ khi có mạng.");
          return true;
        }
        throw error;
      }
      const merged = items.some((i) => i.id === itemId);
      setHighlightId(itemId);
      if (preparedPhoto) {
        try {
          const attached = await attachPhotoIfMissing(itemId, preparedPhoto, ownerId, batch.id);
          if (attached) toast.success("Đã tải ảnh lên.");
        } catch (photoError) {
          await savePendingInventory({ id: crypto.randomUUID(), ownerId, batchId: batch.id, input, photo: preparedPhoto, savedItemId: itemId, addedAt: Date.now() });
          await loadPending();
          toast.error(isNetworkError(photoError) ? "Chưa tải được ảnh do mất mạng — ảnh được giữ trên thiết bị và sẽ tải lại." : "Tải ảnh thất bại — sẽ thử lại sau.");
        }
      }
      toast.success(merged ? `Trùng dòng có sẵn: đã cộng thêm ${values.quantity}.` : "Đã thêm dòng mới.");
      await refresh();
      return true;
    } catch {
      toast.error("Lưu thất bại. Dữ liệu chưa được lưu, vui lòng thử lại.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  /** Quét xong luôn mở biểu mẫu để người dùng kiểm tra phân loại trước khi cộng dồn hoặc tạo dòng mới. */
  function applyScannedCode(result: CodeScanResult) {
    const code = normalizeProductCode(result.code);
    if (!code) { toast.error("Mã quét được rỗng, vui lòng quét lại."); return; }

    const match = items.find((item) => productCodeMatches(item.code, code)) ?? null;
    setScanOpen(false);
    setEditing(null);
    setInitialCode(code);
    setInitialItem(match);
    setFormOpen(true);
    if (match) {
      toast.info(`Đã điền thông tin theo mã ${code}. Kiểm tra màu, mức %, tình trạng và ghi chú rồi lưu.`);
    } else {
      toast.info(`Chưa có sản phẩm nào mang mã ${code}. Hãy nhập thông tin sản phẩm.`);
    }
  }

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(null), 2500);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  async function confirmDelete() {
    if (!deleting) return;
    const { error } = await supabase.from("inventory_items").delete().eq("id", deleting.id);
    if (error) { toast.error("Không thể xóa dòng này."); return; }
    if (deleting.image_path) await removeInventoryImages([deleting.image_path]).catch(() => undefined);
    toast.success("Đã xóa dòng kiểm kê.");
    setDeleting(null);
    await refresh();
  }

  async function handleExport() {
    setExporting(true);
    try {
      const fresh = await queryClient.fetchQuery({ ...itemsQueryOptions(batch.id), staleTime: 0 });
      await exportInventoryWorkbook(batch, [...fresh].reverse());
      toast.success("Đã xuất file Excel.");
    } catch (error) {
      toast.error(error instanceof Error && error.message.startsWith("Không") ? error.message : "Xuất Excel thất bại, vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  }

  const hasFilter = search || categoryFilter || colorFilter || discountFilter;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-32 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
      <div className="mb-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Quay lại danh sách đợt"><ArrowLeft /></Button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-xl font-bold sm:text-2xl">{batch.name}</h1>
          <p className="text-sm text-muted-foreground">Ngày kiểm kê {new Date(batch.inventory_date).toLocaleDateString("vi-VN")}</p>
        </div>
        <Button variant="outline" onClick={handleExport} disabled={exporting || items.length === 0}>
          <FileSpreadsheet />
          <span className="hidden sm:inline">{exporting ? "Đang xuất…" : "Xuất Excel"}</span>
          <span className="sm:hidden">{exporting ? "…" : "Excel"}</span>
        </Button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Dòng kiểm kê</p>
          <p className="mt-1 font-display text-3xl font-bold">{items.length}</p>
        </div>
        <div className="rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide opacity-80">Tổng số lượng</p>
          <p className="mt-1 font-display text-3xl font-bold">{totalQuantity(items)}</p>
        </div>
      </div>

      {pending.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <CloudOff className="size-5 shrink-0 text-warning" aria-hidden="true" />
          <span className="min-w-0 flex-1">{pending.length} mục đang lưu tạm trên thiết bị, chưa đồng bộ.</span>
          <Button size="sm" variant="outline" onClick={() => void syncPending()}>Thử lại</Button>
        </div>
      )}

      <div className="mb-4 space-y-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhanh (VD: ki, a121d 99%, màu, lỗi)"
              aria-label="Tìm theo tên, mã vạch hoặc mức %"
              className="h-11 pl-9 pr-9"
            />
            {search && (
              <button type="button" aria-label="Xóa từ khóa tìm kiếm" onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            )}
          </div>
          <Button variant="outline" className="h-11 shrink-0" onClick={() => setScanOpen(true)}><ScanLine />Quét mã</Button>
        </div>
        <CrossBatchResults
          query={search}
          items={allItems}
          batches={batches}
          isLoading={allItemsLoading}
          currentBatchId={batch.id}
          onSelectBatch={(batchId, term) => onSelectBatch(batchId, term)}
        />
        <div className="grid grid-cols-3 gap-2">
          <select aria-label="Lọc theo phân loại" className={selectClass} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="">Phân loại</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Lọc theo màu sắc" className={selectClass} value={colorFilter} onChange={(e) => setColorFilter(e.target.value)}>
            <option value="">Màu sắc</option>{colors.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Lọc theo mức thanh lý" className={selectClass} value={discountFilter} onChange={(e) => setDiscountFilter(e.target.value)}>
            <option value="">Mức %</option>{discounts.map((d) => <option key={d} value={String(d)}>{d}%</option>)}
          </select>
        </div>
        {hasFilter && (
          <p className="text-sm text-muted-foreground">
            Đang hiển thị {filtered.length} dòng · {totalQuantity(filtered)} sản phẩm{" "}
            <button className="font-medium text-primary" onClick={() => { setSearch(""); setCategoryFilter(""); setColorFilter(""); setDiscountFilter(""); }}>Xóa lọc</button>
          </p>
        )}
      </div>

      {isLoading ? (
        <p className="py-16 text-center text-muted-foreground">Đang tải danh sách…</p>
      ) : isError ? (
        <div className="py-16 text-center">
          <p className="text-muted-foreground">Không tải được danh sách kiểm kê.</p>
          <Button variant="outline" className="mt-3" onClick={() => void refetch()}>Thử lại</Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="font-semibold">Chưa có sản phẩm nào</p>
          <p className="mt-1 text-sm text-muted-foreground">Bấm “Thêm sản phẩm” để bắt đầu kiểm kê đợt này.</p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">Không có sản phẩm phù hợp bộ lọc.</p>
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {filtered.map((item, index) => (
              <li key={item.id} className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border transition-colors", highlightId === item.id && "ring-2 ring-primary")}>
                <ItemImage path={item.image_path} alt={item.product_name} className="size-20" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">#{index + 1}</p>
                  <p className="font-semibold leading-snug">{item.product_name}</p>
                  {item.code && <p className="mt-0.5 font-mono text-xs text-muted-foreground">{item.code}</p>}
                  <p className="mt-0.5 text-sm text-muted-foreground">{[item.category, item.color].filter(Boolean).join(" · ") || "—"}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary">{item.discount}%</span>
                    {item.conditions.map((c) => <span key={c} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">{c}</span>)}
                  </div>
                  {item.notes && <p className="mt-1 text-xs italic text-muted-foreground">{item.notes}</p>}
                </div>
                <div className="flex flex-col items-end justify-between">
                  <span className="font-display text-2xl font-bold">×{item.quantity}</span>
                  <div className="flex">
                    <Button variant="ghost" size="icon" aria-label={`Sửa ${item.product_name}`} onClick={() => { setEditing(item); setFormOpen(true); }}><Pencil /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Xóa ${item.product_name}`} className="text-destructive" onClick={() => setDeleting(item)}><Trash2 /></Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl bg-card shadow-sm ring-1 ring-border md:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3">STT</th><th className="p-3">Hình ảnh</th><th className="p-3">Tên sản phẩm</th><th className="p-3">Mã vạch</th><th className="p-3">Phân loại</th>
                  <th className="p-3">Màu sắc</th><th className="p-3">Mức TL</th><th className="p-3">Tình trạng/lỗi</th><th className="p-3">Ghi chú</th>
                  <th className="p-3 text-right">SL</th><th className="p-3"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, index) => (
                  <tr key={item.id} className={cn("border-b last:border-0 align-middle transition-colors", highlightId === item.id && "bg-primary/10")}>
                    <td className="p-3 text-muted-foreground">{index + 1}</td>
                    <td className="p-3"><ItemImage path={item.image_path} alt={item.product_name} className="size-14" /></td>
                    <td className="p-3 font-semibold">{item.product_name}</td>
                    <td className="p-3 font-mono text-xs">{item.code || "—"}</td>
                    <td className="p-3">{item.category || "—"}</td>
                    <td className="p-3">{item.color || "—"}</td>
                    <td className="p-3 font-semibold text-primary">{item.discount}%</td>
                    <td className="max-w-56 p-3">{item.conditions.join(", ") || "—"}</td>
                    <td className="max-w-56 p-3 text-muted-foreground">{item.notes || "—"}</td>
                    <td className="p-3 text-right font-display text-lg font-bold">{item.quantity}</td>
                    <td className="p-3">
                      <div className="flex justify-end">
                        <Button variant="ghost" size="icon" aria-label={`Sửa ${item.product_name}`} onClick={() => { setEditing(item); setFormOpen(true); }}><Pencil /></Button>
                        <Button variant="ghost" size="icon" aria-label={`Xóa ${item.product_name}`} className="text-destructive" onClick={() => setDeleting(item)}><Trash2 /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 bg-linear-to-t from-background via-background/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
        <Button className="mx-auto flex h-14 w-full max-w-md rounded-2xl text-base shadow-elegant" onClick={() => { setEditing(null); setInitialCode(""); setInitialItem(null); setFormOpen(true); }}>
          <Plus className="size-5!" />Thêm sản phẩm
        </Button>
      </div>

      <ItemForm open={formOpen} onOpenChange={(next) => { setFormOpen(next); if (!next) { setInitialCode(""); setInitialItem(null); } }} editing={editing} categories={categories} colors={colors}
        extraConditions={extraConditions} onAddCondition={handleAddCondition} busy={saving} initialCode={initialCode} initialItem={initialItem} onSubmit={handleSubmit} />

      <CodeScanner
        open={scanOpen}
        onOpenChange={setScanOpen}
        onResult={applyScannedCode}
      />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa dòng kiểm kê?</AlertDialogTitle>
            <AlertDialogDescription>“{deleting?.product_name}” (số lượng {deleting?.quantity}) sẽ bị xóa vĩnh viễn khỏi đợt này.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(e) => { e.preventDefault(); void confirmDelete(); }}>Xóa</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
