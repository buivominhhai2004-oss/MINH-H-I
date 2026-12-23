export interface CompressImageOptions {
  /** Cạnh dài tối đa (pixel). Ảnh nhỏ hơn giữ nguyên kích thước. */
  maxDimension?: number;
  /** Bỏ qua nén nếu dung lượng đã nhỏ hơn hoặc bằng ngưỡng này (byte) và đúng kích thước. */
  skipBelowBytes?: number;
  /** Chất lượng nén WebP (0..1). */
  webpQuality?: number;
  /** Chất lượng nén JPEG dự phòng khi trình duyệt không hỗ trợ xuất WebP (0..1). */
  jpegQuality?: number;
}

export const DEFAULT_MAX_IMAGE_DIMENSION = 1280;
export const DEFAULT_SKIP_COMPRESS_BYTES = 180 * 1024;
export const DEFAULT_WEBP_QUALITY = 0.8;
export const DEFAULT_JPEG_QUALITY = 0.82;

export function replaceFileExtension(name: string, extension: string) {
  const cleanName = name.trim() || "anh";
  const withoutExt = cleanName.replace(/\.[^./\\]+$/, "");
  return `${withoutExt || "anh"}.${extension}`;
}

export function calculateScaledSize(width: number, height: number, maxDimension: number) {
  if (width <= 0 || height <= 0) return { width: 1, height: 1, resized: false };
  const longest = Math.max(width, height);
  if (longest <= maxDimension) return { width, height, resized: false };
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

function asFile(blob: Blob, name: string, fallbackType: string): File {
  if (blob instanceof File) return blob;
  return new File([blob], name, { type: blob.type || fallbackType });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageBitmap(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return await createImageBitmap(blob);
  }
}

/**
 * Tự động thu gọn kích thước và nén ảnh sản phẩm ngay trên thiết bị trước khi
 * lưu tạm offline hoặc tải lên Supabase Storage.
 * Nếu trình duyệt không hỗ trợ hoặc file không cần/không thể nén, giữ nguyên file gốc.
 */
export async function compressInventoryImage(
  input: File | Blob,
  options: CompressImageOptions = {},
): Promise<File> {
  const original = asFile(input, "anh.jpg", "image/jpeg");
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_IMAGE_DIMENSION;
  const skipBelowBytes = options.skipBelowBytes ?? DEFAULT_SKIP_COMPRESS_BYTES;
  const webpQuality = options.webpQuality ?? DEFAULT_WEBP_QUALITY;
  const jpegQuality = options.jpegQuality ?? DEFAULT_JPEG_QUALITY;

  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return original;
  }

  // Không nén ảnh vector/động (SVG, GIF) để tránh mất nội dung.
  if (/^image\/(svg\+xml|gif)$/i.test(original.type)) {
    return original;
  }

  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await decodeImageBitmap(original);
    const { width, height, resized } = calculateScaledSize(bitmap.width, bitmap.height, maxDimension);

    // Đã gọn kích thước lẫn dung lượng thì dùng luôn, không nén lại làm giảm nét.
    if (!resized && original.size > 0 && original.size <= skipBelowBytes) {
      return original;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return original;

    context.drawImage(bitmap, 0, 0, width, height);

    let encoded = await canvasToBlob(canvas, "image/webp", webpQuality);
    let extension = "webp";
    let mimeType = "image/webp";

    // Một số trình duyệt cũ trả về image/png khi không hỗ trợ WebP encoder -> chuyển sang JPEG.
    if (!encoded || encoded.type !== "image/webp") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      encoded = await canvasToBlob(canvas, "image/jpeg", jpegQuality);
      extension = "jpg";
      mimeType = "image/jpeg";
    }

    if (!encoded) return original;

    // Nếu ảnh đã tối ưu hơn bản nén và không cần resize, giữ nguyên ảnh gốc.
    if (!resized && original.size > 0 && encoded.size >= original.size) {
      return original;
    }

    return new File([encoded], replaceFileExtension(original.name, extension), {
      type: mimeType,
      lastModified: original.lastModified || Date.now(),
    });
  } catch {
    return original;
  } finally {
    bitmap?.close?.();
  }
}
