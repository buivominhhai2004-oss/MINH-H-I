import { ClientOnly, createFileRoute } from "@tanstack/react-router";

import { InventoryApp } from "@/components/inventory/inventory-app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Thanh Lý FT — Kiểm kê hàng thanh lý" },
      { name: "description", content: "Quản lý đợt thanh lý, nhập sản phẩm nhanh, cộng dồn số lượng và xuất Excel có ảnh." },
      { property: "og:title", content: "Thanh Lý FT — Kiểm kê hàng thanh lý" },
      { property: "og:description", content: "Quản lý đợt thanh lý, nhập sản phẩm nhanh, cộng dồn số lượng và xuất Excel có ảnh." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <ClientOnly fallback={<div className="grid min-h-screen place-items-center text-muted-foreground">Đang tải…</div>}>
      <InventoryApp />
    </ClientOnly>
  );
}
