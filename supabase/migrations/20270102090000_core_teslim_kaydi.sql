-- Sahip: A. Teslim kaydı: hangi seri numaralı makineyle (ya da sonradan hangi müşteriye) hangi kılavuz revizyonu verildi.
--  * Bir satır = bir makine + bir kılavuz revizyonu. Yeni revizyon aynı makineye sonradan iletilirse yeni satır olur: geçmiş durur.
--  * Ürün, dil ve revizyon kılavuzdan okunur, ayrıca yazılmaz. Yalnızca yayınlanmış (onaylı) kılavuz teslim edilebilir.
--  * customer: üreticinin müşterisi olan FİRMA (kişi adı, telefon, e-posta değil).
--  * Kayıt düzeltilmez; yanlış satır silinip yeniden girilir. Ekleme ve silme change_log'a serileriyle düşer.
--  * Teslim kaydı olan kılavuz (ve ürünü) silinemez: kayıt ürünün ömrü boyunca gerekir (7223 sayılı Kanun: 10 yıl).
--  * Yalnızca service_role okur ve yazar: satılan makine listesi üreticinin ticari sırrıdır.
-- Geri alma: drop table deliveries; drop function teslim_denetle(), teslim_kaydet();
create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  manual_id uuid not null references public.manuals(id) on delete restrict,
  serial text not null check (serial = btrim(serial) and char_length(serial) between 1 and 60 and serial !~ '[[:cntrl:]]'),
  -- Büyük/küçük harf farkı aynı makinedir ("sn-12" = "SN-12").
  serial_key text generated always as (upper(serial)) stored,
  delivered_on date not null,
  customer text check (customer = btrim(customer) and char_length(customer) between 1 and 120 and customer !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now(),
  constraint deliveries_tek unique (manual_id, serial_key)
);
alter table public.deliveries enable row level security;

create or replace function public.teslim_denetle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.manuals m where m.id = new.manual_id and m.status in ('published', 'superseded')) then
    raise exception 'yayınlanmamış kılavuz teslim edilmiş sayılamaz';
  end if;
  return new;
end;
$$;
drop trigger if exists teslim_denetle on public.deliveries;
create trigger teslim_denetle before insert or update on public.deliveries
  for each row execute function public.teslim_denetle();

-- Toplu giriş tek satırda görünür: aynı kılavuz, tarih ve müşteri için seri listesiyle.
create or replace function public.teslim_kaydet()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.change_log (actor, action, entity, record, company_slug, product_slug, changes)
  select public.degisiklik_yapan(), lower(tg_op), 'deliveries', upper(m.locale) || ' ' || m.revision, c.slug, p.slug,
         jsonb_strip_nulls(jsonb_build_object(
           'serial', case when tg_op = 'DELETE' then jsonb_build_array(s.seriler, null) else jsonb_build_array(null, s.seriler) end,
           'delivered_on', case when tg_op = 'DELETE' then jsonb_build_array(s.delivered_on, null) else jsonb_build_array(null, s.delivered_on) end,
           'customer', case when s.customer is null then null when tg_op = 'DELETE' then jsonb_build_array(s.customer, null) else jsonb_build_array(null, s.customer) end))
    from (select manual_id, delivered_on, customer, jsonb_agg(serial order by serial) as seriler from satirlar group by 1, 2, 3) s
    join public.manuals m on m.id = s.manual_id
    join public.products p on p.id = m.product_id
    join public.companies c on c.id = p.company_id;
  return null;
end;
$$;
drop trigger if exists teslim_eklendi on public.deliveries;
create trigger teslim_eklendi after insert on public.deliveries referencing new table as satirlar
  for each statement execute function public.teslim_kaydet();
drop trigger if exists teslim_silindi on public.deliveries;
create trigger teslim_silindi after delete on public.deliveries referencing old table as satirlar
  for each statement execute function public.teslim_kaydet();

revoke all on table public.deliveries from public;
revoke execute on function public.teslim_denetle() from public;
revoke execute on function public.teslim_kaydet() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.deliveries from anon, authenticated;
    revoke execute on function public.teslim_denetle() from anon, authenticated;
    revoke execute on function public.teslim_kaydet() from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    -- Güncelleme yok: Supabase'in varsayılan yetkisi geri alınır.
    revoke all on table public.deliveries from service_role;
    grant select, insert, delete on table public.deliveries to service_role;
  end if;
end $$;
