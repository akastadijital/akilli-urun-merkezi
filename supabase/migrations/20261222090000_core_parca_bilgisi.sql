-- Sahip: A. Yedek parça bilgisi: parça numarası (sku), stok durumu ve parça adının diğer dilleri.
-- Son kullanıcı 3D'de parçaya dokununca görür, "Yedek parça talebi" mesajı parça numarasıyla açılır.
--  - label  : parçanın ana adı (değişmez anlam); labels: {"en": "...", "de": "..."} isteğe bağlı çeviriler
--  - stok   : boş = gösterilmez. Doluysa girildiği tarih zorunlu: eski stok bilgisi yanıltmasın (uygulama 30 günden
--             eskisini göstermez, src/lib/parca.ts)
-- Okuma: parts tablosunun var olan politikası (yalnızca yayındaki ürünün parçaları). Yazma: yalnızca service_role.
-- Geri alma: alter table public.parts drop constraint parts_sku_bicim, drop constraint parts_labels_bicim,
--   drop constraint parts_stok_bicim, drop column labels, drop column stock_status, drop column lead_days, drop column stock_date;

alter table public.parts add column if not exists labels jsonb not null default '{}'::jsonb;
alter table public.parts add column if not exists stock_status text;
alter table public.parts add column if not exists lead_days smallint;
alter table public.parts add column if not exists stock_date date;

alter table public.parts drop constraint if exists parts_sku_bicim;
alter table public.parts add constraint parts_sku_bicim check (sku is null or sku ~ '^[A-Za-z0-9]([A-Za-z0-9 ._/+-]{0,62}[A-Za-z0-9])?$');

alter table public.parts drop constraint if exists parts_labels_bicim;
alter table public.parts add constraint parts_labels_bicim check (
  jsonb_typeof(labels) = 'object'
  and not jsonb_path_exists(
    labels,
    '$.keyvalue() ? (!(@.key like_regex "^(en|de|fr|it|es|ar)$") || @.value.type() != "string" || !(@.value like_regex "^\\S(.{0,78}\\S)?$"))'
  )
);

alter table public.parts drop constraint if exists parts_stok_bicim;
alter table public.parts add constraint parts_stok_bicim check (
  (stock_status is null and lead_days is null and stock_date is null)
  or (stock_status is not null and stock_status in ('stokta', 'tedarik') and stock_date is not null and (lead_days is null or lead_days between 1 and 365))
);

comment on column public.parts.labels is 'Parça adının çevirileri (en, de, fr, it, es, ar); ana ad label.';
comment on column public.parts.stock_status is 'stokta | tedarik; boş = son kullanıcıya gösterilmez.';
comment on column public.parts.lead_days is 'Teslim süresi, iş günü.';
comment on column public.parts.stock_date is 'Stok bilgisinin girildiği gün; 30 günden eskisi gösterilmez.';
