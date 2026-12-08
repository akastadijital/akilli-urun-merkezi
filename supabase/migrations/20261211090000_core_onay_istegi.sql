-- Üretici onay bağlantısı: yetkili teknisyen panele girmeden, kendisine gönderilen tek kullanımlık bağlantıdan
-- taslak kılavuzu okuyup onaylar ya da değişiklik ister. Onay, mevcut kilavuz_yayinla ile approvals'a yazılır
-- (onay kilidi ve içerik kilidi aynen geçerli).
--
-- Güvenlik:
--  * Bağlantı jetonu veritabanında YALNIZCA SHA-256 özetiyle durur (sızan yedek/log bağlantı vermez).
--  * Tek kullanımlık: karar verilince kapanır. Süreli (varsayılan 14, en çok 30 gün). Yeni bağlantı eskisini iptal eder.
--  * İçerik özeti: onay, bağlantı oluşturulduğunda okunan içerikle AYNI içeriğe verilir; taslak sonradan değiştiyse
--    onaylanamaz (üretici başka bir şeyi onaylamış olmasın).
--  * Tüm fonksiyonlar yalnızca service_role çağırır; tablo RLS'li ve anon/authenticated erişemez.

create table approval_requests (
  id uuid primary key default gen_random_uuid(),
  manual_id uuid not null references manuals(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  content_hash text not null,
  status text not null default 'open' check (status in ('open', 'approved', 'rejected', 'revoked')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz,
  decided_by text,
  decided_title text,
  decision_note text
);
create index approval_requests_manual_idx on approval_requests (manual_id, created_at desc);
alter table approval_requests enable row level security;
-- Politika yok: yalnızca service_role (RLS'yi aşar). Varsayılan yetkileri de geri al.
revoke all on table approval_requests from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table approval_requests from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table approval_requests from authenticated;
  end if;
end $$;

-- Kılavuzun onaylanacak içeriğinin özeti: parçalar, hata kodları, PDF adresi, revizyon, dil.
create or replace function public.kilavuz_icerik_ozeti(p_manual uuid)
returns text
language sql
stable
set search_path = public
as $$
  select encode(sha256(convert_to(
    coalesce((select concat_ws(E'\t', m.pdf_url, m.revision, m.locale) from manuals m where m.id = p_manual), '')
    || E'\n' ||
    coalesce((select string_agg(
        concat_ws(E'\t', coalesce(c.section_title, ''), coalesce(c.page_start::text, ''), coalesce(c.page_end::text, ''),
                  coalesce(c.part_tag, ''), c.is_risk::text, c.content),
        E'\n' order by c.page_start, c.section_title, c.content)
      from manual_chunks c where c.manual_id = p_manual), '')
    || E'\n--\n' ||
    coalesce((select string_agg(
        concat_ws(E'\t', e.code, coalesce(e.meaning, ''), coalesce(e.cause, ''), coalesce(e.solution_steps, ''),
                  coalesce(e.page::text, '')), E'\n' order by e.code)
      from error_codes e where e.manual_id = p_manual), ''),
    'utf8')), 'hex');
$$;

create or replace function public.onay_istegi_olustur(urun text, dil text, revizyon text, jeton_ozeti text, gun int default 14)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_kilavuz uuid;
  v_bitis timestamptz;
begin
  if urun is null or urun !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'urunSlug geçersiz.'; end if;
  if jeton_ozeti is null or jeton_ozeti !~ '^[0-9a-f]{64}$' then raise exception 'Jeton özeti geçersiz.'; end if;
  if gun is null or gun < 1 or gun > 30 then raise exception 'Geçerlilik 1–30 gün olmalı.'; end if;

  select m.id into v_kilavuz
    from manuals m join products p on p.id = m.product_id
    where p.slug = urun and m.locale = dil and m.revision = revizyon and m.status = 'draft';
  if v_kilavuz is null then
    raise exception 'Taslak kılavuz bulunamadı (önce aktarın) ya da zaten yayında.';
  end if;
  if not exists (select 1 from manual_chunks c where c.manual_id = v_kilavuz) then
    raise exception 'Kılavuzda parça yok; boş kılavuz onaya gönderilemez.';
  end if;

  update approval_requests set status = 'revoked', decided_at = now()
    where manual_id = v_kilavuz and status = 'open';

  v_bitis := now() + make_interval(days => gun);
  insert into approval_requests (manual_id, token_hash, content_hash, expires_at)
    values (v_kilavuz, jeton_ozeti, public.kilavuz_icerik_ozeti(v_kilavuz), v_bitis)
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'bitis', v_bitis);
end;
$$;

-- Bağlantı sayfasının okuduğu her şey: durum + kılavuz içeriği. Jeton bulunamazsa {"durum":"yok"}.
create or replace function public.onay_istegi_oku(jeton_ozeti text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  r approval_requests%rowtype;
  v_durum text;
begin
  select * into r from approval_requests a where a.token_hash = jeton_ozeti;
  if not found then return jsonb_build_object('durum', 'yok'); end if;
  v_durum := case
    when r.status = 'open' and r.expires_at <= now() then 'suresi_doldu'
    else r.status
  end;
  return jsonb_build_object(
    'durum', v_durum,
    'bitis', r.expires_at,
    'icerik_degisti', public.kilavuz_icerik_ozeti(r.manual_id) is distinct from r.content_hash,
    'karar', case when r.decided_at is null or r.status = 'revoked' then null else jsonb_build_object(
      'zaman', r.decided_at, 'ad', r.decided_by, 'unvan', r.decided_title, 'not', r.decision_note) end,
    'firma', (select jsonb_build_object('slug', c.slug, 'ad', c.name)
              from manuals m join products p on p.id = m.product_id join companies c on c.id = p.company_id
              where m.id = r.manual_id),
    'urun', (select jsonb_build_object('slug', p.slug, 'ad', p.name, 'model', p.model)
             from manuals m join products p on p.id = m.product_id where m.id = r.manual_id),
    'kilavuz', (select jsonb_build_object('dil', m.locale, 'revizyon', m.revision, 'tarih', m.published_at,
                                          'pdf', m.pdf_url, 'durum', m.status)
                from manuals m where m.id = r.manual_id),
    'parcalar', coalesce((select jsonb_agg(jsonb_build_object(
        'baslik', c.section_title, 'bas', c.page_start, 'bit', c.page_end, 'etiket', c.part_tag,
        'risk', c.is_risk, 'metin', c.content) order by c.page_start, c.section_title)
      from manual_chunks c where c.manual_id = r.manual_id), '[]'::jsonb),
    'hata_kodlari', coalesce((select jsonb_agg(jsonb_build_object('kod', e.code, 'anlam', e.meaning, 'neden', e.cause,
        'cozum', e.solution_steps, 'sayfa', e.page)
        order by e.code) from error_codes e where e.manual_id = r.manual_id), '[]'::jsonb)
  );
end;
$$;

-- Karar: 'onay' → kilavuz_yayinla (approvals kaydı orada); 'red' → not zorunlu. Kilitli satır: çift gönderim yok.
create or replace function public.onay_istegi_karar(
  jeton_ozeti text, karar text, onaylayan text, unvan text, not_ text default null, onay_metni text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  r approval_requests%rowtype;
  v_urun text;
  v_dil text;
  v_rev text;
begin
  if karar not in ('onay', 'red') then raise exception 'Karar onay ya da red olmalı.'; end if;
  select * into r from approval_requests a where a.token_hash = jeton_ozeti for update;
  if not found then raise exception 'Bağlantı geçersiz.'; end if;
  if r.status <> 'open' then raise exception 'Bu bağlantı artık geçerli değil (karar verilmiş ya da iptal edilmiş).'; end if;
  if r.expires_at <= now() then raise exception 'Bağlantının süresi dolmuş; yeni bağlantı isteyin.'; end if;
  if onaylayan is null or char_length(btrim(onaylayan)) < 2 or char_length(onaylayan) > 200 then
    raise exception 'Adınızı yazın.';
  end if;
  if unvan is null or char_length(btrim(unvan)) < 2 or char_length(unvan) > 200 then
    raise exception 'Unvanınızı yazın.';
  end if;
  if not_ is not null and char_length(not_) > 2000 then raise exception 'Not en çok 2000 karakter.'; end if;

  if karar = 'red' then
    if not_ is null or char_length(btrim(not_)) < 5 then
      raise exception 'Değişiklik isteğinizi yazın (en az 5 karakter).';
    end if;
    update approval_requests set status = 'rejected', decided_at = now(),
      decided_by = btrim(onaylayan), decided_title = btrim(unvan), decision_note = btrim(not_)
      where id = r.id;
    return jsonb_build_object('durum', 'reddedildi');
  end if;

  -- Kılavuz satırını kilitle: eşzamanlı yeniden aktarım (kilavuz_aktar önce bu satırı günceller) içerik özetini okumamızla
  -- yayınlamamız arasında parçaları değiştiremesin.
  perform 1 from manuals m where m.id = r.manual_id for update;
  if public.kilavuz_icerik_ozeti(r.manual_id) is distinct from r.content_hash then
    raise exception 'Kılavuz bu bağlantı oluşturulduktan sonra değişti; yeni bağlantı isteyin.';
  end if;
  select p.slug, m.locale, m.revision into v_urun, v_dil, v_rev
    from manuals m join products p on p.id = m.product_id where m.id = r.manual_id;
  perform public.kilavuz_yayinla(v_urun, v_dil, v_rev, coalesce(nullif(btrim(onay_metni), ''), btrim(onaylayan) || ', ' || btrim(unvan)), nullif(btrim(not_), ''));
  update approval_requests set status = 'approved', decided_at = now(),
    decided_by = btrim(onaylayan), decided_title = btrim(unvan), decision_note = nullif(btrim(not_), '')
    where id = r.id;
  return jsonb_build_object('durum', 'onaylandi');
end;
$$;

-- Panel: bu kılavuzun en son isteği (durum rozeti için). Jeton ya da özeti döndürmez.
create or replace function public.onay_istegi_durumu(urun text, dil text, revizyon text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce((
    select jsonb_build_object(
      'durum', case when a.status = 'open' and a.expires_at <= now() then 'suresi_doldu' else a.status end,
      'olusturma', a.created_at, 'bitis', a.expires_at, 'zaman', a.decided_at,
      'ad', a.decided_by, 'unvan', a.decided_title, 'not', a.decision_note)
    from approval_requests a
    join manuals m on m.id = a.manual_id
    join products p on p.id = m.product_id
    where p.slug = urun and m.locale = dil and m.revision = revizyon
    order by a.created_at desc limit 1), jsonb_build_object('durum', 'yok'));
$$;

revoke execute on function public.kilavuz_icerik_ozeti(uuid) from public;
revoke execute on function public.onay_istegi_olustur(text, text, text, text, int) from public;
revoke execute on function public.onay_istegi_oku(text) from public;
revoke execute on function public.onay_istegi_karar(text, text, text, text, text, text) from public;
revoke execute on function public.onay_istegi_durumu(text, text, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.kilavuz_icerik_ozeti(uuid) from anon;
    revoke execute on function public.onay_istegi_olustur(text, text, text, text, int) from anon;
    revoke execute on function public.onay_istegi_oku(text) from anon;
    revoke execute on function public.onay_istegi_karar(text, text, text, text, text, text) from anon;
    revoke execute on function public.onay_istegi_durumu(text, text, text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.kilavuz_icerik_ozeti(uuid) from authenticated;
    revoke execute on function public.onay_istegi_olustur(text, text, text, text, int) from authenticated;
    revoke execute on function public.onay_istegi_oku(text) from authenticated;
    revoke execute on function public.onay_istegi_karar(text, text, text, text, text, text) from authenticated;
    revoke execute on function public.onay_istegi_durumu(text, text, text) from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.kilavuz_icerik_ozeti(uuid) to service_role;
    grant execute on function public.onay_istegi_olustur(text, text, text, text, int) to service_role;
    grant execute on function public.onay_istegi_oku(text) to service_role;
    grant execute on function public.onay_istegi_karar(text, text, text, text, text, text) to service_role;
    grant execute on function public.onay_istegi_durumu(text, text, text) to service_role;
  end if;
end $$;
