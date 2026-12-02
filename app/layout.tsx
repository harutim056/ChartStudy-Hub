import "./globals.css";

import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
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
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-cyan-500/30">
        <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-3 pt-4 sm:px-5">
          <main className="flex-1">{children}</main>
          <footer className="py-6 text-center text-xs text-slate-500">
            © 2026 Hank Ace
          </footer>
        </div>
      </body>
    </html>
  );
}
