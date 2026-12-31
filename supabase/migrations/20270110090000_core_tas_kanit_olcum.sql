-- Sahip: A. Taş showroom'u: ihracatçının bildirdiği bilginin kanıtı, stok ve fiyatın doğrulama tarihi, anonim sayım
-- (denetim 2026-12-31, bulgu 6, 7, 8). Kural veritabanında: panel, yedek yükleme ve elle yazılan SQL aynı kapıdan geçer.
--  1) stone_evidence: kim bildirdi, nasıl, hangi gün, nerede duruyor ('full'); yalnız stok ya da "hâlâ geçerli" bilgisi için
--     kısa kaynak ve gün yeter ('stock'). Kayıt değişmez, silinmez. Bir kayıt birçok plakada kullanılabilir (aynı liste).
--  2) Plaka yayına çıkarken ve yayındaki plakanın adı, lotu, ölçüsü, türü, yüzeyi, fiyatı ya da fotoğrafı değişirken yeni bir
--     'full' kayıt, stok değişirken yeni bir kayıt ister. "Yeni" = o plakanın şimdiki kaydından farklı ve ondan eski tarihli değil.
--  3) price_verified_on / stock_verified_on kanıtın gününden hesaplanır, elle yazılamaz. Eski kayıtlarda BOŞ kalır:
--     tarih uydurulmaz; boş = bilinmiyor = eski (alıcıya sayı ve fiyat gösterilmez, "sorun" yazar).
--  4) stone_events: plaka sayfası, teklif özeti, WhatsApp / e-posta dokunuşu. Kişisel veri, ölçü, mesaj, ülke ve IP yok; 13 ay.
-- Var olan plakalar olduğu gibi kalır (yayındakiler yayında); kanıtsız kayıt sonraki değişiklikte kanıt ister.
-- Geri alma: drop trigger tas_plaka_kaniti on stone_slabs; drop function tas_plaka_kaniti(), tas_olcum_ozeti(uuid, date, date),
--   tas_olcum_siniri(), tas_kanit_denetle(), tas_kanit_metni(uuid) cascade;
--   alter table stone_slabs drop column evidence_id, drop column price_evidence_id, drop column stock_evidence_id,
--   drop column price_verified_on, drop column stock_verified_on; drop table stone_events, stone_evidence;
--   grant select on stone_slabs to anon, authenticated; tas_degisiklik_kaydet eski tanımı 20270104090000,
--   eski_kayitlari_sil eski tanımı 20270106090000 dosyasında. (Kanıt kayıtları silinir: önce yedek alın.)

create table if not exists public.stone_evidence (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.stone_companies(id) on delete restrict,
  kind text not null check (kind in ('full', 'stock')),
  informant text check (length(btrim(informant)) between 3 and 120),
  -- src/lib/onay-kaniti.ts KANIT_YOLLARI ile aynı (tests/db/tas-kanit.test.ts denetler)
  channel text check (channel in ('E-posta', 'İmzalı belge', 'WhatsApp yazışması', 'Toplantı', 'Telefon')),
  stated_on date not null,
  place text not null check (length(btrim(place)) between 3 and 500),
  created_at timestamptz not null default now(),
  constraint stone_evidence_tam check (kind = 'stock' or (informant is not null and channel is not null and length(btrim(place)) >= 10))
);
create index if not exists stone_evidence_firma_idx on public.stone_evidence (company_id, created_at desc);

alter table public.stone_slabs add column if not exists evidence_id uuid references public.stone_evidence(id);
alter table public.stone_slabs add column if not exists price_evidence_id uuid references public.stone_evidence(id);
alter table public.stone_slabs add column if not exists stock_evidence_id uuid references public.stone_evidence(id);
alter table public.stone_slabs add column if not exists price_verified_on date;
alter table public.stone_slabs add column if not exists stock_verified_on date;

create or replace function public.tas_kanit_denetle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'taş kanıt kaydı değişmez ve silinmez';
  end if;
  if new.stated_on > (now() at time zone 'Europe/Istanbul')::date then
    raise exception 'kanıt tarihi gelecekte olamaz';
  end if;
  return new;
end;
$$;
drop trigger if exists tas_kanit_denetle on public.stone_evidence;
create trigger tas_kanit_denetle before insert or update or delete on public.stone_evidence
  for each row execute function public.tas_kanit_denetle();
drop trigger if exists tas_kanit_bosaltilamaz on public.stone_evidence;
create trigger tas_kanit_bosaltilamaz before truncate on public.stone_evidence
  for each statement execute function public.tas_kanit_denetle();

create or replace function public.tas_plaka_kaniti()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ilk boolean := tg_op = 'INSERT';
  v_yayin boolean;
  v_icerik boolean;
  v_fiyat boolean;
  v_stok boolean;
  v_eski public.stone_slabs;
  v_tam public.stone_evidence;
  v_fiyat_k public.stone_evidence;
  v_stok_k public.stone_evidence;
begin
  if not v_ilk then
    v_eski := old;
    if (old.evidence_id is not null and new.evidence_id is null) or (old.price_evidence_id is not null and new.price_evidence_id is null)
       or (old.stock_evidence_id is not null and new.stock_evidence_id is null) then
      raise exception 'plakanın kanıtı kaldırılamaz' using errcode = 'P0001', hint = 'kanit';
    end if;
  end if;
  select * into v_tam from public.stone_evidence where id = new.evidence_id;
  select * into v_fiyat_k from public.stone_evidence where id = new.price_evidence_id;
  select * into v_stok_k from public.stone_evidence where id = new.stock_evidence_id;
  if v_tam.company_id <> new.company_id or v_fiyat_k.company_id <> new.company_id or v_stok_k.company_id <> new.company_id then
    raise exception 'kanıt başka bir firmanın' using hint = 'kanit';
  end if;
  if v_tam.kind = 'stock' then
    raise exception 'plaka bilgisi için kısa kaynak yetmez: kim, nasıl, ne zaman, nerede' using hint = 'kanit';
  end if;
  -- Elle yazılan tarih geçersizdir: tarih kanıtın günüdür.
  new.price_verified_on := v_fiyat_k.stated_on;
  new.stock_verified_on := v_stok_k.stated_on;
  if new.status <> 'published' then
    return new;
  end if;

  v_yayin := v_ilk or v_eski.status <> 'published';
  v_fiyat := v_yayin or new.m2_cents is distinct from v_eski.m2_cents;
  v_stok := v_yayin or new.stock is distinct from v_eski.stock;
  v_icerik := v_fiyat
    or (new.name_tr, new.name_en, new.name_ar, new.lot, new.kind, new.finish, new.width_cm, new.height_cm, new.thickness_mm, new.photo_url, new.photo_small_url)
       is distinct from
       (v_eski.name_tr, v_eski.name_en, v_eski.name_ar, v_eski.lot, v_eski.kind, v_eski.finish, v_eski.width_cm, v_eski.height_cm, v_eski.thickness_mm, v_eski.photo_url, v_eski.photo_small_url);

  if v_icerik and (new.evidence_id is null or (not v_ilk and new.evidence_id is not distinct from v_eski.evidence_id)) then
    raise exception 'yayındaki plakanın bilgisi ihracatçının yeni kanıtı olmadan yazılamaz' using hint = 'kanit';
  end if;
  -- Yayına çıkarken fiyatın dayanağı 'full' kayıttır (yukarıda zorunlu); son "hâlâ geçerli" bilgisi kısa kaynak olabilir (yedekten dönen plaka).
  if v_fiyat and new.m2_cents is not null
     and (new.price_evidence_id is null or (not v_yayin and v_fiyat_k.kind <> 'full') or (not v_ilk and new.price_evidence_id is not distinct from v_eski.price_evidence_id)) then
    raise exception 'fiyat ihracatçının yeni kanıtı olmadan yazılamaz' using hint = 'kanit';
  end if;
  if v_stok and (new.stock_evidence_id is null or (not v_ilk and new.stock_evidence_id is not distinct from v_eski.stock_evidence_id)) then
    raise exception 'stok, kaynağı olmadan yazılamaz' using hint = 'kanit';
  end if;
  -- Eski listeyle yeni bilgi ezilmesin.
  if not v_ilk and (
       v_tam.stated_on < (select e.stated_on from public.stone_evidence e where e.id = v_eski.evidence_id)
    or v_fiyat_k.stated_on < v_eski.price_verified_on or v_stok_k.stated_on < v_eski.stock_verified_on) then
    raise exception 'kanıt, plakanın şimdiki kanıtından eski tarihli' using hint = 'kanit';
  end if;
  return new;
end;
$$;
drop trigger if exists tas_plaka_kaniti on public.stone_slabs;
create trigger tas_plaka_kaniti before insert or update on public.stone_slabs
  for each row execute function public.tas_plaka_kaniti();

-- Değişiklik kaydında kanıtın numarası değil kendisi okunur.
create or replace function public.tas_kanit_metni(p_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select concat_ws(' · ', informant, channel, to_char(stated_on, 'YYYY-MM-DD'), place) from public.stone_evidence where id = p_id;
$$;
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
  k text;
begin
  select coalesce(jsonb_object_agg(a.ad, jsonb_build_array(v_eski -> a.ad, v_yeni -> a.ad)), '{}'::jsonb) into v_fark
    from jsonb_object_keys(v_satir) as a(ad)
   where a.ad not in ('id', 'created_at', 'company_id')
     and (v_eski -> a.ad) is distinct from (v_yeni -> a.ad)
     and (tg_op = 'UPDATE' or (v_satir -> a.ad) not in ('null', '""'));
  if v_fark = '{}'::jsonb then
    return null;
  end if;
  foreach k in array array['evidence_id', 'price_evidence_id', 'stock_evidence_id'] loop
    if v_fark ? k then
      v_fark := jsonb_set(v_fark, array[k],
        jsonb_build_array(public.tas_kanit_metni((v_eski ->> k)::uuid), public.tas_kanit_metni((v_yeni ->> k)::uuid)));
    end if;
  end loop;
  if tg_table_name = 'stone_companies' then
    v_ad := v_satir ->> 'name';
  else
    -- Kanıt kaydında ad ve lot yoktur: yalnız firma adı yazılır.
    select concat_ws(' · ', c.name, v_satir ->> 'name_tr', v_satir ->> 'lot') into v_ad
      from public.stone_companies c where c.id = (v_satir ->> 'company_id')::uuid;
  end if;
  insert into public.change_log (actor, action, entity, record, changes)
  values (public.degisiklik_yapan(), lower(tg_op), tg_table_name, coalesce(v_ad, ''), v_fark);
  return null;
end;
$$;
drop trigger if exists degisiklik_kaydi on public.stone_evidence;
create trigger degisiklik_kaydi after insert on public.stone_evidence
  for each row execute function public.tas_degisiklik_kaydet();

-- Anonim sayım
create table if not exists public.stone_events (
  id bigint generated always as identity primary key,
  slab_id uuid not null references public.stone_slabs(id) on delete cascade,
  event text not null check (event in ('open', 'summary', 'whatsapp', 'email')),
  locale text not null check (locale in ('tr', 'en', 'ar')),
  session_id text not null check (session_id ~ '^[A-Za-z0-9-]{8,64}$'),
  created_at timestamptz not null default now()
);
create index if not exists stone_events_plaka_idx on public.stone_events (slab_id, created_at);
create index if not exists stone_events_oturum_idx on public.stone_events (session_id, created_at);
create index if not exists stone_events_zaman_idx on public.stone_events (created_at);

-- Kalıcı ikinci hız sınırı (ilki uç noktada, bellekte): oturum başına saatte 100 olay; fazlası sessizce yazılmaz.
create or replace function public.tas_olcum_siniri()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.stone_events where session_id = new.session_id and created_at > now() - interval '1 hour') >= 100 then
    return null;
  end if;
  return new;
end;
$$;
drop trigger if exists tas_olcum_siniri on public.stone_events;
create trigger tas_olcum_siniri before insert on public.stone_events
  for each row execute function public.tas_olcum_siniri();

-- Dönem özeti: iki uç gün de dahil, Türkiye saati. code boş satır firmanın toplamıdır (aynı oturum iki plakada bir kez sayılır).
create or replace function public.tas_olcum_ozeti(p_firma uuid, p_bas date, p_bit date)
returns table (code text, event text, adet bigint, oturum bigint)
language sql
stable
set search_path = ''
as $$
  select s.code, e.event, count(*), count(distinct e.session_id)
    from public.stone_events e join public.stone_slabs s on s.id = e.slab_id
   where s.company_id = p_firma
     and e.created_at >= p_bas::timestamp at time zone 'Europe/Istanbul'
     and e.created_at < (p_bit + 1)::timestamp at time zone 'Europe/Istanbul'
   group by s.code, e.event
  union all
  select null, e.event, count(*), count(distinct e.session_id)
    from public.stone_events e join public.stone_slabs s on s.id = e.slab_id
   where s.company_id = p_firma
     and e.created_at >= p_bas::timestamp at time zone 'Europe/Istanbul'
     and e.created_at < (p_bit + 1)::timestamp at time zone 'Europe/Istanbul'
   group by e.event;
$$;

-- Saklama süresi (20270106090000) taş sayımını da kapsar: 13 ay, ay başlarında.
create or replace function public.eski_kayitlari_sil()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ay timestamp := date_trunc('month', now() at time zone 'Europe/Istanbul');
  v_olcum timestamptz := (v_ay - interval '12 months') at time zone 'Europe/Istanbul';
  v_ilgi timestamptz := (v_ay - interval '23 months') at time zone 'Europe/Istanbul';
  n_olcum bigint;
  n_sohbet bigint;
  n_ilgi bigint;
  n_talep bigint;
  n_tas bigint;
begin
  delete from public.analytics_events where created_at < v_olcum;
  get diagnostics n_olcum = row_count;
  delete from public.chat_logs where created_at < v_olcum;
  get diagnostics n_sohbet = row_count;
  delete from public.leads where created_at < v_ilgi;
  get diagnostics n_ilgi = row_count;
  delete from public.requests where closed_at < now() - interval '24 months' and file_path is null;
  get diagnostics n_talep = row_count;
  delete from public.stone_events where created_at < v_olcum;
  get diagnostics n_tas = row_count;
  return jsonb_build_object('olcum', n_olcum, 'sohbet', n_sohbet, 'ilgi', n_ilgi, 'talep', n_talep, 'tas', n_tas);
end;
$$;

alter table public.stone_evidence enable row level security;
alter table public.stone_events enable row level security;
revoke all on table public.stone_evidence, public.stone_events from public;
revoke execute on function public.tas_kanit_denetle(), public.tas_plaka_kaniti(), public.tas_kanit_metni(uuid),
  public.tas_olcum_siniri(), public.tas_olcum_ozeti(uuid, date, date), public.tas_degisiklik_kaydet(), public.eski_kayitlari_sil() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.stone_evidence, public.stone_events from anon, authenticated;
    revoke execute on function public.tas_kanit_denetle(), public.tas_plaka_kaniti(), public.tas_kanit_metni(uuid),
      public.tas_olcum_siniri(), public.tas_olcum_ozeti(uuid, date, date), public.tas_degisiklik_kaydet(), public.eski_kayitlari_sil() from anon, authenticated;
    -- Alıcı kanıtın numarasını da görmez. Yeni sütun anon'a kendiliğinden açılmaz; buraya bilerek eklenir.
    revoke select on table public.stone_slabs from anon, authenticated;
    grant select (id, company_id, code, name_tr, name_en, name_ar, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents,
      bookmatch, photo_url, photo_small_url, status, created_at, price_verified_on, stock_verified_on) on table public.stone_slabs to anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on table public.stone_evidence, public.stone_events from service_role;
    grant select, insert on table public.stone_evidence, public.stone_events to service_role;
    grant execute on function public.tas_olcum_ozeti(uuid, date, date), public.tas_kanit_metni(uuid), public.eski_kayitlari_sil() to service_role;
  end if;
end $$;
