// Sahip: A. Kılavuz paketi: /kilavuz-isle çıktısının (musteriler/<firma>/<model>/islenmis/paket.<dil>.json)
// biçimi, doğrulaması ve veritabanına aktarım SQL'i. Biçim: docs/kilavuz-paketi.md
//
// Güvenlik ilkesi: paket ÖNCE taslak (draft) olarak girer; yalnızca üretici onayı kaydıyla (approvals)
// yayınlanır. Kılavuzda risk içeren ama risk:true işaretlenmemiş parça aktarımı DURDURUR.
import { detectRisk } from "@/lib/ai/risk";
import { emniyetSartiUyarilari } from "./emniyet-sarti";
import { sayfaDiliMi } from "@/lib/i18n";

export const PAKET_SURUMU = 1;
export const DILLER = ["tr", "en", "de"] as const;

export interface PaketParca {
  baslik: string;
  sayfaBaslangic: number;
  sayfaBitis: number;
  metin: string;
  /** parts.tag ile aynı: küçük harf, rakam, alt çizgi (örn. basinc_sensoru) */
  parcaEtiketi: string | null;
  risk: boolean;
  /** Riskli sözcük geçtiği halde risk:false bırakmayı bilinçli onaylar (insan gözden geçirdi) */
  /** true yalnızca bir insan baktıysa; yapay zekâ baktıysa "yapay-zeka". İkisi de risk:false bırakmaya yeter, raporda ayrı yazar. */
  riskGozdenGecirildi?: boolean | "yapay-zeka";
}

export interface PaketHataKodu {
  kod: string;
  anlam: string;
  olasiNeden?: string;
  cozumAdimlari?: string;
  sayfa: number;
}

export interface Paket {
  surum: number;
  firma: { slug: string; ad: string };
  urun: { slug: string; ad: string; model: string; seriAraligi?: string };
  /** kaynakDil/kaynakRevizyon: yalnızca panelin yaptığı çevirilerde (yedek); işlenen kılavuzda yoktur. */
  kilavuz: { dil: (typeof DILLER)[number]; revizyon: string; yayinTarihi: string; pdfUrl: string; kaynakDil?: (typeof DILLER)[number]; kaynakRevizyon?: string };
  parcalar: PaketParca[];
  hataKodlari: PaketHataKodu[];
}

export interface Denetim {
  paket: Paket | null;
  /** Aktarımı durdurur */
  hatalar: string[];
  /** İnsan görmeli ama durdurmaz */
  uyarilar: string[];
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const TAG = /^[a-z0-9_]{1,64}$/;
const TARIH = /^\d{4}-\d{2}-\d{2}$/;
/** Revizyon etiketi SQL yorumuna ve dosya adlarına girer: satır sonu/denetim karakteri taşıyamaz. */
const REVIZYON = /^[\p{L}\p{N} ._()\-/]{1,40}$/u;
const BELIRSIZ = /(EKS[İI]K|ÜRET[İI]C[İI]YE SOR)/i;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const sayfa = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1;

/** 2026-02-31 gibi takvimde olmayan günü reddeder (Postgres date ve JS Date farklı davranır). */
function gercekTarih(t: string): boolean {
  const [y, m, d] = t.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
}

/**
 * Paketi doğrular. `hatalar` boşsa `paket` güvenle aktarılabilir. `ceviri`: yedekten gelen kılavuz çevirisi de kabul edilir
 * (7 dil); risk işareti orada sözlükle değil, kilavuz_aktar'da kaynak kılavuzla karşılaştırılarak denetlenir.
 */
export function denetle(girdi: unknown, { ceviri = false }: { ceviri?: boolean } = {}): Denetim {
  const hatalar: string[] = [];
  const uyarilar: string[] = [];
  const fail = () => ({ paket: null, hatalar, uyarilar });

  if (!isRec(girdi)) return { paket: null, hatalar: ["Paket bir JSON nesnesi olmalı."], uyarilar };
  if (girdi.surum !== PAKET_SURUMU) hatalar.push(`surum ${PAKET_SURUMU} olmalı.`);

  const f = girdi.firma;
  if (!isRec(f) || !str(f.slug) || !SLUG.test(f.slug) || !str(f.ad))
    hatalar.push("firma: {slug (küçük harf-tire), ad} gerekli.");
  const u = girdi.urun;
  if (!isRec(u) || !str(u.slug) || !SLUG.test(u.slug) || !str(u.ad) || !str(u.model)) {
    hatalar.push("urun: {slug (küçük harf-tire), ad, model} gerekli.");
  }
  // İsteğe bağlı metin alanları: tür denetlenmezse geçerli sayılıp SQL üretiminde çöker (sayı, dizi).
  if (isRec(girdi.urun) && girdi.urun.seriAraligi !== undefined && girdi.urun.seriAraligi !== null && typeof girdi.urun.seriAraligi !== "string") {
    hatalar.push("urun.seriAraligi metin olmalı.");
  }
  const k = girdi.kilavuz;
  const cevrilmis = isRec(k) && (k.kaynakDil !== undefined || k.kaynakRevizyon !== undefined);
  if (cevrilmis && (!ceviri || !(DILLER as readonly unknown[]).includes(k.kaynakDil) || !str(k.kaynakRevizyon)))
    hatalar.push("Kılavuz çevirisi bu yoldan aktarılamaz; panelde Firmalar → ürün → Kılavuzu çevir ekranında yapılır.");
  if (!isRec(k) || !(cevrilmis ? sayfaDiliMi(String(k.dil)) : (DILLER as readonly unknown[]).includes(k.dil)) || !str(k.revizyon) || !str(k.pdfUrl)) {
    hatalar.push("kilavuz: {dil (tr|en|de), revizyon, yayinTarihi, pdfUrl} gerekli.");
  } else if (!str(k.yayinTarihi) || !TARIH.test(k.yayinTarihi) || !gercekTarih(k.yayinTarihi)) {
    hatalar.push("kilavuz.yayinTarihi geçerli bir YYYY-AA-GG tarihi olmalı.");
  } else {
    if (!REVIZYON.test(k.revizyon as string))
      hatalar.push(
        "kilavuz.revizyon en çok 40 karakter; harf, rakam, boşluk ve . _ ( ) - / dışında karakter (satır sonu dahil) olamaz.",
      );
    if (!/^https:\/\/\S+$/i.test(k.pdfUrl as string))
      hatalar.push("kilavuz.pdfUrl https:// ile başlayan bir adres olmalı (açık yönlendirme/sahte bağlantı riski).");
  }

  if (!Array.isArray(girdi.parcalar) || girdi.parcalar.length === 0) {
    hatalar.push("parcalar boş olamaz.");
    return fail();
  }
  const hataKodlari = girdi.hataKodlari ?? [];
  if (!Array.isArray(hataKodlari)) {
    hatalar.push("hataKodlari bir dizi olmalı.");
    return fail();
  }

  const gorulen = new Set<string>();
  /** "(part 2)" devam parçaları: önceki parça risk ise bu da risk olmalı (bölüm bölünmüş, uyarı kaybolmasın). */
  const riskliBolumler = new Set<string>();
  const bolumAdi = (b: unknown) =>
    String(b ?? "")
      .replace(/\s*\((part|teil|bölüm|bolum)\s*\d+\)\s*$/i, "")
      .trim()
      .toLowerCase();
  girdi.parcalar.forEach((raw, i) => {
    const yer = `parcalar[${i}]`;
    if (!isRec(raw)) return void hatalar.push(`${yer}: nesne olmalı.`);
    const { baslik, sayfaBaslangic, sayfaBitis, metin, parcaEtiketi, risk, riskGozdenGecirildi } = raw;
    const gozdenGecti = riskGozdenGecirildi === true || riskGozdenGecirildi === "yapay-zeka";
    if (!str(baslik)) hatalar.push(`${yer}: baslik gerekli.`);
    if (!str(metin) || (!cevrilmis && metin.trim().length < 10)) hatalar.push(`${yer}: metin gerekli (en az 10 karakter).`);
    if (!sayfa(sayfaBaslangic) || !sayfa(sayfaBitis) || sayfaBitis < sayfaBaslangic) {
      hatalar.push(
        `${yer}: sayfaBaslangic/sayfaBitis geçerli sayfa numarası olmalı (bitiş ≥ başlangıç). Kaynak sayfa her cevapta gösterilir.`,
      );
    }
    if (
      parcaEtiketi !== null &&
      parcaEtiketi !== undefined &&
      (typeof parcaEtiketi !== "string" || !TAG.test(parcaEtiketi))
    ) {
      hatalar.push(`${yer}: parcaEtiketi null ya da küçük harf/rakam/alt çizgi olmalı (örn. basinc_sensoru).`);
    }
    if (typeof risk !== "boolean") hatalar.push(`${yer}: risk true/false olmalı.`);
    if (str(metin)) {
      if (!cevrilmis && risk === false && detectRisk(`${baslik ?? ""} ${metin}`) && !gozdenGecti) {
        hatalar.push(
          `${yer} ("${String(baslik)}", sayfa ${String(sayfaBaslangic)}): risk içerikli sözcük var ama risk:false. risk:true yap; bölüm okundu ve riskli değilse riskGozdenGecirildi ekle (insan okuduysa true, yapay zekâ okuduysa "yapay-zeka").`,
        );
      }
      if (BELIRSIZ.test(metin))
        uyarilar.push(`${yer}: metinde "EKSİK/ÜRETİCİYE SOR" işareti var; üreticiyle netleştirin.`);
    }
    if (risk === true) riskliBolumler.add(bolumAdi(baslik));
    else if (!cevrilmis && risk === false && !gozdenGecti && riskliBolumler.has(bolumAdi(baslik))) {
      hatalar.push(
        `${yer} ("${String(baslik)}"): aynı bölümün önceki parçası riskli ama bu devam parçası risk:false. risk:true yap ya da riskGozdenGecirildi ekle (insan okuduysa true, yapay zekâ okuduysa "yapay-zeka").`,
      );
    }
    const anahtar = `${String(baslik)}|${String(sayfaBaslangic)}`;
    if (gorulen.has(anahtar)) uyarilar.push(`${yer}: aynı başlık+sayfa tekrar ediyor.`);
    gorulen.add(anahtar);
  });

  const kodlar = new Set<string>();
  hataKodlari.forEach((raw, i) => {
    const yer = `hataKodlari[${i}]`;
    if (!isRec(raw)) return void hatalar.push(`${yer}: nesne olmalı.`);
    if (!str(raw.kod) || !str(raw.anlam) || !sayfa(raw.sayfa)) {
      return void hatalar.push(`${yer}: kod, anlam ve sayfa gerekli.`);
    }
    for (const alan of ["olasiNeden", "cozumAdimlari"] as const) {
      if (raw[alan] !== undefined && raw[alan] !== null && typeof raw[alan] !== "string") {
        hatalar.push(`${yer}: ${alan} metin olmalı (adımları tek metinde, satır sonuyla yazın).`);
      }
    }
    if (kodlar.has(raw.kod)) hatalar.push(`${yer}: "${raw.kod}" kodu tekrar ediyor.`);
    kodlar.add(raw.kod);
    const hepsi = (girdi.parcalar as { metin?: unknown }[]).map((p) => String(p.metin ?? "")).join("\n");
    if (!hepsi.includes(raw.kod))
      uyarilar.push(`${yer}: "${raw.kod}" kodu hiçbir parça metninde geçmiyor (arama bulamaz).`);
  });

  if (hatalar.length > 0) return fail();
  if (!cevrilmis) uyarilar.push(...emniyetSartiUyarilari((girdi as unknown as Paket).parcalar, (hataKodlari as Paket["hataKodlari"])));
  return { paket: girdi as unknown as Paket, hatalar, uyarilar };
}

/** SQL satır yorumuna yazılacak değerden satır sonlarını sil (yorumdan kaçıp SQL çalıştırmayı önler). */
const yorum = (s: string): string => String(s).replace(/[\r\n\u2028\u2029]+/g, " ");

const lit = (s: string): string => {
  if (s.includes("\0")) throw new Error("NUL karakteri SQL'e yazılamaz.");
  return `'${s.replace(/'/g, "''")}'`;
};
const litOrNull = (s: string | null | undefined): string =>
  s === null || s === undefined || s === "" ? "null" : lit(s);

const manualBul = (p: Paket) =>
  `(select m.id from manuals m join products p on p.id = m.product_id
     where p.slug = ${lit(p.urun.slug)} and m.locale = ${lit(p.kilavuz.dil)} and m.revision = ${lit(p.kilavuz.revizyon)})`;

/** Paketi TASLAK olarak aktaran SQL. Aynı revizyonun taslağı varsa içeriği yenilenir; yayınlanmışsa durur. */
export function aktarimSql(p: Paket): string {
  const parcalar = p.parcalar
    .map(
      (c) =>
        `(${lit(c.baslik)}, ${c.sayfaBaslangic}, ${c.sayfaBitis}, ${litOrNull(c.parcaEtiketi)}, ${c.risk}, ${lit(c.metin)})`,
    )
    .join(",\n  ");
  const kodlar = p.hataKodlari
    .map(
      (h) => `(${lit(h.kod)}, ${lit(h.anlam)}, ${litOrNull(h.olasiNeden)}, ${litOrNull(h.cozumAdimlari)}, ${h.sayfa})`,
    )
    .join(",\n  ");

  return `-- Kılavuz paketi aktarımı (TASLAK): ${yorum(p.urun.slug)} / ${yorum(p.kilavuz.dil)} / ${yorum(p.kilavuz.revizyon)}
-- Üretilen dosya: elle düzenlemeyin. Yayın için ayrıca onay SQL'i gerekir (paket-sql.ts yayinla).
begin;

do $$ begin
  if exists (select 1 from products p join companies c on c.id = p.company_id
             where p.slug = ${lit(p.urun.slug)} and c.slug <> ${lit(p.firma.slug)}) then
    raise exception 'Bu ürün adresi (%) başka bir firmaya ait; firma.slug uyuşmuyor.', ${lit(p.urun.slug)};
  end if;
  if exists (select 1 from manuals m join products p on p.id = m.product_id
             where p.slug = ${lit(p.urun.slug)} and m.locale = ${lit(p.kilavuz.dil)}
               and m.revision = ${lit(p.kilavuz.revizyon)} and m.status <> 'draft') then
    raise exception 'Bu revizyon zaten yayınlanmış/eskimiş; yeni revizyon numarasıyla aktarın.';
  end if;
end $$;

insert into companies (slug, name) values (${lit(p.firma.slug)}, ${lit(p.firma.ad)})
  on conflict (slug) do nothing;

insert into products (company_id, slug, name, model, serial_range, status)
  select c.id, ${lit(p.urun.slug)}, ${lit(p.urun.ad)}, ${lit(p.urun.model)}, ${litOrNull(p.urun.seriAraligi)}, 'draft'
  from companies c where c.slug = ${lit(p.firma.slug)}
  on conflict (slug) do nothing;

-- Gerçek aktarım satış demosunu kapatır (demo isteniyorsa --demo-bitis bunu commit'ten sonra yeniden yazar).
update products set demo_until = null where slug = ${lit(p.urun.slug)} and demo_until is not null;

insert into manuals (product_id, locale, revision, published_at, pdf_url, status)
  select p.id, ${lit(p.kilavuz.dil)}, ${lit(p.kilavuz.revizyon)}, date ${lit(p.kilavuz.yayinTarihi)}, ${lit(p.kilavuz.pdfUrl)}, 'draft'
  from products p where p.slug = ${lit(p.urun.slug)}
  on conflict (product_id, locale, revision) do update
    set published_at = excluded.published_at, pdf_url = excluded.pdf_url;

delete from manual_chunks where manual_id = ${manualBul(p)};
delete from error_codes where manual_id = ${manualBul(p)};

insert into manual_chunks (manual_id, section_title, page_start, page_end, part_tag, is_risk, content)
  select ${manualBul(p)}, v.* from (values
  ${parcalar}
) as v(section_title, page_start, page_end, part_tag, is_risk, content);
${
  p.hataKodlari.length === 0
    ? ""
    : `
insert into error_codes (manual_id, code, meaning, cause, solution_steps, page)
  select ${manualBul(p)}, v.* from (values
  ${kodlar}
) as v(code, meaning, cause, solution_steps, page);
`
}
commit;
`;
}

export interface YayinGirdisi {
  urunSlug: string;
  dil: string;
  revizyon: string;
  /** Üreticinin teknik sorumlusu (approvals.approved_by) */
  onaylayan: string;
  not?: string;
}

/** Üretici onayını kaydeder ve kılavuzu (ve ürünü) yayınlar; aynı dilin önceki yayınlanmış revizyonu 'superseded' olur. */
export function yayinSql(g: YayinGirdisi): string {
  if (!SLUG.test(g.urunSlug)) throw new Error("urunSlug geçersiz.");
  if (!(DILLER as readonly string[]).includes(g.dil)) throw new Error("dil geçersiz (tr|en|de).");
  if (!REVIZYON.test(g.revizyon)) throw new Error("revizyon geçersiz.");
  if (!g.onaylayan.trim()) throw new Error("Üretici onayı olmadan yayın yok: onaylayan gerekli.");
  const where = `p.slug = ${lit(g.urunSlug)} and m.locale = ${lit(g.dil)} and m.revision = ${lit(g.revizyon)}`;
  return `-- Yayın: ${yorum(g.urunSlug)} / ${yorum(g.dil)} / ${yorum(g.revizyon)}; onaylayan: ${yorum(g.onaylayan)}
begin;

select 1 from products where slug = ${lit(g.urunSlug)} for update;

do $$ begin
  if not exists (select 1 from manuals m join products p on p.id = m.product_id where ${where} and m.status = 'draft') then
    raise exception 'Taslak kılavuz bulunamadı (önce aktarın) ya da zaten yayında.';
  end if;
  if not exists (select 1 from manual_chunks c join manuals m on m.id = c.manual_id join products p on p.id = m.product_id where ${where}) then
    raise exception 'Kılavuzda parça yok; boş kılavuz yayınlanamaz.';
  end if;
end $$;

insert into approvals (manual_id, approved_by, note)
  select m.id, ${lit(g.onaylayan)}, ${litOrNull(g.not)} from manuals m join products p on p.id = m.product_id where ${where};

update manuals set status = 'superseded'
  where status = 'published' and locale = ${lit(g.dil)}
    and product_id = (select id from products where slug = ${lit(g.urunSlug)})
    and revision <> ${lit(g.revizyon)};

update manuals m set status = 'published'
  from products p where p.id = m.product_id and ${where};

update products set status = 'published' where slug = ${lit(g.urunSlug)};

commit;
`;
}
