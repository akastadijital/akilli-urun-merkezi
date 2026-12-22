-- Sahip: A. Kılavuz çevirisi: onaylı tr/en/de kılavuzdan 7 dile (tr, en, de, fr, it, es, ar).
--  1) manuals.source_locale / source_revision: bu kılavuz hangi kılavuzun çevirisi (boş = özgün). fr/it/es/ar her zaman çeviridir.
--  2) Çeviri yalnızca kaynağı yayındayken yayınlanır; kaynak yenilenince çevirileri de "önceki revizyon" olur (sahada eski
--     içerik güncel diye gösterilmesin; yeni revizyonun çevirisi ayrıca onaylanır).
--  3) translation_items: panelde süren çeviri işi (bölüm bölüm; kaynak metin değişmez, onaylı kılavuz kilitlidir).
--     Yalnızca service_role; anon/authenticated göremez.
--  4) onay_istegi_oku: çeviride kaynak metni de döner; bölümler kılavuz sırasıyla.
--  5) kilavuz_aktar: 7 dil; çeviride bölüm/sayfa/risk/etiket/hata kodu kaynakla birebir aynı olmalı.
-- Geri alma: drop trigger manuals_ceviri_kurallari, manuals_ceviri_eskit; drop table translation_items; drop function ceviri_degisti;
--   alter table manuals drop column source_locale, drop column source_revision; kilavuz_aktar'ı 20261212090000'dakiyle değiştir.

alter table public.manuals add column if not exists source_locale text;
alter table public.manuals add column if not exists source_revision text;
alter table public.manuals drop constraint if exists manuals_kaynak_bicim;
alter table public.manuals add constraint manuals_kaynak_bicim check (
  (source_locale is null and source_revision is null)
  or (source_locale is not null and source_revision is not null and source_locale in ('tr', 'en', 'de') and source_locale <> locale)
);
alter table public.manuals drop constraint if exists manuals_ceviri_dili;
alter table public.manuals add constraint manuals_ceviri_dili check (locale not in ('fr', 'it', 'es', 'ar') or source_locale is not null);
comment on column public.manuals.source_locale is 'Çeviriyse kaynak kılavuzun dili (tr, en, de); boş = özgün kılavuz.';
comment on column public.manuals.source_revision is 'Çeviriyse kaynak kılavuzun revizyonu.';

create or replace function public.manuals_ceviri_kurallari()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status in ('published', 'superseded')
     and (new.source_locale is distinct from old.source_locale or new.source_revision is distinct from old.source_revision) then
    raise exception 'icerik_kilidi: onaylanmis kilavuzun ceviri kaynagi degistirilemez (yeni revizyon acin)';
  end if;
  if tg_op = 'UPDATE' and old.source_locale is null and new.source_locale is not null then
    raise exception 'Bu revizyonda üreticinin özgün kılavuzu var (% / %); yerine çeviri yazılamaz.', new.locale, new.revision;
  end if;
  -- Önceden gönderilmiş onay bağlantısı sonradan onaylansa bile çeviri, üreticinin o dildeki kendi kılavuzunun yerini alamaz.
  if new.status = 'published' and new.source_locale is not null
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and exists (
       select 1 from public.manuals k
       where k.product_id = new.product_id and k.locale = new.locale and k.source_locale is null and k.status in ('published', 'superseded')
     ) then
    raise exception 'Üreticinin bu dilde (%) kendi kılavuzu var; çeviri yayınlanamaz.', new.locale;
  end if;
  if new.status = 'published' and new.source_locale is not null
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not exists (
       select 1 from public.manuals k
       where k.product_id = new.product_id and k.locale = new.source_locale and k.revision = new.source_revision
         and k.source_locale is null and k.status = 'published'
     ) then
    raise exception 'Çevirinin kaynağı (% / %) yayında değil; çeviri yayınlanamaz.', new.source_locale, new.source_revision;
  end if;
  return new;
end;
$$;

create or replace function public.manuals_ceviri_eskit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'published' and new.status = 'superseded' and new.source_locale is null then
    update public.manuals c set status = 'superseded'
      where c.product_id = new.product_id and c.source_locale = new.locale and c.source_revision = new.revision and c.status = 'published';
  end if;
  return null;
end;
$$;

drop trigger if exists manuals_ceviri_kurallari on public.manuals;
create trigger manuals_ceviri_kurallari before insert or update on public.manuals
  for each row execute function public.manuals_ceviri_kurallari();
drop trigger if exists manuals_ceviri_eskit on public.manuals;
create trigger manuals_ceviri_eskit after update of status on public.manuals
  for each row execute function public.manuals_ceviri_eskit();

create table if not exists public.translation_items (
  id uuid primary key default gen_random_uuid(),
  manual_id uuid not null references public.manuals(id) on delete cascade,
  locale text not null check (locale in ('tr', 'en', 'de', 'fr', 'it', 'es', 'ar')),
  chunk_id uuid references public.manual_chunks(id) on delete cascade,
  error_code_id uuid references public.error_codes(id) on delete cascade,
  -- Bölüm: title + content. Hata kodu: content (anlamı), cause, solution.
  title text,
  content text,
  cause text,
  solution text,
  -- auto: denetimlerden geçti; review: insan bakmalı (yayını durdurur); human: insan düzeltti/onayladı
  status text not null check (status in ('auto', 'review', 'human')),
  -- Geçmeyen satırlar: [{"kaynak","ceviri","neden"}]
  notes jsonb not null default '[]'::jsonb check (jsonb_typeof(notes) = 'array'),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(chunk_id, error_code_id) = 1),
  unique (chunk_id, locale),
  unique (error_code_id, locale)
);
create index if not exists translation_items_manual_idx on public.translation_items (manual_id, locale);
alter table public.translation_items enable row level security;

-- Çeviri değişince o çevirinin açık onay bağlantısı iptal olur: üretici düzeltilmiş cümlenin eski halini onaylayamasın.
create or replace function public.ceviri_degisti()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.translation_items%rowtype;
begin
  if tg_op = 'UPDATE' and (old.title, old.content, old.cause, old.solution) is not distinct from (new.title, new.content, new.cause, new.solution) then
    return null;
  end if;
  if tg_op = 'DELETE' then o := old; else o := new; end if;
  update public.approval_requests a set status = 'revoked', decided_at = now()
    from public.manuals c join public.manuals k on k.product_id = c.product_id and k.locale = c.source_locale and k.revision = c.source_revision
    where k.id = o.manual_id and c.locale = o.locale and c.status = 'draft' and a.manual_id = c.id and a.status = 'open';
  return null;
end;
$$;
drop trigger if exists translation_items_degisti on public.translation_items;
create trigger translation_items_degisti after insert or update or delete on public.translation_items
  for each row execute function public.ceviri_degisti();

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
  v_kaynak_dil text := nullif(paket #>> '{kilavuz,kaynakDil}', '');
  v_kaynak_rev text := nullif(paket #>> '{kilavuz,kaynakRevizyon}', '');
  v_kaynak_id  uuid;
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
  if v_dil not in ('tr', 'en', 'de', 'fr', 'it', 'es', 'ar') then raise exception 'Paket geçersiz: kilavuz.dil'; end if;
  if (v_kaynak_dil is null) <> (v_kaynak_rev is null) then
    raise exception 'Paket geçersiz: kaynakDil ve kaynakRevizyon birlikte verilmeli';
  end if;
  if v_kaynak_dil is null and v_dil not in ('tr', 'en', 'de') then
    raise exception 'Bu dildeki kılavuz yalnızca Türkçe, İngilizce ya da Almanca kılavuzun çevirisi olarak aktarılır (kaynakDil, kaynakRevizyon).';
  end if;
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

  -- Çeviri: bölüm sayısı ve sırası, sayfa, risk işareti, parça etiketi, hata kodu ve sayfası kaynaktakiyle birebir aynı olmalı.
  -- Risk sözlüğü fr/it/es/ar bilmez; işaret çeviriden türetilemez, kaynaktan gelir.
  if v_kaynak_dil is not null then
    select m.id into v_kaynak_id
      from manuals m join products p on p.id = m.product_id
      where p.slug = v_urun_slug and m.locale = v_kaynak_dil and m.revision = v_kaynak_rev and m.source_locale is null;
    if v_kaynak_id is null then
      raise exception 'Çevirinin kaynağı bulunamadı: % / %', v_kaynak_dil, v_kaynak_rev;
    end if;
    if exists (
      select 1
      from (select row_number() over (order by page_start, ord) as n, page_start, page_end, part_tag, is_risk
              from manual_chunks where manual_id = v_kaynak_id) k
      full join (select e.n, (e.v ->> 'sayfaBaslangic')::int as page_start, (e.v ->> 'sayfaBitis')::int as page_end,
                        nullif(e.v ->> 'parcaEtiketi', '') as part_tag, (e.v ->> 'risk')::boolean as is_risk
                   from jsonb_array_elements(paket -> 'parcalar') with ordinality as e(v, n)) c on c.n = k.n
      where k.n is null or c.n is null
         or k.page_start is distinct from c.page_start or k.page_end is distinct from c.page_end
         or k.part_tag is distinct from c.part_tag or k.is_risk is distinct from c.is_risk
    ) then
      raise exception 'Çeviri kaynakla uyuşmuyor: bölüm sırası, sayfa, risk işareti ve parça etiketi kaynaktakiyle aynı olmalı.';
    end if;
    if (select coalesce(string_agg(code || '@' || coalesce(page::text, ''), '|' order by code, page), '') from error_codes where manual_id = v_kaynak_id)
       is distinct from
       (select coalesce(string_agg((h.v ->> 'kod') || '@' || coalesce(h.v ->> 'sayfa', ''), '|' order by h.v ->> 'kod', (h.v ->> 'sayfa')::int), '')
          from jsonb_array_elements(case when jsonb_typeof(paket -> 'hataKodlari') = 'array' then paket -> 'hataKodlari' else '[]'::jsonb end) as h(v)) then
      raise exception 'Çeviri kaynakla uyuşmuyor: hata kodları ve sayfaları kaynaktakiyle aynı olmalı.';
    end if;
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

  insert into manuals (product_id, locale, revision, published_at, pdf_url, status, source_locale, source_revision)
    select p.id, v_dil, v_rev, v_tarih::date, coalesce(nullif(ek ->> 'pdf_url', ''), v_pdf), 'draft', v_kaynak_dil, v_kaynak_rev
    from products p where p.slug = v_urun_slug
    on conflict (product_id, locale, revision) do update
      set published_at = excluded.published_at, pdf_url = excluded.pdf_url,
          source_locale = excluded.source_locale, source_revision = excluded.source_revision;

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

-- Onay sayfası: bölümler kılavuz sırasıyla (ord); çeviride özgün metin yanında.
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
  v_kaynak uuid;
begin
  select * into r from approval_requests a where a.token_hash = jeton_ozeti;
  if not found then return jsonb_build_object('durum', 'yok'); end if;
  -- Çeviriyse kaynak kılavuz: onaylayan özgün metni yanında görür (bölüm sırası ve kodlar kilavuz_aktar'da eşitlendi).
  select k.id into v_kaynak
    from manuals m join manuals k on k.product_id = m.product_id and k.locale = m.source_locale and k.revision = m.source_revision
    where m.id = r.manual_id;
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
                                          'pdf', m.pdf_url, 'durum', m.status,
                                          'kaynakDil', m.source_locale, 'kaynakRevizyon', m.source_revision)
                from manuals m where m.id = r.manual_id),
    'parcalar', coalesce((select jsonb_agg(jsonb_build_object(
        'baslik', c.section_title, 'bas', c.page_start, 'bit', c.page_end, 'etiket', c.part_tag,
        'risk', c.is_risk, 'metin', c.content,
        'kaynak', case when k.n is null then null else jsonb_build_object('baslik', k.section_title, 'metin', k.content) end) order by c.n)
      from (select *, row_number() over (order by page_start, ord) as n from manual_chunks where manual_id = r.manual_id) c
      left join (select section_title, content, row_number() over (order by page_start, ord) as n
                   from manual_chunks where manual_id = v_kaynak) k on k.n = c.n), '[]'::jsonb),
    'hata_kodlari', coalesce((select jsonb_agg(jsonb_build_object('kod', e.code, 'anlam', e.meaning, 'neden', e.cause,
        'cozum', e.solution_steps, 'sayfa', e.page,
        'kaynak', (select concat_ws(E'\n', k.meaning, k.cause, k.solution_steps) from error_codes k
                    where k.manual_id = v_kaynak and k.code = e.code and k.page is not distinct from e.page limit 1))
        order by e.code, e.page) from error_codes e where e.manual_id = r.manual_id), '[]'::jsonb)
  );
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['manuals_ceviri_kurallari()', 'manuals_ceviri_eskit()', 'ceviri_degisti()', 'kilavuz_aktar(jsonb, jsonb)', 'onay_istegi_oku(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function public.%s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function public.%s from authenticated', f); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on public.translation_items from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on public.translation_items from authenticated; end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.kilavuz_aktar(jsonb, jsonb) to service_role;
    grant execute on function public.onay_istegi_oku(text) to service_role;
    grant select, insert, update, delete on public.translation_items to service_role;
  end if;
end $$;
