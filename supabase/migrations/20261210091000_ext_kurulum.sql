-- Firma kur sihirbazı (panel): kurulum taslağı tablosu + Storage kovaları. Yalnızca service_role erişir.
-- kurulum_taslagi: firma başına bir taslak; RLS açık, politika yok; guncelleme iyimser kilit için kullanılır.

create table if not exists public.kurulum_taslagi (
  id uuid primary key default gen_random_uuid(),
  firma_slug text unique not null,
  adim int not null check (adim between 1 and 8),
  veri jsonb not null,
  guncelleme timestamptz not null default now()
);
alter table public.kurulum_taslagi enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.kurulum_taslagi from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.kurulum_taslagi from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on public.kurulum_taslagi to service_role;
  end if;
end
$$;

-- Storage kovaları: kaynak (özel, müşteri aslı), yayin (açık, sayfada kullanılan dosyalar).
-- Storage şeması yoksa (PGlite, yerel test) atlanır. Politika yok: yalnızca service_role yazar.
do $$
begin
  if to_regnamespace('storage') is not null and to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('kaynak', 'kaynak', false) on conflict (id) do nothing;
    insert into storage.buckets (id, name, public) values ('yayin', 'yayin', true) on conflict (id) do nothing;
    if exists (select 1 from information_schema.columns
               where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit')
       and exists (select 1 from information_schema.columns
               where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
      update storage.buckets
         set file_size_limit = 52428800,
             allowed_mime_types = array['application/pdf','image/png','image/jpeg','image/webp','image/svg+xml']
       where id in ('kaynak', 'yayin');
    end if;
  end if;
end
$$;
