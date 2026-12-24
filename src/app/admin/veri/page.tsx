// Tek tıkla yedek: bütün veriyi indir, başka ortama/ortağa yükle.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { servisVar } from "@/modules/kurulum/cekirdek";
import { ANA_DUGME } from "../kurulum/_bilesen/alanlar";
import { Yok } from "../_panel/Parcalar";
import { ACIKLAMA, BAGLANTI, CIZGI, H1, H2, SAYFA, SOLUK, YER_TUTUCU } from "../_panel/stil";
import { YuklemeFormu } from "./YuklemeFormu";

export const maxDuration = 300;
export const metadata: Metadata = { title: "Panel · Veri", robots: { index: false, follow: false } };

export default function VeriSayfasi() {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Veri</h1>
        <p className={ACIKLAMA}>
          Bütün firmaları, ürünleri, onaylı kılavuzları ve dosyaları tek dosyaya al; ortağına gönder ya da başka ortama
          yükle.
        </p>
      </header>
      <Suspense fallback={<div className={`mt-10 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  if (!servisVar()) {
    return (
      <div className="mt-6">
        <Yok neden="Sunucu anahtarı yok; yedek alınamaz ve yüklenemez." />
      </div>
    );
  }
  const { ortam } = ortamBilgisi();
  return (
    <div className="mt-10 grid gap-12 lg:grid-cols-2">
      <section aria-labelledby="indir-b">
        <h2 id="indir-b" className={H2}>
          Hepsini indir
        </h2>
        <p className={`mt-2 text-[15px] leading-relaxed ${SOLUK}`}>
          Firmalar, ürünler, parçalar, 3D kayıtları, kılavuzlar (onaylarıyla), hata kodları, kurulum taslakları ve
          PDF/görsel dosyaları. Ölçüm verisi (açılış, sohbet kayıtları), onay bağlantıları ve satış demoları dahil
          değil.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* Dosya indirmesi: sayfa geçişi yapmaz, düz bağlantı. */}
          <a href="/admin/veri/indir" download className={`${ANA_DUGME} inline-flex items-center`}>
            Tüm veriyi indir
          </a>
          <a href="/admin/veri/indir?dosya=0" download className={`${BAGLANTI} text-sm`}>
            Yalnızca veri (dosyasız, küçük)
          </a>
        </div>
        <p className={`mt-3 text-sm ${SOLUK}`}>
          Dosya müşteri kılavuzlarını içerir: yalnızca ortağınla güvenli kanaldan paylaş. Masaüstü uygulaması açıkken her gün
          kendiliğinden yedek alır; dosyalar Uygulama menüsü, Yedek klasörünü aç.
        </p>
      </section>
      <section aria-labelledby="yukle-b" className={`lg:border-l lg:pl-12 ${CIZGI}`}>
        <h2 id="yukle-b" className={H2}>
          Yedek yükle
        </h2>
        <p className={`mt-2 text-[15px] leading-relaxed ${SOLUK}`}>
          Yüklenen ortam: <strong>{ortam}</strong>. Yükleme birleştirir: var olana dokunmaz (hedefte aynı revizyon varsa
          atlanır), eksik olanı ekler. CANLI ortama TEST onaylı kılavuz yayın olarak girmez, taslak kalır. Yayınlı
          kılavuz yedekteki üretici onayıyla girer; onay notuna “yedekten geri yüklendi” yazılır.
        </p>
        <YuklemeFormu />
      </section>
    </div>
  );
}
