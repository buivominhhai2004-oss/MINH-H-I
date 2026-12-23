import { supabase } from "@/integrations/supabase/client";

import { INVENTORY_IMAGE_BUCKET } from "@/lib/inventory-storage";
import type { BatchRow, InventoryRow } from "@/lib/inventory-data";

interface EmbeddedImage {
  base64: string;
  width: number;
  height: number;
}

function blobAsDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Không thể đọc ảnh để xuất Excel."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Không thể đọc ảnh để xuất Excel."));
    reader.readAsDataURL(blob);
  });
}

async function prepareImage(blob: Blob): Promise<EmbeddedImage> {
  const bitmap = await createImageBitmap(blob);
  const ratio = Math.min(1, 150 / bitmap.width, 105 / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * ratio));
  const height = Math.max(1, Math.round(bitmap.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Không thể xử lý ảnh để xuất Excel.");
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("Không thể chuyển ảnh sang định dạng Excel."));
    }, "image/png");
  });
  return { base64: await blobAsDataUrl(png), width, height };
}

function safeFilename(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function exportInventoryWorkbook(batch: BatchRow, items: InventoryRow[]) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Thanh Lý FT";
  workbook.created = new Date();

  const detail = workbook.addWorksheet("Chi tiết kiểm kê", {
    views: [{ state: "frozen", ySplit: 2 }],
  });
  detail.columns = [
    { header: "STT", key: "number", width: 8 },
    { header: "Hình ảnh sản phẩm", key: "image", width: 23 },
    { header: "Tên sản phẩm", key: "name", width: 30 },
    { header: "Mã vạch", key: "code", width: 20 },
    { header: "Phân loại", key: "category", width: 18 },
    { header: "Màu sắc", key: "color", width: 16 },
    { header: "Mức thanh lý (%)", key: "discount", width: 18 },
    { header: "Tình trạng/lỗi", key: "conditions", width: 30 },
    { header: "Ghi chú", key: "notes", width: 32 },
    { header: "Số lượng", key: "quantity", width: 12 },
  ];
  detail.mergeCells(1, 1, 1, 10);
  detail.getCell(1, 1).value = `CHI TIẾT KIỂM KÊ — ${batch.name}`;
  detail.getCell(1, 1).font = { bold: true, size: 15 };
  detail.getRow(1).height = 30;
  const header = detail.getRow(2);
  header.values = ["STT", "Hình ảnh sản phẩm", "Tên sản phẩm", "Mã vạch", "Phân loại", "Màu sắc", "Mức thanh lý (%)", "Tình trạng/lỗi", "Ghi chú", "Số lượng"];
  header.font = { bold: true };
  header.height = 28;
  header.alignment = { vertical: "middle", wrapText: true };

  const preparedImages = new Map<number, EmbeddedImage>();
  for (const [index, item] of items.entries()) {
    const rowNumber = index + 3;
    const row = detail.getRow(rowNumber);
    row.values = [
      index + 1,
      "",
      item.product_name,
      item.code,
      item.category,
      item.color,
      item.discount,
      item.conditions.join(", "),
      item.notes,
      item.quantity,
    ];
    row.height = 90;
    row.alignment = { vertical: "middle", wrapText: true };
    if (!item.image_path) continue;

    const { data, error } = await supabase.storage.from(INVENTORY_IMAGE_BUCKET).download(item.image_path);
    if (error || !data) {
      throw new Error(`Không thể tải ảnh của “${item.product_name}” để nhúng vào Excel.`);
    }
    preparedImages.set(index, await prepareImage(data));
  }

  for (const [index, image] of preparedImages) {
    const imageId = workbook.addImage({ base64: image.base64, extension: "png" });
    const cellWidth = 161;
    const cellHeight = 120;
    const rowNumber = index + 3;
    detail.addImage(imageId, {
      tl: {
        col: 1 + (cellWidth - image.width) / 2 / cellWidth,
        row: rowNumber - 1 + (cellHeight - image.height) / 2 / cellHeight,
      },
      ext: { width: image.width, height: image.height },
      editAs: "oneCell",
    });
  }

  const summary = workbook.addWorksheet("Tổng hợp");
  summary.getColumn(1).width = 34;
  summary.getColumn(2).width = 22;
  summary.mergeCells("A1:B1");
  summary.getCell("A1").value = "TỔNG HỢP KIỂM KÊ";
  summary.getCell("A1").font = { bold: true, size: 15 };
  summary.addRow(["Đợt thanh lý", batch.name]);
  summary.addRow(["Ngày kiểm kê", batch.inventory_date]);
  summary.addRow(["Tổng số dòng sản phẩm", items.length]);
  summary.addRow(["Tổng số lượng sản phẩm", items.reduce((sum, item) => sum + item.quantity, 0)]);
  summary.addRow([]);

  const addGroup = (title: string, valueFor: (item: InventoryRow) => string) => {
    const titleRow = summary.addRow([title, "Số lượng"]);
    titleRow.font = { bold: true };
    const totals = new Map<string, number>();
    for (const item of items) {
      const label = valueFor(item) || "Chưa phân loại";
      totals.set(label, (totals.get(label) ?? 0) + item.quantity);
    }
    for (const [label, quantity] of [...totals].sort(([a], [b]) => a.localeCompare(b, "vi"))) {
      summary.addRow([label, quantity]);
    }
    summary.addRow([]);
  };

  addGroup("Số lượng theo phân loại", (item) => item.category);
  addGroup("Số lượng theo màu sắc", (item) => item.color);
  addGroup("Số lượng theo mức thanh lý", (item) => `${item.discount}%`);

  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer);
  const arrayBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arrayBuffer).set(bytes);
  const file = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `Thanh-Ly-FT-${safeFilename(batch.name)}-${batch.inventory_date}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
}