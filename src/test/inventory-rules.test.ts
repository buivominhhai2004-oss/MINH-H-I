import { describe, expect, it } from "vitest";

import { inventoryMergeKey, totalQuantity, type InventoryIdentity } from "@/lib/inventory-rules";

const base: InventoryIdentity = {
  batchId: "batch-a",
  code: "",
  productName: "Máy xay mini",
  category: "Gia dụng",
  color: "Trắng",
  discount: 85,
  conditions: ["Móp hộp", "Trầy xước"],
  notes: "Thiếu sách hướng dẫn",
};

describe("quy tắc cộng dồn kiểm kê", () => {
  it("nhận diện cùng một dòng khi các trường trùng và thứ tự lỗi khác nhau", () => {
    expect(inventoryMergeKey(base)).toBe(
      inventoryMergeKey({ ...base, conditions: ["Trầy xước", "Móp hộp"] }),
    );
  });

  it("không phân biệt chữ hoa/thường hoặc khoảng trắng thừa trong tên", () => {
    expect(inventoryMergeKey(base)).toBe(
      inventoryMergeKey({ ...base, productName: "  MÁY XAY MINI  " }),
    );
  });

  it("không cộng số lượng giữa hai đợt khác nhau", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, batchId: "batch-b" }));
  });

  it("tách dòng nếu tên sản phẩm khác", () => {
    expect(inventoryMergeKey(base)).not.toBe(
      inventoryMergeKey({ ...base, productName: "Máy xay cầm tay" }),
    );
  });

  it("tách dòng nếu phân loại hoặc màu sắc khác", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, category: "Điện máy" }));
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, color: "Đen" }));
  });

  it("giữ mức phần trăm thập phân, không làm tròn", () => {
    expect(inventoryMergeKey({ ...base, discount: 83.75 })).not.toBe(
      inventoryMergeKey({ ...base, discount: 84 }),
    );
  });

  it("tách dòng khi tổ hợp lỗi hoặc ghi chú khác", () => {
    expect(inventoryMergeKey({ ...base, conditions: ["Móp hộp"] })).not.toBe(
      inventoryMergeKey(base),
    );
    expect(inventoryMergeKey({ ...base, notes: "Thiếu phụ kiện" })).not.toBe(
      inventoryMergeKey(base),
    );
  });

  it("cộng tổng số lượng theo giá trị thật của từng dòng", () => {
    expect(totalQuantity([{ quantity: 2 }, { quantity: 5 }, { quantity: 1 }])).toBe(8);
  });
});