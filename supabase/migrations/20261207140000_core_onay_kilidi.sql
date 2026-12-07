-- Onay kilidi: üretici onayı (approvals) olmadan kılavuz 'published' olamaz.
-- Hem INSERT hem UPDATE kapsanır; servis rolü de atlayamaz (trigger RLS'ten bağımsız).
create or replace function public.manuals_onay_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published')
     and not exists (select 1 from public.approvals a where a.manual_id = new.id) then
    raise exception 'onay_kilidi: kilavuz % uretici onayi (approvals) olmadan yayinlanamaz', new.id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.manuals_onay_kilidi() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.manuals_onay_kilidi() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.manuals_onay_kilidi() from authenticated;
  end if;
end $$;

drop trigger if exists manuals_onay_kilidi on public.manuals;
create trigger manuals_onay_kilidi
  before insert or update of status on public.manuals
  for each row execute function public.manuals_onay_kilidi();

-- Onay kaydı değiştirilemez/silinemez gibi davranır: onaylı kılavuzun onayı sessizce kalkmasın.
create or replace function public.approvals_degismez()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.manuals m where m.id = old.manual_id and m.status = 'published') then
    raise exception 'onay_kilidi: yayindaki kilavuzun onay kaydi degistirilemez/silinemez'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.approvals_degismez() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.approvals_degismez() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.approvals_degismez() from authenticated;
  end if;
end $$;

drop trigger if exists approvals_degismez on public.approvals;
create trigger approvals_degismez
  before update or delete on public.approvals
  for each row execute function public.approvals_degismez();
