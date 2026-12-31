// Sahip: A. 2023/1230 dijital kılavuz uyum denetimi (Md. 10(7) şartları + bizim değişmez kurallarımız).
// Saf fonksiyon: veri dışarıdan gelir, ağ/DB yok; her madde için durum + kanıt döner. Hukuki görüş değildir:
// "tamam" = sistemin kendi tarafındaki şart karşılanmış; "eksik" = yayın/satış öncesi kapatılmalı; "uyari" = gözden geçirilmeli.
import type { Locale } from "@/lib/types";
import { testOnayiMi } from "@/lib/test-onayi"; // test/deneme onayı üretici onayı sayılmaz (yedek içe aktarmayla aynı kural)
import { onayKaniti } from "@/lib/onay-kaniti";
import { dilAdi } from "./diller";

export type UyumDurumu = "tamam" | "uyari" | "eksik";

export interface UyumKilavuzu {
  dil: Locale | string;
  revizyon: string;
  durum: "draft" | "published" | "superseded";
  pdfUrl: string | null;
  /** Onay kaydındaki ad; yoksa null */
  onaylayan: string | null;
  /** Onay kaydındaki not; TEST onayı notta da yazılabilir. */
  onayNotu?: string | null;
  /** Onay zamanı (ISO) */
  onayZamani?: string | null;
  /** Onay, üreticinin kendi onay bağlantısı kaydına bağlı (approvals.request_id). */
  onayBaglantisi?: boolean;
  parcaSayisi: number;
  riskliParca: number;
}

export interface UyumGirdisi {
  urun: { slug: string; ad: string; model: string; seriAraligi: string | null; durum: string };
  firma: { slug?: string; ad: string; servisEposta: string | null; servisWhatsapp: string | null };
  kilavuzlar: UyumKilavuzu[];
  /** Ürünün satıldığı pazarların dilleri; bilinmiyorsa verilmez (madde uyarı olur). */
  hedefDiller?: string[];
  /** AB uygunluk beyanı PDF adresi (products.declaration_url); yoksa verilmez. */
  beyanUrl?: string | null;
  /** GS1 GTIN-14 (products.gtin); yoksa verilmez. Denetim maddesi değil, panelde gösterilir. */
  gtin?: string | null;
  /** Kılavuzu bizde olmayan, yalnız 3D/AR sayfası yayınlanan ürün: denetlenmez ve uygun sayılmaz (uyumDenetle çağrılmaz). */
  kilavuzsuz?: boolean;
}

export type UyumKodu = "kimlik" | "onay" | "indirme" | "dil" | "erisim" | "basili" | "guvenlik" | "beyan" | "servis";

export interface UyumMaddesi {
  kod: UyumKodu;
  baslik: string;
  dayanak: string;
  durum: UyumDurumu;
  aciklama: string;
}

export interface UyumSonucu {
  maddeler: UyumMaddesi[];
  sayim: Record<UyumDurumu, number>;
  /** En kötü madde: biri eksikse "eksik", değilse biri uyarıysa "uyari", hepsi tamamsa "tamam". */
  genel: UyumDurumu;
}

const HTTPS = /^https:\/\/[^\s]+$/i;


export function uyumDenetle(g: UyumGirdisi): UyumSonucu {
  const yayinda = g.kilavuzlar.filter((k) => k.durum === "published");
  const eski = g.kilavuzlar.filter((k) => k.durum === "superseded");
  const m: UyumMaddesi[] = [];

  // 1. Makine ve kılavuz net tanımlı
  {
    const eksikler: string[] = [];
    if (!g.urun.model.trim()) eksikler.push("model");
    if (yayinda.some((k) => !k.revizyon.trim())) eksikler.push("revizyon");
    m.push({
      kod: "kimlik",
      baslik: "Makine, model ve kılavuz revizyonu açıkça tanımlı",
      dayanak: "2023/1230 Md. 10(7)",
      durum: eksikler.length > 0 ? "eksik" : g.urun.seriAraligi?.trim() ? "tamam" : "uyari",
      aciklama:
        eksikler.length > 0
          ? `Eksik: ${eksikler.join(", ")}.`
          : g.urun.seriAraligi?.trim()
            ? `${g.urun.model} · seri ${g.urun.seriAraligi} · revizyon ürün sayfasının üstünde.`
            : "Model ve revizyon var; seri numarası aralığı tanımlı değil (hangi makinelerin bu kılavuza ait olduğu belirsiz).",
    });
  }

  // 2. Üretici onaylı kılavuz yayında
  {
    const onaysiz = yayinda.filter((k) => !k.onaylayan?.trim());
    const test = yayinda.filter((k) => k.onaylayan && testOnayiMi(k.onaylayan, k.onayNotu));
    const kanitsiz = yayinda.filter((k) => !onayKaniti({ not: k.onayNotu, baglanti: k.onayBaglantisi === true }));
    m.push({
      kod: "onay",
      baslik: "Yayındaki kılavuz üretici tarafından onaylı",
      dayanak: "Değişmez kural: üretici onayı olmadan yayın yok",
      durum: yayinda.length === 0 || onaysiz.length > 0 ? "eksik" : test.length > 0 || kanitsiz.length > 0 ? "uyari" : "tamam",
      aciklama:
        yayinda.length === 0
          ? "Yayında kılavuz yok."
          : onaysiz.length > 0
            ? `Onay kaydı olmayan yayın: ${onaysiz.map((k) => dilAdi(k.dil)).join(", ")}.`
            : test.length > 0
              ? `Test onayı (üretici onayı değil): ${test.map((k) => dilAdi(k.dil)).join(", ")}.`
              : kanitsiz.length > 0
                ? `Kanıtı kayıtlı olmayan onay (onay bağlantısı kullanılmamış): ${kanitsiz.map((k) => dilAdi(k.dil)).join(", ")}.`
                : `Onaylayan: ${[...new Set(yayinda.map((k) => k.onaylayan))].join(", ")}.`,
    });
  }

  // 3. İndirilebilir, kaydedilebilir, yazdırılabilir
  {
    const pdfsiz = yayinda.filter((k) => !k.pdfUrl || !HTTPS.test(k.pdfUrl));
    m.push({
      kod: "indirme",
      baslik: "Kılavuz indirilebilir, kaydedilebilir ve yazdırılabilir",
      dayanak: "2023/1230 Md. 10(7)",
      durum: yayinda.length === 0 ? "eksik" : pdfsiz.length > 0 ? "uyari" : "tamam",
      aciklama:
        yayinda.length === 0
          ? "Yayında kılavuz yok."
          : pdfsiz.length > 0
            ? `Her dilde tek dosyalık HTML indirilebilir; üreticinin PDF'i yok: ${pdfsiz.map((k) => dilAdi(k.dil)).join(", ")}.`
            : "Her dilde üreticinin PDF'i ve tek dosyalık HTML indirilebilir.",
    });
  }

  // 4. Satıldığı ülkenin dilinde
  {
    const diller = [...new Set(yayinda.map((k) => k.dil))];
    const hedef = g.hedefDiller ? [...new Set(g.hedefDiller)] : null;
    const eksikDil = hedef ? hedef.filter((d) => !diller.includes(d)) : [];
    m.push({
      kod: "dil",
      baslik: "Makinenin satıldığı ülkenin dilinde",
      dayanak: "2023/1230 Md. 10(7), Ek III 1.7.4",
      durum: diller.length === 0 || eksikDil.length > 0 ? "eksik" : hedef ? "tamam" : "uyari",
      aciklama:
        diller.length === 0
          ? "Yayında kılavuz yok."
          : eksikDil.length > 0
            ? `Hedef pazar dili eksik: ${eksikDil.map(dilAdi).join(", ")}.`
            : hedef
              ? `Yayındaki diller: ${diller.map(dilAdi).join(", ")}.`
              : `Yayındaki diller: ${diller.map(dilAdi).join(", ")}. Hedef pazarlar tanımlı değil; ihracat ülkelerinin dili ayrıca doğrulanmalı.`,
    });
  }

  // 5. Makinenin ömrü boyunca, en az 10 yıl çevrimiçi; eski revizyonlar erişilebilir
  m.push({
    kod: "erisim",
    baslik: "Kalıcı adres; eski revizyonlar erişilebilir",
    dayanak: "2023/1230 Md. 10(7)",
    durum: g.urun.durum === "published" && yayinda.length > 0 ? "tamam" : "eksik",
    aciklama:
      g.urun.durum === "published" && yayinda.length > 0
        ? `/p/${g.urun.slug} adresi veritabanında kilitli (değiştirilemez, silinemez); onaylı ${eski.length} eski revizyon erişilebilir. En az 10 yıl yayında kalması hizmet sözleşmesine ve alan adının yenilenmesine bağlıdır; bu denetim süreyi doğrulamaz.`
        : "Ürün yayında değil: QR açıldığında kılavuz görünmez.",
  });

  // 6. Talep edilirse ücretsiz basılı kopya
  m.push({
    kod: "basili",
    baslik: "Basılı kopya talep yolu",
    dayanak: "2023/1230 Md. 10(7)",
    durum: g.firma.servisEposta?.trim() || g.firma.servisWhatsapp?.trim() ? "tamam" : "eksik",
    aciklama:
      g.firma.servisEposta?.trim() || g.firma.servisWhatsapp?.trim()
        ? `Ürün sayfasında "Basılı kopya iste" bağlantısı; numaralı talep ${g.firma.ad} ${g.firma.servisEposta?.trim() ? "servis e-postasına" : "servis WhatsApp'ına"} gider ve kaydı tutulur.`
        : "Firmanın servis e-postası ve WhatsApp'ı yok: ürün sayfasında basılı kopya bağlantısı görünmez.",
  });

  // 7. Temel güvenlik bilgisi basılı verilebilir (güvenlik föyü)
  {
    const risksiz = yayinda.filter((k) => k.riskliParca === 0);
    m.push({
      kod: "guvenlik",
      baslik: "Temel güvenlik bilgisi baskıya hazır (güvenlik föyü)",
      dayanak: "2023/1230 Md. 10(7)",
      durum: yayinda.length === 0 ? "eksik" : risksiz.length > 0 ? "uyari" : "tamam",
      aciklama:
        yayinda.length === 0
          ? "Yayında kılavuz yok."
          : risksiz.length > 0
            ? `Risk işaretli bölüm yok (${risksiz.map((k) => dilAdi(k.dil)).join(", ")}): föy yalnızca genel uyarıyı içerir; risk işaretleri gözden geçirilmeli.`
            : `Föy her dilde onaylı risk bölümlerinden üretilir (${yayinda.map((k) => `${dilAdi(k.dil)} ${k.riskliParca}`).join(", ")}).`,
    });
  }

  // 8. AB uygunluk beyanı aynı QR'dan erişilebilir. Beyan makineyle basılı da verilebilir: yoksa "gözden geçir", eksik değil.
  {
    const var_ = Boolean(g.beyanUrl && HTTPS.test(g.beyanUrl));
    m.push({
      kod: "beyan",
      baslik: "AB uygunluk beyanı erişilebilir",
      dayanak: "2023/1230 Md. 21, Ek V",
      durum: var_ ? "tamam" : "uyari",
      aciklama: var_
        ? "Ürün sayfasında \"AB uygunluk beyanı\" bağlantısı; beyan PDF'i aynı QR'dan açılır."
        : "Sistemde uygunluk beyanı yok: makineyle basılı verildiği doğrulanmalı ya da beyan PDF'i ürün sayfasına eklenmeli.",
    });
  }

  // 9. Servis ulaşılabilir (kılavuzda olmayan soru aktarılır)
  m.push({
    kod: "servis",
    baslik: "Kılavuzda olmayan soru için servise aktarma",
    dayanak: "Değişmez kural: AI uydurmaz, servise aktarır",
    durum: g.firma.servisWhatsapp?.trim() || g.firma.servisEposta?.trim() ? "tamam" : "uyari",
    aciklama:
      g.firma.servisWhatsapp?.trim() || g.firma.servisEposta?.trim()
        ? "Servis bağlantısı tanımlı."
        : "Servis WhatsApp/e-posta yok: asistan aktarmada kullanıcıya yalnızca metin gösterir.",
  });

  const sayim: Record<UyumDurumu, number> = { tamam: 0, uyari: 0, eksik: 0 };
  for (const x of m) sayim[x.durum]++;
  return { maddeler: m, sayim, genel: sayim.eksik > 0 ? "eksik" : sayim.uyari > 0 ? "uyari" : "tamam" };
}
