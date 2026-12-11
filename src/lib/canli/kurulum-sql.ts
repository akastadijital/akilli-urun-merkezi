// Sahip: A. Boş (CANLI) Supabase projesi için tek dosyalık kurulum SQL'i: bütün migration'lar sırayla, tek işlemde,
// supabase_migrations.schema_migrations kayıtlarıyla (panel Gelişim → Veritabanı bu kayıtların adına bakar).
// Seed (örnek veri) girmez. Boş olmayan veritabanında hiçbir şey yapmadan hata verir; bir migration hata verirse
// işlem geri alınır, yarım kurulum kalmaz. Saf fonksiyon: dosyaları çağıran okur (CLI ve test).

export interface MigrationDosyasi {
  ad: string; // ör. 20261207120000_core_chat_logs.sql
  icerik: string;
}

const AD = /^(\d+)_([a-z0-9_]+)\.sql$/;

/** Dosya adından schema_migrations kimliği: sürüm = baştaki sayı, ad = sayıdan sonrası (TEST'teki kayıtlarla aynı). */
export function migrationKimligi(ad: string): { surum: string; isim: string } {
  const m = AD.exec(ad);
  if (!m) throw new Error(`Migration dosya adı beklenen biçimde değil (<sayı>_<ad>.sql): ${ad}`);
  return { surum: m[1], isim: m[2] };
}

const ETIKET = "$kurulum$";

export function kurulumSql(dosyalar: MigrationDosyasi[]): string {
  if (dosyalar.length === 0) throw new Error("Migration dosyası yok.");
  const sirali = [...dosyalar].sort((a, b) => (a.ad < b.ad ? -1 : a.ad > b.ad ? 1 : 0));
  const kimlikler = sirali.map((d) => migrationKimligi(d.ad));
  const surumler = new Set(kimlikler.map((k) => k.surum));
  if (surumler.size !== kimlikler.length) throw new Error("Aynı sürüm numarasıyla iki migration var.");
  for (const d of sirali) {
    if (d.icerik.includes(ETIKET)) throw new Error(`${d.ad} kurulumun koruma etiketini (${ETIKET}) içeriyor.`);
    if (/^\s*(begin|commit|rollback)\s*;/im.test(d.icerik)) throw new Error(`${d.ad} kendi işlem komutunu içeriyor; tek işlemde uygulanamaz.`);
  }

  const parcalar: string[] = [
    "-- Akıllı Ürün Merkezi: CANLI veritabanı ilk kurulumu. ÜRETİLDİ: npm run canli '--' kurulum-sql (elle düzenlemeyin).",
    "-- Yalnızca BOŞ bir Supabase projesinde, SQL Editor'da bir kez çalıştırın. Örnek veri (seed) içermez.",
    "-- Tek işlem: herhangi bir adım hata verirse hiçbir şey uygulanmaz. Sonra denetim: npm run canli '--' denetim-sql.",
    `-- ${sirali.length} migration: ${kimlikler[0].surum} … ${kimlikler[kimlikler.length - 1].surum}`,
    "",
    "begin;",
    "",
    "create schema if not exists supabase_migrations;",
    "create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);",
    "",
    `do ${ETIKET}`,
    "begin",
    "  if exists (select 1 from supabase_migrations.schema_migrations) then",
    "    raise exception 'Kurulum durdu: bu veritabanında migration kaydı var. Kurulum yalnızca boş projeye uygulanır; var olan veritabanına eksik migration''ı tek tek uygulayın.';",
    "  end if;",
    "  if to_regclass('public.products') is not null or to_regclass('public.companies') is not null then",
    "    raise exception 'Kurulum durdu: public şemasında uygulamanın tabloları zaten var (kayıtsız kurulum). Elle inceleyin.';",
    "  end if;",
    `end ${ETIKET};`,
    "",
  ];
  sirali.forEach((d, i) => {
    const k = kimlikler[i];
    parcalar.push(
      `-- ==== ${i + 1}/${sirali.length}: ${d.ad} ====`,
      d.icerik.trimEnd(),
      "",
      `insert into supabase_migrations.schema_migrations (version, name) values ('${k.surum}', '${k.isim}');`,
      "",
    );
  });
  parcalar.push("commit;", "", "select count(*) as uygulanan_migration from supabase_migrations.schema_migrations;", "");
  return parcalar.join("\n");
}
