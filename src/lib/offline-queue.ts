export interface PendingInventoryInput {
  batchId: string;
  productName: string;
  category: string;
  color: string;
  discount: number;
  conditions: string[];
  notes: string;
  quantity: number;
  code: string;
}

export interface PendingInventoryItem {
  id: string;
  ownerId: string;
  batchId: string;
  input: PendingInventoryInput;
  photo: Blob | null;
  savedItemId: string | null;
  addedAt: number;
}

const DATABASE_NAME = "thanh-ly-ft-offline-v1";
const STORE_NAME = "pending-inventory";

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Thiết bị này không hỗ trợ lưu tạm ngoại tuyến."));
  }

  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Không thể mở vùng lưu tạm."));
  });

  return databasePromise;
}

export async function listPendingInventory(ownerId: string, batchId: string) {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readonly");
  const request = transaction.objectStore(STORE_NAME).getAll() as IDBRequest<PendingInventoryItem[]>;
  const rows = await new Promise<PendingInventoryItem[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Không thể đọc dữ liệu chờ."));
  });
  return rows
    .filter((row) => row.ownerId === ownerId && row.batchId === batchId)
    .sort((a, b) => a.addedAt - b.addedAt);
}

export async function savePendingInventory(item: PendingInventoryItem) {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  transaction.objectStore(STORE_NAME).put(item);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Không thể lưu dữ liệu chờ."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Không thể lưu dữ liệu chờ."));
  });
}

export async function removePendingInventory(id: string) {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  transaction.objectStore(STORE_NAME).delete(id);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Không thể xóa mục đã đồng bộ."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Không thể xóa mục đã đồng bộ."));
  });
}