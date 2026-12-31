-- Sahip: A. Taş showroom'u: ihracatçının bildirdiği bilginin kanıtı, stok ve fiyatın doğrulama tarihi, anonim sayım
-- (denetim 2026-12-31, bulgu 6, 7, 8). Kural veritabanında: panel, yedek yükleme ve elle yazılan SQL aynı kapıdan geçer.
--  1) stone_evidence: kim bildirdi, nasıl, hangi gün, nerede duruyor ('full'); yalnız stok ya da "hâlâ geçerli" bilgisi için
--     kısa kaynak ve gün yeter ('stock'). Kayıt değişmez, silinmez. Bir kayıt birçok plakada kullanılabilir (aynı liste).
--  2) Plaka yayına çıkarken ve yayındaki plakanın adı, lotu, ölçüsü, türü, yüzeyi, fiyatı ya da fotoğrafı değişirken yeni bir
--     'full' kayıt, stok değişirken yeni bir kayıt ister. "Yeni" = plakanın son kaydından sonra girilmiş ve ondan
--     eski tarihli değil; kullanılmış kayıt aynı plakanın sonraki değişikliğinde geçmez.
--  3) price_verified_on / stock_verified_on kanıtın gününden hesaplanır, elle yazılamaz; değer kanıtsız değişirse (arşivde, taslakta)
--     tarih düşer. Eski kayıtlarda BOŞ kalır:
--     tarih uydurulmaz; boş = bilinmiyor = eski (alıcıya sayı ve fiyat gösterilmez, "sorun" yazar).
--  4) stone_events: plaka sayfası, teklif özeti, WhatsApp / e-posta dokunuşu. Kişisel veri, ölçü, mesaj, ülke ve IP yok; 13 ay.
--  5) anon stok sayısını, fiyatı ve tarihlerini tablodan okuyamaz; güncel olanı sunucu tas_guncel() ile servis anahtarıyla alır.
--  6) Panel kanıt ile plakayı tek işlemde yazar (tas_plaka_kaydet, tas_dogrula): biri yazılamazsa öteki de kalmaz.
--  7) Fiyatlı plaka yayında ya da arşivdeyken firmanın para birimi değişmez; firma ve plaka tablosu truncate edilemez.
-- Var olan plakalar olduğu gibi kalır (yayındakiler yayında); kanıtsız kayıt sonraki değişiklikte kanıt ister.
-- Geri alma: drop trigger tas_plaka_kaniti on stone_slabs; drop trigger stone_slabs_truncate_yasak on stone_slabs;
--   drop trigger tas_para_kilidi on stone_companies; drop trigger stone_companies_truncate_yasak on stone_companies;
--   drop function tas_plaka_kaydet(uuid, text, boolean, jsonb, jsonb, text[]), tas_dogrula(uuid, jsonb, boolean, boolean, jsonb),
--   tas_kanit_al(uuid, jsonb), tas_guncel(text, text), tas_para_kilidi(), tas_plaka_kaniti(), tas_olcum_ozeti(uuid, date, date),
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
  -- Giriş sırası: bir kaydın plakanın son kaydından sonra girildiğini saat hassasiyetine bağlı kalmadan söyler.
  sira bigint generated always as identity,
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
  -- Firma satırı kilitlenir: aynı anda para birimi değişirken fiyatlı plaka yayına çıkamaz (tas_para_kilidi ötekinin yazdığını görür).
  perform 1 from public.stone_companies c where c.id = new.company_id for share;
  select * into v_tam from public.stone_evidence where id = new.evidence_id;
  select * into v_fiyat_k from public.stone_evidence where id = new.price_evidence_id;
  select * into v_stok_k from public.stone_evidence where id = new.stock_evidence_id;
  if v_tam.company_id <> new.company_id or v_fiyat_k.company_id <> new.company_id or v_stok_k.company_id <> new.company_id then
    raise exception 'kanıt başka bir firmanın' using hint = 'kanit';
  end if;
  if v_tam.kind = 'stock' then
    raise exception 'plaka bilgisi için kısa kaynak yetmez: kim, nasıl, ne zaman, nerede' using hint = 'kanit';
  end if;
  -- Elle yazılan tarih geçersizdir: tarih kanıtın günüdür. Kanıtsız değişen değerin (arşiv, taslak) tarihi bilinmez.
  if v_ilk then
    new.price_verified_on := v_fiyat_k.stated_on;
    new.stock_verified_on := v_stok_k.stated_on;
  else
    new.price_verified_on := case
      when new.price_evidence_id is distinct from v_eski.price_evidence_id then v_fiyat_k.stated_on
      when new.m2_cents is not distinct from v_eski.m2_cents then v_eski.price_verified_on end;
    new.stock_verified_on := case
      when new.stock_evidence_id is distinct from v_eski.stock_evidence_id then v_stok_k.stated_on
      when new.stock = v_eski.stock then v_eski.stock_verified_on end;
  end if;
  if new.m2_cents is null then
    new.price_verified_on := null;
  end if;
  if not v_ilk then
    -- Eski listeyle yeni bilgi ezilmesin.
    if v_tam.stated_on < (select e.stated_on from public.stone_evidence e where e.id = v_eski.evidence_id)
       or v_fiyat_k.stated_on < (select e.stated_on from public.stone_evidence e where e.id = v_eski.price_evidence_id)
       or v_stok_k.stated_on < (select e.stated_on from public.stone_evidence e where e.id = v_eski.stock_evidence_id) then
      raise exception 'kanıt, plakanın şimdiki kanıtından eski tarihli' using hint = 'kanit';
    end if;
  end if;
  if new.status = 'published' then
    v_yayin := v_ilk or v_eski.status <> 'published';
    v_fiyat := v_yayin or new.m2_cents is distinct from v_eski.m2_cents;
    v_stok := v_yayin or new.stock is distinct from v_eski.stock;
    v_icerik := v_fiyat
      or (new.name_tr, new.name_en, new.name_ar, new.lot, new.kind, new.finish, new.width_cm, new.height_cm, new.thickness_mm, new.photo_url, new.photo_small_url, new.bookmatch)
         is distinct from
         (v_eski.name_tr, v_eski.name_en, v_eski.name_ar, v_eski.lot, v_eski.kind, v_eski.finish, v_eski.width_cm, v_eski.height_cm, v_eski.thickness_mm, v_eski.photo_url, v_eski.photo_small_url, v_eski.bookmatch);

    if v_icerik and (new.evidence_id is null or (not v_ilk and new.evidence_id is not distinct from v_eski.evidence_id)) then
      raise exception 'yayındaki plakanın bilgisi ihracatçının yeni kanıtı olmadan yazılamaz' using hint = 'kanit';
    end if;
    -- Kısa kaynak yalnız ilk eklemede geçer: yedekten dönen plakanın son bilgisi "hâlâ geçerli" doğrulaması olabilir.
    if v_fiyat and new.m2_cents is not null
       and (new.price_evidence_id is null or (not v_ilk and v_fiyat_k.kind <> 'full') or (not v_ilk and new.price_evidence_id is not distinct from v_eski.price_evidence_id)) then
      raise exception 'fiyat ihracatçının yeni kanıtı olmadan yazılamaz' using hint = 'kanit';
    end if;
    if v_stok and (new.stock_evidence_id is null or (not v_ilk and new.stock_evidence_id is not distinct from v_eski.stock_evidence_id)) then
      raise exception 'stok, kaynağı olmadan yazılamaz' using hint = 'kanit';
    end if;
  end if;
  if not v_ilk then
    -- Bağlanan kayıt plakanın bütün şimdiki kayıtlarından sonra girilmiş olmalı: kullanılmış kayıt geri gelemez.
    if exists (
      select 1 from public.stone_evidence y
       where ((y.id = new.evidence_id and new.evidence_id is distinct from v_eski.evidence_id)
           or (y.id = new.price_evidence_id and new.price_evidence_id is distinct from v_eski.price_evidence_id)
           or (y.id = new.stock_evidence_id and new.stock_evidence_id is distinct from v_eski.stock_evidence_id))
         and y.sira <= (select max(e.sira) from public.stone_evidence e where e.id in (v_eski.evidence_id, v_eski.price_evidence_id, v_eski.stock_evidence_id))
    ) then
      raise exception 'kayıt bu plaka için yeni bir bildirim değil: plakada kullanılmış ya da son bildirimden önce girilmiş' using hint = 'kanit';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists tas_plaka_kaniti on public.stone_slabs;
create trigger tas_plaka_kaniti before insert or update on public.stone_slabs
  for each row execute function public.tas_plaka_kaniti();

-- Fiyat sayısı aynı kalıp para birimi değişirse alıcıya yanlış fiyat gider.
create or replace function public.tas_para_kilidi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency is distinct from old.currency and exists (
    select 1 from public.stone_slabs s where s.company_id = new.id and s.status <> 'draft' and s.m2_cents is not null
  ) then
    raise exception 'fiyatlı plaka yayında ya da arşivdeyken para birimi değişmez' using hint = 'para';
  end if;
  return new;
end;
$$;
drop trigger if exists tas_para_kilidi on public.stone_companies;
create trigger tas_para_kilidi before update on public.stone_companies
  for each row execute function public.tas_para_kilidi();

drop trigger if exists stone_companies_truncate_yasak on public.stone_companies;
create trigger stone_companies_truncate_yasak before truncate on public.stone_companies
  for each statement execute function public.truncate_yasak();
drop trigger if exists stone_slabs_truncate_yasak on public.stone_slabs;
create trigger stone_slabs_truncate_yasak before truncate on public.stone_slabs
  for each statement execute function public.truncate_yasak();

-- Alıcıya gösterilebilecek stok ve fiyat: 30 gün (src/modules/tas/tazelik.ts TAZE_GUN ile aynı, test denetler). Security definer
-- değildir ve anon çağıramaz; sunucu servis anahtarıyla çağırır. Bu yüzden yayın koşulu burada açıkça yazılıdır.
create or replace function public.tas_guncel(p_firma text, p_kod text default null)
returns table (code text, stock integer, stock_verified_on date, m2_cents integer, price_verified_on date, price_stale boolean)
language sql
stable
set search_path = ''
as $$
  select s.code,
         case when t.stok then s.stock end, case when t.stok then s.stock_verified_on end,
         case when t.fiyat then s.m2_cents end, case when t.fiyat then s.price_verified_on end,
         s.m2_cents is not null and not t.fiyat
    from public.stone_slabs s
    join public.stone_companies c on c.id = s.company_id
    cross join lateral (
      select coalesce(s.stock_verified_on >= g.sinir, false) as stok, coalesce(s.price_verified_on >= g.sinir, false) as fiyat
        from (select (now() at time zone 'Europe/Istanbul')::date - 30 as sinir) g
    ) t
   where c.slug = p_firma and c.published and s.status <> 'draft' and (p_kod is null or s.code = p_kod);
$$;

-- Var olan kaydın numarası ({"id": …}) ya da yeni kayıt.
create or replace function public.tas_kanit_al(p_firma uuid, p_kanit jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := (p_kanit ->> 'id')::uuid;
begin
  if v_id is null then
    insert into public.stone_evidence (company_id, kind, informant, channel, stated_on, place)
    values (p_firma, p_kanit ->> 'kind', p_kanit ->> 'informant', p_kanit ->> 'channel', (p_kanit ->> 'stated_on')::date, p_kanit ->> 'place')
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- Plakayı kanıtıyla yazar. p_plaka'da olmayan alan (ör. fotoğraf) korunur. p_baglar: kanıtın bağlanacağı sütunlar.
create or replace function public.tas_plaka_kaydet(p_firma uuid, p_kod text, p_yeni boolean, p_plaka jsonb, p_kanit jsonb, p_baglar text[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  v public.stone_slabs;
  v_id uuid;
begin
  if coalesce(cardinality(p_baglar), 0) = 0 or not p_baglar <@ array['evidence_id', 'price_evidence_id', 'stock_evidence_id'] then
    raise exception 'kanıtın bağlanacağı alan geçersiz';
  end if;
  if not p_yeni then
    select * into v from public.stone_slabs where company_id = p_firma and code = p_kod for update;
    if not found then
      raise exception 'plaka bulunamadı';
    end if;
  end if;
  v_id := public.tas_kanit_al(p_firma, p_kanit);
  v := jsonb_populate_record(v, p_plaka || (select jsonb_object_agg(b, v_id) from unnest(p_baglar) b));
  if p_yeni then
    insert into public.stone_slabs (company_id, code, name_tr, name_en, name_ar, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents,
      bookmatch, photo_url, photo_small_url, status, evidence_id, price_evidence_id, stock_evidence_id)
    values (p_firma, p_kod, v.name_tr, v.name_en, v.name_ar, v.kind, v.finish, v.lot, v.width_cm, v.height_cm, v.thickness_mm, v.stock, v.m2_cents,
      coalesce(v.bookmatch, false), v.photo_url, v.photo_small_url, coalesce(v.status, 'draft'), v.evidence_id, v.price_evidence_id, v.stock_evidence_id);
  else
    update public.stone_slabs set
      (name_tr, name_en, name_ar, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents,
       bookmatch, photo_url, photo_small_url, status, evidence_id, price_evidence_id, stock_evidence_id)
      = (v.name_tr, v.name_en, v.name_ar, v.kind, v.finish, v.lot, v.width_cm, v.height_cm, v.thickness_mm, v.stock, v.m2_cents,
       v.bookmatch, v.photo_url, v.photo_small_url, v.status, v.evidence_id, v.price_evidence_id, v.stock_evidence_id)
     where company_id = p_firma and code = p_kod;
  end if;
end;
$$;

-- "Bugün doğrulandı": p_plakalar ekranda görülen [{code, stock, m2_cents}]. Biri değiştiyse hiçbiri yazılmaz.
create or replace function public.tas_dogrula(p_firma uuid, p_kanit jsonb, p_stok boolean, p_fiyat boolean, p_plakalar jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := public.tas_kanit_al(p_firma, p_kanit);
  n bigint;
begin
  update public.stone_slabs s
     set stock_evidence_id = case when p_stok then v_id else s.stock_evidence_id end,
         price_evidence_id = case when p_fiyat and s.m2_cents is not null then v_id else s.price_evidence_id end
    from jsonb_to_recordset(p_plakalar) as g(code text, stock integer, m2_cents integer)
   where s.company_id = p_firma and s.status = 'published' and s.code = g.code
     and s.stock = g.stock and s.m2_cents is not distinct from g.m2_cents;
  get diagnostics n = row_count;
  if n = 0 or n <> jsonb_array_length(p_plakalar) then
    raise exception 'plaka ekran açıldıktan sonra değişti' using hint = 'degisti';
  end if;
end;
$$;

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
   where a.ad not in ('id', 'created_at', 'company_id', 'sira')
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
  public.tas_olcum_siniri(), public.tas_olcum_ozeti(uuid, date, date), public.tas_degisiklik_kaydet(), public.eski_kayitlari_sil(),
  public.tas_para_kilidi(), public.tas_guncel(text, text), public.tas_kanit_al(uuid, jsonb),
  public.tas_plaka_kaydet(uuid, text, boolean, jsonb, jsonb, text[]), public.tas_dogrula(uuid, jsonb, boolean, boolean, jsonb) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.stone_evidence, public.stone_events from anon, authenticated;
    revoke execute on function public.tas_kanit_denetle(), public.tas_plaka_kaniti(), public.tas_kanit_metni(uuid),
      public.tas_olcum_siniri(), public.tas_olcum_ozeti(uuid, date, date), public.tas_degisiklik_kaydet(), public.eski_kayitlari_sil(),
  public.tas_para_kilidi(), public.tas_guncel(text, text), public.tas_kanit_al(uuid, jsonb),
  public.tas_plaka_kaydet(uuid, text, boolean, jsonb, jsonb, text[]), public.tas_dogrula(uuid, jsonb, boolean, boolean, jsonb) from anon, authenticated;
    -- Alıcı kanıtın numarasını, stok sayısını, fiyatı ve tarihlerini tablodan okuyamaz (güncel olanı tas_guncel verir). Yeni sütun anon'a kendiliğinden açılmaz; buraya bilerek eklenir.
    revoke select on table public.stone_slabs from anon, authenticated;
    grant select (id, company_id, code, name_tr, name_en, name_ar, kind, finish, lot, width_cm, height_cm, thickness_mm,
      bookmatch, photo_url, photo_small_url, status, created_at) on table public.stone_slabs to anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on table public.stone_evidence, public.stone_events from service_role;
    grant select, insert on table public.stone_evidence, public.stone_events to service_role;
    -- Supabase varsayılanı truncate'i de verir.
    revoke all on table public.stone_companies, public.stone_slabs from service_role;
    grant select, insert, update, delete on table public.stone_companies, public.stone_slabs to service_role;
    grant execute on function public.tas_guncel(text, text), public.tas_kanit_al(uuid, jsonb), public.tas_plaka_kaydet(uuid, text, boolean, jsonb, jsonb, text[]),
      public.tas_dogrula(uuid, jsonb, boolean, boolean, jsonb), public.tas_olcum_ozeti(uuid, date, date), public.tas_kanit_metni(uuid), public.eski_kayitlari_sil() to service_role;
  end if;
end $$;
