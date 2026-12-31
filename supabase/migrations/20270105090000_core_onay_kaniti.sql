-- Sahip: A. Onay kaydı (güvenlik denetimi 2026-12-31, bulgu 5 ve 7).
--  * Süresi dolmuş onay bağlantısı onaylayanın adını, unvanını ve notunu vermez; karar ve zamanı kalır.
--  * Yalnız 3D yayınında onay bağlantısı yoktur: onayın kanıtı zorunlu, onay kaydına yazılır.
--    (Kılavuzda kanıt approvals.note'a yazılır, sütun değişmez; kural src/lib/onay-kaniti.ts.)
-- Geri alma: onay_istegi_oku eski tanımı 20261223090000, yalniz_3d_yayinla eski tanımı 20261231090000 dosyasında;
--   drop function yalniz_3d_yayinla(text, text, text, text); alter table showroom_approvals drop column note;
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
      'zaman', r.decided_at,
      'ad', case when r.expires_at > now() then r.decided_by end,
      'unvan', case when r.expires_at > now() then r.decided_title end,
      'not', case when r.expires_at > now() then r.decision_note end) end,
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

alter table public.showroom_approvals add column if not exists note text check (char_length(note) <= 1000);

drop function if exists public.yalniz_3d_yayinla(text, text, text);
create or replace function public.yalniz_3d_yayinla(firma text, urun text, onaylayan text, kanit text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_urun uuid;
begin
  if kanit is null or char_length(btrim(kanit)) < 10 then
    raise exception 'Onayın kanıtını yazın.';
  end if;
  select p.id into v_urun
    from public.products p join public.companies c on c.id = p.company_id
   where p.slug = urun and c.slug = firma and p.status = 'draft' and p.demo_until is null
     and p.model_3d_url is not null
     and (c.service_whatsapp is not null or c.service_email is not null)
     for update of p;
  if v_urun is null then
    raise exception 'Ürün taslak değil, 3D modeli yok ya da firmanın servis iletişimi eksik.';
  end if;
  insert into public.showroom_approvals (product_id, approved_by, note) values (v_urun, onaylayan, btrim(kanit));
  update public.products set status = 'published' where id = v_urun;
end;
$$;

revoke execute on function public.onay_istegi_oku(text) from public;
revoke execute on function public.yalniz_3d_yayinla(text, text, text, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.onay_istegi_oku(text) from anon, authenticated;
    revoke execute on function public.yalniz_3d_yayinla(text, text, text, text) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.onay_istegi_oku(text) to service_role;
    grant execute on function public.yalniz_3d_yayinla(text, text, text, text) to service_role;
  end if;
end $$;
