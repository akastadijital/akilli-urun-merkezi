-- A (çekirdek): Supabase Security Advisor uyarılarını kapatır. Her adım korumalı; temiz veya farklı bir projede de çalışır.

-- 1) Supabase'in "Enable RLS on new tables automatically" seçeneği public.rls_auto_enable() adlı bir
--    SECURITY DEFINER fonksiyonu ekler. Event trigger olarak çalışır; internetten (API/RPC) çağrılabilmemeli.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 2) pgvector uzantısı public yerine extensions şemasında olmalı (Supabase önerisi).
--    Mevcut kolon ve indeks etkilenmez; tür adı search_path üzerinden (extensions dahil) çözülür.
create schema if not exists extensions;
do $$
begin
  if exists (
    select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'vector' and n.nspname = 'public'
  ) then
    alter extension vector set schema extensions;
  end if;
end $$;
