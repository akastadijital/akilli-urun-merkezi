"use client";
// Sahip: B. İstemci tarafı ölçüm: oturum kimliği, track(), sayfa açılışı ve tıklama bileşenleri.
// Kişisel veri YOK: yalnızca rastgele oturum kimliği, ürün slug'ı, dil ve olay adı.
import { useEffect, useRef, type ComponentProps } from "react";
import type { TrackEvent } from "../../lib/contracts";
import { oturumKimligi } from "../../lib/oturum";

// Sohbetle aynı oturum kimliği (src/lib/oturum.ts; http yerel ağda da çalışır).
const sessionId = (): string => oturumKimligi();

/** Ölçüm olayı gönderir. Hata verse de kullanıcı akışını asla bozmaz. */
export function track(e: Omit<TrackEvent, "sessionId">): void {
  if (typeof window === "undefined") return;
  try {
    // keepalive: sayfa kapanırken/indirmeye geçerken de istek tamamlanır.
    void fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...e, sessionId: sessionId() }),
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
