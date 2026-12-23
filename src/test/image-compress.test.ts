import { describe, expect, it } from "vitest";

import {
  calculateScaledSize,
  compressInventoryImage,
  replaceFileExtension,
} from "@/lib/image-compress";

describe("image-compress", () => {
  it("keeps dimensions unchanged when within maxDimension", () => {
    expect(calculateScaledSize(800, 600, 1280)).toEqual({
      width: 800,
      height: 600,
      resized: false,
    });
  });

  it("scales landscape images proportionally to maxDimension", () => {
    expect(calculateScaledSize(4000, 3000, 1280)).toEqual({
      width: 1280,
      height: 960,
      resized: true,
    });
  });

  it("scales portrait images proportionally to maxDimension", () => {
    expect(calculateScaledSize(1500, 3000, 1280)).toEqual({
      width: 640,
      height: 1280,
      resized: true,
    });
  });

  it("replaces file extension cleanly", () => {
    expect(replaceFileExtension("IMG_1234.JPG", "webp")).toBe("IMG_1234.webp");
    expect(replaceFileExtension("photo", "jpg")).toBe("photo.jpg");
    expect(replaceFileExtension("", "webp")).toBe("anh.webp");
  });

  it("falls back to the original file safely when canvas bitmap API is unavailable", async () => {
    const file = new File(["binary-data"], "sample.jpg", { type: "image/jpeg" });
    const result = await compressInventoryImage(file);
    expect(result).toBe(file);
  });
});
