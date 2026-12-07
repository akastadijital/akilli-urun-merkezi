-- B (ölçüm): /admin huni paneli için özet fonksiyonları. Yalnızca SAYI döner; oturum kimliği, ülke veya
-- satır seviyesinde veri dışarı çıkmaz. Yalnızca servis rolü (sunucu) çağırabilir; anon/authenticated çağıramaz.
-- security invoker: çağıranın RLS'i geçerli. analytics_events'te okuma politikası olmadığından servis rolü dışında
-- kimse satır göremez; fonksiyon izni kaldırılsa bile sızıntı olmaz (iki kat koruma).

-- Ürün başına, verilen aralıkta her olayı yaşamış OTURUM sayısı ve QR açılışından başlayan huni adımları.
-- Huni: acilis (open) → acilis_3d (aynı oturumda view_3d) → acilis_3d_teklif (aynı oturumda quote_click).
create or replace function public.huni_ozet(baslangic timestamptz, bitis timestamptz)
returns table (
  product_id uuid,
  acilis bigint,
  pdf_indirme bigint,
  soru bigint,
  aktarim bigint,
  goruntu_3d bigint,
  ar bigint,
  teklif bigint,
  acilis_3d bigint,
  acilis_3d_teklif bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with oturum as (
    select
      e.product_id as urun,
      e.session_id,
      bool_or(e.event = 'open') as o,
      bool_or(e.event = 'pdf_download') as p,
      bool_or(e.event = 'chat_question') as q,
      bool_or(e.event = 'chat_escalation') as h,
      bool_or(e.event = 'view_3d') as v,
      bool_or(e.event = 'view_ar') as a,
      bool_or(e.event = 'quote_click') as t
    from analytics_events e
    where e.created_at >= baslangic and e.created_at < bitis and e.product_id is not null
    group by e.product_id, e.session_id
  )
  select
    urun,
    count(*) filter (where o),
    count(*) filter (where p),
    count(*) filter (where q),
    count(*) filter (where h),
    count(*) filter (where v),
    count(*) filter (where a),
    count(*) filter (where t),
    count(*) filter (where o and v),
    count(*) filter (where o and v and t)
  from oturum
  group by urun;
$$;

-- Tüm ürünler için günlük (İstanbul saatiyle) olay başına oturum sayısı: paneldeki eğilim çizgisi.
create or replace function public.olay_gunluk(baslangic timestamptz, bitis timestamptz)
returns table (gun date, event text, oturum bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select (e.created_at at time zone 'Europe/Istanbul')::date, e.event, count(distinct e.session_id)
  from analytics_events e
  where e.created_at >= baslangic and e.created_at < bitis
  group by 1, 2;
$$;

-- İzinler: Supabase yeni fonksiyonlara varsayılan olarak anon/authenticated'a da EXECUTE verir; kaldır.
revoke execute on function public.huni_ozet(timestamptz, timestamptz) from public;
revoke execute on function public.olay_gunluk(timestamptz, timestamptz) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.huni_ozet(timestamptz, timestamptz) from anon, authenticated;
    revoke execute on function public.olay_gunluk(timestamptz, timestamptz) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.huni_ozet(timestamptz, timestamptz) to service_role;
    grant execute on function public.olay_gunluk(timestamptz, timestamptz) to service_role;
  end if;
end $$;
