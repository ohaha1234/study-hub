export type Holding = {
  id: string;
  asset: string;
  quantity: number;
  currency: string;
  unitCost: number;
  note: string;
  gold: boolean;
};
export function portfolio(change?: Holding | string | null) {
  return new Promise<Holding[]>((resolve, reject) => {
    const request = indexedDB.open("study-hub-private", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("holdings", { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction(
          "holdings",
          change === undefined ? "readonly" : "readwrite",
        );
        const store = tx.objectStore("holdings");
        tx.onabort = () => reject(tx.error);
        if (change === null) store.clear();
        else if (typeof change === "string") store.delete(change);
        else if (change) store.put(change);
        const rows = store.getAll();
        tx.oncomplete = () => resolve(rows.result);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
