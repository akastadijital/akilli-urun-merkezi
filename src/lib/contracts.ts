// Kulvarlar arası sözleşme tipleri. Ortak dosya: değişiklik iki ortağın onayıyla.
// Açıklama: docs/sozlesmeler.md. Doğrulayıcılar: src/lib/validate.ts
import type { Locale, SayfaDili } from "./types";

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
  "section_view",
] as const;
export type TrackEventName = (typeof TRACK_EVENT_NAMES)[number];

/** Ölçüm olayı. Kişisel veri YOK: ad, telefon, e-posta, serbest metin taşınmaz. */
export interface TrackEvent {
  event: TrackEventName;
  productSlug: ProductSlug;
  /** Sayfanın dili (7 sayfa dilinden biri) */
  locale: SayfaDili;
  sessionId: string; // rastgele, kişiyle ilişkilendirilmez
  /** Sayfa bir bayinin bağlantısıyla açıldıysa bayi kodu (?bayi=) */
  dealer?: string;
  /** Yalnızca `section_view` (zorunlu): okuyucuda açılan bölüm. Metin taşınmaz, başlık raporda onaylı kılavuzdan okunur. */
  section?: TrackSection;
}

export interface TrackSection {
  /** Gösterilen kılavuzun dili ve revizyonu */
  locale: SayfaDili;
  revision: string;
  /** Bölümün ilk parçasının kılavuzdaki sırası (1'den başlar); 0 = arıza kodları tablosu */
  no: number;
}

export interface Viewer3DProps {
  productSlug: ProductSlug;
  locale: SayfaDili;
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
  /**
   * Parça birden çok sayfaya yayılıyorsa son sayfası (yalnızca pageStart'tan büyükse gelir). Gösterim "sayfa 59–60":
   * parçanın içinde sayfa sınırı işaretli değil, bilgi ikinci sayfada olabilir (canlı ölçüm 2026-12-14, JUKI E811).
   */
  pageEnd?: number;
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
  /**
   * followUp için dokunmatik seçenekler. Seçilen metin yeni soru olarak geri gönderilir. Seçenekler kılavuzun kendi bölüm
   * başlıkları ya da (2026-12-14) kullanıcının dilinde kısa durum tarifleri; her tarif kılavuzdan birebir alıntıyla doğrulanır.
   */
  choices?: string[];
  /**
   * `choices` ile aynı uzunlukta: her seçeneğin dayandığı kılavuz parçası (sayfa); kılavuza bağlı olmayan seçenekte ("Hiçbiri")
   * null. İstemci seçilen seçeneğin `chunkId`'sini `ChatRequest.choiceChunkId` olarak geri gönderir.
   */
  choiceSources?: (ChatSource | null)[];
  /**
   * Adım adım kontrol: kılavuzun bir arıza için saydığı olası nedenler, kılavuzdaki sırayla (en az 2). Arayüz kontrolleri tek
   * tek gösterir ("Düzeldi" / "Sorun sürüyor"); hepsi denenince servise yönlendirir. `answer` yine cevabın tam metnidir
   * (alanı tanımayan istemci onu gösterir). `intro`: her zaman gösterilecek giriş/önlem cümleleri (boş olabilir).
   */
  checks?: { intro: string; items: ChatCheck[] };
  /**
   * Yalnızca handoff'ta: kişisel veri içermeyen kısa arıza özeti (kılavuzda geçen kod / ilgili bölüm başlığı), etiketler sayfa
   * dilinde; servis baştan sormasın. Seçili 3D parçayı sunucu yazmaz: istemci kendi gösterdiği parça adıyla ekler.
   */
  serviceSummary?: string;
  /** Yalnızca handoff'ta: neden servise aktarıldı. Türkçe servis özetine (`/api/servis-ozeti`) sabit cümle olarak girer. */
  handoffReason?: HandoffReason;
  /**
   * Cevabın cümleleri, her biri dayandığı kılavuz sayfasıyla (`checks` yoksa). Arayüz her cümlenin yanında sayfasını gösterir;
   * `answer` yine cevabın tam metnidir.
   */
  steps?: ChatStep[];
  /** Cevabın dili (ISO 639-1): kullanıcı hangi dilde yazdıysa. Sayfa dilleri (tr/en/de) dışında da olabilir ("pl", "ar"). */
  lang?: string;
  /**
   * Cevap çeviriyse kılavuzun dilindeki denetlenmiş özgün metni (uyarı dahil) ve özgün seçenekler. Arayüz "özgün metin" olarak
   * açılır gösterir; sonraki istekte geçmişe ve seçilen seçeneğin sorusuna ÇEVİRİ değil bu metin gider.
   */
  original?: { lang: Locale; text: string; choices?: string[] };
}

/**
 * Aktarma nedeni: kılavuzda yok · adımlar denendi, sürüyor · emniyet donanımını atlatma isteği · fiyat/yedek parça ·
 * teknik sorun · kullanıcı kendisi servis istedi.
 */
export type HandoffReason = "not_found" | "tried" | "safety" | "price" | "technical" | "request";

/** Fotoğraf neden güvenle okunamadı: bulanık, karanlık, yansıma, uzak, kadraj dışı, ilgisiz. Arayüz nasıl yeniden çekileceğini söyler. */
export type FotoSorunu = "blurry" | "dark" | "glare" | "far" | "cut" | "unrelated";

/**
 * `POST /api/foto` cevabı: fotoğrafta KESİN okunanlar. `yeterli` false ise hiçbir içerik gelmez (yarım okunan kod gösterilmez).
 * Kullanıcı onaylamadan soru olmaz; fotoğraf saklanmaz.
 */
export interface FotoOkuma {
  yeterli: boolean;
  sorun?: FotoSorunu;
  kodlar: string[];
  /** Ekrandaki öbür yazı, birebir */
  ekran: string;
  /** Kullanıcının dilinde tek cümle: yanan lamba, görünen parça */
  gorulen: string;
  /** Fotoğraftaki parça: yalnızca bu ürünün parça listesinden, etiketindeki numarayla ya da kesin görünüşüyle. Onaylanınca seçili parça olur. */
  parca?: { tag: PartTag; ad: string; no: string | null };
  /** Numarası okunamayan parçaya en çok benzeyenler (en çok 3, benzerlik sırasıyla). Kullanıcı resimle karşılaştırıp seçer ya da "hiçbiri değil" der. */
  adaylar?: ParcaAdayi[];
  /** Parçanın üzerindeki numara listedeki hiçbir benzer parçayı tutmuyor: aday gösterilmez. */
  numaraYabanci?: boolean;
}

export interface ParcaAdayi {
  tag: PartTag;
  ad: string;
  no: string | null;
  /** 3D modelden çizilen küçük resim (data: adresi) */
  resim: string;
}

/** Adım adım kontrolün bir maddesi: kullanıcının dilinde, kılavuzdan cümle cümle dayanaklı metin ve dayandığı sayfalar. */
export interface ChatCheck {
  text: string;
  sources: ChatSource[];
}

/** Cevabın bir cümlesi, kendi kılavuz sayfasıyla. `no`: yapılacak iş adımıysa sıra numarası (açıklama ve önlemde yok). */
export interface ChatStep extends ChatCheck {
  no?: number;
}

/** Sohbet geçmişi turu. Yalnızca tarayıcıda tutulur; sunucu saklamaz. */
export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ChatRequest {
  productSlug: ProductSlug;
  /** Kaynak kılavuzun dili: sayfadaki kılavuzla aynı (sayfa fr/it/es/ar ise yayındaki tr/en/de kılavuz). */
  locale: Locale;
  /** Sayfanın dili. Yalnızca sorunun dili anlaşılamadığında ("E-12") cevabın dilini belirler. */
  pageLang?: SayfaDili;
  sessionId: string;
  question: string;
  /** Önceki turlar (en yeni sonda; en çok 10 mesaj, her biri ≤500 karakter). Sunucu saklamaz, her turda maskeler. */
  history?: ChatTurn[];
  /** 3D'de seçilen parça (parts.tag) */
  partContext?: PartTag;
  /** Yalnızca /demo/... sayfası gönderir: süresi dolmamış demo ürünün TASLAK kılavuzundan cevap (docs/kararlar.md). Gerçek ürün etkilenmez. */
  demo?: boolean;
  /**
   * Kullanıcı bir seçeneğe dokunduysa o seçeneğin kılavuz parçası (`ChatAnswer.choiceSources[i].chunkId`). Yalnızca ipucudur:
   * o ürünün onaylı parçalarından biriyse LLM'e mutlaka gider; başka hiçbir etkisi yoktur.
   */
  choiceChunkId?: string;
  /** Yalnızca çevrilmiş bir seçeneğe dokununca: cevabın dili (`ChatAnswer.lang`). `question` o zaman özgün seçenek metnidir. */
  lang?: string;
}
