-- İçerik kilidi (güvenlik denetimi bulguları): onay kilidini iki yönde tamamlar.
--  1) 'superseded' da onay ister: onaysız taslak, taslak -> superseded ile anon okumaya (RLS 'published','superseded' okur) açılamaz.
--  2) Yayınlanmış/eskimiş kılavuzun İÇERİĞİ onaydan sonra değişemez: manual_chunks, error_codes ekle/değiştir/sil ve
--     manuals'ın pdf_url, revision, locale, product_id, published_at alanları. Düzeltme = yeni revizyon (yeni onay).
-- Tetikleyiciler servis rolünü de bağlar (RLS'ten bağımsız). Silme zinciri (ürün/kılavuz silinince parçalar) engellenmez:
-- üst satır o anda artık görünmez.

create or replace function public.manuals_onay_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('published', 'superseded')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not exists (select 1 from public.approvals a where a.manual_id = new.id) then
    raise exception 'onay_kilidi: kilavuz % uretici onayi (approvals) olmadan % olamaz', new.id, new.status
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.manuals_alan_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('published', 'superseded')
     and (new.pdf_url is distinct from old.pdf_url
          or new.revision is distinct from old.revision
          or new.locale is distinct from old.locale
          or new.product_id is distinct from old.product_id
          or new.published_at is distinct from old.published_at) then
    raise exception 'icerik_kilidi: onaylanmis kilavuzun alanlari degistirilemez (yeni revizyon acin)'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.kilavuz_icerik_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  v_ids := array_remove(array[
    case when tg_op in ('UPDATE', 'DELETE') then old.manual_id end,
    case when tg_op in ('INSERT', 'UPDATE') then new.manual_id end
  ], null);
  if exists (select 1 from public.manuals m where m.id = any (v_ids) and m.status in ('published', 'superseded')) then
    raise exception 'icerik_kilidi: onaylanmis kilavuzun parcalari/hata kodlari degistirilemez (yeni revizyon acin)'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.manuals_onay_kilidi() from public;
revoke all on function public.manuals_alan_kilidi() from public;
revoke all on function public.kilavuz_icerik_kilidi() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.manuals_onay_kilidi() from anon;
    revoke all on function public.manuals_alan_kilidi() from anon;
    revoke all on function public.kilavuz_icerik_kilidi() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.manuals_onay_kilidi() from authenticated;
    revoke all on function public.manuals_alan_kilidi() from authenticated;
    revoke all on function public.kilavuz_icerik_kilidi() from authenticated;
  end if;
end $$;

drop trigger if exists manuals_alan_kilidi on public.manuals;
create trigger manuals_alan_kilidi
  before update on public.manuals
  for each row execute function public.manuals_alan_kilidi();

drop trigger if exists manual_chunks_icerik_kilidi on public.manual_chunks;
create trigger manual_chunks_icerik_kilidi
  before insert or update or delete on public.manual_chunks
  for each row execute function public.kilavuz_icerik_kilidi();

drop trigger if exists error_codes_icerik_kilidi on public.error_codes;
create trigger error_codes_icerik_kilidi
  before insert or update or delete on public.error_codes
  for each row execute function public.kilavuz_icerik_kilidi();
