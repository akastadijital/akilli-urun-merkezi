-- Sahip: A. Kılavuz çevirisinin terim listesi: makinenin ve parçalarının hedef dildeki adı kılavuz + dil başına bir kez belirlenir,
-- bütün bölümler aynı adı kullanır. Yalnızca service_role; anon/authenticated göremez.
-- Geri alma: drop table translation_terms.
create table if not exists public.translation_terms (
  manual_id uuid not null references public.manuals(id) on delete cascade,
  locale text not null check (locale in ('tr', 'en', 'de', 'fr', 'it', 'es', 'ar')),
  -- [{"kaynak","hedef"}]
  terms jsonb not null check (jsonb_typeof(terms) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (manual_id, locale)
);
alter table public.translation_terms enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.translation_terms from anon, authenticated;
    grant select, insert, update, delete on table public.translation_terms to service_role;
  end if;
end $$;
comment on table public.translation_terms is 'Kılavuz çevirisinin terim listesi (panel); çeviri bitince de kalır.';
