-- Sahip: A. Saha analitiği: hangi kılavuz bölümünün okunduğu ('section_view') ve dönem özeti (rapor_bolumleri).
-- Olay metin taşımaz: kılavuzun kimliği ve bölümün sırası (kılavuz sırasıyla ilk parçasının numarası; 0 = arıza kodları tablosu).
-- Başlık ve sayfa raporda onaylı kılavuzdan okunur; içerik kilidi yayındaki kılavuzu değiştirmediği için numara hep aynı bölümü gösterir.
-- Geri alma: drop function rapor_bolumleri(text, timestamptz, timestamptz); delete from analytics_events where event = 'section_view';
--   alter table analytics_events drop column manual_id, drop column section_no; olay kısıtını 0001_init'tekiyle değiştir.
alter table public.analytics_events
  add column if not exists manual_id uuid references public.manuals(id) on delete cascade,
  add column if not exists section_no integer;

alter table public.analytics_events drop constraint if exists analytics_events_event_check;
alter table public.analytics_events add constraint analytics_events_event_check
  check (event in ('open', 'pdf_download', 'chat_question', 'chat_escalation', 'view_3d', 'view_ar', 'quote_click', 'section_view'));

alter table public.analytics_events drop constraint if exists analytics_events_bolum;
alter table public.analytics_events add constraint analytics_events_bolum check (
  case when event = 'section_view' then manual_id is not null and section_no is not null and section_no between 0 and 5000
       else manual_id is null and section_no is null end
);
create index if not exists analytics_events_manual_idx on public.analytics_events (manual_id) where manual_id is not null;

-- Dönemde en az bir bölüm açan oturum sayısı ve en çok okunan bölümler (oturum sayısıyla).
-- Çeviride açılan bölüm kaynak kılavuzun aynı sıradaki bölümüne yazılır (sıra ve sayfa kaynakla birebir: kilavuz_aktar denetler).
-- Satış demosu ürünleri girmez (rapor_ozet ile aynı kural).
create or replace function public.rapor_bolumleri(firma text, baslangic timestamptz, bitis timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with olay as (
    select e.session_id, e.section_no, p.slug, p.model, coalesce(k.id, m.id) as kilavuz, coalesce(k.locale, m.locale) as dil
    from analytics_events e
    join products p on p.id = e.product_id and p.demo_until is null
    join companies f on f.id = p.company_id and f.slug = firma
    join manuals m on m.id = e.manual_id and m.product_id = p.id
    left join manuals k on k.product_id = m.product_id and k.locale = m.source_locale and k.revision = m.source_revision and k.source_locale is null
    where e.event = 'section_view' and e.created_at >= baslangic and e.created_at < bitis
  ),
  parca as (
    select c.manual_id, row_number() over (partition by c.manual_id order by c.page_start, c.ord) as no,
      coalesce(nullif(regexp_replace(c.section_title, '\s*\(part \d+\)\s*$', '', 'i'), ''), '—') as baslik, c.page_start as sayfa
    from manual_chunks c
    where c.manual_id in (select kilavuz from olay)
  ),
  acilan as (
    select o.session_id, o.slug, o.model, o.dil, p.baslik, p.sayfa
      from olay o join parca p on p.manual_id = o.kilavuz and p.no = o.section_no
    union all
    select o.session_id, o.slug, o.model, o.dil, null, null from olay o where o.section_no = 0
  )
  select jsonb_build_object(
    'okuyan', (select count(distinct session_id) from acilan),
    'bolumler', coalesce((
      select jsonb_agg(jsonb_build_object('urun', slug, 'model', model, 'dil', dil, 'bolum', baslik, 'sayfa', sayfa, 'oturum', n)
        order by n desc, slug, sayfa nulls first, baslik, dil)
      from (
        select slug, model, dil, baslik, sayfa, count(distinct session_id) n from acilan
        group by slug, model, dil, baslik, sayfa
        order by n desc, slug, sayfa nulls first, baslik, dil limit 8
      ) x
    ), '[]'::jsonb)
  );
$$;

revoke execute on function public.rapor_bolumleri(text, timestamptz, timestamptz) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.rapor_bolumleri(text, timestamptz, timestamptz) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rapor_bolumleri(text, timestamptz, timestamptz) to service_role;
  end if;
end $$;
