// Sahip: A. Müşteri sayfası: firmanın içeriğinde neyin ne zaman değiştiği (en yeni 200).
import { Suspense } from "react";
import { Alanlar } from "@/app/admin/degisiklikler/Alanlar";
import { AYRAC, H1, MUREKKEP, SOLUK, YER_TUTUCU } from "@/app/admin/_panel/stil";
import { musteriGecmisi } from "@/modules/musteri/veri";
import { ACILAMIYOR, Geri, gizliSayfa, izinli, kapi } from "../ortak";

export const metadata = gizliSayfa("Değişiklik geçmişi");

type Ozellik = { params: Promise<{ jeton: string }> };

export default function MusteriGecmisSayfasi(p: Ozellik) {
  return (
    <main className={`mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 ${MUREKKEP}`}>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik {...p} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params }: Ozellik) {
  const k = await kapi(params);
  if (!izinli(k)) return k;
  const liste = await musteriGecmisi(k.firma);
  if (!liste) return ACILAMIYOR;
  return (
    <>
      <Geri jeton={k.jeton} />
      <h1 className={H1}>Değişiklik geçmişi</h1>
      <p className={`mt-2 text-[15px] ${SOLUK}`}>Ürün ve kılavuzlarınızda yapılan son 200 değişiklik, en yeni önce. Kayıtlar değiştirilemez ve silinemez.</p>
      {liste.length === 0 ? (
        <p className="mt-6 text-[15px]">Henüz değişiklik kaydı yok.</p>
      ) : (
        <ol className={`mt-4 divide-y ${AYRAC}`} data-testid="musteri-gecmis">
          {liste.map((d) => (
            <li key={d.id} className="py-4 text-[15px]">
              <p className={`text-sm ${SOLUK}`}>{d.zaman}</p>
              <p className="font-medium break-words">{d.ne}</p>
              {(d.kayit || d.urun) && <p className={`mb-1 text-sm break-words ${SOLUK}`}>{[d.urun, d.kayit].filter(Boolean).join(" · ")}</p>}
              <div className="text-sm">
                <Alanlar liste={d.alanlar} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
