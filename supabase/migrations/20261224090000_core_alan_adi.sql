-- Sahip: A. Müşterinin kendi alan adı (qr.firma.com): companies.custom_domain artık kullanılıyor.
-- Alan adı bir firmaya aittir. domain_verified_at yalnızca panel adresin gerçekten bu sunucuya geldiğini denetleyince dolar;
-- QR etiketi ancak o zaman bu adresi taşır (basılı etiket geri alınamaz). Adres değişirse doğrulama düşer.
-- Geri alma: drop trigger companies_alan_adi on companies; drop function companies_alan_adi(); drop index companies_custom_domain_key;
--   alter table companies drop constraint companies_custom_domain_bicim, drop column domain_verified_at;
alter table public.companies add column if not exists domain_verified_at timestamptz;
alter table public.companies drop constraint if exists companies_custom_domain_bicim;
alter table public.companies add constraint companies_custom_domain_bicim check (
  custom_domain is null
  or (length(custom_domain) <= 253 and custom_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$')
);
create unique index if not exists companies_custom_domain_key on public.companies (custom_domain) where custom_domain is not null;
comment on column public.companies.custom_domain is 'Müşterinin kendi alan adı (qr.firma.com); kök adres firma sayfasını, /p/<ürün> yalnızca bu firmanın ürününü açar.';
comment on column public.companies.domain_verified_at is 'Alan adının bu sunucuya geldiği denetlenen an; boşsa QR bu adresi taşımaz.';

create or replace function public.companies_alan_adi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.custom_domain is null or (tg_op = 'UPDATE' and new.custom_domain is distinct from old.custom_domain) then
    new.domain_verified_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists companies_alan_adi on public.companies;
create trigger companies_alan_adi before insert or update on public.companies
  for each row execute function public.companies_alan_adi();
