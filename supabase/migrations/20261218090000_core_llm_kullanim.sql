-- Soru başına LLM jeton kullanımı (maliyet ölçümü; durum.md İstekler 2026-12-11 "API kredisi" madde 1).
-- Cevabı etkilemez, yalnızca sayar. Kişisel veri değildir; soru metni yine yazılmaz.
-- Hepsi boş olabilir: LLM'siz cevap (sağlayıcı yok, sohbet cümlesi, önbellekten cevap) jeton harcamaz.
alter table public.chat_logs
  add column if not exists llm_model text check (llm_model is null or length(llm_model) <= 100),
  add column if not exists llm_calls integer check (llm_calls is null or llm_calls >= 0),
  add column if not exists input_tokens integer check (input_tokens is null or input_tokens >= 0),
  add column if not exists output_tokens integer check (output_tokens is null or output_tokens >= 0),
  add column if not exists cache_read_tokens integer check (cache_read_tokens is null or cache_read_tokens >= 0),
  add column if not exists cache_write_tokens integer check (cache_write_tokens is null or cache_write_tokens >= 0);

comment on column public.chat_logs.llm_model is 'Cevap için çağrılan sağlayıcı ve model (ör. claude:claude-haiku-5-5); fiyat buna göre hesaplanır.';
comment on column public.chat_logs.llm_calls is 'Bu cevap için yapılan LLM API çağrısı sayısı (önbellekten dönen cevap sayılmaz).';
comment on column public.chat_logs.input_tokens is 'Önbelleksiz giriş jetonu toplamı.';
comment on column public.chat_logs.cache_read_tokens is 'İstem önbelleğinden okunan giriş jetonu (tam kılavuz modu).';

-- Günlük maliyet özeti: panel/rapor için. Yalnızca servis rolü çağırır (chat_logs RLS açık, politikasız).
create or replace function public.llm_kullanim_gunluk(gun_sayisi integer default 30)
returns table (gun date, llm_model text, cevap bigint, cagri bigint, giris bigint, cikis bigint, onbellek_okuma bigint, onbellek_yazma bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select (created_at at time zone 'Europe/Istanbul')::date as gun,
         llm_model,
         count(*) as cevap,
         coalesce(sum(llm_calls), 0) as cagri,
         coalesce(sum(input_tokens), 0) as giris,
         coalesce(sum(output_tokens), 0) as cikis,
         coalesce(sum(cache_read_tokens), 0) as onbellek_okuma,
         coalesce(sum(cache_write_tokens), 0) as onbellek_yazma
  from public.chat_logs
  where llm_calls > 0
    and created_at >= now() - make_interval(days => greatest(1, least(coalesce(gun_sayisi, 30), 366)))
  group by 1, 2
  order by 1 desc, 2;
$$;

revoke all on function public.llm_kullanim_gunluk(integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.llm_kullanim_gunluk(integer) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.llm_kullanim_gunluk(integer) from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.llm_kullanim_gunluk(integer) to service_role;
  end if;
end $$;
