import "./style.css";
import "./podcasts/podcast.css";
import { Shell } from "./ui";
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const metadata = {
  title: "知屿 · Ying Studio",
  manifest: base + "/manifest.json",
  icons: { apple: base + "/icon.png", icon: base + "/icon.png" },
  appleWebApp: { capable: true, title: "知屿", statusBarStyle: "default" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F4F3EF",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{document.documentElement.dataset.theme=localStorage.getItem("study-hub:theme")==="dark"?"dark":"light"}catch{}',
          }}
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
