import { useEffect, useState } from "react";
import { media } from "@/lib/storage/files";
export default function Photo({ id }: { id: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    let active = true;
    media(id)
      .then((url) => {
        if (active) set(url);
      })
      .catch(() => {
        if (active) set("missing");
      });
    return () => {
      active = false;
    };
  }, [id]);
  return src === "missing" ? (
    <small>本机无此截图</small>
  ) : src ? (
    <details>
      <summary className="py-3">查看本地截图</summary>
      <img alt="采矿截图" src={src} />
    </details>
  ) : null;
}
