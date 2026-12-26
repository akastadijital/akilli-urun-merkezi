# Fotoğraftan parça tanıma: model, sınav, kurulum (A, 2026-12-26)

## Ne yapar
Kullanıcı parçanın fotoğrafını çeker. Etiketteki numara kesin okunuyorsa parça odur (eski kural). Okunamıyorsa ürünün kendi parçalarından en çok benzeyen üçü resmiyle çıkar; kullanıcı seçer ya da "Hiçbiri değil" der. Sistem görünüşten karar vermez.

## Nasıl çalışır
1. Panel: Firmalar → ürün → 3D model → **Fotoğraftan tanımayı hazırla**. Her parça 3D modelden 42 yönden çizilir (`ciz.ts`, ekran kartı gerekmez), model parmak izlerini çıkarır, `part_looks` tablosuna yazılır. Yeni GLB yüklenince yeniden hazırlanır.
2. Fotoğraf ortasından 5 büyüklükte kesilir ve 4 yöne çevrilir; parmak izleri parçalarınkiyle karşılaştırılır. Fotoğraf saklanmaz.
3. Model dosyası, tablo ya da bütün parçaların hazırlığı yoksa fotoğraf eskisi gibi okunur.

## Model
DINOv2 ViT-B/14 (Apache-2.0) üzerine Colab'da (A100) eğitildi. Eğitim verisi: T-LESS (CC BY 4.0), HomebrewedDB (CC0), LINEMOD (CC BY 4.0); müşteri verisi yok. ONNX, 8 bit ağırlık, ~100 MB; depoya girmez (`model/`, .gitignore).

## Sınav (yalnızca gerçek fotoğraf; T-LESS, birbirine çok benzeyen 30 parça)
Referans, üründeki gibi yalnız 3D modelden çizildi. "Hiç görülmeyen": eğitimde bulunmayan 10 parça. Eşikler ayrı sahnelerde ayarlandı.

| Ölçüm | Eğitimde görülen | Hiç görülmeyen |
| --- | --- | --- |
| Ürün kodu, telefon kadrajı, 167 fotoğraf: ilk sırada / ilk üçte | %97,5 / %100 | %65,5 / %93,1 |
| Parça karenin üçte biri kadar, 900 fotoğraf: ilk üçte | %98,4 | %92,4 |
| "Kesin bu" denirse, parça listede yokken yanlış kesin | %7,1 | %7,4 |
| Aynı ayarda "kesin" diyebildiği fotoğraf | %54,8 | %21,9 |

**"Listede yok" kararı görünüşten verilemiyor.** Fotoğrafı adayla nokta nokta karşılaştıran ikinci denetim de denendi: az iyileştirdi, yetmedi; ürüne alınmadı. Bu yüzden karar kullanıcıda ve etiketteki numarada.

**Kurulu uygulamada (TEST, yapay zekâ dahil, listede yalnız hiç görülmeyen 10 parça, 20 fotoğraf):** v0.1.104'te 2 fotoğrafta öneri çıktı, çünkü yapay zekâ parçayı "ilgisiz" sayıyordu. v0.1.105'te 18 fotoğrafta çıktı; 18'inde de doğru parça ilk üçte, 17'sinde ilk sırada. Fotoğraf başına 5–9 sn.

## Bilinmeyenler
- Atölyede telefonla çekilmiş gerçek müşteri parçasıyla denenmedi. 3D modeli olan bir makinenin 10–20 parça fotoğrafı gerekir.
- Çok kirli, boyalı ya da hasarlı parça ölçülmedi.

## Modelin yayınlanması
`npm run parca-model` dosyayı GitHub sürüm ekinden (`parca-modeli-1`) indirir ve SHA-256 özetini denetler; masaüstü ve Docker derlemesi aynı komutu çalıştırır. Ek yayınlanana kadar komut uyarıp geçer, özellik kapalıdır. Depo herkese açık olduğundan ek de herkese açık olur. Sürüm notunda üç veri kümesi ve DINOv2 kaynak gösterilmelidir.
