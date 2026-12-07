-- Satış demosu istisnası (docs/kararlar.md 2026-12-08): demo ürün TASLAK kalır (onay kilidi değişmez),
-- yalnızca bu sütunla "süreli demo" diye işaretlenir. /api/chat, istek demo:true ise ve ürün yayında değilse
-- ve demo_until geçmemişse taslak kılavuzu okur; /p ve /c yalnızca yayındakini gösterir (değişmedi).
alter table products add column if not exists demo_until date;
comment on column products.demo_until is 'Satış demosu bitiş tarihi (en geç 30 gün). Doluysa ve ürün yayında değilse taslak kılavuz yalnızca /demo sohbetinde kullanılır.';
