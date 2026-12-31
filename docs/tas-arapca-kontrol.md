# Taş showroom'u: Arapça metin kontrolü

**Durum: Ana dil konuşuru henüz okumadı.** Okuyan kişi "Doğru mu?" sütununa evet ya da hayır, "Not" sütununa önerisini yazar (hücrede `|` kullanmayın). Bitince bu satıra okuyanı ve tarihi yazmak için `src/modules/tas/arapca-belge.ts` değiştirilir.

Tablo `src/modules/tas/metin.ts` dosyasından üretilir, metin sütunları elle değiştirilmez. Metin değişince yenileyin: `BELGE_YAZ=1 npx vitest run src/modules/tas/metin.test.ts` (PowerShell: `$env:BELGE_YAZ=1`). Metni değişmeyen satırların notları korunur. Değişken içeren metinler örnek değerle yazıldı.

| Anahtar | TR | AR | Doğru mu? | Not |
| --- | --- | --- | --- | --- |
| ornekUyari | Kurgusal örnek: firma, plakalar, lotlar ve fiyatlar gerçek değildir. Dokular bilgisayarda üretildi. | نموذج خيالي: الشركة والألواح والدفعات والأسعار غير حقيقية، والنقوش مُولّدة بالحاسوب. |  |  |
| dilSecimi | Dil | اللغة |  |  |
| stokBaslik | Stoktaki plakalar | الألواح المتوفرة |  |  |
| stokGiris | Bir plaka seçin; mekânda görün, metrajınızı hesaplayın. | اختر لوحًا وشاهده في المكان واحسب الكمية التي تحتاجها. |  |  |
| hepsi | Hepsi | الكل |  |  |
| filtre | Taş türü | نوع الحجر |  |  |
| geri | Bütün plakalar | كل الألواح |  |  |
| tur.mermer | Mermer | رخام |  |  |
| tur.traverten | Traverten | ترافرتين |  |  |
| tur.oniks | Oniks | أونيكس |  |  |
| tur.granit | Granit | غرانيت |  |  |
| yuzey.cilali | Cilalı | مصقول لامع |  |  |
| yuzey.honlu | Honlu | مصقول مطفأ |  |  |
| yuzey.dolgulu | Dolgulu, honlu | معبأ المسام ومطفأ |  |  |
| olcu | Plaka ölçüsü | مقاس اللوح |  |  |
| kalinlik | Kalınlık | السماكة |  |  |
| yuzeyAdi | Yüzey | التشطيب |  |  |
| turAdi | Taş | الحجر |  |  |
| lot | Lot | الدفعة |  |  |
| stok | Stok | المخزون |  |  |
| fiyat | m² fiyatı | سعر المتر المربع |  |  |
| fiyatSor | Fiyat sorunuz | عند الطلب |  |  |
| fiyatSorNotu | Fiyatı ihracatçı bildirir; hesabınızı göndererek teklif isteyin. | يحدّد المصدّر السعر. أرسل الكميات المطلوبة للحصول على عرض سعر. |  |  |
| stokBos | Şu anda listelenen plaka yok. | لا توجد ألواح معروضة حاليًا. |  |  |
| guncelStok | Güncel stok için sorun | اسأل عن المخزون الحالي |  |  |
| guncelStokNotu | Güncel stok sayısı doğrulanmadı; teklif isterken stoku da sorun. | لم يُؤكَّد المخزون الحالي؛ اسأل عنه عند طلب عرض السعر. |  |  |
| guncelFiyat | Güncel fiyat için sorun | اسأل عن السعر الحالي |  |  |
| dogrulandi | İhracatçı 30.12.2026 tarihinde bildirdi | أبلغ عنه المصدّر بتاريخ 30.12.2026 |  |  |
| satildi | Bu plaka artık stokta değil | لم يعد هذا اللوح متوفرًا |  |  |
| satildiNotu | Stoktaki diğer plakalara bakabilirsiniz. | يمكنك الاطلاع على الألواح الأخرى المتوفرة. |  |  |
| plakaAdet.1 | 1 plaka | عدد الألواح: 1 |  |  |
| plakaAdet.2 | 12 plaka | عدد الألواح: 12 |  |  |
| gorunum | Görünüm | العرض |  | EMİN DEĞİLİZ: "العرض" aynı ekranda "en (genişlik)" için de kullanılıyor; "طريقة العرض" ya da "المشهد" daha mı doğru? |
| plakaGorunumu | Plaka | اللوح |  |  |
| mekan.banyo | Banyo | حمّام |  |  |
| mekan.lobi | Otel lobisi | ردهة فندق |  |  |
| mekan.mutfak | Mutfak adası | جزيرة مطبخ |  |  |
| mekanAciklama | Otel lobisi görünümü: Calacatta, 2'li kelebek | عرض ردهة فندق: Calacatta، متناظر (Bookmatch) |  | EMİN DEĞİLİZ: "عرض" burada görünüm; genişlik ya da teklif sanılır mı? |
| mekanNotu | Damarlar gerçek ölçekte. Ekran rengi taşın renginden farklı olabilir. | العروق معروضة بمقياسها الحقيقي. قد تختلف الألوان على الشاشة عن لون الحجر. |  |  |
| mekanHata | Mekân görseli yüklenemedi. Bağlantınızı kontrol edip yeniden seçin. | تعذّر تحميل صورة المكان. تحقق من الاتصال ثم اختره مرة أخرى. |  |  |
| yukleniyor | Hazırlanıyor… | جارٍ التحضير… |  |  |
| yakindan | Dokuya yakından bak | انظر إلى النقش عن قرب |  |  |
| kapat | Kapat | إغلاق |  |  |
| dizilimAdi | Dizilim | طريقة التركيب |  | EMİN DEĞİLİZ: "طريقة التركيب" montaj yöntemi gibi okunur mu? Kastedilen plakaların desen dizilimi. |
| dizilim.duz | Düz | مستقيم |  |  |
| dizilim.ikili | 2'li kelebek | متناظر (Bookmatch) |  | EMİN DEĞİLİZ: "متناظر (Bookmatch)" taş sektöründe kullanılan karşılık mı? |
| dizilim.dortlu | 4'lü kelebek | متناظر رباعي |  |  |
| dizilimNotu.duz | Plakalar aynı yönde yan yana gelir. | توضع الألواح جنبًا إلى جنب في الاتجاه نفسه. |  |  |
| dizilimNotu.ikili | Ardışık iki plaka kitap gibi açılır; damarlar ek yerinde aynalanır. | لوحان متتاليان يُفتحان مثل الكتاب، فتتناظر العروق عند الفاصل. |  |  |
| dizilimNotu.dortlu | Dört plaka ortada buluşur; damarlar iki yönde aynalanır. | تلتقي أربعة ألواح في الوسط، فتتناظر العروق في الاتجاهين. |  |  |
| kelebekYok | Bu taşın deseni yönsüz olduğu için kelebek dizilim sunulmuyor. | نقش هذا الحجر بلا اتجاه، لذلك لا يتوفر التركيب المتناظر. |  |  |
| hesapBaslik | Projeniz için hesap | احسب كمية مشروعك |  |  |
| olcuBicimi | Ölçüyü nasıl gireceksiniz? | كيف تريد إدخال المقاس؟ |  |  |
| alanGir | Toplam m² | إجمالي م² |  |  |
| olcuGir | En × boy | العرض × الطول |  |  |
| alanEtiket | Kaplanacak alan (m²) | المساحة المطلوب تغطيتها (م²) |  |  |
| en | En (cm) | العرض (سم) |  |  |
| boy | Boy (cm) | الطول (سم) |  |  |
| adet | Adet | العدد |  |  |
| satirEkle | Ölçü ekle | أضف مقاسًا |  |  |
| satirSil | 2. ölçüyü sil | احذف المقاس 2 |  |  |
| satir | 2. ölçü | المقاس 2 |  |  |
| fire | Fire (%) | الهدر (%) |  |  |
| fireNotu | Kesim ve damar eşleştirme payı. Ustanızın önerdiği oranı yazabilirsiniz. | نسبة إضافية للقص ومطابقة العروق. يمكنك كتابة النسبة التي ينصح بها المنفّذ. |  |  |
| olcuBekleniyor | Ölçünüzü yazın, kaç plaka gerektiğini gösterelim. | أدخل المقاس لنعرض عدد الألواح المطلوبة. |  |  |
| olcuHatasi | Ölçüler sıfırdan büyük sayı, fire 0 ile 50 arasında olmalı. | يجب أن تكون المقاسات أرقامًا أكبر من الصفر، والهدر بين 0 و50. |  |  |
| belirsizSayi | Binlik ayırıcı kullanmadan yazın: 1250 ya da 1,25 | اكتب الرقم دون فاصل الآلاف: 1250 أو 1.25 |  |  |
| gerekenPlaka | Gereken plaka | الألواح المطلوبة |  |  |
| netAlan | Net alan | المساحة الصافية |  |  |
| fireliAlan | Fire dahil | مع الهدر |  |  |
| alinanAlan | Alınacak alan | المساحة المطلوب شراؤها |  |  |
| tutar | Tahmini tutar | الإجمالي التقديري |  |  |
| tutarNotu | Plakalar bütün satılır. Nakliye, ambalaj, kesim, sigorta ve vergi dahil değildir. | تُباع الألواح كاملة. لا يشمل السعر الشحن والتغليف والقص والتأمين والضرائب. |  |  |
| eksik | Bu lottan stokta 12 plaka var; 3 plaka eksik kalıyor. Başka lotta renk ve damar değişebilir. | عدد الألواح المتوفرة من هذه الدفعة: 12، وعدد الألواح الناقصة: 3. قد يختلف اللون والعروق في دفعة أخرى. |  |  |
| sigmayan | 1. ölçü tek plakadan çıkmaz; ek yeri olur. | لا يمكن قصّ ما يلي من لوح واحد، وستظهر وصلة: المقاس 1 |  |  |
| kesimNotu | Parçalar plakaya tam bölünmediği için alan hesabından daha çok plaka gerekiyor. | لأن مقاسات القطع لا تملأ اللوح دون فضلات، تحتاج إلى ألواح أكثر مما تشير إليه المساحة وحدها. |  |  |
| katNotu.1 | Kelebek dizilim için plaka sayısı 2'nin en yakın üst katına yuvarlandı. | رُفع عدد الألواح إلى أقرب مضاعف للعدد 2 من أجل التناظر. |  |  |
| katNotu.2 | Kelebek dizilim için plaka sayısı 4'ün en yakın üst katına yuvarlandı. | رُفع عدد الألواح إلى أقرب مضاعف للعدد 4 من أجل التناظر. |  |  |
| teklifBaslik | Teklif isteyin | اطلب عرض سعر |  |  |
| teklifAc | Teklif özetini aç (yazdır / PDF) | افتح ملخص العرض (طباعة / PDF) |  |  |
| whatsapp | WhatsApp ile gönder | أرسل عبر واتساب |  |  |
| eposta | E-posta ile gönder | أرسل بالبريد الإلكتروني |  |  |
| gizlilik | Adınızı ya da telefonunuzu istemiyoruz. Mesaj kendi uygulamanızda açılır, göndermeden değiştirebilirsiniz. | لا نطلب اسمك أو رقم هاتفك. تُفتح الرسالة في تطبيقك ويمكنك تعديلها قبل الإرسال. |  |  |
| ornekAlici | Örnek firmanın iletişim bilgisi yoktur: mesajın kime gideceğini siz seçersiniz. | لا توجد بيانات اتصال للشركة النموذجية: أنت من يختار مستلم الرسالة. |  |  |
| gizlilikSayfasi | Gizlilik | الخصوصية |  |  |
| mesaj | Merhaba Ege Mermer, bu plaka için teklif rica ediyorum:<br>Calacatta (lot KD-2041)<br>Dizilim: 2'li kelebek<br>Net alan: 45,5 m²<br>Plaka: 10 (57 m²)<br>Tahmini tutar: 12.255 EUR<br>Özet kodu: T-1234<br>https://ornek.example/tas | مرحبًا Ege Mermer، أرغب في الحصول على عرض سعر لهذا اللوح:<br>Calacatta (الدفعة KD-2041)<br>طريقة التركيب: متناظر (Bookmatch)<br>المساحة الصافية: 45,5 m²<br>عدد الألواح: 10 (57 m²)<br>الإجمالي التقديري: 12.255 EUR<br>رمز الملخص: T-1234<br>https://ornek.example/tas |  |  |
| konu | Teklif talebi: Calacatta (T-1234) | طلب عرض سعر: Calacatta (T-1234) |  |  |
| ozetBaslik | Teklif özeti | ملخص عرض السعر |  |  |
| ozetDegil | Tahminidir; proforma fatura ya da bağlayıcı teklif değildir. | هذا تقدير، وليس فاتورة مبدئية (Proforma) ولا عرضًا ملزمًا. |  |  |
| ozetYok | Bu özet açılamadı | تعذّر فتح هذا الملخص |  |  |
| ozetYokNotu | Bağlantı eksik ya da plaka artık stokta değil. Plakayı yeniden seçip hesabı tekrarlayın. | الرابط غير مكتمل أو لم يعد اللوح متوفرًا. اختر اللوح وأعد الحساب. |  |  |
| tarih | Tarih | التاريخ |  |  |
| kod | Özet kodu | رمز الملخص |  |  |
| birimFiyat | m² fiyatı | سعر المتر المربع |  |  |
| yazdir | Yazdır ya da PDF kaydet | اطبع أو احفظ بصيغة PDF |  |  |
| paylas | Bağlantıyı paylaş | شارك الرابط |  |  |
| kopyalandi | Bağlantı kopyalandı | نُسخ الرابط |  |  |
| yazdirNotu | Yazdırma açılmazsa sayfayı telefonunuzun tarayıcısında açın ya da bağlantıyı paylaşın. | إذا لم تظهر نافذة الطباعة، فافتح الصفحة في متصفح هاتفك أو شارك الرابط. |  |  |
| duzenle | Hesabı değiştir | تعديل الحساب |  |  |
| doldur | Elle doldurulur | يُملأ بخط اليد |  |  |
| alici | Alıcı firma | الشركة المشترية |  |  |
| yetkili | Yetkili | الشخص المسؤول |  |  |
| teslim | Teslim yeri ve şekli | مكان التسليم وشروطه |  |  |
| kosullar.0 | Fiyat ve stok, bağlantı açıldığı andaki stok kaydından gelir; ihracatçı onaylayana kadar değişebilir. | السعر والمخزون مأخوذان من سجل المخزون وقت فتح الرابط، وقد يتغيران حتى يؤكدهما المصدّر. |  |  |
| kosullar.1 | Nakliye, ambalaj, kesim, sigorta ve vergi dahil değildir. | لا يشمل السعر الشحن والتغليف والقص والتأمين والضرائب. |  |  |
| kosullar.2 | Doğal taşta renk ve damar plakadan plakaya değişir; sevkten önce lot fotoğrafı isteyin. | يختلف لون الحجر الطبيعي وعروقه من لوح إلى آخر؛ اطلب صور الدفعة قبل الشحن. |  |  |
