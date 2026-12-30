// Doğal taş showroom'u ve tanıtım sayfası: kendi yazı tipi ve renkleri vardır, uygulamanın geri kalanını etkilemez.
// Marcellus taşa oyulmuş Roma harfinden, Reem Kufi taş kitabe yazısı kûfîden gelir; ikisi de yalnızca başlıkta.
import { Hanken_Grotesk, IBM_Plex_Sans_Arabic, Marcellus, Reem_Kufi } from "next/font/google";

const govde = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--tas-govde", display: "swap" });
const baslik = Marcellus({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--tas-baslik", display: "swap" });
// Arapça dosyalar yalnızca sayfada Arapça harf varsa iner. Listede önce gelir ve kendi yedeği yoktur:
// Latin yazı tipinin yedeği (Arial) Arapça harf de içerdiği için arkada kalırsa hiç kullanılmaz.
const arGovde = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "600"], variable: "--tas-ar-govde", display: "swap", preload: false, adjustFontFallback: false });
const arBaslik = Reem_Kufi({ subsets: ["arabic"], variable: "--tas-ar-baslik", display: "swap", preload: false, adjustFontFallback: false });

export default function TasDuzeni({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${govde.variable} ${baslik.variable} ${arGovde.variable} ${arBaslik.variable} tas flex min-h-full flex-1 flex-col bg-(--zemin) text-(--murekkep)`}
    >
      <style>{TEMA}</style>
      {children}
    </div>
  );
}

const TEMA = `
.tas {
  color-scheme: light;
  --zemin: #e9ecea; --yuz: #f8f9f8; --cizgi: #c9cfcc; --murekkep: #17201f; --soluk: #4d5957;
  --islak: #1b2524; --islak-2: #2b3836; --islak-soluk: #b4c0bd; --boya: #a8341c;
  font-family: var(--tas-ar-govde), var(--tas-govde), system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
}
.tas .baslik { font-family: var(--tas-ar-baslik), var(--tas-baslik), serif; text-wrap: balance; }
.tas :focus-visible { outline: 2px solid var(--boya); outline-offset: 2px; }
.tas .koyu :focus-visible { outline-color: #fff; }
@media print {
  @page { size: A4; margin: 14mm; }
  html, body, .tas { background: #fff !important; }
  .yazdirma { display: none !important; }
}
`;
