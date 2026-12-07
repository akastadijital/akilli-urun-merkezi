-- A (çekirdek): sohbet kaydı, metinsiz özet görünümü, hata kodu detayları.
-- Ham soru metni ve kişisel veri TUTULMAZ; yalnızca konu özeti ve bayraklar.

alter table error_codes
  add column cause text,            -- olası neden
  add column solution_steps text;   -- çözüm adımları

create table chat_logs (
  id bigint generated always as identity primary key,
  product_id uuid references products(id) on delete set null,
  session_id text not null,         -- rastgele, kişiyle ilişkilendirilmez
  locale text,
  topic text,                       -- konu özeti (soru metni değil)
  grounded boolean not null,        -- cevap kılavuz kaynağına dayandı mı
  risk boolean not null default false,
  handoff boolean not null default false,
  created_at timestamptz not null default now()
);
create index on chat_logs (product_id, created_at);

-- Tarayıcıdan okunmaz/yazılmaz; yalnızca sunucu tarafı servis rolüyle.
alter table chat_logs enable row level security;

-- B'nin rapor için okuduğu görünüm (sözleşme: docs/sozlesmeler.md). Metin yok.
create view v_chat_ozet with (security_invoker = true) as
  select created_at, product_id, locale, grounded, risk, handoff, topic
  from chat_logs;
