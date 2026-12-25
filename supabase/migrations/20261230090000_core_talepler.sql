-- Sahip: A. Talep kaydı: servis, yedek parça ve basılı kopya düğmesine basılınca numaralı kayıt; müşterinin kendi sayfasından isteği.
--  * Son kullanıcının adı, telefonu, e-postası ve yazdığı metin YOK: numara, ürün, tür, parça etiketi, arıza kodu, ülke, dil.
--    Mesajı kullanıcı kendi WhatsApp'ından ya da e-postasından gönderir; aynı numara mesajda da yazar.
--  * note yalnızca kind='istek' (üreticinin kendi sayfasından bize yazdığı istek).
--    file_path: isteğe eklenen PDF'in özel `kaynak` kovasındaki yolu (yeni revizyon vb.).
--  * Yalnızca service_role okur ve yazar.
-- Geri alma: drop table requests;
create table if not exists public.requests (
  no text primary key check (no ~ '^T-[2-9A-HJ-NP-Z]{6}$'),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  kind text not null check (kind in ('servis', 'parca', 'basili', 'istek')),
  part_tag text check (part_tag ~ '^[a-z0-9_]{1,64}$'),
  error_code text check (char_length(error_code) between 1 and 40),
  note text check (char_length(btrim(note)) between 5 and 2000),
  file_path text check (file_path ~ '^[a-z0-9][a-z0-9-]{0,79}/istek/T-[2-9A-HJ-NP-Z]{6}\.pdf$'),
  country text check (country ~ '^[A-Z]{2}$'),
  locale text check (locale in ('tr', 'en', 'de', 'fr', 'it', 'es', 'ar')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint requests_istek check ((kind = 'istek') = (note is not null)),
  constraint requests_dosya check (file_path is null or kind = 'istek'),
  constraint requests_urun check (kind = 'istek' or product_id is not null)
);
create index if not exists requests_firma on public.requests (company_id, created_at desc);
alter table public.requests enable row level security;

revoke all on table public.requests from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.requests from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.requests to service_role;
  end if;
end $$;
