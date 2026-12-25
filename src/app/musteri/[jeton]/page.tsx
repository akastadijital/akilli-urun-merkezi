// Sahip: A. Müşteri sayfası: üretici kendi ürünlerinin kılavuz ve onay durumunu görür; rapor, karne ve teslim paketine buradan ulaşır.
import Link from "next/link";
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { AYRAC, BAGLANTI, CIZGI, H1, H2, MUREKKEP, SOLUK, VURGU, YER_TUTUCU, YUZEY } from "@/app/admin/_panel/stil";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import { musteriVerisi, type MusteriKilavuzu, type MusteriUrunu } from "@/modules/musteri/veri";
import { ACILAMIYOR, gizliSayfa, izinli, kapi } from "./ortak";

export const metadata = gizliSayfa("Ürünlerim");

const tarih = (iso: string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(iso));
const dil = (d: string) => (sayfaDiliMi(d) ? dilAdi(d, "tr") : d);

export default function MusteriSayfasi({ params }: { params: Promise<{ jeton: string }> }) {
  return (
    <main className={`mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 ${MUREKKEP}`}>
      <Suspense fallback={<div className={`h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params }: { params: Promise<{ jeton: string }> }) {
  const k = await kapi(params);
  if (!izinli(k)) return k;
  const v = await musteriVerisi(k.firma);
  if (!v) return ACILAMIYOR;
  const kok = v.alanAdi ? `https://${v.alanAdi}` : (SITE_URL ?? "");
  const yayinda = v.urunler.filter((u) => u.yayinda).length;
  const hazirlanan = v.urunler.reduce((t, u) => t + u.kilavuzlar.filter((x) => x.durum === "hazırlanıyor").length, 0);
  const dugme = `inline-flex min-h-11 items-center rounded-md border bg-white px-4 text-sm font-medium dark:bg-transparent ${CIZGI}`;
  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className={`${H1} break-words`}>{v.ad}</h1>
        <p className={`mt-2 text-[15px] ${SOLUK}`}>
          {v.urunler.length} ürün, {yayinda} yayında{hazirlanan > 0 && `, ${hazirlanan} kılavuz hazırlanıyor`}
        </p>
      </header>
      <section aria-labelledby="belgeler" className={`rounded-xl px-5 py-5 ${YUZEY}`}>
        <h2 id="belgeler" className={H2}>
          Rapor ve içerik
        </h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href={`/musteri/${k.jeton}/karne`} className={dugme}>
            Yönetim karnesi
          </Link>
          <Link href={`/musteri/${k.jeton}/rapor`} className={dugme}>
            Aylık rapor
          </Link>
          <Link href={`/musteri/${k.jeton}/talepler`} className={dugme}>
            Talepler ve istek gönder
          </Link>
          <Link href={`/musteri/${k.jeton}/gecmis`} className={dugme}>
            Değişiklik geçmişi
          </Link>
          {yayinda > 0 && (
            <a href={`/musteri/${k.jeton}/paket`} className={dugme}>
              Tüm içeriği indir (zip)
            </a>
          )}
        </div>
        {yayinda > 0 && (
          <p className={`mt-3 text-sm leading-relaxed ${SOLUK}`}>
            Zip dosyası yayındaki bütün kılavuzlarınızı (HTML ve PDF), güvenlik föylerini, uyum dosyalarını ve QR kodlarını içerir; kendi sunucunuza koyabilirsiniz.
          </p>
        )}
      </section>
      <section aria-labelledby="urunler">
        <h2 id="urunler" className={H2}>
          Ürünler
        </h2>
        {v.urunler.length === 0 ? (
          <p className="mt-3 text-[15px]">Henüz ürün eklenmemiş.</p>
        ) : (
          <ul className={`mt-2 divide-y ${AYRAC}`}>
            {v.urunler.map((u) => (
              <Urun key={u.slug} u={u} kok={kok} jeton={k.jeton} />
            ))}
          </ul>
        )}
      </section>
      <p className={`text-sm leading-relaxed ${SOLUK}`}>
        Bu sayfa yalnızca bu bağlantıyla açılır. Bağlantıyı bilen herkes görebilir; şirket dışıyla paylaşmayın.
      </p>
    </div>
  );
}

function Urun({ u, kok, jeton }: { u: MusteriUrunu; kok: string; jeton: string }) {
  const eski = u.kilavuzlar.filter((x) => x.durum === "önceki revizyon");
  const guncel = u.kilavuzlar.filter((x) => x.durum !== "önceki revizyon");
  return (
    <li className="py-5" data-testid="musteri-urun">
      <h3 className="text-[17px] font-semibold break-words">
        {u.ad} <span className={`font-normal ${SOLUK}`}>{u.model}</span>
      </h3>
      {u.yayinda ? (
        <a href={`${kok}/p/${u.slug}`} className={`${BAGLANTI} ${VURGU} inline-flex min-h-11 items-center text-sm break-all`}>
          {`${kok}/p/${u.slug}`}
        </a>
      ) : (
        <p className={`mt-1 text-sm ${SOLUK}`}>Hazırlanıyor, henüz yayında değil</p>
      )}
      {u.kilavuzlar.length > 0 && (
        <Link href={`/musteri/${jeton}/uyum?urun=${u.slug}`} className={`${BAGLANTI} ${VURGU} flex min-h-11 w-fit items-center text-sm`}>
          2023/1230 uyum dosyası
        </Link>
      )}
      {guncel.length > 0 ? <Kilavuzlar liste={guncel} /> : <p className={`mt-1 text-sm ${SOLUK}`}>{u.yayinda ? "Yalnız 3D/AR sayfası; kılavuz eklenmemiş." : "Kılavuz henüz eklenmedi."}</p>}
      {eski.length > 0 && (
        <details className="mt-1">
          <summary className={`flex min-h-11 cursor-pointer items-center text-sm ${SOLUK}`}>Önceki revizyonlar ({eski.length})</summary>
          <Kilavuzlar liste={eski} />
        </details>
      )}
    </li>
  );
}

function Kilavuzlar({ liste }: { liste: MusteriKilavuzu[] }) {
  return (
    <ul className="mt-1 flex flex-col gap-1.5 text-sm">
      {liste.map((x) => (
        <li key={`${x.dil}-${x.revizyon}`} className="break-words">
          <span className="font-medium">
            {dil(x.dil)} · {x.revizyon}
          </span>{" "}
          · {x.durum}
          {x.onay && <span className={SOLUK}>{` · onaylayan: ${x.onay.kim}, ${tarih(x.onay.zaman)}`}</span>}
        </li>
      ))}
    </ul>
  );
}
