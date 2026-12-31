"use client";
// Sahip: B. Sihirbaz adım 7 (ürün başına): üretici onayı. Ad + unvan; CANLI dışında metin "TEST — üretici onayı
// değildir" önekiyle başlar ve değiştirilemez (sunucu metni kendisi kurar; buradaki yalnızca önizleme).
// "Yayınla" → kilavuz_yayinla; ad ve unvan yalnızca approvals'a yazılır, taslağa kaydedilmez.
import Link from "next/link";
import { useState } from "react";
import type { IstekOzeti } from "@/modules/onay/deposu";
import { panelEngeli } from "@/modules/onay/engel";
import { onaylayanMetni } from "@/modules/kurulum/onay";
import { BAGLANTI, MUREKKEP, SOLUK, YUZEY } from "../../_panel/stil";
import { onayBaglantisiOlustur, yayinla } from "../eylemler";
import { KanitAlanlari, PanelKapali } from "./KanitAlanlari";
import { ANA_DUGME, Alan, Dugmeler, GIRDI, GenelHata, alanAria, useFormGonder } from "./alanlar";

export function OnayAdimi({
  firma,
  urun,
  guncelleme,
  ortam,
  kunye,
  geri,
  istek,
  siteVar,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  ortam: "TEST" | "CANLI" | "GELİŞTİRME";
  kunye: string;
  geri: string;
  /** Bu kılavuzun son onay isteği (yoksa null). */
  istek: IstekOzeti | null;
  /** SITE_URL tanımlı mı (bağlantı tam adres olur). */
  siteVar: boolean;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(yayinla);
  const [ad, setAd] = useState("");
  const [unvan, setUnvan] = useState("");
  const h = durum.hatalar;
  const engel = istek && panelEngeli(istek);
  if (engel) {
    return (
      <div className="mt-8 flex max-w-xl flex-col gap-8">
        <OnayBaglantisi firma={firma} urun={urun} guncelleme={guncelleme} kunye={kunye} istek={istek} siteVar={siteVar} />
        <PanelKapali engel={engel} />
      </div>
    );
  }
  return (
    <div className="mt-8 flex max-w-xl flex-col gap-8">
      <OnayBaglantisi firma={firma} urun={urun} guncelleme={guncelleme} kunye={kunye} istek={istek} siteVar={siteVar} />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <div>
          <h2 className={`text-lg font-semibold ${MUREKKEP}`}>Ya da onayı burada kaydedin</h2>
          <p className={`mt-1 text-sm ${SOLUK}`}>
            Üretici onayı başka yoldan (yazılı, telefon, toplantı) alındıysa ve onaylayanın adı, unvanı ve kanıtı elinizdeyse.
          </p>
        </div>
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="guncelleme" value={guncelleme} />
        <p className={`text-[15px] ${SOLUK}`}>
          Yayınlanacak kılavuz: {kunye}. Yayınlanınca ürün sayfası{" "}
          <span className={`break-all ${MUREKKEP}`}>/p/{urun}</span> bu kılavuzla açılır.
        </p>
        <GenelHata durum={durum} />
        <Alan ad="ad" etiket="Onaylayanın adı soyadı" hata={h.ad}>
          <input
            {...alanAria("ad", h.ad)}
            value={ad}
            onChange={(e) => setAd(e.target.value)}
            autoComplete="off"
            className={GIRDI}
          />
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
        <KanitAlanlari hatalar={h} />
        <div className={`rounded-lg px-4 py-3 ${YUZEY}`}>
          <p className={`text-xs ${SOLUK}`}>Onay kaydına yazılacak metin</p>
          <output aria-label="Onay metni" className={`mt-1 block text-[15px] break-words ${MUREKKEP}`}>
            {onaylayanMetni(ortam, ad.trim() || "Ad Soyad", unvan.trim() || "Unvan")}
          </output>
          {ortam !== "CANLI" && (
            <p className={`mt-2 text-xs ${SOLUK}`}>
              Test ortamı: önek değiştirilemez; bu kayıt üretici onayı sayılmaz.
            </p>
          )}
        </div>
        <p className={`text-sm ${SOLUK}`}>
          Yayından sonra bu revizyon değiştirilemez; yeni revizyon ayrı kılavuz olarak eklenir.
        </p>
        <Dugmeler geri={geri} bekliyor={bekliyor} etiket="Yayınla" bekleyenEtiket="Yayınlanıyor…" />
      </form>
    </div>
  );
}

const DURUM_METNI: Record<string, string> = {
  open: "Onay bekleniyor",
  approved: "Onaylandı",
  rejected: "Değişiklik istendi",
  revoked: "İptal edildi (yeni bağlantı gönderildi)",
  suresi_doldu: "Süresi doldu",
};
const tarih = (iso?: string | null) =>
  iso
    ? new Intl.DateTimeFormat("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Istanbul",
      }).format(new Date(iso))
    : "";

/** Üreticiye tek kullanımlık onay bağlantısı: oluştur, kopyala, durumu gör. */
function OnayBaglantisi({
  firma,
  urun,
  guncelleme,
  kunye,
  istek,
  siteVar,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  kunye: string;
  istek: IstekOzeti | null;
  siteVar: boolean;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(onayBaglantisiOlustur);
  const [kopyalandi, setKopyalandi] = useState(false);
  const var_ = istek && istek.durum !== "yok";
  async function kopyala() {
    if (!durum.baglanti) return;
    try {
      await navigator.clipboard.writeText(durum.baglanti);
      setKopyalandi(true);
    } catch {
      setKopyalandi(false);
    }
  }
  return (
    <section aria-label="Üretici onay bağlantısı" className={`rounded-xl px-6 py-5 ${YUZEY}`}>
      <h2 className={`text-lg font-semibold ${MUREKKEP}`}>Üreticiye onay bağlantısı gönderin</h2>
      <p className={`mt-2 text-[15px] leading-relaxed ${MUREKKEP}`}>
        Üreticinin yetkilisi bağlantıdan {kunye} kılavuzunu (riskli bölümler, hata kodları, tüm metin) okur, adı ve
        unvanıyla onaylar ya da değişiklik ister. Onayda kılavuz kendiliğinden yayınlanır. Bağlantı tek kullanımlık ve
        14 gün geçerlidir.
      </p>
      {var_ && (
        <p className={`mt-3 text-sm ${MUREKKEP}`} role="status">
          Son bağlantı: <strong>{DURUM_METNI[istek.durum] ?? istek.durum}</strong>
          {istek.zaman
            ? ` · ${tarih(istek.zaman)}`
            : istek.durum === "open"
              ? ` · ${tarih(istek.bitis)} tarihine kadar`
              : ""}
          {istek.ad ? ` · ${istek.ad}, ${istek.unvan ?? ""}` : ""}
          {istek.not ? ` · "${istek.not}"` : ""}
        </p>
      )}
      {istek?.durum === "rejected" && !durum.baglanti && (
        <p className={`mt-2 text-sm ${MUREKKEP}`}>
          Düzeltmeyi yapmadan yeni bağlantı göndermeyin:{" "}
          <Link href={`/admin/kurulum/${firma}?urun=${urun}&adim=3`} className={`${BAGLANTI} underline`}>
            düzeltilmiş kılavuzu yükle
          </Link>
          .
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-4 flex flex-col gap-4">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="guncelleme" value={guncelleme} />
        <GenelHata durum={durum} />
        {durum.baglanti && (
          <div className="flex flex-col gap-2">
            <label htmlFor="onay-baglantisi" className={`text-sm font-medium ${MUREKKEP}`}>
              Bağlantı (yalnızca şimdi gösterilir)
            </label>
            <input
              id="onay-baglantisi"
              readOnly
              value={durum.baglanti}
              onFocus={(e) => e.currentTarget.select()}
              className={GIRDI}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={kopyala} className={ANA_DUGME}>
                {kopyalandi ? "Kopyalandı" : "Bağlantıyı kopyala"}
              </button>
              <span className={`text-xs ${SOLUK}`}>Geçerlilik: {tarih(durum.baglantiBitis)}</span>
            </div>
            {!siteVar && (
              <p className={`text-sm ${SOLUK}`}>
                SITE_URL tanımlı değil: bağlantı yalnızca yol içerir. Üreticiye göndermeden önce sitenin adresini başına
                ekleyin; site yayında değilse bağlantı açılmaz.
              </p>
            )}
          </div>
        )}
        <div>
          <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
            {bekliyor ? "Oluşturuluyor…" : var_ ? "Yeni bağlantı oluştur (eskisi iptal olur)" : "Bağlantı oluştur"}
          </button>
        </div>
      </form>
    </section>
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
