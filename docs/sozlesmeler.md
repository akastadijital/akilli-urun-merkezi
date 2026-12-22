# Kulvarlar arası sözleşmeler

İki ortağın kodu yalnızca burada tanımlı yüzeylerden birbirine dokunur. Bunları değiştirmek iki tarafın onayını ister (PR'da karşı ortak reviewer). Tipler `src/lib/contracts.ts`, çalışma zamanı doğrulaması `src/lib/validate.ts` (ikisi de ortak dosya). Mevcut `src/lib/types.ts` (Locale, Product…) olduğu gibi kullanılır. Bu dosyadaki her kural bir testle korunur (`npm test`).

## Kimlik: `productSlug`

Kulvarlar arası her yerde ürün `products.slug` ile anılır (kalıcı, QR'daki adres). `uuid` (`products.id`) yalnızca veritabanı içindedir; slug'ı uuid'ye sunucu çevirir.

## 1. Ürün sayfası yuvaları (A kullanır, B sağlar)

```ts
// src/modules/viewer3d/index.ts  (sahip: B). 3D yoksa null; sayfa yalnızca model3dUrl varken çizer.
export function Viewer3D(props: Viewer3DProps): JSX.Element | null;

// src/modules/olcum/index.ts  (sahip: B). İstemci tarafı.
export function track(e: Omit<TrackEvent, "sessionId">): void;       // oturum kimliğini kendi üretir
export function TrackOnMount(props: Omit<TrackEvent, "sessionId">);  // sayfa açılışı
export function TrackedLink(props: Omit<TrackEvent, "sessionId"> & ComponentProps<"a">); // tıklama
```

- Sayfa şu an `open` (TrackOnMount) ve `pdf_download` (TrackedLink) olaylarını gönderir. Diğer olaylar ilgili özellik yazılınca eklenir (`chat_question`, `chat_escalation` → A; `view_3d`, `view_ar`, `quote_click` → B).
- `track()` kişisel veri taşıyamaz. Olay adları `analytics_events.event` kısıtıyla birebir aynıdır: `open`, `pdf_download`, `chat_question`, `chat_escalation`, `view_3d`, `view_ar`, `quote_click`. Yeni olay = B migration ile kısıtı genişletir + `TRACK_EVENT_NAMES`'e ekler; test ikisinin eşit olduğunu kontrol eder.
- `Viewer3D`'in `onPartSelect` callback'i bir istemci bileşeninden verilir: A, sayfaya `Viewer3D` ile sohbet panelini saran bir istemci bileşeni koyar (parça seçimi ↔ sohbet durumu orada tutulur). Sunucu bileşeninden fonksiyon prop'u geçmez.
- İsteğe bağlı `selectedPart?: PartTag | null` (2026-12-08, B): verilirse 3D seçimi buna uyar; sarmalayıcı bileşen sohbetteki "parça seçimini kaldır"da `null` verir, 3D vurgusu ve "teklif iste" düğmesi de kalkar. Verilmezse eski davranış (3D kendi seçimini tutar).

## 2. Parça seçimi → sohbet (B'den A'ya)

B `onPartSelect(tag)` çağırır; `tag`, `parts.tag` değeridir. A bunu `ChatRequest.partContext` olarak gönderir ve yalnızca `manual_chunks.part_tag = tag` olan bölümleri öncelikli arar. Etiketler kılavuz hattında (A) `manual_chunks.part_tag` olarak üretilir, 3D parçayla (B) `parts.tag` üzerinden eşlenir. Yazım standardı: küçük harf, alt çizgi, ASCII (`basinc_sensoru`). Test: her `part_tag`'ın aynı ürünün `parts.tag`'ında karşılığı olmalı.

## 3. HTTP uç noktaları

| Uç nokta | Sahip | Sözleşme |
| --- | --- | --- |
| `POST /api/track` | B | Gövde `TrackEvent` (+ `sessionId`). Geçersiz → 400, gövde 2 KB üstü → 413, hız sınırı aşımı → 429 (`retry-after`; oturum başına 10 dk'da 60, IP başına 300), geçerli → 204 (veritabanı hatası kullanıcıya yansımaz, sunucu günlüğüne yazılır). Ülke yalnızca `cf-ipcountry`/`x-vercel-ip-country` başlığından. IP yalnızca bellek içi sayaç anahtarıdır; saklanmaz, günlüğe yazılmaz. Tabloya yalnızca bu uç nokta servis rolüyle yazar (anon yazamaz); veritabanı ayrıca oturum başına saatte 100 olay sınırı uygular. |
| `POST /api/chat` | A | Gövde `ChatRequest` → cevap `ChatAnswer`. Geçersiz → 400. Cevap yalnızca onaylı kılavuz parçalarından, kaynak sayfayla; bulamazsa `handoff: true`, riskte `risk: true` + uyarı metni (`answer`'ın başında; ayrıca `warning?: string` alanında aynı metin, 2026-12-10 eki, geriye uyumlu: sohbet arayüzü uyarıyı cevabın üstünde ayrı kırmızı şerit olarak gösterir ve `answer`'dan çıkarır; alanı tanımayan istemci uyarıyı yine metnin başında görür). Aşırı istekte 429, ürün yoksa 404. `ChatRequest.demo?: true` (isteğe bağlı, geriye uyumlu; yalnızca `/demo/...` sayfası gönderir): süresi dolmamış demo ürünün (`products.demo_until`) taslak kılavuzundan cevap; yayındaki ürüne etkisi yok, demo sohbeti `chat_logs`'a yazılmaz. |
| `GET /onay/<jeton>` (sayfa) + sunucu eylemi | A | Üretici onay bağlantısı. Yetki = 256 bitlik jeton (veritabanında yalnızca SHA-256 özeti); panel oturumu yok. Tek kullanımlık, süreli (14 gün, en çok 30), yeni bağlantı eskisini iptal eder. Onay `kilavuz_yayinla` ile `approvals`'a yazılır; bağlantı oluşturulduktan sonra taslak içeriği değiştiyse onay reddedilir (içerik özeti). Bilinmeyen jeton → 404, noindex, Referer göndermez. |
| `GET /admin/veri/indir[?dosya=0]` + sunucu eylemi `yedekYukle` (`/admin/veri`) | A | Tek tıkla yedek: bütün veriyi zip (`yedek.json` + `dosyalar/`) indirir; yükleme hedef ortama BİRLEŞTİRİR (var olana dokunmaz, yayındaki kılavuz ezilmez). Kılavuzlar `kilavuz_aktar`/`kilavuz_yayinla` ile girer (onay kilidi korunur; onay notuna "yedekten geri yüklendi" eklenir). Dışarıda: ölçüm/sohbet kayıtları, onay bağlantıları, demo ürünleri. Yetki = panel Basic Auth. |
| `GET /api/export?slug&locale&format=guvenlik[&revision]` | A | Güvenlik föyü (2023/1230): onaylı kılavuzun yalnızca riskli işaretli bölümleri, metni kesilmeden, + genel LOTO uyarısı + ürünün kalıcı adresi (`SITE_URL` ya da istek kökü + `/p/<slug>`). `inline` (tarayıcıda açılır, yazdırılır), `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'`, betik/dış kaynak yok. Yayında + onaylı değilse 404. |
| `GET /api/export?slug&locale&format=json` | A | Sayfa içi okuyucu: `OkuyucuKilavuz` (`src/lib/manual/okuyucu.ts`): `{ revizyon, bolumler: [{ baslik, sayfa, parcalar: [{ sayfa, risk, metin }] }], hataKodlari: [{ kod, anlam, sayfa }] }`. Yalnızca yayında + onaylı kılavuz; yoksa 404. |
| `/admin/uyum` (panel sayfası) | A | Ürün başına 2023/1230 dijital kılavuz uyum denetimi: 8 madde (kimlik, onay, indirme, dil, 10 yıl erişim, basılı kopya, güvenlik föyü, servis), her biri `tamam`/`uyari`/`eksik` + kanıt + dayanak. Saf fonksiyon `src/lib/uyum/denetim.ts`; satış demoları girmez. Hukuki görüş değildir. |

`ChatAnswer`: `answer`, `sources[]`, `risk`, `handoff`. Alan eklemek serbest (geriye uyumlu); silmek veya yeniden adlandırmak sözleşme değişikliğidir.

**Ek (2026-12-09, `sozlesme`; hepsi isteğe bağlı, geriye uyumlu):** `ChatRequest.history?: {role: "user"|"assistant", text}[]` (en çok 10 mesaj, her biri ≤500 karakter; yalnızca tarayıcıda tutulur, sunucu saklamaz, her turda e-posta/telefon maskelenir). `ChatAnswer.followUp?` (netleştirici soru) + `choices?: string[]` (dokunmatik seçenekler = kılavuzun kendi bölüm başlıkları; seçilen metin yeni `question` olarak `history` ile geri gönderilir). `ChatAnswer.serviceSummary?` (yalnızca `handoff`: seçili parça etiketi, kılavuzda geçen kod, en yakın bölüm başlığı; soru metni/kişisel veri yok). Risk, konuşmanın herhangi bir kullanıcı turunda sayılır.

**Ek (2026-12-10, `sozlesme`, alan değişmedi):** sohbet cümlesine (yalnız selam, teşekkür, veda, onay, "kimsin/yardım"; `src/lib/ai/sohbet.ts`) cevap `handoff: false`, `sources: []`, `followUp` yok: kılavuz iddiası olmayan sabit metin (`messages.sohbet`). İstemci kaynak satırı göstermez, servis olayı (`chat_escalation`) göndermez. Konuşmada önceden risk geçtiyse `risk: true` + `warning` yine gelir.

**Ek (2026-12-10, `sozlesme`, dayanaklı uyarı; alan değişmedi):** `warning` metni artık kılavuzun kendi uyarı cümlesini sayfasıyla taşır (`⚠ GÜVENLİK UYARISI: Kılavuzun uyarısı (sayfa 9): “…”`; kılavuz başka dildeyse risk türü sayfa dilinde de yazılır). Emniyet ağı uyarı gerektirip kılavuzda uyarı cümlesi bulunamazsa `warning` = "kılavuzda bu adım için ayrı bir uyarı bulunamadı" metni ve `chat_logs.missing_warning = true` (`v_chat_ozet`'e sona eklenen sütun; migration `20261216090000_core_eksik_uyari`). Düz kılavuz alıntısında `risk` artık parçanın `is_risk` bayrağından değil, gösterilen metindeki uyarı cümlesinden gelir. Sağlayıcı istemi JSON'a `warnings: string[]` (U1… numaraları) ekler; sunucu doğrular.

**Ek (2026-12-14, `sozlesme`; hepsi isteğe bağlı, geriye uyumlu):** `ChatAnswer.choiceSources?: (ChatSource | null)[]`: `choices` ile aynı sırada, her seçeneğin dayandığı kılavuz parçası (sayfa ipucu); `null` = kılavuz dışı seçenek ("Hiçbiri uymuyor, yetkili servis"). `ChatAnswer.checks?: { intro: string; items: ChatCheck[] }`, `ChatCheck = { text: string; sources: ChatSource[] }`: kılavuz bir arıza için birkaç olası neden sayıyorsa kontroller kılavuzdaki sırayla, her biri kendi sayfasıyla; istemci tek tek gösterir ("Düzeldi" / "Sorun sürüyor"), hepsi denenince servise yönlendirir. `answer` yine cevabın tam metnidir (alanı tanımayan istemci için). `ChatRequest.choiceChunkId?: string` (`^[A-Za-z0-9_-]{1,64}$`): kullanıcının dokunduğu seçeneğin `choiceSources` parçası; yalnızca ipucudur, sunucu parçayı o ürünün onaylı kılavuzunda bulamazsa yok sayar, bulursa aramada öne alır. LLM'in netleştirici sorusu `followUp` + `choices` ile gelir (`answer` "Doğru adımları verebilmem için bir şey sormam gerekiyor:" ile başlar, `sources: []`, `handoff: false`); konuşmada bir kez.

**Ek (2026-12-14, `sozlesme`, alan değişmedi; güvenlik incelemesi):** Netleştirici soru cevabı (`followUp` + `choices`) seçeneklerin kılavuz parçalarında uyarı cümlesi varsa `risk: true` + `warning` taşır (`answer` uyarıyla başlar; en çok 2 uyarı, enerji kesme önce); istemci şeridi sorunun üstünde gösterir. `checks.intro` kılavuzun önlem cümlelerini de taşır (kontrol numaralı maddedekiler dahil). LLM çağrısı düşerse ya da canlıda (`UYGULAMA_ORTAMI=canli`) sağlayıcı yoksa: kesin eşleşme (dokunulan seçeneğin parçası, sorudaki arıza kodunu taşıyan parça) dışında `handoff: true`, `sources: []`, `answer` = teknik sorun metni (riskte uyarı başta). İstemcinin `history`'si: başarısız asistan turu gitmez; son 10 tur + pencere dışında kalan son 3 riskli cevabın sorusu, toplam en çok 10 (`src/app/p/_components/gecmis.ts`).

**Ek (2026-12-14, `sozlesme`; isteğe bağlı, geriye uyumlu):** `ChatSource.pageEnd?: number`: kaynak parça birden çok sayfaya yayılıyorsa son sayfası (yalnızca `pageStart`'tan büyükse gelir; veri `manual_chunks.page_end`). Parçanın içinde sayfa sınırı işaretli olmadığından bilgi aralığın herhangi bir sayfasında olabilir; istemci aralığı gösterir ("Kaynak: sayfa 59–60"), alanı tanımayan istemci ilk sayfayı gösterir. Düz alıntının başı ve kılavuz uyarısının sayfası da aralıkla yazılır.

**Ek (2026-12-15, `sozlesme`, alan değişmedi; A'nın denetim isteği):** `serviceSummary` artık seçili parçayı taşımaz ve etiketleri sayfa dilindedir: tr `kod: … · ilgili bölüm: …`, en `code: … · related section: …`, de `Code: … · zugehöriger Abschnitt: …` (önce her dilde Türkçe etiket ve ham parça etiketi, örn. `basinc_sensoru`). İstemci, servis mesajına ve özet satırına kullanıcıya gösterdiği parça adını (`partLabel`) kendi dilindeki etiketle ekler (`parça` / `part` / `Teil`); parça adı sunucuya gitmez. Kılavuz dili yedeği ürün sayfasıyla aynı: istenen dil yoksa `defaultLocale`, o da yoksa ilk yayındaki dil (`store.ts`). `chat_logs.topic` (panel, Türkçe) değişmedi.

**Ek (2026-12-22, `sozlesme`; hepsi isteğe bağlı, geriye uyumlu):** `ChatAnswer.lang?` (cevabın dili, ISO 639-1; kullanıcının yazdığı dil, tr/en/de dışında da olabilir), `ChatAnswer.original?: { lang, text, choices? }` (cevap çevrildiyse kılavuz dilindeki doğrulanmış metin; istemci geçmişte asistan turu olarak bunu gönderir), `ChatAnswer.steps?: ChatStep[]` (`{ no?, text, sources[] }`: cevabın cümleleri, her biri kendi sayfasıyla; `checks` yoksa; `answer` yine tam metin), `ChatAnswer.handoffReason?` (`not_found` · `tried` · `safety` · `price` · `technical`; istemci kendi "Servise aktar" isteğinde `request` kullanır). `ChatRequest.lang?` yalnızca çevrilmiş seçeneğe dokunulunca: `question` = `original.choices[i]`, `lang` = cevabın dili.

**Ek (2026-12-22, `sozlesme`; geriye uyumlu):** yeni tip `SayfaDili` = `Locale` | `fr` | `it` | `es` | `ar` (`src/lib/types.ts`). `TrackEvent.locale`, `Viewer3DProps.locale`, `ManualVersion.locale` ve `/api/export` `locale` artık `SayfaDili`. `ChatRequest.locale` değişmedi (`Locale`: kaynak kılavuzun dili). `ChatRequest.pageLang?: SayfaDili`: sayfanın dili; yalnızca sorunun dili anlaşılamadığında ("E-12") cevabın dilini belirler. `ProductAssistant` ve `DemoAsistan` kalktı: `/p` ve `/demo` aynı `UrunEkrani` bileşenini çizer; `ChatPanel` yeni isteğe bağlı prop'ları: `sayfaDili`, `dilElle`, `kartEtiketi`, `kaynakKodu`.

**Yeni uçlar (2026-12-22, A):**
- `POST /api/servis-ozeti`: gövde `{ productSlug, sessionId, history, neden, denenen?, parca?, demo? }` → `{ metin, kaynak: "llm"|"sabit" }`. `metin` her zaman Türkçe düz metin. Saklanmaz, günlüğe yazılmaz. 400 / 404 / 413 / 429 / 503.
- `POST /api/foto`: gövde `{ sessionId, lang, gorsel: { tur, veri(base64) } }` (en çok 3 MB; dosya imzası denetlenir) → `FotoOkuma`. `yeterli: false` ise içerik gelmez, `sorun` nedeni taşır. Fotoğraf saklanmaz.

## 4. Veri (gerçek şema: `supabase/migrations/`)

| Tablo / görünüm | Sahip | Diğer taraf |
| --- | --- | --- |
| `companies`, `products`, `manuals`, `manual_chunks`, `error_codes`, `approvals`, `chat_logs` | A | B salt okur |
| `analytics_events`, `assets_3d`, `parts` | B | A yalnızca `track()` ile yazar |
| `v_chat_ozet` (tarih, ürün, locale, kaynaklı mı, risk, handoff, konu, `missing_warning`; metin yok) | A tanımlar | B rapor için okur (yalnızca servis rolüyle; anon göremez) |
| `llm_kullanim_gunluk(gun_sayisi)` (gün, model, cevap, çağrı, giriş/çıkış/önbellek jetonu; 2026-12-12) | A tanımlar | Panel/rapor maliyet için okur (yalnızca servis rolü). Kaynak: `chat_logs` jeton sütunları (`llm_model`, `llm_calls`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`; migration `20261218090000_core_llm_kullanim`). `v_chat_ozet` değişmedi |

- `0001_init.sql` ortak başlangıçtır. Sonrası: `<zaman>_core_*.sql` (A), `<zaman>_ext_*.sql` (B).
- Şema değişikliği isteği: GitHub issue (şablon "Sözleşme / şema isteği") veya `docs/durum.md` "İstekler".
- Çekirdek fonksiyonlar (`20261210090000_core_kilavuz_fonksiyonlari.sql`, yalnızca `service_role`): `kilavuz_aktar(paket jsonb, ek jsonb default '{}') returns jsonb` (`{urun_id, kilavuz_id, parca, hata_kodu}`; `ek`: isteğe bağlı `logo_url`, `image_url`, `pdf_url`, `service_whatsapp`, `service_email`; yalnızca verilen ve boş olmayan anahtar yazılır) ve `kilavuz_yayinla(urun text, dil text, revizyon text, onaylayan text, not_ text default null) returns jsonb` (`{kilavuz_id, eskiyen}`). Panel (B) çağırır; kuralların sahibi A: `src/lib/manual/paket.ts` (`aktarimSql`/`yayinSql`) değişirse fonksiyon da değişir (eşdeğerlik testi `tests/db/migrations.test.ts`).
- Kılavuz çevirisi (`20261223090000_core_ceviri.sql`): `manuals.source_locale`/`source_revision` doluysa kılavuz çeviridir (fr/it/es/ar her zaman). `kilavuz_aktar` paketinde `kilavuz.kaynakDil` + `kaynakRevizyon`; bölüm sırası, sayfa, risk, etiket, hata kodları kaynakla aynı değilse reddeder. Çeviri yalnızca kaynağı yayındayken yayınlanır; kaynak eskiyince çevirileri de eskir. `onay_istegi_oku` çeviride `kilavuz.kaynakDil`, `parcalar[].kaynak`, `hata_kodlari[].kaynak` döner. Süren iş `translation_items` tablosunda (yalnızca `service_role`). Masaüstü köprüsü: `window.masaustu.pdf(yol)` (yalnızca `/admin/.../ceviri/.../baski`).
- Müşteri alan adı (`src/lib/alan-adi.ts`, `src/proxy.ts`): `companies.custom_domain` ile eşleşen istekte `/` → `/c/<firma>`; `/admin`, `/demo` ve başka firma 404. Belge ve QR'a yazılan kök `firmaKoku(firma, SITE_URL)`. `GET /api/alan-adi` → `{ firma }`. Teslim paketi: `GET /admin/firmalar/<firma>/teslim` (zip).
- Bayi (`src/modules/bayi/`): `/c/<firma>?bayi=<kod>` ve `/p/<ürün>?bayi=<kod>`; teklif bağlantıları bayiye gider, servis bağlantısı üreticide kalır. `TrackEvent.dealer?` (geriye uyumlu): `track()` adresteki `?bayi=`yi kendisi ekler. `/api/track`, `view_ar` ve `quote_click` olaylarını `leads`e de yazar ve bildirir (`ilgiIsle`).
- Onay bağlantısı (`20261211090000_core_onay_istegi.sql`, yalnızca `service_role`): tablo `approval_requests` (RLS, politika yok) ve `onay_istegi_olustur(urun, dil, revizyon, jeton_ozeti, gun)`, `onay_istegi_oku(jeton_ozeti)`, `onay_istegi_karar(jeton_ozeti, karar 'onay'|'red', onaylayan, unvan, not_, onay_metni)`, `onay_istegi_durumu(urun, dil, revizyon)`, `kilavuz_icerik_ozeti(manual uuid)`. Panel (B) bağlantıyı oluşturur ve durumu okur; sayfa ve karar A'nın (`src/app/onay`, `src/modules/onay`). Testler `tests/db/onay-istegi.test.ts`.
- Veri erişim kuralları testle korunur (`tests/db/migrations.test.ts`): anon yalnızca yayınlanmış ürün/kılavuzu okur, `manual_chunks`/`chat_logs`/`approvals` okunamaz, anon olay yazabilir ama okuyamaz.

## 5. Demo sayfası (B) ↔ çekirdek (A)

`/demo/<firma>/<model>` B'nindir ama çekirdeğin bileşenlerini (sohbet paneli, kılavuz indirme) A'nın export ettiği haliyle kullanır; kopyalamaz. A bu bileşenlerin prop imzasını değiştirirse B'ye haber verir. Sohbet paneli: `src/app/p/_components/ChatPanel.tsx` (`ChatPanelProps`: productSlug, locale, partContext?, partLabel?, onClearPart?, serviceHref?, serviceEmail?, ornekSorular?).
