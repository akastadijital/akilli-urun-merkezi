// Sahip: B. Tanıtım sitesi ana sayfası. Hedef: ihracatçı makine KOBİ'sinin satış sonrası ve dış ticaret yöneticisi.
// İçerik kaynağı: docs/proje-tanitim.md. Fiyatlar başlangıç hipotezi olduğu için sitede yok (görüşmede verilir).
import Link from "next/link";
import { Suspense } from "react";
import { TipEtiketi, TipEtiketiYer } from "./TipEtiketi";
import { ORNEK_YOL } from "@/lib/ornek-demo";
import { iletisimBaglantisi } from "./site";

const SORUNLAR: [string, string][] = [
  [
    "Kılavuz sahada kayboluyor",
    "Makineyle giden kâğıt kılavuz birkaç ay içinde kayboluyor ya da çevirisi operatörün işine yaramıyor.",
  ],
  [
    "Servisle aynı dil konuşulmuyor",
    "Almanya'daki operatör bir hata kodu aldığında Türkiye'deki servis ustasıyla WhatsApp'ta anlaşamıyor; basit bir ayar için bile telefon trafiği başlıyor.",
  ],
  [
    "Aynı soru her ülkeden yeniden geliyor",
    "Hangi arızanın nerede tekrarladığı hiçbir yerde kayıt altına alınmıyor; Ar-Ge bunu duymuyor.",
  ],
];

const ADIMLAR: [string, string][] = [
  ["Kılavuzunuzu gönderirsiniz", "Elinizdeki PDF yeterli. Yazılım öğrenmenize, sisteme veri girmenize gerek yok."],
  [
    "Biz hazırlarız",
    "Bölümlere ayırır, hata kodlarını çıkarır, teknik terim sözlüğüyle çevirir ve her dil için ayrı denetleriz.",
  ],
  ["Siz onaylarsınız", "Onayınız olmadan hiçbir sayfa yayına çıkmaz; asistan yalnızca onayladığınız kılavuzdan cevap verir."],
  [
    "QR makineye gider",
    "Lazer plaka ya da endüstriyel etiket. Adres sistemde kilitlidir, sonradan değiştirilemez; kılavuz güncellenince aynı QR yeni revizyonu açar.",
  ],
];

const SARTLAR: [string, string][] = [
  ["Makine ve model net tanımlanmalı", "Her sayfanın üstünde model, kılavuz revizyonu ve bildirdiğiniz seri aralığı yazar."],
  ["İndirilebilir ve yazdırılabilir olmalı", "Kılavuz her dilde tek dosya olarak iner ve yazdırılır; PDF'i olan dilde PDF de iner. İnen dosya internet olmadan açılır."],
  ["Satıldığı ülkenin dilinde olmalı", "Kılavuz telefonun dilinde yayındaysa o dilde açılır; çeviriler sizin onayınızla yayına çıkar."],
  ["En az 10 yıl çevrimiçi kalmalı", "Adres sonradan değiştirilemez; yerini yenisine bırakan revizyonlar da açılır. Yayında kalacağı süre hizmet sözleşmesinde yazar, bütün içeriğinizi istediğiniz an indirebilirsiniz. Süreyi sağlamak üreticinin yükümlülüğüdür."],
  ["İstenirse ücretsiz basılı kopya", "Her sayfada basılı kopya talep bağlantısı; talep doğrudan size gelir."],
];

const PAKETLER: { ad: string; kime: string; icerik: string }[] = [
  {
    ad: "Kurucu Pilot",
    kime: "İlk referans müşterilerimiz",
    icerik: "1 makine modeli, 3 dil, QR kılavuz, kaynaklı asistan ve servis aktarımı; 3 ay kullanım ve dönem sonu raporu.",
  },
  {
    ad: "Dijital Kılavuz",
    kime: "1–5 modelli küçük ihracatçı",
    icerik: "QR'dan açılan kılavuz, 3 dil, PDF indirme, güvenlik föyü, revizyon yönetimi ve 2023/1230 kontrol listesi. Uygunluk üreticinin sorumluluğundadır.",
  },
  {
    ad: "AI Servis",
    kime: "Düzenli ihracat yapan üretici",
    icerik: "Dijital Kılavuz'a ek olarak Türkçe, İngilizce ve Almanca 7/24 kaynaklı asistan, hazır mesajla servise aktarma, aylık arıza raporu.",
  },
  {
    ad: "Tam Ürün Merkezi",
    kime: "Çok modelli ya da karmaşık makine",
    icerik:
      "AI Servis'e ek olarak onayladığınız 3D model, parçaya dokunarak soru sorma ve seçilen parça için teklif isteme. Destekleyen telefonlarda model kamerayla mekâna yerleştirilebilir (AR). Bayileriniz için bağlantı.",
  },
];

const SORULAR: [string, string][] = [
  [
    "Asistan yanlış bilgi verirse ne olur?",
    "Asistan yalnızca sizin onayladığınız kılavuzdan cevap verir ve kılavuzdan verdiği her cevabın altında kaynak sayfayı gösterir. Kılavuzda bulamadığı soruda tahmin yürütmek yerine kullanıcıyı servisinize yönlendirir. Yüksek voltaj ya da basınç gibi riskli konularda kılavuzunuzun güvenlik uyarısını kırmızı şeritte göstermek üzere tasarlandı. Yapay zekâ yine de hata yapabilir, bir uyarıyı kaçırabilir. Bağlayıcı olan kılavuzdur; bu yüzden cevapta kaynak sayfa gösterilir ve sohbette kontrol edilmesi istenir.",
  ],
  [
    "Siz kapanırsanız QR'lar ne olur?",
    "Sözleşmede veri taşınabilirlik maddesi vardır: ayrılırsanız ya da hizmet durursa tüm kılavuzlar HTML ve PDF olarak size teslim edilir, QR adresinin yönlendirmesi de sözleşmede düzenlenir.",
  ],
  [
    "Zaten bir kılavuzumuz var.",
    "Onu kullanıyoruz. Farkı şu: makinenin üstündeki QR'dan her zaman güncel revizyonu açılıyor, müşterinizin dilinde ve sorulara sayfa numarasıyla cevap veriyor.",
  ],
  [
    "Bayilerimiz bunu nasıl kullanır?",
    "Her bayi için ayrı bağlantı ve QR hazırlanır. Bağlantı ürünlerinizi 3D görünümüyle açar; ziyaretçi teklif isterse mesaj o bayinin WhatsApp'ına ya da e-postasına hazır gelir. Bayi için ayrı hesap, fiyat listesi ya da sipariş ekranı yoktur.",
  ],
  [
    "3D ve AR her telefonda çalışır mı?",
    "3D model güncel tarayıcılarda sayfanın içinde döner. AR, yalnızca destekleyen telefonlarda açılır; desteklemeyende düğme görünmez, 3D görünüm kalır. AR yerleştirme içindir, arıza ve parça seçimi 3D görünümde yapılır.",
  ],
  [
    "CAD dosyamızı vermek istemiyoruz.",
    "Gerekmez. 3D için yalnızca dış kabuk modellenebilir; gizlilik ve fikri mülkiyet maddesi sözleşmededir.",
  ],
  [
    "Kullanıcılardan kişisel veri topluyor musunuz?",
    "Sayfa ad, telefon ya da e-posta istemez; hesap ve çerez yoktur. Kayıtta rastgele bir oturum numarası, ülke, dil ve yapılan işlem kalır; IP adresinin kendisi değil, kötüye kullanımı önlemek için geri çevrilemez özeti kısa süre tutulur. Soru metni saklanmaz, ama cevabı hazırlayan yapay zekâ hizmetine iletilir; içindeki telefon ve e-posta maskelenmeye çalışılır. Servis yazışması kullanıcının kendi WhatsApp'ından ya da e-postasından yapılır. Ayrıntısı Gizlilik sayfasında.",
  ],
];

const BIRINCIL =
  "inline-flex min-h-12 items-center justify-center rounded-md bg-[var(--makine)] px-5 text-base font-medium text-white hover:bg-[var(--makine-koyu)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--makine)]";
const IKINCIL =
  "inline-flex min-h-12 items-center justify-center rounded-md border border-[var(--grafit)]/30 px-5 text-base font-medium hover:border-[var(--grafit)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--makine)]";

export default function SiteAnaSayfa() {
  const iletisim = iletisimBaglantisi();
  return (
    <main>
      {/* Hero: başlık + tip etiketi */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-12 pb-16 md:grid-cols-[1.05fr_1fr] md:pt-20 md:pb-24">
        <div className="max-w-[34rem]">
          <h1 className="font-[family-name:var(--font-plaka)] text-[2.6rem] leading-[1.02] font-bold tracking-[-0.01em] sm:text-6xl">
            Kılavuz makinenin üstünde, kullanıcının dilinde.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-[var(--grafit-2)]">
            WhatsApp&apos;tan gönderilen PDF kaybolur, eski revizyonu elden ele dolaşır. Makinedeki QR ise hep
            onayladığınız son kılavuzu açar: uygulama indirmeden, kullanıcının dilinde. Arızayı soran, cevabı sayfa
            numarasıyla alır; çözemezse servisinize hazır mesajla ulaşır.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href={ORNEK_YOL} className={BIRINCIL}>
              Örnek makineyi deneyin
            </Link>
            {iletisim ? (
              <a href={iletisim} className={IKINCIL}>
                Pilot için yazın
              </a>
            ) : (
              <a href="#nasil" className={IKINCIL}>
                Nasıl çalışır
              </a>
            )}
          </div>
          <p className="mt-4 text-sm text-[var(--grafit-2)]">
            Yeni Makine Emniyeti Yönetmeliği (2023/1230) 20 Ocak 2027&apos;de uygulanmaya başlıyor.
          </p>
        </div>
        <Suspense fallback={<TipEtiketiYer />}>
          <TipEtiketi />
        </Suspense>
      </section>

      {/* Sorun */}
      <section aria-labelledby="sorun" className="border-y border-[var(--cizgi)] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="sorun" className="max-w-2xl font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold sm:text-4xl">
            Makine ihraç ediliyor, bilgisi Türkiye&apos;de kalıyor.
          </h2>
          <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {SORUNLAR.map(([baslik, metin]) => (
              <div key={baslik} className="border-t-2 border-[var(--grafit)] pt-4">
                <h3 className="text-lg font-semibold">{baslik}</h3>
                <p className="mt-2 leading-relaxed text-[var(--grafit-2)]">{metin}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Telefonda ne açılır: gerçek senaryo */}
      <section aria-labelledby="senaryo" className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:items-center md:py-24">
        <div className="max-w-[34rem]">
          <h2 id="senaryo" className="font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold sm:text-4xl">
            Hamburg&apos;daki operatör E-12 hatası aldığında
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-[var(--grafit-2)]">
            QR&apos;ı okutur, sayfa Almanca açılır. Hata kodunu yazar; cevap sizin kılavuzunuzdan, sayfa numarasıyla gelir.
            Asistan, kılavuzunuzda o iş için bir güvenlik uyarısı bulursa cevabın en üstünde kırmızıyla gösterir.
          </p>
          <p className="mt-4 leading-relaxed text-[var(--grafit-2)]">
            Sorun çözülmezse operatör tek dokunuşla servisinize yazar. Mesajda makine modeli, sorduğu soru ve varsa hata kodu
            hazırdır; servisiniz baştan sormaz.
          </p>
        </div>
        <figure aria-label="Örnek sohbet: Almanca hata kodu sorusu ve kaynaklı cevap" className="mx-auto w-full max-w-sm">
          <div className="rounded-[2rem] border-[10px] border-[var(--grafit)] bg-white p-4 shadow-[0_24px_50px_-24px_rgba(30,35,40,.5)]">
            <p className="text-xs text-[var(--grafit-2)]">Paketleme Makinesi PK-200, örnek</p>
            <div className="mt-3 flex flex-col gap-3 text-[15px] leading-snug" lang="de">
              <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--makine)] px-3.5 py-2.5 text-white">
                Fehler E-12, was tun?
              </p>
              <div role="note" className="max-w-[92%] rounded-lg border-l-4 border-[var(--risk)] bg-[#fbeaea] px-3.5 py-2.5">
                <p className="font-semibold text-[var(--risk)]">Sicherheitswarnung</p>
                <p className="mt-1">Die Betriebsanleitung warnt (Seite 20): „Stoppen Sie die Maschine und sperren Sie die Energie (LOTO).“ Nicht
                  ohne Fachkraft ausführen.</p>
              </div>
              <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-[var(--zemin)] px-3.5 py-2.5">
                <p>
                  E-12: Bandstau. Stoppen Sie die Maschine und sperren Sie die Energie (LOTO). Entfernen Sie die
                  Produktreste und drehen Sie das Band von Hand, um zu prüfen, dass es frei läuft. Heben Sie die Sperre
                  erst auf und starten Sie neu, nachdem sich alle entfernt haben.
                </p>
                <p className="mt-2 text-xs text-[var(--grafit-2)]">Quelle: Seite 20</p>
              </div>
              <p className="rounded-lg border border-[var(--grafit)]/25 py-2.5 text-center font-medium">Service kontaktieren</p>
            </div>
          </div>
          <figcaption className="mt-3 text-center text-sm text-[var(--grafit-2)]">
            Örnek görünüm: bu cevapta kılavuzun güvenlik uyarısı en üstte, kırmızı gösteriliyor.
          </figcaption>
        </figure>
      </section>

      {/* Süreç: gerçek bir sıra olduğu için numaralı */}
      <section id="nasil" aria-labelledby="nasil-baslik" className="scroll-mt-6 bg-[var(--grafit)] text-[#eef1f3]">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
          <h2 id="nasil-baslik" className="font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold sm:text-4xl">
            Siz kılavuzu verirsiniz, gerisini biz yaparız.
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-4">
            {ADIMLAR.map(([baslik, metin], i) => (
              <li key={baslik} className="flex flex-col gap-2">
                <span className="font-[family-name:var(--font-plaka)] text-4xl font-bold text-[#8fb3dc]" aria-hidden>
                  {i + 1}
                </span>
                <h3 className="text-lg font-semibold text-white">{baslik}</h3>
                <p className="leading-relaxed text-[#c3cad1]">{metin}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Yönetmelik */}
      <section id="yonetmelik" aria-labelledby="yonetmelik-baslik" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-16 md:py-24">
        <div className="max-w-2xl">
          <h2 id="yonetmelik-baslik" className="font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold sm:text-4xl">
            2023/1230 dijital kılavuza izin veriyor, şartlarıyla.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-[var(--grafit-2)]">
            Kâğıt kılavuz yasal olmaya devam ediyor. Dijitali seçerseniz Madde 10(7) için gereken sayfayı,
            dosyaları ve kayıtları hazırlarız; şartlara uygunluk, kılavuzun içeriği ve uygunluk beyanı üreticinin sorumluluğundadır.
          </p>
        </div>
        <dl className="mt-10 border-t-2 border-[var(--grafit)]">
          <div className="hidden border-b border-[var(--cizgi)] py-3 font-[family-name:var(--font-plaka)] text-lg font-semibold md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8" aria-hidden>
            <span>Yönetmeliğin şartı</span>
            <span>Biz ne sağlıyoruz</span>
          </div>
          {SARTLAR.map(([sart, cozum]) => (
            <div
              key={sart}
              className="grid gap-1 border-b border-[var(--cizgi)] py-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8"
            >
              <dt className="font-medium">{sart}</dt>
              <dd className="leading-relaxed text-[var(--grafit-2)]">{cozum}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Paketler: fiyat yok (görüşmede) */}
      <section id="paketler" aria-labelledby="paketler-baslik" className="scroll-mt-6 border-t border-[var(--cizgi)] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <h2 id="paketler-baslik" className="font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold sm:text-4xl">
            Küçük başlayın, aynı QR büyüsün.
          </h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[var(--grafit-2)]">
            Yeni modül eklendiğinde makinedeki QR değişmez; aynı sayfada belirir. Kurulum ücreti ve yıllık abonelik
            görüşmede, makine sayınıza göre verilir.
          </p>
          <dl className="mt-10 divide-y divide-[var(--cizgi)] border-y border-[var(--cizgi)]">
            {PAKETLER.map((p) => (
              <div key={p.ad} className="grid gap-2 py-6 md:grid-cols-[14rem_1fr] md:gap-8">
                <dt>
                  <span className="block font-[family-name:var(--font-plaka)] text-2xl font-semibold">{p.ad}</span>
                  <span className="text-sm text-[var(--grafit-2)]">{p.kime}</span>
                </dt>
                <dd className="leading-relaxed md:pt-1">{p.icerik}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* SSS */}
      <section aria-labelledby="sss" className="mx-auto max-w-3xl px-5 py-16 md:py-24">
        <h2 id="sss" className="font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold sm:text-4xl">
          Sık sorulanlar
        </h2>
        <div className="mt-8 divide-y divide-[var(--cizgi)] border-y border-[var(--cizgi)]">
          {SORULAR.map(([soru, cevap]) => (
            <details key={soru} className="group py-1">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium focus-visible:outline-2 focus-visible:outline-[var(--makine)] [&::-webkit-details-marker]:hidden">
                {soru}
                <span aria-hidden className="text-2xl leading-none text-[var(--grafit-2)] transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-5 leading-relaxed text-[var(--grafit-2)]">{cevap}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Kapanış */}
      <section aria-labelledby="kapanis" className="border-t border-[var(--cizgi)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between">
          <h2 id="kapanis" className="max-w-xl font-[family-name:var(--font-plaka)] text-3xl leading-tight font-semibold">
            Kendi makinenizin sayfasını görmek ister misiniz?
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            {iletisim && (
              <a href={iletisim} className={BIRINCIL}>
                Pilot için yazın
              </a>
            )}
            <Link href={ORNEK_YOL} className={iletisim ? IKINCIL : BIRINCIL}>
              Örnek sayfayı aç
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
