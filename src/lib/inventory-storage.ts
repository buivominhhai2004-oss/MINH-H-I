import { supabase } from "@/integrations/supabase/client";
import { compressInventoryImage } from "@/lib/image-compress";

export const INVENTORY_IMAGE_BUCKET = "liquidation-images";

function fileExtension(file: File) {
  const mimeExtensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/avif": "avif",
  };
  const fromMime = mimeExtensions[file.type];
  if (fromMime) return fromMime;
  const fromName = file.name.split(".").pop()?.toLowerCase();
  return fromName && /^[a-z0-9]{1,8}$/.test(fromName) ? fromName : "img";
}

export async function uploadInventoryImage(
  file: File,
  ownerId: string,
  batchId: string,
  itemId: string,
) {
  const optimized = await compressInventoryImage(file);
  const path = `${ownerId}/${batchId}/${itemId}-${crypto.randomUUID()}.${fileExtension(optimized)}`;
  const { error } = await supabase.storage.from(INVENTORY_IMAGE_BUCKET).upload(path, optimized, {
    contentType: optimized.type || undefined,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function getInventoryImageUrl(path: string) {
  const { data, error } = await supabase.storage
    .from(INVENTORY_IMAGE_BUCKET)
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function removeInventoryImages(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(INVENTORY_IMAGE_BUCKET).remove(paths);
  if (error) throw error;
}

export function isNetworkError(error: unknown) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /failed to fetch|fetch failed|network|timed? ?out|connection/i.test(message);
}