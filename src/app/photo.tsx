import { useEffect, useState } from "react";
import { localBlob } from "@/lib/storage/files";

export default function Photo({
  id,
  inline = false,
}: {
  id?: string;
  inline?: boolean;
}) {
  const [src, set] = useState("");
  useEffect(() => {
    set("");
    if (!id) return;
    let active = true,
      url = "";
    localBlob(id)
      .then((blob) => {
        if (active) set((url = URL.createObjectURL(blob)));
      })
      .catch(() => {
        if (active) set("missing");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  if (!id || !src) return null;
  if (src === "missing") return <small>本机无此截图，可重新添加</small>;
  const image = <img alt="本机截图" className="local-shot" src={src} />;
  return inline ? (
    image
  ) : (
    <details>
      <summary className="py-3">查看本地截图</summary>
      {image}
    </details>
  );
}
