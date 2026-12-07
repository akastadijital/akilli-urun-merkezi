-- B (masaüstü yönetim paneli): "Gelişim" ekranı, depodaki migration'larla veritabanında uygulananları karşılaştırır.
-- Yalnızca OKUR: supabase_migrations.schema_migrations içindeki adları döner; tablo yoksa (yerel/PGlite) boş küme.
-- security definer + search_path boş + yalnızca service_role çağırabilir.
create or replace function public.uygulanan_migrationlar()
returns setof text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then
    return;
  end if;
  return query execute 'select name::text from supabase_migrations.schema_migrations';
end;
$$;

revoke execute on function public.uygulanan_migrationlar() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.uygulanan_migrationlar() from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.uygulanan_migrationlar() to service_role;
  end if;
end $$;
