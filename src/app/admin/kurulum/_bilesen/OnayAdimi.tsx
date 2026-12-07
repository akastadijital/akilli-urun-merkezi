"use client";
// Sahip: B. Sihirbaz adım 7 (ürün başına): üretici onayı. Ad + unvan; CANLI dışında metin "TEST — üretici onayı
// değildir" önekiyle başlar ve değiştirilemez (sunucu metni kendisi kurar; buradaki yalnızca önizleme).
// "Yayınla" → kilavuz_yayinla; ad ve unvan yalnızca approvals'a yazılır, taslağa kaydedilmez.
import { useState } from "react";
import { onaylayanMetni } from "@/modules/kurulum/onay";
import { MUREKKEP, SOLUK, YUZEY } from "../../_panel/stil";
import { yayinla } from "../eylemler";
import { ANA_DUGME, Alan, Dugmeler, GIRDI, GenelHata, alanAria, useFormGonder } from "./alanlar";

export function OnayAdimi({
  firma,
  urun,
  guncelleme,
  ortam,
  kunye,
  geri,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  ortam: "TEST" | "CANLI" | "GELİŞTİRME";
  kunye: string;
  geri: string;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(yayinla);
  const [ad, setAd] = useState("");
  const [unvan, setUnvan] = useState("");
  const h = durum.hatalar;
  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 flex max-w-xl flex-col gap-6">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <p className={`text-[15px] ${SOLUK}`}>
        Yayınlanacak kılavuz: {kunye}. Yayınlanınca ürün sayfası <span className={`break-all ${MUREKKEP}`}>/p/{urun}</span>{" "}
        bu kılavuzla açılır.
      </p>
      <GenelHata durum={durum} />
      <Alan ad="ad" etiket="Onaylayanın adı soyadı" hata={h.ad}>
        <input {...alanAria("ad", h.ad)} value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="off" className={GIRDI} />
      </Alan>
      <Alan ad="unvan" etiket="Unvanı" hata={h.unvan}>
        <input
          {...alanAria("unvan", h.unvan)}
          value={unvan}
          onChange={(e) => setUnvan(e.target.value)}
          autoComplete="off"
          className={GIRDI}
        />
      </Alan>
      <div className={`rounded-lg px-4 py-3 ${YUZEY}`}>
        <p className={`text-xs ${SOLUK}`}>Onay kaydına yazılacak metin</p>
        <output aria-label="Onay metni" className={`mt-1 block text-[15px] break-words ${MUREKKEP}`}>
          {onaylayanMetni(ortam, ad.trim() || "Ad Soyad", unvan.trim() || "Unvan")}
        </output>
        {ortam !== "CANLI" && (
          <p className={`mt-2 text-xs ${SOLUK}`}>Test ortamı: önek değiştirilemez; bu kayıt üretici onayı sayılmaz.</p>
        )}
      </div>
      <p className={`text-sm ${SOLUK}`}>Yayından sonra bu revizyon değiştirilemez; yeni revizyon ayrı kılavuz olarak eklenir.</p>
      <Dugmeler geri={geri} bekliyor={bekliyor} etiket="Yayınla" bekleyenEtiket="Yayınlanıyor…" />
    </form>
  );
}

/** Kılavuz çekirdekte yayında ama taslak tamamlanmamış (önceki yayın denemesi yarıda): yalnızca taslağı tamamlar. */
export function YayinTamamla({ firma, urun, guncelleme }: { firma: string; urun: string; guncelleme: string }) {
  const { durum, bekliyor, onSubmit } = useFormGonder(yayinla);
  return (
    <form onSubmit={onSubmit} className={`mt-8 flex max-w-xl flex-col gap-4 rounded-xl px-6 py-5 ${YUZEY}`}>
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <p className={`text-[15px] ${MUREKKEP}`}>Kılavuz yayında; kurulumu tamamlayın.</p>
      <GenelHata durum={durum} />
      <div>
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : "Kurulumu tamamla"}
        </button>
      </div>
    </form>
  );
}
