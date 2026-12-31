# "Güvenlik ve onay" denetimi (6243328): 15 bulgunun sonucu

Her bulgu önce kodda doğrulandı; geçersiz çıkan yok. "Düzeldi" = düzeltmesi yazıldı ve testi eski kodda düşüp yenisinde geçti. PR'lar birleşti (v0.1.124), iki migration 2026-12-31'de TEST'e uygulandı.

| No | Sonuç | Ne değişti | Test |
| --- | --- | --- | --- |
| 1 | Düzeldi (#361) | Üreticinin reddettiği metin hiçbir yoldan yayınlanamaz; panel formu kapanır, nedenini ve notu yazar | `tests/db/onay-veritabani.test.ts` "panelden ve CLI'den yayınlanamaz…", "aynı PDF yeniden yüklenince…", "yedekten dönen onay reddi aşamaz…"; `OnayAdimi.test.tsx` |
| 2 | Düzeldi (#361) | Kanıtsız onayı veritabanı reddeder; "Onay bağlantısıyla" yalnızca onaylanmış `approval_requests` kaydından gelir | aynı dosya: "kanıtsız onay yazılamaz", "bağlantıyla onay, onaylanan isteğe bağlanır…" |
| 3 | Düzeldi (#361) | Yedekten dönen onayın asıl tarihi korunur; geri yükleme günü ayrı sütunda | aynı dosya: "asıl tarihi korur…"; `src/modules/yedek/ice-aktar.test.ts` |
| 4 | Düzeldi (#362) | İstek PDF'i yedeğe girer, yalnızca özel kovaya döner; giremeyen dosya adı ve gerçek nedeniyle yazar | `src/modules/yedek/disa-aktar.test.ts`; `tests/db/yedek-uctan-uca.test.ts` |
| 5 | Düzeldi (#362) | 55 MB üstü yedek parçalara bölünür; eksik dosyalar tek tek listelenir | `yedek-uctan-uca` "sınırdan büyük yedek…", "dosyasız yedek…"; tarayıcıda 104 MB ile denendi |
| 6 | Düzeldi (#362) | Her tablonun yedek kararı yazılı; yalnız 3D ürün onayıyla döner; kararsız yeni tabloda test düşer | `src/modules/yedek/kapsam.test.ts` |
| 7 | Düzeldi (#362) | PDF ekli istek 24 ay sonra dosyasıyla silinir (önce Storage API, sonra kayıt); gizlilik metni 7 dilde aynı | `src/modules/talep/saklama.test.ts`; `tests/db/saklama.test.ts` |
| 8 | Düzeldi (#363); **prova açık** | Süre garantisi siteden ve uyum denetiminden kalktı; yedek ve geri yükleme provası `docs/canliya-gecis.md` 5. bölümde | `src/app/(site)/vaat.test.ts` |
| 9 | **Açık: sizden bilgi** | Satış e-postası, WhatsApp, işletici adı, adresi ve e-postası boş; uydurulmadı | `npm run canli -- duman --canli` boşken KALDI der |
| 10 | Düzeldi (#363) | İletişim varsa tıklanır bağlantı; yoksa yapılabilecek adım yazar | `src/app/musteri/[jeton]/iletisim.test.tsx` |
| 11 | Düzeldi (#363) | Uygunluğun üreticinin sorumluluğunda olduğu yazar; WhatsApp'tan PDF atmaya göre fark ilk ekranda | `vaat.test.ts` |
| 12 | Düzeldi (#363) | 7 makineye rapor: doğrulayıcı, kalite aracı, eksik uyarı kararları ve sınav kayıtlarından. "İnsan incelemesi yapılmadı" yazar. Prusa'ya 9.8, 9.9 ve 11.5 eklendi | test yok (belge); sayılar araç çıktısından üretildi |
| 13 | Düzeldi (#363) | Caddy iki ülke başlığını siler; kodun güvendiği her başlık denetlenir | `src/lib/caddyfile.test.ts` |
| 14 | **Açık: hukukçu** | Onaylayanın adı silinemeyen değişiklik kaydında da durur; `docs/durum.md` "Engeller" | — |
| 15 | Düzeldi (#363) | Kayıtlı alan adları bellekte; uydurma adres yağmuru veritabanına en çok 10 saniyede bir gider. Sertifika alımını engelleyebileceği için istek sınırı konmadı | `src/lib/alan-adi.test.ts` "uydurma adres yağmuru…" |

## Denenmeyenler
- Gerçek Supabase deposunda geri yükleme ve dosya silme (yerelde gerçek migration'lı veritabanı ve sahte depo kullanıldı).
- Gerçek Caddy, sertifika ve alan adı.
- Geri yükleme provası: boş bir Supabase projesi gerekir.

## Bilinen sınırlar
- Üreticinin red kararı yedeğe girmez (gizli onay bağlantısıyla aynı kayıttadır). Boş ortama dönen reddedilmiş taslakta engel yoktur; Veri ekranı bunu yazar.
- Elle indirilen yedek zip'lerinin ömrünü sistem yönetemez; otomatik yedekler 60 günden eskiyse silinir.
