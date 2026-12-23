import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Camera, ImagePlus, Minus, Plus, ScanLine, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CodeScanner } from "@/components/inventory/code-scanner";
import { ImageLightbox } from "@/components/inventory/image-lightbox";
import { ItemImage } from "@/components/inventory/item-image";
import type { InventoryRow } from "@/lib/inventory-data";
import { DEFAULT_CONDITIONS, QUICK_DISCOUNTS, canonicalConditions, normalizeProductCode } from "@/lib/inventory-rules";
import { cn } from "@/lib/utils";

export interface ItemFormValues {
  productName: string;
  code: string;
  category: string;
  color: string;
  discount: number;
  conditions: string[];
  notes: string;
  quantity: number;
  photo: File | null;
  removePhoto: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: InventoryRow | null;
  categories: string[];
  colors: string[];
  extraConditions: string[];
  onAddCondition?: (name: string) => void | Promise<void>;
  busy: boolean;
  /** Mã đã quét ở màn danh sách, điền sẵn khi mở biểu mẫu thêm mới. */
  initialCode?: string;
  /** Dòng cùng mã trong đợt, dùng để điền sẵn thông tin nhưng vẫn lưu như thao tác thêm/cộng dồn. */
  initialItem?: InventoryRow | null;
  onSubmit: (values: ItemFormValues) => Promise<boolean>;
}

const DEFAULT_CATEGORIES = ["Gia dụng", "Điện tử", "Thời trang", "Mỹ phẩm", "Đồ chơi", "Văn phòng phẩm"];
const DEFAULT_COLORS = ["Đen", "Trắng", "Xám", "Đỏ", "Xanh dương", "Xanh lá", "Vàng", "Hồng", "Nâu", "Nhiều màu"];

function unique(values: string[]) {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
}

export function ItemForm({ open, onOpenChange, editing, categories, colors, extraConditions, onAddCondition, busy, initialCode = "", initialItem = null, onSubmit }: Props) {
  const [productName, setProductName] = useState("");
  const [code, setCode] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("");
  const [discount, setDiscount] = useState("");
  const [conditions, setConditions] = useState<string[]>([]);
  const [customCondition, setCustomCondition] = useState("");
  const [notes, setNotes] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewZoom, setPreviewZoom] = useState(false);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const source = editing ?? initialItem;
    setProductName(source?.product_name ?? "");
    setCode(editing?.code ?? (initialCode || initialItem?.code || ""));
    setCategory(source?.category ?? "");
    setColor(source?.color ?? "");
    setDiscount(source ? String(source.discount) : "");
    setConditions(source?.conditions ?? []);
    setNotes(source?.notes ?? "");
    setQuantity(editing ? String(editing.quantity) : "1");
    setPhoto(null);
    setPreviewZoom(false);
    setRemovePhoto(false);
    setCustomCondition("");
    setError(null);
  }, [open, editing, initialCode, initialItem]);

  useEffect(() => {
    if (!photo) { setPreview(null); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const conditionOptions = useMemo(
    () => unique([...DEFAULT_CONDITIONS, ...extraConditions, ...conditions]),
    [extraConditions, conditions],
  );
  const categoryOptions = useMemo(() => unique([...DEFAULT_CATEGORIES, ...categories]), [categories]);
  const colorOptions = useMemo(() => unique([...DEFAULT_COLORS, ...colors]), [colors]);

  function toggle(condition: string) {
    setConditions((current) => current.includes(condition) ? current.filter((c) => c !== condition) : [...current, condition]);
  }

  function addCustom() {
    const value = customCondition.trim();
    if (!value) return;
    if (!conditions.includes(value)) setConditions([...conditions, value]);
    if (!conditionOptions.includes(value)) void onAddCondition?.(value);
    setCustomCondition("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const name = productName.trim();
    const discountValue = Number(discount.replace(",", "."));
    const quantityValue = Number(quantity);
    if (!name) return setError("Vui lòng nhập tên sản phẩm.");
    if (discount.trim() === "" || !Number.isFinite(discountValue) || discountValue < 0 || discountValue > 100) return setError("Mức thanh lý phải là số từ 0 đến 100.");
    if (!Number.isInteger(quantityValue) || quantityValue < 1) return setError("Số lượng phải là số nguyên từ 1 trở lên.");
    setError(null);
    const ok = await onSubmit({
      productName: name.slice(0, 200),
      code: normalizeProductCode(code),
      category: category.trim().slice(0, 120),
      color: color.trim().slice(0, 120),
      discount: discountValue,
      conditions: canonicalConditions(conditions),
      notes: notes.trim().slice(0, 2000),
      quantity: quantityValue,
      photo,
      removePhoto,
    });
    if (ok && !editing) {
      setQuantity("1");
      setPhoto(null);
    }
  }

  const showExisting = editing?.image_path && !removePhoto && !photo;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Sửa sản phẩm" : "Thêm sản phẩm"}</DialogTitle>
          <DialogDescription>
            {editing ? "Cập nhật thông tin dòng kiểm kê." : "Cùng mã, màu, mức %, tình trạng và ghi chú sẽ cộng dồn; khác một mục sẽ tạo dòng mới."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="product-name">Tên sản phẩm *</Label>
            <Input id="product-name" required autoFocus value={productName} onChange={(e) => setProductName(e.target.value)} maxLength={200} className="h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="product-code">Mã vạch / mã QR</Label>
            <div className="flex gap-2">
              <Input id="product-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Quét hoặc gõ mã sản phẩm" maxLength={120} autoComplete="off" className="h-11 min-w-0 flex-1" />
              <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => setScanOpen(true)}><ScanLine />Quét</Button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="category">Phân loại</Label>
              <Input id="category" list="category-options" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Chọn hoặc nhập mới" maxLength={120} className="h-11" />
              <datalist id="category-options">{categoryOptions.map((o) => <option key={o} value={o} />)}</datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="color">Màu sắc</Label>
              <Input id="color" list="color-options" value={color} onChange={(e) => setColor(e.target.value)} placeholder="Chọn hoặc nhập mới" maxLength={120} className="h-11" />
              <datalist id="color-options">{colorOptions.map((o) => <option key={o} value={o} />)}</datalist>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="discount">Mức thanh lý (%) *</Label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DISCOUNTS.map((value) => (
                <button key={value} type="button" onClick={() => setDiscount(String(value))}
                  className={cn("h-9 min-w-12 rounded-lg border px-2.5 text-sm font-medium transition-colors",
                    discount === String(value) ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent")}>
                  {value}%
                </button>
              ))}
            </div>
            <Input id="discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="Nhập số bất kỳ từ 0 đến 100" className="h-11" />
          </div>
          <div className="space-y-2">
            <Label>Tình trạng / lỗi</Label>
            <div className="flex flex-wrap gap-1.5">
              {conditionOptions.map((condition) => {
                const active = conditions.includes(condition);
                return (
                  <button key={condition} type="button" aria-pressed={active} onClick={() => toggle(condition)}
                    className={cn("h-8 rounded-full border px-3 text-sm transition-colors",
                      active ? "border-primary bg-primary/10 font-medium text-primary" : "bg-background text-foreground hover:bg-accent")}>
                    {condition}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Input value={customCondition} onChange={(e) => setCustomCondition(e.target.value)} placeholder="Thêm lỗi mới"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }} maxLength={80} className="h-10" />
              <Button type="button" variant="outline" className="h-10" onClick={addCustom}>Thêm</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Ghi chú</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quantity">Số lượng</Label>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon" className="size-11" aria-label="Giảm số lượng" onClick={() => setQuantity(String(Math.max(1, (Number(quantity) || 1) - 1)))}><Minus /></Button>
              <Input id="quantity" inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ""))} className="h-11 w-24 text-center text-lg font-semibold" />
              <Button type="button" variant="outline" size="icon" className="size-11" aria-label="Tăng số lượng" onClick={() => setQuantity(String((Number(quantity) || 0) + 1))}><Plus /></Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Hình ảnh sản phẩm</Label>
            <div className="flex items-center gap-3">
              {preview ? (
                <div className="relative">
                  <button type="button" onClick={() => setPreviewZoom(true)} aria-label="Xem ảnh lớn của ảnh vừa chọn" title="Nhấp để xem ảnh lớn" className="block cursor-zoom-in">
                    <img src={preview} alt="Ảnh đã chọn" className="size-20 rounded-xl bg-muted object-contain" />
                  </button>
                  <button type="button" aria-label="Bỏ ảnh đã chọn" onClick={() => setPhoto(null)} className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-foreground text-background"><X className="size-3.5" /></button>
                </div>
              ) : showExisting ? (
                <ItemImage path={editing.image_path} alt={editing.product_name} className="size-20" />
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => cameraRef.current?.click()}><Camera />Chụp ảnh</Button>
                <Button type="button" variant="outline" onClick={() => galleryRef.current?.click()}><ImagePlus />Thư viện</Button>
                {showExisting && (
                  <Button type="button" variant="ghost" className="text-destructive" onClick={() => setRemovePhoto(true)}><Trash2 />Xóa ảnh</Button>
                )}
              </div>
            </div>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhoto(f); setRemovePhoto(false); } e.target.value = ""; }} />
            <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhoto(f); setRemovePhoto(false); } e.target.value = ""; }} />
            <p className="text-xs text-muted-foreground">Ảnh tự động nén gọn khi lưu để tải nhanh trên điện thoại và tiết kiệm dung lượng.</p>
          </div>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <div className="sticky bottom-0 -mx-6 -mb-6 flex gap-2 border-t bg-background p-4">
            <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => onOpenChange(false)}>Đóng</Button>
            <Button type="submit" className="h-12 flex-[2] text-base" disabled={busy}>{busy ? "Đang lưu…" : editing ? "Lưu thay đổi" : "Lưu sản phẩm"}</Button>
          </div>
        </form>
        <ImageLightbox open={previewZoom} onOpenChange={setPreviewZoom} src={preview} alt={productName || "Ảnh vừa chọn"} />
        <CodeScanner
          open={scanOpen}
          onOpenChange={setScanOpen}
          title="Quét mã cho sản phẩm này"
          description="Đưa mã vạch hoặc mã QR vào trong khung, giữ điện thoại đứng yên."
          onResult={(result) => { setCode(normalizeProductCode(result.code)); setScanOpen(false); }}
        />
      </DialogContent>
    </Dialog>
  );
}
