// Sahip: B. Tanıtım sitesi düzeni. Renk ve yazı tipleri yalnızca sitenin içinde geçerli (ürün sayfalarını etkilemez).
import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import { ORNEK_YOL } from "@/lib/ornek-demo";
import { MARKA, SITE_URL } from "./site";

const barlow = Barlow({
  subsets: ["latin", "latin-ext"],
  // 700 kullanılmıyor (kalın başlıklar dar yazı tipinde); her kalınlık 2 dosya ön yükler (latin + latin-ext).
  weight: ["400", "500", "600"],
  variable: "--font-govde",
  display: "swap",
});
const barlowDar = Barlow_Condensed({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
  variable: "--font-plaka",
  display: "swap",
});

const ACIKLAMA =
  "Makinenize tek kalıcı QR: kullanıcının dilinde, onayladığınız son kılavuz ve yalnızca kılavuzdan, sayfa numarasıyla cevap veren servis asistanı.";

export const metadata: Metadata = {
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  title: { default: `${MARKA}: makineniz için QR kılavuz ve servis asistanı`, template: `%s · ${MARKA}` },
  description: ACIKLAMA,
  openGraph: { type: "website", locale: "tr_TR", siteName: MARKA, description: ACIKLAMA },
  alternates: { canonical: "/" },
};

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div
      className={`${barlow.variable} ${barlowDar.variable} flex min-h-full flex-1 flex-col bg-[var(--zemin)] font-[family-name:var(--font-govde)] text-[var(--grafit)] [--celik:#d5d9dc] [--grafit:#1e2328] [--grafit-2:#4a525a] [--makine:#0e4c92] [--makine-koyu:#0a3a70] [--risk:#c1272d] [--zemin:#f3f5f6] [--cizgi:#d9dee2]`}
    >
      <a
        href="#icerik"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        İçeriğe geç
      </a>
      <header className="border-b border-[var(--cizgi)] bg-[var(--zemin)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="font-[family-name:var(--font-plaka)] text-xl font-semibold tracking-tight">
            {MARKA}
          </Link>
          <nav aria-label="Site" className="flex items-center gap-6 text-[15px]">
            <a href="#nasil" className="hidden text-[var(--grafit-2)] hover:text-[var(--grafit)] md:inline">
              Nasıl çalışır
            </a>
            <a href="#yonetmelik" className="hidden text-[var(--grafit-2)] hover:text-[var(--grafit)] md:inline">
              Yönetmelik
            </a>
            <a href="#paketler" className="hidden text-[var(--grafit-2)] hover:text-[var(--grafit)] md:inline">
              Paketler
            </a>
            <Link
              href={ORNEK_YOL}
              className="rounded-md bg-[var(--makine)] px-4 py-2.5 font-medium text-white hover:bg-[var(--makine-koyu)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--makine)]"
            >
              Örneği aç
            </Link>
          </nav>
        </div>
      </header>
      <div id="icerik" className="flex-1">
        {children}
      </div>
      <footer className="border-t border-[var(--cizgi)] text-sm text-[var(--grafit-2)]">
        <div className="mx-auto grid max-w-6xl gap-4 px-5 py-8 md:grid-cols-[1fr_auto]">
          <p className="max-w-prose">
            {MARKA}. Makine kullanıcısından ad, telefon veya e-posta almıyoruz; sayfa rastgele bir oturum numarası, ürün,
            dil, ülke kodu ve yapılan işlemi kaydeder. Servise yazışma kullanıcının kendi WhatsApp&apos;ından ya da e-postasından yapılır.
          </p>
          <p>
            <Link href={ORNEK_YOL} className="underline underline-offset-2 hover:text-[var(--grafit)]">
              Örnek ürün demosu
            </Link>
            {" · "}
            <Link href="/gizlilik" className="underline underline-offset-2 hover:text-[var(--grafit)]">
              Gizlilik
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
