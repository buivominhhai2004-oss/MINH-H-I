import { describe, expect, it } from "vitest";
import { catalogCategories, filterCatalog, type CatalogItem } from "@/lib/public-catalog";
const item: CatalogItem = {
  id: "1",
  product_name: "Kính iPhone",
  category: "Kính",
  color: "Trắng",
  discount: 99,
  conditions: ["Móp hộp"],
  image_path: null,
  is_listed: true,
};
describe("Danh mục công khai", () => {
  it("chỉ hiện hàng đang được niêm yết", () => {
    expect(filterCatalog([item, { ...item, id: "2", is_listed: false }], "", "")).toEqual([item]);
  });
  it("chọn phân loại chỉ hiện sản phẩm cùng phân loại", () => {
    expect(filterCatalog([item, { ...item, id: "2", category: "Cáp" }], "kinh", "")).toEqual([
      item,
    ]);
  });
  it("dùng tên phân loại từ dữ liệu và hợp nhất chữ hoa thường", () => {
    expect(catalogCategories([item, { ...item, id: "2", category: "KÍNH" }])).toEqual([
      { key: "kinh", name: "Kính", count: 2 },
    ]);
  });
  it("tìm không dấu theo tên và tình trạng", () => {
    expect(filterCatalog([item], "", "ki mop")).toEqual([item]);
    expect(filterCatalog([item], "", "rach")).toEqual([]);
  });
});
