// Sahip: B. Sitenin imza öğesi: makine gövdesindeki tip etiketi (fırçalanmış alüminyum, perçinli).
// QR gerçektir: okutulunca örnek ürün sayfası (ORNEK_YOL) açılır. Adres SITE_URL ya da istek adresinden gelir.
import { headers } from "next/headers";
import Link from "next/link";
import { qrYol } from "@/modules/qr";
import { ORNEK_YOL } from "@/lib/ornek-demo";
import { SITE_URL } from "./site";

const ALANLAR: [string, string][] = [
  ["Makine", "Paketleme Makinesi"],
  ["Tip", "PK-200"],
  ["Seri no", "2026-0001"],
  ["Yapım yılı", "2026"],
  ["Kılavuz", "Örnek, tr en de"],
];

async function siteAdresi(): Promise<string> {
  if (SITE_URL) return SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function Percin({ konum }: { konum: string }) {
  return (
    <span
      aria-hidden
      className={`absolute size-3.5 rounded-full bg-[radial-gradient(circle_at_35%_30%,#f4f6f7,#9aa2a8_60%,#7b838a)] shadow-[0_1px_1px_rgba(0,0,0,.35)] ${konum}`}
    />
  );
}

function Plaka({ qr }: { qr: { d: string; boyut: number; adres: string } | null }) {
  return (
    <figure className="relative mx-auto w-full max-w-[30rem] rounded-[10px] border border-[#aab1b7] bg-[repeating-linear-gradient(90deg,#d8dcdf_0_2px,#cdd2d6_2px_3px)] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,.8),inset_0_-2px_0_rgba(0,0,0,.08),0_18px_40px_-18px_rgba(30,35,40,.45)] sm:p-8 max-sm:p-5">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[10px] bg-[linear-gradient(115deg,rgba(255,255,255,.55)_0%,rgba(255,255,255,0)_38%,rgba(255,255,255,.25)_62%,rgba(255,255,255,0)_80%)]"
      />
      <Percin konum="top-2.5 left-2.5" />
      <Percin konum="top-2.5 right-2.5" />
      <Percin konum="bottom-2.5 left-2.5" />
      <Percin konum="bottom-2.5 right-2.5" />

      <div className="relative rounded-[4px] border-2 border-[var(--grafit)]/70 p-3 sm:p-5">
        <div className="flex items-baseline justify-between gap-3 border-b-2 border-[var(--grafit)]/70 pb-2 font-[family-name:var(--font-plaka)]">
          <span className="text-lg font-semibold tracking-wide">Örnek Makine A.Ş.</span>
          <span className="text-2xl leading-none font-bold" aria-label="CE işareti">
            CE
          </span>
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-3 sm:gap-4">
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-2.5 gap-y-1 font-[family-name:var(--font-plaka)] text-sm whitespace-nowrap [text-shadow:0_1px_0_rgba(255,255,255,.55)] sm:text-base">
            {ALANLAR.map(([ad, deger]) => (
              <div key={ad} className="contents">
                <dt className="text-[var(--grafit-2)]">{ad}</dt>
                <dd className="font-semibold">{deger}</dd>
              </div>
            ))}
          </dl>
          <div className="flex w-24 flex-col items-center gap-1.5 sm:w-32">
            <div className="relative w-full overflow-hidden rounded-[3px] bg-[#f7f8f9] p-1 shadow-[inset_0_0_0_1px_rgba(0,0,0,.25)]">
              {qr ? (
                <Link href={ORNEK_YOL} aria-label={`Örnek ürün demosu QR kodu: ${qr.adres}`}>
                  <svg viewBox={`0 0 ${qr.boyut} ${qr.boyut}`} className="block w-full" shapeRendering="crispEdges">
                    <path d={qr.d} fill="var(--grafit)" />
                  </svg>
                </Link>
              ) : (
                <div className="aspect-square w-full" />
              )}
              <span
                aria-hidden
                className="tarama pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-[linear-gradient(180deg,rgba(14,76,146,0)_0%,rgba(14,76,146,.35)_85%,rgba(14,76,146,.8)_100%)] opacity-0"
              />
            </div>
            <span className="text-center font-[family-name:var(--font-plaka)] text-xs leading-tight text-[var(--grafit-2)]">
              Okutun, kılavuz açılsın
            </span>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes tarama { 0% { transform: translateY(-100%); opacity: 0 } 15% { opacity: 1 } 85% { opacity: 1 } 100% { transform: translateY(400%); opacity: 0 } }
        @media (prefers-reduced-motion: no-preference) { .tarama { animation: tarama 1.6s ease-in-out .6s 1 both } }
      `}</style>
    </figure>
  );
}

export async function TipEtiketi() {
  const adres = `${await siteAdresi()}${ORNEK_YOL}`;
  return <Plaka qr={{ ...qrYol(adres), adres }} />;
}

export function TipEtiketiYer() {
  return <Plaka qr={null} />;
}
