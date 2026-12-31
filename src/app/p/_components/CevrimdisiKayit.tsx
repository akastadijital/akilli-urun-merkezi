"use client";
// Sahip: A. Çevrimdışı kılavuz: ürün sayfası açılınca hizmet çalışanını (public/sw.js) kaydeder, sayfayı + kılavuz HTML'ini
// + güvenlik föyünü cihaza kaydettirir. Çevrimdışıyken uyarı çubuğu çıkar; cihaz ağdayken sunucuya ulaşılamıyorsa
// (sayfa kayıttan açıldı) da çıkar: /api/saglik yoklaması, yalnızca sayfa hizmet çalışanının denetimindeyken. Yalnızca üretim derlemesinde ve masaüstü
// panelinin (Electron) dışında çalışır. Asistan çevrimdışı çalışmaz (cevap uydurmaz): ChatPanel servise yönlendirir.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { sunucuyaUlasiliyor, type BaglantiDurumu } from "@/lib/cevrimdisi/ulasim";
import type { SayfaDili } from "@/lib/types";

const METIN: Record<SayfaDili, { hazir: string; uyari: string; ulasilamiyor: string }> = {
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
  fr: {
    hazir: "✓ Cette notice est enregistrée sur votre appareil pour une utilisation hors ligne.",
    uyari:
      "Vous êtes hors ligne. La notice enregistrée sur cet appareil est affichée : c’est la révision enregistrée lors de votre dernière connexion (révision en haut de la page). Rechargez la page une fois connecté. L’assistant de service a besoin d’Internet.",
    ulasilamiyor:
      "Le serveur est injoignable pour le moment. La notice enregistrée sur cet appareil est affichée : c’est la dernière révision enregistrée (révision en haut de la page). Rechargez la page un peu plus tard. L’assistant de service ne fonctionne pas pour le moment.",
  },
  it: {
    hazir: "✓ Questo manuale è salvato sul dispositivo per l’uso offline.",
    uyari:
      "È offline. Viene mostrato il manuale salvato su questo dispositivo: è la revisione salvata durante l’ultima connessione (revisione in alto nella pagina). Ricarichi la pagina quando è connesso. L’assistente di servizio richiede Internet.",
    ulasilamiyor:
      "Al momento il server non è raggiungibile. Viene mostrato il manuale salvato su questo dispositivo: è l’ultima revisione salvata (revisione in alto nella pagina). Ricarichi la pagina un po’ più tardi. L’assistente di servizio al momento non funziona.",
  },
  es: {
    hazir: "✓ Este manual está guardado en su dispositivo para usarlo sin conexión.",
    uyari:
      "No tiene conexión. Se muestra el manual guardado en este dispositivo: es la revisión guardada en su última conexión (revisión en la parte superior de la página). Vuelva a cargar la página cuando tenga conexión. El asistente de servicio necesita Internet.",
    ulasilamiyor:
      "No se puede acceder al servidor en este momento. Se muestra el manual guardado en este dispositivo: es la última revisión guardada (revisión en la parte superior de la página). Vuelva a cargar la página un poco más tarde. El asistente de servicio no funciona en este momento.",
  },
  ar: {
    hazir: "✓ تم حفظ هذا الدليل على جهازك لاستخدامه دون اتصال.",
    uyari:
      "أنت غير متصل بالإنترنت. يُعرض الدليل المحفوظ على هذا الجهاز: وهو المراجعة المحفوظة عند آخر اتصال (المراجعة في أعلى الصفحة). أعد تحميل الصفحة عند عودة الاتصال. يحتاج مساعد الخدمة إلى الإنترنت.",
    ulasilamiyor:
      "لا يمكن الوصول إلى الخادم الآن. يُعرض الدليل المحفوظ على هذا الجهاز: وهو آخر مراجعة محفوظة (المراجعة في أعلى الصفحة). أعد تحميل الصفحة بعد قليل. مساعد الخدمة لا يعمل الآن.",
  },
};

/** Kılavuzu olmayan (yalnız 3D/AR) sayfada: kaydedilmiş bir kılavuzdan söz edilmez. */
const KILAVUZSUZ: Record<SayfaDili, string> = {
  tr: "Bağlantı yok. Bu sayfanın cihazda kayıtlı kopyası gösteriliyor; güncel olmayabilir. Bağlanınca sayfayı yenileyin.",
  en: "No connection. Showing the copy of this page saved on your device; it may be out of date. Reload when connected.",
  de: "Keine Verbindung. Angezeigt wird die auf Ihrem Gerät gespeicherte Kopie dieser Seite; sie ist möglicherweise nicht aktuell. Bei Verbindung neu laden.",
  fr: "Pas de connexion. La copie de cette page enregistrée sur votre appareil est affichée ; elle n’est peut-être pas à jour. Rechargez la page une fois connecté.",
  it: "Nessuna connessione. Viene mostrata la copia di questa pagina salvata sul dispositivo; potrebbe non essere aggiornata. Ricarichi la pagina quando è connesso.",
  es: "Sin conexión. Se muestra la copia de esta página guardada en su dispositivo; puede no estar actualizada. Vuelva a cargar la página cuando tenga conexión.",
  ar: "لا يوجد اتصال. تُعرض نسخة هذه الصفحة المحفوظة على جهازك، وقد لا تكون محدّثة. أعد تحميل الصفحة عند عودة الاتصال.",
};

/** Ürün sayfasının en üstündeki boş yuvanın id'si: çevrimdışı uyarı çubuğu buraya çizilir. */
export const CEVRIMDISI_YUVA = "cevrimdisi-yuva";

/** Kayıt birkaç dosya indirir: yavaş bağlantıda okunacak kılavuzla ve 3D ile yarışmasın. */
async function sayfaBosalinca() {
  if (document.readyState !== "complete") await new Promise((r) => window.addEventListener("load", r, { once: true }));
  await new Promise<void>((r) => ("requestIdleCallback" in window ? window.requestIdleCallback(() => r(), { timeout: 4000 }) : setTimeout(r, 1500)));
}

function portalla(dugum: React.ReactElement) {
  const yuva = document.getElementById(CEVRIMDISI_YUVA);
  return yuva ? createPortal(dugum, yuva) : dugum;
}

export function CevrimdisiKayit({ locale, adresler, kilavuzVar }: { locale: SayfaDili; adresler: string[]; kilavuzVar: boolean }) {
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
        await sayfaBosalinca();
        if (iptal) return;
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
          // Seçilen dil (?dil=fr) ayrı kaydedilir; izleme parametrelerini hizmet çalışanı atar.
          adresler: [window.location.pathname + window.location.search, ...anahtar.split("|").filter(Boolean), ...dosyalar],
        });
      } catch {
        /* kayıt başarısız: çevrimdışı özelliği yok, sayfa normal çalışır */
      }
    })();
    return () => {
      iptal = true;
      navigator.serviceWorker.removeEventListener("message", mesaj);
    };
  }, [anahtar, locale]);

  const t = METIN[locale];
  const cubuk =
    durum !== "cevrimici" ? (
      <p
        role="status"
        data-testid="cevrimdisi-uyari"
        className="sticky top-0 z-50 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 print:hidden"
      >
        {!kilavuzVar ? KILAVUZSUZ[locale] : durum === "cevrimdisi" ? t.uyari : t.ulasilamiyor}
      </p>
    ) : null;
  return (
    <>
      {cubuk && portalla(cubuk)}
      {hazir && kilavuzVar && durum === "cevrimici" && (
        <p data-testid="cevrimdisi-hazir" className="text-center text-xs text-fg-muted print:hidden">
          {t.hazir}
        </p>
      )}
    </>
  );
}
