-- Veritabanı güvenlik denetimi (salt okunur). Satır dönmezse temiz.
-- Kullanım: TEST ya da CANLI Supabase projesinde SQL Editor'a dosyayı olduğu gibi yapıştırın, çalıştırın.
-- Her migration'dan sonra ve canlıya çıkışta (docs/oneriler/2026-12-11-canliya-cikis.md adım 3) koşulur.
-- Aynı sorgular CI'da PGlite üzerinde koşar (tests/db/guvenlik-denetimi.test.ts): yeni migration bir kuralı
-- bozarsa test düşer. Supabase varsayılanı: public şemasındaki yeni tablo/fonksiyon anon ve authenticated'a
-- açıktır; koruma RLS ve açık revoke ile yapılır.

-- 1. Şema denetimi
select bulgu, nesne
from (
  -- RLS kapalı tablo: anon tablonun tamamını okuyup yazabilir.
  select 'RLS kapalı tablo' as bulgu, c.relname::text as nesne
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity

  union all
  -- Security definer fonksiyon sahibinin yetkisiyle (RLS'yi atlayarak) çalışır; anon/authenticated çağıramamalı.
  select 'anon/authenticated çalıştırabilen security definer fonksiyon', p.oid::regprocedure::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))

  union all
  -- Sabit search_path'i olmayan security definer fonksiyon, çağıranın şemasındaki aynı adlı nesneyi kullanabilir.
  select 'search_path sabitlenmemiş security definer fonksiyon', p.oid::regprocedure::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) a where a like 'search_path=%')

  union all
  -- security_invoker'sız görünüm, sahibinin yetkisiyle okur: alttaki tablonun RLS'si anon için devre dışı kalır.
  select 'security_invoker olmayan, anon/authenticated okuyabilen görünüm', c.relname::text
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('v', 'm')
    and not exists (
      select 1 from unnest(coalesce(c.reloptions, '{}'::text[])) o
      where lower(o) in ('security_invoker=true', 'security_invoker=on', 'security_invoker=1')
    )
    and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))

  union all
  -- Yayında onaysız kılavuz (değişmez kural 4: üretici onayı olmadan yayın yok).
  select 'yayında onaysız kılavuz', m.id::text
  from public.manuals m
  where m.status = 'published'
    and not exists (select 1 from public.approvals a where a.manual_id = m.id)

  union all
  -- Yayındaki ürünün 3D modeli ya da parça bilgisi son üretici onayına uymuyor (tetikleyici kapatılmış olabilir).
  select 'yayında onaysız 3D içerik', p.slug
  from public.products p
  where p.status = 'published' and public.uc3d_sorun(p.id) is not null

  union all
  -- Saklama süresini aşmış kayıt: gece silmesi (eski_kayitlari_sil) çalışmıyor. İki gün pay.
  select 'saklama süresi geçmiş ölçüm kaydı', min(created_at)::text from public.analytics_events
  having min(created_at) < now() - interval '13 months 2 days'
  union all
  select 'saklama süresi geçmiş sohbet kaydı', min(created_at)::text from public.chat_logs
  having min(created_at) < now() - interval '13 months 2 days'
  union all
  select 'saklama süresi geçmiş taş sayım kaydı', min(created_at)::text from public.stone_events
  having min(created_at) < now() - interval '13 months 2 days'
  union all
  select 'saklama süresi geçmiş ilgi kaydı', min(created_at)::text from public.leads
  having min(created_at) < now() - interval '24 months 2 days'
  union all
  select 'saklama süresi geçmiş kapalı talep', min(closed_at)::text from public.requests where file_path is null
  having min(closed_at) < now() - interval '24 months 2 days'
  union all
  -- PDF ekli istek: dosyayı ve kaydı uygulama sunucusu siler (src/modules/talep/saklama.ts). Yedi gün pay.
  select 'saklama süresi geçmiş PDF ekli istek (sunucu silmiyor)', min(closed_at)::text from public.requests where file_path is not null
  having min(closed_at) < now() - interval '24 months 7 days'
) bulgular
order by bulgu, nesne;

-- @supabase: aşağısı yalnızca gerçek Supabase projesinde çalışır (storage şeması), CI'da koşmaz.
-- 2. Dosya deposu: onaysız kılavuz PDF'leri yalnızca özel "kaynak" kovasında durur.
select 'kaynak kovası herkese açık' as bulgu, id as nesne
from storage.buckets
where id = 'kaynak' and public
union all
-- Süresi geçen kayıtları silen gece işi (pg_cron). "cron.job yok" hatası da işin zamanlanmadığı anlamına gelir.
select 'saklama süresi işi zamanlanmamış', 'saklama-suresi'
where not exists (select 1 from cron.job where jobname = 'saklama-suresi' and active)
union all
-- Kaydı olmayan istek eki: uygulama sunucusu yedi günden eskisini siler (src/modules/talep/saklama.ts).
select 'kaydı olmayan istek eki', o.name
from storage.objects o
where o.bucket_id = 'kaynak' and o.name like '%/istek/%' and o.created_at < now() - interval '14 days'
  and not exists (select 1 from public.requests r where r.file_path = o.name);

-- 3. Yalnızca CANLI'da çalıştır (TEST'te satır dönmesi beklenir): yayında TEST onaylı kılavuz.
-- select 'CANLI: yayında TEST onaylı kılavuz', m.id::text from public.manuals m join public.approvals a on a.manual_id = m.id
-- where m.status = 'published' and a.approved_by like 'TEST%';
