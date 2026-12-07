-- B (ölçüm): analytics_events için anonim yazma "herkes her şeyi yazar" (with check (true)) olmaktan çıkar:
-- olay yalnızca yayınlanmış bir ürüne bağlı olabilir. (Yine de hız sınırı gerekir: ileride sunucuda.)
drop policy if exists "anon insert analytics" on analytics_events;
create policy "anon insert analytics for published products" on analytics_events
  for insert
  with check (
    product_id is not null
    and exists (select 1 from products p where p.id = analytics_events.product_id and p.status = 'published')
  );

-- Oturum kimliği makul uzunlukta olsun (çöp veri girişini zorlaştırır).
alter table analytics_events
  add constraint analytics_events_session_id_len check (char_length(session_id) between 8 and 64);
