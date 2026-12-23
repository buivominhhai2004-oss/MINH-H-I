import { describe, expect, it } from "vitest";

import { formatAccountLabel, normalizeLoginIdentifier } from "@/lib/auth-identifier";

describe("chuẩn hóa tên đăng nhập nội bộ", () => {
  it("chuyển tên đăng nhập thành địa chỉ nội bộ và hiển thị lại gọn", () => {
    expect(normalizeLoginIdentifier("  NhanVien1 ")).toEqual({
      ok: true,
      email: "nhanvien1@noibo.thanhlyft.vn",
    });
    expect(formatAccountLabel("nhanvien1@noibo.thanhlyft.vn")).toBe("nhanvien1");
  });

  it("giữ nguyên email thật khi người dùng nhập có ký tự @", () => {
    expect(normalizeLoginIdentifier("Admin@Company.vn")).toEqual({
      ok: true,
      email: "admin@company.vn",
    });
    expect(formatAccountLabel("admin@company.vn")).toBe("admin@company.vn");
  });

  it("từ chối tên đăng nhập có khoảng trắng hoặc quá ngắn", () => {
    expect(normalizeLoginIdentifier("nv").ok).toBe(false);
    expect(normalizeLoginIdentifier("nhan vien 1").ok).toBe(false);
  });
});