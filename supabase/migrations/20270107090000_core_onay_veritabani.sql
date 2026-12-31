-- Sahip: A. Onay kuralları veritabanında (denetim 2026-12-31, bulgu 1, 2, 3). Kural approvals tablosunun tetikleyicisinde durur:
-- panel, komut satırının ürettiği SQL ve elle yazılan SQL aynı kapıdan geçer.
--  1) Üreticinin onay bağlantısından reddettiği içerik, üretici aynı içeriği yeni bağlantıyla kendisi onaylamadıkça yayınlanamaz.
--     İçerik revizyon adı hariç karşılaştırılır (adı değiştirmek reddi aşmaz); düzeltilen içerik serbesttir.
--  2) Onayın dayanağı: onaylanmış approval_requests kaydı (request_id) ya da notta "Kanıt: <nasıl>, <tarih>. <nerede>".
--     "Onay bağlantısıyla" yalnızca kaydı olan onaya yazılabilir. TEST onayı (adında "test") kanıtsız olabilir; üretici onayı sayılmaz.
--  3) Yedekten dönen onay asıl tarihini korur (approved_at); geri yükleme zamanı restored_at. Eski kanıtsız kayıt da döner.
-- Var olan kayıtlar silinmez; bağlantı kaydı ve asıl tarih geriye dönük yazılır (değişiklik kaydına düşer).
-- Geri alma: drop trigger approvals_kural on approvals; drop function approvals_kural(), kilavuz_reddi(uuid), kilavuz_icerik_ozeti(uuid, text);
--   kilavuz_yayinla ve kilavuz_eskit eski tanımı 20261212090000, onay_istegi_karar/durumu ve kilavuz_icerik_ozeti(uuid) 20261211090000 dosyasında.

alter table public.approvals add column if not exists request_id uuid references public.approval_requests(id);
alter table public.approvals add column if not exists restored_at timestamptz;
create index if not exists approvals_request_idx on public.approvals (request_id);

-- Var olan kayıtlar. Karar ile onay aynı işlemde yazılır: zamanları eşittir.
alter table public.approvals disable trigger approvals_degismez;
update public.approvals a set request_id = r.id
  from public.approval_requests r
 where a.request_id is null and r.manual_id = a.manual_id and r.status = 'approved' and r.decided_at = a.approved_at;
update public.approvals a
   set restored_at = a.approved_at, approved_at = x.asil::timestamptz
  from (select id, substring(note from '\[yedekten geri yüklendi; asıl onay: (\d{4}-\d\d-\d\d[T ]\d\d:\d\d[^\]]*)\]') as asil from public.approvals) x
 where x.id = a.id and x.asil is not null and a.restored_at is null and x.asil::timestamptz < a.approved_at;
alter table public.approvals enable trigger approvals_degismez;

-- Özet, verilen revizyon adıyla. Tek parametreli hali (kayıtlı istek özetleri) aynı sonucu verir.
create or replace function public.kilavuz_icerik_ozeti(p_manual uuid, p_revizyon text)
returns text
language sql
stable
set search_path = public
as $$
  select encode(sha256(convert_to(
    coalesce((select concat_ws(E'\t', m.pdf_url, p_revizyon, m.locale) from manuals m where m.id = p_manual), '')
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
create or replace function public.kilavuz_icerik_ozeti(p_manual uuid)
returns text
language sql
stable
set search_path = public
as $$
  select public.kilavuz_icerik_ozeti(p_manual, (select m.revision from manuals m where m.id = p_manual));
$$;

-- Bu içeriğin üretici tarafından reddi (aynı ürün ve dilde, hangi revizyon adıyla olursa olsun); yoksa null.
create or replace function public.kilavuz_reddi(p_manual uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object('zaman', r.decided_at, 'ad', r.decided_by, 'unvan', r.decided_title, 'not', r.decision_note, 'revizyon', rm.revision)
    from manuals m
    join manuals rm on rm.product_id = m.product_id and rm.locale = m.locale
    join approval_requests r on r.manual_id = rm.id and r.status = 'rejected'
   where m.id = p_manual and r.content_hash = public.kilavuz_icerik_ozeti(m.id, rm.revision)
   order by r.decided_at desc limit 1;
$$;

create or replace function public.approvals_kural()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kim text := lower(translate(new.approved_by, 'İIıĞğ', 'iiigg'));
  v_not text := lower(translate(coalesce(new.note, ''), 'İIıĞğ', 'iiigg'));
begin
  -- Yedekten geri yükleme: kanıt aranmaz, asıl tarih korunur. Kaynak ortamın bağlantı kaydı burada yoktur.
  if new.restored_at is not null then
    if new.approved_at is null or new.approved_at > now() then
      raise exception 'Yedekteki onay tarihi geçersiz.';
    end if;
    new.restored_at := now();
    new.request_id := null;
    return new;
  end if;

  new.approved_at := now();
  if new.request_id is not null then
    if not exists (select 1 from public.approval_requests r
                    where r.id = new.request_id and r.manual_id = new.manual_id and r.status = 'approved'
                      and r.content_hash = public.kilavuz_icerik_ozeti(new.manual_id)) then
      raise exception 'Onay bağlantısı kaydı bu kılavuzun onayı değil.';
    end if;
    return new;
  end if;

  if public.kilavuz_reddi(new.manual_id) is not null then
    raise exception 'Üretici bu içeriği reddetti; yayınlanamaz. Kılavuzu düzeltip yeni onay bağlantısı gönderin.';
  end if;
  if v_kim ~ 'onay\s+baglanti' or v_not ~ '^kanit: [^,]*onay\s+baglanti' then
    raise exception 'Onay bağlantısı kaydı yok; onay bağlantıyla verilmiş gibi yazılamaz.';
  end if;
  if v_kim !~ '\mtest\M' and coalesce(new.note, '') !~ '^Kanıt: .+, \d{4}-\d\d-\d\d\. .{10,}' then
    raise exception 'Onayın kanıtı gerekli: "Kanıt: <nasıl>, <YYYY-AA-GG>. <nerede duruyor>".';
  end if;
  return new;
end;
$$;
drop trigger if exists approvals_kural on public.approvals;
create trigger approvals_kural before insert on public.approvals
  for each row execute function public.approvals_kural();

-- İmza değişti (istek, asil_tarih): eskisi kalırsa çağrı belirsiz olur. Beş parametreli çağrılar aynen çalışır.
drop function if exists public.kilavuz_yayinla(text, text, text, text, text);
create or replace function public.kilavuz_yayinla(urun text, dil text, revizyon text, onaylayan text, not_ text default null,
                                                  istek uuid default null, asil_tarih timestamptz default null)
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

  insert into approvals (manual_id, approved_by, note, request_id, approved_at, restored_at)
    values (v_kilavuz_id, onaylayan, nullif(not_, ''), istek, coalesce(asil_tarih, now()), case when asil_tarih is not null then now() end);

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

drop function if exists public.kilavuz_eskit(text, text, text, text, text);
create or replace function public.kilavuz_eskit(urun text, dil text, revizyon text, onaylayan text, not_ text default null,
                                                asil_tarih timestamptz default null)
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
  insert into approvals (manual_id, approved_by, note, approved_at, restored_at)
    values (v_kilavuz_id, onaylayan, nullif(not_, ''), coalesce(asil_tarih, now()), case when asil_tarih is not null then now() end);
  update manuals set status = 'superseded' where id = v_kilavuz_id;
  return jsonb_build_object('kilavuz_id', v_kilavuz_id);
end;
$$;

-- Karar: istek önce 'approved' olur (aynı işlem), sonra yayın bu kayda bağlanır. Red de ürünü kilitler: aynı anda panelden yayın geçemez.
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
  if karar = 'red' and (not_ is null or char_length(btrim(not_)) < 5) then
    raise exception 'Değişiklik isteğinizi yazın (en az 5 karakter).';
  end if;

  perform 1 from products p join manuals m on m.product_id = p.id where m.id = r.manual_id for update of p;

  if karar = 'red' then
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
  update approval_requests set status = 'approved', decided_at = now(),
    decided_by = btrim(onaylayan), decided_title = btrim(unvan), decision_note = nullif(btrim(not_), '')
    where id = r.id;
  perform public.kilavuz_yayinla(v_urun, v_dil, v_rev, coalesce(nullif(btrim(onay_metni), ''), btrim(onaylayan) || ', ' || btrim(unvan)), nullif(btrim(not_), ''), r.id);
  return jsonb_build_object('durum', 'onaylandi');
end;
$$;

-- Panel: son isteğin durumu ve (varsa) şu anki içeriğin reddi. "red" anahtarı hep vardır; yoksa migration uygulanmamıştır.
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
    order by a.created_at desc limit 1), jsonb_build_object('durum', 'yok'))
    || jsonb_build_object('red', (
      select public.kilavuz_reddi(m.id) from manuals m join products p on p.id = m.product_id
       where p.slug = urun and m.locale = dil and m.revision = revizyon and m.status = 'draft'));
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'kilavuz_yayinla(text, text, text, text, text, uuid, timestamptz)', 'kilavuz_eskit(text, text, text, text, text, timestamptz)',
    'kilavuz_icerik_ozeti(uuid, text)', 'kilavuz_reddi(uuid)', 'approvals_kural()'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') and f <> 'approvals_kural()' then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;
