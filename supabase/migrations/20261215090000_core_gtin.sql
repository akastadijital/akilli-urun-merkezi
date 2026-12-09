-- Sahip: A. GS1 GTIN: ürünün barkod numarası. GS1 Digital Link adresi /01/<GTIN14> kalıcı ürün sayfasına yönlendirir.
-- Boş = ürünün GTIN'i yok. Sağlama basamağı uygulamada denetlenir (gtin.ts); veritabanı biçim ve tekilliği korur.
-- Geri alma: drop index products_gtin_tekil; alter table public.products drop constraint products_gtin_bicim; alter table public.products drop column gtin;

alter table public.products add column if not exists gtin text;

alter table public.products drop constraint if exists products_gtin_bicim;
alter table public.products add constraint products_gtin_bicim check (gtin is null or gtin ~ '^[0-9]{14}$');

create unique index if not exists products_gtin_tekil on public.products (gtin) where gtin is not null;

comment on column public.products.gtin is
  'GTIN-14 (soldan sıfırla tamamlanmış). /01/<gtin> GS1 Digital Link adresi ürün sayfasına yönlendirir.';
