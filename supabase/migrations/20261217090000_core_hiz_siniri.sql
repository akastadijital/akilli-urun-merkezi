-- Dağıtık hız sınırı (A, 2026-12-10). Bellek içi sınır (src/lib/ai/ratelimit.ts) sunucu örneği başınadır: birden çok
-- örnekte ya da yeniden başlatmada sıfırlanır. Bu sayaç bütün örneklerin ortak tavanıdır; en önemlisi /api/chat'in
-- LLM maliyetini sınırlayan genel tavan. Sabit pencere (ör. 10 dakika), tek çağrıda birden çok anahtar.
--
-- Kişisel veri yok: anahtar uygulamada HMAC özetidir (IP ya da oturum kimliği açık yazılmaz; src/lib/hiz-siniri.ts).
-- Satırlar bir günden eski olunca silinir. Tabloya yalnızca fonksiyon yazar; anon/authenticated ne tabloyu ne
-- fonksiyonu kullanabilir.

create table if not exists public.hiz_siniri (
  anahtar text not null check (char_length(anahtar) between 1 and 120),
  pencere timestamptz not null,
  sayi integer not null default 0,
  primary key (anahtar, pencere)
);

alter table public.hiz_siniri enable row level security;
-- Politika yok: yalnızca security definer fonksiyon ve servis rolü erişir.

comment on table public.hiz_siniri is
  'Dağıtık hız sınırı sayaçları (anahtar = HMAC özeti, kişisel veri yok). Yalnızca hiz_siniri_say yazar; 1 günden eskisi silinir.';

-- Her anahtarı 1 artırır; hepsi kendi sınırının içindeyse true. Aşılan anahtar da sayılır (sınırda bekleyen istemci
-- pencere bitene kadar beklemeli). Dizi boyları eşit, en çok 8 anahtar, pencere 1 sn – 1 gün.
create or replace function public.hiz_siniri_say(anahtarlar text[], sinirlar integer[], pencere_sn integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pencere timestamptz;
  v_sayi integer;
  v_izin boolean := true;
  i integer;
begin
  if anahtarlar is null or sinirlar is null or pencere_sn is null
     or cardinality(anahtarlar) = 0 or cardinality(anahtarlar) > 8
     or cardinality(anahtarlar) <> cardinality(sinirlar)
     or pencere_sn < 1 or pencere_sn > 86400 then
    raise exception 'Hız sınırı çağrısı geçersiz.';
  end if;
  v_pencere := to_timestamp(floor(extract(epoch from now()) / pencere_sn) * pencere_sn);
  for i in 1 .. cardinality(anahtarlar) loop
    if sinirlar[i] is null or sinirlar[i] < 1 then
      raise exception 'Hız sınırı çağrısı geçersiz.';
    end if;
    insert into public.hiz_siniri (anahtar, pencere, sayi)
      values (anahtarlar[i], v_pencere, 1)
      on conflict (anahtar, pencere) do update set sayi = public.hiz_siniri.sayi + 1
      returning sayi into v_sayi;
    if v_sayi > sinirlar[i] then
      v_izin := false;
    end if;
  end loop;
  -- Ara sıra eski pencereleri temizle (ayrı zamanlayıcı gerekmez).
  if random() < 0.01 then
    delete from public.hiz_siniri where pencere < now() - interval '1 day';
  end if;
  return v_izin;
end;
$$;

revoke all on table public.hiz_siniri from public;
revoke execute on function public.hiz_siniri_say(text[], integer[], integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.hiz_siniri from anon;
    revoke execute on function public.hiz_siniri_say(text[], integer[], integer) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table public.hiz_siniri from authenticated;
    revoke execute on function public.hiz_siniri_say(text[], integer[], integer) from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.hiz_siniri_say(text[], integer[], integer) to service_role;
  end if;
end;
$$;
