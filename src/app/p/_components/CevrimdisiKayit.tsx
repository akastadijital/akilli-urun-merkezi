"use client";
// Sahip: A. Çevrimdışı kılavuz: ürün sayfası açılınca hizmet çalışanını (public/sw.js) kaydeder, sayfayı + kılavuz HTML'ini
// + güvenlik föyünü cihaza kaydettirir. Çevrimdışıyken uyarı çubuğu çıkar. Yalnızca üretim derlemesinde ve masaüstü
// panelinin (Electron) dışında çalışır. Asistan çevrimdışı çalışmaz (cevap uydurmaz): ChatPanel servise yönlendirir.
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/types";

const METIN: Record<Locale, { hazir: string; uyari: string }> = {
  tr: {
    hazir: "✓ Bu kılavuz çevrimdışı kullanım için cihazınıza kaydedildi.",
    uyari:
      "Çevrimdışısınız. Cihaza kaydedilen kılavuz gösteriliyor: en son çevrimiçi iken kaydedilen revizyondur (revizyon sayfanın üstünde). Bağlanınca sayfayı yenileyin. Servis asistanı için internet gerekir.",
  },
  en: {
    hazir: "✓ This manual is saved on your device for offline use.",
    uyari:
      "You are offline. Showing the manual saved on this device: it is the revision saved when you were last online (revision shown at the top). Reload when connected. The service assistant needs internet.",
  },
  de: {
    hazir: "✓ Diese Anleitung ist für die Offline-Nutzung auf Ihrem Gerät gespeichert.",
    uyari:
      "Sie sind offline. Angezeigt wird die auf diesem Gerät gespeicherte Anleitung: die Revision vom letzten Online-Besuch (Revision oben auf der Seite). Bei Verbindung neu laden. Der Service-Assistent braucht Internet.",
  },
};

export function CevrimdisiKayit({ locale, adresler }: { locale: Locale; adresler: string[] }) {
  const [hazir, setHazir] = useState(false);
  const [cevrimdisi, setCevrimdisi] = useState(false);
  const anahtar = adresler.join("|");

  // Bağlantı durumu (yalnızca bilgi çubuğu için)
  useEffect(() => {
    const guncelle = () => setCevrimdisi(!navigator.onLine);
    guncelle();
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
      const d = e.data as { tip?: string; sayfa?: boolean } | null;
      if (d?.tip === "onbellek-tamam" && d.sayfa === true) setHazir(true);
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
  return (
    <>
      {cevrimdisi && (
        <p
          role="status"
          data-testid="cevrimdisi-uyari"
          className="fixed inset-x-0 top-0 z-50 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 print:hidden dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
        >
          {t.uyari}
        </p>
      )}
      {hazir && !cevrimdisi && (
        <p data-testid="cevrimdisi-hazir" className="text-center text-xs text-neutral-500 print:hidden">
          {t.hazir}
        </p>
      )}
    </>
  );
}
