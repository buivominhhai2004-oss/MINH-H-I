import { describe, expect, it } from "vitest";
import type { BatchRow, InventoryRow } from "@/lib/inventory-data";
import { findInventoryLocations, matchesInventorySearch } from "@/lib/inventory-search";

const item: InventoryRow = {
  id: "item-1", owner_id: "owner", batch_id: "box-1", product_name: "Kính bảo hộ",
  code: "A121D", category: "Phụ kiện", color: "Đỏ", discount: 99,
  conditions: ["Rách hộp"], notes: "", quantity: 2, image_path: null,
  created_at: "", updated_at: "",
};
const batches: BatchRow[] = ["box-1", "box-2"].map((id) => ({
  id, owner_id: "owner", name: id, inventory_date: "2026-12-02", created_at: "", updated_at: "",
}));

describe("tìm kiếm hàng và vị trí", () => {
  it("gõ ki gợi ý kính ngay cả khi không nhập dấu", () => {
    expect(matchesInventorySearch(item, "ki")).toBe(true);
    expect(matchesInventorySearch(item, "máy xay")).toBe(false);
  });
  it("a121d 99% chỉ khớp đúng mã và mức 99%", () => {
    expect(matchesInventorySearch(item, "a121d 99%")).toBe(true);
    expect(matchesInventorySearch({ ...item, discount: 95 }, "a121d 99%")).toBe(false);
    expect(matchesInventorySearch({ ...item, code: "A122D" }, "a121d 99%")).toBe(false);
  });
  it("khớp các từ độc lập không phân biệt thứ tự, dấu và hoa thường", () => {
    expect(matchesInventorySearch(item, "99% DO kinh rach")).toBe(true);
    expect(matchesInventorySearch(item, "kinh den")).toBe(false);
  });
  it("hỗ trợ phần trăm thập phân chính xác", () => {
    expect(matchesInventorySearch({ ...item, discount: 83.75 }, "a121d 83,75%")).toBe(true);
    expect(matchesInventorySearch(item, "a121d 83,75%")).toBe(false);
  });
  it("gợi ý mọi thùng có sản phẩm, giữ riêng số lượng của từng thùng", () => {
    const results = findInventoryLocations([item, { ...item, id: "item-2", batch_id: "box-2", quantity: 4 }], batches, "a121d 99%");
    expect(results.map((result) => [result.batch.id, result.totalUnits])).toEqual([["box-1", 2], ["box-2", 4]]);
  });
  it("không có vị trí phù hợp khi hết hàng hoặc không có mã", () => {
    expect(findInventoryLocations([{ ...item, quantity: 0 }], batches, "a121d 99%")).toEqual([]);
    expect(findInventoryLocations([item], batches, "khong-co")).toEqual([]);
  });
  it("không gợi ý dòng thuộc đợt không còn tồn tại hoặc khi chưa gõ", () => {
    expect(findInventoryLocations([item], [], "ki")).toEqual([]);
    expect(findInventoryLocations([item], batches, " ")).toEqual([]);
  });
});