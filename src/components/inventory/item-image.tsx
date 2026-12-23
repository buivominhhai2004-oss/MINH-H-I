import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Maximize2, Package } from "lucide-react";

import { ImageLightbox } from "@/components/inventory/image-lightbox";
import { getInventoryImageUrl } from "@/lib/inventory-storage";
import { cn } from "@/lib/utils";

export function ItemImage({ path, alt, className }: { path: string | null; alt: string; className?: string }) {
  const [zoomed, setZoomed] = useState(false);
  const { data, isError } = useQuery({
    queryKey: ["inventory-image", path],
    queryFn: () => getInventoryImageUrl(path ?? ""),
    enabled: Boolean(path),
    staleTime: 50 * 60 * 1000,
  });
  const url = path ? data ?? null : null;
  return (
    <>
      <button
        type="button"
        disabled={!url}
        onClick={() => setZoomed(true)}
        aria-label={url ? `Xem ảnh lớn của ${alt}` : alt}
        title={url ? "Nhấp để xem ảnh lớn" : undefined}
        className={cn(
          "group relative grid aspect-square shrink-0 place-items-center overflow-hidden rounded-xl bg-muted",
          url && "cursor-zoom-in",
          className,
        )}
      >
        {url ? (
          <img src={url} alt={alt} loading="lazy" className="size-full object-contain" />
        ) : isError ? (
          <ImageOff className="size-5 text-muted-foreground" aria-hidden="true" />
        ) : (
          <Package className="size-5 text-muted-foreground" aria-hidden="true" />
        )}
        {url && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 grid place-items-center bg-foreground/55 py-0.5 text-background opacity-0 transition-opacity group-hover:opacity-100"
          >
            <Maximize2 className="size-3.5" />
          </span>
        )}
      </button>
      <ImageLightbox open={zoomed} onOpenChange={setZoomed} src={url} alt={alt} />
    </>
  );
}
