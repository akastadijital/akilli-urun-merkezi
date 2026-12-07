-- Akıllı Ürün Merkezi: ilk veri modeli
-- Her şey products (ürün pasaportu) kaydına bağlanır. Son kullanıcı kişisel verisi tutulmaz.

create extension if not exists vector;
create extension if not exists pgcrypto;

-- Firmalar (müşterilerimiz)
create table companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,               -- /c/<slug>, kalıcı
  name text not null,
  logo_url text,
  service_whatsapp text,                   -- ülke koduyla, sadece rakam
  service_email text,
  custom_domain text,                      -- örn. qr.firma.com (ileri aşama)
  created_at timestamptz not null default now()
);

-- Ürün pasaportu
create table products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete restrict,
  slug text not null unique,               -- /p/<slug>, kalıcı, asla değişmez
  name text not null,
  model text not null,
  serial_range text,
  image_url text,
  model_3d_url text,                       -- GLB, 5 MB altı
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now()
);
create index on products (company_id);

-- Kılavuz sürümleri (dil + revizyon). Eski revizyonlar silinmez.
create table manuals (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  locale text not null,                    -- tr, en, de, ...
  revision text not null,
  published_at date,
  pdf_url text not null,                   -- R2 adresi; indirilebilir/yazdırılabilir
  status text not null default 'draft' check (status in ('draft', 'published', 'superseded')),
  created_at timestamptz not null default now(),
  unique (product_id, locale, revision)
);

-- Aranabilir kılavuz parçaları (AI asistanın tek bilgi kaynağı)
-- embedding boyutu seçilecek embedding modeline göre güncellenmeli (docs/kararlar.md)
create table manual_chunks (
  id uuid primary key default gen_random_uuid(),
  manual_id uuid not null references manuals(id) on delete cascade,
  section_title text,
  page_start int,
  page_end int,
  part_tag text,                           -- parts.tag ile eşleşir (örn. basinc_sensoru)
  is_risk boolean not null default false,  -- yüksek voltaj, basınç, LOTO vb.
  content text not null,
  embedding vector(1024),
  fts tsvector generated always as (to_tsvector('simple', coalesce(section_title, '') || ' ' || content)) stored
);
create index on manual_chunks using gin (fts);
create index on manual_chunks using hnsw (embedding vector_cosine_ops);
create index on manual_chunks (manual_id);

-- Hata kodları (tam eşleşme araması için ayrı)
create table error_codes (
  id uuid primary key default gen_random_uuid(),
  manual_id uuid not null references manuals(id) on delete cascade,
  code text not null,
  meaning text,
  page int,
  unique (manual_id, code)
);

-- 3D dosyaları ve parça etiketleri
create table assets_3d (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  glb_url text not null,
  usdz_url text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);

create table parts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  tag text not null,                       -- basinc_sensoru, kontrol_paneli ...
  label text not null,
  sku text,                                -- ileri aşama: yedek parça
  unique (product_id, tag)
);

-- Üretici onay kaydı: onaysız içerik yayına çıkmaz
create table approvals (
  id uuid primary key default gen_random_uuid(),
  manual_id uuid not null references manuals(id) on delete cascade,
  approved_by text not null,               -- üreticinin teknik sorumlusu
  approved_at timestamptz not null default now(),
  note text
);

-- Anonim ölçüm: ad, telefon, e-posta YOK
create table analytics_events (
  id bigint generated always as identity primary key,
  product_id uuid references products(id) on delete set null,
  session_id text not null,                -- rastgele, kişiyle ilişkilendirilmez
  event text not null check (event in ('open', 'pdf_download', 'chat_question', 'chat_escalation', 'view_3d', 'view_ar', 'quote_click')),
  locale text,
  country text,
  created_at timestamptz not null default now()
);
create index on analytics_events (product_id, created_at);

-- Güvenlik: yayınlanmış içerik herkese okunur, yazma yalnızca servis rolüyle
alter table companies enable row level security;
alter table products enable row level security;
alter table manuals enable row level security;
alter table manual_chunks enable row level security;
alter table error_codes enable row level security;
alter table assets_3d enable row level security;
alter table parts enable row level security;
alter table approvals enable row level security;
alter table analytics_events enable row level security;

create policy "public read companies" on companies for select using (true);
create policy "public read published products" on products for select using (status = 'published');
create policy "public read published manuals" on manuals for select
  using (status in ('published', 'superseded') and exists (
    select 1 from products p where p.id = manuals.product_id and p.status = 'published'));
create policy "public read assets of published products" on assets_3d for select
  using (exists (select 1 from products p where p.id = assets_3d.product_id and p.status = 'published'));
create policy "public read parts of published products" on parts for select
  using (exists (select 1 from products p where p.id = parts.product_id and p.status = 'published'));
create policy "anon insert analytics" on analytics_events for insert with check (true);
-- manual_chunks, error_codes ve approvals doğrudan okunmaz; sunucu tarafı servis rolüyle erişir.
