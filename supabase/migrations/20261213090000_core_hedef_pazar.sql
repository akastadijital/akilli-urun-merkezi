-- Sahip: A. Ürünün satıldığı pazarların dilleri (2023/1230: kılavuz, makinenin piyasaya arz edildiği ülkenin dilinde olmalı).
-- Uyum denetimi bu listeyi yayındaki kılavuz dilleriyle karşılaştırır: eksik dil = "eksik", liste boş = "bilinmiyor" (uyarı).
-- ISO 639-1 iki harfli kod (tr, en, de, fr ...). Boş dizi varsayılan: eski kayıtlar ve yedekler etkilenmez.
-- Geri alma: alter table public.products drop constraint products_target_locales_bicim; alter table public.products drop column target_locales;

alter table public.products add column if not exists target_locales text[] not null default '{}';

alter table public.products drop constraint if exists products_target_locales_bicim;
alter table public.products add constraint products_target_locales_bicim check (
  cardinality(target_locales) <= 30
  -- array_to_string null ve boş öğeleri gizler: ayrıca reddedilir
  and array_position(target_locales, null) is null
  and array_position(target_locales, '') is null
  and array_to_string(target_locales, ',') ~ '^([a-z]{2}(,[a-z]{2})*)?$'
  -- öğe içinde virgül olamaz ('tr,de' tek öğe): birleşik metin tam n öğe x 2 harf + (n-1) virgül olmalı
  and length(array_to_string(target_locales, ',')) = greatest(3 * cardinality(target_locales) - 1, 0)
);

comment on column public.products.target_locales is
  'Ürünün satıldığı pazarların dilleri (ISO 639-1). Uyum denetimi (2023/1230) yayındaki kılavuz dilleriyle karşılaştırır.';
