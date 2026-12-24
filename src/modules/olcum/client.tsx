"use client";
// Sahip: B. İstemci tarafı ölçüm: oturum kimliği, track(), sayfa açılışı ve tıklama bileşenleri.
// Kişisel veri YOK: yalnızca rastgele oturum kimliği, ürün slug'ı, dil ve olay adı.
import { useEffect, useRef, type ComponentProps } from "react";
import type { TrackEvent, TrackSection } from "../../lib/contracts";
import type { SayfaDili } from "../../lib/types";
import { oturumKimligi } from "../../lib/oturum";
import { bayiKodu } from "../bayi/metin";

// Sohbetle aynı oturum kimliği (src/lib/oturum.ts; http yerel ağda da çalışır).
const sessionId = (): string => oturumKimligi();

/**
 * Ölçüm olayı gönderir. Hata verse de kullanıcı akışını asla bozmaz. Satış demosu (/demo/…) ölçülmez: demodaki 3D, soru ve teklif
 * tıklaması müşterinin raporuna ve ilgi listesine girmesin (karnede "10 ziyaret, 3D 11 ziyarette açıldı" görünüyordu).
 */
export function track(e: Omit<TrackEvent, "sessionId">): void {
  if (typeof window === "undefined" || window.location.pathname.startsWith("/demo/")) return;
  try {
    // Sayfa bir bayinin bağlantısıyla açıldıysa (?bayi=) ilgi o bayiye yazılır.
    const dealer = bayiKodu(new URLSearchParams(window.location.search).get("bayi"));
    // keepalive: sayfa kapanırken/indirmeye geçerken de istek tamamlanır.
    void fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...e, sessionId: sessionId(), ...(dealer ? { dealer } : {}) }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ölçüm hatası yutulur
  }
}

/** Sayfa gösterilince bir olay gönderir (örn. QR açılışı: event="open"). Aynı ziyarette dil değiştirmek yeni açılış sayılmaz. */
export function TrackOnMount(props: Omit<TrackEvent, "sessionId">) {
  const { event, productSlug, locale } = props;
  const gonderildi = useRef<string | null>(null);
  useEffect(() => {
    const anahtar = `${event}:${productSlug}`;
    if (gonderildi.current === anahtar) return;
    gonderildi.current = anahtar;
    track({ event, productSlug, locale });
  }, [event, productSlug, locale]);
  return null;
}

/** Bir sayfa açılışında en çok bu kadar bölüm bildirilir: oturum sınırı (10 dk'da 60 olay) teklif, AR ve soru olaylarına kalsın. */
const AZAMI_BOLUM_OLAYI = 25;

/** Okuyucuda açılan bölümü bildirir; aynı bölüm bir kez. `hedef` yoksa (demo) hiçbir şey gönderilmez. */
export function useBolumOlcumu(hedef: { productSlug: string; locale: SayfaDili; manual: Omit<TrackSection, "no"> } | undefined): (no: number) => void {
  const gonderilen = useRef(new Set<string>());
  return (no) => {
    if (!hedef) return;
    const anahtar = `${hedef.manual.locale}:${hedef.manual.revision}:${no}`;
    if (gonderilen.current.has(anahtar) || gonderilen.current.size >= AZAMI_BOLUM_OLAYI) return;
    gonderilen.current.add(anahtar);
    track({ event: "section_view", productSlug: hedef.productSlug, locale: hedef.locale, section: { ...hedef.manual, no } });
  };
}

/** Tıklanınca olay gönderen bağlantı (örn. PDF indirme). */
export function TrackedLink({
  event,
  productSlug,
  locale,
  onClick,
  ...rest
}: Omit<TrackEvent, "sessionId"> & ComponentProps<"a">) {
  return (
    <a
      {...rest}
      onClick={(ev) => {
        track({ event, productSlug, locale });
        onClick?.(ev);
      }}
    />
  );
}
