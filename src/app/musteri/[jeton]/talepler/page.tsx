// Sahip: A. Müşteri sayfası: gelen talepler (servis, yedek parça, basılı kopya) ve bize istek gönderme (yeni revizyon, düzeltme).
import Link from "next/link";
import { Suspense } from "react";
import { AYRAC, BAGLANTI, H1, H2, MUREKKEP, SOLUK, YER_TUTUCU, YUZEY } from "@/app/admin/_panel/stil";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import { TALEP_ADI, talepler } from "@/modules/talep/deposu";
import { ACILAMIYOR, Geri, gizliSayfa, izinli, kapi } from "../ortak";
import { IstekFormu } from "./IstekFormu";

export const metadata = gizliSayfa("Talepler");

type Ozellik = { params: Promise<{ jeton: string }>; searchParams: Promise<{ sayfa?: string | string[] }> };
const ULKELER = new Intl.DisplayNames(["tr"], { type: "region" });

export default function MusteriTaleplerSayfasi(p: Ozellik) {
  return (
    <main className={`mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 ${MUREKKEP}`}>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik {...p} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params, searchParams }: Ozellik) {
  const k = await kapi(params);
  if (!izinli(k)) return k;
  const sonuc = await talepler({ firma: k.firma }, Number((await searchParams).sayfa));
  if (!sonuc) return ACILAMIYOR;
  const { satirlar: liste, sayfa, sayfaSayisi } = sonuc;
  const yol = `/musteri/${k.jeton}/talepler`;
  return (
    <>
      <Geri jeton={k.jeton} />
      <h1 className={H1}>Talepler</h1>
      <section aria-labelledby="istek" className={`mt-6 rounded-xl px-5 py-5 ${YUZEY}`}>
        <h2 id="istek" className={H2}>
          Bize istek gönderin
        </h2>
        <p className={`mt-1 mb-4 text-sm leading-relaxed ${SOLUK}`}>
          Yeni kılavuz revizyonu, düzeltme, yeni ürün ya da yeni dil. Değişiklik hazırlanınca onayınıza gönderilir; siz onaylamadan yayınlanmaz.
        </p>
        <IstekFormu jeton={k.jeton} />
      </section>
      <section aria-labelledby="liste" className="mt-8">
        <h2 id="liste" className={H2}>
          Gelen talepler
        </h2>
        <p className={`mt-1 text-sm leading-relaxed ${SOLUK}`}>
          Ürün sayfanızda servis, yedek parça ya da basılı kopya düğmesine dokunanlar. Aynı numara size gelen WhatsApp ya da e-posta mesajında yazar. Mesajı
          göndermekten vazgeçen kullanıcının kaydı da görünür.
        </p>
        {liste.length === 0 ? (
          <p className="mt-3 text-[15px]">Henüz talep yok.</p>
        ) : (
          <ul className={`mt-2 divide-y ${AYRAC}`}>
            {liste.map((t) => (
              <li key={t.no} data-testid="musteri-talep" className="py-4 text-[15px]">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-mono font-semibold select-all">{t.no}</span>
                  <span className="font-medium">{TALEP_ADI[t.tur]}</span>
                  <span className={`text-sm ${SOLUK}`}>{t.kapandi ? "kapandı" : "açık"}</span>
                </p>
                {(t.not ?? t.konu) && <p className="mt-1 break-words whitespace-pre-line">{t.not ?? t.konu}</p>}
                <p className={`mt-1 text-sm break-words ${SOLUK}`}>
                  {[
                    new Date(t.zaman).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }),
                    t.urun,
                    t.ulke ? ULKELER.of(t.ulke) : null,
                    t.dil && sayfaDiliMi(t.dil) ? dilAdi(t.dil, "tr") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
        {sayfaSayisi > 1 && (
          <nav aria-label="Talep sayfaları" className="mt-4 flex items-center gap-5 text-sm">
            {sayfa > 1 && <Link href={`${yol}?sayfa=${sayfa - 1}`} className={`${BAGLANTI} inline-flex min-h-11 items-center`}>Önceki</Link>}
            <span className={SOLUK}>
              Sayfa {sayfa} / {sayfaSayisi}
            </span>
            {sayfa < sayfaSayisi && <Link href={`${yol}?sayfa=${sayfa + 1}`} className={`${BAGLANTI} inline-flex min-h-11 items-center`}>Sonraki</Link>}
          </nav>
        )}
      </section>
    </>
  );
}
