import { Suspense, useEffect, useState } from "react";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Cable,
  CircleCheck,
  Glasses,
  Headphones,
  ImageOff,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import { ImageLightbox } from "@/components/inventory/image-lightbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  catalogCategories,
  catalogQueryOptions,
  filterCatalog,
  publicCatalogClient,
  type CatalogItem,
} from "@/lib/public-catalog";

const route = getRouteApi("/xem-hang");
function CategoryIcon({ name }: { name: string }) {
  if (name.includes("cap")) return <Cable aria-hidden="true" />;
  if (name.includes("kinh")) return <Glasses aria-hidden="true" />;
  if (name.includes("tai nghe")) return <Headphones aria-hidden="true" />;
  if (name.includes("sac") || name.includes("sdp")) return <Zap aria-hidden="true" />;
  if (name.includes("op")) return <Smartphone aria-hidden="true" />;
  return <Package aria-hidden="true" />;
}
function CatalogPhoto({ item, priority }: { item: CatalogItem; priority: boolean }) {
  const [open, setOpen] = useState(false);
  const { data: url, isError } = useQuery({
    queryKey: ["public-ft-photo", item.image_path],
    enabled: Boolean(item.image_path),
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await publicCatalogClient()
        .storage.from("liquidation-images")
        .createSignedUrl(item.image_path ?? "", 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  return (
    <>
      <button
        type="button"
        disabled={!url}
        aria-label={`Xem ảnh lớn của ${item.product_name}`}
        onClick={() => setOpen(true)}
        className="group relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-t-2xl bg-muted disabled:cursor-default"
      >
        {url ? (
          <img
            src={url}
            alt={item.product_name}
            width={480}
            height={360}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className="size-full object-contain transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="text-center text-muted-foreground">
            {isError ? (
              <ImageOff className="mx-auto size-8" />
            ) : (
              <Package className="mx-auto size-8" />
            )}
            <p className="mt-2 text-xs">{isError ? "Chưa tải được ảnh" : "Chưa có ảnh"}</p>
          </div>
        )}
        {url && (
          <span className="absolute bottom-3 right-3 rounded-full bg-card p-2 text-foreground">
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        )}
      </button>
      <ImageLightbox open={open} onOpenChange={setOpen} src={url ?? null} alt={item.product_name} />
    </>
  );
}
export function CatalogConnection() {
  const queryClient = useQueryClient();
  const [live, setLive] = useState(false);
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscribed = false;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["public-ft-catalog"] });
      }, 150);
    };
    // Soft-removal updates on this public projection avoid unfiltered DELETE events.
    const channel = publicCatalogClient()
      .channel(`ft-catalog-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "public_catalog_items" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "public_catalog_items" },
        refresh,
      )
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT")
          setInitialized(true);
        if (status === "SUBSCRIBED") {
          const state = queryClient.getQueryState(["public-ft-catalog"]);
          if (
            subscribed ||
            ((!state?.fetchStatus || state.fetchStatus !== "fetching") &&
              Date.now() - (state?.dataUpdatedAt ?? 0) > 10_000)
          )
            refresh();
          subscribed = true;
        }
      });
    return () => {
      if (timer) clearTimeout(timer);
      void publicCatalogClient().removeChannel(channel);
    };
  }, [queryClient]);
  return initialized ? (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center">Đang tải danh mục Thanh Lý FT…</div>
      }
    >
      <PublicCatalog live={live} />
    </Suspense>
  ) : (
    <div className="grid min-h-screen place-items-center text-muted-foreground">
      Đang kết nối danh mục Thanh Lý FT…
    </div>
  );
}
function PublicCatalog({ live }: { live: boolean }) {
  const { data: items } = useSuspenseQuery(catalogQueryOptions());
  const { category = "", q = "" } = route.useSearch();
  const navigate = route.useNavigate();
  const groups = catalogCategories(items);
  const filtered = filterCatalog(items, category, q);
  const active = groups.find((group) => group.key === category);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Phụ kiện · Hàng thanh lý
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
              Thanh Lý FT<span className="text-primary">.</span>
            </h1>
          </div>
          <span className="flex items-center gap-2 rounded-full bg-secondary px-3 py-2 text-xs font-medium">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Chỉ xem
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <section className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Danh mục đang có hàng
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
              Tìm món bạn cần.
              <br />
              <span className="text-muted-foreground">Xem đúng tình trạng.</span>
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-6 text-muted-foreground">
              Chọn phân loại để xem sản phẩm và tình trạng thực tế. Chạm vào ảnh để xem rõ hơn.
            </p>
          </div>
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <CircleCheck className="size-4 text-primary" aria-hidden="true" />
            {live ? "Đang cập nhật trực tiếp" : "Đang kết nối cập nhật trực tiếp…"}
          </p>
        </section>
        <nav aria-label="Phân loại sản phẩm" className="mt-8 flex gap-3 overflow-x-auto pb-3">
          <button
            type="button"
            aria-pressed={!category}
            onClick={() => void navigate({ search: { q } })}
            className={`flex min-w-28 shrink-0 flex-col items-start gap-3 rounded-xl border p-4 text-left ${!category ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
          >
            <Package aria-hidden="true" />
            <span className="text-sm font-semibold">
              Tất cả <span className="text-xs font-normal">({items.length})</span>
            </span>
          </button>
          {groups.map((group) => (
            <button
              key={group.key}
              type="button"
              aria-pressed={category === group.key}
              onClick={() => void navigate({ search: { q, category: group.key } })}
              className={`flex min-w-28 shrink-0 flex-col items-start gap-3 rounded-xl border p-4 text-left ${category === group.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-accent"}`}
            >
              <CategoryIcon name={group.key} />
              <span className="text-sm font-semibold">
                {group.name} <span className="text-xs font-normal">({group.count})</span>
              </span>
            </button>
          ))}
        </nav>
        <div className="mt-6 flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-xl font-bold">
              {active?.name ?? (category ? "Phân loại đã chọn" : "Tất cả sản phẩm")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">{filtered.length} sản phẩm</p>
          </div>
          <div className="relative sm:w-80">
            <Search
              className="absolute left-3 top-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Tìm sản phẩm công khai"
              placeholder="Tìm tên sản phẩm, tình trạng…"
              value={q}
              onChange={(event) =>
                void navigate({
                  search: { ...(category ? { category } : {}), q: event.target.value },
                  replace: true,
                })
              }
              className="bg-card pl-10"
            />
          </div>
        </div>
        {filtered.length ? (
          <section
            aria-label="Danh sách sản phẩm công khai"
            className="mt-6 grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {filtered.map((item, index) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-border bg-card"
              >
                <CatalogPhoto item={item} priority={index === 0} />
                <div className="p-4">
                  <h4 className="text-sm font-semibold leading-6">{item.product_name}</h4>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-md bg-accent px-2 py-1 text-xs font-semibold text-accent-foreground">
                      {item.discount}%
                    </span>
                    {item.color && (
                      <span className="rounded-md bg-secondary px-2 py-1 text-xs">
                        {item.color}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-xs leading-6 text-muted-foreground">
                    <span className="font-medium text-foreground">Tình trạng: </span>
                    {item.conditions.length ? item.conditions.join(" · ") : "Không ghi nhận lỗi"}
                  </p>
                </div>
              </article>
            ))}
          </section>
        ) : (
          <div className="my-12 rounded-2xl border border-dashed border-border p-10 text-center">
            <Package className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
            <h4 className="mt-4 font-semibold">Không có sản phẩm phù hợp</h4>
            <p className="mt-2 text-sm text-muted-foreground">
              Thử chọn phân loại khác hoặc đổi từ tìm kiếm.
            </p>
            {(category || q) && (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => void navigate({ search: {} })}
              >
                Xem tất cả
              </Button>
            )}
          </div>
        )}
        <footer className="mt-12 border-t border-border py-6 text-xs text-muted-foreground">
          Thanh Lý FT · Trang xem hàng công khai. Không hỗ trợ chỉnh sửa dữ liệu.
        </footer>
      </main>
    </div>
  );
}
