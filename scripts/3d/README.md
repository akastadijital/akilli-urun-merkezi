# 3D araç zinciri (sahip: B)

Müşteri CAD'i → GLB → **denetle** → **hazırla** (5 MB altı) → R2/`public` → `assets_3d` + `parts`.

## Modeli hazırlarken (CAD/Blender tarafı)
- Her tıklanabilir parça **ayrı malzeme**; malzeme adı = `parts.tag` (küçük harf, rakam, alt çizgi: `basinc_sensoru`). Viewer3D dokunulan noktadaki malzeme adından parçayı bulur (`docs/sozlesmeler.md` bölüm 2).
- Aynı görünen iki parça da ayrı malzeme olmalı (aynı ad iki malzemede = hata).
- Malzemesiz yüzey bırakmayın (dokununca hiçbir şey seçilmez).
- GLB (tek dosya) olarak, Draco sıkıştırmasız dışa aktarın. Kaynak CAD/STEP commit edilmez (`musteriler/*/*/kaynak/`).

## Komutlar
```
npm run 3d -- denetle <model.glb> [--etiketler basinc_sensoru,acil_stop,...]
npm run 3d -- hazirla <model.glb> <cikti.glb> [--etiketler ...] [--sadelestir 0.5] [--hata 0.001]
```
- `--etiketler`: ürünün `parts.tag` listesi. Modelde olmayan etiket işlemi **durdurur**; modelde olup listede olmayan malzeme uyarıdır.
- `hazirla`: dedup (malzemeler hariç) → prune → weld → [sadeleştirme] → reorder → quantize (`KHR_mesh_quantization`). Parça listesi değişirse durur; çıktı 5 MB'ı aşarsa hata verir. Sonunda `assets_3d.size_bytes` değerini yazar.
- `--sadelestir 0.5`: üçgenlerin yaklaşık yarısını tutar (`--hata` göreli hata sınırı). CAD'den gelen yoğun ağlarda önce 0.5, gerekirse 0.25 deneyin; sonra telefonda bakın.

Neden meshopt/Draco değil: model-viewer bunlar için harici çözücü betiği (CDN) yükletir. `KHR_mesh_quantization` three.js'te yerleşik; ek istek, KVKK veya çevrimdışı riski yok.

`ornek-model.mjs`: örnek (sahte) PK-200 modelini üretir (`public/3d/ornek-pk-200.glb`).
