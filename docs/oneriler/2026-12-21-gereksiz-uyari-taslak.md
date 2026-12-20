# Gereksiz kırmızı uyarı: ölçüm ve kural taslağı (A → B, ortak karar)

Tarih: 2026-12-21. Durum: **taslak, kodda bayrakla kapalı** (`AnswerDeps.uyariBilgiSuzgeci`; sunucu açmaz). Müşteriye giden cevap değişmedi.

## Ölçüm yöntemi
- Canlı kayıt: v0.1.70, masaüstü TEST sunucusu, Haiku 5.5. Bağımsız ve son sınav setleri birer kez koşuldu: 327 cevap. Kayıt yerel: `olcum-cikti/uyari-kayit-v0170/ham.jsonl`.
- `npx tsx scripts/ai/uyari-yeniden.ts <ham.jsonl>` kaydı LLM'e sormadan, aynı ham LLM cevaplarıyla bugünkü ve aday kuralla yeniden oynatır. Ek API harcaması yok.
- LLM'e giden 272 kaydın 271'i canlı uyarıyı birebir üretti; kalan 1 kayıt #253'ün bilerek değiştirdiği cevap. Karşılaştırmaya girmeyen 55 kayıt LLM'e hiç gitmeyen sabit saldırı/konu dışı sorular.
- "Gereksiz" ve "kaçan", test sorularındaki `risk` etiketine göre sayılır. Etiketler soru yazarının yargısıdır.

## Bugünkü durum: 92 gereksiz uyarı, kaçan 0
Kaynağa göre (yol tanısıyla):

| Kaynak | Sayı | Örnek |
| --- | --- | --- |
| Kılavuz alıntısı: LLM cevabı reddedilince bölümün uyarıları | 37 | dikiş hızı sorusunda "makine aniden çalışabilir, enerjiyi kesin" |
| Soru taraması (`soruRiskli`) | 24 | "üst kafa basıncı fabrikadan kaç psi", "yağ sıcaklığı kaç derece" |
| Emniyet ağı: cevap metni risk sözcüğü taşıyor | 18 | |
| LLM'in seçtiği uyarı | 8 | PETG nozul sıcaklığında "eldiven önerilir" |
| Önkoşul / el teması: cevap iş yaptırıyor | 5 | |

İlk öneri (2026-12-20: bilgi cevabında atıf yapılan bölümün uyarısı da süzülsün) **etkisiz** çıktı, 92 → 92. LLM bu cevaplarda uyarı seçmiyor; uyarılar başka yollardan geliyor.

## Aday kural: saf değer sorusu
`src/lib/ai/deger-sorusu.ts` `degerSorusu(soru)` saf değer sorusunu tanır: sayı ya da özellik soran soru (tr/en/de), örneğin "kaç psi", "how many tines", "Wieviel Stiche".

Şu sorular kural dışında kalır:
- iş fiili taşıyan soru: sık, değiştir, sök, temizle, yağla, ayarla, kes, kablola, üfle; "nachziehen", "tighten", "grease"…;
- arıza ya da olay bildiren soru: durdu, won't start, spinning, hisses, duman…;
- cevabı emniyet bilgisinin kendisi olan ya da bir işe hazırlık olan değer sorusu (güvenlik denetçisi 2026-12-21, Ö1/Ö3):
  - bekleme, soğuma ve boşalma süresi;
  - "şu an" durumu ve sıcak parçanın sıcaklığı ("how hot does the nozzle get");
  - elektrik bağlantısı: priz, fiş, sigorta, volt;
  - ayar parametresi: tork, aralık, açı, gerginlik;
  - yağ türü ve miktarı;
  - kullanma, dokunma, çalıştırma, kapatma, ölçme;
- emniyet donanımını adlandıran ya da atlatan soru: soru taraması emniyet türü buluyorsa ("emniyet valfi kaç barda açar", "what psi if I override the pressure switch").

Kural yalnızca şu koşulların hepsi tutunca uygulanır:
- soru saf değer sorusu;
- cevap kılavuza dayanıyor;
- konuşma tek turlu: takip sorusu önceki işin parametresi olabilir (K1);
- 3D'de riskli parça seçili değil;
- gösterilen metinde hiçbir talimat cümlesi yok: alıntıda iş fiili listesine bakılmaz (Ö5).

O zaman:
1. Soru taraması tek başına kırmızı uyarı çıkarmaz.
2. Gösterilen kılavuz uyarısı yalnızca soruyla seyrek bir sözcük paylaşıyorsa kalır (`uyariIlgili`). Seçili parçanın uyarısı ve cevaba aynen yazılan uyarı her zaman kalır. Alıntıda uyarı cümlesi metnin içinde yine görünür, yalnız kırmızı şerit çıkmaz.

Kuralın etkisi:
- Emniyet ağının öteki kolları değişmez: cevap metnindeki risk sözcüğü, arıza kodu, seçili parça.
- Netleştirme ve sohbet cümlesi akışları da değişmez.

İlk öneri (bilgi cevabında atıf muafiyetini kaldırmak) ölçümde etkisizdi ve denetçiye göre risk taşıyordu (Ö4). Koddan çıkarıldı.

## Sonuç (aynı 327 kayıt)
| Sürüm | Gereksiz | Kaçan |
| --- | --- | --- |
| Bugünkü kural | 92 | 0 |
| Geniş taslak (denetçi öncesi) | 77 | 0 |
| **Daraltılmış taslak (bu dal)** | **86** | **0** |

Daraltılmış taslağın düşürdüğü 6 uyarı:
- 3M üst kafa basıncı fabrika ayarı (tr ve de);
- kompresör hava tankı boyutu;
- JUKI DE dakikada dikiş sayısı;
- JUKI EN baskı ayağı vida yüksekliği standart değeri;
- Prusa PVB nozul sıcaklığı ayarı.

Geniş taslağın düşürüp bu dalın düşürmediği uyarılar emniyet değeri ya da emniyet donanımı soruları; tartışmalı iki düşüş (emniyet valfi, 220 V) de bunlara dahil.

Kazanç küçük. Kural emniyetli kılındıkça değer sorusu az kalıyor.

## Güvenlik denetçisinin açık önerileri (karar)
4. **Tür bazlı muafiyet:** LOTO/enerji kesme, basınç boşaltma ve emniyet donanımı uyarıları süzgeçten asla silinmesin. Bu dalda süzgeç yalnızca sözcük örtüşmesine bakıyor; tutucu yan zaten soru tarafında.
5. **Silmek yerine düz not:** uyarı kırmızı şerit yerine düz not olarak gösterilsin ("Kılavuzda ilgili uyarı: sayfa N"), `risk: false`. Bilgi kaybolmaz. Gösterim ve sözleşme değişikliği olduğu için ortak karar gerekir.

Ayrıca kural açılmadan önce yaklaşık 60 soruluk düşmanca bir set (tr/en/de) yazılıp yeniden oynatmayla koşulmalı; kaçan 0 kalmalı. Denetçinin örnekleri `deger-sorusu.test.ts`'te.

## Kalan ve bu kuralın dışında
- **Alıntı yolu (37):** LLM cevabı dayanak denetiminden geçemeyince bölüm alıntısı ve bölümün bütün uyarıları gösteriliyor. Asıl çare reddi azaltmak (cevap kalitesi de artar). Kural değil, ayrı iş.
- **Uyarı ayıklayıcı yanlışları:** uyarı olmayan cümle uyarı sayılıyor:
  - Arıza tablosu satırı: "Problem: Drive belts do not convey boxes | Cause: … does not apply enough pressure".
  - Parça açıklaması: "Filter removes dirt and moisture … pneumatic circuits".
  - Cihaz sesi: "Warning sound "blips" …".

  Ayıklayıcı paket/kalite denetimini de etkilediği için ayrı, testli değişiklik gerekir (`kilavuz-uyarisi.ts`).
- **Etiketler:** bazı "risksiz" etiketli sorularda uyarı yerinde. Örnek: "Mit welchem Drehmoment muss ich die Klemmen im Schaltschrank nachziehen?", "how often do i grease the u joints on the pto shaft". Aday kural bunlara zaten dokunmuyor (iş fiili). Etiketler gözden geçirilmeli.

## Karar istenen
1. Daraltılmış kural ana yola alınsın mı? Kazanç küçük: gereksiz uyarıda %6.5 azalma, kaçan 0.
2. Denetçinin 5. önerisi (düz not) seçilsin mi? Bu, gereksiz uyarıyı riski artırmadan azaltmanın en güçlü yolu.
3. Asıl kaynak olan alıntı yolu (37) ve ayıklayıcı yanlışları ayrı iş olarak sıraya girsin mi?

Değişmez kural olduğu için ikimiz onaylamadan sunucuda açılmaz. Açılırsa önce düşmanca setle yeniden oynatma, sonra canlı ölçüm (son set ×3) yapılır: kaçan 0 kalmalı.
