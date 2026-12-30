-- Sahip: A. Mermer ve doğal taş showroom'unun gerçek stoku (/tas/<firma>/<plaka>).
--  * Makine firmalarından (companies) bağımsızdır: showroom ayrı depoya taşınabilir kalır.
--  * stone_companies.slug ve stone_slabs.code plakanın üstündeki QR'ın adresidir: yayına çıkınca değişmez.
--    Yayınlanmış plaka silinmez ve taslağa dönmez; satılınca arşivlenir, QR "stokta değil" sayfasını açar.
--  * m2_cents boşsa fiyat gösterilmez ("fiyat sorunuz").
--  * anon yalnızca yayındaki firmayı ve onun yayındaki ya da arşivdeki plakalarını okur; yazma yalnızca service_role.
-- Geri alma: drop table stone_slabs, stone_companies; drop function tas_adres_kilidi, tas_degisiklik_kaydet;
create table if not exists public.stone_companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$' and slug <> 'ornek-tas'),
  name text not null check (length(btrim(name)) between 1 and 120),
  currency text not null default 'USD' check (currency in ('EUR', 'USD')),
  whatsapp text check (whatsapp ~ '^[1-9][0-9]{7,14}$'),
  email text check (length(email) <= 200 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  -- Teklif isteği bir yere gitmeli.
  constraint stone_companies_iletisim check (not published or whatsapp is not null or email is not null)
);

create table if not exists public.stone_slabs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.stone_companies(id) on delete restrict,
  code text not null check (code ~ '^[a-z0-9][a-z0-9-]{0,39}$' and code not in ('teklif', 'yeni', 'etiketler')),
  name_tr text not null check (length(btrim(name_tr)) between 1 and 80),
  name_en text check (length(btrim(name_en)) between 1 and 80),
  name_ar text check (length(btrim(name_ar)) between 1 and 80),
  kind text not null check (kind in ('mermer', 'traverten', 'oniks', 'granit')),
  finish text not null check (finish in ('cilali', 'honlu', 'dolgulu')),
  lot text not null check (length(btrim(lot)) between 1 and 40),
  width_cm numeric(6,1) not null check (width_cm between 10 and 1000),
  height_cm numeric(6,1) not null check (height_cm between 10 and 1000),
  thickness_mm numeric(5,1) not null check (thickness_mm between 1 and 1000),
  stock integer not null check (stock between 0 and 100000),
  m2_cents integer check (m2_cents between 1 and 100000000),
  bookmatch boolean not null default false,
  photo_url text check (photo_url ~ '^https?://[^[:space:]]+$' and length(photo_url) <= 1000),
  photo_small_url text check (photo_small_url ~ '^https?://[^[:space:]]+$' and length(photo_small_url) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  constraint stone_slabs_tek unique (company_id, code),
  constraint stone_slabs_foto check (status = 'draft' or (photo_url is not null and photo_small_url is not null))
);

-- Basılı QR çalışmaya devam etsin.
create or replace function public.tas_adres_kilidi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'stone_companies' then
    if tg_op = 'UPDATE' and new.slug is distinct from old.slug then
      raise exception 'taş firmasının adresi değişmez (QR kalıcıdır)';
    end if;
  elsif old.status <> 'draft' then
    if tg_op = 'DELETE' then
      raise exception 'yayınlanmış plaka silinmez; arşivleyin (QR kalıcıdır)';
    elsif new.status = 'draft' or new.code is distinct from old.code or new.company_id is distinct from old.company_id then
      raise exception 'yayınlanmış plakanın adresi değişmez ve taslağa dönmez (QR kalıcıdır)';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists tas_adres_kilidi on public.stone_companies;
create trigger tas_adres_kilidi before update on public.stone_companies
  for each row execute function public.tas_adres_kilidi();
drop trigger if exists tas_adres_kilidi on public.stone_slabs;
create trigger tas_adres_kilidi before update or delete on public.stone_slabs
  for each row execute function public.tas_adres_kilidi();

-- Kim, ne zaman, neyi: panelin Değişiklikler ekranı. Firma adresi companies'e ait değildir, kaydın adına yazılır.
create or replace function public.tas_degisiklik_kaydet()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_eski jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_yeni jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_satir jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_fark jsonb;
  v_ad text;
begin
  select coalesce(jsonb_object_agg(a.ad, jsonb_build_array(v_eski -> a.ad, v_yeni -> a.ad)), '{}'::jsonb) into v_fark
    from jsonb_object_keys(v_satir) as a(ad)
   where a.ad not in ('id', 'created_at', 'company_id')
     and (v_eski -> a.ad) is distinct from (v_yeni -> a.ad)
     and (tg_op = 'UPDATE' or (v_satir -> a.ad) not in ('null', '""'));
  if v_fark = '{}'::jsonb then
    return null;
  end if;
  if tg_table_name = 'stone_companies' then
    v_ad := v_satir ->> 'name';
  else
    select concat_ws(' · ', c.name, v_satir ->> 'name_tr', v_satir ->> 'lot') into v_ad
      from public.stone_companies c where c.id = (v_satir ->> 'company_id')::uuid;
  end if;
  insert into public.change_log (actor, action, entity, record, changes)
  values (public.degisiklik_yapan(), lower(tg_op), tg_table_name, coalesce(v_ad, ''), v_fark);
  return null;
end;
$$;
drop trigger if exists degisiklik_kaydi on public.stone_companies;
create trigger degisiklik_kaydi after insert or update or delete on public.stone_companies
  for each row execute function public.tas_degisiklik_kaydet();
drop trigger if exists degisiklik_kaydi on public.stone_slabs;
create trigger degisiklik_kaydi after insert or update or delete on public.stone_slabs
  for each row execute function public.tas_degisiklik_kaydet();

alter table public.stone_companies enable row level security;
alter table public.stone_slabs enable row level security;
drop policy if exists "yayındaki taş firması okunur" on public.stone_companies;
create policy "yayındaki taş firması okunur" on public.stone_companies for select using (published);
drop policy if exists "yayındaki plaka okunur" on public.stone_slabs;
create policy "yayındaki plaka okunur" on public.stone_slabs for select using (
  status <> 'draft' and exists (select 1 from public.stone_companies c where c.id = company_id and c.published)
);

revoke all on table public.stone_companies, public.stone_slabs from public;
revoke execute on function public.tas_adres_kilidi() from public;
revoke execute on function public.tas_degisiklik_kaydet() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.stone_companies, public.stone_slabs from anon, authenticated;
    grant select on table public.stone_companies, public.stone_slabs to anon, authenticated;
    revoke execute on function public.tas_adres_kilidi() from anon, authenticated;
    revoke execute on function public.tas_degisiklik_kaydet() from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.stone_companies, public.stone_slabs to service_role;
  end if;
end $$;
