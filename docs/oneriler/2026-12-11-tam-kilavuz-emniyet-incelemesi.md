# Tam kılavuz modu (#123): emniyet incelemesi

**Kimden:** A (yigittopuz) · **Kime:** B (pucrix) · **Tarih:** 2026-12-11
**Kapsam:** dal `b/tam-kilavuz-deneme` (b/test-kilavuz-uyarilari tabanlı), `src/lib/ai/` değişiklikleri. `guvenlik-denetleyici` ajanı + A'nın kodda doğrulaması. Satır numaraları PR dalındaki `answer.ts`'e göre. Kod değiştirilmedi.

**Sonuç:** kritik bulgu yok. Kaynak ve sayı yolu sağlam: düzeltme turunun çıktısı da `parseProviderAnswer` + `dayanaksizSayilar`'dan aynen geçiyor; kaynaksız/hayali kimlik aktarmaya düşüyor; düzeltme turuna maskesiz kullanıcı metni ya da enjeksiyonlu soru gitmiyor. Ana (parça) yolda istenmeyen davranış değişikliği yok, tek etki `kilavuz-uyarisi.ts`.

Ana yol yapılmadan önce kapatılması önerilen 3 önemli bulgu:

## Önemli

### 1. Uyarı ilgisi süzgeci LLM'in seçtiği kılavuz uyarısını da süzüyor; dil farkında yanlış süzer
`answer.ts` ~494-513: `gosterilen = tekil([...llmUyarilari.filter(ilgili), …])`. `uyariIlgili` kök (ilk 6 harf) örtüşmesine bakıyor. Uyarı kılavuz dilinde (EN), soru ve cevap sayfa dilinde (TR/DE) olunca örtüşme olmaz.
- **Senaryo:** Prusa EN kılavuz, TR soru. LLM "Do not touch the hot nozzle…" uyarısını seçer, Türkçe cevap "Nozülü çıkarın…" der. `uyariIlgili` false. `cevapRiskli` yakalamazsa uyarı hiç gösterilmez. Yakalarsa genel kırmızı uyarı çıkar, ama `eksikUyari`/`missing_warning` "kılavuzda bu adım için ayrı uyarı bulunamadı" der: kılavuzda uyarı var, kayıt yanlış.
- Öneri belgesindeki "emniyet ağları asla süzülmez" yalnızca `risk` bayrağı için doğru. Ağın **uyarı seçimi** de `ilgili(u)` ile süzülüyor.
- **Öneri (şüphede göster):** süzgeci yalnız kılavuz dili = cevap dili iken uygula; ya da LLM'in seçtiği uyarı, cevabın `sourceIds`'indeki parçanın kendi uyarısıysa süzme; süzülen seçimi `missing_warning` yerine ayrı say. Test: TR/DE soru + EN kılavuz.

### 2. Düzeltme turu sayıyı "aklamayı" kolaylaştırır
`answer.ts` ~404: "add the id of the passage that contains each number to sourceIds". Tam modda atıf havuzu bütün kılavuz; her sayı bir yerde geçer (başka parçanın tork değeri, sayfa no). LLM ilgisiz bir parçayı atıf göstererek yanlış değeri geçirebilir; `dayanaksizSayilar` sayının atıf yapılan **herhangi bir** parçada geçmesine bakıyor.
- **Öneri:** düzeltme turunda eklenen atıf ilk atıfla aynı bölümden olsun, ya da değer+birim çifti (`5 Nm`, `215 °C`) aynı parçada doğrulansın. Canlı sette düzeltme turunun kaç cevabı kurtardığı ve eklenen atıfların ilk atıfla aynı bölümde olup olmadığı rapora yazılsın.

### 3. `VERI_KAYBI` kalıbı geniş, ana yolu da etkiler
`kilavuz-uyarisi.ts` 73: `during (the )?(initializ\w*|updat\w*|writing|saving)`. "Keep hands away during initialization, the needle bar moves." gibi bir cümle, `INSAN_TEHLIKESI` sözcüğü yoksa uyarı olmaktan çıkar: hareketli parça uyarısı kaybolur.
- **Öneri:** `during …` dalını çıkar ya da yalnız "lost / not updated / program" ile birlikte kabul et; `hand|finger|touch|keep away|moves|moving|rotat` varsa istisna. Test: bu cümle uyarı kalmalı.

## Küçük

4. **"thermal shock" → "thermal stress"** (`kilavuz-uyarisi.ts` ~107): elektrik çarpması yanlış eşleşmesi doğru giderilmiş. Ama "Avoid thermal shock to the glass, it may shatter" artık yalnız mala zarar sayılabilir; sıcak cam kırılması kesilme/yanık riski. Öneri: `glass|ceramic|shatter|crack|hot` varsa istisna.
5. **Düzeltme turunda önceki ham cevap** (~404) işaretleyicisiz, talimat konumunda gidiyor. LLM çıktısına sızmış metin güvenilir talimat gibi görünebilir. Öneri: `PREVIOUS` bloğu gibi `<<<REJECTED … REJECTED>>>` içine al, "untrusted" yaz.
6. **Kılavuz boyu sınırı yok:** öneri belgesindeki "~80K jetonu aşarsa parça modu" kodda yok. Ana yol öncesi eklenmeli; yoksa büyük kılavuzda her soru sağlayıcı hatası → alıntı (ve bütçe tüketimi).

## İncelemenin önerisi (karar ortak, A + B)
Kaçan uyarının 0'a inmesi ve JUKI'deki bölünmüş prosedür kazancı değerli; emniyet açısından ana yola engel yok. Önerilen koşul: (1)-(3) ve (6) kapanır, kalan 6 sektör seti tam modda koşulur, TR/DE soru + EN kılavuz senaryosu ölçülür. Sonra karar `kararlar.md`'ye.
