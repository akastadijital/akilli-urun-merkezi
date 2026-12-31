-- Sahip: A. PDF ekli isteğin saklama süresi (denetim 2026-12-31, bulgu 7). Süre öbür taleplerle aynı: kapandıktan 24 ay sonra.
--  * Storage dosyası SQL ile silinmez. Sıra: sunucu listeyi alır, dosyayı Storage API ile siler, silindiğini görür, sonra kaydı siler
--    (src/modules/talep/saklama.ts). Dosya silinemezse kayıt durur ve ertesi gün yeniden denenir: sahipsiz dosya kalmaz.
--  * Silme koşulu burada yeniden denetlenir: süresi dolmamış, açık ya da dosyasız kayıt bu yoldan silinemez.
--  * Süre src/lib/saklama.ts ve gizlilik metniyle aynı olmalı (tests/db/saklama.test.ts). Geciken silmeyi supabase/denetim.sql söyler.
-- Geri alma: drop function suresi_gecen_istekler(); drop function istek_sil(text);
create or replace function public.suresi_gecen_istekler()
returns table (no text, file_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.no, r.file_path from public.requests r
   where r.file_path is not null and r.closed_at < now() - interval '24 months'
   order by r.closed_at limit 200;
$$;

create or replace function public.istek_sil(p_no text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.requests r
   where r.no = p_no and r.file_path is not null and r.closed_at < now() - interval '24 months';
  return found;
end;
$$;

revoke execute on function public.suresi_gecen_istekler(), public.istek_sil(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.suresi_gecen_istekler(), public.istek_sil(text) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.suresi_gecen_istekler(), public.istek_sil(text) to service_role;
  end if;
end $$;
