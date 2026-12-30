// /dogal-tas tanıtım sayfasının metni. Yalnızca bugün çalışan özellikler yazılır; gerçek stok kurulumu pilotla planlanır.
import type { TasDili } from "./tip";

export interface TanitimMetni {
  baslik: string;
  aciklama: string;
  h1: string;
  giris: string;
  dene: string;
  plakaAc: string;
  mekanBaslik: string;
  mekanGiris: string;
  adimBaslik: string;
  adimlar: [string, string][];
  etiketBaslik: string;
  etiketMetin: string;
  etiketQr: string;
  durustBaslik: string;
  durust: [string, string][];
  kapanis: string;
  makine: string;
}

export const TANITIM: Record<TasDili, TanitimMetni> = {
  tr: {
    baslik: "Mermer ve doğal taş ihracatçıları için showroom",
    aciklama: "Alıcınız QR'ı okutur; stok plakanızı mekânda görür, metrajını hesaplar ve teklif ister. Uygulama indirmeden.",
    h1: "Plakanız, alıcınızın telefonunda açılsın.",
    giris: "Alıcınız QR'ı okutur ya da bağlantıya dokunur. Plakayı kelebek dizilimde ve mekânda görür, kaç plaka gerektiğini hesaplar, teklif ister. Uygulama indirmez.",
    dene: "Canlı showroom'u deneyin",
    plakaAc: "Bu plakayı açın",
    mekanBaslik: "Aynı plaka, projedeki yerinde",
    mekanGiris: "Damarlar plakanın gerçek ölçüsüyle yerleşir. Bir görsele dokunun, showroom o görünümle açılsın.",
    adimBaslik: "Fuarda beş dakikada ne olur?",
    adimlar: [
      ["Okutur", "Plakanın üstündeki QR o lotun sayfasını açar: doku, ölçü, kalınlık, stok."],
      ["Görür", "Düz, 2'li ve 4'lü kelebek dizilimi banyo, otel lobisi ve mutfak adasında dener."],
      ["Hesaplar", "Metrekare ya da en × boy girer; fire dahil plaka sayısını ve tahmini tutarı görür."],
      ["İster", "Özeti yazdırır ya da WhatsApp ve e-postayla size gönderir. Mesajda lot, metraj ve özet kodu hazırdır."],
    ],
    etiketBaslik: "Her lota kendi QR'ı",
    etiketMetin: "Etiketteki kod gerçektir; telefonunuzla okutun. Sayfa telefonun diline göre Türkçe, İngilizce ya da Arapça açılır.",
    etiketQr: "Okutun, plaka açılsın",
    durustBaslik: "Bilmeniz gerekenler",
    durust: [
      ["Bu bir demo mu?", "Evet. Örnek Taş kurgusal bir firmadır; plakalar, fiyatlar ve lotlar gerçek değildir. Kendi stokunuzla kurulum, pilot görüşmesinde planlanır."],
      ["Hesap bağlayıcı mı?", "Hayır. Özet tahminidir ve üstünde yazar. Proforma faturayı siz düzenlersiniz."],
      ["Alıcının bilgisini topluyor musunuz?", "Hayır. Sayfa ad, telefon ya da e-posta istemez. Mesaj alıcının kendi uygulamasından size gelir."],
    ],
    kapanis: "Bir plaka seçin, mekânda görün.",
    makine: "Makine üreticisi misiniz?",
  },
  en: {
    baslik: "A phone showroom for marble and natural stone exporters",
    aciklama: "Your buyer scans a QR code, sees your slab in a room, works out quantities and requests a quote. No app to install.",
    h1: "Your slab, open on the buyer's phone.",
    giris: "Your buyer scans a QR code or taps a link, sees the slab bookmatched and in a room, works out how many slabs are needed and requests a quote. No app to install.",
    dene: "Try the live showroom",
    plakaAc: "Open this slab",
    mekanBaslik: "The same slab, where it will be used",
    mekanGiris: "Veins are placed at the slab's true size. Tap an image to open the showroom in that view.",
    adimBaslik: "Five minutes at your stand",
    adimlar: [
      ["Scan", "The QR code on the slab opens the page for that lot: texture, size, thickness and stock."],
      ["See", "Buyers try straight, bookmatch and 4-way layouts in a bathroom, a hotel lobby and on a kitchen island."],
      ["Work it out", "They enter square metres or width × length and see the slab count, including waste, and an estimated total."],
      ["Ask", "They print the summary or send it to you on WhatsApp or by email, with lot, quantities and summary code filled in."],
    ],
    etiketBaslik: "A QR code for every lot",
    etiketMetin: "The code on this label is real, so scan it with your phone. The page opens in Turkish, English or Arabic, following the phone's language.",
    etiketQr: "Scan to open the slab",
    durustBaslik: "Good to know",
    durust: [
      ["Is this a demo?", "Yes. Örnek Taş is a fictional company; its slabs, prices and lots are not real. Setting up your own stock is planned with you as a pilot."],
      ["Is the calculation binding?", "No. The summary is an estimate and says so. You issue the proforma invoice."],
      ["Do you collect buyer details?", "No. The page does not ask for a name, phone number or email. The message reaches you from the buyer's own app."],
    ],
    kapanis: "Pick a slab and see it in a room.",
    makine: "Do you make machines?",
  },
  ar: {
    baslik: "معرض على الهاتف لمصدّري الرخام والحجر الطبيعي",
    aciklama: "يمسح المشتري رمز QR فيرى لوحك في المكان ويحسب الكمية ويطلب عرض سعر، دون تثبيت أي تطبيق.",
    h1: "لوحك مفتوح على هاتف المشتري.",
    giris: "يمسح المشتري رمز QR أو يفتح الرابط، فيرى اللوح بتركيب متناظر وفي المكان، ويحسب عدد الألواح المطلوبة، ويطلب عرض سعر. دون تثبيت أي تطبيق.",
    dene: "جرّب المعرض المباشر",
    plakaAc: "افتح هذا اللوح",
    mekanBaslik: "اللوح نفسه في مكان استخدامه",
    mekanGiris: "توضع العروق بمقاس اللوح الحقيقي. المس صورة لفتح المعرض على هذا العرض.",
    adimBaslik: "خمس دقائق في جناحك",
    adimlar: [
      ["يمسح", "رمز QR على اللوح يفتح صفحة تلك الدفعة: النقش والمقاس والسماكة والمخزون."],
      ["يشاهد", "يجرّب التركيب المستقيم والمتناظر والرباعي في حمّام وردهة فندق وعلى جزيرة مطبخ."],
      ["يحسب", "يدخل المساحة أو العرض × الطول، فيرى عدد الألواح مع الهدر والإجمالي التقديري."],
      ["يطلب", "يطبع الملخص أو يرسله إليك عبر واتساب أو البريد الإلكتروني، وفيه الدفعة والكميات ورمز الملخص."],
    ],
    etiketBaslik: "رمز QR لكل دفعة",
    etiketMetin: "الرمز على هذه البطاقة حقيقي، امسحه بهاتفك. تُفتح الصفحة بالتركية أو الإنجليزية أو العربية حسب لغة الهاتف.",
    etiketQr: "امسح لفتح اللوح",
    durustBaslik: "ما ينبغي معرفته",
    durust: [
      ["هل هذا نموذج تجريبي؟", "نعم. شركة Örnek Taş خيالية، وألواحها وأسعارها ودفعاتها غير حقيقية. نخطط معك لإعداد مخزونك ضمن مشروع تجريبي."],
      ["هل الحساب ملزم؟", "لا. الملخص تقديري وهذا مكتوب عليه. أنت من يصدر الفاتورة المبدئية."],
      ["هل تجمعون بيانات المشتري؟", "لا. لا تطلب الصفحة اسمًا أو رقم هاتف أو بريدًا إلكترونيًا. تصلك الرسالة من تطبيق المشتري نفسه."],
    ],
    kapanis: "اختر لوحًا وشاهده في المكان.",
    makine: "هل تصنع الآلات؟",
  },
};
