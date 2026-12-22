// Sahip: A. Bayi görünümü ve potansiyel müşteri bildirimi metinleri (7 sayfa dili). Sunucu ve istemci ortak; veri okumaz.
import type { SayfaDili } from "@/lib/types";

export const BAYI_KODU = /^[a-z0-9][a-z0-9-]{1,39}$/;
/** Adresteki ?bayi=; geçersizse null. */
export const bayiKodu = (ham: unknown): string | null => (typeof ham === "string" && BAYI_KODU.test(ham) ? ham : null);

export interface Bayi {
  kod: string;
  ad: string;
  whatsapp: string | null;
  eposta: string | null;
}

interface Metin {
  bayi: string;
  teklif: string;
  paylas: string;
  kopyalandi: string;
  /** Ziyaretçinin bayiye yazacağı hazır mesaj; ürün yoksa genel */
  mesaj: (urun: string | null) => string;
}

export const BAYI_METNI: Record<SayfaDili, Metin> = {
  tr: { bayi: "Bayi", teklif: "Teklif iste", paylas: "3D bağlantısını paylaş", kopyalandi: "Bağlantı kopyalandı", mesaj: (u) => (u ? `Merhaba, ${u} için fiyat teklifi istiyorum.` : "Merhaba, ürünleriniz için fiyat teklifi istiyorum.") },
  en: { bayi: "Dealer", teklif: "Request a quote", paylas: "Share 3D link", kopyalandi: "Link copied", mesaj: (u) => (u ? `Hello, I would like a quote for ${u}.` : "Hello, I would like a quote for your products.") },
  de: { bayi: "Händler", teklif: "Angebot anfordern", paylas: "3D-Link teilen", kopyalandi: "Link kopiert", mesaj: (u) => (u ? `Guten Tag, ich hätte gern ein Angebot für ${u}.` : "Guten Tag, ich hätte gern ein Angebot für Ihre Produkte.") },
  fr: { bayi: "Revendeur", teklif: "Demander un devis", paylas: "Partager le lien 3D", kopyalandi: "Lien copié", mesaj: (u) => (u ? `Bonjour, je souhaite recevoir un devis pour ${u}.` : "Bonjour, je souhaite recevoir un devis pour vos produits.") },
  it: { bayi: "Rivenditore", teklif: "Richiedi un preventivo", paylas: "Condividi il link 3D", kopyalandi: "Link copiato", mesaj: (u) => (u ? `Buongiorno, vorrei un preventivo per ${u}.` : "Buongiorno, vorrei un preventivo per i vostri prodotti.") },
  es: { bayi: "Distribuidor", teklif: "Solicitar presupuesto", paylas: "Compartir enlace 3D", kopyalandi: "Enlace copiado", mesaj: (u) => (u ? `Hola, me gustaría recibir un presupuesto para ${u}.` : "Hola, me gustaría recibir un presupuesto para sus productos.") },
  ar: { bayi: "الموزّع", teklif: "طلب عرض سعر", paylas: "مشاركة رابط العرض ثلاثي الأبعاد", kopyalandi: "تم نسخ الرابط", mesaj: (u) => (u ? `مرحبًا، أرغب في الحصول على عرض سعر لـ ${u}.` : "مرحبًا، أرغب في الحصول على عرض سعر لمنتجاتكم.") },
};

/** Bayiye teklif bağlantısı: WhatsApp varsa o, yoksa e-posta. */
export function bayiTeklifi(b: Bayi, dil: SayfaDili, urun: { name: string; model: string } | null): string | null {
  const t = BAYI_METNI[dil];
  const ad = urun ? `${urun.name} ${urun.model}` : null;
  if (b.whatsapp) return `https://wa.me/${b.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(t.mesaj(ad))}`;
  return b.eposta ? `mailto:${encodeURI(b.eposta)}?subject=${encodeURIComponent([t.teklif, ad].filter(Boolean).join(": "))}&body=${encodeURIComponent(t.mesaj(ad))}` : null;
}

export type IlgiTuru = "ar" | "teklif";
export interface IlgiBilgisi {
  tur: IlgiTuru;
  urun: string;
  firma: string;
  bayi: string | null;
  /** İki harfli ülke kodu; bilinmiyorsa null */
  ulke: string | null;
  dil: SayfaDili;
}

const BILDIRIM: Record<SayfaDili, { konu: Record<IlgiTuru, (u: string) => string>; olay: Record<IlgiTuru, string>; urun: string; ulke: string; dil: string; bayi: string; bilinmiyor: string; not: Record<IlgiTuru, string> }> = {
  tr: { konu: { ar: (u) => `Ürününüzle ilgilenen var: ${u}`, teklif: (u) => `Teklif isteniyor: ${u}` }, olay: { ar: "Bir ziyaretçi, ürünü kendi mekânında artırılmış gerçeklikle görmek için düğmeye dokundu.", teklif: "Bir ziyaretçi teklif ya da yedek parça düğmesine dokundu." }, urun: "Ürün", ulke: "Ülke", dil: "Sayfa dili", bayi: "Bayi", bilinmiyor: "bilinmiyor", not: { ar: "Ziyaretçinin kim olduğu bilinmez ve kaydedilmez.", teklif: "Ziyaretçinin kim olduğu bilinmez. Mesajı gönderdiyse kendi WhatsApp'ından ya da e-postasından size ulaşır." } },
  en: { konu: { ar: (u) => `Someone is interested in ${u}`, teklif: (u) => `Quote requested: ${u}` }, olay: { ar: "A visitor tapped the button to view the product in their own space using augmented reality.", teklif: "A visitor tapped the quote or spare part button." }, urun: "Product", ulke: "Country", dil: "Page language", bayi: "Dealer", bilinmiyor: "unknown", not: { ar: "The visitor's identity is not known and not recorded.", teklif: "The visitor's identity is not known. If they sent the message, it reaches you from their own WhatsApp or e-mail." } },
  de: { konu: { ar: (u) => `Interesse an ${u}`, teklif: (u) => `Angebot angefragt: ${u}` }, olay: { ar: "Ein Besucher hat auf die Schaltfläche getippt, um das Produkt per Augmented Reality bei sich vor Ort anzusehen.", teklif: "Ein Besucher hat auf die Schaltfläche für Angebot oder Ersatzteil getippt." }, urun: "Produkt", ulke: "Land", dil: "Seitensprache", bayi: "Händler", bilinmiyor: "unbekannt", not: { ar: "Wer der Besucher ist, ist nicht bekannt und wird nicht gespeichert.", teklif: "Wer der Besucher ist, ist nicht bekannt. Hat er die Nachricht gesendet, erreicht sie Sie über sein eigenes WhatsApp oder seine E-Mail." } },
  fr: { konu: { ar: (u) => `Un visiteur s’intéresse à ${u}`, teklif: (u) => `Devis demandé : ${u}` }, olay: { ar: "Un visiteur a appuyé sur le bouton pour voir le produit dans son espace en réalité augmentée.", teklif: "Un visiteur a appuyé sur le bouton de devis ou de pièce de rechange." }, urun: "Produit", ulke: "Pays", dil: "Langue de la page", bayi: "Revendeur", bilinmiyor: "inconnu", not: { ar: "L’identité du visiteur n’est ni connue ni enregistrée.", teklif: "L’identité du visiteur n’est pas connue. S’il a envoyé le message, vous le recevez depuis son propre WhatsApp ou son e-mail." } },
  it: { konu: { ar: (u) => `Interesse per ${u}`, teklif: (u) => `Preventivo richiesto: ${u}` }, olay: { ar: "Un visitatore ha toccato il pulsante per vedere il prodotto nel proprio spazio con la realtà aumentata.", teklif: "Un visitatore ha toccato il pulsante del preventivo o del ricambio." }, urun: "Prodotto", ulke: "Paese", dil: "Lingua della pagina", bayi: "Rivenditore", bilinmiyor: "sconosciuto", not: { ar: "L’identità del visitatore non è nota e non viene registrata.", teklif: "L’identità del visitatore non è nota. Se ha inviato il messaggio, lo riceverete dal suo WhatsApp o dalla sua e-mail." } },
  es: { konu: { ar: (u) => `Alguien se interesa por ${u}`, teklif: (u) => `Presupuesto solicitado: ${u}` }, olay: { ar: "Un visitante ha pulsado el botón para ver el producto en su propio espacio con realidad aumentada.", teklif: "Un visitante ha pulsado el botón de presupuesto o de repuesto." }, urun: "Producto", ulke: "País", dil: "Idioma de la página", bayi: "Distribuidor", bilinmiyor: "desconocido", not: { ar: "La identidad del visitante no se conoce ni se registra.", teklif: "La identidad del visitante no se conoce. Si ha enviado el mensaje, le llegará desde su propio WhatsApp o correo electrónico." } },
  ar: { konu: { ar: (u) => `زائر مهتم بـ ${u}`, teklif: (u) => `طلب عرض سعر: ${u}` }, olay: { ar: "ضغط أحد الزوار على الزر لمشاهدة المنتج في مكانه بالواقع المعزز.", teklif: "ضغط أحد الزوار على زر طلب عرض السعر أو قطعة الغيار." }, urun: "المنتج", ulke: "البلد", dil: "لغة الصفحة", bayi: "الموزّع", bilinmiyor: "غير معروف", not: { ar: "هوية الزائر غير معروفة ولا تُسجَّل.", teklif: "هوية الزائر غير معروفة. إذا أرسل الرسالة فستصلكم من حسابه على واتساب أو من بريده الإلكتروني." } },
};

const adlandir = (tur: "region" | "language", dil: SayfaDili, kod: string): string => {
  try {
    return new Intl.DisplayNames([dil], { type: tur }).of(tur === "region" ? kod.toUpperCase() : kod) ?? kod;
  } catch {
    return kod;
  }
};

/** Bildirimin konusu ve düz metni, alıcının dilinde. */
export function ilgiBildirimi(i: IlgiBilgisi, aliciDili: SayfaDili): { konu: string; metin: string } {
  const t = BILDIRIM[aliciDili];
  return {
    konu: t.konu[i.tur](i.urun),
    metin: [
      t.olay[i.tur],
      "",
      `${t.urun}: ${i.urun} (${i.firma})`,
      ...(i.bayi ? [`${t.bayi}: ${i.bayi}`] : []),
      `${t.ulke}: ${i.ulke ? adlandir("region", aliciDili, i.ulke) : t.bilinmiyor}`,
      `${t.dil}: ${adlandir("language", aliciDili, i.dil)}`,
      "",
      t.not[i.tur],
    ].join("\n"),
  };
}
