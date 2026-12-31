-- Sahip: A. Saklama süresi (güvenlik denetimi 2026-12-31, bulgu 6). Süresi geçen kayıtlar her gece silinir.
--  * Ölçüm (analytics_events) ve sohbet (chat_logs): en çok 13 ay. İlgi (leads): en çok 24 ay.
--    Ay başlarında bütün ay silinir: rapor ve karne yarım kalmış bir ayı eksik sayıyla göstermesin.
--  * Talep (requests): kapandıktan 24 ay sonra. Açık talep silinmez. PDF ekli istek silinmez (dosya depoda, SQL silemez).
--  * Süreler src/lib/saklama.ts ve gizlilik metniyle (src/lib/gizlilik.ts) aynı olmalı; tests/db/saklama.test.ts denetler.
-- Geri alma: select cron.unschedule('saklama-suresi'); drop function eski_kayitlari_sil(); (silinen kayıt geri gelmez)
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
begin
  delete from public.analytics_events where created_at < v_olcum;
  get diagnostics n_olcum = row_count;
  delete from public.chat_logs where created_at < v_olcum;
  get diagnostics n_sohbet = row_count;
  delete from public.leads where created_at < v_ilgi;
  get diagnostics n_ilgi = row_count;
  delete from public.requests where closed_at < now() - interval '24 months' and file_path is null;
  get diagnostics n_talep = row_count;
  return jsonb_build_object('olcum', n_olcum, 'sohbet', n_sohbet, 'ilgi', n_ilgi, 'talep', n_talep);
end;
$$;

revoke execute on function public.eski_kayitlari_sil() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.eski_kayitlari_sil() from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.eski_kayitlari_sil() to service_role;
  end if;
  -- Her gece 03.23 UTC. pg_cron Supabase'de vardır; olmayan yerde (yerel test) zamanlanmaz, supabase/denetim.sql bunu söyler.
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $c$select cron.schedule('saklama-suresi', '23 3 * * *', 'select public.eski_kayitlari_sil()')$c$;
  end if;
end $$;
