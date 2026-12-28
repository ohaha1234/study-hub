let connection: Promise<IDBDatabase> | undefined;
async function database() {
  const db = await (connection ??= new Promise<IDBDatabase>(
    (resolve, reject) => {
      const r = indexedDB.open("study-hub-media", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files");
      r.onerror = () => {
        connection = undefined;
        reject(r.error);
      };
      r.onsuccess = () => resolve(r.result);
    },
  ));
  return db;
}
async function access(id: string, file?: Blob) {
  const db = await database();
  return new Promise<Blob>((resolve, reject) => {
    const tx = db.transaction(
        "files",
        file === undefined ? "readonly" : "readwrite",
      ),
      store = tx.objectStore("files");
    const r = file ? store.put(file, id) : store.get(id);
    tx.oncomplete = () =>
      r.result
        ? resolve(file || r.result)
        : reject(Error("未找到本地文件，请重新导入"));
    tx.onabort = () => reject(tx.error);
  });
}
export const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
export async function bytes(id: string) {
  if (id === "signals") {
    const res = await fetch(base + "/sample/signals.epub");
    if (!res.ok) throw Error("示例暂不可用");
    return res.arrayBuffer();
  }
  return (await access(id)).arrayBuffer();
}
export async function fingerprint(buffer: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
const urls = new Map<string, string>();
export async function media(id: string) {
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(await access(id)));
  return urls.get(id)!;
}
export const put = (id: string, file: Blob) => access(id, file);
export const removeFile = async (id: string) => {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").delete(id);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
};
export const localBlob = (id: string) => access(id);
