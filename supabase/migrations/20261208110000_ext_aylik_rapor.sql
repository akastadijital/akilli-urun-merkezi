-- B (ölçüm): firma bazlı dönem raporu (aylık rapor, pilot dönem sonu raporu). /admin/rapor bunu servis rolüyle çağırır.
-- Yalnızca SAYI ve konu özeti döner: oturum kimliği, soru metni, kişisel veri yok. Sohbet verisi yalnızca A'nın
-- v_chat_ozet görünümünden okunur (sözleşme). security invoker + yalnızca service_role çağırabilir.
create or replace function public.rapor_ozet(firma text, baslangic timestamptz, bitis timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with f as (
    select id, slug, name from companies where slug = firma
  ),
  u as (
    select p.id, p.slug, p.name, p.model from products p join f on f.id = p.company_id where p.status = 'published'
  ),
  olay as (
    select e.* from analytics_events e
    where e.product_id in (select id from u) and e.created_at >= baslangic and e.created_at < bitis
  ),
  oturum as (
    select product_id, session_id,
      bool_or(event = 'open') o, bool_or(event = 'pdf_download') p, bool_or(event = 'chat_question') q,
      bool_or(event = 'chat_escalation') h, bool_or(event = 'view_3d') v, bool_or(event = 'view_ar') a,
      bool_or(event = 'quote_click') t
    from olay group by product_id, session_id
  ),
  sohbet as (
    select c.* from v_chat_ozet c
    where c.product_id in (select id from u) and c.created_at >= baslangic and c.created_at < bitis
  )
  select case when not exists (select 1 from f) then null else jsonb_build_object(
    'firma', (select jsonb_build_object('slug', slug, 'ad', name) from f),
    'urunler', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug', u.slug, 'ad', u.name, 'model', u.model,
        'acilis', (select count(*) from oturum s where s.product_id = u.id and s.o),
        'pdf', (select count(*) from oturum s where s.product_id = u.id and s.p),
        'soru_oturum', (select count(*) from oturum s where s.product_id = u.id and s.q),
        'aktarim_oturum', (select count(*) from oturum s where s.product_id = u.id and s.h),
        'goruntu_3d', (select count(*) from oturum s where s.product_id = u.id and s.v),
        'ar', (select count(*) from oturum s where s.product_id = u.id and s.a),
        'teklif', (select count(*) from oturum s where s.product_id = u.id and s.t)
      ) order by u.slug) from u), '[]'::jsonb),
    'ulkeler', coalesce((
      select jsonb_agg(jsonb_build_object('ulke', ulke, 'oturum', n) order by n desc, ulke)
      from (select coalesce(country, '??') ulke, count(distinct session_id) n from olay where event = 'open' group by 1) x
    ), '[]'::jsonb),
    'diller', coalesce((
      select jsonb_agg(jsonb_build_object('dil', dil, 'oturum', n) order by n desc, dil)
      from (select coalesce(locale, '??') dil, count(distinct session_id) n from olay where event = 'open' group by 1) x
    ), '[]'::jsonb),
    'sohbet', (select jsonb_build_object(
      'soru', count(*),
      'kaynakli', count(*) filter (where grounded),
      'aktarim', count(*) filter (where handoff),
      'riskli', count(*) filter (where risk),
      'yabanci_dil', count(*) filter (where locale is distinct from 'tr')
    ) from sohbet),
    'konular', coalesce((
      select jsonb_agg(jsonb_build_object('konu', topic, 'soru', n) order by n desc, topic)
      from (select topic, count(*) n from sohbet where topic is not null group by topic order by n desc, topic limit 5) x
    ), '[]'::jsonb),
    'aktarim_konulari', coalesce((
      select jsonb_agg(jsonb_build_object('konu', topic, 'soru', n) order by n desc, topic)
      from (select topic, count(*) n from sohbet where handoff and topic is not null group by topic order by n desc, topic limit 3) x
    ), '[]'::jsonb),
    'kilavuzlar', coalesce((
      select jsonb_agg(jsonb_build_object('urun', u.slug, 'dil', m.locale, 'revizyon', m.revision,
        'yayin', m.published_at, 'durum', m.status) order by u.slug, m.locale, m.published_at desc nulls last)
      from manuals m join u on u.id = m.product_id where m.status in ('published', 'superseded')
    ), '[]'::jsonb)
  ) end;
$$;

revoke execute on function public.rapor_ozet(text, timestamptz, timestamptz) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.rapor_ozet(text, timestamptz, timestamptz) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rapor_ozet(text, timestamptz, timestamptz) to service_role;
  end if;
end $$;
