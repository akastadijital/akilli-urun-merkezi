// Showroom metinleri. TypeScript üç dilin de dolu olmasını zorlar. Arapça metin ana dil konuşurunca henüz okunmadı.
import type { Dizilim, TasDili, TasTuru, Yuzey } from "./tip";
import type { FotoUyarisi } from "./foto/kalite";
import type { YuzeyTuru } from "./foto/kapla";
import type { MekanAdi } from "./mekan";

export const TAS_DILLERI: { kod: TasDili; ad: string }[] = [
  { kod: "tr", ad: "Türkçe" },
  { kod: "en", ad: "English" },
  { kod: "ar", ad: "العربية" },
];
export const yon = (d: TasDili): "rtl" | "ltr" => (d === "ar" ? "rtl" : "ltr");
/** Yan yana iki sözcük arasındaki virgül: Arapçada kendi virgülü. */
export const virgul = (d: TasDili) => (d === "ar" ? "، " : ", ");
const dilMi = (s: unknown): s is TasDili => TAS_DILLERI.some((d) => d.kod === s);

/** `?dil=` seçimi, yoksa telefonun tercih sırasında ilk desteklenen dil, o da yoksa İngilizce. */
export function dilSec(secilen: string | string[] | undefined, kabul: string | null): { dil: TasDili; elle: boolean } {
  if (dilMi(secilen)) return { dil: secilen, elle: true };
  const sirali = (kabul ?? "")
    .split(",")
    .map((p) => {
      const [ad, ...ek] = p.trim().toLowerCase().split(";");
      const q = ek.map((e) => /^\s*q=([\d.]+)$/.exec(e)?.[1]).find(Boolean);
      return { dil: ad.split("-")[0], q: q === undefined ? 1 : Number(q) };
    })
    .filter((x) => x.q > 0)
    .sort((a, b) => b.q - a.q);
  return { dil: (sirali.find((x) => dilMi(x.dil))?.dil as TasDili | undefined) ?? "en", elle: false };
}

export interface MesajAlani {
  firma: string;
  plaka: string;
  lot: string;
  dizilim: string;
  net: string;
  adet: number;
  alinan: string;
  /** Fiyat verilmemişse null: satır yazılmaz */
  tutar: string | null;
  kod: string;
  adres: string;
}

/** "Kendi mekânında gör" ekranı */
export interface FotoMetni {
  ac: string;
  baslik: string;
  ipuclari: string[];
  cek: string;
  galeri: string;
  gizlilik: string;
  fotografiniz: string;
  dokun: string;
  ekleNotu: string;
  cikarNotu: string;
  koseNotu: string;
  araniyor: string;
  bulunamadi: string;
  acilamadi: string;
  koseHatasi: string;
  oranNotu: string;
  cizimHatasi: string;
  uyari: Record<FotoUyarisi, string>;
  araclar: string;
  arac: Record<"bak" | "ekle" | "cikar" | "kose", string>;
  /** Sol arka, sağ arka, sağ ön, sol ön */
  kose: [string, string, string, string];
  koselerleSec: string;
  geriAl: string;
  yeniFoto: string;
  once: string;
  karsilastir: string;
  yuzeyTuru: string;
  tur: Record<YuzeyTuru, string>;
  kenar: Record<"yatay" | "duvar", Record<"boy" | "en", string>>;
  olcuNotu: string;
  olcuHatasi: string;
  digerKenar: string;
  cevir: string;
  aciklik: string;
  teklif: string;
  tahmin: string;
}

export interface TasMetni {
  foto: FotoMetni;
  ornekUyari: string;
  dilSecimi: string;
  stokBaslik: string;
  stokGiris: string;
  hepsi: string;
  filtre: string;
  geri: string;
  tur: Record<TasTuru, string>;
  yuzey: Record<Yuzey, string>;
  olcu: string;
  kalinlik: string;
  yuzeyAdi: string;
  turAdi: string;
  lot: string;
  stok: string;
  fiyat: string;
  fiyatSor: string;
  fiyatSorNotu: string;
  stokBos: string;
  guncelStok: string;
  guncelStokNotu: string;
  guncelFiyat: string;
  dogrulandi: (tarih: string) => string;
  satildi: string;
  satildiNotu: string;
  plakaAdet: (n: number) => string;
  gorunum: string;
  plakaGorunumu: string;
  mekan: Record<MekanAdi, string>;
  mekanAciklama: (mekan: string, plaka: string, dizilim: string) => string;
  mekanNotu: string;
  mekanHata: string;
  yukleniyor: string;
  yakindan: string;
  kapat: string;
  dizilimAdi: string;
  dizilim: Record<Dizilim, string>;
  dizilimNotu: Record<Dizilim, string>;
  kelebekYok: string;
  hesapBaslik: string;
  olcuBicimi: string;
  alanGir: string;
  olcuGir: string;
  alanEtiket: string;
  en: string;
  boy: string;
  adet: string;
  satirEkle: string;
  satirSil: (n: number) => string;
  satir: (n: number) => string;
  fire: string;
  fireNotu: string;
  olcuBekleniyor: string;
  olcuHatasi: string;
  belirsizSayi: string;
  gerekenPlaka: string;
  netAlan: string;
  fireliAlan: string;
  alinanAlan: string;
  tutar: string;
  tutarNotu: string;
  eksik: (stok: number, eksik: number) => string;
  sigmayan: (satirlar: string) => string;
  kesimNotu: string;
  katNotu: (kat: number) => string;
  teklifBaslik: string;
  teklifAc: string;
  whatsapp: string;
  eposta: string;
  gizlilik: string;
  ornekAlici: string;
  gizlilikSayfasi: string;
  mesaj: (m: MesajAlani) => string;
  konu: (plaka: string, kod: string) => string;
  ozetBaslik: string;
  ozetDegil: string;
  ozetYok: string;
  ozetYokNotu: string;
  tarih: string;
  kod: string;
  birimFiyat: string;
  yazdir: string;
  paylas: string;
  kopyalandi: string;
  yazdirNotu: string;
  duzenle: string;
  doldur: string;
  alici: string;
  yetkili: string;
  teslim: string;
  kosullar: string[];
}

export const METIN: Record<TasDili, TasMetni> = {
  tr: {
    foto: {
      ac: "Kendi mekânınızda görün",
      baslik: "Kendi mekânınızda",
      ipuclari: ["Tezgâhın, duvarın ya da zeminin tamamı karede olsun.", "Işıkları açın, flaş kullanmayın.", "Hafif yandan ve yukarıdan çekin."],
      cek: "Fotoğraf çekin",
      galeri: "Galeriden seçin",
      gizlilik: "Fotoğrafın küçültülmüş kopyası yalnızca yüzeyi bulmak için sunucumuza gider ve orada saklanmaz. Karede insan ya da belge olmasın.",
      fotografiniz: "Fotoğrafınız",
      dokun: "Taşla kaplanacak yüzeye dokunun.",
      ekleNotu: "Eksik kalan yere dokunun ya da parmağınızla boyayın.",
      cikarNotu: "Taş olmaması gereken yere dokunun ya da parmağınızla silin.",
      koseNotu: "Dört köşeyi yüzeyin köşelerine taşıyın. Renkli kenar, aşağıda ölçüsünü yazdığınız kenardır.",
      araniyor: "Yüzey aranıyor…",
      bulunamadi: "Yüzey bulunamadı. Yüzeyin başka bir yerine dokunun, parmağınızla boyayın ya da “Köşeler” ile işaretleyin.",
      acilamadi: "Fotoğraf açılamadı. Başka bir fotoğraf seçin.",
      koseHatasi: "Köşeler üst üste biniyor ya da kenarlar birbirini kesiyor. “Köşeler” ile düzeltin.",
      cizimHatasi: "Taş görüntüsü hazırlanamadı. Bağlantınızı kontrol edip plakayı yeniden seçin.",
      oranNotu: "Yüzey çok uzun ya da çok dar hesaplandı; damar yanlış ölçekte olabilir. “Köşeler” ile dört köşeyi gerçek yerlerine taşıyın.",
      uyari: {
        karanlik: "Fotoğraf karanlık; taş gerçekte göründüğünden farklı çıkabilir. Işıkları açıp yeniden çekin.",
        bulanik: "Fotoğraf bulanık görünüyor. Telefonu sabit tutup yeniden çekin.",
      },
      araclar: "Araçlar",
      arac: { bak: "Karşılaştır", ekle: "Ekle", cikar: "Çıkar", kose: "Köşeler" },
      kose: ["Sol arka köşe", "Sağ arka köşe", "Sağ ön köşe", "Sol ön köşe"],
      koselerleSec: "Köşelerin içini kapla",
      geriAl: "Geri al",
      yeniFoto: "Başka fotoğraf",
      once: "Önceki hâli",
      karsilastir: "Önceki ve sonraki hâli karşılaştır",
      yuzeyTuru: "Kaplanacak yüzey",
      tur: { tezgah: "Tezgâh", duvar: "Duvar", zemin: "Zemin" },
      kenar: { yatay: { boy: "Yüzeyin derinliği (cm)", en: "Yüzeyin genişliği (cm)" }, duvar: { boy: "Yüzeyin yüksekliği (cm)", en: "Yüzeyin genişliği (cm)" } },
      olcuNotu: "Damarların ölçeği bu ölçüden hesaplanır. Yüzeyin tahmini boyutu:",
      olcuHatasi: "5 ile 2000 arasında bir sayı yazın.",
      digerKenar: "Diğer kenarın ölçüsünü yaz",
      cevir: "Damarı çevir",
      aciklik: "Taşın açık / koyu ayarı",
      teklif: "Bu plaka ve ölçüyle hesapla",
      tahmin: "Görüntü tahminidir; ölçüler sipariş için kullanılamaz. Renk ekrana ve ışığa göre değişir.",
    },
    ornekUyari: "Kurgusal örnek: firma, plakalar, lotlar ve fiyatlar gerçek değildir. Dokular bilgisayarda üretildi.",
    dilSecimi: "Dil",
    stokBaslik: "Stoktaki plakalar",
    stokGiris: "Bir plaka seçin; mekânda görün, metrajınızı hesaplayın.",
    hepsi: "Hepsi",
    filtre: "Taş türü",
    geri: "Bütün plakalar",
    tur: { mermer: "Mermer", traverten: "Traverten", oniks: "Oniks", granit: "Granit" },
    yuzey: { cilali: "Cilalı", honlu: "Honlu", dolgulu: "Dolgulu, honlu" },
    olcu: "Plaka ölçüsü",
    kalinlik: "Kalınlık",
    yuzeyAdi: "Yüzey",
    turAdi: "Taş",
    lot: "Lot",
    stok: "Stok",
    fiyat: "m² fiyatı",
    fiyatSor: "Fiyat sorunuz",
    fiyatSorNotu: "Fiyatı ihracatçı bildirir; hesabınızı göndererek teklif isteyin.",
    stokBos: "Şu anda listelenen plaka yok.",
    guncelStok: "Güncel stok için sorun",
    guncelStokNotu: "Güncel stok sayısı doğrulanmadı; teklif isterken stoku da sorun.",
    guncelFiyat: "Güncel fiyat için sorun",
    dogrulandi: (t) => `İhracatçı ${t} tarihinde bildirdi`,
    satildi: "Bu plaka artık stokta değil",
    satildiNotu: "Stoktaki diğer plakalara bakabilirsiniz.",
    plakaAdet: (n) => `${n} plaka`,
    gorunum: "Görünüm",
    plakaGorunumu: "Plaka",
    mekan: { banyo: "Banyo", lobi: "Otel lobisi", mutfak: "Mutfak adası" },
    mekanAciklama: (m, p, d) => `${m} görünümü: ${p}, ${d}`,
    mekanNotu: "Damarlar gerçek ölçekte. Ekran rengi taşın renginden farklı olabilir.",
    mekanHata: "Mekân görseli yüklenemedi. Bağlantınızı kontrol edip yeniden seçin.",
    yukleniyor: "Hazırlanıyor…",
    yakindan: "Dokuya yakından bak",
    kapat: "Kapat",
    dizilimAdi: "Dizilim",
    dizilim: { duz: "Düz", ikili: "2'li kelebek", dortlu: "4'lü kelebek" },
    dizilimNotu: {
      duz: "Plakalar aynı yönde yan yana gelir.",
      ikili: "Ardışık iki plaka kitap gibi açılır; damarlar ek yerinde aynalanır.",
      dortlu: "Dört plaka ortada buluşur; damarlar iki yönde aynalanır.",
    },
    kelebekYok: "Bu taşın deseni yönsüz olduğu için kelebek dizilim sunulmuyor.",
    hesapBaslik: "Projeniz için hesap",
    olcuBicimi: "Ölçüyü nasıl gireceksiniz?",
    alanGir: "Toplam m²",
    olcuGir: "En × boy",
    alanEtiket: "Kaplanacak alan (m²)",
    en: "En (cm)",
    boy: "Boy (cm)",
    adet: "Adet",
    satirEkle: "Ölçü ekle",
    satirSil: (n) => `${n}. ölçüyü sil`,
    satir: (n) => `${n}. ölçü`,
    fire: "Fire (%)",
    fireNotu: "Kesim ve damar eşleştirme payı. Ustanızın önerdiği oranı yazabilirsiniz.",
    olcuBekleniyor: "Ölçünüzü yazın, kaç plaka gerektiğini gösterelim.",
    olcuHatasi: "Ölçüler sıfırdan büyük sayı, fire 0 ile 50 arasında olmalı.",
    belirsizSayi: "Binlik ayırıcı kullanmadan yazın: 1250 ya da 1,25",
    gerekenPlaka: "Gereken plaka",
    netAlan: "Net alan",
    fireliAlan: "Fire dahil",
    alinanAlan: "Alınacak alan",
    tutar: "Tahmini tutar",
    tutarNotu: "Plakalar bütün satılır. Nakliye, ambalaj, kesim, sigorta ve vergi dahil değildir.",
    eksik: (s, e) => `Bu lottan stokta ${s} plaka var; ${e} plaka eksik kalıyor. Başka lotta renk ve damar değişebilir.`,
    sigmayan: (s) => `${s} tek plakadan çıkmaz; ek yeri olur.`,
    kesimNotu: "Parçalar plakaya tam bölünmediği için alan hesabından daha çok plaka gerekiyor.",
    katNotu: (k) => `Kelebek dizilim için plaka sayısı ${k === 4 ? "4'ün" : `${k}'nin`} en yakın üst katına yuvarlandı.`,
    teklifBaslik: "Teklif isteyin",
    teklifAc: "Teklif özetini aç (yazdır / PDF)",
    whatsapp: "WhatsApp ile gönder",
    eposta: "E-posta ile gönder",
    gizlilik: "Adınızı ya da telefonunuzu istemiyoruz. Mesaj kendi uygulamanızda açılır, göndermeden değiştirebilirsiniz.",
    ornekAlici: "Örnek firmanın iletişim bilgisi yoktur: mesajın kime gideceğini siz seçersiniz.",
    gizlilikSayfasi: "Gizlilik",
    mesaj: (m) =>
      `Merhaba ${m.firma}, bu plaka için teklif rica ediyorum:\n${m.plaka} (lot ${m.lot})\nDizilim: ${m.dizilim}\nNet alan: ${m.net}\nPlaka: ${m.adet} (${m.alinan})${m.tutar ? `\nTahmini tutar: ${m.tutar}` : ""}\nÖzet kodu: ${m.kod}\n${m.adres}`,
    konu: (p, k) => `Teklif talebi: ${p} (${k})`,
    ozetBaslik: "Teklif özeti",
    ozetDegil: "Tahminidir; proforma fatura ya da bağlayıcı teklif değildir.",
    ozetYok: "Bu özet açılamadı",
    ozetYokNotu: "Bağlantı eksik ya da plaka artık stokta değil. Plakayı yeniden seçip hesabı tekrarlayın.",
    tarih: "Tarih",
    kod: "Özet kodu",
    birimFiyat: "m² fiyatı",
    yazdir: "Yazdır ya da PDF kaydet",
    paylas: "Bağlantıyı paylaş",
    kopyalandi: "Bağlantı kopyalandı",
    yazdirNotu: "Yazdırma açılmazsa sayfayı telefonunuzun tarayıcısında açın ya da bağlantıyı paylaşın.",
    duzenle: "Hesabı değiştir",
    doldur: "Elle doldurulur",
    alici: "Alıcı firma",
    yetkili: "Yetkili",
    teslim: "Teslim yeri ve şekli",
    kosullar: [
      "Fiyat ve stok, bağlantı açıldığı andaki stok kaydından gelir; ihracatçı onaylayana kadar değişebilir.",
      "Nakliye, ambalaj, kesim, sigorta ve vergi dahil değildir.",
      "Doğal taşta renk ve damar plakadan plakaya değişir; sevkten önce lot fotoğrafı isteyin.",
    ],
  },
  en: {
    foto: {
      ac: "See it in your own space",
      baslik: "In your own space",
      ipuclari: ["Fit the whole countertop, wall or floor in the picture.", "Turn the lights on and do not use flash.", "Shoot from slightly above and to one side."],
      cek: "Take a photo",
      galeri: "Choose from gallery",
      gizlilik: "A reduced copy of the photo is sent to our server only to find the surface and is not stored there. Keep people and documents out of the picture.",
      fotografiniz: "Your photo",
      dokun: "Tap the surface you want to cover with stone.",
      ekleNotu: "Tap a missing area or paint it with your finger.",
      cikarNotu: "Tap an area that should not be stone or erase it with your finger.",
      koseNotu: "Move the four points to the corners of the surface. The coloured edge is the one whose size you enter below.",
      araniyor: "Finding the surface…",
      bulunamadi: "No surface found. Tap another spot, paint it with your finger or mark it with “Corners”.",
      acilamadi: "The photo could not be opened. Choose another photo.",
      koseHatasi: "The corners overlap or cross. Fix them with “Corners”.",
      cizimHatasi: "The stone image could not be prepared. Check your connection and select the slab again.",
      oranNotu: "The surface came out very long or very narrow, so the veins may be the wrong size. Use “Corners” to move the four points to the real corners.",
      uyari: {
        karanlik: "The photo is dark, so the stone may look different in reality. Turn the lights on and take it again.",
        bulanik: "The photo looks blurred. Hold the phone steady and take it again.",
      },
      araclar: "Tools",
      arac: { bak: "Compare", ekle: "Add", cikar: "Remove", kose: "Corners" },
      kose: ["Back left corner", "Back right corner", "Front right corner", "Front left corner"],
      koselerleSec: "Cover the area inside the corners",
      geriAl: "Undo",
      yeniFoto: "Another photo",
      once: "Before",
      karsilastir: "Compare before and after",
      yuzeyTuru: "Surface to cover",
      tur: { tezgah: "Countertop", duvar: "Wall", zemin: "Floor" },
      kenar: { yatay: { boy: "Depth of the surface (cm)", en: "Width of the surface (cm)" }, duvar: { boy: "Height of the surface (cm)", en: "Width of the surface (cm)" } },
      olcuNotu: "The scale of the veins is worked out from this size. Estimated surface:",
      olcuHatasi: "Enter a number between 5 and 2000.",
      digerKenar: "Enter the other edge instead",
      cevir: "Rotate the veining",
      aciklik: "Brightness of the stone",
      teklif: "Calculate with this slab and size",
      tahmin: "The image is an estimate; do not order from these sizes. Colour varies with the screen and the light.",
    },
    ornekUyari: "Fictional sample: the company, slabs, lots and prices are not real. Textures are computer generated.",
    dilSecimi: "Language",
    stokBaslik: "Slabs in stock",
    stokGiris: "Pick a slab, see it in a room and work out your quantities.",
    hepsi: "All",
    filtre: "Stone type",
    geri: "All slabs",
    tur: { mermer: "Marble", traverten: "Travertine", oniks: "Onyx", granit: "Granite" },
    yuzey: { cilali: "Polished", honlu: "Honed", dolgulu: "Filled and honed" },
    olcu: "Slab size",
    kalinlik: "Thickness",
    yuzeyAdi: "Finish",
    turAdi: "Stone",
    lot: "Lot",
    stok: "In stock",
    fiyat: "Price per m²",
    fiyatSor: "On request",
    fiyatSorNotu: "The exporter provides the price. Send your quantities to request a quote.",
    stokBos: "No slabs are listed right now.",
    guncelStok: "Ask for current stock",
    guncelStokNotu: "The current stock has not been confirmed; ask about it when you request your quote.",
    guncelFiyat: "Ask for current price",
    dogrulandi: (t) => `Reported by the exporter on ${t}`,
    satildi: "This slab is no longer in stock",
    satildiNotu: "You can look at the other slabs in stock.",
    plakaAdet: (n) => `${n} ${n === 1 ? "slab" : "slabs"}`,
    gorunum: "View",
    plakaGorunumu: "Slab",
    mekan: { banyo: "Bathroom", lobi: "Hotel lobby", mutfak: "Kitchen island" },
    mekanAciklama: (m, p, d) => `${m} view: ${p}, ${d}`,
    mekanNotu: "Veining is shown at true scale. Colours on screen may differ from the stone.",
    mekanHata: "The room image could not be loaded. Check your connection and select it again.",
    yukleniyor: "Preparing…",
    yakindan: "Look closer at the texture",
    kapat: "Close",
    dizilimAdi: "Layout",
    dizilim: { duz: "Straight", ikili: "Bookmatch", dortlu: "4-way match" },
    dizilimNotu: {
      duz: "Slabs sit side by side, all facing the same way.",
      ikili: "Two consecutive slabs open like a book; the veins mirror at the joint.",
      dortlu: "Four slabs meet at the centre; the veins mirror in both directions.",
    },
    kelebekYok: "This stone has no directional pattern, so bookmatching is not offered.",
    hesapBaslik: "Quantities for your project",
    olcuBicimi: "How would you like to enter the size?",
    alanGir: "Total m²",
    olcuGir: "Width × length",
    alanEtiket: "Area to cover (m²)",
    en: "Width (cm)",
    boy: "Length (cm)",
    adet: "Quantity",
    satirEkle: "Add a size",
    satirSil: (n) => `Remove size ${n}`,
    satir: (n) => `Size ${n}`,
    fire: "Waste (%)",
    fireNotu: "Allowance for cutting and vein matching. Enter the rate your fabricator recommends.",
    olcuBekleniyor: "Enter your size to see how many slabs you need.",
    olcuHatasi: "Sizes must be numbers above zero, and waste between 0 and 50.",
    belirsizSayi: "Write the number without a thousands separator: 1250 or 1.25",
    gerekenPlaka: "Slabs needed",
    netAlan: "Net area",
    fireliAlan: "Including waste",
    alinanAlan: "Area to order",
    tutar: "Estimated total",
    tutarNotu: "Slabs are sold whole. Freight, packing, cutting, insurance and taxes are not included.",
    eksik: (s, e) => `This lot has ${s} ${s === 1 ? "slab" : "slabs"} in stock, ${e} short of what you need. Colour and veining may vary in another lot.`,
    sigmayan: (s) => `${s} cannot be cut from a single slab; there will be a joint.`,
    kesimNotu: "Your pieces do not divide evenly into a slab, so you need more slabs than the area alone suggests.",
    katNotu: (k) => `Slab count is rounded up to a multiple of ${k} for matching.`,
    teklifBaslik: "Request a quote",
    teklifAc: "Open quote summary (print / PDF)",
    whatsapp: "Send on WhatsApp",
    eposta: "Send by email",
    gizlilik: "We do not ask for your name or phone number. The message opens in your own app and you can edit it before sending.",
    ornekAlici: "The sample company has no contact details: you choose who receives the message.",
    gizlilikSayfasi: "Privacy",
    mesaj: (m) =>
      `Hello ${m.firma}, I would like a quote for this slab:\n${m.plaka} (lot ${m.lot})\nLayout: ${m.dizilim}\nNet area: ${m.net}\nSlabs: ${m.adet} (${m.alinan})${m.tutar ? `\nEstimated total: ${m.tutar}` : ""}\nSummary code: ${m.kod}\n${m.adres}`,
    konu: (p, k) => `Quote request: ${p} (${k})`,
    ozetBaslik: "Quote summary",
    ozetDegil: "This is an estimate, not a proforma invoice or a binding offer.",
    ozetYok: "This summary could not be opened",
    ozetYokNotu: "The link is incomplete or the slab is no longer in stock. Select the slab and work out your quantities again.",
    tarih: "Date",
    kod: "Summary code",
    birimFiyat: "Price per m²",
    yazdir: "Print or save as PDF",
    paylas: "Share link",
    kopyalandi: "Link copied",
    yazdirNotu: "If printing does not open, open this page in your phone's browser or share the link.",
    duzenle: "Change quantities",
    doldur: "To be filled in by hand",
    alici: "Buyer company",
    yetkili: "Contact person",
    teslim: "Delivery place and terms",
    kosullar: [
      "Price and stock come from the stock record at the time the link is opened and may change until the exporter confirms.",
      "Freight, packing, cutting, insurance and taxes are not included.",
      "Colour and veining vary from slab to slab in natural stone; ask for photos of the lot before shipment.",
    ],
  },
  ar: {
    foto: {
      ac: "شاهد الحجر في مكانك",
      baslik: "في مكانك",
      ipuclari: ["اجعل سطح العمل أو الجدار أو الأرضية كاملًا داخل الصورة.", "أضئ الأنوار ولا تستخدم الفلاش.", "صوّر من الأعلى قليلًا ومن الجانب قليلًا."],
      cek: "التقط صورة",
      galeri: "اختر من الصور",
      gizlilik: "تُرسل نسخة مصغّرة من الصورة إلى خادمنا للعثور على السطح فقط ولا تُحفظ هناك. لا تصوّر أشخاصًا أو مستندات.",
      fotografiniz: "صورتك",
      dokun: "المس السطح الذي تريد تغطيته بالحجر.",
      ekleNotu: "المس الجزء الناقص أو لوّنه بإصبعك.",
      cikarNotu: "المس الجزء الذي يجب ألّا يُغطّى بالحجر أو امسحه بإصبعك.",
      koseNotu: "انقل النقاط الأربع إلى زوايا السطح. الحافة الملوّنة هي التي تكتب مقاسها في الأسفل.",
      araniyor: "جارٍ البحث عن السطح…",
      bulunamadi: "لم يُعثر على السطح. المس موضعًا آخر أو لوّنه بإصبعك أو حدّده باستخدام «الزوايا».",
      acilamadi: "تعذّر فتح الصورة. اختر صورة أخرى.",
      koseHatasi: "الزوايا متداخلة أو متقاطعة. صحّحها باستخدام «الزوايا».",
      cizimHatasi: "تعذّر تجهيز صورة الحجر. تحقق من الاتصال ثم اختر اللوح مرة أخرى.",
      oranNotu: "يبدو السطح طويلًا جدًا أو ضيقًا جدًا، وقد يكون مقياس العروق غير صحيح. استخدم «الزوايا» لنقل النقاط الأربع إلى الزوايا الحقيقية.",
      uyari: {
        karanlik: "الصورة مظلمة، وقد يبدو الحجر مختلفًا في الواقع. أضئ الأنوار والتقطها من جديد.",
        bulanik: "تبدو الصورة غير واضحة. ثبّت الهاتف والتقطها من جديد.",
      },
      araclar: "الأدوات",
      arac: { bak: "مقارنة", ekle: "إضافة", cikar: "إزالة", kose: "الزوايا" },
      kose: ["الزاوية الخلفية اليسرى", "الزاوية الخلفية اليمنى", "الزاوية الأمامية اليمنى", "الزاوية الأمامية اليسرى"],
      koselerleSec: "غطِّ المساحة داخل الزوايا",
      geriAl: "تراجع",
      yeniFoto: "صورة أخرى",
      once: "قبل",
      karsilastir: "قارن بين ما قبل وما بعد",
      yuzeyTuru: "السطح المراد تغطيته",
      tur: { tezgah: "سطح عمل", duvar: "جدار", zemin: "أرضية" },
      kenar: { yatay: { boy: "عمق السطح (سم)", en: "عرض السطح (سم)" }, duvar: { boy: "ارتفاع السطح (سم)", en: "عرض السطح (سم)" } },
      olcuNotu: "يُحسب مقياس العروق من هذا المقاس. المقاس التقديري للسطح:",
      olcuHatasi: "اكتب رقمًا بين 5 و2000.",
      digerKenar: "اكتب مقاس الحافة الأخرى",
      cevir: "أدِر العروق",
      aciklik: "سطوع الحجر",
      teklif: "احسب بهذا اللوح وهذا المقاس",
      tahmin: "الصورة تقديرية، فلا تعتمد على هذه المقاسات في الطلب. يختلف اللون حسب الشاشة والإضاءة.",
    },
    ornekUyari: "نموذج خيالي: الشركة والألواح والدفعات والأسعار غير حقيقية، والنقوش مُولّدة بالحاسوب.",
    dilSecimi: "اللغة",
    stokBaslik: "الألواح المتوفرة",
    stokGiris: "اختر لوحًا وشاهده في المكان واحسب الكمية التي تحتاجها.",
    hepsi: "الكل",
    filtre: "نوع الحجر",
    geri: "كل الألواح",
    tur: { mermer: "رخام", traverten: "ترافرتين", oniks: "أونيكس", granit: "غرانيت" },
    yuzey: { cilali: "مصقول لامع", honlu: "مصقول مطفأ", dolgulu: "معبأ المسام ومطفأ" },
    olcu: "مقاس اللوح",
    kalinlik: "السماكة",
    yuzeyAdi: "التشطيب",
    turAdi: "الحجر",
    lot: "الدفعة",
    stok: "المخزون",
    fiyat: "سعر المتر المربع",
    fiyatSor: "عند الطلب",
    fiyatSorNotu: "يحدّد المصدّر السعر. أرسل الكميات المطلوبة للحصول على عرض سعر.",
    stokBos: "لا توجد ألواح معروضة حاليًا.",
    guncelStok: "اسأل عن المخزون الحالي",
    guncelStokNotu: "لم يُؤكَّد المخزون الحالي؛ اسأل عنه عند طلب عرض السعر.",
    guncelFiyat: "اسأل عن السعر الحالي",
    dogrulandi: (t) => `أبلغ عنه المصدّر بتاريخ ${t}`,
    satildi: "لم يعد هذا اللوح متوفرًا",
    satildiNotu: "يمكنك الاطلاع على الألواح الأخرى المتوفرة.",
    plakaAdet: (n) => `عدد الألواح: ${n}`,
    gorunum: "العرض",
    plakaGorunumu: "اللوح",
    mekan: { banyo: "حمّام", lobi: "ردهة فندق", mutfak: "جزيرة مطبخ" },
    mekanAciklama: (m, p, d) => `عرض ${m}: ${p}، ${d}`,
    mekanNotu: "العروق معروضة بمقياسها الحقيقي. قد تختلف الألوان على الشاشة عن لون الحجر.",
    mekanHata: "تعذّر تحميل صورة المكان. تحقق من الاتصال ثم اختره مرة أخرى.",
    yukleniyor: "جارٍ التحضير…",
    yakindan: "انظر إلى النقش عن قرب",
    kapat: "إغلاق",
    dizilimAdi: "طريقة التركيب",
    dizilim: { duz: "مستقيم", ikili: "متناظر (Bookmatch)", dortlu: "متناظر رباعي" },
    dizilimNotu: {
      duz: "توضع الألواح جنبًا إلى جنب في الاتجاه نفسه.",
      ikili: "لوحان متتاليان يُفتحان مثل الكتاب، فتتناظر العروق عند الفاصل.",
      dortlu: "تلتقي أربعة ألواح في الوسط، فتتناظر العروق في الاتجاهين.",
    },
    kelebekYok: "نقش هذا الحجر بلا اتجاه، لذلك لا يتوفر التركيب المتناظر.",
    hesapBaslik: "احسب كمية مشروعك",
    olcuBicimi: "كيف تريد إدخال المقاس؟",
    alanGir: "إجمالي م²",
    olcuGir: "العرض × الطول",
    alanEtiket: "المساحة المطلوب تغطيتها (م²)",
    en: "العرض (سم)",
    boy: "الطول (سم)",
    adet: "العدد",
    satirEkle: "أضف مقاسًا",
    satirSil: (n) => `احذف المقاس ${n}`,
    satir: (n) => `المقاس ${n}`,
    fire: "الهدر (%)",
    fireNotu: "نسبة إضافية للقص ومطابقة العروق. يمكنك كتابة النسبة التي ينصح بها المنفّذ.",
    olcuBekleniyor: "أدخل المقاس لنعرض عدد الألواح المطلوبة.",
    olcuHatasi: "يجب أن تكون المقاسات أرقامًا أكبر من الصفر، والهدر بين 0 و50.",
    belirsizSayi: "اكتب الرقم دون فاصل الآلاف: 1250 أو 1.25",
    gerekenPlaka: "الألواح المطلوبة",
    netAlan: "المساحة الصافية",
    fireliAlan: "مع الهدر",
    alinanAlan: "المساحة المطلوب شراؤها",
    tutar: "الإجمالي التقديري",
    tutarNotu: "تُباع الألواح كاملة. لا يشمل السعر الشحن والتغليف والقص والتأمين والضرائب.",
    eksik: (s, e) => `عدد الألواح المتوفرة من هذه الدفعة: ${s}، وعدد الألواح الناقصة: ${e}. قد يختلف اللون والعروق في دفعة أخرى.`,
    sigmayan: (s) => `لا يمكن قصّ ما يلي من لوح واحد، وستظهر وصلة: ${s}`,
    kesimNotu: "لأن مقاسات القطع لا تملأ اللوح دون فضلات، تحتاج إلى ألواح أكثر مما تشير إليه المساحة وحدها.",
    katNotu: (k) => `رُفع عدد الألواح إلى أقرب مضاعف للعدد ${k} من أجل التناظر.`,
    teklifBaslik: "اطلب عرض سعر",
    teklifAc: "افتح ملخص العرض (طباعة / PDF)",
    whatsapp: "أرسل عبر واتساب",
    eposta: "أرسل بالبريد الإلكتروني",
    gizlilik: "لا نطلب اسمك أو رقم هاتفك. تُفتح الرسالة في تطبيقك ويمكنك تعديلها قبل الإرسال.",
    ornekAlici: "لا توجد بيانات اتصال للشركة النموذجية: أنت من يختار مستلم الرسالة.",
    gizlilikSayfasi: "الخصوصية",
    mesaj: (m) =>
      `مرحبًا ${m.firma}، أرغب في الحصول على عرض سعر لهذا اللوح:\n${m.plaka} (الدفعة ${m.lot})\nطريقة التركيب: ${m.dizilim}\nالمساحة الصافية: ${m.net}\nعدد الألواح: ${m.adet} (${m.alinan})${m.tutar ? `\nالإجمالي التقديري: ${m.tutar}` : ""}\nرمز الملخص: ${m.kod}\n${m.adres}`,
    konu: (p, k) => `طلب عرض سعر: ${p} (${k})`,
    ozetBaslik: "ملخص عرض السعر",
    ozetDegil: "هذا تقدير، وليس فاتورة مبدئية (Proforma) ولا عرضًا ملزمًا.",
    ozetYok: "تعذّر فتح هذا الملخص",
    ozetYokNotu: "الرابط غير مكتمل أو لم يعد اللوح متوفرًا. اختر اللوح وأعد الحساب.",
    tarih: "التاريخ",
    kod: "رمز الملخص",
    birimFiyat: "سعر المتر المربع",
    yazdir: "اطبع أو احفظ بصيغة PDF",
    paylas: "شارك الرابط",
    kopyalandi: "نُسخ الرابط",
    yazdirNotu: "إذا لم تظهر نافذة الطباعة، فافتح الصفحة في متصفح هاتفك أو شارك الرابط.",
    duzenle: "تعديل الحساب",
    doldur: "يُملأ بخط اليد",
    alici: "الشركة المشترية",
    yetkili: "الشخص المسؤول",
    teslim: "مكان التسليم وشروطه",
    kosullar: [
      "السعر والمخزون مأخوذان من سجل المخزون وقت فتح الرابط، وقد يتغيران حتى يؤكدهما المصدّر.",
      "لا يشمل السعر الشحن والتغليف والقص والتأمين والضرائب.",
      "يختلف لون الحجر الطبيعي وعروقه من لوح إلى آخر؛ اطلب صور الدفعة قبل الشحن.",
    ],
  },
};
