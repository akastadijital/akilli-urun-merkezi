// Sahip: B. STUB: boş çalışır; B gerçek yazımı ekleyince imza aynı kalır.
import type { TrackEvent } from "../../lib/contracts";

export function track(event: TrackEvent): void {
  void event;
  // TODO(B): analytics_events tablosuna yaz. Kişisel veri ve serbest metin yok.
}
