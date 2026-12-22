"use client";
// Sahip: B. Sihirbaz adım 8 (ürün başına): QR etiketi. QR görseli rotadan (/admin/kurulum/<firma>/qr/<urun>,
// PNG) gelir: önizleme ve "PNG indir" aynı dosya. "A4 yazdır": yalnızca etiket basılır (panel ve düğmeler gizli).
// CANLI dışında etikette "TEST — basmayın"; site adresi (SITE_URL) yoksa QR yalnızca kalıcı yolu taşır.
import Link from "next/link";
import { BASLIK_YAZISI, MUREKKEP, SOLUK } from "../../_panel/stil";
import { Uyari } from "../../_panel/Parcalar";
import { ANA_DUGME, IKINCIL_DUGME } from "./alanlar";
import { A4Stili, YazdirDugmesi } from "./YazdirDugmesi";

export function QrAdimi({
  firma,
  urun,
  test,
  kok,
  geri,
}: {
  firma: string;
  urun: { slug: string; ad: string; model: string };
  test: boolean;
  /** QR'ın taşıdığı kök adres: müşterinin doğrulanmış alan adı ya da site; yoksa null */
  kok: string | null;
  geri: string;
}) {
  const png = `/admin/kurulum/${firma}/qr/${urun.slug}`;
  const siteVar = kok !== null;
  return (
    <div className="mt-8 flex max-w-xl flex-col gap-6 print:mt-0">
      <A4Stili />
      {!siteVar && (
        <div className="print:hidden">
          <Uyari baslik="Site adresi tanımlı değil">
            SITE_URL yok: QR yalnızca /p/{urun.slug} yolunu taşır, telefonla okutulunca sayfa açılmaz. Bu etiketi basmayın.
          </Uyari>
        </div>
      )}
      <figure
        aria-label="QR etiketi"
        className="w-full max-w-[20rem] rounded-lg border-2 border-[#1a2430] bg-white p-4 text-[#1a2430] print:w-[70mm] print:max-w-none print:break-inside-avoid"
      >
        {test && (
          <p className="mb-2 rounded bg-[#b3261e] px-2 py-1 text-center text-sm font-semibold tracking-wide text-white">
            TEST — basmayın
          </p>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={png} alt={`/p/${urun.slug} QR kodu`} className="aspect-square w-full [image-rendering:pixelated]" />
        <figcaption className="mt-2 min-w-0">
          <p className={`${BASLIK_YAZISI} text-lg leading-tight font-semibold break-words`}>{urun.ad}</p>
          <p className="text-sm break-words">Model: {urun.model}</p>
          <p className="mt-1 text-xs break-all text-[#3d4a57]">
            {kok ? new URL(kok).host : ""}/p/{urun.slug}
          </p>
          {!siteVar && <p className="mt-1 text-xs font-semibold text-[#b3261e]">Site adresi yok: QR geçici</p>}
        </figcaption>
      </figure>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <a href={png} download={`${urun.slug}-qr.png`} className={`${ANA_DUGME} inline-flex items-center`}>
          PNG indir
        </a>
        <YazdirDugmesi etiket="A4 yazdır" />
        <Link href={geri} className={IKINCIL_DUGME}>
          Geri
        </Link>
      </div>
      <p className={`text-sm print:hidden ${SOLUK}`}>
        Etiket ürün sayfasının kalıcı adresini taşır; adres hiç değişmez. <span className={MUREKKEP}>Ürün yayında.</span>
      </p>
    </div>
  );
}
