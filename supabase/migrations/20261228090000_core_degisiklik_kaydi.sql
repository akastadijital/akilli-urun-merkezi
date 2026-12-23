-- Sahip: A. Değişiklik kaydı: firma, ürün, kılavuz, parça, 3D model, bayi ve çeviride kim, ne zaman, neyi değiştirdi (eski ve yeni değer).
-- Tetikleyiciyle yazılır: panelden, onay bağlantısından ve SQL Editor'dan yapılan her değişiklik düşer. Kayıt değiştirilemez, silinemez;
-- yalnızca servis rolü okur. Firma/ürün adresi metin olarak durur (dış anahtar yok): kayıt silinse de geçmişi kalır.
-- Kim: sunucu her istekte `x-panel-kullanici` başlığını gönderir (base64, src/lib/supabase.ts); başlık yoksa SQL Editor'dur.
-- Yapay zekânın yazdığı çeviri taslağı kaydedilmez; insanın düzelttiği ya da kabul ettiği ve onun silinmesi kaydedilir. Kılavuz bölümü
-- yalnızca taslakta değişebilir (içerik kilidi): tek bölümün düzeltilmesi eski/yeni metniyle, toplu aktarım (kilavuz_aktar bölümleri
-- silip yeniden yazar) kılavuz başına adetle kaydedilir.
-- Geri alma: drop trigger degisiklik_kaydi on companies, products, manuals, manual_chunks, parts, assets_3d, dealers, lead_contacts,
--   approvals, translation_items; drop trigger bolum_eklendi, bolum_silindi on manual_chunks, error_codes; drop trigger
--   degisiklik_kaydi_sil on translation_items; drop function degisiklik_kaydet(), bolum_aktarimi_kaydet(), degisiklik_yapan();
--   drop table change_log; drop function change_log_kilidi();
create table if not exists public.change_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  entity text not null,
  record text not null,
  company_slug text,
  product_slug text,
  -- {"alan": [eski, yeni]}
  changes jsonb not null default '{}'::jsonb check (jsonb_typeof(changes) = 'object')
);
create index if not exists change_log_firma on public.change_log (company_slug, id desc);
alter table public.change_log enable row level security;

create or replace function public.change_log_kilidi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'değişiklik kaydı değiştirilemez ve silinemez';
end;
$$;
drop trigger if exists change_log_kilidi on public.change_log;
create trigger change_log_kilidi before update or delete or truncate on public.change_log
  for each statement execute function public.change_log_kilidi();

create or replace function public.degisiklik_yapan()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_basliklar text := nullif(current_setting('request.headers', true), '');
  v_kim text;
begin
  begin
    v_kim := convert_from(decode(v_basliklar::json ->> 'x-panel-kullanici', 'base64'), 'UTF8');
  exception when others then
    v_kim := null;
  end;
  return coalesce(nullif(btrim(left(v_kim, 80)), ''), case when v_basliklar is null then 'Veritabanı (SQL)' else 'Bilinmiyor' end);
end;
$$;

create or replace function public.degisiklik_kaydet()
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
  v_urun uuid := (v_satir ->> 'product_id')::uuid;
  v_firma uuid := (v_satir ->> 'company_id')::uuid;
  v_urun_adres text;
  v_firma_adres text;
  v_kilavuz text;
begin
  -- Kimlik, zaman ve arama alanları anlam taşımaz. Ekleme ve silmede yalnızca dolu alanlar.
  select coalesce(jsonb_object_agg(a.ad, jsonb_build_array(v_eski -> a.ad, v_yeni -> a.ad)), '{}'::jsonb) into v_fark
    from jsonb_object_keys(v_satir) as a(ad)
   where a.ad not in ('id', 'created_at', 'updated_at', 'product_id', 'company_id', 'manual_id', 'chunk_id', 'error_code_id', 'fts', 'embedding')
     and (v_eski -> a.ad) is distinct from (v_yeni -> a.ad)
     and (tg_op = 'UPDATE' or (v_satir -> a.ad) not in ('null', '""', '[]', '{}'));
  if tg_op = 'UPDATE' and v_fark = '{}'::jsonb then
    return null;
  end if;

  if v_satir ? 'manual_id' then
    select m.product_id, upper(m.locale) || ' ' || m.revision into v_urun, v_kilavuz from public.manuals m where m.id = (v_satir ->> 'manual_id')::uuid;
  end if;
  if tg_table_name = 'products' then
    v_urun_adres := v_satir ->> 'slug';
  elsif v_urun is not null then
    select p.slug, p.company_id into v_urun_adres, v_firma from public.products p where p.id = v_urun;
  end if;
  if tg_table_name = 'companies' then
    v_firma_adres := v_satir ->> 'slug';
  elsif v_firma is not null then
    select c.slug into v_firma_adres from public.companies c where c.id = v_firma;
  end if;
  -- Ürün, kılavuz ya da firma silinince onunla giden alt satırlar ayrıca yazılmaz; silinenin kendi kaydı yeter.
  if tg_op = 'DELETE' and v_firma_adres is null then
    return null;
  end if;

  v_ad := case tg_table_name
    when 'products' then concat_ws(' ', v_satir ->> 'name', v_satir ->> 'model')
    when 'manuals' then concat_ws(' ', upper(v_satir ->> 'locale'), v_satir ->> 'revision')
    when 'manual_chunks' then concat_ws(' · ', v_kilavuz, v_satir ->> 'section_title')
    when 'approvals' then v_kilavuz
    when 'translation_items' then concat_ws(' · ', upper(v_satir ->> 'locale'), v_satir ->> 'title')
    when 'parts' then v_satir ->> 'label'
    else v_satir ->> 'name'
  end;

  insert into public.change_log (actor, action, entity, record, company_slug, product_slug, changes)
  values (public.degisiklik_yapan(), lower(tg_op), tg_table_name, coalesce(v_ad, ''), v_firma_adres, v_urun_adres, v_fark);
  return null;
end;
$$;

-- Bölüm ve arıza kodlarının toplu aktarımı: kılavuz başına tek satır. Kılavuzla birlikte silinende kılavuz bulunmaz, yazılmaz.
create or replace function public.bolum_aktarimi_kaydet()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.change_log (actor, action, entity, record, company_slug, product_slug, changes)
  select public.degisiklik_yapan(), lower(tg_op), tg_table_name, upper(m.locale) || ' ' || m.revision, c.slug, p.slug,
         jsonb_build_object('adet', case when tg_op = 'DELETE' then jsonb_build_array(s.n, null) else jsonb_build_array(null, s.n) end)
    from (select manual_id, count(*) as n from satirlar group by manual_id) s
    join public.manuals m on m.id = s.manual_id
    join public.products p on p.id = m.product_id
    join public.companies c on c.id = p.company_id;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['companies', 'products', 'manuals', 'parts', 'assets_3d', 'dealers', 'lead_contacts', 'approvals'] loop
    execute format('drop trigger if exists degisiklik_kaydi on public.%I', t);
    execute format('create trigger degisiklik_kaydi after insert or update or delete on public.%I for each row execute function public.degisiklik_kaydet()', t);
  end loop;
  foreach t in array array['manual_chunks', 'error_codes'] loop
    execute format('drop trigger if exists bolum_eklendi on public.%I', t);
    execute format('create trigger bolum_eklendi after insert on public.%I referencing new table as satirlar for each statement execute function public.bolum_aktarimi_kaydet()', t);
    execute format('drop trigger if exists bolum_silindi on public.%I', t);
    execute format('create trigger bolum_silindi after delete on public.%I referencing old table as satirlar for each statement execute function public.bolum_aktarimi_kaydet()', t);
  end loop;
end $$;
drop trigger if exists degisiklik_kaydi on public.manual_chunks;
create trigger degisiklik_kaydi after update on public.manual_chunks
  for each row execute function public.degisiklik_kaydet();
drop trigger if exists degisiklik_kaydi on public.translation_items;
create trigger degisiklik_kaydi after insert or update on public.translation_items
  for each row when (new.status = 'human') execute function public.degisiklik_kaydet();
drop trigger if exists degisiklik_kaydi_sil on public.translation_items;
create trigger degisiklik_kaydi_sil after delete on public.translation_items
  for each row when (old.status = 'human') execute function public.degisiklik_kaydet();

revoke execute on function public.change_log_kilidi() from public;
revoke execute on function public.degisiklik_kaydet() from public;
revoke execute on function public.bolum_aktarimi_kaydet() from public;
revoke execute on function public.degisiklik_yapan() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.change_log from anon, authenticated;
    revoke execute on function public.change_log_kilidi() from anon, authenticated;
    revoke execute on function public.degisiklik_kaydet() from anon, authenticated;
    revoke execute on function public.bolum_aktarimi_kaydet() from anon, authenticated;
    revoke execute on function public.degisiklik_yapan() from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert on public.change_log to service_role;
    grant execute on function public.degisiklik_yapan() to service_role;
  end if;
end $$;
