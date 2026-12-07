import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Akıllı Ürün Merkezi",
  description: "Çok dilli dijital kılavuz ve servis asistanı",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Sayfa dili içerikte (lang) telefonun diline göre ayarlanır.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
