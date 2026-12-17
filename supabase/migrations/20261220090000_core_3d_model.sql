-- Sahip: A. 3D model kaydının bütünlüğü (pazar öncesi) ve panelden GLB yükleme.
-- assets_3d tek doğru kaynaktır; products.model_3d_url ürün sayfasının "3D var" işaretidir ve aynı GLB'yi gösterir
-- (docs/kararlar.md 2026-12-07). Panel yüklemesi ikisini birlikte yazar.
-- Kısıtlar: adres https (ya da depodaki örnek /3d/<ad>.glb), boşluksuz, en çok 2000 karakter; boyut 1 bayt..5 MB
-- (CLAUDE.md: 3D dosyalar 5 MB altı). Storage kovaları GLB türünü kabul eder.
-- Geri alma: alter table public.assets_3d drop constraint assets_3d_glb_url_bicim, drop constraint assets_3d_usdz_url_bicim,
--   drop constraint assets_3d_boyut; alter table public.products drop constraint products_model_3d_url_bicim;
--   kovaların allowed_mime_types listesinden 'model/gltf-binary' çıkarılır.

alter table public.assets_3d drop constraint if exists assets_3d_glb_url_bicim;
alter table public.assets_3d add constraint assets_3d_glb_url_bicim check (
  length(glb_url) <= 2000 and (glb_url ~ '^https://[^[:space:]]+$' or glb_url ~ '^/3d/[a-z0-9._-]+\.glb$')
);

alter table public.assets_3d drop constraint if exists assets_3d_usdz_url_bicim;
alter table public.assets_3d add constraint assets_3d_usdz_url_bicim check (
  usdz_url is null or (length(usdz_url) <= 2000 and usdz_url ~ '^https://[^[:space:]]+$')
);

alter table public.assets_3d drop constraint if exists assets_3d_boyut;
alter table public.assets_3d add constraint assets_3d_boyut check (size_bytes is null or size_bytes between 1 and 5242880);

alter table public.products drop constraint if exists products_model_3d_url_bicim;
alter table public.products add constraint products_model_3d_url_bicim check (
  model_3d_url is null
  or (length(model_3d_url) <= 2000 and (model_3d_url ~ '^https://[^[:space:]]+$' or model_3d_url ~ '^/3d/[a-z0-9._-]+\.glb$'))
);

-- Storage: GLB türü (yerel/PGlite testinde storage şeması yoksa atlanır).
do $$
begin
  if to_regclass('storage.buckets') is not null and exists (
    select 1 from information_schema.columns
     where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types'
  ) then
    update storage.buckets
       set allowed_mime_types = array_append(allowed_mime_types, 'model/gltf-binary')
     where id in ('kaynak', 'yayin')
       and allowed_mime_types is not null
       and not ('model/gltf-binary' = any (allowed_mime_types));
  end if;
end $$;

comment on constraint assets_3d_boyut on public.assets_3d is '3D dosyalar 5 MB altı (CLAUDE.md).';
