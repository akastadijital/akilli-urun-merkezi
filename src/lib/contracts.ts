// Kulvarlar arası sözleşme tipleri. Ortak dosya: değişiklik iki ortağın onayıyla.
// Açıklama: docs/sozlesmeler.md
import type { Locale } from "./types";

/** Parça etiketi (parts.tag ve manual_chunks.part_tag ile aynı değer): küçük harf, alt çizgi, ASCII. Örn. "basinc_sensoru". */
export type PartTag = string;

/** analytics_events.event kontrol kısıtıyla birebir aynı olmalı (supabase/migrations). */
export type TrackEventName =
  | "open"
  | "pdf_download"
  | "chat_question"
  | "chat_escalation"
  | "view_3d"
  | "view_ar"
  | "quote_click";

/** Ölçüm olayı. Kişisel veri YOK: ad, telefon, e-posta, serbest metin taşınmaz. */
export interface TrackEvent {
  event: TrackEventName;
  productId: string;
  locale: Locale;
  sessionId: string; // rastgele, kişiyle ilişkilendirilmez
}

export interface Viewer3DProps {
  productId: string;
  locale: Locale;
  /** Kullanıcı 3D'de bir parçaya dokununca; değer parts.tag */
  onPartSelect?: (tag: PartTag) => void;
}

export interface ChatSource {
  chunkId: string;
  pageStart: number;
  sectionTitle: string;
}

export interface ChatAnswer {
  answer: string;
  sources: ChatSource[];
  /** true: kırmızı uyarı + yetkili teknisyen */
  risk: boolean;
  /** true: kılavuzda yok, servise aktarılmalı */
  handoff: boolean;
}

export interface ChatRequest {
  productId: string;
  locale: Locale;
  sessionId: string;
  question: string;
  /** 3D'de seçilen parça (parts.tag) */
  partContext?: PartTag;
}
