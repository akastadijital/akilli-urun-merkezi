// Mechadux ürün sayfası görünümü (/p, /c, /demo): tanıtım sitesindeki telefon ekranıyla aynı yazı tipi ve renkler.
// Renk değişkenleri globals.css'te. Bu sayfalar her zaman açık temadadır (`mx` sınıfı `dark:` kurallarını kapatır).
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Arabic } from "next/font/google";

// latin-ext Türkçe için zorunlu.
const sans = IBM_Plex_Sans({ subsets: ["latin", "latin-ext"], weight: "variable", variable: "--font-plex-sans", display: "swap" });
// Yalnızca küçük etiket, kod ve sayfa numarası: ön yükleme yok, QR açılışını yavaşlatmaz.
const mono = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap", preload: false });
// Dosya yalnızca sayfada Arapça harf varsa iner.
const arapca = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "600"], variable: "--font-plex-arabic", display: "swap", preload: false });

export const TEMA = `mx ${sans.variable} ${mono.variable} ${arapca.variable} bg-canvas text-fg flex-1`;
/** Sayfanın telefon genişliğindeki yüzeyi. */
export const YUZEY = "mx-auto flex min-h-full w-full max-w-xl flex-col bg-surface sm:border-x sm:border-line";
