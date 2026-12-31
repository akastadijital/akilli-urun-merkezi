-- Sahip: A. 3D modelin her sürümü üretici onayı ister (denetim 2026-12-31, bulgu 1 ve 11).
--  * Taslak ayrı tabloda (model_drafts): yayındaki sayfa eski onaylı modeli göstermeye devam eder. Taslak dosya yalnızca özel kovadadır.
--  * Onay (model_approvals) içeriğe bağlıdır: GLB'nin SHA-256 özeti, adresi, parçaların etiketi, adı, çevirisi ve numarası, ölçüler.
--    Kayıt değiştirilemez, silinemez. Stok ve teslim süresi onaya girmez.
--  * Kural products, assets_3d ve parts tetikleyicilerinde: yayındaki ürünün görünen 3D içeriği son onaya uymuyorsa yazma reddedilir;
--    panel, servis anahtarı ve SQL Editor aynı kapıdan geçer. Modeli kaldırmak onay istemez. Modeli olmayan üründe parça serbesttir
--    (hiçbir sayfada görünmez); model onaylanırken parçalar da onaya girer. Taslak ürün serbesttir, yayına geçerken denetlenir.
--  * Bu tarihten önce yayınlanmış modeller açık kalır; onay kaydı uydurulmaz, model_unapproved'a yazılır (panel ve İşler gösterir).
--    Sonraki değişiklik onay ister.
--  * Taslak ürünlerdeki modeller taslak tablosuna taşınır (dosya yerinde kalır).
-- Geri alma: drop trigger uc3d_kilidi on products, assets_3d, parts; drop function uc3d_kilidi(), uc3d_sorun(uuid), model_yayinla(text,
--   text, text, text, text, int, jsonb, boolean, text, text, boolean), uc3d_ozeti(uuid), uc3d_parcalari(uuid), uc3d_parca_sirala(jsonb);
--   drop trigger model_approvals_degismez, model_approvals_kural on model_approvals; drop trigger showroom_approvals_degismez on
--   showroom_approvals; drop table model_drafts, model_unapproved, model_approvals; drop function onay3d_degismez(),
--   model_approvals_kural(), model_unapproved_kural(); drop trigger parts_truncate_yasak on parts, assets_3d_truncate_yasak on assets_3d,
--   showroom_approvals_truncate_yasak on showroom_approvals; products_silme_kilidi eski tanımı 20261212090000,
--   yalniz_3d_yayinla eski tanımı 20270105090000 dosyasında.

create table if not exists public.model_approvals (
  seq bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  glb_url text not null,
  usdz_url text,
  glb_sha256 text not null check (glb_sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes int check (size_bytes between 1 and 5242880),
  -- [{tag, label, labels, sku}], etikete göre sıralı
  parts jsonb not null check (jsonb_typeof(parts) = 'array'),
  -- {en, boy, yukseklik} metre; onaylayan gerçek makineyle karşılaştırdı
  dimensions jsonb not null check (jsonb_typeof(dimensions) = 'object'),
  approved_by text not null check (char_length(btrim(approved_by)) between 2 and 300),
  note text not null check (char_length(note) <= 1000),
  approved_at timestamptz not null default now(),
  restored_at timestamptz
);
create index if not exists model_approvals_urun on public.model_approvals (product_id, seq desc);

create table if not exists public.model_drafts (
  product_id uuid primary key references public.products(id) on delete cascade,
  -- Özel kovadaki yol; null: yayındaki model değişmiyor
  glb_path text check (glb_path ~ '^[a-z0-9][a-z0-9-]{0,79}/3d/[0-9a-f]{12}-[a-z0-9.-]{1,120}\.glb$'),
  glb_sha256 text check (glb_sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes int check (size_bytes between 1 and 5242880),
  -- null: parçalar değişmiyor
  parts jsonb check (jsonb_typeof(parts) = 'array'),
  updated_at timestamptz not null default now(),
  check (glb_path is not null or parts is not null)
);

create table if not exists public.model_unapproved (
  product_id uuid primary key references public.products(id) on delete cascade,
  model_3d_url text,
  assets jsonb not null check (jsonb_typeof(assets) = 'array'),
  parts jsonb not null check (jsonb_typeof(parts) = 'array'),
  created_at timestamptz not null default now()
);

alter table public.model_approvals enable row level security;
alter table public.model_drafts enable row level security;
alter table public.model_unapproved enable row level security;

-- Parça listesinin tek yazılışı: karşılaştırma ve özet bundan yapılır.
create or replace function public.uc3d_parca_sirala(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p is null then null else (
    select coalesce(jsonb_agg(jsonb_build_object('tag', x ->> 'tag', 'label', x ->> 'label',
             'labels', coalesce(nullif(x -> 'labels', 'null'::jsonb), '{}'::jsonb), 'sku', x ->> 'sku') order by (x ->> 'tag') collate "C"), '[]'::jsonb)
      from jsonb_array_elements(p) x) end;
$$;

create or replace function public.uc3d_parcalari(p_urun uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.uc3d_parca_sirala(coalesce(jsonb_agg(jsonb_build_object('tag', p.tag, 'label', p.label, 'labels', p.labels, 'sku', p.sku)), '[]'::jsonb))
    from public.parts p where p.product_id = p_urun;
$$;

-- Onaya sunulan içeriğin özeti: taslak varsa taslak, yoksa ürünün şimdiki hâli. Onaylayana gösterilen özet yayın anında yeniden karşılaştırılır.
create or replace function public.uc3d_ozeti(p_urun uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select encode(sha256(convert_to(jsonb_build_object(
      'model', coalesce(d.glb_path, (select a.glb_url from public.assets_3d a where a.product_id = p.id order by a.created_at desc, a.id desc limit 1)),
      'sha', d.glb_sha256,
      'parcalar', coalesce(public.uc3d_parca_sirala(d.parts), public.uc3d_parcalari(p.id)))::text, 'UTF8')), 'hex')
    from public.products p left join public.model_drafts d on d.product_id = p.id
   where p.id = p_urun;
$$;

-- Görünen 3D içerik son onaya (yoksa eski yayının kaydına) uyuyor mu: uyuyorsa null, yoksa nedeni.
create or replace function public.uc3d_sorun(p_urun uuid)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_adres text;
  v_izin jsonb;
  v_parcalar jsonb;
begin
  select p.model_3d_url into v_adres from public.products p where p.id = p_urun;
  if v_adres is null and not exists (select 1 from public.assets_3d a where a.product_id = p_urun) then
    return null;
  end if;
  select jsonb_build_array(jsonb_build_object('glb', o.glb_url, 'usdz', o.usdz_url)), o.parts into v_izin, v_parcalar
    from public.model_approvals o where o.product_id = p_urun order by o.seq desc limit 1;
  if v_izin is null then
    select e.assets || case when e.model_3d_url is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('glb', e.model_3d_url, 'usdz', null)) end, e.parts
      into v_izin, v_parcalar from public.model_unapproved e where e.product_id = p_urun;
  end if;
  if v_izin is null then
    return '3D modelin üretici onayı yok. 3D model ekranından onayı kaydedin ya da modeli kaldırın.';
  end if;
  if (v_adres is not null and not exists (select 1 from jsonb_array_elements(v_izin) x where x ->> 'glb' = v_adres))
     or exists (select 1 from public.assets_3d a where a.product_id = p_urun
                 and not v_izin @> jsonb_build_array(jsonb_build_object('glb', a.glb_url, 'usdz', a.usdz_url))) then
    return '3D model onaylanan sürüm değil. Yeni sürüm 3D model ekranından üretici onayıyla yayınlanır.';
  end if;
  if public.uc3d_parcalari(p_urun) is distinct from v_parcalar then
    return 'Parça adı, çevirisi ya da numarası onaylanan sürümden farklı. Değişiklik 3D model ekranından üretici onayıyla yayınlanır.';
  end if;
  return null;
end;
$$;

create or replace function public.uc3d_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_urun uuid;
  v_sorun text;
  v_durum text;
begin
  foreach v_urun in array case
      when tg_table_name = 'products' then array[(to_jsonb(new) ->> 'id')::uuid]
      when tg_op = 'INSERT' then array[(to_jsonb(new) ->> 'product_id')::uuid]
      when tg_op = 'DELETE' then array[(to_jsonb(old) ->> 'product_id')::uuid]
      else array[(to_jsonb(old) ->> 'product_id')::uuid, (to_jsonb(new) ->> 'product_id')::uuid] end loop
    -- Satır kilidi: parça ya da model değişirken aynı anda yayına alma (ve tersi) sırasını bekler, biri ötekinin yazdığını görür.
    select p.status into v_durum from public.products p where p.id = v_urun for share;
    if v_durum = 'published' then
      v_sorun := public.uc3d_sorun(v_urun);
      if v_sorun is not null then raise exception '%', v_sorun; end if;
    end if;
  end loop;
  return null;
end;
$$;

-- Onay kayıtları değişmez ve silinmez; onayı olan ürün de silinemez (products_silme_kilidi, aşağıda).
create or replace function public.onay3d_degismez()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception '3D onay kaydı değiştirilemez ve silinemez.';
end;
$$;
drop trigger if exists model_approvals_degismez on public.model_approvals;
create trigger model_approvals_degismez before update or delete on public.model_approvals for each row execute function public.onay3d_degismez();
drop trigger if exists showroom_approvals_degismez on public.showroom_approvals;
create trigger showroom_approvals_degismez before update or delete on public.showroom_approvals for each row execute function public.onay3d_degismez();
drop trigger if exists model_unapproved_degismez on public.model_unapproved;
create trigger model_unapproved_degismez before update or delete on public.model_unapproved for each row execute function public.onay3d_degismez();

create or replace function public.model_approvals_kural()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.parts := public.uc3d_parca_sirala(new.parts);
  if new.note !~ '^Kanıt: .+, \d{4}-\d\d-\d\d\. .{10,}'
     or lower(translate(new.note, 'İIıĞğ', 'iiigg')) ~ '^kanit: [^,]*onay\s+baglanti' then
    raise exception 'Onayın kanıtı gerekli: "Kanıt: <nasıl>, <YYYY-AA-GG>. <nerede duruyor>".';
  end if;
  if new.restored_at is not null then
    if new.approved_at is null or new.approved_at > now() then raise exception 'Yedekteki onay tarihi geçersiz.'; end if;
    -- Yedek yalnızca yeni açılan ürüne onay getirir: burada onaylanmış ya da yayınlanmış ürün taslağa alınsa da onayı yedekle değişmez.
    if exists (select 1 from public.products p where p.id = new.product_id and p.status <> 'draft')
       or exists (select 1 from public.model_approvals o where o.product_id = new.product_id and o.restored_at is null)
       or exists (select 1 from public.model_unapproved e where e.product_id = new.product_id)
       or exists (select 1 from public.showroom_approvals s where s.product_id = new.product_id)
       or exists (select 1 from public.manuals k where k.product_id = new.product_id and k.status <> 'draft') then
      raise exception 'Yayınlanmış ya da onaylanmış ürüne yedekten 3D onayı yazılamaz.';
    end if;
    new.restored_at := now();
    return new;
  end if;
  new.approved_at := now();
  return new;
end;
$$;
drop trigger if exists model_approvals_kural on public.model_approvals;
create trigger model_approvals_kural before insert on public.model_approvals for each row execute function public.model_approvals_kural();

-- Eski yayının kaydını yalnızca bu dosya yazar (tetikleyici aşağıda, kayıtlardan sonra kurulur): yoksa taslağa alınan ürünün
-- onaysız modeli "eski" diye işaretlenip yayına çıkabilirdi. Yedekten dönen onaysız model taslak olur.
create or replace function public.model_unapproved_kural()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception '3D model onaysız işaretlenemez.';
end;
$$;

-- Var olan veri: yayınlanmış modeller açık kalır, "onay kaydı yok" diye yazılır.
drop trigger if exists model_unapproved_kural on public.model_unapproved;
insert into public.model_unapproved (product_id, model_3d_url, assets, parts)
select p.id, p.model_3d_url,
       coalesce((select jsonb_agg(jsonb_build_object('glb', a.glb_url, 'usdz', a.usdz_url)) from public.assets_3d a where a.product_id = p.id), '[]'::jsonb),
       public.uc3d_parcalari(p.id)
  from public.products p
 where p.status <> 'draft' and (p.model_3d_url is not null or exists (select 1 from public.assets_3d a where a.product_id = p.id))
on conflict (product_id) do nothing;

-- Taslak ürünün kendi depomuzdaki modeli onay bekleyen taslağa taşınır.
insert into public.model_drafts (product_id, glb_path, size_bytes)
select p.id, m.yol, m.size_bytes
  from public.products p
  join lateral (select substring(a.glb_url from '/storage/v1/object/public/yayin/([a-z0-9][a-z0-9-]{0,79}/3d/[0-9a-f]{12}-[a-z0-9.-]{1,120}\.glb)$') as yol, a.size_bytes
                  from public.assets_3d a where a.product_id = p.id order by a.created_at desc, a.id desc limit 1) m on m.yol is not null
 where p.status = 'draft' and p.demo_until is null
on conflict (product_id) do nothing;
delete from public.assets_3d a using public.products p, public.model_drafts d
 where p.id = a.product_id and d.product_id = p.id and p.status = 'draft';
update public.products p set model_3d_url = null
 where p.status = 'draft' and p.model_3d_url is not null and exists (select 1 from public.model_drafts d where d.product_id = p.id);

create trigger model_unapproved_kural before insert on public.model_unapproved for each row execute function public.model_unapproved_kural();
drop trigger if exists uc3d_kilidi on public.products;
create trigger uc3d_kilidi after insert or update of status, model_3d_url on public.products for each row execute function public.uc3d_kilidi();
drop trigger if exists uc3d_kilidi on public.assets_3d;
create trigger uc3d_kilidi after insert or update or delete on public.assets_3d for each row execute function public.uc3d_kilidi();
drop trigger if exists uc3d_kilidi on public.parts;
create trigger uc3d_kilidi after insert or delete or update of product_id, tag, label, labels, sku on public.parts for each row execute function public.uc3d_kilidi();

-- Onayı olan ürün silinemez: silinip aynı adresle onaysız açılamaz, onay kaydı kaybolmaz. Kılavuz kuralı 20261212090000 ile aynı.
create or replace function public.products_silme_kilidi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.manuals m where m.product_id = old.id and m.status in ('published', 'superseded')) then
    raise exception 'silme_kilidi: yayinlanmis kilavuzu olan urun silinemez (arsivleyin)'
      using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.model_approvals o where o.product_id = old.id)
     or exists (select 1 from public.model_unapproved o where o.product_id = old.id)
     or exists (select 1 from public.showroom_approvals o where o.product_id = old.id) then
    raise exception 'silme_kilidi: 3D onayi olan urun silinemez (arsivleyin)'
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['model_approvals', 'model_unapproved', 'showroom_approvals', 'parts', 'assets_3d'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_truncate_yasak', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.truncate_yasak()', t || '_truncate_yasak', t);
  end loop;
  foreach t in array array['model_approvals', 'model_drafts', 'model_unapproved', 'showroom_approvals'] loop
    execute format('drop trigger if exists degisiklik_kaydi on public.%I', t);
    execute format('create trigger degisiklik_kaydi after insert or update or delete on public.%I for each row execute function public.degisiklik_kaydet()', t);
  end loop;
end $$;

-- Onay ve yayın tek işlemde. ozet: onaylayana gösterilen içerik (uc3d_ozeti); değiştiyse reddedilir.
create or replace function public.model_yayinla(firma text, urun text, ozet text, adres text, sha text, boyut int, olcu jsonb,
                                                olcu_dogrulandi boolean, onaylayan text, kanit text, urunu_yayinla boolean default false)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_urun uuid;
  v_durum text;
  v_iletisim boolean;
  v_taslak public.model_drafts%rowtype;
  v_eski text;
  v_usdz text;
  v_parcalar jsonb;
begin
  if olcu_dogrulandi is distinct from true then
    raise exception 'Ölçü ve yön gerçek makineyle karşılaştırılmadan 3D yayınlanamaz.';
  end if;
  select p.id, p.status, c.service_whatsapp is not null or c.service_email is not null into v_urun, v_durum, v_iletisim
    from public.products p join public.companies c on c.id = p.company_id
   where p.slug = urun and c.slug = firma and p.status in ('draft', 'published') and p.demo_until is null
     for update of p;
  if v_urun is null then raise exception 'Ürün bulunamadı, arşivde ya da satış demosu.'; end if;
  if urunu_yayinla and (v_durum <> 'draft' or not v_iletisim) then
    raise exception 'Ürün taslak değil ya da firmanın servis iletişimi eksik.';
  end if;
  select * into v_taslak from public.model_drafts d where d.product_id = v_urun for update;
  select a.glb_url, a.usdz_url into v_eski, v_usdz from public.assets_3d a where a.product_id = v_urun order by a.created_at desc, a.id desc limit 1;
  if v_taslak.glb_path is null and v_eski is null then raise exception 'Önce 3D model yükleyin.'; end if;
  if ozet is distinct from public.uc3d_ozeti(v_urun) then
    raise exception 'İçerik onay ekranı açıldıktan sonra değişti; yayınlanmadı. Sayfayı yenileyip yeni hâli onaylatın.';
  end if;
  if v_taslak.glb_path is null then
    if adres is distinct from v_eski then raise exception 'Model adresi yayındaki modelin adresi değil.'; end if;
  else
    v_usdz := null;
    if right(adres, length('/yayin/' || v_taslak.glb_path)) is distinct from '/yayin/' || v_taslak.glb_path
       or (v_taslak.glb_sha256 is not null and v_taslak.glb_sha256 is distinct from sha) then
      raise exception 'Yayınlanan dosya onaylanan taslak değil.';
    end if;
  end if;
  v_parcalar := coalesce(public.uc3d_parca_sirala(v_taslak.parts), public.uc3d_parcalari(v_urun));

  -- Sıra önemli: önce model iner, parçalar yazılır, onay girer, model yeni onayla açılır. Hepsi tek işlem; ziyaretçi ara hâli görmez.
  update public.products set model_3d_url = null where id = v_urun and model_3d_url is not null;
  delete from public.assets_3d where product_id = v_urun;
  if v_taslak.parts is not null then
    delete from public.parts p where p.product_id = v_urun and not exists (select 1 from jsonb_array_elements(v_parcalar) x where x ->> 'tag' = p.tag);
    insert into public.parts (product_id, tag, label, labels, sku)
    select v_urun, x ->> 'tag', x ->> 'label', x -> 'labels', x ->> 'sku' from jsonb_array_elements(v_parcalar) x
    on conflict (product_id, tag) do update set label = excluded.label, labels = excluded.labels, sku = excluded.sku
      where (parts.label, parts.labels, parts.sku) is distinct from (excluded.label, excluded.labels, excluded.sku);
  end if;
  insert into public.model_approvals (product_id, glb_url, usdz_url, glb_sha256, size_bytes, parts, dimensions, approved_by, note)
  values (v_urun, adres, v_usdz, sha, boyut, v_parcalar, olcu, onaylayan, btrim(kanit));
  insert into public.assets_3d (product_id, glb_url, usdz_url, size_bytes) values (v_urun, adres, v_usdz, boyut);
  update public.products set model_3d_url = adres where id = v_urun;
  delete from public.model_drafts where product_id = v_urun;
  if urunu_yayinla then
    insert into public.showroom_approvals (product_id, approved_by, note) values (v_urun, onaylayan, btrim(kanit)) on conflict (product_id) do nothing;
    update public.products set status = 'published' where id = v_urun;
  end if;
end;
$$;

-- Eski masaüstü sürümü (v0.1.124 ve öncesi) bunu çağırır: onay artık içeriğe bağlı, eski yol açık bir mesajla durur.
create or replace function public.yalniz_3d_yayinla(firma text, urun text, onaylayan text, kanit text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'Masaüstü uygulaması eski. Kapatıp açın; güncellenince 3D model ekranından yayınlayın.';
end;
$$;

revoke all on table public.model_approvals, public.model_drafts, public.model_unapproved from public;
revoke execute on function public.uc3d_parca_sirala(jsonb), public.uc3d_parcalari(uuid), public.uc3d_ozeti(uuid), public.uc3d_sorun(uuid), public.uc3d_kilidi(),
  public.onay3d_degismez(), public.model_approvals_kural(), public.model_unapproved_kural(), public.yalniz_3d_yayinla(text, text, text, text),
  public.model_yayinla(text, text, text, text, text, int, jsonb, boolean, text, text, boolean) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.model_approvals, public.model_drafts, public.model_unapproved from anon, authenticated;
    revoke execute on function public.uc3d_parca_sirala(jsonb), public.uc3d_parcalari(uuid), public.uc3d_ozeti(uuid), public.uc3d_sorun(uuid), public.uc3d_kilidi(),
      public.onay3d_degismez(), public.model_approvals_kural(), public.model_unapproved_kural(), public.yalniz_3d_yayinla(text, text, text, text),
      public.model_yayinla(text, text, text, text, text, int, jsonb, boolean, text, text, boolean) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on table public.model_approvals, public.model_unapproved, public.showroom_approvals from service_role;
    grant select, insert on table public.model_approvals, public.showroom_approvals to service_role;
    grant select on table public.model_unapproved to service_role;
    revoke truncate on table public.parts, public.assets_3d from service_role;
    grant select, insert, update, delete on table public.model_drafts to service_role;
    grant execute on function public.uc3d_parca_sirala(jsonb), public.uc3d_parcalari(uuid), public.uc3d_ozeti(uuid), public.uc3d_sorun(uuid),
      public.yalniz_3d_yayinla(text, text, text, text),
      public.model_yayinla(text, text, text, text, text, int, jsonb, boolean, text, text, boolean) to service_role;
  end if;
end $$;
