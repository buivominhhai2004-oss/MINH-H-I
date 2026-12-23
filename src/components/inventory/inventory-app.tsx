import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { CalendarDays, ChevronRight, LogOut, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthScreen } from "@/components/inventory/auth-screen";
import { BatchView } from "@/components/inventory/batch-view";
import { CrossBatchResults } from "@/components/inventory/cross-batch-results";
import { supabase } from "@/integrations/supabase/client";
import { formatAccountLabel } from "@/lib/auth-identifier";
import { allItemsQueryOptions, batchesQueryOptions, type BatchSummary } from "@/lib/inventory-data";
import { removeInventoryImages } from "@/lib/inventory-storage";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function BatchList({ session, onOpen }: { session: Session; onOpen: (id: string, search?: string) => void }) {
  const queryClient = useQueryClient();
  const { data: batches = [], isLoading, isError, refetch } = useQuery(batchesQueryOptions());
  const { data: allItems = [], isLoading: itemsLoading } = useQuery(allItemsQueryOptions());
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<BatchSummary | null>(null);
  const [renaming, setRenaming] = useState<BatchSummary | null>(null);
  const [newName, setNewName] = useState("");

  async function rename(event: FormEvent) {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!renaming || !trimmed) return;
    setBusy(true);
    const { error } = await supabase.from("liquidation_batches").update({ name: trimmed.slice(0, 160) }).eq("id", renaming.id);
    setBusy(false);
    if (error) { toast.error("Không thể đổi tên đợt. Vui lòng thử lại."); return; }
    toast.success("Đã đổi tên đợt.");
    setRenaming(null);
    await queryClient.invalidateQueries({ queryKey: ["liquidation-batches"] });
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    const { data, error } = await supabase.from("liquidation_batches").insert({ name: trimmed.slice(0, 160), inventory_date: date }).select("id").single();
    setBusy(false);
    if (error) { toast.error("Không thể tạo đợt. Vui lòng thử lại."); return; }
    toast.success("Đã tạo đợt thanh lý.");
    setCreateOpen(false);
    setName("");
    await queryClient.invalidateQueries({ queryKey: ["liquidation-batches"] });
    onOpen(data.id);
  }

  async function confirmDelete() {
    if (!deleting) return;
    const { data: rows } = await supabase.from("inventory_items").select("image_path").eq("batch_id", deleting.id).not("image_path", "is", null);
    const { error } = await supabase.from("liquidation_batches").delete().eq("id", deleting.id);
    if (error) { toast.error("Không thể xóa đợt này."); return; }
    const paths = (rows ?? []).map((r) => r.image_path).filter((p): p is string => Boolean(p));
    await removeInventoryImages(paths).catch(() => undefined);
    toast.success("Đã xóa đợt thanh lý.");
    setDeleting(null);
    await queryClient.invalidateQueries({ queryKey: ["liquidation-batches"] });
    await queryClient.invalidateQueries({ queryKey: ["inventory-all-items"] });
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-32 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
      <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary font-display font-bold text-primary-foreground">FT</div>
          <div className="min-w-0">
            <p className="font-display text-lg font-bold leading-tight">Thanh Lý FT</p>
            <p className="truncate text-xs text-muted-foreground">{formatAccountLabel(session.user.email)}</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}><LogOut />Đăng xuất</Button>
      </header>

      <h1 className="mb-1 font-display text-3xl font-bold tracking-tight">Các đợt thanh lý</h1>
      <p className="mb-5 text-sm text-muted-foreground">Mỗi đợt là một kho dữ liệu riêng, số lượng không cộng giữa các đợt.</p>

      <div className="mb-5 space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm sản phẩm ở mọi đợt (VD: ki, a121d 99%)"
            aria-label="Tìm sản phẩm ở mọi đợt"
            className="h-11 pl-9 pr-9"
          />
          {search && (
            <button type="button" aria-label="Xóa từ khóa tìm kiếm" onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        <CrossBatchResults
          query={search}
          items={allItems}
          batches={batches}
          isLoading={itemsLoading}
          onSelectBatch={(batchId, term) => onOpen(batchId, term)}
        />
      </div>

      {isLoading ? (
        <p className="py-16 text-center text-muted-foreground">Đang tải…</p>
      ) : isError ? (
        <div className="py-16 text-center"><p className="text-muted-foreground">Không tải được danh sách đợt.</p><Button variant="outline" className="mt-3" onClick={() => void refetch()}>Thử lại</Button></div>
      ) : batches.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="font-semibold">Chưa có đợt thanh lý nào</p>
          <p className="mt-1 text-sm text-muted-foreground">Tạo đợt đầu tiên để bắt đầu kiểm kê.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {batches.map((batch) => (
            <li key={batch.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center rounded-2xl bg-card shadow-sm ring-1 ring-border transition-shadow hover:shadow-md">
              <button className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left" onClick={() => onOpen(batch.id)}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{batch.name}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {new Date(batch.inventory_date).toLocaleDateString("vi-VN")} · {batch.itemCount} dòng · {batch.totalUnits} sản phẩm
                  </p>
                </div>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
              </button>
              <div className="flex">
              <Button variant="ghost" size="icon" aria-label={`Đổi tên đợt ${batch.name}`} onClick={() => { setNewName(batch.name); setRenaming(batch); }}><Pencil /></Button>
              <Button variant="ghost" size="icon" className="mr-2 text-destructive" aria-label={`Xóa đợt ${batch.name}`} onClick={() => setDeleting(batch)}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 bg-linear-to-t from-background via-background/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
        <Button className="mx-auto flex h-14 w-full max-w-md rounded-2xl text-base shadow-elegant" onClick={() => { setDate(today()); setCreateOpen(true); }}>
          <Plus className="size-5!" />Tạo đợt mới
        </Button>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Tạo đợt thanh lý mới</DialogTitle>
            <DialogDescription>Đặt tên và chọn ngày kiểm kê.</DialogDescription>
          </DialogHeader>
          <form onSubmit={create} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="batch-name">Tên đợt</Label>
              <Input id="batch-name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={160} placeholder="VD: Thanh lý kho tháng 12" className="h-11" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="batch-date">Ngày tạo</Label>
              <Input id="batch-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="h-11" />
            </div>
            <Button type="submit" className="h-12 w-full text-base" disabled={busy}>{busy ? "Đang tạo…" : "Tạo đợt"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={renaming !== null} onOpenChange={(open) => { if (!open) setRenaming(null); }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Đổi tên đợt</DialogTitle>
            <DialogDescription>Nhập tên mới cho đợt thanh lý.</DialogDescription>
          </DialogHeader>
          <form onSubmit={rename} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="batch-rename">Tên đợt</Label>
              <Input id="batch-rename" required autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={160} className="h-11" />
            </div>
            <Button type="submit" className="h-12 w-full text-base" disabled={busy}>{busy ? "Đang lưu…" : "Lưu tên mới"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa đợt “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Toàn bộ {deleting?.itemCount} dòng kiểm kê và ảnh trong đợt sẽ bị xóa vĩnh viễn. Không thể hoàn tác.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(e) => { e.preventDefault(); void confirmDelete(); }}>Xóa đợt</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function InventoryApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [openBatchId, setOpenBatchId] = useState<string | null>(null);
  const [initialSearch, setInitialSearch] = useState("");
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setOpenBatchId(null); queryClient.clear(); }
    });
    void supabase.auth.getSession().then(({ data: current }) => { setSession(current.session); setReady(true); });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const { data: batches } = useQuery({ ...batchesQueryOptions(), enabled: Boolean(session) });

  if (!ready) return <div className="grid min-h-screen place-items-center text-muted-foreground">Đang tải…</div>;
  if (!session) return <AuthScreen />;

  const batch = openBatchId ? batches?.find((b) => b.id === openBatchId) : undefined;
  const openBatch = (id: string, search = "") => { setInitialSearch(search); setOpenBatchId(id); };
  if (openBatchId && batch) {
    return (
      <BatchView
        key={batch.id}
        batch={batch}
        batches={batches ?? [batch]}
        ownerId={session.user.id}
        initialSearch={initialSearch}
        onSelectBatch={openBatch}
        onBack={() => { setInitialSearch(""); setOpenBatchId(null); }}
      />
    );
  }
  return <BatchList session={session} onOpen={openBatch} />;
}
