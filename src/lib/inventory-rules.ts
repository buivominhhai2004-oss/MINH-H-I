export interface InventoryIdentity {
  batchId: string;
  code: string;
  productName: string;
  category: string;
  color: string;
  discount: number;
  conditions: string[];
  notes: string;
}

export const DEFAULT_CONDITIONS = [
  "Rách hộp",
  "Móp hộp",
  "Bẩn hộp",
  "Mờ chữ",
  "Rách tem",
  "Thiếu hộp",
  "Trầy xước",
  "Bể/nứt",
  "Móp sản phẩm",
  "Bong sơn",
  "Thiếu phụ kiện",
  "Không hoạt động",
] as const;

export const QUICK_DISCOUNTS = [50, 70, 80, 85, 90, 95, 97, 99] as const;

export function canonicalConditions(conditions: string[]) {
  return [...new Set(conditions.map((condition) => condition.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "vi"),
  );
}

export function inventoryMergeKey(identity: InventoryIdentity) {
  const code = normalizeProductCode(identity.code).toLocaleLowerCase("vi-VN");
  if (code) {
    return JSON.stringify([
      "coded",
      identity.batchId,
      code,
      identity.color.trim().toLocaleLowerCase("vi-VN"),
      identity.discount,
      canonicalConditions(identity.conditions),
      identity.notes.trim(),
    ]);
  }

  return JSON.stringify([
    "uncoded",
    identity.batchId,
    identity.productName.trim().toLocaleLowerCase("vi-VN"),
    identity.category.trim(),
    identity.color.trim(),
    identity.discount,
    canonicalConditions(identity.conditions),
    identity.notes.trim(),
  ]);
}

export function totalQuantity(rows: Array<{ quantity: number }>) {
  return rows.reduce((total, row) => total + row.quantity, 0);
}

/** Mã vạch/mã QR lưu gọn: bỏ mọi khoảng trắng, giới hạn độ dài. */
export function normalizeProductCode(value: string) {
  return value.replace(/\s+/g, "").slice(0, 120);
}

/** So sánh hai mã khi tìm hàng: không phân biệt hoa thường, mã rỗng không khớp với gì. */
export function productCodeMatches(left: string, right: string) {
  const a = normalizeProductCode(left).toLocaleLowerCase("vi-VN");
  const b = normalizeProductCode(right).toLocaleLowerCase("vi-VN");
  return a !== "" && a === b;
}