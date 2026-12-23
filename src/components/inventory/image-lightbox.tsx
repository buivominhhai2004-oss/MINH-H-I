import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string | null;
  alt: string;
  caption?: string;
}

/** Ảnh phóng to: bấm/chạm vào ảnh, bấm ra ngoài hoặc nhấn Esc để đóng. */
export function ImageLightbox({ open, onOpenChange, src, alt, caption }: Props) {
  if (!src) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[94vw] max-w-3xl overflow-y-auto rounded-2xl p-3 sm:p-4">
        <div className="flex items-start justify-between gap-3 pr-8">
          <div className="min-w-0">
            <DialogTitle className="truncate text-base font-semibold">{alt}</DialogTitle>
            <DialogDescription className="mt-0.5 text-xs">
              Chạm vào ảnh, bấm ra ngoài hoặc nhấn Esc để đóng
            </DialogDescription>
          </div>
          {caption && <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs font-medium">{caption}</span>}
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Đóng ảnh"
          className="mx-auto block max-w-full cursor-zoom-out"
        >
          <img src={src} alt={alt} className="mx-auto block max-h-[70dvh] max-w-full rounded-xl bg-muted object-contain" />
        </button>
      </DialogContent>
    </Dialog>
  );
}
