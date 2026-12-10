// Kulvarlar arası sözleşme tipleri. Ortak dosya: değişiklik iki ortağın onayıyla.
// Açıklama: docs/sozlesmeler.md. Doğrulayıcılar: src/lib/validate.ts
import type { Locale } from "./types";

/** Ürünün kalıcı kimliği: products.slug (/p/<slug>). Sunucu uuid'ye çevirir. */
export type ProductSlug = string;

/** Parça etiketi (parts.tag ve manual_chunks.part_tag ile aynı değer): küçük harf, alt çizgi, ASCII. Örn. "basinc_sensoru". */
export type PartTag = string;

/** analytics_events.event kontrol kısıtıyla birebir aynı olmalı (supabase/migrations). */
export const TRACK_EVENT_NAMES = [
  "open",
  "pdf_download",
  "chat_question",
  "chat_escalation",
  "view_3d",
  "view_ar",
  "quote_click",
] as const;
export type TrackEventName = (typeof TRACK_EVENT_NAMES)[number];

/** Ölçüm olayı. Kişisel veri YOK: ad, telefon, e-posta, serbest metin taşınmaz. */
export interface TrackEvent {
  event: TrackEventName;
  productSlug: ProductSlug;
  locale: Locale;
  sessionId: string; // rastgele, kişiyle ilişkilendirilmez
}

export interface Viewer3DProps {
  productSlug: ProductSlug;
  locale: Locale;
  /** Kullanıcı 3D'de bir parçaya dokununca; değer parts.tag. İstemci bileşeni içinden verilir. */
  onPartSelect?: (tag: PartTag) => void;
  /**
   * İsteğe bağlı, denetimli seçim: verilirse 3D'deki seçili parça buna uyar (null = seçim yok).
   * Sohbetteki "parça seçimini kaldır" 3D vurgusunu ve teklif düğmesini de kaldırsın diye.
   */
  selectedPart?: PartTag | null;
}

export interface ChatSource {
  chunkId: string;
  pageStart: number;
  sectionTitle: string;
}

export interface ChatAnswer {
  answer: string;
  /** Boş + handoff false + followUp yok = sohbet cümlesine sabit cevap (selam, teşekkür…; kılavuz iddiası yok). */
  sources: ChatSource[];
  /** true: kırmızı uyarı + yetkili teknisyen */
  risk: boolean;
  /**
   * Yalnızca risk true iken: uyarı metni (riskin türü + yetkili teknisyen). `answer` her zaman bu metinle başlar, böylece
   * bu alanı tanımayan istemci (eski sürüm, önbellekteki sayfa) uyarıyı yine gösterir. Arayüz uyarıyı cevabın üstünde
   * ayrı bir şerit olarak gösterir ve `answer`'dan bu öneki çıkarır.
   */
  warning?: string;
  /** true: kılavuzda yok, servise aktarılmalı */
  handoff: boolean;
  /** Netleştirici soru (seçenekleri yalnızca kılavuzun kendi bölüm başlıklarından gelir); yoksa cevap kesindir. */
  followUp?: string;
  /** followUp için dokunmatik seçenekler (kılavuz bölüm başlıkları). Seçilen metin yeni soru olarak geri gönderilir. */
  choices?: string[];
  /** Yalnızca handoff'ta: kişisel veri içermeyen kısa arıza özeti (kod / parça / yakın bölüm); servis baştan sormasın. */
  serviceSummary?: string;
}

/** Sohbet geçmişi turu. Yalnızca tarayıcıda tutulur; sunucu saklamaz. */
export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ChatRequest {
  productSlug: ProductSlug;
  locale: Locale;
  sessionId: string;
  question: string;
  /** Önceki turlar (en yeni sonda; en çok 10 mesaj, her biri ≤500 karakter). Sunucu saklamaz, her turda maskeler. */
  history?: ChatTurn[];
  /** 3D'de seçilen parça (parts.tag) */
  partContext?: PartTag;
  /** Yalnızca /demo/... sayfası gönderir: süresi dolmamış demo ürünün TASLAK kılavuzundan cevap (docs/kararlar.md). Gerçek ürün etkilenmez. */
  demo?: boolean;
}
