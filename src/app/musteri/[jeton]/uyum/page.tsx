// Sahip: A. Müşteri sayfası: tek ürünün 2023/1230 uyum dosyası (paneldekiyle aynı belge).
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { MUREKKEP, YER_TUTUCU } from "@/app/admin/_panel/stil";
import { Yazdir } from "@/app/admin/rapor/Yazdir";
import { UyumBelgesi } from "@/app/admin/uyum/dosya/Belge";
import { musteriUyumu } from "@/modules/musteri/veri";
import { firmaKoku } from "@/modules/panel/firma-koku";
import { ACILAMIYOR, Geri, gizliSayfa, izinli, kapi, Mesaj, type Arama } from "../ortak";

export const metadata = gizliSayfa("Uyum dosyası");

type Ozellik = { params: Promise<{ jeton: string }>; searchParams: Arama };

export default function MusteriUyumSayfasi(p: Ozellik) {
  return (
    <main className={`mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0 ${MUREKKEP}`}>
      <style>{`@page { size: A4; margin: 14mm; } @media print { body { background: #fff !important; color: #111 !important; } }`}</style>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik {...p} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params, searchParams }: Ozellik) {
  const k = await kapi(params);
  if (!izinli(k)) return k;
  const { urun } = await searchParams;
  let g;
  try {
    g = typeof urun === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(urun) ? await musteriUyumu(k.firma, urun) : null;
  } catch {
    return ACILAMIYOR;
  }
  return (
    <>
      <Geri jeton={k.jeton}>{g && <Yazdir />}</Geri>
      {g ? <UyumBelgesi g={g} kok={await firmaKoku(k.firma, SITE_URL)} /> : <Mesaj baslik="Ürün bulunamadı" metin="Ürünlerim sayfasından bir ürünün uyum dosyasını açın." />}
    </>
  );
}
