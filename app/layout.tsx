import "./globals.css";

import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "ChartStudy-hub",
  description: "音ゲー譜面研究・進捗管理ハブ",
  manifest: "/ChartStudy-Hub/manifest.json",
  icons: {
    icon: "/ChartStudy-Hub/icon192.png",
    apple: "/ChartStudy-Hub/icon192.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" translate="no" className="dark">
      <body className="h-dvh overflow-hidden bg-slate-950 text-slate-100 antialiased selection:bg-cyan-500/30">
        <div className="mx-auto flex h-full max-w-2xl flex-col px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[env(safe-area-inset-bottom)] sm:px-5">
          <main className="flex-1 min-h-0 overflow-hidden">{children}</main>
          <footer className="shrink-0 py-2 text-center text-[11px] text-slate-500">
            © 2026 Hank Ace
          </footer>
        </div>
      </body>
    </html>
  );
}
