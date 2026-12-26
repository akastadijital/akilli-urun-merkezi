-- Sahip: A. Fotoğraftan parça tanıma: her parçanın 3D modelden çizilen görünüşlerinin parmak izleri ve küçük resmi.
--  * Türetilmiş veri: panelde "Fotoğraftan tanımayı hazırla" ile GLB'den yeniden üretilir; yedeğe ve değişiklik kaydına girmez.
--  * glb_url: hangi modelden çizildiği. Yeni GLB yüklenince eski satır eşleşmez, kullanılmaz.
--  * Fotoğraf burada ya da başka yerde SAKLANMAZ.
--  * Yalnızca service_role okur ve yazar.
-- Geri alma: drop table part_looks;
create table if not exists public.part_looks (
  product_id uuid not null references public.products(id) on delete cascade,
  tag text not null check (tag ~ '^[a-z0-9_]{1,64}$'),
  glb_url text not null check (char_length(glb_url) <= 2000),
  model_version int not null check (model_version > 0),
  vectors text not null check (char_length(vectors) between 1 and 200000),
  image text not null check (char_length(image) between 1 and 100000),
  created_at timestamptz not null default now(),
  primary key (product_id, tag),
  foreign key (product_id, tag) references public.parts (product_id, tag) on delete cascade on update cascade
);
create index if not exists part_looks_glb on public.part_looks (glb_url);
alter table public.part_looks enable row level security;

revoke all on table public.part_looks from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.part_looks from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.part_looks to service_role;
  end if;
end $$;
