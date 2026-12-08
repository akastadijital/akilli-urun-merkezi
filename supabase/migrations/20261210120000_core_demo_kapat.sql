-- Satış demosu kapanışı (docs/kararlar.md 2026-12-08): gerçek kılavuz aktarımı ürünün demo işaretini (demo_until)
-- siler. Aksi halde demo hazırlanmış bir ürüne müşterinin gerçek, henüz onaylanmamış kılavuzu aktarıldığında
-- demo süresi bitene kadar /demo sohbetinden ("demo": true) okunabilirdi. paket.ts aktarimSql de aynı satırı yazar.
-- Yetkiler değişmez (create or replace mevcut grant/revoke'u korur).

create or replace function public.kilavuz_aktar(paket jsonb, ek jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_firma_slug text := paket #>> '{firma,slug}';
  v_firma_ad   text := paket #>> '{firma,ad}';
  v_urun_slug  text := paket #>> '{urun,slug}';
  v_urun_ad    text := paket #>> '{urun,ad}';
  v_model      text := paket #>> '{urun,model}';
  v_seri       text := nullif(paket #>> '{urun,seriAraligi}', '');
  v_dil        text := paket #>> '{kilavuz,dil}';
  v_rev        text := paket #>> '{kilavuz,revizyon}';
  v_tarih      text := paket #>> '{kilavuz,yayinTarihi}';
  v_pdf        text := paket #>> '{kilavuz,pdfUrl}';
  v_urun_id    uuid;
  v_kilavuz_id uuid;
  v_parca      int;
  v_kod        int;
begin
  ek := coalesce(ek, '{}'::jsonb);
  if v_firma_slug is null or v_firma_slug = '' then raise exception 'Paket eksik: firma.slug'; end if;
  if v_firma_ad   is null or v_firma_ad   = '' then raise exception 'Paket eksik: firma.ad'; end if;
  if v_urun_slug  is null or v_urun_slug  = '' then raise exception 'Paket eksik: urun.slug'; end if;
  if v_urun_ad    is null or v_urun_ad    = '' then raise exception 'Paket eksik: urun.ad'; end if;
  if v_model      is null or v_model      = '' then raise exception 'Paket eksik: urun.model'; end if;
  if v_dil        is null or v_dil        = '' then raise exception 'Paket eksik: kilavuz.dil'; end if;
  if v_rev        is null or v_rev        = '' then raise exception 'Paket eksik: kilavuz.revizyon'; end if;
  if v_tarih      is null or v_tarih      = '' then raise exception 'Paket eksik: kilavuz.yayinTarihi'; end if;
  if v_pdf        is null or v_pdf        = '' then raise exception 'Paket eksik: kilavuz.pdfUrl'; end if;
  if jsonb_typeof(paket -> 'parcalar') is distinct from 'array' or jsonb_array_length(paket -> 'parcalar') = 0 then
    raise exception 'Paket eksik: parcalar';
  end if;

  if exists (select 1 from manuals m join products p on p.id = m.product_id
             where p.slug = v_urun_slug and m.locale = v_dil and m.revision = v_rev and m.status <> 'draft') then
    raise exception 'Bu revizyon zaten yayınlanmış/eskimiş; yeni revizyon numarasıyla aktarın.';
  end if;

  insert into companies (slug, name) values (v_firma_slug, v_firma_ad)
    on conflict (slug) do nothing;

  insert into products (company_id, slug, name, model, serial_range, status)
    select c.id, v_urun_slug, v_urun_ad, v_model, v_seri, 'draft'
    from companies c where c.slug = v_firma_slug
    on conflict (slug) do nothing;

  -- Gerçek aktarım satış demosunu kapatır: demo işareti kalırsa onaysız taslak /demo sohbetinde okunabilirdi.
  update products set demo_until = null where slug = v_urun_slug and demo_until is not null;

  -- ek: yalnızca verilen alanlar güncellenir
  if nullif(ek ->> 'logo_url', '') is not null then
    update companies set logo_url = ek ->> 'logo_url' where slug = v_firma_slug;
  end if;
  if nullif(ek ->> 'service_whatsapp', '') is not null then
    update companies set service_whatsapp = ek ->> 'service_whatsapp' where slug = v_firma_slug;
  end if;
  if nullif(ek ->> 'service_email', '') is not null then
    update companies set service_email = ek ->> 'service_email' where slug = v_firma_slug;
  end if;
  if nullif(ek ->> 'image_url', '') is not null then
    update products set image_url = ek ->> 'image_url' where slug = v_urun_slug;
  end if;

  insert into manuals (product_id, locale, revision, published_at, pdf_url, status)
    select p.id, v_dil, v_rev, v_tarih::date, coalesce(nullif(ek ->> 'pdf_url', ''), v_pdf), 'draft'
    from products p where p.slug = v_urun_slug
    on conflict (product_id, locale, revision) do update
      set published_at = excluded.published_at, pdf_url = excluded.pdf_url;

  select m.id, m.product_id into v_kilavuz_id, v_urun_id
    from manuals m join products p on p.id = m.product_id
    where p.slug = v_urun_slug and m.locale = v_dil and m.revision = v_rev;

  delete from manual_chunks where manual_id = v_kilavuz_id;
  delete from error_codes where manual_id = v_kilavuz_id;

  insert into manual_chunks (manual_id, section_title, page_start, page_end, part_tag, is_risk, content)
    select v_kilavuz_id,
           e.v ->> 'baslik',
           (e.v ->> 'sayfaBaslangic')::int,
           (e.v ->> 'sayfaBitis')::int,
           nullif(e.v ->> 'parcaEtiketi', ''),
           (e.v ->> 'risk')::boolean,
           e.v ->> 'metin'
    from jsonb_array_elements(paket -> 'parcalar') with ordinality as e(v, n)
    order by e.n;
  get diagnostics v_parca = row_count;

  v_kod := 0;
  if jsonb_typeof(paket -> 'hataKodlari') = 'array' and jsonb_array_length(paket -> 'hataKodlari') > 0 then
    insert into error_codes (manual_id, code, meaning, cause, solution_steps, page)
      select v_kilavuz_id,
             e.v ->> 'kod',
             e.v ->> 'anlam',
             nullif(e.v ->> 'olasiNeden', ''),
             nullif(e.v ->> 'cozumAdimlari', ''),
             (e.v ->> 'sayfa')::int
      from jsonb_array_elements(paket -> 'hataKodlari') with ordinality as e(v, n)
      order by e.n;
    get diagnostics v_kod = row_count;
  end if;

  return jsonb_build_object('urun_id', v_urun_id, 'kilavuz_id', v_kilavuz_id, 'parca', v_parca, 'hata_kodu', v_kod);
end;
$$;
