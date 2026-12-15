"use client";
// Sahip: A. Çevrimdışı kılavuz: ürün sayfası açılınca hizmet çalışanını (public/sw.js) kaydeder, sayfayı + kılavuz HTML'ini
// + güvenlik föyünü cihaza kaydettirir. Çevrimdışıyken uyarı çubuğu çıkar; cihaz ağdayken sunucuya ulaşılamıyorsa
// (sayfa kayıttan açıldı) da çıkar: /api/saglik yoklaması, yalnızca sayfa hizmet çalışanının denetimindeyken. Yalnızca üretim derlemesinde ve masaüstü
// panelinin (Electron) dışında çalışır. Asistan çevrimdışı çalışmaz (cevap uydurmaz): ChatPanel servise yönlendirir.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { sunucuyaUlasiliyor, type BaglantiDurumu } from "@/lib/cevrimdisi/ulasim";
import type { Locale } from "@/lib/types";

const METIN: Record<Locale, { hazir: string; uyari: string; ulasilamiyor: string }> = {
  tr: {
    hazir: "✓ Bu kılavuz çevrimdışı kullanım için cihazınıza kaydedildi.",
    uyari:
      "Çevrimdışısınız. Cihaza kaydedilen kılavuz gösteriliyor: en son çevrimiçi iken kaydedilen revizyondur (revizyon sayfanın üstünde). Bağlanınca sayfayı yenileyin. Servis asistanı için internet gerekir.",
    ulasilamiyor:
      "Sunucuya şu an ulaşılamıyor. Cihaza kaydedilen kılavuz gösteriliyor: en son kaydedilen revizyondur (revizyon sayfanın üstünde). Biraz sonra sayfayı yenileyin. Servis asistanı şu an çalışmaz.",
  },
  en: {
    hazir: "✓ This manual is saved on your device for offline use.",
    uyari:
      "You are offline. Showing the manual saved on this device: it is the revision saved when you were last online (revision shown at the top). Reload when connected. The service assistant needs internet.",
    ulasilamiyor:
      "The server cannot be reached right now. Showing the manual saved on this device: it is the last saved revision (revision shown at the top). Reload the page a little later. The service assistant does not work right now.",
  },
  de: {
    hazir: "✓ Diese Anleitung ist für die Offline-Nutzung auf Ihrem Gerät gespeichert.",
    uyari:
      "Sie sind offline. Angezeigt wird die auf diesem Gerät gespeicherte Anleitung: die Revision vom letzten Online-Besuch (Revision oben auf der Seite). Bei Verbindung neu laden. Der Service-Assistent braucht Internet.",
    ulasilamiyor:
      "Der Server ist gerade nicht erreichbar. Angezeigt wird die auf diesem Gerät gespeicherte Anleitung: die zuletzt gespeicherte Revision (Revision oben auf der Seite). Laden Sie die Seite etwas später neu. Der Service-Assistent funktioniert gerade nicht.",
  },
};

/** Ürün sayfasının en üstündeki boş yuvanın id'si: çevrimdışı uyarı çubuğu buraya çizilir. */
export const CEVRIMDISI_YUVA = "cevrimdisi-yuva";

function portalla(dugum: React.ReactElement) {
  const yuva = document.getElementById(CEVRIMDISI_YUVA);
  return yuva ? createPortal(dugum, yuva) : dugum;
}

export function CevrimdisiKayit({ locale, adresler }: { locale: Locale; adresler: string[] }) {
  const [hazir, setHazir] = useState(false);
  const [durum, setDurum] = useState<BaglantiDurumu>("cevrimici");
  const anahtar = adresler.join("|");

  // Uyarı çubuğu sayfanın en üstündeki yuvaya (CEVRIMDISI_YUVA) çizilir ve akışta yer kaplar (sticky): sabit konumlu
  // (fixed) çubuk 375px'te 4-6 satır olup firma adını, ürün adını ve revizyonu örtüyordu; oysa çubuk tam da
  // "revizyon sayfanın üstünde" diyor. Yuva yoksa çubuk bileşenin yerinde çizilir. Çubuk yalnızca istemcide durum
  // değişince çizilir (sunucuda ve ilk istemci çiziminde durum "cevrimici"), yani document burada vardır.

  // Bağlantı durumu (yalnızca bilgi çubuğu için). Ağdayken yoklama yalnızca sayfa hizmet çalışanının denetimindeyse:
  // ilk ziyarette sayfa zaten sunucudan geldi, gereksiz istek atılmaz.
  useEffect(() => {
    let son = 0;
    const guncelle = async () => {
      const no = ++son;
      if (!navigator.onLine) return setDurum("cevrimdisi");
      if (!navigator.serviceWorker?.controller) return setDurum("cevrimici");
      const ulasildi = await sunucuyaUlasiliyor();
      if (no === son) setDurum(ulasildi ? "cevrimici" : "ulasilamiyor");
    };
    void guncelle();
    window.addEventListener("online", guncelle);
    window.addEventListener("offline", guncelle);
    return () => {
      window.removeEventListener("online", guncelle);
      window.removeEventListener("offline", guncelle);
    };
  }, []);

  // Kayıt + önbelleğe aldırma
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    if (/Electron/i.test(navigator.userAgent)) return; // masaüstü paneli: sitenin sayfaları orada önbelleğe alınmaz
    let iptal = false;
    const mesaj = (e: MessageEvent) => {
      const d = e.data as { tip?: string; sayfa?: boolean; kilavuz?: boolean } | null;
      // "Kaydedildi" yalnızca sayfa ve bu sayfanın kılavuz/föy dosyaları kaydedildiyse (biri düştüyse sahada açılmaz).
      if (d?.tip === "onbellek-tamam" && d.sayfa === true && d.kilavuz === true) setHazir(true);
    };
    navigator.serviceWorker.addEventListener("message", mesaj);
    navigator.serviceWorker.startMessages?.();
    (async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        const reg = await navigator.serviceWorker.ready;
        if (iptal || !navigator.onLine || !reg.active) return;
        const dosyalar = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((n) => n.includes("/_next/static/"))
          .slice(0, 80);
        reg.active.postMessage({
          tip: "onbellege-al",
          sayfa: window.location.pathname,
          adresler: [window.location.pathname, ...anahtar.split("|").filter(Boolean), ...dosyalar],
        });
      } catch {
        /* kayıt başarısız: çevrimdışı özelliği yok, sayfa normal çalışır */
      }
    })();
    return () => {
      iptal = true;
      navigator.serviceWorker.removeEventListener("message", mesaj);
    };
  }, [anahtar]);

  const t = METIN[locale];
  const cubuk =
    durum !== "cevrimici" ? (
      <p
        role="status"
        data-testid="cevrimdisi-uyari"
        className="sticky top-0 z-50 -mx-4 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 print:hidden dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
      >
        {durum === "cevrimdisi" ? t.uyari : t.ulasilamiyor}
      </p>
    ) : null;
  return (
    <>
      {cubuk && portalla(cubuk)}
      {hazir && durum === "cevrimici" && (
        <p data-testid="cevrimdisi-hazir" className="text-center text-xs text-neutral-500 print:hidden">
          {t.hazir}
        </p>
      )}
    </>
  );
}
