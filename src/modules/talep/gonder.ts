// Sahip: A. Düğmeye basılınca talebi kaydeder (/api/talep). Kayıt olmazsa kullanıcı etkilenmez: mesajı zaten kendi uygulamasından gider.
import { oturumKimligi } from "@/lib/oturum";
import type { SayfaDili } from "@/lib/types";
import type { TalepTuru } from "./numara";

export function talepGonder(t: { no: string; tur: TalepTuru; productSlug: string; locale: SayfaDili; parca?: string | null; kodlar?: string[] }): void {
  // Satış demosu kaydedilmez (ölçümle aynı kural, src/modules/olcum/client.tsx).
  if (window.location.pathname.startsWith("/demo/")) return;
  const govde = JSON.stringify({ ...t, sessionId: oturumKimligi() });
  // Sayfa WhatsApp'a geçerken istek yarıda kesilmesin.
  void fetch("/api/talep", { method: "POST", headers: { "content-type": "application/json" }, body: govde, keepalive: true }).catch(() => {});
}
