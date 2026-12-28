import "./style.css";
import { Shell } from "./ui";
export const metadata = {
  title: "知屿 · Study Hub",
  manifest: "/manifest.json",
  icons: { apple: "/icon.png", icon: "/icon.png" },
  appleWebApp: { capable: true, title: "知屿", statusBarStyle: "default" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9f6",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
