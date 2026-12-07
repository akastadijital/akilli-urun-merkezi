# Akıllı Ürün Merkezi — Proje Tanıtım Dokümanı

Kaynak: claude.ai'daki "Akıllı Ürün Merkezi — Proje Tanıtım Dokümanı" (7 Aralık 2026). Güncel sürüm orada; burası Claude Code'un okuması için kopya.

## Özet

Akıllı Ürün Merkezi, fiziksel ürün üreten ve satan B2B firmalar için tek bir kalıcı QR koddan açılan dijital ürün merkezidir. Ürünün üzerine, ambalajına, kataloğuna veya web sitesine konan QR; uygulama indirmeden telefonda bir ürün sayfası açar. Bu sayfada dört şey birleşir:

1. **Yasal uyumlu dijital kılavuz:** Kullanıcının dilinde, indirilebilir ve yazdırılabilir, en az 10 yıl erişilebilir.
2. **Çok dilli AI servis asistanı:** Ürünün arızalarını ve çözümlerini bilen, yalnızca üreticinin onayladığı kılavuzdan cevap veren, her cevabın kaynağını gösteren bir asistan.
3. **3D ve AR görüntüleme:** Ürünü gerçek boyutuyla kendi mekânında görme; makinelerde sorunlu parçaya dokunarak arıza seçme.
4. **Veri ve raporlama:** Kim, nereden, hangi ürünü inceledi; hangi arızalar en çok soruluyor; kılavuzda neler eksik.

**Vizyon:** Dünyanın herhangi bir yerinde, Türk üreticinin ürününü kullanan herkes dil bariyerine takılmadan sorununu çözebilsin. Ürünü almayı düşünen herkes de satın almadan önce ürünün mekânına sığıp sığmayacağını görebilsin.

**Kime:** Önce ihracat yapan orta ölçekli makine ve ekipman üreticilerine (15–150 çalışan). Sonra fiyatı yüksek, "sığar mı?" sorusunun satışı durdurduğu yerli üreticilere: mobilya, pergola, endüstriyel mutfak, medikal cihaz.

**Nasıl:** Yazılım + anahtar teslim hizmet. Müşteri kılavuzunu verir; işleme, çeviri, kontrol, yayın ve bakımı biz yaparız. Müşteri yalnızca onaylar.

## Çözdüğümüz problem

Türkiye'deki orta ölçekli üreticiler ve ihracatçılar satışın hem öncesinde hem sonrasında aynı üç darboğazı yaşıyor.

### 1. Satış sonrası dil ve servis krizi

- İhracat yapılan makineyle giden kâğıt kılavuz sahada kayboluyor ya da kötü çevrilmiş oluyor.
- Yurt dışındaki operatör bir hata kodu aldığında Türk servis ustasıyla WhatsApp'ta anlaşamıyor.
- Basit bir ayar için bile telefon trafiği, gecikme, bazen teknisyen gönderme maliyeti oluşuyor.
- Aynı sorular farklı ülkelerden tekrar tekrar geliyor ama hiçbir yerde kayıt altına alınmıyor.

### 2. Yasal uyum ve belge yönetimi yükü

- AB'nin yeni Makine Yönetmeliği (Türkiye'de Makine Emniyeti Yönetmeliği 2023/1230/AB) kılavuz kurallarını güncelliyor ve dijital kılavuza belirli şartlarla izin veriyor.
- Firmaların kendi web sitesine PDF yüklemesi risklidir: site yenilendiğinde linkler ölür, sahadaki QR kodlar boşa çıkar.
- Kılavuzun hangi revizyonunun hangi makineyle gittiği takip edilmiyor.

### 3. Satış öncesi ikna ve iade sorunu

- Fiyatı yüksek ürünlerde (makine, mobilya, pergola, endüstriyel mutfak, medikal cihaz) müşteri "mekânıma sığar mı, nasıl durur?" sorusuna fotoğraf ve PDF ile ikna olmuyor.
- Fuar ve showroom alanı tüm katalogu sergilemeye yetmiyor.
- Satışçı, gönderdiği teklifin karşı tarafta incelenip incelenmediğini bilmiyor.

Bu üç sorunun ortak noktası, ürün hakkındaki bilginin ürünle birlikte seyahat etmemesi. Bizim çözümümüz bilgiyi QR ile ürünün üzerine koymak.

## Yasal arka plan

Yeni Makine Emniyeti Yönetmeliği (2023/1230/AB) 16 Ekim 2026 tarihli, 33402 sayılı Resmî Gazete'de yayımlandı ve 20 Ocak 2027'den itibaren uygulanıyor. Yönetmelik AB ile eş zamanlı; eski 2006/42/AT yönetmeliği aynı tarihte yürürlükten kalkıyor. Makine üreten, ithal eden veya satan her işletme bu kurallara tabi.

**Önemli ayrım:** Yönetmelik dijital kılavuzu zorunlu kılmıyor, **izin veriyor**. Kâğıt kılavuz yasal olmaya devam ediyor. Ancak üretici dijital yolu seçerse (Madde 10(7)) şu şartları sağlamak zorunda:

| Şart | Ne demek | Bizim çözümümüz |
| --- | --- | --- |
| Makine ve model net tanımlanmalı | Kullanıcı hangi makinenin hangi revizyon kılavuzuna baktığını görmeli | Her ürün sayfasının üstünde model, seri ve revizyon bilgisi |
| İndirilebilir, kaydedilebilir, yazdırılabilir olmalı | Sadece web sayfası yetmez; arıza anında internet olmayabilir | Her sayfada tek tıkla düzgün PDF indirme |
| Satıldığı ülkenin dilinde olmalı | Almanya'ya giden makine Almanca kılavuzla gitmeli | Telefon diline göre otomatik açılış, onaylı çeviriler |
| Makinenin ömrü boyunca ve en az 10 yıl çevrimiçi kalmalı | Link kopmamalı, firma sitesi yenilense bile | Firmadan bağımsız kalıcı adres + veri taşınabilirlik garantisi |
| Talep edilirse ücretsiz basılı kopya verilmeli | Satın alma anında istenirse 1 ay içinde | Her sayfada basılı kopya talep linki, talep firmaya iletilir |
| Profesyonel olmayan kullanıcılar için temel güvenlik bilgisi kâğıtta kalmalı | Tüketiciye yönelik ürünlerde güvenlik talimatı basılı verilmeli | Baskıya hazır tek sayfalık güvenlik föyü üretimi |

**Avrupa'daki yön de bizden yana:** AB Parlamentosu Kasım 2026'da Omnibus IV düzenlemesini kabul etti. Bu düzenleme makine dahil birçok ürün grubunda dijital kılavuzu üreticinin tercihine bırakıyor; tüketiciye yönelik güvenlik bilgisi kâğıtta kalıyor. Kesin metin ve yürürlük takip edilmeli.

**Satışta doğru mesaj:** "Dijitale geçmek zorundasınız" değil. Doğru mesaj şu: "Yeni yönetmeliğe göre kılavuzunuzu zaten güncelleyeceksiniz. Dijitale geçerseniz baskı maliyetinden kurtulursunuz; 10 yıl erişim, indirme ve basılı kopya şartlarını biz garanti ederiz. Üstüne müşterileriniz kendi dilinde servis alır."

## Ürün: kullanıcı ne görür

Kullanıcı hiçbir uygulama indirmez. Telefon kamerasıyla QR'ı okutur veya linke dokunur; ürün sayfası tarayıcıda açılır.

### İki tür giriş noktası

- **Ürün QR'ı:** Makinenin gövdesindeki lazer plaka veya endüstriyel etiket. Doğrudan o modelin sayfasını açar (`/p/model-x`).
- **Firma QR'ı:** Web sitesi, katalog, fuar standı veya ihracat belgelerindeki QR. Önce firmanın ürün seçme ekranını açar (`/c/firma`); kullanıcı ürününü seçer, o ürünün sayfasına geçer.

### Ürün sayfasında neler var

1. **Üst bilgi:** Ürün adı, model, seri, kılavuz revizyonu, görsel. Dil telefonun diline göre otomatik seçilir, elle değiştirilebilir.
2. **Kılavuz:** Bölümlere ayrılmış, aranabilir kılavuz. "PDF indir" ve "basılı kopya iste" butonları her zaman görünür.
3. **Sorun mu var? (AI asistan):** Kullanıcı kendi dilinde yazar veya hata kodunu girer. Cevap kılavuzdan gelir; altında kaynak sayfa durur. İsterse hata ekranının veya parçanın fotoğrafını gönderebilir.
4. **3D incele:** Ürün döndürülür, yakınlaştırılır. Makinelerde parçaya dokununca o parçanın sık arızaları listelenir.
5. **Mekânında gör (AR):** Ürün gerçek boyutuyla kameradaki odaya, bahçeye veya fabrika zeminine yerleştirilir.
6. **Servise ulaş / Teklif iste:** Asistan çözemezse veya kullanıcı satın almak isterse firmaya hazır mesajla ulaşır.

Her müşteri hangi modülleri istediğine göre bu sayfanın bir kısmını açar. Sadece kılavuz alan firmanın sayfasında 3D sekmesi görünmez; sonradan eklendiğinde aynı QR'da belirir.

### Senaryo 1: İhracat sonrası arıza

Almanya'daki bir gıda fabrikasında Türk üretimi paketleme makinesi "E-14" hatası veriyor. Operatör Türkçe bilmiyor.

1. Makinenin yanındaki QR'ı okutur; sayfa Almanca açılır.
2. Sohbete "E-14" yazar.
3. Asistan Almanca cevap verir: "E-14 basınç sensörü uyarısıdır. Önce hava hattı basıncını kontrol edin (Kılavuz, s. 42)." Adımları sıralar.
4. Adımlardan biri elektrik paneli açmayı gerektiriyorsa kırmızı uyarı çıkar: "Bu işlemi yalnızca yetkili teknisyen yapmalı."
5. Sorun çözülmezse operatör "Servise ilet"e basar. Kendi WhatsApp'ında, konuşmanın Türkçe özetini içeren hazır bir mesaj açılır ve üreticinin servis numarasına gider.
6. Türk servis ekibi tek mesajla durumu anlar: makine modeli, hata kodu, denenen adımlar.

### Senaryo 2: Satış öncesi "sığar mı?"

Bir restoran sahibi endüstriyel bulaşık makinesi almayı düşünüyor ama mutfağına sığıp sığmayacağından emin değil.

1. Satışçı WhatsApp'tan tek bir link gönderir.
2. Restoran sahibi linki açar, "Mekânında gör"e basar.
3. Makine gerçek boyutuyla mutfağında belirir; tezgâhın yanına koyup kapının açılıp açılmadığına bakar.
4. Aynı sayfadaki "Teklif iste" butonuna basar; ürün adı yazılı hazır bir WhatsApp mesajı açılır.
5. Satışçıya bildirim düşer: "X Restoran linki açtı, AR'da 3 kez inceledi."

### Senaryo 3: 3D model üzerinden arıza seçimi

Bir teknisyen sorunu tarif edemiyor ama nerede olduğunu biliyor.

1. "3D incele"yi açar, makineyi döndürür.
2. Kontrol paneline dokunur. O parçaya ait en sık 3–5 arıza buton olarak çıkar.
3. "Ekran açılmıyor"u seçer. Asistan sohbeti doğrudan kontrol paneli bölümüne odaklı başlatır.
4. Gerekirse hata ekranının fotoğrafını çekip gönderir.

## Mimari: tek QR, dört modül

Ürün dört modülden oluşur ve hepsi aynı ürün pasaportu kaydına bağlıdır. Müşteri bugün yalnızca bir modülü alıp yarın diğerlerini ekleyebilir; sahadaki QR değişmez.

```
QR veya link (/p/model-x ya da /c/firma) → telefonun dilinde ürün sayfası
  ├─ Dijital kılavuz (PDF indir, yazdır, revizyon geçmişi)
  ├─ AI servis asistanı (cevap + sayfa no, riskte kırmızı uyarı)
  ├─ 3D / AR (parçaya dokun → arıza, AR ile "sığar mı?")
  └─ Ölçüm (kim, nereden açtı; sıcak müşteri sinyali)
        ↓ hepsi
Ürün pasaportu: tek Product kaydı (Supabase, AB bölgesi)
        ↓
Claude veya Gemini API · Cloudflare R2 (PDF, 3D) · Firmanın servis ekibi (Türkçe özet, WhatsApp)
Sonradan modül açılsa da basılı QR değişmez.
```

| Modül | Rolü | Hangi problemi çözer |
| --- | --- | --- |
| Dijital kılavuz | Kapıyı açan, zorunlu katman | Yasal uyum, kaybolan ve kötü çevrilmiş kılavuzlar |
| AI servis asistanı | Aboneliği vazgeçilmez kılan katman | Dil bariyeri, servis yükü, tekrar eden sorular |
| 3D / AR | Yüksek marjlı satış ve servis katmanı | "Sığar mı?" tereddüdü, arızanın yerini tarif edememe |
| Ölçüm ve raporlama | İptali zorlaştıran kilit | Satışçının körlüğü, Ar-Ge'nin sahadan habersizliği |

## AI servis asistanı

Asistan, genel internet bilgisiyle değil, yalnızca üreticinin onayladığı kılavuzla konuşur. Aboneliği vazgeçilmez kılan katman budur: müşterinin her gün kullandığı, değerini her gün gördüğü parça.

### Nasıl çalışır

1. **Kılavuz hazırlanır:** Üreticinin PDF'i bölümlere, adımlara ve hata kodu tablolarına ayrılır. Taranmış (fotoğraf) sayfalar önce metne çevrilir; tablolar ve elektrik şemaları ayrıca işlenir.
2. **Çeviri ve kontrol:** Her bölüm hedef dillere çevrilir. Teknik terimler firmaya özel bir sözlükle sabitlenir; her dil için bir kontrol adımı yapılır.
3. **Üretici onayı:** Üreticinin teknik sorumlusu onaylamadan hiçbir içerik yayına çıkmaz. Onay kaydı tutulur.
4. **Soru gelince:** Sistem soruya en uygun kılavuz bölümlerini bulur (hem anlamca benzer metinleri hem de "E-14" gibi tam eşleşen kodları arar). Yalnızca bu bölümler yapay zekâ modeline gönderilir.
5. **Cevap:** Model, kullanıcının dilinde, adım adım cevap yazar. Her cevabın altında kaynak sayfa veya bölüm gösterilir.

### Ne yapar

- Kullanıcı hangi dilde yazarsa o dilde anlar ve cevap verir (Arapça ve Rusça dahil).
- Hata kodlarını, belirtileri ve bakım adımlarını açıklar.
- Fotoğraftan hata ekranını veya parçayı tanıyıp ilgili prosedürü bulur (ileri paket özelliği).
- 3D modelde seçilen parçaya odaklanarak arar.
- Riskli konularda (yüksek voltaj, basınç, emniyet sensörünü devre dışı bırakma, kilitleme/etiketleme) kırmızı uyarı çıkarır ve yetkili teknisyene yönlendirir.
- Çözemediği konuşmayı Türkçe özetleyip üreticinin servis ekibine iletmeyi teklif eder.

### Ne yapmaz

- Kılavuzda olmayan bilgiyi uydurmaz. Bilmiyorsa "bu konu kılavuzda yok" der ve servise aktarır.
- Genel internet bilgisinden cevap vermez.
- Güvenlik önlemlerini devre dışı bırakmayı anlatmaz.
- Kullanıcıdan ad, telefon, e-posta istemez.

### Servise aktarma

Kullanıcı "Servise ilet" dediğinde, telefonunda kendi WhatsApp'ı açılır. Mesaj hazırdır: makine modeli, seri numarası, sorulan sorun, denenen adımlar, hepsi Türkçe özetlenmiş. Kullanıcı gönder tuşuna basar, mesaj üreticinin servis numarasına gider. Böylece sistem kullanıcının kişisel verisini hiç toplamaz; iletişim kullanıcı ile üretici arasında doğrudan kurulur. E-posta ile aktarma seçeneği de sunulabilir.

### Kendini geliştiren kılavuz

Asistanın cevaplayamadığı sorular her ay gruplanır. Üreticiye "Kılavuzunuzda şu 3 konu eksik" önerisi gider. Üretici onaylarsa eksik bölüm eklenir; asistan bir sonraki soruda cevap verebilir hale gelir.

### Yapay zekâ sağlayıcısı

Claude API (PDF'lerde sayfa numaralı otomatik kaynak gösterme özelliği var) ve Gemini API en güçlü iki aday. Seçim, aynı gerçek kılavuzla yapılacak 20 soruluk bir testin sonucuna göre yapılır. Ölçüt: doğruluk, kaynak gösterme, uydurmama, dil kalitesi ve maliyet. Sistem, sağlayıcı ileride değiştirilebilecek şekilde kurulur.

## 3D ve AR katmanı

3D/AR iki iş görür: satıştan önce "sığar mı?" sorusunu cevaplar, satıştan sonra arızanın yerini göstermeyi kolaylaştırır. Bu katmanı tek başına bir "pazarlama görseli" olarak değil, ürün pasaportunun bir parçası olarak sunarız.

### İki ayrı görünüm

| Görünüm | Ne işe yarar | Nerede çalışır |
| --- | --- | --- |
| 3D görünüm (tarayıcı içinde) | Ürünü döndürmek, yakınlaştırmak, parçaya dokunup arıza seçmek, ölçüleri görmek | Tüm telefonlarda ve bilgisayarlarda |
| AR görünüm ("Mekânında gör") | Ürünü gerçek boyutuyla kameradaki ortama yerleştirmek | AR destekli telefonlarda |

**Teknik sınır:** Android telefonlarda Chrome'un WebXR modu kullanıldığında tıklanabilir noktalar AR içinde de çalışır. iPhone'da AR, Apple'ın Quick Look uygulamasıyla açılır ve orada özel butonlar çalışmaz. Bu yüzden arıza seçimi her zaman 3D görünümde yapılır; AR yalnızca yerleştirme ve boyut kontrolü içindir.

### Satış tarafında kullanım

- **WhatsApp satış linki:** Satışçı onlarca fotoğraf yerine tek bir link gönderir. Link her alıcıya özel üretilir, böylece kimin açtığı bilinir.
- **Sonsuz raf:** Küçük showroom'larda sergilenemeyen ürünler tablet veya QR standıyla gerçek boyutlu gösterilir.
- **Siteye gömme:** Müşterinin kendi web sitesindeki ürün sayfasına tek satır kodla "3D incele / Mekânında gör" ve "Teklif iste" butonları eklenir.
- **Teklif PDF'i ve katalog:** Basılı katalogdaki her ürünün yanına QR konur.

### Servis tarafında kullanım

Modeldeki her parça (kontrol paneli, basınç sensörü, motor) veritabanında bir etiketle işaretlenir. Kullanıcı parçaya dokununca o parçanın sık arızaları çıkar ve asistan o parçaya odaklanır. İleri aşamada parçalarına ayrılmış (patlatılmış) görünümden parçaya tıklayıp stok koduyla yedek parça teklifi istenebilir.

### 3D model nereden gelir

- **Makineler:** Üreticinin CAD/STEP dosyasından. Sadece dış kabuk modellenebilir; iç mekanizma gizli kalır. Bu, "rakip kopyalar" endişesini azaltır ve sözleşmede gizlilik maddesiyle korunur.
- **Basit ürünler (mobilya, ekipman):** Fotoğraftan 3D üreten yapay zekâ araçlarıyla (Meshy, Tripo, Rodin gibi) hızlı model, ardından Blender'da düzeltme.
- **Ölçüden modelleme:** CAD yoksa ölçü ve fotoğraflardan Blender'da elle modelleme.

Her model web için sıkıştırılır (hedef 5 MB altı) ve kaynak dosyaları parça parça arşivlenir; ileride patlatılmış görünüm yapılabilsin diye.

**Fiyatlandırma notu:** Karmaşık bir makinenin modellenmesi emek ister. 3D hizmeti ürün başına emeği karşılayacak şekilde fiyatlanmalı; aksi halde ölçeklenmez.

## Veri ve raporlama

Veri katmanı aboneliğin iptal edilmesini zorlaştıran kilittir. Müşteri her ay kaç soruyu çözdüğümüzü, kaç teklif ürettiğimizi görür. Bu veriler yalnızca anonim kullanım kayıtlarından üretilir; son kullanıcının kimliği tutulmaz.

| Rapor | Ne gösterir | Kime faydalı |
| --- | --- | --- |
| Sıcak müşteri sinyali | Satışçının gönderdiği takip kodlu link açılınca anlık bildirim: "X Firması Model-B linkini Münih'ten açtı, 3 kez AR'da inceledi" | Satış ekibi |
| Arıza ve Ar-Ge istihbaratı | Farklı dillerde sorulan soruların aylık gruplanması: "Bu ay soruların %34'ü E-14 basınç sensörüyle ilgili, çoğu Almanya'dan" | Ar-Ge, kalite, servis |
| Eksik konu önerisi | Asistanın cevaplayamadığı konular: "Kılavuzda şu 3 konu eksik, tek tıkla ekleyelim" | Teknik dokümantasyon |
| Talep ve yedek parça ısı haritası | Hangi ülkede hangi model, varyant veya parça en çok inceleniyor | Satış, ihracat, yedek parça |
| Yönetici karnesi | Her ay şirket sahibine giden tek sayfalık özet: "AI bu ay 72 yurt dışı sorusunu çözdü, 3D linkleri 1.140 kez açılıp 38 teklif üretti" | Patron, genel müdür |
| Uyum durumu | Kılavuzların erişilebilirlik, dil kapsamı ve revizyon durumu | Kalite ve CE sorumlusu |

Tablodaki sayılar örnektir; gerçek müşteri verisi değildir.

İlk müşterilerde raporlar yarı otomatik hazırlanır (veri sistemden çekilir, özet elle kontrol edilir). Müşteri sayısı arttıkça tamamen otomatik hale gelir.

## Teknik yapı

Sistem ilk günden "ürün pasaportu" kaydı etrafında kurulur, 3D modeli veya PDF'i etrafında değil. Böylece bugün sadece kılavuz alan bir firmaya yarın AI veya 3D eklemek için sahadaki QR kodlarını değiştirmek gerekmez.

### Teknoloji yığını

| Bileşen | Seçim | Neden |
| --- | --- | --- |
| Arayüz | Next.js + Tailwind | Hızlı mobil açılış, tek kod tabanı, statik dışa aktarma desteği |
| 3D / AR | `<model-viewer>` (gerekirse Three.js) | Uygulama indirmeden 3D ve AR; Android'de WebXR, iPhone'da Quick Look |
| Veritabanı ve arama | Supabase, AB bölgesi (Postgres + pgvector + tam metin arama) | İlişkisel ürün verisi ve kılavuz araması tek yerde |
| Dosya depolama | Cloudflare R2 | PDF ve 3D dosyaları binlerce kez indirilse de trafik ücreti yok |
| Firmaya özel alan adı | Cloudflare for SaaS | `qr.firma.com` gibi adresler, otomatik SSL |
| Yapay zekâ | Claude veya Gemini API | Kaynaklı cevap, çok dilli çeviri, fotoğraf anlama |
| 3D işleme | Blender + gltf-transform | CAD'den web'e uygun, sıkıştırılmış GLB ve iPhone için USDZ |

### Veri modeli

- `products`: Ürün pasaportu. Her şey buna bağlanır.
- `manuals` ve `manual_chunks`: Kılavuz sürümleri ve aranabilir parçaları (dil ve revizyon bilgisiyle).
- `assets_3d` ve `parts`: 3D dosyaları ve parça etiketleri.
- `approvals`: Üretici onay kayıtları.
- `analytics_events`: Anonim açılma, inceleme ve soru kayıtları.
- `spare_parts`: İleri aşamada stok kodları.

### Kalıcı adresler

QR'lar `/p/<ürün>` ve `/c/<firma>` adreslerine gider. Bu adresler asla değiştirilmez. Müşteri isterse kendi alan adını (`docs.firma.com`) kullanır; bu hem güven verir hem de "siz kapanırsanız ne olur?" sorusuna cevap olur.

### Veri taşınabilirlik

Müşteri ayrılmak isterse veya hizmet durursa, tüm çok dilli kılavuzlar tek tıkla statik HTML + PDF paketi olarak dışa aktarılır ve müşterinin kendi sunucusuna konabilir.

### Güvenlik ve gizlilik

- Son kullanıcıdan kişisel veri alınmaz; yalnızca oturum kimliği, ürün kodu ve dil tutulur.
- Sunucular AB bölgesinde.
- Yapay zekâ modeline yalnızca ilgili kılavuz bölümleri ve kullanıcının sorusu gider.
- CAD dosyaları yalnızca 3D üretimi için kullanılır, paylaşılmaz.

### Maliyet yapısı

Başlangıçta barındırma ve veritabanı ücretsiz veya düşük katmanlarda kalır. Bir müşterinin değişken maliyeti (barındırma, dağıtım, aylık yüzlerce ila binlerce yapay zekâ sorgusu) ayda 10–25 € civarında tahmin ediliyor. Yapay zekâ maliyeti, sadece ilgili bölümleri göndererek ve tekrar eden içeriği önbelleğe alarak düşük tutulur.

## Hedef pazar ve sektörel genişleme

Tek bir yazılım çekirdeğiyle sırayla farklı sektörlere açılırız. Başlangıçta tek bir nişe odaklanırız; çünkü iki kişilik bir ekip aynı anda iki farklı müşteri profiline iyi hizmet veremez.

### Ana hedef: ihracatçı makine KOBİ'leri

- 15–150 çalışanlı, düzenli ihracat yapan makine ve ekipman üreticileri.
- İlk etapta tek bir alt niş seçilir (örn. paketleme, gıda veya tarım makineleri) ve referanslar orada toplanır.
- Karar verici: patron, ikinci kuşak yönetici, dış ticaret veya satış sonrası müdürü.
- Büyük holdingler hedef dışıdır; kendi sistemlerini kurarlar ve karar süreçleri uzundur.
- Kanca: yeni yönetmeliğe göre kılavuz güncelleme ihtiyacı ve yurt dışı servis yükünü azaltma.

### İkinci kulvar: yüksek fiyatlı yerli ürünler

Ana hedefte referanslar oluştuktan sonra açılır. Ürün fiyatı yüksek, nakliyesi ve iadesi zor, "mekâna sığar mı?" kaygısının satışı durdurduğu üreticiler ve distribütörler:

- Pergola, biyoklimatik tente, tiny house, prefabrik yapılar
- Endüstriyel mutfak ve HORECA ekipmanı
- Diş kliniği ve estetik cihaz distribütörleri
- Bayi ağı olan mobilya ve yapı markaları
- Oyun parkı ve kent mobilyaları

Kanca: sahada ve WhatsApp'ta hızlı teklif kapatma, bayilerde sonsuz raf, sıcak müşteri bildirimi.

### Uzun vadeli genişleme

AB, birçok ürün grubunda dijital belge ve dijital ürün pasaportu zorunlulukları getiriyor. Her yeni zorunluluk, aynı altyapı için yeni bir pazar demek:

| Sektör | Tetikleyici |
| --- | --- |
| Demonte mobilya | 3D adım adım kurulum rehberiyle iadeleri azaltma |
| HVAC, enerji ve batarya sistemleri | AB Batarya Pasaportu |
| Medikal cihazlar | AB MDR kapsamında elektronik kullanım talimatı (eIFU) |
| Tekstil, yapı malzemeleri, çelik, tüketici elektroniği | AB Eko-Tasarım ve Dijital Ürün Pasaportu (DPP) düzenlemeleri |

Bu yüzden şirket ve marka adı tek bir sektöre sıkıştırılmaz; uluslararası tınılı, nötr bir teknoloji markası seçilir.

## Rekabet ve farkımız

Türkiye'de bu dört parçayı (yasal kılavuz, çok dilli AI servis, 3D/AR, veri) KOBİ bütçesine uygun tek bir abonelikte birleştiren yerleşik bir oyuncu görünmüyor. Ancak dünyada benzer ürünler var. Farkımız teknolojide değil, kime ve nasıl sunduğumuzda.

| Oyuncu türü | Örnekler | Ne yapıyor | Bize göre durumu |
| --- | --- | --- | --- |
| Global QR + AI destek platformları | branchly, Helport HyprX, Makula, Manual.to | Ürün üstünde QR, çok dilli AI destek, iş talimatları | Teknik olarak benzer; Türkçe, yerel satış ve Türk sanayisine özel hizmet yok |
| Dijital kılavuz portalları | JustRelate, realvirtual | 2023/1230'a uygun kılavuz yayınlama | Kurumsal ölçek, AI servis ve 3D satış yok veya sınırlı |
| Kendi sistemini kuran büyük üreticiler | ABB, Wittmann, WAFIOS | Makineye QR ile erişilen kendi AI asistanı | Bunu yapabilen büyük firmalar; KOBİ'ler kendi başına yapamaz. Bu bize pazarın doğruluğunu gösteriyor |
| Yerli kurumsal oyuncu | VSight | Kurumsal ölçekte uzaktan destek | Yüksek lisans maliyeti, KOBİ odaklı değil |
| 3D/AR stüdyoları | Artlabs, Web3D ve render stüdyoları | Proje bazlı 3D görsel ve konfigüratör | Perakende veya proje odaklı; servis ve uyum yok |
| CE danışmanları ve tercüme büroları | Szutest, FQC, MakDok, Busana; tercüme büroları | Belgelendirme, statik PDF çeviri | Rakip değil, dağıtım ortağı |

### Farkımız

1. **Anahtar teslim hizmet:** Müşteri yazılım öğrenmez. Kılavuzu verir, biz yayına alırız.
2. **Türkçe ve yerel:** Türkçe satış, Türkçe destek, Türkçe servis aktarımı, OSB'lerde yüz yüze ziyaret.
3. **Uyum + servis + satış tek çatı altında:** Rakipler genellikle bunlardan birini yapıyor.
4. **KOBİ fiyatı:** Kurumsal lisans değil, makine başına anlaşılır bir abonelik.
5. **Dağıtım kanalı:** CE danışmanlarıyla ortaklık; onların zaten güvendiği müşterilerine erişim.

**Uyarı:** Global oyuncular Türkçe desteği kolayca ekleyebilir. Kalıcı avantajımız müşteri ilişkisi, referanslar ve CE danışmanı ağı olacak. Bu yüzden ilk müşterilere hizmet kalitesi, özellik sayısından daha önemlidir.

## Teklif, paketler ve gelir modeli

Gelir iki bacaklıdır: tek seferlik kurulum ücreti (ilk nakit) ve yıllık abonelik (tekrar eden gelir). Fiyatlar enflasyona karşı Euro bazlıdır; yerli müşteride TL karşılığı verilir. Aylık değil, 12 aylık sözleşme esastır.

| Paket | Kime | İçerik | Kurulum | Yıllık |
| --- | --- | --- | --- | --- |
| Kurucu Pilot | İlk referans müşteriler | 1 makine modeli, 3 dil, QR kılavuz + kaynaklı AI asistan + servis aktarımı, 3 ay kullanım, dönem sonu raporu | 490–750 € | Memnun kalırsa yıllık pakete geçiş |
| Dijital Kılavuz | 1–5 modelli küçük ihracatçı | Yönetmeliğe uygun QR kılavuz, 3 dil, PDF indirme, güvenlik föyü, revizyon yönetimi, 10 yıl erişim | 750–1.200 € | 600–900 € |
| AI Servis | Düzenli ihracat yapan KOBİ | Dijital Kılavuz + sınırsız dil, kaynaklı 7/24 AI asistan, Türkçe servis aktarımı, aylık arıza ve Ar-Ge raporu | 1.500–2.500 € | 1.800–3.000 € |
| Tam Ürün Merkezi | Karmaşık veya çok modelli makine ihracatçısı | AI Servis + 3D/AR, yedek parça seçici, firmaya özel alan adı, yönetici karnesi, sınırsız revizyon | 3.500–6.000 € ve üstü | 3.600–6.000 € |
| 3D & Satış Hızlandırıcı | Showroom, pergola, mobilya, HORECA | 3D/AR satış linki, katalog QR'ları, teklif butonu, sıcak müşteri sinyali, ilgi raporu | Ürün adına göre | Barındırma ve analiz paketi |

Fiyatlar başlangıç hipotezidir; ilk müşteri görüşmeleriyle netleşir. "Dijital Kılavuz" paketine temel AI arama eklenip eklenmeyeceği açık bir karardır.

### Birim ekonomi

- **Değişken maliyet:** Müşteri başına ayda yaklaşık 10–25 € (barındırma, dağıtım, yapay zekâ sorguları).
- **Brüt kâr marjı:** Arka plan işleri büyük ölçüde otomatikleştiğinde abonelik gelirinde %85 ve üzeri hedeflenir.
- **Ölçek örneği:** Ortalama yıllık 2.000 € abonelikle 40 aktif müşteri, yılda 80.000 € tekrar eden gelir demektir. Kurulum ve 3D ek satışları bunun üzerine gelir.
- **Başlangıç gideri:** Ofis ve personel hariç ayda yaklaşık 2.650–5.550 TL (alan adı, e-posta, sunucu, yapay zekâ, saha numuneleri). Tek bir kurucu müşterinin kurulum bedeli aylarca işletme giderini karşılar.

### Müşterinin aldığı değer

- Yurt dışı servis telefonlarının ve teknisyen gönderiminin azalması
- Kılavuz baskı ve çeviri maliyetinin düşmesi
- Yönetmelik şartlarının garanti altına alınması
- Hangi arızanın nerede tekrar ettiğini gören Ar-Ge verisi
- Satışta daha hızlı karar ve sıcak müşteri takibi

## Satış ve müşteri edinme

Müşteri soyut bir teklife değil, kendi makinesinin çalışan demosuna ikna olur. Satış motorumuz bunun üzerine kurulu.

### Hedef müşteri kaynakları (ücretsiz)

- **Makine İhracatçıları Birliği (MİB) firma rehberi:** Binlerce ihracatçının açık listesi.
- **OSB kümeleri ve sektör dernekleri:** OSTİM'deki İŞİM; MAKFED altındaki TARMAKBİR, AİMSAD, POMSAD, PAGDER üye listeleri.
- **Uluslararası fuar katılımcı listeleri:** Maktek, WIN Eurasia, KOMATEK, PlastEurasia; EuroBlech ve Bauma'ya katılan Türk firmaları. Bütçesi ve ihracat odaklılığı en net kitle.
- **Zayıf web sitesi taraması:** Yabancı dilde sitesi olup kılavuzu olmayan veya eski taranmış PDF kullanan firmalar.

### Kapıyı açan üç taktik

1. **Kişiselleştirilmiş demo:** Randevu istemeden önce, hedef firmanın açık kataloğundan veya kılavuzundan, o firmanın logosuyla çalışan küçük bir QR demosu hazırlanır. Link LinkedIn veya WhatsApp'tan doğrudan yetkiliye gönderilir. Kendi makinesini çalışan bir asistanla gören yetkilinin dönüş oranı, soğuk e-postaya göre çok daha yüksektir.
2. **CE danışmanlarıyla ortaklık:** KOBİ'lerin zaten güvendiği ve her yıl para ödediği CE ve makine emniyeti danışmanlarına ilk yıl gelirinden %20–25 pay önerilir. Tek bir danışmanla anlaşmak onlarca sıcak sanayiciye erişim demektir. Danışmanın "önerirsem sorumluluk bana mı kalır?" sorusuna karşı ortak markalı hazır sunum ve "sorumluluk üreticide ve platformda" güvencesi verilir.
3. **Doğru kişi:** E-posta okumayan patron yerine 25–38 yaş arası ikinci kuşak yönetici ve dış ticaret / satış sonrası müdürü hedeflenir; demo doğrudan ona LinkedIn/WhatsApp'tan gider. Yüz yüze OSB ziyaretleri (tablet, basılı lazer QR etiket) saha satış ortağı olmadığı için şimdilik kapsam dışıdır; satış-lite yeterli dönüşüm vermezse yeniden değerlendirilir (`docs/kararlar.md`).

### Satış süreci

1. Hedef listeden firma seçilir, açık kaynaklardan kılavuz veya katalog bulunur.
2. Kişisel demo hazırlanır ve gönderilir.
3. Telefonla takip edilir, görüşme ayarlanır.
4. Görüşmede demo canlı gösterilir, Kurucu Pilot teklifi verilir.
5. Pilot başlar; dönem sonunda rapor sunulur.
6. Yıllık sözleşmeye geçiş ve ek modül (3D, ek dil, ek model) teklifi.
7. Memnun müşteriden referans görüşü ve logo kullanım izni alınır.

### Türk KOBİ gerçeği

- Tanımadığı bir girişime ilk görüşmede binlerce Euro ve 12 ay peşin ödemek zordur. Kurucu Pilot bu sürtünmeyi azaltmak içindir.
- Karar süreci (patron onayı, muhasebe, vade, çek/senet) haftalar sürebilir; satış takibi sabır ister.
- KOBİ'ler genelde son anda veya ilk denetim, gümrük ya da müşteri uyarısında harekete geçer. Yönetmelik gündemi bir kez değil, uzun süre satış konusu olmaya devam eder.

## Riskler, itirazlar, hukuk ve KVKK

### Müşteri itirazları ve cevaplarımız

| İtiraz | Cevabımız |
| --- | --- |
| "AI yanlış bilgi verirse sorumluluk kimde?" | Teknik olarak: asistan yalnızca kılavuzdan cevap verir, her cevapta kaynak sayfa gösterir, riskli konularda uyarır, bilmediğinde servise aktarır. Operasyonel olarak: üreticinin onayı olmadan hiçbir içerik yayına çıkmaz. Hukuki olarak: sözleşmede asistan "kılavuz içi yardımcı arama aracı" olarak tanımlanır. |
| "Yeni bir şirket 10 yıl ayakta kalır mı?" | Müşteri kendi alan adını kullanabilir. Sözleşmede veri taşınabilirlik garantisi vardır: ayrılırsa veya hizmet durursa tüm kılavuzlar HTML + PDF paketi olarak teslim edilir. |
| "CAD dosyamı verirsem rakip kopyalar" | Gizlilik (NDA) ve fikri mülkiyet maddesi; yalnızca dış kabuk modelleme seçeneği; CAD dosyası paylaşılmaz. |
| "Bizim kılavuzumuz zaten var" | Mevcut kılavuzunuzu kullanıyoruz. Fark: müşterinizin dilinde, 10 yıl erişilebilir, aranabilir ve sorulara cevap veren hale getiriyoruz. |
| "Pahalı" | Tek bir teknisyen gönderiminin veya baskı ve çeviri maliyetinin yıllık bedelle kıyaslanması; düşük riskli Kurucu Pilot. |

### İş riskleri ve önlemleri

| Risk | Önlem |
| --- | --- |
| İki kişilik ekibin aynı anda çok şey yapmaya çalışması | Tek niş, tek ana teklif; 3D ve ikinci kulvar ancak geçiş ölçütleri sağlanınca |
| "Ajans" tuzağına düşmek (her müşteriye özel proje) | Ürün kimliği: dijital ürün pasaportu ve servis platformu; standart paketler; 3D emeği ayrıca fiyatlanır |
| Fuar sonrası iptal (churn) | 12 aylık sözleşme; QR'ların sadece fuara değil ürün gövdesine, kataloga ve siteye yerleştirilmesi; aylık değer raporu |
| Kötü kaliteli kılavuzlar (taranmış, karmaşık tablolar) | Metne çevirme ve tablo işleme adımı; hibrit arama; her kılavuz için yayın öncesi test soruları |
| Yanlış çeviri | Teknik terim sözlüğü, her dil için kontrol adımı, üretici onayı |
| Global rakiplerin Türkiye'ye girmesi | Müşteri ilişkisi, referanslar, CE danışmanı ağı, hizmet kalitesi |
| Yapay zekâ sağlayıcısına bağımlılık | Sağlayıcının değiştirilebileceği mimari |
| Mevzuatın değişmesi | CE danışmanlarıyla düzenli teyit; AB düzenlemelerinin takibi |

### KVKK ve veri koruma

- Son kullanıcı ekranı ve AI sohbeti tamamen anonim tasarlanır. Ad, telefon, e-posta alınmaz; yalnızca oturum kimliği, ürün kodu ve dil tutulur.
- Servis aktarımı kullanıcının kendi WhatsApp'ından yapılır; kişisel veri sistemimize girmez.
- Kişisel veri yurt dışındaki bir sunucuya veya yapay zekâ servisine aktarılacaksa, KVKK Madde 9 gereği standart sözleşme imzalanır ve imzadan sonra 5 iş günü içinde Kurul'a bildirilir. Firma kullanıcılarının (servis ekibi, yönetici) hesap bilgileri bu kapsamda değerlendirilir.
- AB'deki son kullanıcılar için GDPR uyumlu aydınlatma metni ve gizlilik politikası yayınlanır.

### Hazırlanacak hukuki belgeler

- Hizmet sözleşmesi: AI sorumluluk maddesi, onay kilidi, veri taşınabilirlik, gizlilik (NDA), 10 yıl erişim taahhüdünün kapsamı
- Kurucu Pilot teklif şablonu
- CE danışmanı gelir paylaşımı sözleşmesi
- KVKK aydınlatma metni ve gizlilik politikası
- Ortaklık sözleşmesi

Bu bölüm hukuki tavsiye değildir; belgeler bir avukatla son haline getirilmelidir.

## Ekip, roller ve çalışma düzeni

Proje iki yazılımcı ortakla başlıyor; saha satış rolü yok. İki ortak da kod yazar, kulvarları klasör bazında ayrılır ki işler çakışmasın. Satış, ürün-öncülüğünde yürür: demo üretimi otomatiktir, haftalık küçük bir ortak satış bloğuyla gönderilir ve takip edilir (ayrıntı `docs/kulvarlar.md`).

| Rol | Sorumluluklar |
| --- | --- |
| Ortak A: Çekirdek (QR + kılavuz + AI) | QR ürün sayfası ve kalıcı adresler, kılavuz işleme ve çeviri hattı, AI asistan ve risk kuralları, çekirdek veri modeli, onay kilidi, PDF/HTML dışa aktarma, müşteri kılavuzlarının yayına alınması, teknik görüşmeler |
| Ortak B: Deneyim ve büyüme (3D/AR + ölçüm + demo motoru) | 3D/AR görüntüleyici ve 3D dosya hattı, ölçüm ve sıcak müşteri altyapısı, `/admin` ve aylık rapor, tanıtım sitesi, kişisel demo üretim hattı ve gönderim kuyruğu, hedef firma ve CE danışmanı listeleri, CE danışmanı ilişkisi |
| İkisi birlikte | Teklif ve sözleşme kapanışı, haftalık satış bloğu (haftada 4 saat), ortaklık ve hukuk konuları |

### Yazılı ortaklık prensipleri

1. Her ortağın haftalık minimum çalışma taahhüdü.
2. Eşit gider katkısı ve iki ortağın da gördüğü şeffaf harcama tablosu.
3. Emek ve süreye bağlı pay hak edişi (vesting): erken ayrılan ortak payının tamamını götürmez.
4. Kod, marka, alan adı ve müşteri listesinin şirkete ait olduğunun yazılı olması.

### Araçlar ve ortak hafıza

- **Claude Projesi (ortak çalışma alanı):** Bu doküman, kararlar, satış notları ve müşteri bilgileri burada durur. Hangi sohbetten veya cihazdan çalışılırsa çalışılsın Claude bunları okuyarak başlar.
- **GitHub deposu:** Tüm kod. İki ortak da aynı depoyla, kendi Claude Code oturumlarıyla çalışır. Klasör sahipliği `.github/CODEOWNERS`'ta; kulvarlar arası arayüzler `docs/sozlesmeler.md`'de. Claude Code oturumları kişiseldir; ortak durum depoda ve Projede tutulur.
- **`CLAUDE.md`:** Deponun kökündeki proje kuralları dosyası. Claude her oturumda okur (örn. "AI asla kılavuz dışı cevap vermez", "son kullanıcıdan kişisel veri alınmaz").
- **`.mcp.json`:** İki ortakta da aynı Claude Code araçlarının (Supabase, Cloudflare, Playwright, Context7) kurulu olmasını sağlar. Şifreler bu dosyaya girmez.
- **Kararlar kaydı:** Her önemli karar tarihi ve gerekçesiyle yazılır (depoda `docs/kararlar.md` veya Projede).

### Çalışma kuralları

- Her iş ayrı dalda (branch) yapılır; ana dala birleştirmeden önce gözden geçirilir.
- Tekrar eden işler Claude Code skill'ine dönüştürülür: `kilavuz-isle` (PDF'i bölümle, çevir, kontrol et), `demo-hazirla` (firmanın PDF'inden kişisel demo), `aylik-rapor`, `ceviri-denetle`.
- Yayın öncesi kontrol ajanları çalışır: çeviri terim denetimi ve güvenlik uyarısı denetimi.
- QR sayfası her değişiklikte telefon ekranı boyutunda test edilir.
- Haftada bir kısa ortak toplantı: ne yapıldı, ne takıldı, sıradaki ne.

### Ne zaman kim eklenir

- 3D modelleme yükü arttığında: proje bazlı serbest 3D modelleyici.
- Çeviri kontrolü için: dil başına teknik çevirmen (ihtiyaç halinde).
- Hukuk ve muhasebe: dışarıdan avukat ve mali müşavir.
- Müşteri sayısı büyüdükçe: müşteri başarı / içerik operasyon sorumlusu.

## Aşamalı yol haritası

Yol haritası takvime değil, geçiş ölçütlerine bağlıdır. Bir aşamaya, öncekinin ölçütü sağlanmadan geçilmez. Takvim sıkışırsa önce 3D'den kısılır, kılavuz + AI çekirdeğinden değil.

1. **Temel ve kararlar**
   - Yapılacaklar: Açık kararların verilmesi; marka ve alan adı; kurumsal e-posta ve tek sayfalık site; GitHub deposu ve Claude Code kurulumu; ürün pasaportu veri modeli ve kalıcı QR adresleri; tanıdık bir üreticiden gerçek bir kılavuz temini; hedef firma ve CE danışmanı listeleri.
   - Geçiş ölçütü: Kararlar yazılı; gerçek bir kılavuz elde; yapay zekâ sağlayıcısı 20 soruluk testle seçilmiş.
2. **Amiral gemisi demo**
   - Yapılacaklar: Gerçek kılavuzla çalışan QR sayfası; dil algılama; PDF indirme ve basılı kopya talebi; güvenlik föyü; kaynaklı AI asistan; güvenlik uyarısı; WhatsApp servis aktarımı; parçaya tıklanabilen bir örnek 3D model.
   - Geçiş ölçütü: Yabancı bir dilde sorulan 20 test sorusunun en az 18'i doğru ve kaynaklı; kılavuz dışı sorularda uydurma cevap yok; sayfa telefonda sorunsuz.
3. **Demo üretme hattı ve ilk temaslar**
   - Yapılacaklar: Bir firmanın açık PDF'inden kısa sürede kişisel demo çıkaran süreç (Claude Code skill'i olarak); en güçlü hedef firmalara demo gönderimi (haftada 5); CE danışmanı görüşmeleri (ayda 1); haftalık ortak satış bloğu.
   - Geçiş ölçütü: Bir kişisel demo bir iş gününde hazırlanabiliyor; en az 5 demo gönderilmiş ve en az 2 görüşme yapılmış; en az 1 CE danışmanı ortaklığa sıcak.
4. **Kurucu pilotlar**
   - Yapılacaklar: Müşteri onay kilidi; HTML + PDF dışa aktarma; revizyon geçmişi; sözleşme ve teklif şablonları; fatura kesebilecek yasal yapı; ilk pilotların yayına alınması.
   - Geçiş ölçütü: En az 3 ödeme yapan pilot yayında; ilk dönem raporları sunulmuş.
5. **Referans ve yıllık sözleşmeler**
   - Yapılacaklar: Pilotların yıllığa geçirilmesi; referans görüşleri ve logo izinleri; aylık raporun yarı otomatik hale gelmesi; düzenli yeni firma teması.
   - Geçiş ölçütü: En az 5 ödeme yapan müşteri; en az 2 referans; pilotların en az yarısı yıllık sözleşmede.
6. **Ürün derinleştirme**
   - Yapılacaklar: AI Servis paketinin tüm özellikleri (fotoğrafla arıza, arıza ve Ar-Ge raporu, eksik konu önerisi); 3D/AR eklentisinin düzenli satışı; firmaya özel alan adı; yönetici karnesi.
   - Geçiş ölçütü: Müşterilerin bir kısmı üst pakete veya eklentiye geçmiş; müşteri başına operasyon süresi düşüyor.
7. **Ölçekleme**
   - Yapılacaklar: Müşteri sayısı 10'u geçince firmanın kendi kılavuzunu yükleyip yönettiği panel; patlatılmış görünüm ve yedek parça seçici; ikinci kulvar (pergola, mobilya, HORECA); yatırım ve destek başvuruları.
   - Geçiş ölçütü: İkinci kulvarda ilk ödeme yapan müşteriler; tekrar eden gelir işletme giderlerini karşılıyor.
8. **Yeni sektörler**
   - Yapılacaklar: AB dijital ürün pasaportu ve batarya pasaportu gibi zorunluluklarla açılan sektörlere (demonte mobilya, HVAC ve batarya, medikal cihaz, tekstil, yapı malzemeleri) aynı altyapıyla giriş.

**İlk aşamalarda bilerek yapılmayacaklar:** müşteri paneli, yedek parça motoru, aynı anda birden fazla sektör, ilk ödeme onayı gelmeden sabit giderli şirket yapısı.

## Başarı ölçütleri

Her ay aynı göstergelere bakılır. Hedef değerler ilk müşterilerden gelen veriyle belirlenir.

| Alan | Gösterge | Neden önemli |
| --- | --- | --- |
| Ürün kalitesi | Test sorularında doğru ve kaynaklı cevap oranı | Asistanın güvenilirliği ürünün özüdür |
| Ürün kalitesi | Uydurma cevap sayısı (hedef: sıfır) | Tek bir yanlış güvenlik bilgisi itibarı bitirir |
| Ürün kalitesi | Asistanın kendi başına çözdüğü soruların oranı (servise aktarılmayanlar) | Müşterinin servis yükünün ne kadar azaldığını gösterir |
| Operasyon | Bir kılavuzun alınıp yayına çıkması arasındaki süre | Ölçeklenebilirliğin anahtarı |
| Operasyon | Bir kişisel demonun hazırlanma süresi | Satış motorunun hızı |
| Satış | Gönderilen demo → görüşme → pilot → yıllık dönüşüm oranları | Satış hunisinin nerede tıkandığını gösterir |
| Satış | CE danışmanı kanalından gelen müşteri sayısı | En büyük kaldıracın çalışıp çalışmadığı |
| Finans | Tekrar eden yıllık gelir | Şirketin asıl değeri |
| Finans | Müşteri başına aylık değişken maliyet | Marjın korunması |
| Müşteri | Yıllık yenileme oranı ve ek modül satışı | Müşterinin değer görüp görmediği |
| Müşteri | Müşteri başına aylık QR açılma ve soru sayısı | Ürünün sahada gerçekten kullanılıp kullanılmadığı |

## Açık kararlar

Aşağıdaki kararlar verildikçe işaretlenir ve cevabı altına yazılır.

- [ ] **Başlangıç nişi:** İlk referanslar hangi alt nişten toplanacak (paketleme, gıda, tarım, başka)?
- [ ] **Kulvar ataması ve 3D:** Kim A (çekirdek), kim B (deneyim ve büyüme)? 3D modellemeyi B mi yapacak, dışarıdan destek alınacak mı? (İki ortağın da yazılımcı olduğu karar verildi; bkz. `docs/kulvarlar.md`.)
- [ ] **İlk gerçek kılavuz:** Demo için kılavuzunu (ve varsa CAD dosyasını) verecek tanıdık bir üretici var mı?
- [ ] **Başlangıç fiyatı:** İlk müşterilere indirimli Kurucu Pilot mu, tam liste fiyatı mı?
- [ ] **Dijital Kılavuz paketinde AI:** Temel AI arama bu pakete dahil mi, yoksa yalnızca AI Servis paketinde mi?
- [ ] **Yapay zekâ sağlayıcısı:** Claude mu Gemini mi? 20 soruluk testin sonucuna göre.
- [ ] **Ortaklık şartları:** Haftalık çalışma taahhüdü, gider katkısı, pay dağılımı ve vesting.
- [ ] **Şirket yapısı:** Hangi tür (şahıs, adi ortaklık, limited) ve ne zaman? Genç girişimci istisnası ve yatırım planı birlikte değerlendirilmeli; mali müşavirle konuşulacak.
- [ ] **Marka adı:** Sektöre sıkışmayan, uluslararası tınılı isim ve alan adı.

## Sözlük

| Terim | Anlamı |
| --- | --- |
| Ürün pasaportu | Bir ürüne ait tüm bilgilerin (kılavuz, 3D, AI bilgisi, kayıtlar) bağlandığı tek dijital kayıt |
| Kalıcı QR / kalıcı adres | Yıllarca değişmeyen, ürün sayfasına giden adres (`/p/model-x`) |
| 2023/1230 | AB Makine Yönetmeliği ve onu esas alan Türk Makine Emniyeti Yönetmeliği |
| Madde 10(7) | Yönetmeliğin dijital kullanım kılavuzu şartlarını belirleyen maddesi |
| CE | Ürünün AB mevzuatına uygun olduğunu gösteren işaret |
| Omnibus IV | Dijital kılavuzu birçok ürün grubunda üreticinin tercihine bırakan AB düzenlemesi |
| DPP (Dijital Ürün Pasaportu) | AB'nin ürünler için getirdiği dijital bilgi kaydı zorunluluğu |
| eIFU | Medikal cihazlar için elektronik kullanım talimatı |
| Kaynaklı AI / RAG | Yapay zekânın cevabı genel bilgiden değil, verilen belgelerden üretmesi ve kaynağı göstermesi |
| Hibrit arama | Anlam benzerliği araması ile tam kelime/kod aramasının birlikte kullanılması |
| OCR | Taranmış (fotoğraf) sayfaları metne çevirme |
| Güvenlik kalkanı | Riskli konularda AI'ın kırmızı uyarı verip yetkiliye yönlendirmesi |
| Eskalasyon / servise aktarma | AI'ın çözemediği konuyu Türkçe özetle firmanın servisine iletmesi |
| Onay kilidi | Üretici onaylamadan hiçbir içeriğin yayına çıkmaması |
| Veri taşınabilirlik | Müşterinin tüm içeriğini HTML + PDF paketi olarak alabilmesi |
| 3D / GLB / USDZ | 3D model; web için GLB, iPhone AR için USDZ dosya biçimi |
| WebAR / WebXR | Uygulama indirmeden tarayıcıdan açılan artırılmış gerçeklik |
| Quick Look / Scene Viewer | iPhone ve Android'in yerleşik AR görüntüleyicileri |
| Hotspot | 3D modelde tıklanabilir nokta (parça seçimi için) |
| Patlatılmış görünüm | Makinenin parçalarına ayrılmış 3D görünümü |
| Sonsuz raf | Showroom'da olmayan ürünlerin 3D/AR ile gösterilmesi |
| Sıcak müşteri sinyali | Takip kodlu linkin açıldığını satışçıya bildiren uyarı |
| Kurucu Pilot | İlk müşterilere sunulan düşük riskli başlangıç paketi |
| ARR | Yıllık tekrar eden gelir |
| Churn | Müşteri kaybı, aboneliğin iptali |
| Vesting | Ortaklık payının zamanla ve emeğe bağlı olarak hak edilmesi |
| KVKK Madde 9 | Kişisel verilerin yurt dışına aktarımı kuralları |
| MCP | Claude Code'un dış sistemlere (veritabanı, Cloudflare vb.) bağlanmasını sağlayan araç protokolü |
| Skill | Claude'a tekrar eden bir işi her seferinde aynı şekilde yaptıran hazır talimat paketi |
| `CLAUDE.md` | Claude Code'un her oturumda okuduğu proje kuralları dosyası |

## Kaynaklar

Proje taslakları: Girişim Master Dokümanı, Sistem Hazırlık Haritası, Stratejik Analiz ve Mimari Yol Haritası.

- [Resmî Gazete: Makine Emniyeti Yönetmeliği (2023/1230/AB), 16 Ekim 2026](https://www.resmigazete.gov.tr/eskiler/2026/10/20261016-12.htm)
- [Yeni Makine Emniyeti Yönetmeliği yükümlülükleri — Hukukçular Evi](https://hukukcularevi.com/makine-emniyeti-yonetmeligi-2023-1230-imalatci-ithalatci-dagitici-yukumlulukleri-ce-isareti-piyasadan-cekme-idari-para-cezasi-itiraz-7223/)
- [EUR-Lex: Makine Yönetmeliği özeti](https://eur-lex.europa.eu/EN/legal-content/summary/machinery-safety-requirements.html)
- [Madde 10(7) dijital kılavuz şartları — Compliance & Risks](https://www.complianceandrisks.com/?p=25849)
- [tekom: New Machinery Regulation, Instructions for Use](https://www.tekom.de/die-tekom/publikationen/fachbuecher/detail/new-machinery-regulation)
- [Omnibus IV: AB Parlamentosu kararı (Konsey belgesi)](https://data.consilium.europa.eu/doc/document/ST-16470-2026-INIT/en/pdf)
- [KVKK: Yurt Dışına Aktarım](https://www.kvkk.gov.tr/Icerik/2053/Yurtdisina-Aktarim)
- [branchly: B2B üreticiler için QR ve çok dilli AI](https://branchly.io/en/b2b2c)
- [Helport AI HyprX for Hardware](https://briefglance.com/companies/helport-ai-inc/pulses/50563)
- [Manual.to](https://www.g2.com/products/manual-to/discuss)
- [JustRelate: EU Machinery Regulation](https://www.justrelate.com/eu-machinery-regulation)
- [realvirtual: Machinery Regulation 2027 digital manual](https://realvirtual.io/en/blog/machinery-regulation-2027-digital-manual/)
- [WAFIOS myWAFIOS.ai](https://chargedevs.com/?p=622979)
- [ABB My Measurement Assistant+](https://control.com/news/abb-enhances-device-maintenance-with-updated-digital-solution/)
- [Wittmann AIM4Help](https://www.ptonline.com/products/wittmanns-aim4help-interactive-assistant-adds-voice-prompting)
- [model-viewer: Annotations](https://modelviewer.dev/examples/annotations/)
- [model-viewer: Augmented Reality](https://modelviewer.dev/examples/augmentedreality)
- [Claude API: Citations](https://platform.claude.com/docs/en/build-with-claude/citations)
- [AI 3D model üretim araçları karşılaştırması — RapidDirect](https://www.rapiddirect.com/blog/best-8-ai-3d-model-generators/)
- [Supabase MCP](https://supabase.com/docs/guides/ai-tools/mcp)
- [Cloudflare + Claude Code](https://developers.cloudflare.com/agent-setup/claude-code/)
- [Playwright MCP](https://playwright.dev/mcp/clients/claude-code)
