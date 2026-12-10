-- Kılavuzda eksik uyarı (kararlar.md 2026-12-10, dayanaklı uyarı): sohbette bir emniyet ağı (soru, seçili parça, cevaptaki
-- önlem ifadesi) uyarı gerektirdi ama kılavuzda gösterilecek bir uyarı cümlesi bulunamadı. Panel bu satırları "kılavuzda eksik
-- uyarı" diye gösterir; üretici kılavuzu düzeltebilsin. Soru metni yine yazılmaz (yalnızca konu özeti, mevcut kural).
alter table public.chat_logs
  add column if not exists missing_warning boolean not null default false;

comment on column public.chat_logs.missing_warning is
  'Uyarı verildi ama kılavuzda bu adım için uyarı cümlesi bulunamadı (genel uyarı gösterildi).';
