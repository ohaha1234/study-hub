"use client";
import { Suspense } from "react";
import Link from "next/link";
import Podcasts from "./view";
import Culture from "./culture";
import { useQuery } from "../ui";
import "./culture.css";
function Sections() {
  const selected = useQuery("tab");
  const tab = ["culture", "mine"].includes(selected) ? selected : "podcast";
  return (
    <div className="english">
      <div className="segments">
        {[
          ["podcast", "播客精听"],
          ["culture", "剧集与文化"],
          ["mine", "随手采矿 & 导入"],
        ].map(([id, label]) => (
          <Link
            key={id}
            href={"/podcasts/" + (id === "podcast" ? "" : "?tab=" + id)}
            aria-current={tab === id ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </div>
      {tab === "podcast" ? <Podcasts /> : <Culture mining={tab === "mine"} />}
    </div>
  );
}
export default function Page() {
  return (
    <Suspense>
      <Sections />
    </Suspense>
  );
}
