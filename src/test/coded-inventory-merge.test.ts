import { describe, expect, it } from "vitest";

import { inventoryMergeKey, type InventoryIdentity } from "@/lib/inventory-rules";

const base: InventoryIdentity = {
  batchId: "batch-a",
  code: "PVN1904",
  productName: "Cáp sạc Anker Zolo 240w",
  category: "Điện tử",
  color: "Trắng",
  discount: 99,
  conditions: ["Rách hộp", "Trầy xước"],
  notes: "Còn nguyên phụ kiện",
};

describe("cộng dồn sản phẩm có mã vạch", () => {
  it("vẫn cộng chung khi cùng các lỗi nhưng chọn theo thứ tự khác", () => {
    expect(inventoryMergeKey(base)).toBe(inventoryMergeKey({ ...base, conditions: ["Trầy xước", "Rách hộp"] }));
  });

  it("không tạo dòng riêng chỉ vì cách ghi mã hoặc màu khác hoa thường và khoảng trắng", () => {
    expect(inventoryMergeKey(base)).toBe(inventoryMergeKey({ ...base, code: " pvn 1904 ", color: " trắng " }));
  });

  it("tách dòng khi cùng mã nhưng khác màu", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, color: "Đen" }));
  });

  it("tách dòng khi cùng mã nhưng khác mức %", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, discount: 95 }));
  });

  it("tách dòng khi cùng mã nhưng khác tình trạng", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, conditions: ["Rách hộp", "Móp hộp"] }));
  });

  it("tách dòng khi cùng mã nhưng khác ghi chú", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, notes: "Thiếu phụ kiện" }));
  });

  it("không cộng hai mã vạch khác nhau dù các thông tin còn lại giống nhau", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, code: "PVN1905" }));
  });

  it("vẫn tách số lượng theo từng đợt kiểm kê", () => {
    expect(inventoryMergeKey(base)).not.toBe(inventoryMergeKey({ ...base, batchId: "batch-b" }));
  });
});
