"use client";
// Sahip: B. İstemci tarafı ölçüm: oturum kimliği, track(), sayfa açılışı ve tıklama bileşenleri.
// Kişisel veri YOK: yalnızca rastgele oturum kimliği, ürün slug'ı, dil ve olay adı.
import { useEffect, type ComponentProps } from "react";
import type { TrackEvent } from "../../lib/contracts";

const SESSION_KEY = "aum_sid";

function sessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    // sessionStorage kapalıysa (gizli mod vb.) her çağrıda yeni rastgele kimlik
    return crypto.randomUUID();
  }
}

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

/** Sayfa gösterilince bir olay gönderir (örn. QR açılışı: event="open"). */
export function TrackOnMount(props: Omit<TrackEvent, "sessionId">) {
  const { event, productSlug, locale } = props;
  useEffect(() => {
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
