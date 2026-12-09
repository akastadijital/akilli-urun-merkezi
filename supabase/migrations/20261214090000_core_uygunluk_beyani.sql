-- Sahip: B. AB uygunluk beyanı (DoC) aynı QR'dan: 2023/1230 beyanın makineyle birlikte verilmesini ister (Md. 21, Ek V);
-- dijital kopya ürün sayfasında "AB uygunluk beyanı" bağlantısıyla açılır. Beyan herkese açık bir belgedir (anon okuyabilir).
-- Boş = beyan sistemde yok (uyum denetiminde "gözden geçir": makineyle basılı veriliyor olabilir).
-- Geri alma: alter table public.products drop constraint products_declaration_url_bicim; alter table public.products drop column declaration_url;

alter table public.products add column if not exists declaration_url text;

alter table public.products drop constraint if exists products_declaration_url_bicim;
alter table public.products add constraint products_declaration_url_bicim check (
  declaration_url is null or (declaration_url ~ '^https://[^[:space:]]+$' and length(declaration_url) <= 2000)
);

comment on column public.products.declaration_url is
  'AB uygunluk beyanı PDF adresi (https). Ürün sayfasında bağlantı; uyum denetimi (2023/1230 Md. 21, Ek V) bakar.';
