# Mermer ve doğal taş showroom'u: tasarım

**Onay:** kullanıcı (A), 2026-12-30.

## Amaç
İhracatçı, plakanın üstündeki QR'ı ya da WhatsApp bağlantısını verir; yurt dışındaki alıcı uygulama indirmeden plakayı görür, mekânda önizler, metrajını hesaplar, teklif özetini alır. İlk sürüm kurgusal firmayla çalışan demo ve tanıtım sayfasıdır.

## Kapsam dışı
Gerçek müşteri stoku (veritabanı, fotoğraf yükleme, panel), ziyaret ölçümü, ödeme, bağlayıcı proforma fatura.

## Yaklaşımlar
1. **Seçilen: aynı depoda yalıtılmış modül** (`src/modules/tas`, `src/app/(tas)`). Çekirdekten içe aktarma yok, test denetler; tek kurulum ve tek yayın.
2. `products` tablosuna eklemek: kılavuz onayı ve asistan kuralları plakaya uymaz, makine çekirdeğine karışır.
3. Ayrı depo: şimdiden ikinci kurulum ve yayın yükü.

## Adresler
(Tanıtım sayfası `/dogal-tas` kaldırıldı; tanıtım Mechadux sitesinde.) `/tas/<firma>` (stok) · `/tas/<firma>/<plaka>` (QR'ın açtığı sayfa) · `/tas/<firma>/teklif?…` (yazdırılabilir özet). Dil: `?dil=tr|en|ar`, yoksa telefonun dili.

## Hesap
- Net alan, alıcının girdiği m² ya da en × boy × adet satırlarının toplamıdır.
- Alan yolu: `net × (1 + fire)` / plaka alanı, yukarı yuvarlanır.
- Kesim yolu: plakaya sığan parça için bir plakadan kaç adet çıktığı (iki yön) hesaplanır. İki yolun büyüğü alınır; yalnız alana bakmak, plakadan tek çıkan büyük parçada eksik plaka söylerdi.
- 2'li kelebekte ikinin, 4'lüde dördün katına yuvarlanır. Tutar satın alınan bütün plakaların alanı üzerinden hesaplanır.
- Stok yetersizliği ve plakaya sığmayan parça ayrıca söylenir.

## Mekân önizleme
Blender ile üç mekân hazırlanır; her mekânın taş yüzeyleri boş bırakılır, ışık ve yansıma ayrı görsellerdir. Tarayıcı plakayı gerçek ölçüsüyle yüzeye yerleştirir (2B canvas, WebGL gerekmez).

## Teklif özeti
Bağlantı yalnızca plaka, dizilim, fire ve ölçü taşır; fiyat stok kaydından okunur. Kişisel bilgi istenmez, belgede elle doldurulan boş satır vardır. "Tahminidir, proforma fatura değildir" yazar.
