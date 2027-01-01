# 3D araç zinciri (sahip: B)

Müşteri CAD'i → GLB → **denetle** → **hazırla** (5 MB altı) → R2/`public` → panelde taslak → üretici onayı → panelde taslak → üretici onayı → `assets_3d` + `parts`. Yayındaki ürünün modeli ve parça adları SQL ile de onaysız değişmez (`20270109090000_core_3d_onay`). Yayındaki ürünün modeli ve parça adları SQL ile de onaysız değişmez (`20270109090000_core_3d_onay`).

## Modeli hazırlarken (CAD/Blender tarafı)
- Her tıklanabilir parça **ayrı malzeme**; malzeme adı = `parts.tag` (küçük harf, rakam, alt çizgi: `basinc_sensoru`). Viewer3D dokunulan noktadaki malzeme adından parçayı bulur (`docs/sozlesmeler.md` bölüm 2).
- Aynı görünen iki parça da ayrı malzeme olmalı (aynı ad iki malzemede = hata).
- Malzemesiz yüzey bırakmayın (dokununca hiçbir şey seçilmez).
- **Birim metre** (1 birim = 1 m): AR modeli gerçek boyutta gösterir. Milimetre ile dışa aktarıldıysa `--olcek 0.001`.
- Kenar/eskiz çizgilerini kapatın (çizgi geometrisi dokunarak seçilemez); saydam kapak arkasındaki parçanın seçimini engeller.
- Dokular en çok 2048 piksel (CAD modelinde genelde doku gerekmez).
- GLB (tek dosya) olarak, Draco sıkıştırmasız dışa aktarın. Kaynak CAD/STEP commit edilmez (`musteriler/*/*/kaynak/`).

## CAD (STEP) montajından
STEP'ten çevrilen GLB'de malzemeler renge göre adlanır (`mat_0`…); parça adı montaj ağacındadır. Akış:
1. STEP → GLB: OCCT glTF yazıcısı (örn. `@bitbybit-dev/occt` `convertStepToGltfAdvanced`, **64-bit** derleme, Node 24; `useDraco: false`, `nodeNameFormat: "instanceOrProduct"`, `upAxis: "zUpToYUp"`). 32-bit WASM büyük montajda (yüzlerce MB STEP) belleği aşar; `occt-import-js` bu durumda hata vermeden boş ağ döndürür. Dönüştürücü depoda değil (bağımlılık kararı açık).
2. `npm run 3d -- agac <model.glb>`: montaj ağacındaki adlar ve parça sayıları.
3. Kural dosyası yazın (`etiketler.json`, müşteri klasöründe, commit edilmez):
   ```json
   { "kurallar": [ { "desen": "toolhead|extruder", "etiket": "baski_kafasi" },
                   { "desen": "^(washer|m3 nut)", "etiket": null },
                   { "desen": "transparent panel", "etiket": "kapak", "yuzey": "cam" } ],
     "varsayilan": "govde" }
   ```
   Her parça kendi adından köke doğru ilk eşleşen kuralın etiketini alır; `null` parçayı modelden çıkarır (pul, iç cıvata). Kurala uymayan parça `varsayilan`'a gider (yoksa hata). Etiket başına tek malzeme kurulur; parçanın bütün CAD renkleri küçük bir palet dokusunda korunur.
   **`yuzey`** (isteğe bağlı): `metal`, `boya`, `plastik`, `kaucuk`, `cam`. STEP yalnızca renk taşır; yazılmazsa renkten tahmin edilir (açık gri = metal, canlı renk ve beyaz = boya, koyu = plastik). Saydam kapak ve pencere için `cam` **yazılmalı**, yoksa makinenin içi görünmez. Cam ayrı etikette olmalı (aynı etikette opak yüzey varsa opak kalır, araç söyler).
4. `npm run 3d -- hazirla <model.glb> <cikti.glb> --kurallar etiketler.json --olcek 0.001 --etiketler <parts.tag listesi>`.
5. `npm run 3d -- golge <cikti.glb> <cikti.glb>`: parçaların gölgesini işler (bir kez; Blender kurulu olmalı).

## Komutlar
```
npm run 3d -- agac <model.glb> [--derinlik 3]
npm run 3d -- denetle <model.glb> [--etiketler basinc_sensoru,acil_stop,...]
npm run 3d -- golge <model.glb> <cikti.glb> [--etiketler ...] [--tur doku|kose] [--blender <yol>]
npm run 3d -- hazirla <model.glb> <cikti.glb> [--etiketler ...] [--sadelestir 0.5] [--hata 0.001] [--olcek 0.001] [--kurallar etiketler.json]
```
- `--etiketler`: ürünün `parts.tag` listesi. Modelde olmayan etiket işlemi **durdurur**; modelde olup listede olmayan malzeme uyarıdır.
- `hazirla`: dedup (malzemeler hariç) → prune → flatten → join (aynı malzemeli yüzey grupları tek çizim; malzemeler birleşmez) → weld → [sadeleştirme] → reorder → quantize (`KHR_mesh_quantization`). Parça listesi değişirse durur. Sonunda `assets_3d.size_bytes` değerini yazar.
- `golge`: `hazirla`dan **sonra**, yüklemeden önce. Parçaların birbirine düşürdüğü gölgeyi Blender'da stüdyo ışığıyla hesaplayıp modele yazar (yaklaşık bir dakika; ekran kartı yoksa daha uzun). 40 bin üçgene kadar ayrı resim (`doku`), üstünde köşe başına tek değer (`kose`). Ölçü ya da parça listesi değişirse dosya yazılmaz. `studyo.hdr` değişirse modeller yeniden işlenmeli.
- Denetim **hata** (durdurur): adsız/kurala uymayan/tekrar eden malzeme, malzemesiz yüzey, eksik etiket, birim yanlış (en uzun kenar 50 m üstü ya da 1 cm altı). **Uyarı**: 20 m üstü / 5 cm altı, 200 bin üçgen üstü, 150 üstü yüzey grubu, 2048 px üstü doku, saydam ya da kendi ışığı olan malzeme, çizgi/nokta geometrisi, sahneye bağlı olmayan mesh, KTX2 doku, GPU örnekleme, `--etiketler` verilmemesi.
- Çıktı denetimi (hata): 5 MB üstü, 500 bin üçgen üstü, dış çözücü isteyen uzantı (Draco, meshopt, KTX2). meshopt sıkıştırmalı girdi okunur, çıktıda kaldırılır.
- `--olcek`: modeli katsayıyla ölçekler (mm → m için `0.001`); denetimden önce uygulanır.
- `--sadelestir 0.5`: üçgenlerin yaklaşık yarısını tutar (`--hata` göreli hata sınırı). CAD'den gelen yoğun ağlarda `--sadelestir 0.1 --hata 0.003` ile başlayın (hedefe değil hata sınırına kadar iner; `0.006` üstünde yazı ve ince ayrıntı bozulur); sonra telefonda bakın. Keskin kenarlar da sadeleşir, renk sınırları korunur. Sadeleştirme makinenin ölçüsünü %0,5'ten çok değiştirirse işlem durur (ekrandaki ölçü yanlış olurdu). Boyut hâlâ büyükse görünmeyen iç parçaları (rulman, konnektör, motor içi) `null` kuralıyla çıkarın.

Neden meshopt/Draco değil: model-viewer bunlar için harici çözücü betiği (CDN) yükletir. `KHR_mesh_quantization` three.js'te yerleşik; ek istek, KVKK veya çevrimdışı riski yok.

`ornek-model.mjs`: örnek (sahte) PK-200 modelini üretir (`public/3d/ornek-pk-200.glb`). Boyut değişirse `katalog.ts`, `supabase/seed.sql` ve testteki sayılar da değişir. Gölge için ardından `npm run 3d -- golge public/3d/ornek-pk-200.glb public/3d/ornek-pk-200.glb`. Sonra `ornek-poster.mjs <adres>`: modelin açılış karesi (`ornek-pk-200.webp`), model yüklenirken gösterilir.

`studyo-isik.mjs`: bütün modellerin yansıttığı stüdyo ışığı (`public/3d/studyo.hdr`).

**Yön:** görüntüleyicinin "Ön" düğmesi ve En × Boy × Yükseklik ölçüleri glTF kuralına göredir: +Y yukarı, makinenin önü +Z, eni X. CAD dosyası başka yöne bakıyorsa dışa aktarırken döndürün. **Malzeme:** metal gerçekçi görünsün diye metallik ve pürüz değerleri modelde olmalı; düz gri malzeme stüdyo ışığında da düz görünür. CAD'den gelen modelde bunu `--kurallar` ekler.
