import { useState, type FormEvent } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { normalizeLoginIdentifier } from "@/lib/auth-identifier";

function GoogleLogo() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function isLovableHost() {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return ["lovableproject.com", "lovableproject-dev.com", "lovable.app", "gpt-eng.com", "gptengineer.run"].some(
    (zone) => host === zone || host.endsWith(`.${zone}`),
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const showLovableAuth = isLovableHost();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = normalizeLoginIdentifier(identifier);
    if (!parsed.ok) {
      toast.error(parsed.message);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: parsed.email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: parsed.email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setNotice("Đã gửi email xác nhận. Hãy mở email và bấm liên kết để kích hoạt tài khoản.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      toast.error(
        /invalid login/i.test(message)
          ? "Tên đăng nhập hoặc mật khẩu không đúng."
          : /already registered/i.test(message)
            ? "Tên đăng nhập này đã tồn tại. Hãy đăng nhập."
            : /password/i.test(message)
              ? "Mật khẩu cần tối thiểu 6 ký tự."
              : "Không thể đăng nhập lúc này. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: "google" | "lovable") {
    if (showLovableAuth) {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) toast.error("Không thể đăng nhập. Vui lòng thử lại.");
      return;
    }
    if (provider !== "google") return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      toast.error("Đăng nhập Google chưa được bật trên hệ thống này. Hãy dùng tên đăng nhập và mật khẩu.");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary font-display text-xl font-bold text-primary-foreground">
            FT
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Thanh Lý FT</h1>
          <p className="mt-2 text-sm text-muted-foreground">Kiểm kê hàng thanh lý nhanh, gọn, trên mọi thiết bị.</p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold">{mode === "signin" ? "Đăng nhập" : "Tạo tài khoản"}</h2>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="identifier">Tên đăng nhập hoặc email</Label>
              <Input id="identifier" type="text" required autoComplete="username" placeholder="VD: nhanvien1" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="h-11" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Mật khẩu</Label>
              <Input id="password" type="password" required minLength={6} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
            </div>
            {notice && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{notice}</p>}
            <Button type="submit" className="h-11 w-full" disabled={busy}>
              {busy ? "Đang xử lý…" : mode === "signin" ? "Đăng nhập" : "Đăng ký"}
            </Button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />hoặc<span className="h-px flex-1 bg-border" />
          </div>
          <div className="space-y-2">
            <button type="button" onClick={() => social("google")} className="google-button flex h-11 w-full items-center justify-center gap-2.5 rounded-md px-3 text-sm font-medium">
              <GoogleLogo />
              Tiếp tục với Google
            </button>
            {showLovableAuth && (
              <Button type="button" variant="outline" className="h-11 w-full" onClick={() => social("lovable")}>
                <LovableMark />
                Tiếp tục với Lovable
              </Button>
            )}
          </div>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {mode === "signin" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
            <button type="button" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setNotice(null); }}>
              {mode === "signin" ? "Đăng ký" : "Đăng nhập"}
            </button>
          </p>
        </div>
      </div>
    </main>
  );
}
