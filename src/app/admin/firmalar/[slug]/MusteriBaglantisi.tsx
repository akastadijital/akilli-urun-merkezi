"use client";
// Sahip: A. Müşteri sayfası bağlantısı: üreticiye verilir; ham adres yalnızca oluşturulunca bir kez görünür.
import { useActionState } from "react";
import type { BaglantiOzeti } from "@/modules/musteri/veri";
import { IKINCIL_DUGME } from "../../kurulum/_bilesen/alanlar";
import { CIZGI, SOLUK } from "../../_panel/stil";
import { musteriBaglantisi, type MusteriDurumu } from "./musteri-eylemleri";

const BOS: MusteriDurumu = { adim: "bos" };
const gun = (iso: string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(iso));

export function MusteriBaglantisi({ firma, acik, siteVar }: { firma: string; acik: BaglantiOzeti | null; siteVar: boolean }) {
  const [durum, eylem, bekliyor] = useActionState(musteriBaglantisi, BOS);
  return (
    <div className="mt-8 flex flex-col gap-3" data-testid="musteri-baglantisi">
      <h2 className="text-base font-semibold">Müşteri sayfası</h2>
      <p className={`max-w-prose text-sm ${SOLUK}`}>
        Üretici bu bağlantıyla kılavuzlarının onay durumunu, aylık raporunu, yönetim karnesini görür ve bütün içeriğini indirir. Hiçbir şeyi değiştiremez.
      </p>
      {acik && (
        <p className="text-sm">
          Açık bağlantı var: {gun(acik.olusturma)} tarihinde oluşturuldu, {gun(acik.bitis)} tarihinde biter.{" "}
          {acik.sonAcilis ? `Son açılış: ${gun(acik.sonAcilis)}.` : "Henüz açılmadı."}
        </p>
      )}
      {durum.adim === "hazir" && (
        <div role="status" className={`max-w-xl rounded-md border px-4 py-3 text-sm ${CIZGI}`}>
          <p className="font-medium">Bağlantı hazır. Şimdi kopyalayın, bir daha gösterilmez.</p>
          <p className="mt-1 break-all select-all">{durum.adres}</p>
          {!siteVar && <p className="mt-1">Site adresi (SITE_URL) tanımlı değil: bu bağlantı müşterinin bilgisayarında açılmaz.</p>}
        </div>
      )}
      {durum.adim === "kapandi" && (
        <p role="status" className={`text-sm ${SOLUK}`}>
          Bağlantı kapatıldı; artık açılmaz.
        </p>
      )}
      {durum.adim === "hata" && (
        <p role="alert" className="text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          {durum.neden}
        </p>
      )}
      <form action={eylem} className="flex flex-wrap items-center gap-3" aria-busy={bekliyor}>
        <input type="hidden" name="firma" value={firma} />
        <button name="islem" value="olustur" disabled={bekliyor} className={`${IKINCIL_DUGME} border`}>
          {acik ? "Yenisini oluştur (eskisi kapanır)" : "Bağlantı oluştur"}
        </button>
        {acik && (
          <button name="islem" value="kapat" disabled={bekliyor} className={`${IKINCIL_DUGME} border`}>
            Kapat
          </button>
        )}
      </form>
    </div>
  );
}
