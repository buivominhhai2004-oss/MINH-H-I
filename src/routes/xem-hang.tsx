import { Suspense } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CatalogConnection } from "@/components/catalog/public-catalog";

export const Route = createFileRoute("/xem-hang")({
  validateSearch: z.object({ category: z.string().optional(), q: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Thanh Lý FT — Xem hàng thanh lý" },
      {
        name: "description",
        content:
          "Xem phụ kiện thanh lý theo phân loại, tình trạng thực tế và ảnh sản phẩm. Không cần đăng nhập.",
      },
      { property: "og:title", content: "Thanh Lý FT — Xem hàng thanh lý" },
      {
        property: "og:description",
        content: "Danh mục hàng thanh lý cập nhật trực tiếp. Xem tên, tình trạng và ảnh sản phẩm.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CatalogPage,
  errorComponent: ({ reset }) => (
    <div className="grid min-h-screen place-content-center gap-4 p-6 text-center">
      <h1 className="text-xl font-bold">Chưa tải được danh mục Thanh Lý FT</h1>
      <p>Vui lòng kiểm tra kết nối và thử lại.</p>
      <button type="button" onClick={reset}>
        Thử lại
      </button>
    </div>
  ),
});
function CatalogPage() {
  const loading = (
    <div className="grid min-h-screen place-items-center text-muted-foreground">
      Đang tải danh mục Thanh Lý FT…
    </div>
  );
  return (
    <ClientOnly fallback={loading}>
      <Suspense fallback={loading}>
        <CatalogConnection />
      </Suspense>
    </ClientOnly>
  );
}
