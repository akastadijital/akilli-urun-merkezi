-- Yerel/geliştirme örnek verisi. Gerçek müşteri verisi DEĞİLDİR. Tekrar çalıştırılabilir.
-- Uygulamanın src/lib/demo-data.ts örnek verisiyle aynıdır.

insert into companies (slug, name, service_email)
values ('ornek-makine', 'Örnek Makine A.Ş.', 'servis@example.com')
on conflict (slug) do nothing;

insert into products (company_id, slug, name, model, serial_range, status)
select c.id, 'pk-200', 'Paketleme Makinesi', 'PK-200', '2026-0001 – 2026-9999', 'published'
from companies c where c.slug = 'ornek-makine'
on conflict (slug) do nothing;

insert into manuals (product_id, locale, revision, published_at, pdf_url, status)
select p.id, l.locale, 'Rev. 1.0', date '2026-12-07', '#', 'draft'
from products p, (values ('tr'), ('en'), ('de')) as l(locale)
where p.slug = 'pk-200'
on conflict (product_id, locale, revision) do nothing;

-- Onay kilidi (migration 20261207140000): yayından önce onay kaydı şart. Örnek veri için sahte onay.
insert into approvals (manual_id, approved_by, note)
select m.id, 'Örnek Üretici (seed)', 'Örnek veri onayı; gerçek müşteri onayı değildir'
from manuals m join products p on p.id = m.product_id
where p.slug = 'pk-200' and not exists (select 1 from approvals a where a.manual_id = m.id);

update manuals m set status = 'published'
from products p
where p.id = m.product_id and p.slug = 'pk-200' and m.status = 'draft';

insert into parts (product_id, tag, label)
select p.id, 'basinc_sensoru', 'Basınç sensörü' from products p where p.slug = 'pk-200'
on conflict (product_id, tag) do nothing;

-- Örnek kılavuz parçaları (embedding yok; arama testi için tam metin alanı yeterli)
insert into manual_chunks (manual_id, section_title, page_start, page_end, part_tag, is_risk, content)
select m.id, 'ÖRNEK: Basınç sensörü bakımı', 12, 12, 'basinc_sensoru', true,
       'ÖRNEK METİN. Basınç sensörüne dokunmadan önce makineyi kilitleyin (LOTO) ve yetkili teknisyen çağırın.'
from manuals m join products p on p.id = m.product_id
where p.slug = 'pk-200' and m.locale = 'tr'
  and not exists (select 1 from manual_chunks c where c.manual_id = m.id);
