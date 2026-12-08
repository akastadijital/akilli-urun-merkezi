# Öneri: müşterinin dilinden anlayan, soru sorarak arıza bulan asistan

**Yazan:** B (pucrix), 2026-12-08 · **Durum:** öneri, A ile birlikte karar verilecek · **Önerilen sıra:** sıradaki adım

## Neden
Panel elle denemesinde (2026-12-08) asistan, hatayı ancak kılavuzdaki tam adıyla yazınca buldu ("Error 12" bulunmadı, "Error E-12" bulundu; gevşek kod yazımı PR #63 ile düzeldi). Asıl hedef müşterimiz makineden pek anlamayan operatör: "bant takıldı, dönmüyor, bir de öttü" diye yazar. Satıştaki asıl farkımız şu cümle olabilir: **"Makineden anlamayan operatör bile arızayı telefonla çözer."**

## Model eğitmek yok
İnce ayar (fine-tune) önerilmiyor: kaynak ve sayfa bağı kaybolur, uydurma riski artar, her kılavuz revizyonunda yeniden eğitim gerekir. Bugünkü yapı (her soruda onaylı kılavuz parçalarını okuyup sayfa numarasıyla cevap) korunur; değişmez kurallar aynen geçerli.

## Bugünkü durum (neden "tam ad" istiyor)
- LLM anahtarı bağlı değil; cevaplar sözcük aramasından gelen kılavuz alıntısı.
- Anahtar bağlansa da, sözcük araması bir şey bulamazsa soru LLM'e hiç gitmiyor (`answer.ts`: `hits.length > 0` koşulu).
- `ChatRequest` tek soru taşıyor; konuşma geçmişi yok.

## Önerilen adımlar
1. **LLM'i bağla ve sağlayıcıyı seç.** A'nın 20 soru aracıyla Claude ve Gemini karşılaştırması (`npm run ai-test`), karar `kararlar.md`. Gevşek/günlük dil soruları test paketine eklensin ("bant dönmüyor öttü", "ekranda E12 yazıyor", "error 12").
2. **Anlamdan arama.** Ya (a) LLM soruyu kılavuz terimlerine çevirip arama sorgusu üretir (ucuz, hemen), ya da (b) embedding araması (pgvector hazır; model kararı açık). Öneri: önce (a), sonra (b). Arama hâlâ yalnızca onaylı parçalarda.
3. **Soru sorarak arıza bulma (çok turlu).** Asistan teknisyen gibi netleştirici soru sorar: "Ekranda kod var mı?", "Hangi ışık yanıyor?", "3D'de o parçaya dokunun". Sorular ve adımlar **yalnızca kılavuzun arıza giderme bölümlerinden**. En fazla N tur (öneri 5), çözülmezse servise aktarma.

## Uyulacak kurallar
- Kılavuzda olmayan soru/adım yok; bilmiyorsa servise aktarır.
- Konuşmanın herhangi bir turunda risk (voltaj, basınç, emniyet sensörü, LOTO, sıcak yüzey, hareketli parça, kimyasal) → kırmızı uyarı + yetkili teknisyen, adım verilmez.
- Kişisel veri alınmaz. Konuşma geçmişi yalnızca tarayıcıda tutulur, sunucu saklamaz; `chat_logs`'a yine yalnızca konu yazılır. Geçmişte e-posta/telefon maskesi (A'nın `maskPersonal`'ı) her turda uygulanır.
- Servise aktarmada servise giden şey: kişisel veri içermeyen kısa arıza özeti (hangi kod/parça, hangi adımlar denendi) — servis aynı soruları baştan sormasın.

## Sözleşme etkisi (karar gerekli)
- `ChatRequest`'e isteğe bağlı `history?: { role: "user" | "assistant"; text: string }[]` (son N tur, uzunluk sınırı) ya da sunucuda oturum id'ye bağlı kısa ömürlü özet. Öneri: tarayıcıdan geçmiş (sunucu durumsuz kalır, kişisel veri saklanmaz).
- `ChatAnswer`'a isteğe bağlı `followUp?: string` (asistanın netleştirici sorusu) ya da seçenekli sorular için `choices?: string[]` (dokunmatik düğmeler, 375px'te kolay).
- `sozlesme` etiketi + `docs/sozlesmeler.md`.

## Maliyet
Her tur bir LLM çağrısı (girdi: sınırlı parça + kısa geçmiş, çıktı ≤700 token). 3–5 turluk konuşma tek sorunun birkaç katı; hız sınırları (oturum başı 10 dk'da 20) zaten tavan koyar. Kesin birim fiyat sağlayıcı kararıyla hesaplanır.

## Açık sorular (A + B)
1. Sağlayıcı: Claude mı Gemini mi (adım 1'in sonucu)?
2. Geçmiş tarayıcıda mı sunucuda mı?
3. Netleştirici sorular serbest metin mi, seçenekli düğmeler mi, ikisi mi?
4. Tur sınırı ve servise aktarma özeti biçimi.
5. Kim ne yapar: öneri A çekirdek (arama, `answer.ts`, sözleşme), B sohbet arayüzü (seçenek düğmeleri, 3D'ye "dokunun" yönlendirmesi, ölçüm olayları).
