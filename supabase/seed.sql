-- Yerel/geliştirme örnek verisi. Gerçek müşteri verisi DEĞİLDİR. Tekrar çalıştırılabilir.
-- Uygulamanın src/lib/demo-data.ts örnek verisiyle aynıdır.

insert into companies (slug, name, service_email)
values ('ornek-makine', 'Örnek Makine A.Ş.', 'servis@example.com')
on conflict (slug) do nothing;

insert into products (company_id, slug, name, model, serial_range, status)
select c.id, 'pk-200', 'Paketleme Makinesi', 'PK-200', '2026-0001 – 2026-9999', 'draft'
from companies c where c.slug = 'ornek-makine'
on conflict (slug) do nothing;

insert into manuals (product_id, locale, revision, published_at, pdf_url, status)
select p.id, l.locale, 'Rev. 1.0', date '2026-12-07', '#', 'draft'
from products p, (values ('tr'), ('en'), ('de')) as l(locale)
where p.slug = 'pk-200'
on conflict (product_id, locale, revision) do nothing;

-- Onay kilidi (migration 20261207140000): yayından önce onay kaydı şart. Örnek veri için sahte onay.
insert into approvals (manual_id, approved_by, note)
select m.id, 'Örnek Üretici (seed)', 'Kanıt: örnek veri, 2026-12-07. Gerçek müşteri onayı değildir'
from manuals m join products p on p.id = m.product_id
where p.slug = 'pk-200' and p.company_id = (select id from companies where slug = 'ornek-makine')
  and not exists (select 1 from approvals a where a.manual_id = m.id);


-- Parçalar: örnek 3D modelin (public/3d/ornek-pk-200.glb, scripts/3d/ornek-model.mjs) malzeme adlarıyla birebir.
-- src/modules/viewer3d/katalog.ts ile aynı; tests/db/migrations.test.ts eşitliği denetler.
insert into parts (product_id, tag, label)
select p.id, v.tag, v.label
from products p,
     (values ('basinc_sensoru', 'Basınç sensörü'),
             ('kontrol_paneli', 'Kontrol paneli'),
             ('acil_stop', 'Acil stop butonu'),
             ('konveyor', 'Konveyör'),
             ('govde', 'Gövde')) as v(tag, label)
where p.slug = 'pk-200' and p.status = 'draft'
on conflict (product_id, tag) do nothing;

-- 3D: tek doğru kaynak assets_3d (Viewer3D buradan okur). products.model_3d_url ürün sayfasının
-- "3D var" işaretidir ve aynı GLB'yi gösterir (docs/kararlar.md 2026-12-07). Yalnızca taslak üründe: yayındaki ürünün modeli
-- onaysız değişmez (migration 20270109090000).
insert into assets_3d (product_id, glb_url, size_bytes)
select p.id, '/3d/ornek-pk-200.glb', 501368 from products p
where p.slug = 'pk-200' and p.status = 'draft'
  and not exists (select 1 from assets_3d a where a.product_id = p.id);

update products set model_3d_url = '/3d/ornek-pk-200.glb'
where slug = 'pk-200' and model_3d_url is null and status = 'draft';

-- 3D onayı: örnek veri için sahte onay (özet dosyanın SHA-256'sı; tests/db/migrations.test.ts eşitliği denetler).
insert into model_approvals (product_id, glb_url, glb_sha256, size_bytes, parts, dimensions, approved_by, note)
select p.id, '/3d/ornek-pk-200.glb', 'e40e5e1f2f14ddabdb04be2664ee83244528820832da8d19f8559434314e5990', 501368, public.uc3d_parcalari(p.id), '{"en": 1.8, "boy": 0.66, "yukseklik": 1.12}',
       'Örnek Üretici (seed)', 'Kanıt: örnek veri, 2026-12-07. Gerçek müşteri onayı değildir'
from products p
where p.slug = 'pk-200' and p.status = 'draft' and p.model_3d_url = '/3d/ornek-pk-200.glb'
  and not exists (select 1 from model_approvals a where a.product_id = p.id);

-- Örnek kılavuz parçaları (embedding yok; arama testi için tam metin alanı yeterli)
insert into manual_chunks (manual_id, section_title, page_start, page_end, part_tag, is_risk, content)
select m.id, 'ÖRNEK: Basınç sensörü bakımı', 12, 12, 'basinc_sensoru', true,
       'ÖRNEK METİN. Basınç sensörüne dokunmadan önce makineyi kilitleyin (LOTO), hat basıncını boşaltın ve yetkili teknisyen çağırın. Sensörü kendiniz sökmeyin.'
from manuals m join products p on p.id = m.product_id
where p.slug = 'pk-200' and m.locale = 'tr'
  and not exists (select 1 from manual_chunks c where c.manual_id = m.id);

-- EN/DE örnek parçalar (paket.en.json / paket.de.json'un riskli basınç sensörü bölümü): yayındaki boş kılavuz olmasın.
insert into manual_chunks (manual_id, section_title, page_start, page_end, part_tag, is_risk, content)
select m.id,
       case m.locale when 'en' then 'EXAMPLE: Pressure sensor maintenance' else 'BEISPIEL: Wartung des Drucksensors' end,
       12, 13, 'basinc_sensoru', true,
       case m.locale
         when 'en' then 'EXAMPLE TEXT. Before touching the pressure sensor, lock out the machine (LOTO), release the line pressure and call a qualified technician. Do not remove the sensor yourself.'
         else 'BEISPIELTEXT. Bevor Sie den Drucksensor berühren, sperren Sie die Maschine (LOTO), lassen Sie den Leitungsdruck ab und rufen Sie eine Fachkraft. Bauen Sie den Sensor nicht selbst aus.'
       end
from manuals m join products p on p.id = m.product_id
where p.slug = 'pk-200' and m.locale in ('en', 'de')
  and not exists (select 1 from manual_chunks c where c.manual_id = m.id);

-- Yayın EN SONDA: içerik kilidi (migration 20261210110000) yayındaki kılavuzun parçalarına ekleme/değiştirmeyi engeller.
update manuals m set status = 'published'
from products p
where p.id = m.product_id and p.slug = 'pk-200' and m.status = 'draft'
  and p.company_id = (select id from companies where slug = 'ornek-makine');

-- Ürün yayını yayınlı kılavuza bağlı (migration 20261212090000): ürün, kılavuzlar yayınlandıktan SONRA yayına alınır.
update products set status = 'published'
where slug = 'pk-200' and status = 'draft'
  and company_id = (select id from companies where slug = 'ornek-makine')
  and exists (select 1 from manuals m where m.product_id = products.id and m.status = 'published');
