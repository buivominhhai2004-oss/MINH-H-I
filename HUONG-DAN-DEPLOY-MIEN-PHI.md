# Hướng dẫn chạy **Thanh Lý FT** miễn phí (Web + Điện thoại)

Dự án đã được tối ưu sẵn để:
- **Tự động nén ảnh ngay trên điện thoại** trước khi lưu tạm hoặc upload (giảm từ ~3–8 MB xuống ~100–150 KB/ảnh, vẫn rõ nét để soi lỗi và xuất Excel).
- **Cài được lên màn hình chính điện thoại (PWA)** trên cả iPhone và Android, mở toàn màn hình như app thật.
- **Ẩn nút Lovable** và tự chuyển đăng nhập Google sang Supabase chuẩn khi chạy ngoài Lovable.

---

## 1. Deploy miễn phí lên Cloudflare Workers (0đ/tháng, có HTTPS để mở camera)

Dự án dùng TanStack Start + Nitro mặc định cho **Cloudflare** (100.000 lượt truy cập/ngày miễn phí, HTTPS tự động).

1. Đẩy mã nguồn dự án này lên **GitHub** (repo Private cũng được).
2. Đăng ký tài khoản miễn phí tại **https://dash.cloudflare.com**.
3. Vào **Workers & Pages** → **Create** → **Import a repository** → chọn repo vừa đẩy.
4. Cấu hình build:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx nitro deploy --prebuilt` *(hoặc `npx wrangler deploy`, nếu Cloudflare tự nhận Nitro/TanStack Start thì giữ mặc định)*
5. Vào **Settings → Variables and Secrets**, thêm đúng 3 cặp biến từ file `.env` hiện tại (để **giữ nguyên dữ liệu cũ trên Lovable Cloud** nếu backend đó còn hoạt động):
   - `SUPABASE_PROJECT_ID` và `VITE_SUPABASE_PROJECT_ID`
   - `SUPABASE_URL` và `VITE_SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY` và `VITE_SUPABASE_PUBLISHABLE_KEY`
6. Bấm **Save and Deploy** → bạn sẽ nhận được đường link `https://...workers.dev`.

> **Lưu ý về dữ liệu cũ:** Mình không có quyền truy cập trực tiếp vào database Lovable Cloud của bạn, nên giữ nguyên `.env` sẽ đọc tiếp dữ liệu cũ **khi backend Lovable Cloud còn chạy**. Nếu sau này Lovable tạm dừng backend do hết gói, bạn nên chuyển sang **Supabase Free** theo mục 3 bên dưới.

---

## 2. Cài app lên màn hình chính điện thoại (không mất phí Store)

Mở đường link `https://...` vừa deploy trên điện thoại:

- **Trên iPhone (Safari):**
  1. Bấm nút **Chia sẻ** (biểu tượng ô vuông có mũi tên lên).
  2. Chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.
- **Trên Android (Chrome):**
  1. Bấm menu **⋮** góc trên bên phải.
  2. Chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**.

Từ lần sau mở từ icon **FT** ngoài màn hình chính: app chạy toàn màn hình, quét mã vạch/QR và chụp ảnh lưu thẳng vào dữ liệu bình thường.

---

## 3. Chuyển lâu dài sang Supabase Free (tự chủ 100%, không phụ thuộc Lovable)

Khi muốn tách hẳn khỏi Lovable Cloud:

1. Tạo project miễn phí tại **https://supabase.com** (500 MB DB + 1 GB ảnh ≈ **6.000–10.000 ảnh đã nén**).
2. Mở **SQL Editor → New query**, dán toàn bộ nội dung file [`docs/supabase-setup-free.sql`](./docs/supabase-setup-free.sql) rồi bấm **Run**.
   - File này tự tạo đủ các bảng, hàm `add_inventory_item`, bảng tình trạng dùng chung, bảng `/xem-hang`, phân quyền RLS và bucket private **`liquidation-images`**.
3. Tạo tài khoản đăng nhập đầu tiên trên app (hoặc trong **Authentication → Users** của Supabase).
   - Muốn dùng trang công khai `/xem-hang`: copy **User UID** của tài khoản đó, thay vào chỗ `YOUR_OWNER_UUID_HERE` ở cuối file `docs/supabase-setup-free.sql` rồi chạy đoạn trigger đó.
4. Vào **Cloudflare → Settings → Variables and Secrets**, đổi `SUPABASE_URL` / `VITE_SUPABASE_URL` và `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY` sang thông tin của project Supabase mới rồi **Redeploy**.
5. *Lưu ý gói Supabase Free:* Nếu **7 ngày liên tiếp** không có ai mở app, Supabase sẽ tạm dừng project (pause) — chỉ cần vào dashboard bấm **Resume project** là dữ liệu chạy lại bình thường.
