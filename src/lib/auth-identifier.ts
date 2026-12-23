const INTERNAL_EMAIL_DOMAIN = "noibo.thanhlyft.vn";
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type IdentifierResult =
  | { ok: true; email: string }
  | { ok: false; message: string };

export function normalizeLoginIdentifier(input: string): IdentifierResult {
  const value = input.trim().toLowerCase();
  if (!value) return { ok: false, message: "Vui lòng nhập tên đăng nhập." };

  if (value.includes("@")) {
    if (!EMAIL_PATTERN.test(value)) {
      return { ok: false, message: "Email không hợp lệ." };
    }
    return { ok: true, email: value };
  }

  if (!USERNAME_PATTERN.test(value)) {
    return {
      ok: false,
      message: "Tên đăng nhập từ 3–32 ký tự, chỉ dùng chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.",
    };
  }

  return { ok: true, email: `${value}@${INTERNAL_EMAIL_DOMAIN}` };
}

export function formatAccountLabel(email: string | undefined): string {
  if (!email) return "";
  const suffix = `@${INTERNAL_EMAIL_DOMAIN}`;
  return email.toLowerCase().endsWith(suffix) ? email.slice(0, -suffix.length) : email;
}