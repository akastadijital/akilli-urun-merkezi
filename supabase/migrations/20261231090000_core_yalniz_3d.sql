-- Sahip: A. Yalnız 3D/AR ürün sayfası: kılavuzu bizde olmayan ürün, üreticinin onayıyla 3D görüntüleyici olarak yayınlanır.
--  * Onaylayan ve zaman ayrı tabloda: ürün satırını anon okur, onaylayanın adını okumamalı.
--  * Kılavuz kuralı değişmez: kılavuz ancak kendi onayıyla (approvals) yayınlanır; yayınlanınca sayfada kılavuz sekmesi açılır.
--  * Yayın tek işlemde: onay kaydı olmadan ürün yayına geçmez. Yalnızca service_role.
-- Geri alma: drop function yalniz_3d_yayinla(text, text, text); drop table showroom_approvals; products_yayin_kilidi eski tanımı 20261212090000 dosyasında.
create table if not exists public.showroom_approvals (
  product_id uuid primary key references public.products(id) on delete cascade,
  approved_by text not null check (char_length(btrim(approved_by)) between 2 and 300),
  approved_at timestamptz not null default now()
);
alter table public.showroom_approvals enable row level security;

-- Yayın kilidi: onaylı ve yayındaki kılavuz ya da üreticinin 3D onayı. İkisi de yoksa ürün yayınlanamaz.
create or replace function public.products_yayin_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published')
     and not exists (select 1 from public.manuals m where m.product_id = new.id and m.status = 'published')
     and not (new.model_3d_url is not null and new.demo_until is null
              and exists (select 1 from public.showroom_approvals s where s.product_id = new.id)) then
    raise exception 'onay_kilidi: urun, onayli ve yayinlanmis kilavuz olmadan yayinlanamaz'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.yalniz_3d_yayinla(firma text, urun text, onaylayan text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_urun uuid;
begin
  select p.id into v_urun
    from public.products p join public.companies c on c.id = p.company_id
   where p.slug = urun and c.slug = firma and p.status = 'draft' and p.demo_until is null
     and p.model_3d_url is not null
     and (c.service_whatsapp is not null or c.service_email is not null)
     for update of p;
  if v_urun is null then
    raise exception 'Ürün taslak değil, 3D modeli yok ya da firmanın servis iletişimi eksik.';
  end if;
  insert into public.showroom_approvals (product_id, approved_by) values (v_urun, onaylayan);
  update public.products set status = 'published' where id = v_urun;
end;
$$;

revoke all on table public.showroom_approvals from public;
revoke execute on function public.yalniz_3d_yayinla(text, text, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.showroom_approvals from anon, authenticated;
    revoke execute on function public.yalniz_3d_yayinla(text, text, text) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert on table public.showroom_approvals to service_role;
    grant execute on function public.yalniz_3d_yayinla(text, text, text) to service_role;
  end if;
end $$;
