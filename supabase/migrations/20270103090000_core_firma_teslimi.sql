-- Sahip: A. Firmaya teslim kaydı: teslim paketi ne zaman verildi ve içinde hangi kılavuz sürümleri, hangi 3D model vardı.
-- (Seri numaralı makine kaydı ayrı tablodur: deliveries.)
--  * contents: "pk-200 · TR · Rev. 1.1", "pk-200 · 3D · <dosya>" satırları. Yayındaki içerik bununla karşılaştırılır:
--    fark varsa panel "teslimden sonra değişti" der.
--  * Kayıt düzeltilmez; yanlış kayıt silinir. İkisi de change_log'a düşer.
--  * Yalnızca service_role.
-- Geri alma: drop table handovers;
create table if not exists public.handovers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  handed_at timestamptz not null default now(),
  contents text[] not null check (cardinality(contents) between 1 and 5000),
  constraint handovers_tek unique (company_id, handed_at)
);
alter table public.handovers enable row level security;

drop trigger if exists degisiklik_kaydi on public.handovers;
create trigger degisiklik_kaydi after insert or update or delete on public.handovers
  for each row execute function public.degisiklik_kaydet();

revoke all on table public.handovers from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.handovers from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on table public.handovers from service_role;
    grant select, insert, delete on table public.handovers to service_role;
  end if;
end $$;
