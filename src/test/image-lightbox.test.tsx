import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ItemImage } from "@/components/inventory/item-image";

vi.mock("@/lib/inventory-storage", () => ({
  getInventoryImageUrl: vi.fn(async () => "https://signed.test/anh-1.jpg"),
}));

function renderImage(props: { path: string | null; alt: string }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ItemImage {...props} className="size-14" />
    </QueryClientProvider>,
  );
}

describe("Xem ảnh lớn khi bấm vào ảnh", () => {
  it("mở ảnh phóng to đúng ảnh của dòng, đóng khi bấm vào ảnh", async () => {
    renderImage({ path: "u1/b1/anh-1.jpg", alt: "Nồi cơm điện" });

    const trigger = await screen.findByRole("button", { name: "Xem ảnh lớn của Nồi cơm điện" });
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("img", { name: "Nồi cơm điện" })).toHaveAttribute("src", "https://signed.test/anh-1.jpg");

    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng ảnh" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("không mở hộp ảnh khi dòng chưa có ảnh", () => {
    renderImage({ path: null, alt: "Bàn ủi" });

    const trigger = screen.getByRole("button", { name: "Bàn ủi" });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
