-- Bütünlük sertleştirmesi (kapsamlı denetim bulguları). Tekrar çalıştırılabilir (SQL Editor'da elle uygulanabilir).
--  1) manual_chunks.ord: parça sırası saklanır (kılavuz sırası, dışa aktarma, yedek).
--  2) Onay kilidi eksikleri: yayınlanmış/eskimiş kılavuz taslağa döndürülemez; eskimiş kılavuz yeniden yayına alınamaz
--     (yeni revizyon açılır); onay kaydı eskimiş kılavuzda da değişmez ve başka kılavuza taşınamaz.
--  3) Silme ve TRUNCATE: yayınlanmış/eskimiş kılavuz, onayları ve onaylı kılavuzu olan ürün silinemez; TRUNCATE tetikleyicileri
--     atlar, bu yüzden hassas tablolarda yasaktır; anon/authenticated'dan TRUNCATE/REFERENCES/TRIGGER yetkisi alınır.
--  4) Aynı (ürün, dil) için en çok BİR yayınlı kılavuz (kısmi tekil indeks); kilavuz_yayinla ürünü kilitler.
--  5) Ürün onaysız yayına çıkamaz: products.status='published' için yayınlı (onaylı) kılavuz şart.
--  6) products.slug / companies.slug / products.company_id değişmez (basılı QR'lar kırılmasın).
--  7) analytics_events.product_id: ürün silinince olaylar da gider (not valid check ile set null çelişiyordu).
--  8) kilavuz_aktar: ürün adresi başka firmaya aitse reddeder (başka firmanın ürününe yazılamaz).
--  9) companies anon okuması yalnızca yayında ürünü olan firmalarla sınırlı (satış adayı listesi sızmasın).
-- 10) küçük: approved_by boş olamaz, approvals(manual_id) ve analytics_events(created_at) indeksleri.

-- 1) Parça sırası. Var olan satırlar fiziksel sırayla numaralanır (tetikleyici çalışmaz: tablo yeniden yazılır).
alter table public.manual_chunks add column if not exists ord bigint generated always as identity;
create index if not exists manual_chunks_manual_ord_idx on public.manual_chunks (manual_id, page_start, ord);

-- 2) Onay kilidi
create or replace function public.manuals_onay_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status in ('published', 'superseded') and new.status = 'draft' then
    raise exception 'onay_kilidi: yayinlanmis/eskimis kilavuz taslaga dondurulemez (yeni revizyon acin)'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and old.status = 'superseded' and new.status = 'published' then
    raise exception 'onay_kilidi: eskimis kilavuz yeniden yayina alinamaz (yeni revizyon acin)'
      using errcode = 'check_violation';
  end if;
  if new.status in ('published', 'superseded')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not exists (select 1 from public.approvals a where a.manual_id = new.id) then
    raise exception 'onay_kilidi: kilavuz % uretici onayi (approvals) olmadan % olamaz', new.id, new.status
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.approvals_degismez()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.manual_id is distinct from old.manual_id then
    raise exception 'onay_kilidi: onay kaydi baska kilavuza tasinamaz'
      using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.manuals m where m.id = old.manual_id and m.status in ('published', 'superseded')) then
    raise exception 'onay_kilidi: yayindaki/eskimis kilavuzun onay kaydi degistirilemez/silinemez'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- 3) Silme ve TRUNCATE
create or replace function public.manuals_silme_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('published', 'superseded') then
    raise exception 'silme_kilidi: yayinlanmis/eskimis kilavuz silinemez (eski revizyonlar erisilebilir kalmali)'
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

create or replace function public.products_silme_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.manuals m where m.product_id = old.id and m.status in ('published', 'superseded')) then
    raise exception 'silme_kilidi: yayinlanmis kilavuzu olan urun silinemez (arsivleyin)'
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

create or replace function public.truncate_yasak()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'silme_kilidi: % tablosu TRUNCATE ile bosaltilamaz', tg_table_name
    using errcode = 'check_violation';
end;
$$;

-- 6) Değişmez adresler
create or replace function public.adres_degismez()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is distinct from old.slug then
    raise exception 'adres_kilidi: % adresi (slug) degistirilemez (basili QR kodlari kalicidir)', tg_table_name
      using errcode = 'check_violation';
  end if;
  if tg_table_name = 'products' and new.company_id is distinct from old.company_id then
    raise exception 'adres_kilidi: urun baska firmaya tasinamaz'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- 5) Ürün yayını yayınlı (onaylı) kılavuza bağlı
create or replace function public.products_yayin_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published')
     and not exists (select 1 from public.manuals m where m.product_id = new.id and m.status = 'published') then
    raise exception 'onay_kilidi: urun, onayli ve yayinlanmis kilavuz olmadan yayinlanamaz'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'manuals_onay_kilidi()', 'approvals_degismez()', 'manuals_silme_kilidi()', 'products_silme_kilidi()',
    'truncate_yasak()', 'adres_degismez()', 'products_yayin_kilidi()'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on function public.%s from authenticated', f);
    end if;
  end loop;
end $$;

drop trigger if exists manuals_silme_kilidi on public.manuals;
create trigger manuals_silme_kilidi
  before delete on public.manuals
  for each row execute function public.manuals_silme_kilidi();

drop trigger if exists products_silme_kilidi on public.products;
create trigger products_silme_kilidi
  before delete on public.products
  for each row execute function public.products_silme_kilidi();

drop trigger if exists products_yayin_kilidi on public.products;
create trigger products_yayin_kilidi
  before insert or update of status on public.products
  for each row execute function public.products_yayin_kilidi();

drop trigger if exists products_adres_degismez on public.products;
create trigger products_adres_degismez
  before update of slug, company_id on public.products
  for each row execute function public.adres_degismez();

drop trigger if exists companies_adres_degismez on public.companies;
create trigger companies_adres_degismez
  before update of slug on public.companies
  for each row execute function public.adres_degismez();

do $$
declare
  t text;
begin
  foreach t in array array['companies', 'products', 'manuals', 'manual_chunks', 'error_codes', 'approvals'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_truncate_yasak', t);
    execute format(
      'create trigger %I before truncate on public.%I for each statement execute function public.truncate_yasak()',
      t || '_truncate_yasak', t);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke truncate, references, trigger on all tables in schema public from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke truncate, references, trigger on all tables in schema public from authenticated;
  end if;
end $$;

-- 4) Dil başına tek yayınlı kılavuz
create unique index if not exists manuals_tek_yayin_idx on public.manuals (product_id, locale) where status = 'published';

-- 7) Ürün silinince ölçüm olayları da gider
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'analytics_events_product_id_fkey') then
    alter table public.analytics_events drop constraint analytics_events_product_id_fkey;
  end if;
  alter table public.analytics_events
    add constraint analytics_events_product_id_fkey foreign key (product_id) references public.products (id) on delete cascade;
end $$;

-- 10) küçük sertleştirmeler
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'approvals_onaylayan_dolu') then
    alter table public.approvals add constraint approvals_onaylayan_dolu check (btrim(approved_by) <> '') not valid;
  end if;
end $$;
create index if not exists approvals_manual_idx on public.approvals (manual_id);
create index if not exists analytics_events_created_idx on public.analytics_events (created_at);
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.analytics_oturum_siniri() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.analytics_oturum_siniri() from authenticated;
  end if;
end $$;

-- 9) companies: yalnızca yayında ürünü olan firmalar anon'a görünür
drop policy if exists "public read companies" on public.companies;
create policy "public read companies" on public.companies for select
  using (exists (select 1 from public.products p where p.company_id = companies.id and p.status = 'published'));

-- 8) kilavuz_aktar: ürün adresi başka firmaya aitse reddet (başka firmanın ürününe yazılamaz)
create or replace function public.kilavuz_aktar(paket jsonb, ek jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_firma_slug text := paket #>> '{firma,slug}';
  v_firma_ad   text := paket #>> '{firma,ad}';
  v_urun_slug  text := paket #>> '{urun,slug}';
  v_urun_ad    text := paket #>> '{urun,ad}';
  v_model      text := paket #>> '{urun,model}';
  v_seri       text := nullif(paket #>> '{urun,seriAraligi}', '');
  v_dil        text := paket #>> '{kilavuz,dil}';
  v_rev        text := paket #>> '{kilavuz,revizyon}';
  v_tarih      text := paket #>> '{kilavuz,yayinTarihi}';
  v_pdf        text := paket #>> '{kilavuz,pdfUrl}';
  v_urun_id    uuid;
  v_kilavuz_id uuid;
  v_parca      int;
  v_kod        int;
begin
  ek := coalesce(ek, '{}'::jsonb);
  if v_firma_slug is null or v_firma_slug = '' then raise exception 'Paket eksik: firma.slug'; end if;
  if v_firma_ad   is null or v_firma_ad   = '' then raise exception 'Paket eksik: firma.ad'; end if;
  if v_urun_slug  is null or v_urun_slug  = '' then raise exception 'Paket eksik: urun.slug'; end if;
  if v_urun_ad    is null or v_urun_ad    = '' then raise exception 'Paket eksik: urun.ad'; end if;
  if v_model      is null or v_model      = '' then raise exception 'Paket eksik: urun.model'; end if;
  if v_dil        is null or v_dil        = '' then raise exception 'Paket eksik: kilavuz.dil'; end if;
  if v_rev        is null or v_rev        = '' then raise exception 'Paket eksik: kilavuz.revizyon'; end if;
  if v_tarih      is null or v_tarih      = '' then raise exception 'Paket eksik: kilavuz.yayinTarihi'; end if;
  if v_pdf        is null or v_pdf        = '' then raise exception 'Paket eksik: kilavuz.pdfUrl'; end if;
  if jsonb_typeof(paket -> 'parcalar') is distinct from 'array' or jsonb_array_length(paket -> 'parcalar') = 0 then
    raise exception 'Paket eksik: parcalar';
  end if;

  -- Giriş doğrulamaları (src/lib/manual/paket.ts denetle ile aynı kurallar; fonksiyon doğrudan çağrılsa da geçerli kalır)
  if v_firma_slug !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'Paket geçersiz: firma.slug'; end if;
  if v_urun_slug  !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'Paket geçersiz: urun.slug'; end if;
  if v_dil not in ('tr', 'en', 'de') then raise exception 'Paket geçersiz: kilavuz.dil'; end if;
  if v_pdf !~ '^https://' then raise exception 'Paket geçersiz: kilavuz.pdfUrl https olmalı'; end if;
  if v_tarih !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Paket geçersiz: kilavuz.yayinTarihi (YYYY-AA-GG)'; end if;
  begin
    perform v_tarih::date;
  exception when others then
    raise exception 'Paket geçersiz: kilavuz.yayinTarihi geçerli bir tarih değil';
  end;
  if exists (
    select 1 from jsonb_array_elements(paket -> 'parcalar') e(v)
    where coalesce(e.v ->> 'baslik', '') = '' or coalesce(e.v ->> 'metin', '') = ''
       or coalesce(e.v ->> 'sayfaBaslangic', '') !~ '^\d+$' or coalesce(e.v ->> 'sayfaBitis', '') !~ '^\d+$'
       or (e.v ->> 'sayfaBaslangic')::int < 1 or (e.v ->> 'sayfaBitis')::int < (e.v ->> 'sayfaBaslangic')::int
       or e.v ->> 'risk' is null
  ) then
    raise exception 'Paket geçersiz: parça alanları (baslik, metin, sayfa aralığı, risk)';
  end if;

  if exists (select 1 from products p join companies c on c.id = p.company_id
             where p.slug = v_urun_slug and c.slug <> v_firma_slug) then
    raise exception 'Bu ürün adresi (%) başka bir firmaya ait; firma.slug uyuşmuyor.', v_urun_slug;
  end if;

  if exists (select 1 from manuals m join products p on p.id = m.product_id
             where p.slug = v_urun_slug and m.locale = v_dil and m.revision = v_rev and m.status <> 'draft') then
    raise exception 'Bu revizyon zaten yayınlanmış/eskimiş; yeni revizyon numarasıyla aktarın.';
  end if;

  insert into companies (slug, name) values (v_firma_slug, v_firma_ad)
    on conflict (slug) do nothing;

  insert into products (company_id, slug, name, model, serial_range, status)
    select c.id, v_urun_slug, v_urun_ad, v_model, v_seri, 'draft'
    from companies c where c.slug = v_firma_slug
    on conflict (slug) do nothing;

  -- Gerçek aktarım satış demosunu kapatır: demo işareti kalırsa onaysız taslak /demo sohbetinde okunabilirdi.
  update products set demo_until = null where slug = v_urun_slug and demo_until is not null;

  -- ek: yalnızca verilen alanlar güncellenir
  if nullif(ek ->> 'logo_url', '') is not null then
    update companies set logo_url = ek ->> 'logo_url' where slug = v_firma_slug;
  end if;
  if nullif(ek ->> 'service_whatsapp', '') is not null then
    update companies set service_whatsapp = ek ->> 'service_whatsapp' where slug = v_firma_slug;
  end if;
  if nullif(ek ->> 'service_email', '') is not null then
    update companies set service_email = ek ->> 'service_email' where slug = v_firma_slug;
  end if;
  if nullif(ek ->> 'image_url', '') is not null then
    update products set image_url = ek ->> 'image_url' where slug = v_urun_slug;
  end if;

  insert into manuals (product_id, locale, revision, published_at, pdf_url, status)
    select p.id, v_dil, v_rev, v_tarih::date, coalesce(nullif(ek ->> 'pdf_url', ''), v_pdf), 'draft'
    from products p where p.slug = v_urun_slug
    on conflict (product_id, locale, revision) do update
      set published_at = excluded.published_at, pdf_url = excluded.pdf_url;

  select m.id, m.product_id into v_kilavuz_id, v_urun_id
    from manuals m join products p on p.id = m.product_id
    where p.slug = v_urun_slug and m.locale = v_dil and m.revision = v_rev;

  delete from manual_chunks where manual_id = v_kilavuz_id;
  delete from error_codes where manual_id = v_kilavuz_id;

  insert into manual_chunks (manual_id, section_title, page_start, page_end, part_tag, is_risk, content)
    select v_kilavuz_id,
           e.v ->> 'baslik',
           (e.v ->> 'sayfaBaslangic')::int,
           (e.v ->> 'sayfaBitis')::int,
           nullif(e.v ->> 'parcaEtiketi', ''),
           (e.v ->> 'risk')::boolean,
           e.v ->> 'metin'
    from jsonb_array_elements(paket -> 'parcalar') with ordinality as e(v, n)
    order by e.n;
  get diagnostics v_parca = row_count;

  v_kod := 0;
  if jsonb_typeof(paket -> 'hataKodlari') = 'array' and jsonb_array_length(paket -> 'hataKodlari') > 0 then
    insert into error_codes (manual_id, code, meaning, cause, solution_steps, page)
      select v_kilavuz_id,
             e.v ->> 'kod',
             e.v ->> 'anlam',
             nullif(e.v ->> 'olasiNeden', ''),
             nullif(e.v ->> 'cozumAdimlari', ''),
             (e.v ->> 'sayfa')::int
      from jsonb_array_elements(paket -> 'hataKodlari') with ordinality as e(v, n)
      order by e.n;
    get diagnostics v_kod = row_count;
  end if;

  return jsonb_build_object('urun_id', v_urun_id, 'kilavuz_id', v_kilavuz_id, 'parca', v_parca, 'hata_kodu', v_kod);
end;
$$;



-- 4) kilavuz_yayinla: ürün satırını kilitler (eşzamanlı iki yayın sıraya girer; kısmi tekil indeks ikincisini yakalar)
create or replace function public.kilavuz_yayinla(urun text, dil text, revizyon text, onaylayan text, not_ text default null)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_kilavuz_id uuid;
  v_eskiyen int;
begin
  if urun is null or urun !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'urunSlug geçersiz.'; end if;
  if onaylayan is null or btrim(onaylayan) = '' then
    raise exception 'Üretici onayı olmadan yayın yok: onaylayan gerekli.';
  end if;

  perform 1 from products where slug = urun for update;

  select m.id into v_kilavuz_id
    from manuals m join products p on p.id = m.product_id
    where p.slug = urun and m.locale = dil and m.revision = revizyon and m.status = 'draft';
  if v_kilavuz_id is null then
    raise exception 'Taslak kılavuz bulunamadı (önce aktarın) ya da zaten yayında.';
  end if;
  if not exists (select 1 from manual_chunks c where c.manual_id = v_kilavuz_id) then
    raise exception 'Kılavuzda parça yok; boş kılavuz yayınlanamaz.';
  end if;

  insert into approvals (manual_id, approved_by, note)
    values (v_kilavuz_id, onaylayan, nullif(not_, ''));

  update manuals set status = 'superseded'
    where status = 'published' and locale = dil
      and product_id = (select id from products where slug = urun)
      and revision <> revizyon;
  get diagnostics v_eskiyen = row_count;

  update manuals set status = 'published' where id = v_kilavuz_id;
  update products set status = 'published' where slug = urun;

  return jsonb_build_object('kilavuz_id', v_kilavuz_id, 'eskiyen', v_eskiyen);
end;
$$;

-- Eski sürüm olarak geri yükleme (yedek içe alma): onay kaydı + 'superseded' TEK işlemde (yarım kalırsa taslakta onay kalmaz).
-- Hedefteki yayına dokunmaz. Yalnızca service_role.
create or replace function public.kilavuz_eskit(urun text, dil text, revizyon text, onaylayan text, not_ text default null)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_kilavuz_id uuid;
begin
  if urun is null or urun !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'urunSlug geçersiz.'; end if;
  if onaylayan is null or btrim(onaylayan) = '' then
    raise exception 'Üretici onayı olmadan kayıt yok: onaylayan gerekli.';
  end if;
  perform 1 from products where slug = urun for update;
  select m.id into v_kilavuz_id
    from manuals m join products p on p.id = m.product_id
    where p.slug = urun and m.locale = dil and m.revision = revizyon and m.status = 'draft';
  if v_kilavuz_id is null then
    raise exception 'Taslak kılavuz bulunamadı (önce aktarın) ya da zaten yayında/eskimiş.';
  end if;
  if not exists (select 1 from manual_chunks c where c.manual_id = v_kilavuz_id) then
    raise exception 'Kılavuzda parça yok; boş kılavuz kaydedilemez.';
  end if;
  insert into approvals (manual_id, approved_by, note) values (v_kilavuz_id, onaylayan, nullif(not_, ''));
  update manuals set status = 'superseded' where id = v_kilavuz_id;
  return jsonb_build_object('kilavuz_id', v_kilavuz_id);
end;
$$;

revoke execute on function public.kilavuz_eskit(text, text, text, text, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.kilavuz_eskit(text, text, text, text, text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.kilavuz_eskit(text, text, text, text, text) from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.kilavuz_eskit(text, text, text, text, text) to service_role;
  end if;
end $$;
