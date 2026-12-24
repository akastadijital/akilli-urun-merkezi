-- Sahip: A. Müşteri sayfası bağlantısı (/musteri/<jeton>): üretici kendi kılavuzlarının durumunu, aylık raporunu, yönetim karnesini ve
-- teslim paketini hesap açmadan görür. Salt okunur.
--  * Jeton veritabanında YALNIZCA SHA-256 özetiyle durur; ham bağlantı oluşturulurken bir kez gösterilir.
--  * Firma başına tek açık bağlantı: yenisi eskisini iptal eder. Süre en çok 400 gün (12 aylık abonelik + yenileme payı).
--  * Yalnızca service_role; anon/authenticated ne tabloyu ne fonksiyonları kullanır.
-- Geri alma: drop function musteri_baglantisi_olustur(text, text, int); drop function musteri_baglantisi_oku(text); drop table customer_links;
create table if not exists public.customer_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_opened_at timestamptz
);
create unique index if not exists customer_links_acik on public.customer_links (company_id) where revoked_at is null;
alter table public.customer_links enable row level security;

create or replace function public.musteri_baglantisi_olustur(firma text, jeton_ozeti text, gun int default 365)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_firma uuid;
  v_bitis timestamptz;
begin
  if jeton_ozeti is null or jeton_ozeti !~ '^[0-9a-f]{64}$' then raise exception 'Jeton özeti geçersiz.'; end if;
  if gun is null or gun < 1 or gun > 400 then raise exception 'Geçerlilik 1–400 gün olmalı.'; end if;
  -- Aynı anda iki istek: ikincisi birincinin bağlantısını görüp iptal etsin.
  select c.id into v_firma from public.companies c where c.slug = firma for update;
  if v_firma is null then raise exception 'Firma bulunamadı.'; end if;
  update public.customer_links set revoked_at = now() where company_id = v_firma and revoked_at is null;
  v_bitis := now() + make_interval(days => gun);
  insert into public.customer_links (company_id, token_hash, expires_at) values (v_firma, jeton_ozeti, v_bitis);
  return v_bitis;
end;
$$;

-- Geçerli bağlantının firması; yoksa, iptal edildiyse ya da süresi dolduysa null (nedeni söylenmez).
create or replace function public.musteri_baglantisi_oku(jeton_ozeti text)
returns text
language sql
security invoker
set search_path = ''
as $$
  update public.customer_links l set last_opened_at = now()
    from public.companies c
   where l.token_hash = jeton_ozeti and l.revoked_at is null and l.expires_at > now() and c.id = l.company_id
  returning c.slug;
$$;

revoke all on table public.customer_links from public;
revoke execute on function public.musteri_baglantisi_olustur(text, text, int) from public;
revoke execute on function public.musteri_baglantisi_oku(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.customer_links from anon, authenticated;
    revoke execute on function public.musteri_baglantisi_olustur(text, text, int) from anon, authenticated;
    revoke execute on function public.musteri_baglantisi_oku(text) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.customer_links to service_role;
    grant execute on function public.musteri_baglantisi_olustur(text, text, int) to service_role;
    grant execute on function public.musteri_baglantisi_oku(text) to service_role;
  end if;
end $$;
