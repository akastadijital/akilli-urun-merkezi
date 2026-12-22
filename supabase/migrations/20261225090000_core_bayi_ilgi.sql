-- Sahip: A. Bayi ağı ve potansiyel müşteri bildirimi.
-- dealers: üreticinin bayisi. Bağlantısı (/c/<firma>?bayi=<kod>, /p/<ürün>?bayi=<kod>) teklifi o bayiye götürür. Kod paylaşılan bağlantıda
--   ve QR'da durur: değişmez, bayi silinmez, kapatılır. Bayi listesi firmanın ticari bilgisidir: yalnızca servis rolü okur.
-- leads: ürünü AR ile yerleştiren ya da teklif isteyen ziyaretçi oturumu. Kişisel veri yok: oturum, ürün, dil, ülke.
-- Geri alma: drop function ilgi_kaydet(uuid, text, uuid, text, text, text, integer); drop table leads; drop trigger dealers_kod on dealers;
--   drop table dealers; drop function dealers_kod(); drop table lead_contacts;
create table if not exists public.dealers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  whatsapp text check (whatsapp ~ '^[0-9]{8,15}$'),
  email text check (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  locale text not null default 'tr' check (locale in ('tr', 'en', 'de', 'fr', 'it', 'es', 'ar')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, code),
  constraint dealers_iletisim check (whatsapp is not null or email is not null)
);
alter table public.dealers enable row level security;

create or replace function public.dealers_kod()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.code is distinct from old.code or new.company_id is distinct from old.company_id then
    raise exception 'bayi kodu değişmez: paylaşılan bağlantılar ve QR etiketleri onu taşıyor';
  end if;
  return new;
end;
$$;
drop trigger if exists dealers_kod on public.dealers;
create trigger dealers_kod before update on public.dealers for each row execute function public.dealers_kod();

-- Üreticinin satış adresi (potansiyel müşteri bildirimi). companies'te değil: o tablonun satırını anon okuyabilir.
create table if not exists public.lead_contacts (
  company_id uuid primary key references public.companies(id) on delete cascade,
  email text not null check (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
alter table public.lead_contacts enable row level security;

create table if not exists public.leads (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  session_id text not null,
  dealer_id uuid references public.dealers(id) on delete set null,
  kind text not null check (kind in ('ar', 'teklif')),
  country text,
  locale text,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  unique (product_id, session_id)
);
create index if not exists leads_zaman on public.leads (created_at desc);
alter table public.leads enable row level security;

-- Oturum + ürün başına tek ilgi; AR sonradan teklife yükselir. Bildirim gerekiyorsa ilginin kimliğini döner.
-- p_sinir: aynı alıcıya (firma + bayi) 24 saatte en çok bu kadar bildirim; 0 = yalnızca kaydet.
create or replace function public.ilgi_kaydet(p_urun uuid, p_oturum text, p_bayi uuid, p_tur text, p_ulke text, p_dil text, p_sinir integer)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_bayi uuid;
  v_firma uuid;
  v_sayi integer;
begin
  insert into public.leads as l (product_id, session_id, dealer_id, kind, country, locale)
  values (p_urun, p_oturum, p_bayi, p_tur, p_ulke, p_dil)
  on conflict (product_id, session_id) do update
    set kind = 'teklif', dealer_id = coalesce(l.dealer_id, excluded.dealer_id)
    where l.kind = 'ar' and excluded.kind = 'teklif'
  returning l.id, l.dealer_id into v_id, v_bayi;
  if v_id is null or p_sinir <= 0 then
    return null;
  end if;
  select p.company_id into v_firma from public.products p where p.id = p_urun;
  -- Aynı firmanın eşzamanlı ilgileri sırayla sayılır; sınır aşılmaz.
  perform pg_advisory_xact_lock(hashtextextended('ilgi:' || v_firma::text, 0));
  select count(*) into v_sayi
  from public.leads l join public.products p on p.id = l.product_id
  where p.company_id = v_firma and l.dealer_id is not distinct from v_bayi and l.notified_at > now() - interval '24 hours';
  if v_sayi >= p_sinir then
    return null;
  end if;
  update public.leads set notified_at = now() where id = v_id;
  return v_id;
end;
$$;

revoke execute on function public.ilgi_kaydet(uuid, text, uuid, text, text, text, integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.dealers, public.leads, public.lead_contacts from anon, authenticated;
    revoke execute on function public.ilgi_kaydet(uuid, text, uuid, text, text, text, integer) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.dealers, public.leads, public.lead_contacts to service_role;
    grant execute on function public.ilgi_kaydet(uuid, text, uuid, text, text, text, integer) to service_role;
  end if;
end $$;
