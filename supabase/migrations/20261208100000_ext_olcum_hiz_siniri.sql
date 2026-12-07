-- B (ölçüm): analytics_events'e yazma hız sınırı.
-- Sorun: yayınlanabilir (anon) anahtar herkese açık; anon rol tabloya doğrudan (PostgREST) yazabildiği için
-- /api/track'teki her sınır atlanabiliyordu ve /admin hunisi sahte olaylarla bozulabiliyordu.
-- Çözüm: (1) anon/authenticated yazamaz; yazma yalnızca sunucudan, servis rolüyle (/api/track, hız sınırlı).
--        (2) Veritabanı da oturum başına saatlik üst sınır uygular (sunucu sınırı aşılsa bile; fazlası sessizce düşer).

drop policy if exists "anon insert analytics for published products" on analytics_events;
drop policy if exists "anon insert analytics" on analytics_events;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke insert, update, delete on analytics_events from anon, authenticated;
  end if;
end $$;

-- Ürünsüz olayı önceden yalnızca anon politikası engelliyordu; artık kısıt (mevcut satırlar denetlenmez).
alter table analytics_events
  add constraint analytics_events_product_zorunlu check (product_id is not null) not valid;

create index if not exists analytics_events_session_created_idx on analytics_events (session_id, created_at);

-- Bir oturum bir saatte en fazla 100 olay yazar (gerçek kullanım: birkaç düzine). Fazlası hata değil, atlanır:
-- ölçüm kullanıcıya hiçbir zaman hata göstermez.
create or replace function public.analytics_oturum_siniri()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (
    select count(*) from analytics_events e
    where e.session_id = new.session_id
      and e.created_at > coalesce(new.created_at, now()) - interval '1 hour'
  ) >= 100 then
    return null;
  end if;
  return new;
end;
$$;

revoke execute on function public.analytics_oturum_siniri() from public;

drop trigger if exists analytics_oturum_siniri on analytics_events;
create trigger analytics_oturum_siniri
  before insert on analytics_events
  for each row execute function public.analytics_oturum_siniri();
