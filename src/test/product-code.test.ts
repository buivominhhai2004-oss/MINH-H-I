import { describe, expect, it } from "vitest";

import { normalizeProductCode, productCodeMatches } from "@/lib/inventory-rules";

describe("normalizeProductCode", () => {
  it("bỏ mọi khoảng trắng và giữ nguyên các ký tự còn lại", () => {
    expect(normalizeProductCode(" 8938505 881234 ")).toBe("8938505881234");
    expect(normalizeProductCode("AB\t12-34")).toBe("AB12-34");
  });

  it("giới hạn độ dài 120 ký tự", () => {
    expect(normalizeProductCode("9".repeat(200))).toHaveLength(120);
  });
});

describe("productCodeMatches", () => {
  it("so khớp không phân biệt hoa thường và khoảng trắng", () => {
    expect(productCodeMatches("8938505881234", " 8938505 881234 ")).toBe(true);
    expect(productCodeMatches("abc-01", "ABC-01")).toBe(true);
  });

  it("mã rỗng không khớp với bất cứ mã nào, kể cả mã rỗng", () => {
    expect(productCodeMatches("", "")).toBe(false);
    expect(productCodeMatches("", "8938505881234")).toBe(false);
    expect(productCodeMatches("8938505881234", "   ")).toBe(false);
  });

  it("hai mã khác nhau không khớp", () => {
    expect(productCodeMatches("8938505881234", "8938505881235")).toBe(false);
  });
});
